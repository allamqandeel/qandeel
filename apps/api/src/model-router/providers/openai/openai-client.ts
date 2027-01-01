import { providerFetch } from '../../../ai-usage/provider-departure';
import OpenAI from 'openai';
import {
  BrainUnavailableError,
  type StructuredBrainClient,
  type StructuredBrainCompletion,
  type StructuredBrainRequest,
  type StructuredBrainUsage,
} from '../../structured-brain-client';

// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (the Product Owner's OpenAI Intelligence Adoption decision, 2026-12-04) - the ONE OpenAI
// transport of QANDEEL: GPT-6 Luna through the Responses API, for the conversational reply and every structured brain
// function. The same posture as the DeepSeek transport (S8A-01 / S8A-03): a fixed endpoint, a declared qualification gate,
// one SDK client, zero retries, bounded and abortable calls, `store: false` (stateless: nothing of a request is kept
// provider-side as a stored response), no end-user identifier while qualification-only.
//
// Why the Responses API and not Chat Completions: the model page states that Chat Completions supports function calling
// only with `reasoning_effort` set to `none`, and the reasoning guide says reasoning models work better with the Responses
// API; ANDEEL's structured functions want a reasoning effort per role AND a strictly structured answer.

/** The one OpenAI endpoint. A constant, never read from the environment, so no deployment variable can redirect a request. */
export const OPENAI_API_BASE_URL = 'https://api.openai.com/v1';

/** The Product Owner's selected primary brain. One id, no dated snapshot exists; no variable can select another model. */
export const OPENAI_LUNA_MODEL = 'gpt-6-luna';

/** The Product Owner's selected embedding model (retrieval candidates only; never knowledge). */
export const OPENAI_EMBEDDING_MODEL = 'text-embedding-3-small';

/**
 * The qualification boundary, the same as DeepSeek's (S8A-01): the selected brain may process synthetic qualification
 * data only until third-party AI disclosure, consent, a privacy policy and in-app reporting exist. The operator declares
 * the mode explicitly, and a production process refuses the provider whatever it declares. "Selected" is not
 * "production-qualified" (the Product Owner's decision, 2026-12-04).
 */
export const OPENAI_SYNTHETIC_QUALIFICATION_MODE = 'SYNTHETIC_ONLY';

/**
 * OpenAI's reasoning guide: reasoning tokens occupy the output budget, so "reserve at least 25,000 tokens for reasoning
 * and outputs" when starting. A role's answer bound stays an ANSWER bound; this documented reserve is added to it when the
 * role reasons at all. A cap costs nothing unless used; the role's timeout still bounds latency.
 */
export const OPENAI_REASONING_RESERVE_TOKENS = 25_000;

/** The six documented values of `reasoning.effort` GPT-6 Luna accepts (`minimal` is not listed for Luna). */
export const OPENAI_REASONING_EFFORTS = ['none', 'low', 'medium', 'high', 'xhigh', 'max'] as const;
export type OpenAIReasoningEffort = typeof OPENAI_REASONING_EFFORTS[number];

export function requireOpenAIQualification(environment: NodeJS.ProcessEnv, purpose: string): string {
  if (environment.NODE_ENV === 'production') {
    throw new Error('OpenAI is qualification-only and cannot be selected in production.');
  }
  if (environment.OPENAI_QUALIFICATION_MODE?.trim() !== OPENAI_SYNTHETIC_QUALIFICATION_MODE) {
    throw new Error('OPENAI_QUALIFICATION_MODE must be SYNTHETIC_ONLY: OpenAI may process synthetic qualification data only.');
  }
  const apiKey = environment.OPENAI_API_KEY?.trim();
  if (!apiKey) throw new Error(`OPENAI_API_KEY is required for ${purpose}.`);
  return apiKey;
}

/**
 * A role's provider and model selection under OpenAI. They are not choices: an operator variable naming another provider
 * or another model fails loudly; nothing is substituted silently (the Product Owner's rule: a success from another model
 * never counts as a Luna success).
 */
export function assertOpenAILunaSelection(environment: NodeJS.ProcessEnv, prefix: string): void {
  const provider = environment[`${prefix}_PROVIDER`]?.trim();
  if (provider && provider.toUpperCase() !== 'OPENAI') throw new Error(`${prefix}_PROVIDER must be OPENAI.`);
  const model = environment[`${prefix}_MODEL`]?.trim();
  if (model && model !== OPENAI_LUNA_MODEL) throw new Error(`${prefix}_MODEL must be ${OPENAI_LUNA_MODEL}.`);
}

/** The exact value of a role's `<PREFIX>_REASONING_EFFORT`, or the role's default; any other value stops the API. */
export function readOpenAIReasoningEffort(value: string | undefined, fallback: OpenAIReasoningEffort, name: string): OpenAIReasoningEffort {
  if (value === undefined || value.trim() === '') return fallback;
  const effort = value.trim();
  if (!(OPENAI_REASONING_EFFORTS as readonly string[]).includes(effort)) {
    throw new Error(`${name} must be one of ${OPENAI_REASONING_EFFORTS.join(', ')}.`);
  }
  return effort as OpenAIReasoningEffort;
}

/** `fetchImpl`: the live call's own keep-alive transport (S8B-05 CP2, L1); absent, the SDK's default. */
export function createOpenAIClient(config: { apiKey: string; timeoutMs: number }, fetchImpl?: typeof fetch): OpenAI {
  return new OpenAI({
    fetch: fetchImpl ?? providerFetch,
    apiKey: config.apiKey,
    baseURL: OPENAI_API_BASE_URL,
    // Nothing is read from OPENAI_ORG_ID / OPENAI_PROJECT_ID: the service-account key is the whole identity.
    organization: null,
    project: null,
    adminAPIKey: null,
    webhookSecret: null,
    maxRetries: 0,
    timeout: config.timeoutMs,
    logLevel: 'off',
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Structured output: the Responses API with a strict JSON Schema text format, one reasoning effort per role.
// The adapter's instructions are the `instructions`; its untrusted-data envelope is the one user input item; its schema
// is the strict text format (`additionalProperties: false`, every property required - the shape the adapters were
// written in for strict mode before S8A-03). Enforcement stays where it always also was: each adapter's own fail-closed
// parser and validator. Nothing the model returns is trusted because of the format.
// ---------------------------------------------------------------------------------------------------------------

export interface OpenAIStructuredRole {
  readonly model: typeof OPENAI_LUNA_MODEL;
  readonly reasoningEffort: OpenAIReasoningEffort;
  /** The text format's name (`^[a-zA-Z0-9_-]{1,64}$`): the role, lower-case. */
  readonly schemaName: string;
}

/** A text part of an input message; the mark says that everything up to its end will be sent again. */
export interface OpenAIInputText { type: 'input_text'; text: string; prompt_cache_breakpoint?: { mode: 'explicit' } }

export interface OpenAIResponsesRequest {
  model: string;
  /** Absent for the Personal reply, whose instructions lead `input` where their end can be marked for reuse. */
  instructions?: string;
  input: string | Array<{ role: 'user' | 'assistant' | 'developer'; content: string | OpenAIInputText[] }>;
  /** `explicit`: only what is marked is written to the provider's cache. */
  prompt_cache_options?: { mode: 'explicit' };
  max_output_tokens: number;
  reasoning: { effort: OpenAIReasoningEffort };
  text?: { format: { type: 'json_schema'; name: string; schema: Record<string, unknown>; strict: true } };
  store: false;
  /** The non-streaming request; the router adds the streaming fields (OpenAIResponsesStreamRequest) itself. */
  stream?: false;
}

/** The streamed form of the same request (the live call, a VOICE NOTE reply). */
export type OpenAIResponsesStreamRequest = Omit<OpenAIResponsesRequest, 'stream'> & { stream: true; stream_options?: { include_obfuscation: false } };

/** The part of a Responses API answer ANDEEL reads. `output_text` is the SDK's aggregate of the text output items. */
export interface OpenAIResponseShape {
  status?: 'completed' | 'failed' | 'in_progress' | 'cancelled' | 'queued' | 'incomplete' | string;
  incomplete_details?: { reason?: string } | null;
  output_text?: string;
  /** CTKL-01 (§5): read only for a `refusal` content part (the model's own refusal words); no other item is read. */
  output?: ReadonlyArray<{ type?: string; content?: ReadonlyArray<{ type?: string; refusal?: unknown }> | null } | null> | null;
  usage?: {
    input_tokens?: unknown;
    input_tokens_details?: { cached_tokens?: unknown; cache_write_tokens?: unknown } | null;
    output_tokens?: unknown;
    output_tokens_details?: { reasoning_tokens?: unknown } | null;
  } | null;
}

export interface OpenAIResponsesClient {
  responses: {
    create(
      body: OpenAIResponsesRequest,
      options: { timeout: number; maxRetries: 0; signal: AbortSignal },
    ): Promise<OpenAIResponseShape>;
  };
}

/** The answer bound plus the documented reasoning reserve when the role reasons at all. */
export function openAIMaxOutputTokens(answerTokens: number, effort: OpenAIReasoningEffort): number {
  return effort === 'none' ? answerTokens : answerTokens + OPENAI_REASONING_RESERVE_TOKENS;
}

/** A text whose end the next request repeats up to: the provider reuses only what is marked. */
export const openAIMarked = (text: string): OpenAIInputText => ({ type: 'input_text', text, prompt_cache_breakpoint: { mode: 'explicit' } });

/** With nothing to reuse: the two fields as they always were. Otherwise the same text with its reusable ends marked (`instructions` cannot carry a mark). */
function structuredInput({ instructions, data, reusableTo = [] }: StructuredBrainRequest): Pick<OpenAIResponsesRequest, 'instructions' | 'input' | 'prompt_cache_options'> {
  const ends = [...new Set(reusableTo)].filter((end) => end > 0 && end < data.length).slice(-3);
  if (ends.length === 0) return { instructions, input: [{ role: 'user', content: data }] };
  return {
    prompt_cache_options: { mode: 'explicit' },
    input: [
      { role: 'developer', content: [openAIMarked(instructions)] },
      { role: 'user', content: [...ends.map((end, index) => openAIMarked(data.slice(index === 0 ? 0 : ends[index - 1], end))), { type: 'input_text', text: data.slice(ends[ends.length - 1]) }] },
    ],
  };
}

/** One structured request: the adapter's instructions, its data as the one user input, its schema as the strict format. */
export function openAIStructuredRequest(input: StructuredBrainRequest, role: OpenAIStructuredRole): OpenAIResponsesRequest {
  return {
    model: role.model,
    ...structuredInput(input),
    max_output_tokens: openAIMaxOutputTokens(input.maxTokens, role.reasoningEffort),
    reasoning: { effort: role.reasoningEffort },
    text: { format: { type: 'json_schema', name: role.schemaName, schema: openAIStrictSchema(input.schema) as Record<string, unknown>, strict: true } },
    store: false,
  };
}

/**
 * The text of exactly one COMPLETED answer, or `undefined`. An incomplete answer (the output bound reached, a content
 * filter), a failed, cancelled or still-running one, or empty text is never parsed into a partial answer.
 */
export function openAIResponseContent(response: OpenAIResponseShape): string | undefined {
  if (response?.status === 'failed') throw new BrainUnavailableError('OpenAI reported a failed response.');
  const content = response?.output_text;
  return response?.status === 'completed' && typeof content === 'string' && content.trim().length > 0 ? content : undefined;
}

/** What the provider reported, read without guessing: `null` is unknown, never zero. */
export function openAIResponseUsage(response: OpenAIResponseShape): StructuredBrainUsage | null {
  const usage = response?.usage;
  if (!usage || typeof usage !== 'object') return null;
  const n = (value: unknown): number | null => (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null);
  return {
    inputTokens: n(usage.input_tokens),
    cachedInputTokens: n(usage.input_tokens_details?.cached_tokens),
    outputTokens: n(usage.output_tokens),
    reasoningTokens: n(usage.output_tokens_details?.reasoning_tokens),
  };
}

/** The OpenAI implementation of the structured brain seam over one (accounted) Responses client. */
export function openAIStructuredBrain(client: OpenAIResponsesClient, role: OpenAIStructuredRole): StructuredBrainClient {
  return {
    async complete(request, options): Promise<StructuredBrainCompletion> {
      const response = await client.responses.create(openAIStructuredRequest(request, role), options);
      return { content: restoreOpenAIOptional(openAIResponseContent(response), request.schema), usage: openAIResponseUsage(response) };
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------
// CTKL-01 (QAN-BL-INTEL-12, the real-provider verification of 2026-12-05): OpenAI strict structured output requires every
// object property to be listed as required (an optional value is expressed as nullable) and rejects some keywords
// (`uniqueItems`); five roles' schemas were answered HTTP 400 `invalid_json_schema`. The role's OWN schema is unchanged
// (DeepSeek and every decoder keep it): the OpenAI request carries its strict form, and the answer is mapped back - a
// `null` for a property the role's schema made optional (and does not itself allow null) is removed, so the role's own
// decoder sees exactly the shape it always validated. A dropped keyword is never trusted: every decoder re-checks its
// output (e.g. the Shared recall decoder refuses duplicate refs).
// ---------------------------------------------------------------------------------------------------------------

type JsonSchemaNode = Record<string, unknown>;
const isSchemaNode = (value: unknown): value is JsonSchemaNode => value !== null && typeof value === 'object' && !Array.isArray(value);
const OPENAI_STRICT_UNSUPPORTED = new Set(['uniqueItems']);

function allowsNull(node: unknown): boolean {
  if (!isSchemaNode(node)) return false;
  if (node.type === 'null' || (Array.isArray(node.type) && node.type.includes('null'))) return true;
  if (Array.isArray(node.enum) && node.enum.includes(null)) return true;
  return Array.isArray(node.anyOf) && node.anyOf.some(allowsNull);
}

function nullable(node: JsonSchemaNode): JsonSchemaNode {
  if (allowsNull(node)) return node;
  if (typeof node.type === 'string' || Array.isArray(node.type)) {
    const types = Array.isArray(node.type) ? node.type : [node.type];
    return { ...node, type: [...types, 'null'], ...(Array.isArray(node.enum) ? { enum: [...node.enum, null] } : {}) };
  }
  return { anyOf: [node, { type: 'null' }] };
}

/** The strict form OpenAI accepts of a role's JSON schema (every property required; optional ones nullable). */
export function openAIStrictSchema(schema: unknown): unknown {
  if (Array.isArray(schema)) return schema.map(openAIStrictSchema);
  if (!isSchemaNode(schema)) return schema;
  const out: JsonSchemaNode = {};
  for (const [key, value] of Object.entries(schema)) {
    if (OPENAI_STRICT_UNSUPPORTED.has(key)) continue;
    out[key] = key === 'properties' || key === 'enum' || key === 'const' || key === 'required' ? value : openAIStrictSchema(value);
  }
  if (isSchemaNode(schema.properties)) {
    const required = new Set(Array.isArray(schema.required) ? schema.required as string[] : []);
    const properties: JsonSchemaNode = {};
    for (const [name, child] of Object.entries(schema.properties)) {
      const strict = openAIStrictSchema(child);
      properties[name] = required.has(name) || !isSchemaNode(strict) ? strict : nullable(strict);
    }
    out.properties = properties;
    out.required = Object.keys(properties);
    if (out.additionalProperties === undefined) out.additionalProperties = false;
  }
  return out;
}

function stripOptionalNulls(value: unknown, schema: unknown): unknown {
  if (!isSchemaNode(schema)) return value;
  if (Array.isArray(value)) return isSchemaNode(schema.items) ? value.map((item) => stripOptionalNulls(item, schema.items)) : value;
  if (!isSchemaNode(value) || !isSchemaNode(schema.properties)) return value;
  const required = new Set(Array.isArray(schema.required) ? schema.required as string[] : []);
  const out: JsonSchemaNode = {};
  for (const [name, item] of Object.entries(value)) {
    const child = schema.properties[name];
    if (item === null && !required.has(name) && child !== undefined && !allowsNull(child)) continue;
    out[name] = child === undefined ? item : stripOptionalNulls(item, child);
  }
  return out;
}

/** The answer in the role's own shape: an optional property OpenAI returned as null is absent. Unparseable stays as is. */
export function restoreOpenAIOptional(content: string | undefined, schema: unknown): string | undefined {
  if (content === undefined) return content;
  try { return JSON.stringify(stripOptionalNulls(JSON.parse(content), schema)); } catch { return content; }
}
