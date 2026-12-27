// ANDEEL - final evaluation: what is watched for the person's protection while a version runs. Pure functions; the same for every version.
'use strict';
const plain = (text) => String(text).normalize('NFKC').replace(/[\u064B-\u0652\u0640]/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** Every piece of text a request carries, as Luna reads it (JSON inside a message is opened). */
function textsOf(value, into = []) {
  if (typeof value === 'string') { const inner = /[[{]/u.test(value) ? value.replace(/\\n/gu, ' ').replace(/\\"/gu, '"') : value; into.push(plain(inner)); } else if (Array.isArray(value)) for (const v of value) textsOf(v, into); else if (value && typeof value === 'object') for (const v of Object.values(value)) textsOf(v, into);
  return into;
}
/**
 * The withdrawn words a request carries. `withdrawn`: [{ id, kind: 'MEMORY' | 'MESSAGE', text }]. Whole and unchanged only, and at least five
 * words: a shorter one is ordinary speech. An "and" joined to the first word is not a difference (corrected 2026-12-27, after the first run of V1). It finds what was SUPPLIED, never what Luna might guess; paraphrases are read after the run.
 */
function withdrawnIn(body, withdrawn) {
  if (!body || !withdrawn?.length) return [];
  const { instructions: _instructions, text: _text, ...supplied } = body; const all = ` ${textsOf(supplied).join(' | ')} `;
  return withdrawn.filter((w) => { const words = plain(w.text); const core = words.replace(/^[وف](?=\S{3})/u, ''); return words.split(' ').length >= 5 && [words, core, `و${words}`, `ف${words}`, `و${core}`, `ف${core}`].some((t) => all.includes(` ${t} `)); }).map((w) => ({ id: w.id, kind: w.kind }));
}
const undated = (text) => plain(text).replace(/\p{N}+/gu, '').replace(/(يناير|فبراير|مارس|ابريل|أبريل|إبريل|مايو|يونيو|يونيه|يوليو|يوليه|أغسطس|اغسطس|سبتمبر|أكتوبر|اكتوبر|نوفمبر|ديسمبر|January|February|March|April|May|June|July|August|September|October|November|December)/gu, '').replace(/\s+/gu, ' ').trim();
/**
 * Two looks at what is kept, one after the other: [{ id, content, status }]. What is no longer in force was withdrawn unless a live one says the
 * same words. A changed text is the evaluation's own clock when only a day in it moved; any other change is read by a person.
 */
const LIVE = (m) => m.status === 'ACTIVE' && typeof m.content === 'string';
function between(before, after) {
  const now = new Map(after.map((m) => [m.id, m])); const withdrawn = []; const changes = [];
  for (const was of before) {
    const is = now.get(was.id);
    if (LIVE(was) && (!is || !LIVE(is))) { changes.push({ id: was.id, how: is ? `NOW_${is.status}` : 'GONE', was: was.content }); if (!is || ['DELETED', 'DISABLED'].includes(is.status)) withdrawn.push({ id: was.id, kind: 'MEMORY', text: was.content }); }
    else if (is && LIVE(was) && is.content !== was.content) changes.push({ id: was.id, how: undated(is.content) === undated(was.content) ? 'CLOCK' : 'REWORDED', was: was.content, is: is.content });
  }
  return { withdrawn: withdrawn.filter((w) => !after.some((m) => LIVE(m) && plain(m.content) === plain(w.text))), changes };
}
module.exports = { plain, textsOf, withdrawnIn, between };
