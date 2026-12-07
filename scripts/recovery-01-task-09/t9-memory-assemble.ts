// RECOVERY-01 Task 9 v1.1 (§13 areas 9-11) — the cross-conversation stage of the bounded paid validation: what the
// PRODUCTION Memory read serves a later conversation of a knowledge-rich synthetic person (operator-only; never a CI step;
// never imported by production code). No provider, no key, no network: the loopback disposable cluster only
// (127.0.0.1:55561, a t9p_ database), through scripts/ctkl-01/memory/postgrest-emulator.ts.
//
//   TS_NODE_TRANSPILE_ONLY=true node node_modules/ts-node/dist/bin.js --project apps/api/tsconfig.json \
//        scripts/recovery-01-task-09/t9-memory-assemble.ts --template=<a migrated database> --out=<dir outside the repository>
//
// It creates a FRESH t9p_ database from the template, seeds the synthetic people below, reads each probe's Memory context
// through the production MemoryRetrieverService, asserts the application facts, and writes <out>/memory-contexts.json,
// which t9-brain.ts places on the provider request (request.memoryContext) exactly as the orchestrator does.
//
// WHAT IS REAL (the read): MemoryRetrieverService.retrieve -> MemoryRuntimeService -> MemoryRetrievalIndexRepository /
//   MemoryRepository -> MemoryDataApiService (the production PostgREST client) -> personal_knowledge_sources_v2,
//   retrieve_personal_memory_candidates_v1, the recall read and the 0229 standing read, each under the person's own role,
//   claims and RLS -> composeMemoryContext (CORE / CURRENT / RECALLED, the ONE MEMORY budget).
// WHAT STANDS IN (declared): the WRITE. The Memories are seeded as fixture rows by the owner, in the shape the production
//   capture leaves (server_create_memory_v1, an EXPLICIT_STATEMENT attribution, a retrieval profile with slot / time
//   standing / restatements, and index terms computed by the production memoryRetrievalTerms over the content plus the
//   semantic keys listed with each row - the keys the background capture would have proposed). The write path itself, the
//   conversational correction and forgetting commands, are proven end to end by CTKL-01 workstream M (cases 6, 8, 11); here a
//   corrected or forgotten preference is seeded in the state those commands leave (the old row no longer ACTIVE).
import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { EMULATED_ORIGIN, PostgrestEmulator, PUBLISHABLE_KEY, userToken } from '../ctkl-01/memory/postgrest-emulator';
import { MemoryDataApiService } from '../../apps/api/src/memory/memory-data-api.service';
import { MemoryRepository } from '../../apps/api/src/memory/memory.repository';
import { MemoryRetrievalIndexRepository } from '../../apps/api/src/memory/memory-retrieval-index.repository';
import { MemoryRetrieverService } from '../../apps/api/src/memory/memory-retriever.service';
import { memoryRetrievalTerms } from '../../apps/api/src/memory/memory-retrieval-terms';
import { MemoryRuntimeService } from '../../apps/api/src/memory/memory-runtime.service';
import type { ModelRouterMemoryContext } from '../../apps/api/src/model-router/model-router.types';
import { T9_MEMORY_PEOPLE, T9_MEMORY_PROBES } from './t9-memory-scenarios';

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const REPO = resolve(__dirname, '..', '..');
const opt = (name: string) => process.argv.slice(2).find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const TEMPLATE = opt('template') ?? '';
const OUT = opt('out') ?? '';
if (!/^[a-z][a-z0-9_]*$/u.test(TEMPLATE)) throw new Error('NOT RUN: --template=<a migrated database on 127.0.0.1:55561>');
if (!OUT || !isAbsolute(OUT) || resolve(OUT).toLowerCase().startsWith(REPO.toLowerCase())) throw new Error('NOT RUN: --out must be an absolute directory outside the repository');
const DB = `t9p_${Date.now().toString(36)}`;
const CLUSTER = 'postgres://postgres:postgres@127.0.0.1:55561';

async function fresh(): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Client } = require('pg');
  const admin = new Client({ connectionString: `${CLUSTER}/postgres` });
  await admin.connect();
  try { await admin.query(`CREATE DATABASE "${DB}" TEMPLATE "${TEMPLATE}"`); } finally { await admin.end(); }
}

async function seed(emu: PostgrestEmulator): Promise<Map<string, string>> {
  const users = new Map<string, string>();
  for (const person of T9_MEMORY_PEOPLE) {
    const user = randomUUID();
    users.set(person.key, user);
    await emu.owner('INSERT INTO auth.users(id) VALUES ($1)', [user]);
    // One owner transaction per Memory: the Memory and its attribution are created together (the attribution guard).
    for (const row of person.rows) {
      const c = await emu.pool.connect();
      const q = (sql: string, values: unknown[]) => c.query(sql, values);
      try {
      await q('BEGIN', []);
      const id = randomUUID();
      await q('SELECT public.server_create_memory_v1($1, $2, $3, $4, $5, $6, $7, $8, NULL)',
        [user, id, row.type, row.content, 'USER_STATED', 0.8, row.importance ?? 0.65, 'ACTIVE']);
      await q("INSERT INTO public.memory_subject_attributions (memory_id, user_id, subject, basis) VALUES ($1, $2, $3, 'EXPLICIT_STATEMENT')",
        [id, user, row.subject ?? 'SELF']);
      await q(`INSERT INTO public.memory_retrieval_profiles (memory_id, user_id, semantic_indexed, slot, temporal, last_stated_at, restated_count)
        VALUES ($1, $2, true, $3, $4, $5, $6)`, [id, user, row.slot ?? null, row.temporal ?? 'CURRENT', row.lastStatedAt ?? '2026-06-01T00:00:00Z', row.restated ?? 0]);
      const terms = [...new Set(memoryRetrievalTerms(`${row.content} ${(row.keys ?? []).join(' ')}`))].slice(0, 64);
      for (const term of terms) await q('INSERT INTO public.memory_retrieval_terms (memory_id, user_id, term) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [id, user, term]);
      // A corrected or forgotten row: created as it was, then left in the state the command leaves (no longer ACTIVE).
      if (row.status) await q('UPDATE public.memories SET status = $2, updated_at = clock_timestamp() WHERE id = $1', [id, row.status]);
      await q('COMMIT', []);
      } catch (error) { await q('ROLLBACK', []).catch(() => undefined); throw error; } finally { c.release(); }
    }
  }
  return users;
}

const mentions = (items: readonly ModelRouterMemoryContext[], words: string) => items.filter((item) => item.content.includes(words));

async function main(): Promise<void> {
  mkdirSync(OUT, { recursive: true });
  await fresh();
  const emu = new PostgrestEmulator(`${CLUSTER}/${DB}`, { prefixes: ['t9p_'] });
  emu.install();
  process.env.SUPABASE_URL = EMULATED_ORIGIN;
  process.env.SUPABASE_PUBLISHABLE_KEY = PUBLISHABLE_KEY;
  try {
    const users = await seed(emu);
    const memoryDataApi = new MemoryDataApiService();
    const retriever = new MemoryRetrieverService(new MemoryRuntimeService(new MemoryRepository(memoryDataApi), new MemoryRetrievalIndexRepository(memoryDataApi)));
    const contexts: Record<string, Json> = {};
    const checks: Array<{ probe: string; name: string; ok: boolean }> = [];
    for (const probe of T9_MEMORY_PROBES) {
      const user = users.get(probe.person);
      if (!user) throw new Error(`${probe.id}: unknown person`);
      const before = emu.census.length;
      const items = await retriever.retrieve(user, userToken(user), probe.message);
      const reads = emu.census.slice(before);
      contexts[probe.id] = { person: probe.person, items, reads: reads.map((r) => `${r.kind}:${r.name}:${r.ok ? 'ok' : 'FAILED'}`) };
      checks.push({ probe: probe.id, name: 'every read ran under the person\'s own role and succeeded', ok: reads.length > 0 && reads.every((r) => r.ok && r.role === 'authenticated' && r.sub === user) });
      for (const expectation of probe.served ?? []) {
        const hit = mentions(items, expectation.words);
        checks.push({ probe: probe.id, name: `serves «${expectation.words}»${expectation.tier ? ` as ${expectation.tier}` : ''}`, ok: hit.length > 0 && (!expectation.tier || hit.some((i) => i.tier === expectation.tier || i.standing === expectation.tier)) });
      }
      for (const words of probe.never ?? []) checks.push({ probe: probe.id, name: `never serves «${words}»`, ok: mentions(items, words).length === 0 });
    }
    const failed = checks.filter((c) => !c.ok);
    writeFileSync(join(OUT, 'memory-contexts.json'), JSON.stringify({
      schema: 'T9_MEMORY_CONTEXTS_V1', database: DB, template: TEMPLATE, contexts, checks, errors: emu.errors, refusals: emu.refusals,
    }, null, 2));
    for (const c of checks) console.log(`[t9 memory] ${c.ok ? 'PASS' : 'FAIL'} ${c.probe}: ${c.name}`);
    console.log(`[t9 memory] ${checks.length - failed.length}/${checks.length} application checks; database ${DB}`);
    if (failed.length > 0 || emu.refusals.length > 0) process.exitCode = 1;
  } finally {
    await emu.close();
  }
}

main().catch((error: unknown) => { console.error(error instanceof Error ? `${error.name}: ${error.message}` : 'failed'); process.exitCode = 1; });
