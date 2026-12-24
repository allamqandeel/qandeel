// ANDEEL - Stage 6A: the stored reflection requests of paid development runs, answered once more with the instructions and the schema of this
// head. Run only by isr-stage4-launch.mjs --again=<run dirs>, under its guard. It writes what would be written, for reading; no database.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { REFLECTION_INSTRUCTIONS, REFLECTION_PROMPT_VERSION, REFLECTION_SCHEMA } from '../../../apps/api/src/reflection/reflection.request';

interface Stored { readonly name: string; readonly model: string; readonly reasoning: unknown; readonly input: unknown }
async function main(): Promise<void> {
  const [runs, out] = [process.env.S6A_AGAIN_RUNS, process.env.S6A_AGAIN_OUT];
  if (runs === undefined || out === undefined || existsSync(out)) throw new Error('NOT RUN');
  const answers: unknown[] = [];
  for (const run of JSON.parse(runs) as string[]) {
    const stored = readFileSync(join(run, 'analysis-requests.jsonl'), 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line) as Stored).filter((row) => row.name === 'personal_understanding_capture');
    const again = await Promise.all(stored.map(async (row, at) => {
      const body = { model: row.model, instructions: REFLECTION_INSTRUCTIONS, input: row.input, max_output_tokens: 24_000, reasoning: row.reasoning,
        text: { format: { type: 'json_schema', name: row.name, schema: REFLECTION_SCHEMA, strict: true } }, store: false };
      const response = await fetch('https://api.openai.com/v1/responses', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.OPENAI_API_KEY}` }, body: JSON.stringify(body) });
      const answer = await response.json() as { output?: { content?: { type: string; text: string }[] }[]; usage?: unknown };
      const text = (answer.output ?? []).flatMap((item) => item.content ?? []).filter((part) => part.type === 'output_text').map((part) => part.text).join('');
      try { return { run, at, usage: answer.usage, answer: JSON.parse(text) as unknown }; } catch { return { run, at, usage: answer.usage, answer: null }; }
    }));
    answers.push(...again);
  }
  writeFileSync(out, JSON.stringify({ promptVersion: REFLECTION_PROMPT_VERSION, answers }, null, 1));
  console.log(JSON.stringify({ asked: answers.length, unusable: answers.filter((row) => (row as { answer: unknown }).answer === null).length }));
}
main().catch((error: unknown) => { console.error(String(error)); process.exit(1); });
