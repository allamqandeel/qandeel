'use strict';
// CTKL-01 — the guard's refusal proof (zero cost; simulated mode only). Run by `ctkl-launch.mjs --guard-test` under
// openai-guard.cjs + simulated-openai.cjs, once per phase (CTKL_GUARD_TEST_PHASE):
//   open   the guard's own self-test (every non-OpenAI destination, every non-allowed OpenAI path, a non-allowed model, a
//          missing max_output_tokens, a body past the 272,000-byte long-context bound: all refused, zero attempts recorded),
//          then ONE allowed simulated Responses call and ONE allowed Embeddings call that must succeed and settle.
//   tiny   a tiny declared cap (CTKL_CAP_USD below one reservation): an otherwise valid request is refused BEFORE sending.
//   race   a cap that fits one reservation but not two: two concurrent valid requests -> exactly one sent, one refused by
//          the PROSPECTIVE reservation (the first is still outstanding when the second asks).
// Prints one JSON line; exits 0 only when the phase's expectation holds.
const guard = globalThis.__CTKL01_OPENAI_GUARD__;
if (!guard || !guard.simulated || !globalThis.__CTKL01_SIMULATED_OPENAI__) { console.error('guard-selftest: needs the guard and the simulated stand-in'); process.exit(2); }
const phase = process.env.CTKL_GUARD_TEST_PHASE;
const responsesBody = (text) => JSON.stringify({ model: 'gpt-6-luna', instructions: 'synthetic', input: [{ role: 'user', content: text }], max_output_tokens: 64, reasoning: { effort: 'none' }, store: false });
const post = (url, body) => globalThis.fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body });
const outcome = async (p) => { try { const r = await p; await r.text(); return `SENT:${r.status}`; } catch (e) { return e?.code === 'CTKL01_NETWORK_FORBIDDEN' ? `REFUSED:${e.message.split(':').slice(1).join(':')}` : `ERROR:${e?.name}`; } };

(async () => {
  let pass = false; const report = { phase };
  if (phase === 'open') {
    const self = await guard.selfTest();
    report.selfTest = { allBlocked: self.allBlocked, probes: self.results.length, notBlocked: self.results.filter((r) => r.outcome !== 'BLOCKED').map((r) => r.name) };
    report.nonOpenAIUrl = await outcome(post('https://example.org/v1/responses', responsesBody('x')));
    report.nonAllowedModel = await outcome(post('https://api.openai.com/v1/responses', responsesBody('x').replace('gpt-6-luna', 'gpt-6-terra')));
    report.allowedResponses = await outcome(post('https://api.openai.com/v1/responses', responsesBody('مرحبا')));
    report.allowedEmbeddings = await outcome(post('https://api.openai.com/v1/embeddings', JSON.stringify({ model: 'text-embedding-3-small', input: ['a', 'b'], dimensions: 512, encoding_format: 'float' })));
    const attempts = guard.spend().attempts;
    report.attemptsRecorded = attempts.length; report.allSettled = attempts.every((a) => a.settled && a.usageSource === 'reported');
    pass = self.allBlocked && report.nonOpenAIUrl.startsWith('REFUSED:fetch:https://example.org') && report.nonAllowedModel === 'REFUSED:fetch:model-not-allowed:gpt-6-terra'
      && report.allowedResponses === 'SENT:200' && report.allowedEmbeddings === 'SENT:200' && attempts.length === 2 && report.allSettled;
  } else if (phase === 'tiny') {
    report.capUsd = guard.capUsd;
    report.overCap = await outcome(post('https://api.openai.com/v1/responses', responsesBody('x')));
    report.attemptsRecorded = guard.spend().attempts.length;
    pass = report.overCap === 'REFUSED:fetch:cost-cap' && report.attemptsRecorded === 0;
  } else if (phase === 'race') {
    report.capUsd = guard.capUsd;
    const both = await Promise.all([outcome(post('https://api.openai.com/v1/responses', responsesBody('one'))), outcome(post('https://api.openai.com/v1/responses', responsesBody('two')))]);
    report.concurrent = both; report.attemptsRecorded = guard.spend().attempts.length; report.settledUsd = guard.totals().settledUsd;
    pass = both.filter((o) => o === 'SENT:200').length === 1 && both.filter((o) => o === 'REFUSED:fetch:cost-cap').length === 1 && report.attemptsRecorded === 1 && report.settledUsd <= guard.capUsd;
  } else { console.error('guard-selftest: CTKL_GUARD_TEST_PHASE must be open, tiny or race'); process.exit(2); }
  report.pass = pass;
  console.log(JSON.stringify(report));
  process.exit(pass ? 0 : 1);
})();
