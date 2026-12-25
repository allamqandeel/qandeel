// Shared by the verifiers of 0308 and 0309 (ISR-01 ARC 2 / Stage 6B): somebody who allowed ANDEEL to begin, and what it means to come back to. Synthetic data only.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { capture, count, exchange, fact, finalize, newSession, one, q, replica, rows, server, turn, unifiedPerson } from './unified-verifier-support.mjs';
import { claim, command, EMPTY, material, only, said } from './reflection-verifier-support.mjs';

export const ZONE = 'Africa/Cairo';
export const whole = (turnId, content) => ({ turnId, start: 0, end: content.length });
export async function asOwner(u, sql, v = []) {
  await q('BEGIN');
  try {
    await q("SELECT set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.sub', $2, true)", [JSON.stringify({ sub: u, role: 'authenticated' }), u]);
    await q('SET LOCAL ROLE authenticated');
    const out = (await q(sql, v)).rows; await q('COMMIT'); return out;
  } catch (e) { await q('ROLLBACK'); throw e; }
}
export const choose = (u, choice) => asOwner(u, 'SELECT * FROM public.set_own_proactive_choice_v1($1)', [choice]);
export const zone = (u, z = ZONE) => server('SELECT public.server_note_time_zone_v1($1, $2) AS r', [u, z]);
export const settings = (u, proactive, shared = true) => asOwner(u, "SELECT * FROM public.set_own_activity_preferences_v1($1, $2, true, false, true, true, true, 1380, 480, 'L1', 'L2', 'L2', 'L1', 'L0', 'L2', 'L2', 'L2')", [proactive, shared]);
export const local = async (hours, z = ZONE) => (await one(`SELECT to_char((clock_timestamp() + make_interval(hours => $1)) AT TIME ZONE $2, 'YYYY-MM-DD"T"HH24:MI') AS t`, [hours, z])).t;
export const complete = async (c, comeBack, more = {}) => (await server('SELECT public.server_complete_reflection_v1($1, $2, $3::jsonb, $4::jsonb, $5::jsonb, NULL, NULL, $6::jsonb) AS r',
  [c.reflectionId, c.attempt, JSON.stringify(more.learned ?? []), JSON.stringify(EMPTY), JSON.stringify(more.contexts ?? []), comeBack === null ? null : JSON.stringify({ form: [], change: [], letGo: [], seen: [], ...comeBack })]))[0].r;
export const want = async (rests, more = {}) => ({ id: randomUUID(), about: 'سبب اصطناعي خاص بها', from: await local(20), until: await local(48), memoryIds: [], readingIds: [], unitIds: [], contextIds: [], ...rests, ...more });
export const get = (id) => one('SELECT * FROM cognition_private.initiatives WHERE id = $1', [id]);
export const LINK = (m) => `memory:${m.id}`;
export async function reading(u, supports) {
  const id = randomUUID();
  await replica(() => q(`INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status, supporting_evidence_ids, contradicting_evidence_ids)
      VALUES ($1, $2, 'قراءة اصطناعية', 'BEHAVIORAL', 'GENERAL', 'عام', 'SYSTEM_GENERATED', 'ACTIVE', $3::text[], '{}')`, [id, u, supports.map(LINK)]));
  return id;
}
/** Somebody who agreed, whose clock is known and who allowed it; two things known from two messages. */
export async function world({ choice = 'ALLOW', z = ZONE } = {}) {
  const u = await unifiedPerson(); await only(u);
  if (z) await zone(u, z);
  if (choice) await choose(u, choice);
  const s = await newSession(u);
  const [t1, t2] = [await exchange(u, s, 'المطعم القديم وصاحبه'), await exchange(u, s, 'هدى بتدرس صيدلة')];
  const [one1, two] = [fact(), fact()];
  await capture(u, s, t1, [one1]); await capture(u, s, t2, [two]);
  return { u, s, t1, t2, m1: one1, m2: two };
}
/** One reflection over a new conversation of theirs that hands over `comeBack`. */
export async function reflect(x, comeBack, { words = 'كلام جديد', more } = {}) {
  const s = await newSession(x.u);
  const t = await said(x.u, s, words, 600); await only(x.u);
  const c = await claim(); assert.ok(c, 'the stretch is claimed');
  const m = await material(c);
  const unit = (await one("SELECT id FROM public.conversation_units WHERE source_turn_id = $1", [t])).id;
  const given = typeof comeBack === 'function' ? await comeBack({ unit, m, t, s }) : comeBack;
  assert.equal(await complete(c, given, { learned: [{ turnId: t, command: command([]) }], ...(more ? more({ unit, t, s }) : {}) }), 'COMPLETED');
  return { s, t, unit, m, c };
}
export async function forget(u, s, target, words) {
  const asked = await turn(u, s, { content: 'انسى الموضوع ده', status: 'GENERATING' });
  await finalize(u, s, asked, { outcome: 'FORGOTTEN', target });
  const scope = (await server('SELECT public.server_claim_forget_scope_v1(NULL, $1, 60000) AS r', [u]))[0].r;
  await server('SELECT public.server_name_forgotten_words_v1($1, $2, $3::uuid[], $4::jsonb) AS r', [scope.scopeId, u, scope.originTurnIds, JSON.stringify([{ turnId: asked, start: null, end: null }, ...words])]);
}
export const state = async (id) => { const i = await get(id); return [i.state, i.ended_why, i.about]; };
