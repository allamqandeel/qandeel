// CTKL-01 Task 6 workstream M (personal memory end to end) — the in-process PostgREST stand-in (operator-only; never a CI
// step; never imported by production code). The disposable cluster only (127.0.0.1:55561; never :55492).
//
// Every production transport class stays REAL (MemoryDataApiService, SupabaseDataApiService, SupabaseServiceRoleApiService,
// BackgroundIntelligenceDataApiService, PostResponseIntelligenceRepository): they build their PostgREST URLs and headers
// exactly as in production and call the global fetch, which this module replaces for the emulated origin only. Each request
// is ONE committed transaction on its own pooled connection (PostgREST's shape; concurrent requests stay concurrent):
//   * the service-role key        -> SET LOCAL ROLE service_role (claims {"role":"service_role"});
//   * a synthetic user token      -> SET LOCAL ROLE authenticated, request.jwt.claims {"sub":<user>,"role":"authenticated"}
//                                    (the token is `t6m-user.<uuid>`: synthetic, never a real JWT; the identity it carries is
//                                    what PostgREST would derive from a verified JWT). RLS, grants and SECURITY INVOKER /
//                                    DEFINER behave exactly as behind PostgREST.
// RPC: any public function, named arguments bound by the function's own argument types; the answer is serialized by
// PostgreSQL's JSON functions as PostgREST serializes it (a set as an array, a scalar as a value, a composite as an object).
// Table reads (GET only): a bounded translation of the dialect the production repositories emit (eq / neq / not.eq / gt /
// gte / lt / lte / is.null / in.(...), or=(...), order, limit, the two pinned Memory embeds). An authenticated read runs
// under the caller's role and RLS. A service-role read runs as the owner AFTER checking that service_role holds SELECT on
// every table it touches (hosted service_role has BYPASSRLS; this shared cluster's cluster-global role is left untouched).
// Anything else (a table write, an unknown shape) fails closed and is recorded by name.
// No @types/pg in this repository: the CTKL-01 scripts' convention (ctkl-aea-luna.ts, ctkl-e2e-assemble.ts).
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { Pool } = require('pg');
type PoolClient = Json;

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
export const EMULATED_ORIGIN = 'http://postgrest.t6m.invalid';
export const SERVICE_ROLE_KEY = 't6m-emulated-service-role-not-a-key';
export const PUBLISHABLE_KEY = 't6m-emulated-publishable-not-a-key';
export const userToken = (userId: string) => `t6m-user.${userId}`;

export interface CensusEntry { role: 'service_role' | 'authenticated'; kind: 'rpc' | 'table'; name: string; sub: string | null; ok: boolean }

export class PostgrestEmulator {
  readonly pool: Json;
  readonly census: CensusEntry[] = [];
  readonly refusals: string[] = [];
  readonly errors: string[] = [];
  private readonly procs = new Map<string, { names: string[]; types: string[]; set: boolean; composite: boolean }>();
  private installed = false;

  constructor(connectionString: string) {
    if (!/^postgres:\/\/postgres:postgres@127\.0\.0\.1:55561\/t6m_[a-z0-9_]+$/u.test(connectionString)) throw new Error('emulator: the disposable t6m_ database on 127.0.0.1:55561 only');
    this.pool = new Pool({ connectionString, max: 8 });
  }

  install(): void {
    if (this.installed) return;
    this.installed = true;
    process.env.SUPABASE_URL = EMULATED_ORIGIN;
    process.env.SUPABASE_SERVICE_ROLE_KEY = SERVICE_ROLE_KEY;
    process.env.SUPABASE_PUBLISHABLE_KEY = PUBLISHABLE_KEY;
    const original = globalThis.fetch;
    globalThis.fetch = (async (input: unknown, init: Json = {}) => {
      const url = typeof input === 'string' ? input : String((input as Json)?.url ?? input);
      if (!url.startsWith(`${EMULATED_ORIGIN}/rest/v1/`)) {
        // The only other destination this harness may reach is the provider stand-in, which never uses fetch here.
        void original;
        throw new Error('T6M_NETWORK_FORBIDDEN');
      }
      return this.handle(url.slice(`${EMULATED_ORIGIN}/rest/v1/`.length), init);
    }) as typeof fetch;
  }

  async close(): Promise<void> { await this.pool.end(); }

  /** Owner-role SQL for fixtures and observation (never on a production path). */
  async owner(sql: string, values: unknown[] = []): Promise<Json[]> { return (await this.pool.query(sql, values)).rows; }

  /** One request under an explicit identity (for the SQL-level isolation evidence). */
  async asUser(userId: string, sql: string, values: unknown[] = []): Promise<Json[]> {
    return this.tx({ role: 'authenticated', sub: userId }, (c) => c.query(sql, values).then((r: Json) => r.rows as Json[]));
  }
  async asService(sql: string, values: unknown[] = []): Promise<Json[]> {
    return this.tx({ role: 'service_role', sub: null }, (c) => c.query(sql, values).then((r: Json) => r.rows as Json[]));
  }

  private identity(headers: Record<string, string>): { role: 'service_role' | 'authenticated'; sub: string | null } {
    const auth = headers.Authorization ?? headers.authorization ?? '';
    const apikey = headers.apikey ?? '';
    const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
    if (token === SERVICE_ROLE_KEY && apikey === SERVICE_ROLE_KEY) return { role: 'service_role', sub: null };
    const m = /^t6m-user\.([0-9a-f-]{36})$/u.exec(token);
    if (m && apikey === PUBLISHABLE_KEY) return { role: 'authenticated', sub: m[1] };
    throw new Error('emulator: unknown credential');
  }

  private async tx<T>(id: { role: 'service_role' | 'authenticated'; sub: string | null }, work: (c: PoolClient) => Promise<T>, asOwner = false): Promise<T> {
    const c = await this.pool.connect();
    try {
      await c.query('BEGIN');
      if (!asOwner) await c.query(`SET LOCAL ROLE ${id.role}`);
      await c.query("SELECT set_config('request.jwt.claims', $1, true)", [JSON.stringify(id.sub ? { sub: id.sub, role: id.role } : { role: id.role })]);
      const out = await work(c);
      await c.query('COMMIT');
      return out;
    } catch (error) {
      await c.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally { c.release(); }
  }

  private async handle(path: string, init: Json): Promise<Response> {
    const headers = Object.fromEntries(Object.entries(init.headers ?? {}).map(([k, v]) => [k, String(v)])) as Record<string, string>;
    const [resource, search = ''] = path.split('?');
    let entry: CensusEntry | undefined;
    try {
      const id = this.identity(headers);
      const rpc = resource.startsWith('rpc/');
      entry = { role: id.role, kind: rpc ? 'rpc' : 'table', name: rpc ? resource.slice(4) : resource, sub: id.sub, ok: false };
      this.census.push(entry);
      const value = rpc
        ? await this.rpc(id, resource.slice(4), init)
        : await this.table(id, resource, new URLSearchParams(search), init);
      entry.ok = true;
      return new Response(JSON.stringify(value ?? null), { status: 200, headers: { 'content-type': 'application/json' } });
    } catch (error) {
      const e = error as Json;
      const code = typeof e?.code === 'string' ? e.code : '';
      this.errors.push(`${resource}: ${code} ${String(e?.message ?? error).slice(0, 160)}`);
      // PostgREST: a raised SQLSTATE travels as {code, message}; P0001 / 4xxxx answer 400, permission 403, otherwise 400.
      const status = code === '42501' ? 403 : /^(08|53|57)/u.test(code) ? 503 : 400;
      return new Response(JSON.stringify({ code: code || 'T6M00', message: String(e?.message ?? 'emulated failure').slice(0, 200) }), { status, headers: { 'content-type': 'application/json' } });
    }
  }

  private async procOf(name: string) {
    if (!/^[a-z0-9_]+$/u.test(name)) throw new Error('emulator: bad function name');
    if (!this.procs.has(name)) {
      const rows = await this.owner(`SELECT p.proargnames AS names, p.proargmodes::text[] AS modes, p.proretset AS set,
        (SELECT t.typtype = 'c' FROM pg_type t WHERE t.oid = p.prorettype) AS composite,
        ARRAY(SELECT format_type(t, NULL) FROM unnest(p.proargtypes::oid[]) t) AS types
        FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = $1`, [name]);
      if (rows.length !== 1) throw new Error(`emulator: ${name} is not exactly one function`);
      const r = rows[0];
      const names = ((r.names ?? []) as string[]).filter((_n, i) => !r.modes || ['i', 'b', 'v'].includes(r.modes[i]));
      this.procs.set(name, { names, types: r.types, set: r.set, composite: r.composite });
    }
    return this.procs.get(name)!;
  }

  private async rpc(id: { role: 'service_role' | 'authenticated'; sub: string | null }, name: string, init: Json): Promise<unknown> {
    if ((init.method ?? 'GET') !== 'POST') throw this.refuse(`rpc-method:${name}`);
    const body = init.body ? JSON.parse(init.body) : {};
    const p = await this.procOf(name);
    const values: unknown[] = []; const parts: string[] = [];
    for (const [key, value] of Object.entries(body)) {
      const i = p.names.indexOf(key);
      if (i < 0) throw this.refuse(`rpc-arg:${name}.${key}`);
      const type = p.types[i];
      values.push(value === null || value === undefined ? null : /^jsonb?$/u.test(type) || (typeof value === 'object' && !Array.isArray(value)) ? JSON.stringify(value) : value);
      parts.push(`${key} => $${values.length}::${type}`);
    }
    const call = `public.${name}(${parts.join(', ')})`;
    const sql = p.set ? `SELECT coalesce(json_agg(r), '[]'::json) AS v FROM ${call} r`
      : p.composite ? `SELECT to_json(r) AS v FROM ${call} r`
        : `SELECT to_json(${call}) AS v`;
    const rows: Json[] = await this.tx(id, (c) => c.query(sql, values).then((r: Json) => r.rows as Json[]));
    return rows[0]?.v;
  }

  private static readonly TABLES = new Set(['conversation_sessions', 'conversation_turns', 'memories', 'hypotheses', 'confidence_evaluations', 'interaction_preferences', 'understanding_discussion_focus', 'understanding_contests']);
  private static readonly EMBEDS = new Map([
    ['memory_subject_attributions(subject)', "(SELECT coalesce(json_agg(json_build_object('subject', r.subject)), '[]'::json) FROM public.memory_subject_attributions r WHERE r.memory_id = t.id AND r.user_id = t.user_id) AS memory_subject_attributions"],
    ['memory_typed_confirmations(memory_id)', "(SELECT coalesce(json_agg(json_build_object('memory_id', r.memory_id) ORDER BY r.source_turn_id), '[]'::json) FROM public.memory_typed_confirmations r WHERE r.memory_id = t.id AND r.user_id = t.user_id) AS memory_typed_confirmations"],
  ]);

  private refuse(shape: string): Error { this.refusals.push(shape); return new Error(`T6M_UNSUPPORTED_POSTGREST_SHAPE:${shape}`); }

  private async table(id: { role: 'service_role' | 'authenticated'; sub: string | null }, table: string, query: URLSearchParams, init: Json): Promise<unknown> {
    if ((init.method ?? 'GET') !== 'GET') throw this.refuse(`table-method:${init.method}:${table}`);
    if (!PostgrestEmulator.TABLES.has(table)) throw this.refuse(`table:${table}`);
    const ident = (s: string) => { if (!/^[a-z_][a-z0-9_]*$/u.test(s)) throw this.refuse('identifier'); return `t."${s}"`; };
    const values: unknown[] = []; const where: string[] = [];
    const bind = (v: unknown) => { values.push(v); return `$${values.length}`; };
    const cond = (col: string, expr: string): string => {
      if (expr === 'is.null') return `${ident(col)} IS NULL`;
      if (expr.startsWith('in.(') && expr.endsWith(')')) { const items = expr.slice(4, -1).split(',').filter(Boolean); if (!items.length) throw this.refuse('empty-in'); return `${ident(col)}::text = ANY(${bind(items)}::text[])`; }
      const neg = expr.startsWith('not.eq.');
      if (neg) return `${ident(col)}::text <> ${bind(expr.slice(7))}`;
      const m = /^(eq|neq|gt|gte|lt|lte)\.(.*)$/u.exec(expr);
      if (!m) throw this.refuse(`filter:${expr.split('.')[0]}`);
      const op = { eq: '=', neq: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=' }[m[1]]!;
      // Compare in the column's own type (a timestamp compares as a timestamp), as PostgREST does.
      return `${ident(col)} ${op} ${bind(m[2])}::text::COLTYPE:${col}`;
    };
    let select = '*'; let order = ''; let limit = '';
    const embedsUsed: string[] = [];
    for (const [key, raw] of query) {
      if (key === 'select') {
        const cols: string[] = []; let rest = raw;
        for (const [embed, sql] of PostgrestEmulator.EMBEDS) {
          if (rest.includes(`,${embed}`)) { if (table !== 'memories') throw this.refuse(`embed:${table}`); rest = rest.replace(`,${embed}`, ''); embedsUsed.push(sql); }
        }
        if (!/^[a-z_][a-z0-9_,]*$/u.test(rest) && rest !== '*') throw this.refuse('select');
        cols.push(...(rest === '*' ? ['t.*'] : rest.split(',').map(ident)));
        select = [...cols, ...embedsUsed].join(', ');
        continue;
      }
      if (key === 'order') { order = ` ORDER BY ${raw.split(',').map((o) => { const [c, d, n] = o.split('.'); if (d !== 'asc' && d !== 'desc') throw this.refuse('order'); return `${ident(c)} ${d.toUpperCase()}${n === 'nullslast' ? ' NULLS LAST' : n === 'nullsfirst' ? ' NULLS FIRST' : ''}`; }).join(', ')}`; continue; }
      if (key === 'limit') { if (!/^\d{1,6}$/u.test(raw)) throw this.refuse('limit'); limit = ` LIMIT ${Number(raw)}`; continue; }
      if (key === 'offset') { if (!/^\d{1,6}$/u.test(raw)) throw this.refuse('offset'); limit += ` OFFSET ${Number(raw)}`; continue; }
      if (key === 'or') {
        const inner = /^\((.*)\)$/u.exec(raw)?.[1]; if (!inner) throw this.refuse('or-shape');
        if (inner.startsWith('and(')) {
          // ConfidenceRepository's exact-version shape: (and(a.eq.x,b.eq.y),and(...),...)
          const groups = [...inner.matchAll(/and\(([a-z_]+)\.eq\.([^,()]+),([a-z_]+)\.eq\.([^,()]+)\)/gu)];
          if (groups.length === 0 || groups.map((g) => g[0]).join(',') !== inner) throw this.refuse('or-and-shape');
          where.push(`(${groups.map((g) => `(${cond(g[1], `eq.${g[2]}`)} AND ${cond(g[3], `eq.${g[4]}`)})`).join(' OR ')})`);
          continue;
        }
        where.push(`(${inner.split(',').map((term) => { const d = term.indexOf('.'); if (d <= 0) throw this.refuse('or-term'); return cond(term.slice(0, d), term.slice(d + 1)); }).join(' OR ')})`);
        continue;
      }
      where.push(cond(key, raw));
    }
    // Resolve each compared column's own type from the catalog (no guessing).
    let text = `SELECT ${select} FROM public."${table}" t${where.length ? ` WHERE ${where.join(' AND ')}` : ''}${order}${limit}`;
    const typed = [...text.matchAll(/::COLTYPE:([a-z_][a-z0-9_]*)/gu)].map((m) => m[1]);
    for (const col of new Set(typed)) {
      const [row] = await this.owner(`SELECT format_type(a.atttypid, a.atttypmod) AS t FROM pg_attribute a WHERE a.attrelid = $1::regclass AND a.attname = $2 AND NOT a.attisdropped`, [`public.${table}`, col]);
      if (!row) throw this.refuse(`column:${table}.${col}`);
      text = text.split(`::COLTYPE:${col}`).join(`::${row.t}`);
    }
    const sql = `SELECT coalesce(json_agg(x), '[]'::json) AS v FROM (${text}) x`;
    if (id.role === 'service_role') {
      const touched = [table, ...embedsUsed.map((e) => /FROM public\.([a-z_]+)/u.exec(e)![1])];
      for (const t of touched) {
        const [{ ok }] = await this.owner("SELECT has_table_privilege('service_role', $1, 'SELECT') AS ok", [`public.${t}`]);
        if (!ok) throw new Error(`emulator: service_role cannot read ${t}`);
      }
      return (await this.tx<Json[]>(id, (c) => c.query(sql, values).then((r: Json) => r.rows as Json[]), true))[0].v;
    }
    return (await this.tx<Json[]>(id, (c) => c.query(sql, values).then((r: Json) => r.rows as Json[])))[0].v;
  }
}
