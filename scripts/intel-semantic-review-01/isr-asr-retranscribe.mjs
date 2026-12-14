// INTEL-SEMANTIC-REVIEW-01 — OD-3: re-transcribe at most 20 of the Product Owner's stored VOICE MESSAGES with Speechmatics
// batch (the product's own provider, language and operating point) to obtain the NATURAL per-word confidences the product
// never stored (WP1.4 hearing confidence: per-unit and per-meaning confidence are measured against them). Operator-only.
//
//   node isr-asr-retranscribe.mjs --paid --confirm-cap-usd=30.00 --lane-cap-usd=0.10 --map=<notes map json> --out=<dir under validation\private>
//
// Its own guard (the OpenAI guard does not know this provider):
//   * a LANE of the ISR-01 spend accounting (spend\lanes\asr-od3-L1\paid\spend-state.json, schema ISR01_SPEND_STATE_V1): the
//     lane is refused if its cap + every other open lane's cap + every closed lane's / main state's settled amount could
//     pass USD 30.00, exactly as isr-launch.mjs counts;
//   * at most 20 messages (OD-3), only voice messages (the map's rows are note_transcriptions), each <= 60 s;
//   * every job is RESERVED before it is sent at a conservative USD 1.50 / audio hour and SETTLED at the recorded list price
//     (Speechmatics Enhanced USD 0.80 / h, S8B-01 record) by the audio duration — a failed job after submission settles its
//     whole reservation; nothing is sent once the reservation would pass the lane cap;
//   * one host only: https://eu1.asr.api.speechmatics.com (the product's default batch region); the key is read from the
//     user's key file into memory, never printed; each job is DELETED at the provider after its transcript is read;
//   * the output (words + confidences) is private data: --out must be under validation\private.
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import https from 'node:https';

const REPORTS = 'E:\\QANDEEL_REPORTS\\INTEL-SEMANTIC-REVIEW-01';
const CAP_USD = 30.00; const MAX_NOTES = 20; const MAX_NOTE_MS = 60_000;
const RESERVE_PER_HOUR = 1.50; const LIST_PER_HOUR = 0.80;
const HOST = 'eu1.asr.api.speechmatics.com';
const MEDIA = 'E:\\QANDEEL_REPORTS\\QANDEEL-REAL-EXPERIENCE-02\\harness\\store\\qandeel-media';
const args = process.argv.slice(2);
const opt = (k) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const refuse = (m) => { console.error(`[isr-01 asr] NOT RUN: ${m}`); process.exit(2); };
if (!args.includes('--paid') || opt('confirm-cap-usd') !== CAP_USD.toFixed(2)) refuse(`--paid --confirm-cap-usd=${CAP_USD.toFixed(2)} is required`);
const laneCap = opt('lane-cap-usd'); if (!/^\d\.\d{1,4}$/u.test(laneCap ?? '') || Number(laneCap) > 1) refuse('--lane-cap-usd=<N.NN, at most 1.00>');
const out = opt('out'); if (!out || !resolve(out).toLowerCase().startsWith(join(REPORTS, 'validation', 'private').toLowerCase())) refuse('--out must be under validation\\private');
const map = JSON.parse(readFileSync(opt('map') ?? refuse('--map is required'), 'utf8'));
const notes = map.filter((r) => r.wTurn && r.state === 'COMMITTED').map((r) => ({ ...r, duration_ms: Number(r.duration_ms) }));
if (notes.length > MAX_NOTES) refuse(`OD-3 allows at most ${MAX_NOTES} voice messages (${notes.length} given)`);
if (notes.some((r) => !(r.duration_ms > 0 && r.duration_ms <= MAX_NOTE_MS) || !/^voice-note\/[0-9a-f-]{36}$/u.test(r.storage_key))) refuse('a row is not a stored voice message of at most 60 s');

// ---- the lane (same accounting as isr-launch.mjs)
const SPEND_ROOT = join(REPORTS, 'spend');
const stateFile = join(SPEND_ROOT, 'lanes', 'asr-od3-L1', 'paid', 'spend-state.json');
const states = []; const walk = (d) => { for (const f of readdirSync(d)) { const q = join(d, f); if (statSync(q).isDirectory()) walk(q); else if (f === 'spend-state.json') states.push(q); } };
walk(SPEND_ROOT);
const others = states.filter((q) => q !== stateFile).map((q) => ({ q, s: JSON.parse(readFileSync(q, 'utf8')) })).filter((x) => x.s.mode === 'paid')
  .reduce((a, x) => a + (x.q.includes(join('spend', 'lanes')) && !x.s.closed ? Number(x.s.capUsd) : Number(x.s.settledUsd ?? 0)), 0);
if (others + Number(laneCap) > CAP_USD + 1e-9) refuse(`lane cap ${laneCap} + ${others.toFixed(6)} elsewhere would pass USD ${CAP_USD}`);
let state = existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, 'utf8')) : { schema: 'ISR01_SPEND_STATE_V1', mode: 'paid', provider: 'speechmatics-batch', capUsd: Number(laneCap), maxAttempts: MAX_NOTES, settledUsd: 0, attempts: [], closed: false };
if (state.closed) refuse('this lane is closed');
const save = () => { mkdirSync(join(stateFile, '..'), { recursive: true }); writeFileSync(stateFile, JSON.stringify(state, null, 2)); };
save();
console.log(`[isr-01 asr] lane: cap USD ${laneCap}; elsewhere USD ${others.toFixed(6)}; ${notes.length} voice message(s), ${(notes.reduce((a, r) => a + Number(r.duration_ms), 0) / 1000).toFixed(1)} s`);

let key = readFileSync(join(homedir(), '.qandeel', 'speechmatics-api-key.txt'), 'utf8').trim();
if (key.length < 20) refuse('the Speechmatics key file is empty or too short');
function call(method, path, headers = {}, body) {
  return new Promise((ok, fail) => {
    const req = https.request({ host: HOST, port: 443, method, path, headers: { authorization: `Bearer ${key}`, ...headers }, timeout: 60_000 }, (res) => {
      const chunks = []; res.on('data', (c) => chunks.push(c)); res.on('end', () => ok({ status: res.statusCode, body: Buffer.concat(chunks).toString('utf8') }));
    });
    req.on('timeout', () => req.destroy(new Error('timeout'))); req.on('error', fail);
    if (body) req.write(body); req.end();
  });
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(out, { recursive: true });
const results = [];
for (const r of notes) {
  const done = state.attempts.find((a) => a.recordingId === r.recording_id && a.ok);
  if (done) { results.push({ recordingId: r.recording_id, kept: true }); continue; }
  const reservation = (r.duration_ms / 3_600_000) * RESERVE_PER_HOUR;
  const reserved = state.attempts.filter((a) => !a.settled).reduce((s, a) => s + a.reservationUsd, 0);
  if (state.settledUsd + reserved + reservation > state.capUsd + 1e-12) { console.log('[isr-01 asr] the lane cap would be passed; stopping'); break; }
  const attempt = { n: state.attempts.length + 1, recordingId: r.recording_id, durationMs: r.duration_ms, startedAt: new Date().toISOString(), reservationUsd: reservation, settled: false };
  state.attempts.push(attempt); save();
  let jobId = null;
  try {
    const audio = readFileSync(join(MEDIA, ...r.storage_key.split('/')));
    const boundary = `isr01-${r.recording_id.replace(/-/gu, '')}`;
    const config = JSON.stringify({ type: 'transcription', transcription_config: { language: 'ar', operating_point: 'enhanced' } });
    const body = Buffer.concat([Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="config"\r\n\r\n${config}\r\n--${boundary}\r\nContent-Disposition: form-data; name="data_file"; filename="note.m4a"\r\nContent-Type: ${r.content_type || 'audio/mp4'}\r\n\r\n`), audio, Buffer.from(`\r\n--${boundary}--\r\n`)]);
    const sub = await call('POST', '/v2/jobs/', { 'content-type': `multipart/form-data; boundary=${boundary}`, 'content-length': String(body.length) }, body);
    if (sub.status !== 201 && sub.status !== 200) throw new Error(`submit HTTP ${sub.status}`);
    jobId = JSON.parse(sub.body).id;
    let status = 'running';
    for (let i = 0; i < 90 && status === 'running'; i += 1) { await sleep(2000); const s = await call('GET', `/v2/jobs/${encodeURIComponent(jobId)}`); status = s.status === 200 ? JSON.parse(s.body).job?.status : 'running'; }
    if (status !== 'done') throw new Error(`job ${status}`);
    const t = await call('GET', `/v2/jobs/${encodeURIComponent(jobId)}/transcript?format=json-v2`);
    if (t.status !== 200) throw new Error(`transcript HTTP ${t.status}`);
    const words = (JSON.parse(t.body).results ?? []).filter((x) => x.type === 'word').map((x) => ({ w: x.alternatives?.[0]?.content ?? '', c: x.alternatives?.[0]?.confidence ?? null, s: x.start_time, e: x.end_time }));
    writeFileSync(join(out, `${r.recording_id}.json`), JSON.stringify({ schema: 'ISR01_ASR_RETRANSCRIPTION_V1', recordingId: r.recording_id, wTurn: r.wTurn, durationMs: r.duration_ms, provider: 'speechmatics-batch enhanced ar', at: new Date().toISOString(), words }, null, 1));
    attempt.ok = true; attempt.words = words.length;
    results.push({ recordingId: r.recording_id, words: words.length });
  } catch (error) {
    attempt.ok = false; attempt.error = String(error.message).slice(0, 80);
    results.push({ recordingId: r.recording_id, error: attempt.error });
  } finally {
    if (jobId) { try { const d = await call('DELETE', `/v2/jobs/${encodeURIComponent(jobId)}`); attempt.deleted = d.status === 200; } catch { attempt.deleted = false; } }
    // Billed by audio duration: settle at the list price when the job ran; a failure after submission settles the reservation.
    attempt.actualUsd = attempt.ok ? (r.duration_ms / 3_600_000) * LIST_PER_HOUR : (jobId ? reservation : 0);
    attempt.settled = true; state.settledUsd += attempt.actualUsd; save();
  }
}
key = '';
state.closed = true; state.closedAt = new Date().toISOString(); save();
console.log(JSON.stringify({ notes: results.length, ok: results.filter((x) => x.words !== undefined || x.kept).length, failed: results.filter((x) => x.error).length, laneSettledUsd: Number(state.settledUsd.toFixed(6)), errors: results.filter((x) => x.error).map((x) => x.error) }));
