// Smoke-only PostgreSQL transport substitutes for the foreground Supabase
// PostgREST boundaries used by the Full Intelligence End-to-End Runtime smoke:
//
//   * SupabaseDataApiService / MemoryDataApiService (authenticated channel)
//   * SupabaseServiceRoleApiService (server conversation authority channel)
//
// The production repositories (ConversationRepository, MemoryRepository,
// HypothesisRepository, ConfidenceRepository, HimRepository) stay REAL and
// unchanged above these adapters; CI provides PostgreSQL 17 without PostgREST,
// so each adapter executes the identical canonical reads and SECURITY DEFINER
// RPCs directly through the shared transaction-scoped pg client, with the same
// per-request role that PostgREST would set. The translation below is bounded
// to exactly the request shapes those frozen production repositories emit and
// fails closed on anything else.
//
// These adapters contain NO business logic and decide NO intelligence policy:
// filtering, ordering, limits and field lists are the production repositories'
// own; ownership comes from RLS plus the canonical definer commands; and every
// write authority remains a canonical database function. No derived table is
// ever written directly here — the table path is SELECT-only by construction.
import { PERSONAL_REPLY_SERVICE_ROLE_RPCS } from '../personal-reply/production-personal-reply';
import type { SmokeDbSession, SmokeDbRole } from '../a2-e2e-smoke/smoke-db';

const READABLE_TABLES = new Set([
  'conversation_sessions',
  'conversation_turns',
  'memories',
  'hypotheses',
  'confidence_evaluations',
  // IP-IMP-01: the owner's canonical Interaction Preferences record (migration 0153), read once per eligible turn.
  'interaction_preferences',
  // CROSS-TOPIC-KNOWLEDGE-LINKS-01 Task 6 (0229 / O-4, the S8A-03 CP2 §9.3 amendment): the degraded Memory read reads the
  // owner's living state (memory_id, temporal, ended_at) of the Memories it would serve, under RLS, so an ended fact is served
  // HISTORICAL; production reads this table, and when the read fails the degraded selection serves nothing (by design).
  'memory_retrieval_profiles',
]);
const AUTHENTICATED_RPC_ALLOWLIST = new Set([
  'create_conversation_session_v1',
  'create_user_conversation_turn',
  'read_him_intelligence_snapshot_v1',
  // QHIA-005: the one-request QHIA-004 batch transport for the foreground
  // hbs.reflection selective read (migration 0054, read-only).
  'read_him_contextual_current_intelligence_batch_v1',
  // QHIA-009/QHIA-010/QHIA-011: the ONE cross-context foreground aggregate
  // transport (migration 0060 aggregate v3, read-only). It wraps the
  // already-proven migration-0059 aggregate v2 - itself wrapping the
  // migration-0058 aggregate v1 over the migration-0056 Situation-stress and
  // migration-0057 Decision-attention authorities, plus the migration-0059
  // Goal-motivation authority - and the migration-0060
  // Relationship-communication authority server-side, all of which compose the
  // QHIA-006 relevance authority with the QHIA-004 batch authority. So no
  // binding-read request, no separate per-channel request, and no dormant
  // hse.self-confidence, Situation-bound Motivation, or sibling HRS read
  // appears anywhere on this allowlist.
  //
  // The retired aggregate-v1 and aggregate-v2 endpoints and the four direct
  // per-channel RPCs are deliberately ABSENT. They remain canonical database
  // authorities, independently verified by their own migrations and verifiers;
  // this allowlist is smoke-only and describes the exact foreground transport
  // the production Orchestrator is supposed to use. Keeping any of them here
  // would let a regression back to a retired request shape pass unnoticed, and
  // the transport census below would have nothing to catch.
  'read_him_session_cross_context_foreground_v3',
  // QHIA-012: the ONE optional Brain Context foreground read (migration 0061,
  // read-only). It resolves the immediately preceding canonical USER turn, that
  // turn's durable typed materialization, and the CURRENT QHIA-006 binding
  // revalidation server-side, in one request.
  //
  // The service-role background source and the managed durable completion are
  // deliberately ABSENT from this authenticated allowlist: they are background
  // authorities the foreground must never be able to reach, and leaving them off
  // is what makes "the foreground materializes nothing and rereads no metric"
  // checkable rather than assumed.
  'read_him_brain_context_for_turn_v1',
  // QHIA-011A: the explicit session context activation command (migration
  // 0055 set), reached ONLY through the new authenticated product application
  // entry during smoke SETUP - never from a conversation turn.
  //
  // It is on this allowlist so the smoke can prove, by census, that the
  // deliberate explicit activation really executed against real PostgreSQL
  // exactly once, rather than being silently refused. Its sibling clear and
  // read commands are deliberately ABSENT: this smoke performs neither, and
  // leaving them off is what makes "the activation entry is a separate
  // one-shot product command, not a per-turn foreground request" checkable.
  'set_him_session_context_binding_v1',
  // ISR-01 Stage 5 (CA-S5-07): the owner-scoped Readings read (0227) and the evidence-reliance read (0151) that the old
  // Personal reply issued are deliberately ABSENT. The reply's one knowledge read is a service-role authority (0292), so a
  // regression to either request is refused here and named.
]);
const SERVICE_ROLE_RPC_ALLOWLIST = new Set([
  'claim_conversation_turn',
  // QIR-006: canonical finalization runs through the versioned migration-0063
  // authority (the retired pre-0063 finalization signature is deliberately
  // absent - it is a revoked tombstone and must never be reachable).
  //
  // ISR-01 Stage 5 (CA-S5-04): the formal Question selection command is
  // deliberately ABSENT. The Personal reply no longer selects or reserves a
  // formal Question, so a regression that asks for one is refused and named.
  'finalize_conversation_turn_v2',
  // Protection & Memory Control (0317): a reply a model wrote is saved only while what it rests on stands.
  'finalize_conversation_turn_v3',
  'fail_conversation_turn',
  // CROSS-TOPIC-KNOWLEDGE-LINKS-01 (migration 0215): the Readings a reply received, recorded for the OPEN turn before it
  // completes - ConversationRepository.recordReadingSupply, called by the Orchestrator only when Readings were included.
  'record_turn_reading_supply_v2',
  // ISR-01 Stage 5 (0293): and the Memories the same FINAL request carried (recordMemorySupply), before the same completion.
  'record_turn_memory_supply_v1',
  // ISR-01 Stage 5 (CA-S5-07): what the ONE Personal request builder reads and records.
  ...PERSONAL_REPLY_SERVICE_ROLE_RPCS,
]);
const IDENTIFIER = /^[a-z_][a-z0-9_]*$/u;
const SELECT_LIST = /^[a-z_][a-z0-9_,]*$/u;
// MEM-AR-01C (migration 0152): the ONE resource embed the production Memory reads use. It is pinned here verbatim - not
// imported from production - so a changed or additional embed fails closed instead of being silently translated. It is
// accepted only on `memories`, only as the last item of a plain column list, and is answered as PostgREST answers the
// one-to-one relationship memory_subject_attributions.(memory_id, user_id) -> memories.(id, user_id): one object
// `{ subject }`, or null when the Memory has no attribution. The correlated read runs in the same request under the
// caller's role, so the attribution table's own RLS (owner only) applies exactly as it would behind PostgREST.
const MEMORY_SUBJECT_EMBED_TABLE = 'memories';
const MEMORY_SUBJECT_EMBED = 'memory_subject_attributions(subject)';
const MEMORY_SUBJECT_EMBED_SQL =
  "(SELECT json_build_object('subject', attribution.subject) FROM public.memory_subject_attributions attribution"
  + ' WHERE attribution.memory_id = memories.id AND attribution.user_id = memories.user_id) AS memory_subject_attributions';
// S8B-03 CP1 (migration 0186): MemoryRepository's reads add the ONE further embed, pinned here the same way and accepted
// only directly after the subject embed, on `memories`, as the last item. It is answered as PostgREST answers the
// one-to-many relationship memory_typed_confirmations.(memory_id, user_id) -> memories.(id, user_id): an array of
// `{ memory_id }`, empty when the Memory has no typed confirmation, read under the caller's role and the table's own RLS.
const MEMORY_TYPED_CONFIRMATION_EMBED = 'memory_typed_confirmations(memory_id)';
const MEMORY_TYPED_CONFIRMATION_EMBED_SQL =
  "COALESCE((SELECT json_agg(json_build_object('memory_id', confirmation.memory_id) ORDER BY confirmation.source_turn_id)"
  + ' FROM public.memory_typed_confirmations confirmation'
  + " WHERE confirmation.memory_id = memories.id AND confirmation.user_id = memories.user_id), '[]'::json) AS memory_typed_confirmations";

/**
 * Smoke-only record of every request shape this substitute refused. A refusal inside an optional or fail-closed
 * production path surfaces upstream only as that path's generic failure (for a conversation turn,
 * "Conversation generation failed."), so the smokes print these on failure to name the exact unsupported shape.
 * Production is unaware of it and unaffected by it.
 */
const refusedRequestShapes: string[] = [];
export function refusedSmokeRequestShapes(): readonly string[] {
  return [...refusedRequestShapes];
}

/**
 * Smoke-only authenticated RPC transport census.
 *
 * It records what the frozen PRODUCTION repositories actually ASKED this
 * substitute for - before any allowlist decision - and, separately, what
 * actually completed against real PostgreSQL. Both halves matter:
 *
 *   * recording the ATTEMPT before the allowlist check makes "zero direct
 *     per-channel foreground attempts" a claim about production behaviour
 *     rather than a restatement of what this allowlist happens to permit;
 *   * recording COMPLETION separately is what distinguishes "the RPC really
 *     ran and returned an authoritative answer" from "the RPC was rejected and
 *     an optional foreground enrichment silently degraded" - two states that a
 *     pass/fail smoke result alone cannot tell apart.
 *
 * This is verification instrumentation and lives entirely inside the
 * verification-only PostgREST substitute: no production service, repository,
 * or orchestrator is instrumented, and nothing here changes what production
 * requests or how it behaves.
 */
export class SmokeAuthenticatedRpcCensus {
  private readonly attempted = new Map<string, number>();
  private readonly completed = new Map<string, number>();
  private readonly failed = new Map<string, number>();

  private static bump(counts: Map<string, number>, name: string): void {
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }

  recordAttempt(name: string): void { SmokeAuthenticatedRpcCensus.bump(this.attempted, name); }
  recordCompletion(name: string): void { SmokeAuthenticatedRpcCensus.bump(this.completed, name); }
  recordFailure(name: string): void { SmokeAuthenticatedRpcCensus.bump(this.failed, name); }

  attempts(name: string): number { return this.attempted.get(name) ?? 0; }
  completions(name: string): number { return this.completed.get(name) ?? 0; }
  failures(name: string): number { return this.failed.get(name) ?? 0; }
  attemptedNames(): string[] { return [...this.attempted.keys()].sort(); }
}

function unsupported(detail: string): never {
  refusedRequestShapes.push(detail);
  throw new Error(`FULL_INTELLIGENCE_E2E_UNSUPPORTED_DATA_API_REQUEST:${detail}`);
}

function identifier(value: string): string {
  if (!IDENTIFIER.test(value)) unsupported('identifier');
  return value;
}

interface TranslatedQuery {
  text: string;
  values: unknown[];
}

/**
 * Bounded translation of the exact PostgREST read-query dialect the frozen
 * production repositories use (eq / neq / not.eq / gt / is.null / in.(...) filters,
 * the two production `or=` shapes, order and limit). Anything outside that
 * dialect fails closed. This is transport plumbing only — every SELECT shape
 * originates verbatim in a production repository.
 */
export function translateTableRead(table: string, queryString: string): TranslatedQuery {
  if (!READABLE_TABLES.has(table)) unsupported(`table:${table}`);
  const params = new URLSearchParams(queryString);
  const values: unknown[] = [];
  const conditions: string[] = [];
  let columns = '*';
  let orderBy = '';
  let limit = '';

  const bind = (value: unknown): string => {
    values.push(value);
    return `$${values.length}`;
  };

  const simpleCondition = (column: string, expression: string): string => {
    const col = identifier(column);
    if (expression.startsWith('eq.')) return `${col} = ${bind(expression.slice(3))}`;
    if (expression.startsWith('not.eq.')) return `${col} <> ${bind(expression.slice(7))}`;
    // The conversation window's USER page (ISR-01 Stage 5): PostgREST's own spelling of 'not equal'.
    if (expression.startsWith('neq.')) return `${col} <> ${bind(expression.slice(4))}`;
    if (expression.startsWith('gt.')) return `${col} > ${bind(expression.slice(3))}`;
    if (expression === 'is.null') return `${col} IS NULL`;
    if (expression.startsWith('in.(') && expression.endsWith(')')) {
      const items = expression.slice(4, -1).split(',').filter((item) => item.length > 0);
      if (items.length === 0) unsupported('empty-in-list');
      return `${col} IN (${items.map((item) => bind(item)).join(', ')})`;
    }
    return unsupported(`filter:${expression.split('.')[0] ?? expression}`);
  };

  // The two exact production `or=` shapes:
  //   (expires_at.is.null,expires_at.gt.<ts>)          — MemoryRepository
  //   (and(target_id.eq.<id>,target_version.eq.<v>),…) — ConfidenceRepository
  const orCondition = (expression: string): string => {
    if (!expression.startsWith('(') || !expression.endsWith(')')) unsupported('or-shape');
    const inner = expression.slice(1, -1);
    if (inner.startsWith('and(')) {
      const groups = [...inner.matchAll(/and\(([a-z_]+)\.eq\.([^,()]+),([a-z_]+)\.eq\.([^,()]+)\)/gu)];
      if (groups.length === 0 || groups.map((group) => group[0]).join(',') !== inner) unsupported('or-and-shape');
      return `(${groups
        .map((group) => `(${identifier(group[1])} = ${bind(group[2])} AND ${identifier(group[3])} = ${bind(group[4])})`)
        .join(' OR ')})`;
    }
    const terms = inner.split(',');
    if (terms.length < 2) unsupported('or-term-count');
    return `(${terms
      .map((term) => {
        const dot = term.indexOf('.');
        if (dot <= 0) unsupported('or-term');
        return simpleCondition(term.slice(0, dot), term.slice(dot + 1));
      })
      .join(' OR ')})`;
  };

  for (const [key, value] of params.entries()) {
    if (key === 'select') {
      const withConfirmations = `,${MEMORY_SUBJECT_EMBED},${MEMORY_TYPED_CONFIRMATION_EMBED}`;
      const confirmed = table === MEMORY_SUBJECT_EMBED_TABLE && value.endsWith(withConfirmations);
      const embedded = confirmed || (table === MEMORY_SUBJECT_EMBED_TABLE && value.endsWith(`,${MEMORY_SUBJECT_EMBED}`));
      const plain = confirmed ? value.slice(0, -withConfirmations.length) : embedded ? value.slice(0, -(MEMORY_SUBJECT_EMBED.length + 1)) : value;
      if (!SELECT_LIST.test(plain)) unsupported('select');
      columns = plain.split(',').map((column) => identifier(column)).join(', ');
      if (embedded) columns = `${columns}, ${MEMORY_SUBJECT_EMBED_SQL}`;
      if (confirmed) columns = `${columns}, ${MEMORY_TYPED_CONFIRMATION_EMBED_SQL}`;
    } else if (key === 'order') {
      orderBy = ` ORDER BY ${value
        .split(',')
        .map((segment) => {
          const [column, direction] = segment.split('.');
          if (direction !== 'asc' && direction !== 'desc') unsupported('order');
          return `${identifier(column)} ${direction.toUpperCase()}`;
        })
        .join(', ')}`;
    } else if (key === 'limit') {
      if (!/^\d{1,6}$/u.test(value)) unsupported('limit');
      limit = ` LIMIT ${Number(value)}`;
    } else if (key === 'or') {
      conditions.push(orCondition(value));
    } else {
      conditions.push(simpleCondition(key, value));
    }
  }

  const where = conditions.length > 0 ? ` WHERE ${conditions.join(' AND ')}` : '';
  return { text: `SELECT ${columns} FROM public.${table}${where}${orderBy}${limit}`, values };
}

function rpcCall(name: string, body: Record<string, unknown>): TranslatedQuery {
  const entries = Object.entries(body);
  const args = entries
    .map(([key], index) => `${identifier(key)} => $${index + 1}`)
    .join(', ');
  return {
    text: `SELECT * FROM public.${identifier(name)}(${args})`,
    values: entries.map(([, value]) => value),
  };
}

/**
 * Authenticated PostgREST channel substitute. Structurally compatible with
 * SupabaseDataApiService and MemoryDataApiService: request(accessToken, path,
 * init). The access token is transport metadata only — the authenticated
 * identity is the transaction-local request.jwt.claims the harness set, which
 * is exactly what PostgREST derives the JWT into for auth.uid()/RLS.
 */
export class PgAuthenticatedDataApiAdapter {
  // Smoke-only observability of this substitute's own traffic. Production is
  // unaware of it and unaffected by it.
  readonly rpcCensus = new SmokeAuthenticatedRpcCensus();

  constructor(private readonly db: SmokeDbSession) {}

  async request<T>(_accessToken: string, path: string, init: RequestInit = {}): Promise<T> {
    return executePostgrestRequest<T>(this.db, 'authenticated', AUTHENTICATED_RPC_ALLOWLIST, path, init, this.rpcCensus);
  }
}

/**
 * Server-only conversation authority channel substitute. Structurally
 * compatible with SupabaseServiceRoleApiService: rpc(name, body) with the
 * service_role transport identity and no user credential.
 */
export class PgConversationServiceRoleApiAdapter {
  constructor(private readonly db: SmokeDbSession) {}

  async rpc<T>(name: string, body: Record<string, unknown>): Promise<T> {
    if (!SERVICE_ROLE_RPC_ALLOWLIST.has(name)) unsupported(`service-role-rpc:${name}`);
    const { text, values } = rpcCall(name, body);
    return (await this.db.asRole('service_role', text, values)) as T;
  }
}

async function executePostgrestRequest<T>(
  db: SmokeDbSession,
  role: SmokeDbRole,
  rpcAllowlist: ReadonlySet<string>,
  path: string,
  init: RequestInit,
  census?: SmokeAuthenticatedRpcCensus,
): Promise<T> {
  if (path.startsWith('rpc/')) {
    const name = path.slice('rpc/'.length);
    // Recorded BEFORE the allowlist decision: this counts what production
    // asked for, so a request this substitute refuses is still observable.
    census?.recordAttempt(name);
    try {
      if (!rpcAllowlist.has(name)) unsupported(`rpc:${name}`);
      if ((init.method ?? 'POST') !== 'POST' || typeof init.body !== 'string') unsupported('rpc-method');
      const body = JSON.parse(init.body) as Record<string, unknown>;
      const { text, values } = rpcCall(name, body);
      const rows = (await db.asRole(role, text, values)) as T;
      census?.recordCompletion(name);
      return rows;
    } catch (error) {
      census?.recordFailure(name);
      throw error;
    }
  }
  if (init.method && init.method !== 'GET') unsupported('table-method');
  const queryIndex = path.indexOf('?');
  const table = queryIndex === -1 ? path : path.slice(0, queryIndex);
  const queryString = queryIndex === -1 ? '' : path.slice(queryIndex + 1);
  const { text, values } = translateTableRead(identifier(table), queryString);
  return (await db.asRole(role, text, values)) as T;
}
