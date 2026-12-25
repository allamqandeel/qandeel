// ANDEEL - Stage 6B: Life A's stored reflection requests (a development life; contract 9.2), answered once more with this head's instructions
// and the one added question. Run only by isr-stage4-launch.mjs --again=<run dirs> --budget=stage6b, under its guard. No database: nothing that
// was meant is carried from one request to the next. It writes what would have been formed, for reading.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { REFLECTION_INSTRUCTIONS_COME_BACK, REFLECTION_PROMPT_VERSION, REFLECTION_SCHEMA_COME_BACK, weekdayOf } from '../../../apps/api/src/reflection/reflection.request';

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const SOURCE = /<reflection_source>([\s\S]*)<\/reflection_source>/u;
const escape = (value: unknown) => JSON.stringify(value).replace(/</gu, '\\u003c').replace(/>/gu, '\\u003e');
/** The stored request with the present day and hour of its last message, and nothing waiting. */
function asked(input: Json): { input: Json; now: string; units: Json[]; known: Json[] } {
  const text = typeof input[0].content === 'string' ? input[0].content : input[0].content[0].text;
  const source = JSON.parse(SOURCE.exec(text)![1]!);
  const now = String([...source.units].reverse().find((unit: Json) => unit.said)?.said).replace(' ', 'T').slice(0, 16);
  const { before, units, ...first } = source;
  const next = { ...first, comeBack: { now: `${weekdayOf(now)} ${now}`, waiting: [] }, ...(before ? { before } : {}), units };
  const data = text.replace(SOURCE, () => `<reflection_source>${escape(next)}</reflection_source>`);
  return { input: [{ ...input[0], content: typeof input[0].content === 'string' ? data : [{ ...input[0].content[0], text: data }] }, ...input.slice(1)], now, units, known: source.known };
}
async function main(): Promise<void> {
  const [runs, out] = [process.env.S6A_AGAIN_RUNS, process.env.S6A_AGAIN_OUT];
  if (runs === undefined || out === undefined || existsSync(out)) throw new Error('NOT RUN');
  const answers: Json[] = [];
  for (const run of JSON.parse(runs) as string[]) {
    const stored = readFileSync(join(run, 'analysis-requests.jsonl'), 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line) as Json).filter((row) => row.name === 'personal_understanding_capture');
    const ask = async (row: Json, at: number): Promise<Json> => {
      const sent = asked(row.input);
      const body = { model: row.model, instructions: REFLECTION_INSTRUCTIONS_COME_BACK, input: sent.input, max_output_tokens: 24_000, reasoning: row.reasoning,
        text: { format: { type: 'json_schema', name: row.name, schema: REFLECTION_SCHEMA_COME_BACK, strict: true } }, store: false };
      const response = await fetch('https://api.openai.com/v1/responses', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.OPENAI_API_KEY}` }, body: JSON.stringify(body) });
      const answer = await response.json() as Json;
      const text = (answer.output ?? []).flatMap((item: Json) => item.content ?? []).filter((part: Json) => part.type === 'output_text').map((part: Json) => part.text).join('');
      const whole = { run, at, now: sent.now, usage: answer.usage, said: sent.units.filter((unit) => unit.speaker === 'USER').map((unit) => unit.text), known: Object.fromEntries(sent.known.map((item) => [item.ref, item.content])) };
      try { return { ...whole, answer: JSON.parse(text) as Json }; } catch { return { ...whole, answer: null }; }
    };
    for (let at = 0; at < stored.length; at += 3) answers.push(...await Promise.all(stored.slice(at, at + 3).map((row, k) => ask(row, at + k).catch((error: unknown) => ({ run, at: at + k, answer: null, error: String(error) })))));
  }
  writeFileSync(out, JSON.stringify({ promptVersion: REFLECTION_PROMPT_VERSION, answers }, null, 1));
  console.log(JSON.stringify({ asked: answers.length, unusable: answers.filter((row) => row.answer === null).length, meant: answers.reduce((n, row) => n + (row.answer?.comeBack?.length ?? 0), 0) }));
}
main().catch((error: unknown) => { console.error(String(error)); process.exit(1); });
