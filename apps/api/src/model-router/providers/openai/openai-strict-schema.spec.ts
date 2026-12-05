// CTKL-01 (QAN-BL-INTEL-12): the strict form of a role's schema OpenAI accepts, and the answer mapped back to the role's
// own shape. Pure functions; no provider call.
import { openAIStrictSchema, openAIStructuredRequest, restoreOpenAIOptional } from './openai-client';
import { sharedKnowledgeRecallSchema } from '../../../shared-world/brain-shared-knowledge-recall';

type Node = Record<string, unknown>;
/** Every object node lists every property as required and keeps additionalProperties false; no unsupported keyword. */
function assertStrict(node: unknown, path = '$'): void {
  if (Array.isArray(node)) { node.forEach((item, i) => assertStrict(item, `${path}[${i}]`)); return; }
  if (node === null || typeof node !== 'object') return;
  const n = node as Node;
  expect([path, 'uniqueItems' in n]).toEqual([path, false]);
  if (n.properties && typeof n.properties === 'object') {
    expect([path, [...(n.required as string[])].sort()]).toEqual([path, Object.keys(n.properties as Node).sort()]);
    expect([path, n.additionalProperties]).toEqual([path, false]);
    Object.entries(n.properties as Node).forEach(([k, v]) => assertStrict(v, `${path}.${k}`));
  }
  for (const key of ['items', 'anyOf']) if (key in n) assertStrict(n[key], `${path}.${key}`);
}

const ROLE_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['kind', 'items'],
  properties: {
    kind: { type: 'string', enum: ['A', 'B'] },
    note: { type: 'string', maxLength: 40 },
    already: { type: ['string', 'null'] },
    items: { type: 'array', uniqueItems: true, items: {
      type: 'object', additionalProperties: false, required: ['id'],
      properties: { id: { type: 'string' }, domain: { type: 'string', enum: ['WORK', 'HOME'] } },
    } },
  },
};

describe('CTKL-01 QAN-BL-INTEL-12 OpenAI strict structured output', () => {
  it('makes every property required, optional ones nullable, and drops uniqueItems - without touching the role schema', () => {
    const before = JSON.stringify(ROLE_SCHEMA);
    const strict = openAIStrictSchema(ROLE_SCHEMA) as Node;
    assertStrict(strict);
    const props = strict.properties as Record<string, Node>;
    expect(props.kind).toEqual({ type: 'string', enum: ['A', 'B'] });
    expect(props.note).toEqual({ type: ['string', 'null'], maxLength: 40 });
    expect(props.already).toEqual({ type: ['string', 'null'] });
    expect(((props.items.items as Node).properties as Record<string, Node>).domain).toEqual({ type: ['string', 'null'], enum: ['WORK', 'HOME', null] });
    expect(JSON.stringify(ROLE_SCHEMA)).toBe(before);
  });

  it('maps the answer back: a null for an optional property is absent; a null the role allows stays; unparseable stays', () => {
    const answer = JSON.stringify({ kind: 'A', note: null, already: null, items: [{ id: 'x', domain: null }, { id: 'y', domain: 'WORK' }] });
    expect(JSON.parse(restoreOpenAIOptional(answer, ROLE_SCHEMA)!)).toEqual({ kind: 'A', already: null, items: [{ id: 'x' }, { id: 'y', domain: 'WORK' }] });
    expect(restoreOpenAIOptional('not json', ROLE_SCHEMA)).toBe('not json');
    expect(restoreOpenAIOptional(undefined, ROLE_SCHEMA)).toBeUndefined();
  });

  it('the request carries the strict form (the Shared recall schema loses uniqueItems; its decoder still refuses duplicates)', () => {
    const schema = sharedKnowledgeRecallSchema({ knowledge: [{ ref: 'K1' }, { ref: 'K2' }] } as never);
    const request = openAIStructuredRequest({ instructions: 'i', data: 'd', schema, maxTokens: 64 } as never,
      { model: 'gpt-6-luna', reasoningEffort: 'none', schemaName: 'shared_knowledge_recall' } as never);
    const sent = (request.text as { format: { schema: Node } }).format.schema;
    assertStrict(sent);
    expect(JSON.stringify(schema)).toContain('uniqueItems');
  });
});
