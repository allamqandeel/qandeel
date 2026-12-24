// ISR-01 ARC 2 / Stage 5 evaluation tooling: reads a stored Personal reply request back into its parts, whichever way the
// product wrote it: knowledge as one JSON object a line (before Step 1) or as one readable line (`knowledgeLine`, model-router/personal-request.ts);
// the instructions in `instructions` or as the marked leading `developer` message. Nothing here is imported by the product.
const LINE = /^([a-z]\d+)(?: (\d{4}-\d{2}-\d{2}))?(?: \[([^\]]*)\])?: (.*)$/u;

/** One item line, as the object the tools read; null when it is not one. */
function parseKnowledgeLine(line) {
  const text = String(line).trim();
  if (text.startsWith('{')) { try { const v = JSON.parse(text.replace(/,$/u, '')); return v && typeof v === 'object' ? v : null; } catch { return null; } }
  const m = LINE.exec(text);
  if (!m) return null;
  const notes = (m[3] ?? '').split('; ').filter(Boolean); const has = (n) => notes.includes(n);
  const about = notes.find((n) => n.startsWith('about ')); const own = notes.find((n) => n.startsWith('your understanding')); const temporary = notes.find((n) => n.startsWith('temporary'));
  const rests = own && / from (.+)$/u.exec(own)?.[1].split(' ');
  return {
    h: m[1], statement: m[4], about: about ? 'SOMEONE_ELSE' : has('whom it is about is not recorded') ? 'NOT_RECORDED' : 'USER',
    ...(about && about !== 'about someone else' ? { person: about.slice(6) } : {}), ...(m[2] ? { [own ? 'formed' : 'said']: m[2] } : {}),
    kind: own ? 'UNDERSTANDING' : notes.some((n) => n.startsWith('heard')) ? 'HEARD' : 'STATED',
    state: has('planned') ? 'PLANNED' : has('ended') ? 'ENDED' : has('outcome awaited') ? 'AWAITED' : has('they said they see it differently') ? 'CONTESTED' : temporary ? 'TEMPORARY' : 'CURRENT',
    ...(rests ? { rests } : {}), ...(has('something it rests on has ended since') ? { basisChanged: true } : {}), ...(has('another item here says otherwise') ? { unsettled: true } : {}),
  };
}

/** The items inside a container's body: a JSON list, or a line each; null when a line is not readable. */
function parseItems(body) {
  const text = String(body).trim();
  if (text === '') return [];
  if (text.startsWith('[')) { try { return JSON.parse(text); } catch { return null; } }
  if (text.startsWith('{')) { try { return [JSON.parse(text)]; } catch { /* one a line */ } }
  const items = text.split(/\r?\n/u).filter((l) => l.trim() !== '').map(parseKnowledgeLine);
  return items.includes(null) ? null : items;
}

const textOf = (content) => (typeof content === 'string' ? content : (content ?? []).map((c) => c.text ?? '').join(''));

/** `{instructions, input, marks}`: the request body with its marked instructions back in `instructions`. */
function briefOf(body) {
  const input = Array.isArray(body?.input) ? body.input : null;
  const marks = (input ?? []).flatMap((m) => (Array.isArray(m.content) ? m.content : [])).filter((c) => c.prompt_cache_breakpoint).length;
  const lead = body?.instructions === undefined && input?.[0]?.role === 'developer' ? input[0] : null;
  return { input: lead ? input.slice(1) : body?.input ?? null, instructions: lead ? textOf(lead.content) : body?.instructions ?? null, ...(marks > 0 ? { marks } : {}) };
}
module.exports = { parseKnowledgeLine, parseItems, briefOf, textOf };
