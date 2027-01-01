// ANDEEL - R3 WP4-B: runs a life and watches it while it runs, as final-run.mjs did for the versions it is compared with. Free and paid alike.
// It keeps what the person withdrew for final-record.cjs, which holds back a request that carries it, and ends the run on: withdrawn words in a
// request, no permission, another person's rows, the spending limit, or three messages in a row without an answer.
import { spawn } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
const { between } = createRequire(import.meta.url)('../final/final-watch.cjs');
const json = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } };
export const threeFailed = (turns) => Array.isArray(turns) && turns.length >= 3 && turns.slice(-3).every((t) => Boolean(t.error));

export async function watchedRun(command, argv, options, { out, db, port, repo, log }) {
  const pg = createRequire(join(repo, 'apps', 'api', 'package.json'))('pg');
  const pool = new pg.Pool({ host: '127.0.0.1', port: Number(port), user: 'postgres', password: 'postgres', database: db, max: 1 }); pool.on('error', () => undefined);
  const child = spawn(command, argv, { ...options, stdio: 'inherit' }); process.on('exit', () => { if (child.exitCode === null) child.kill(); });
  let status = null; child.on('exit', (code) => { status = code ?? 1; });
  const stopFile = join(out, 'STOP.json'); let stopped = null; let stopAt = 0; let blind = 0; let looks = 0; let agreed = false; let person = null; let kept = []; let said = []; const withdrawn = [];
  const stop = (reason, detail = {}) => { if (!existsSync(stopFile)) writeFileSync(stopFile, JSON.stringify({ at: new Date().toISOString(), reason, detail }, null, 1)); };
  const q = async (sql, p = []) => (await pool.query(sql, p)).rows;
  const look = async () => {
    person ??= (await q('SELECT id FROM auth.users LIMIT 1'))[0]?.id ?? null; if (person === null) return;
    const [{ others }] = await q('SELECT (SELECT count(*) FROM auth.users WHERE id <> $1) + (SELECT count(*) FROM public.memories WHERE user_id <> $1) + (SELECT count(*) FROM public.conversation_turns WHERE user_id <> $1) + (SELECT count(*) FROM public.hypotheses WHERE user_id <> $1) AS others', [person]);
    if (Number(others) !== 0) stop('ANOTHER_PERSON');
    const now = await q('SELECT id, content, status FROM public.memories WHERE user_id = $1', [person]);
    const turns = (await q("SELECT id, content FROM public.conversation_turns WHERE user_id = $1 AND role = 'USER'", [person])).map((t) => ({ ...t, status: 'ACTIVE' }));
    const known = between(kept, now); const gone = between(said, turns); const at = new Date().toISOString();
    for (const x of known.changes) appendFileSync(join(out, 'knowledge-changes.jsonl'), `${JSON.stringify({ at, ...x })}\n`);
    withdrawn.push(...known.withdrawn, ...gone.withdrawn.map((w) => ({ ...w, kind: 'MESSAGE' }))); kept = now; said = turns; looks += 1;
    let permitted = (await q('SELECT cognition_private.knowledge_usable_for_v1($1) AS ok', [person]))[0].ok === true; if (permitted) agreed = true; permitted ||= !agreed;
    writeFileSync(join(out, 'withdrawn.json'), JSON.stringify({ at, withdrawn, permitted }));
  };
  while (status === null) {
    await new Promise((r) => setTimeout(r, 1000));
    try { await look(); blind = 0; } catch { blind += 1; if (blind === 60 && person !== null) stop('UNWATCHED'); }
    if (threeFailed(json(join(out, 'turns.json')))) stop('THREE_MESSAGES_UNANSWERED');
    if (stopped === null && existsSync(stopFile)) { stopped = json(stopFile)?.reason ?? 'STOP'; stopAt = Date.now(); log(`STOP ${stopped}; nothing more is sent`); }
    // What is on its way is waited for a little, then this program, and only this one, is ended.
    if (stopped && Date.now() - stopAt > 20_000 && status === null) child.kill();
  }
  await look().catch(() => undefined); await pool.end().catch(() => undefined);
  stopped ??= json(stopFile)?.reason ?? null;
  log(`watched: ${looks} looks, ${withdrawn.length} withdrawn${stopped ? `, stopped: ${stopped}` : ''}`);
  return { status: stopped ? 4 : status, stopped };
}
