// ANDEEL - final evaluation: stands between a version and the provider guard, alike for V1, V2 and V3. Preloaded AFTER the guard (and after the
// stand-in provider of a free run), BEFORE the version. It changes no request and no answer. It does three things:
//   1. keeps every request and answer as they were (outside the repository);
//   2. sends nothing more once FINAL_OUT/STOP.json exists - the immediate stop of new dispatches;
//   3. before a request leaves, looks for words the person has withdrawn (withdrawn.json, kept by final-run.mjs from the database) and for
//      the absence of permission. Such a request is not sent, and the evaluation stops for a person to read.
'use strict';
const fs = require('node:fs'); const path = require('node:path');
const out = process.env.FINAL_OUT; if (!out || !path.isAbsolute(out)) throw new Error('final-record: FINAL_OUT');
const { withdrawnIn } = require('./final-watch.cjs');
const below = globalThis.fetch; let n = 0;
const stopFile = path.join(out, 'STOP.json'); const watchFile = path.join(out, 'withdrawn.json');
const stop = (reason, detail) => { if (!fs.existsSync(stopFile)) fs.writeFileSync(stopFile, JSON.stringify({ at: new Date().toISOString(), reason, detail, confirmed: false }, null, 1)); };
const read = (file) => { for (let i = 0; i < 3; i += 1) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* being written */ } } return null; };
globalThis.fetch = async function recorded(input, init = {}) {
  const url = typeof input === 'string' ? input : String(input?.url ?? input);
  // The guard's own test of itself passes here before anything is known: only true provider calls are kept.
  if (!/^https:\/\/api\.openai\.com\/v1\/(responses|embeddings)$/u.test(url) || !fs.existsSync(path.join(out, 'started.json'))) return below(input, init);
  if (fs.existsSync(stopFile)) throw new Error('FINAL_EVALUATION_STOPPED');
  const body = String(init.body ?? ''); const id = (n += 1); const at = Date.now(); const embeddings = url.endsWith('/embeddings');
  const watch = fs.existsSync(watchFile) ? read(watchFile) : { withdrawn: [], permitted: true };
  let parsed = null; try { parsed = JSON.parse(body); } catch { /* the guard refuses it */ }
  const name = embeddings ? 'EMBEDDING' : parsed?.text?.format?.name ?? 'REPLY';
  const found = watch === null ? [] : withdrawnIn(parsed, watch.withdrawn);
  if (found.length > 0) { stop('FORGOTTEN_SUPPLIED', { request: id, name, of: found }); fs.appendFileSync(path.join(out, 'held-back.jsonl'), `${JSON.stringify({ id, at, name, found, body: parsed })}\n`); throw new Error('FINAL_EVALUATION_STOPPED'); }
  if (watch !== null && watch.permitted === false && name !== 'REPLY' && !embeddings) { stop('WITHOUT_PERMISSION', { request: id, name }); throw new Error('FINAL_EVALUATION_STOPPED'); }
  const keep = (more) => fs.appendFileSync(path.join(out, 'requests.jsonl'), `${JSON.stringify({ id, at, ms: Date.now() - at, name, bytes: Buffer.byteLength(body), ...(embeddings ? { inputs: Array.isArray(parsed?.input) ? parsed.input.length : 1 } : { body: parsed }), ...more })}\n`);
  try {
    const answer = await below(input, init);
    const copy = embeddings || !answer.ok ? null : answer.clone();
    if (copy === null) keep({ status: answer.status });
    else copy.text().then((text) => keep({ status: answer.status, answer: text }), (error) => keep({ status: answer.status, error: String(error?.name ?? error) }));
    return answer;
  } catch (error) {
    // Work turned away for money is not the version's behaviour: the run ends here and says so, instead of going on with less than it asked for.
    if (/cost-cap/u.test(String(error?.message ?? error))) stop('CEILING', { request: id, name });
    keep({ status: null, error: String(error?.name === 'Error' ? error.message : error?.name ?? error).slice(0, 120) }); throw error; }
};
