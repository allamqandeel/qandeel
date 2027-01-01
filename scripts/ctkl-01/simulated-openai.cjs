'use strict';
// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (CTKL-01) — the LOCAL OpenAI stand-in for the zero-cost harness proof (operator-only; never a
// CI step; never imported by production code). Preloaded with `node --require` AFTER scripts/ctkl-01/openai-guard.cjs, it
// installs itself as the guard's TRANSPORT, so every simulated request still passes the guard's URL / model / byte / attempt
// / cost checks and is reserved, settled and recorded exactly as a paid one would be. Nothing leaves the process.
//
// It is NOT a model and proves no quality. It proves that the driver composes the REAL production code paths (the SDK client,
// the accounted transports, the routers, the embedder, the role adapters and their own fail-closed validators), that the
// stream is consumed and released, and that the harness measures, counts and prices correctly:
//   /v1/embeddings  one unit-normalised vector per input, of exactly the requested `dimensions`, built from hashed character
//                   trigrams of the text (seeded by the text, deterministic): lexically close texts land close, so the
//                   retrieval metrics are non-trivial, but a paraphrase with no shared letters does NOT (that is the paid
//                   run's question). usage.prompt_tokens = ceil(bytes / 3) per input.
//   /v1/responses   plain text: a fixed synthetic reply in the language of the last user item (non-stream JSON, or SSE with
//                   output_text deltas then response.completed with usage). json_schema: a minimal object that satisfies
//                   the request's strict schema (a per-schema builder when one is registered below, else the generic
//                   synthesiser); a schema it cannot satisfy gets status `incomplete` (max_output_tokens), so the role
//                   records its own failure. usage.input_tokens = ceil(bodyBytes / 3.2); output = ceil(textBytes / 3) plus a
//                   fixed synthetic reasoning count per effort. Latency is synthetic and grows with the request size.
const guard = globalThis.__CTKL01_OPENAI_GUARD__;
if (!guard) throw new Error('CTKL01_SIMULATED: scripts/ctkl-01/openai-guard.cjs must be preloaded first');
if (!guard.simulated) throw new Error('CTKL01_SIMULATED: the stand-in may be loaded only in simulated mode (CTKL_SIMULATED=1)');

const counts = { responses: 0, streams: 0, structured: 0, structuredIncomplete: 0, embeddings: 0, vectors: 0 };
const REASONING_TOKENS = { none: 0, low: 120, medium: 480, high: 1200, xhigh: 2400, max: 4000 };
const sleep = (ms, signal) => new Promise((resolve, reject) => {
  if (signal?.aborted) { reject(Object.assign(new Error('The operation was aborted.'), { name: 'AbortError' })); return; }
  const t = setTimeout(resolve, process.env.CTKL_SIMULATED_LATENCY === 'none' ? 0 : ms);
  signal?.addEventListener('abort', () => { clearTimeout(t); reject(Object.assign(new Error('The operation was aborted.'), { name: 'AbortError' })); }, { once: true });
});

// ------------------------------------------------------------------------------------------------ deterministic hashing
function fnv1a(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function vectorOf(text, dimensions) {
  const v = new Float64Array(dimensions);
  const norm = ` ${text.toLowerCase().replace(/[ً-ْـ]/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
  for (let i = 0; i + 3 <= norm.length; i += 1) {
    const rand = mulberry32(fnv1a(norm.slice(i, i + 3)));
    for (let k = 0; k < 8; k += 1) v[Math.floor(rand() * dimensions)] += rand() < 0.5 ? -1 : 1;
  }
  // A small text-seeded component, so no vector is ever zero and identical trigram bags still differ slightly.
  const rand = mulberry32(fnv1a(text));
  for (let i = 0; i < dimensions; i += 1) v[i] += (rand() - 0.5) * 0.05;
  let n = 0; for (let i = 0; i < dimensions; i += 1) n += v[i] * v[i];
  n = Math.sqrt(n) || 1;
  return Array.from(v, (x) => Number((x / n).toFixed(7)));
}

// ------------------------------------------------------------------------------------------------ minimal schema synthesis
function resolveRef(schema, root) {
  let s = schema; let guardDepth = 0;
  while (s && typeof s.$ref === 'string' && guardDepth < 16) {
    const parts = s.$ref.replace(/^#\//u, '').split('/');
    s = parts.reduce((node, key) => node?.[key], root); guardDepth += 1;
  }
  return s;
}
class Unsatisfiable extends Error {}
function synth(schema, root, depth = 0) {
  if (depth > 24) throw new Unsatisfiable('depth');
  const s = resolveRef(schema, root);
  if (!s || typeof s !== 'object') throw new Unsatisfiable('schema');
  if ('const' in s) return s.const;
  if (Array.isArray(s.enum)) { const pick = s.enum.find((x) => x !== null); return pick === undefined ? s.enum[0] : pick; }
  const alternatives = s.anyOf ?? s.oneOf;
  if (Array.isArray(alternatives)) {
    // Prefer the first non-null alternative.
    const ordered = [...alternatives].sort((a, b) => Number(resolveRef(a, root)?.type === 'null') - Number(resolveRef(b, root)?.type === 'null'));
    for (const alt of ordered) { try { return synth(alt, root, depth + 1); } catch (e) { if (!(e instanceof Unsatisfiable)) throw e; } }
    throw new Unsatisfiable('anyOf');
  }
  let type = s.type;
  if (Array.isArray(type)) type = type.find((t) => t !== 'null') ?? 'null';
  switch (type) {
    case 'object': {
      const out = {};
      for (const key of s.required ?? Object.keys(s.properties ?? {})) out[key] = synth(s.properties?.[key] ?? {}, root, depth + 1);
      return out;
    }
    case 'array': {
      const n = Math.max(0, s.minItems ?? 0);
      return Array.from({ length: n }, () => synth(s.items ?? {}, root, depth + 1));
    }
    case 'string': {
      if (s.pattern) throw new Unsatisfiable('pattern');
      if (s.format === 'uuid') return '00000000-0000-4000-8000-000000000000';
      const min = s.minLength ?? 1;
      const text = 'synthetic';
      return text.length >= min ? text.slice(0, Math.max(min, Math.min(text.length, s.maxLength ?? text.length))) : text.padEnd(min, 'x');
    }
    case 'integer': return Math.ceil(s.minimum ?? (s.exclusiveMinimum !== undefined ? s.exclusiveMinimum + 1 : 0));
    case 'number': return s.minimum ?? (s.exclusiveMinimum !== undefined ? s.exclusiveMinimum + 0.5 : 0);
    case 'boolean': return false;
    case 'null': return null;
    default: throw new Unsatisfiable(`type:${String(type)}`);
  }
}
// Per-schema builders: (schema, body, dataText) -> object. Registered by text-format name where the generic synthesiser
// would satisfy the schema but not the adapter's own semantic checks (ids that must name input items, and the like).
const BUILDERS = Object.create(null);
globalThis.__CTKL01_SIMULATED_BUILDERS__ = BUILDERS;
// PUBLIC_SEMANTIC_INTERPRETATION (decodePublicSemanticProposal / decodePublicSemanticAssessment): the region weights must
// sum to exactly 1.00 and a CONSISTENT verdict must carry a placementIntent — one region at weight 1 satisfies both.
BUILDERS.public_semantic_interpretation = (schema) => {
  const intentSchema = schema.properties?.placementIntent;
  const key = intentSchema?.properties?.regions?.items?.properties?.key?.enum?.[0];
  if (key === undefined) throw new Unsatisfiable('public:no-region-key');
  const placementIntent = { regions: [{ key, weight: 1 }] };
  if (schema.properties?.verdict) return { verdict: 'CONSISTENT', placementIntent };
  return { ...synth(schema, schema), placementIntent };
};

// PERSONAL_UNDERSTANDING_CAPTURE (the `aea` stage's zero-cost harness proof): the generic synthesiser answers empty arrays,
// which would leave the apply step and its negative control unexercised. A deterministic stand-in instead: with no known
// item, the whole message (end punctuation trimmed) as ONE first-person PLANNED GOAL fact; with known items, the message
// marks the first known item ENDED. It is not a model and proves nothing about what Luna proposes.
BUILDERS.personal_understanding_capture = (schema, _body, data) => {
  const inner = /<personal_understanding_data>([\s\S]*)<\/personal_understanding_data>/u.exec(data)?.[1];
  if (!inner) throw new Unsatisfiable('capture:no-data');
  const request = JSON.parse(inner);
  const span = String(request.currentUserText ?? '').trim().replace(/[.!?؟،,]+$/u, '');
  const known = Array.isArray(request.known) ? request.known : [];
  const out = { facts: [], context: [], commands: [], memories: [] };
  if (schema.required?.includes('confirmedKnown')) out.confirmedKnown = [];
  if (!span) return out;
  if (known.length === 0) {
    out.facts.push({ statement: span, span, from: [], owner: 'SELF', ownerBasis: 'IN_SPAN', evidence: null, personName: null, personRelation: null, polarity: 'AFFIRMED', modality: 'STATED',
      temporal: 'PLANNED', type: 'GOAL', slot: null, importance: 'USEFUL', days: null, keys: ['synthetic'] });
  } else out.context.push({ handle: known[0].handle, status: 'ENDED', span });
  return out;
};

/** A message's text, whole or in parts (a part whose end is marked for reuse is still the same text). */
const textOf = (content) => (Array.isArray(content) ? content.map((part) => part?.text ?? '').join('') : String(content ?? ''));
function structuredAnswer(body) {
  const format = body.text.format;
  const data = Array.isArray(body.input) ? textOf(body.input.at(-1)?.content) : String(body.input ?? '');
  try {
    const builder = BUILDERS[format.name];
    const value = builder ? builder(format.schema, body, data) : synth(format.schema, format.schema);
    return { ok: true, text: JSON.stringify(value) };
  } catch (e) {
    if (e instanceof Unsatisfiable) return { ok: false, why: e.message };
    throw e;
  }
}

// ------------------------------------------------------------------------------------------------ plain replies
const ARABIC = /[؀-ۿ]/u;
function replyText(body) {
  const items = Array.isArray(body.input) ? body.input : [{ role: 'user', content: String(body.input ?? '') }];
  const last = [...items].reverse().find((m) => m?.role === 'user');
  // A free fixture may answer a plain reply itself (ISR-01 Stage 5: the reply that asks to forget); null keeps the standing one.
  const controlled = BUILDERS.plain_reply?.(body, String(last?.content ?? ''));
  if (controlled) return controlled;
  const arabic = ARABIC.test(String(last?.content ?? ''));
  return arabic ? 'هذا رد تجريبي محاكى من بيئة الاختبار المحلية، لا يصدر عن أي نموذج. كيف كان يومك؟'
    : 'This is a simulated reply from the local test stand-in, not from any model. How did your day go?';
}
function usageOf(bodyBytes, text, effort) {
  const reasoning = REASONING_TOKENS[effort] ?? 0;
  return { input_tokens: Math.ceil(bodyBytes / 3.2), input_tokens_details: { cached_tokens: 0, cache_write_tokens: 0 },
    output_tokens: Math.ceil(Buffer.byteLength(text, 'utf8') / 3) + reasoning, output_tokens_details: { reasoning_tokens: reasoning },
    total_tokens: 0 };
}
const json = (value, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json', 'x-request-id': 'req_simulated' } });

async function simulatedTransport(input, init) {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input?.url;
  const body = JSON.parse(init.body);
  const bodyBytes = Buffer.byteLength(init.body, 'utf8');
  const signal = init.signal ?? undefined;
  // Diagnostics (simulated mode only; synthetic data only): CTKL_SIMULATED_DUMP=<dir> keeps each request body, so a builder
  // can be written against the exact request a production adapter sends.
  if (process.env.CTKL_SIMULATED_DUMP) {
    const fs = require('node:fs'); const path = require('node:path');
    fs.mkdirSync(process.env.CTKL_SIMULATED_DUMP, { recursive: true });
    fs.writeFileSync(path.join(process.env.CTKL_SIMULATED_DUMP, `${Date.now()}-${body.text?.format?.name ?? (url.endsWith('/v1/embeddings') ? 'embeddings' : 'reply')}-${Math.random().toString(36).slice(2, 7)}.json`), init.body);
  }
  if (url.endsWith('/v1/embeddings')) {
    counts.embeddings += 1;
    const inputs = Array.isArray(body.input) ? body.input : [body.input];
    const dimensions = body.dimensions ?? 1536;
    await sleep(15 + Math.round(bodyBytes / 400), signal);
    counts.vectors += inputs.length;
    const promptTokens = inputs.reduce((s, t) => s + Math.ceil(Buffer.byteLength(String(t), 'utf8') / 3), 0);
    return json({ object: 'list', model: body.model, data: inputs.map((t, index) => ({ object: 'embedding', index, embedding: vectorOf(String(t), dimensions) })),
      usage: { prompt_tokens: promptTokens, total_tokens: promptTokens } });
  }
  counts.responses += 1;
  const effort = body.reasoning?.effort ?? 'none';
  const id = `resp_simulated_${counts.responses}`;
  let text; let status = 'completed'; let incomplete = null;
  if (body.text?.format?.type === 'json_schema') {
    counts.structured += 1;
    const answer = structuredAnswer(body);
    if (answer.ok) text = answer.text;
    else { counts.structuredIncomplete += 1; text = ''; status = 'incomplete'; incomplete = { reason: 'max_output_tokens' }; }
  } else text = replyText(body);
  const usage = usageOf(bodyBytes, text, effort);
  usage.total_tokens = usage.input_tokens + usage.output_tokens;
  const response = (s) => ({ id, object: 'response', created_at: Math.floor(Date.now() / 1000), model: body.model, status: s, incomplete_details: incomplete,
    output: text ? [{ id: `msg_${id}`, type: 'message', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text, annotations: [] }] }] : [],
    usage: s === 'in_progress' ? null : usage });
  // Synthetic time to first token: 60 ms + 0.01 ms per request byte (+ reasoning), so the context-size sweep has a slope.
  const firstMs = 60 + Math.round(bodyBytes / 100) + Math.round((REASONING_TOKENS[effort] ?? 0) / 20);
  if (body.stream !== true) {
    await sleep(firstMs + 40, signal);
    return json(response(status));
  }
  counts.streams += 1;
  const encoder = new TextEncoder();
  const chunks = text.match(/[\s\S]{1,6}/gu) ?? [];
  let seq = 0;
  const event = (type, payload) => encoder.encode(`event: ${type}\ndata: ${JSON.stringify({ type, sequence_number: seq++, ...payload })}\n\n`);
  const streamBody = new ReadableStream({
    async start(controller) {
      try {
        controller.enqueue(event('response.created', { response: response('in_progress') }));
        await sleep(firstMs, signal);
        for (const delta of chunks) {
          controller.enqueue(event('response.output_text.delta', { item_id: `msg_${id}`, output_index: 0, content_index: 0, delta }));
          await sleep(4, signal);
        }
        const terminal = status === 'completed' ? 'response.completed' : 'response.incomplete';
        controller.enqueue(event(terminal, { response: response(status) }));
        controller.close();
      } catch (error) { controller.error(error); }
    },
  });
  return new Response(streamBody, { status: 200, headers: { 'content-type': 'text/event-stream', 'x-request-id': 'req_simulated' } });
}

guard.installSimulatedTransport(simulatedTransport);
globalThis.__CTKL01_SIMULATED_OPENAI__ = Object.freeze({ counts, vectorOf, synth });
