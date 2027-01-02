// INTEL-LIVE-01 CP1 — the iOS Targeted Gate for the live call and the World gate's proportional scope (PO directive
// "Semantic Freedom & Targeted Cross-Platform Validation", 2026-11-25, §3 / §4; backlog BG-10 clarification).
//
// It holds: the targeted gate is change-aware over the live-call backend and client, drives the PRODUCTION call controls
// of the S8B-06 CP3 proof build against the proof server with the attention lane ON, records every case PASS / FAIL /
// NOT TESTED and never turns an unrun case into a PASS; the World gate keeps every suite and its push-to-main run while
// the API and the database are no longer its inputs; BG-10's clarification is in the backlog and AGENTS.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarnessMirror, removeHarnessMirror } from './harness-temp-dir.mjs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const code = (text) => text.replace(/^\s*#[^\n]*$/gmu, '');

const GATE = '.github/workflows/ios-targeted-gate.yml';
const RUNNER = 'scripts/ios-targeted-gate/run-live-call-gate.sh';
const WORLD = '.github/workflows/cosmos-ios-world-gate.yml';
const SERVER = 'apps/api/scripts/s8b-06-cp3-device-proof-server.ts';
const COMMANDS = 'apps/mobile/src/voice-call/__validation__/s806cp3-call-commands.ts';
const ROOT = 'apps/mobile/src/voice-call/__validation__/S806Cp3ProofRoot.tsx';
const PROBE = 'apps/mobile/src/voice-call/__validation__/s806cp3-attention-probe.ts';
const TRACE = 'apps/mobile/src/voice-call/__validation__/s806cp3-call-trace.ts';
const CHECKS = 'scripts/ios-targeted-gate/attention-checks.mjs';
const FLOWS = ['itg-call-launch.yaml', 'itg-call-tap.yaml', 'itg-call-visible.yaml', 'itg-call-gone.yaml', 'itg-t9-reply-line.yaml'];
// RECOVERY-01 Task 9 (ITG-T9; Task 9 record §18.5): the reply line's case, its proof-world forwarding and its flow.
const PROOF_WORLD = 'apps/mobile/src/voice-call/__validation__/s806cp3-proof-world.ts';
const T9_FLOW = 'apps/mobile/.maestro/itg-t9-reply-line.yaml';
const CASES = ['ITG-01', 'ITG-02', 'ITG-03', 'ITG-07', 'ITG-08', 'ITG-04', 'ITG-09', 'ITG-05', 'ITG-06'];

const tree = () => ({
  gate: read(GATE),
  runner: read(RUNNER),
  world: read(WORLD),
  server: read(SERVER),
  commands: read(COMMANDS),
  root: read(ROOT),
  probe: read(PROBE),
  trace: read(TRACE),
  checks: read(CHECKS),
  proofWorld: read(PROOF_WORLD),
  flows: FLOWS.map((f) => read(`apps/mobile/.maestro/${f}`)).join('\n---\n'),
});

/** The pull_request paths of a workflow, comments removed. */
function prPaths(workflow) {
  const block = /pull_request:\n\s+paths:\n((?:\s+(?:-\s+'[^']+'|#[^\n]*)\n)+)/u.exec(workflow);
  return block ? [...block[1].matchAll(/-\s+'([^']+)'/gu)].map((m) => m[1]) : [];
}

export function violations({ gate, runner, world, server, flows, commands, root, probe, checks, trace, proofWorld }) {
  const out = [];
  const s = server;
  const paths = prPaths(gate);
  for (const p of ['apps/api/src/voice/**', 'apps/api/src/live-analysis/**', 'apps/api/src/live-attention/**', 'database/migrations/**', 'packages/**',
    'apps/mobile/src/call/**', 'apps/mobile/modules/andeel-voice-call/**', SERVER, 'scripts/ios-targeted-gate/**', 'apps/mobile/.maestro/itg-*.yaml', GATE]) {
    if (!paths.includes(p)) out.push(`the targeted gate is not triggered by ${p}`);
  }
  const g = code(gate);
  if (!/push:\n\s+branches: \[main\]/u.test(g)) out.push('the targeted gate does not run on a push to main');
  if (!/S806_DEVICE_PROOF=1 node apps\/mobile\/scripts\/select-s806cp3-proof-entry\.mjs --apply/u.test(g)) out.push('the targeted gate does not build the S8B-06 CP3 proof entry');
  if (!/-configuration Release -sdk iphonesimulator/u.test(g)) out.push('the targeted gate does not build the Release simulator app');
  if (!/database\/supabase-compatible-bootstrap\.sql/u.test(g) || !/for migration in database\/migrations\/\*\.sql/u.test(g)) out.push('the targeted gate does not bootstrap and migrate its throwaway database');
  if (!/run: bash scripts\/ios-targeted-gate\/run-live-call-gate\.sh/u.test(g)) out.push('the targeted gate does not run its cases');
  if (!/if: always\(\)\n\s+uses: actions\/upload-artifact@v4/u.test(g)) out.push('the targeted gate does not upload its evidence pass or fail');
  if (/continue-on-error|retry|maxRetries/u.test(g)) out.push('the targeted gate softens or retries a step');
  if (/secrets\.|API_KEY|_KEY_FILE/u.test(g)) out.push('the targeted gate reaches a credential');

  const r = code(runner);
  if (!/PROOF_ATTENTION=ON/u.test(r)) out.push('the runner does not turn the attention lane ON');
  if (!/infrastructure "the proof server's attention lane is not ON"/u.test(r)) out.push('the runner does not refuse a server whose lane is not ON');
  for (const c of CASES) {
    if (!new RegExp(`record ${c} PASS `, 'u').test(r)) out.push(`the runner never records ${c}`);
  }
  if (!/record "\$c" "NOT TESTED"/u.test(r)) out.push('an unrun case is not recorded NOT TESTED');
  if (/record "\$c" PASS|record "\$1" PASS/u.test(r)) out.push('an unrun case can be recorded PASS');
  if ((r.match(/^\s*exit 1$/gmu) ?? []).length < 2) out.push('a failure or an infrastructure stop does not end the run red');
  if (!/e\.close_reason === "PLAYED_OUT"/u.test(r)) out.push('ITG-03 does not require the reply PLAYED_OUT');
  if (!/half_state === "COMPLETE"/u.test(r) || !/\["USER", "QANDEEL"\]\.every/u.test(r)) out.push('ITG-05 does not require both tracks settled');
  if (!/end_reason === "USER_ENDED"/u.test(r)) out.push('ITG-04 does not require USER_ENDED');
  // PO 2026-11-25, option 1: ONE recorded repeat of ITG-03's spoken turn, only after a server-confirmed loss before PLAYED_OUT.
  // RECOVERY-01 Task 9 (ITG-T9): its own call arms the stimulus once more, so the runner arms it exactly three times: twice
  // in ITG-03 (its turn and the one recovery repeat) and once in ITG-T9.
  const speaks = (text) => (code(text).match(/-X POST "\$SERVER\/proof\/speak\?/gu) ?? []).length;
  const itg03 = runner.slice(runner.indexOf('# ITG-03 — one turn'), runner.indexOf('# ITG-07 — protocol v3'));
  const t9At = runner.indexOf('\n# ITG-T9 — RECOVERY-01');
  const itgT9 = t9At >= 0 ? runner.slice(t9At) : '';
  if (speaks(itg03) !== 2 || speaks(runner) !== 3) out.push('ITG-03 arms the stimulus other than once plus the one recovery repeat');
  // R2 WP1 (QAN-BL-CI-15): both stimuli of ITG-03 wait, bounded, for the uplink; the server arms nothing while it refuses.
  if ((itg03.match(/for _ in \$\(seq 1 15\); do\n\s+if curl -s -m 5 -f -X POST "\$SERVER\/proof\/speak\?ms=1500"[^\n]*then SPOKE=0; break; fi/gu) ?? []).length !== 2) out.push('ITG-03 speaks without waiting for the uplink');
  if (speaks(itgT9) !== 1) out.push('ITG-T9 arms the stimulus other than once');
  const lossAt = r.indexOf('if [ "$TURN" -eq 2 ]; then');
  const repeatAt = r.indexOf('wait_turn 120 03-repeat "$BEFORE"');
  const elseAt = r.indexOf('\nelse\n', repeatAt);
  if (lossAt < 0 || repeatAt < lossAt || elseAt < 0) out.push('ITG-03 repeats its turn without a server-confirmed connection loss');
  if (!/if \[ "\$\(losses\)" -gt "\$before" \]; then/u.test(r) || !/losses\(\) \{ grep -c '"kind":"connection-lose"' "\$EVENTS"/u.test(r)) out.push('ITG-03 does not take the loss from the server\'s own record');
  if (!/s\.call\.state === \\"ACTIVE\\" && s\.call\.epoch > \$LOST_EPOCH/u.test(r)) out.push('ITG-03 repeats before the call is ACTIVE again at a later epoch');
  if (!/\[ "\$TURN" -ne 2 \] \|\| fail ITG-03 "a second connection loss/u.test(r)) out.push('a second connection loss does not fail ITG-03');
  if (!/if \[ -n "\$RECOVERED" \]; then\n\s+record ITG-03 "PASS AFTER RECOVERY"/u.test(r)) out.push('a recovered ITG-03 is not recorded PASS AFTER RECOVERY');
  if (!/wait_turn 120 03-attempt-1 "\$BEFORE"/u.test(r) || !/> "\$OUT\/host\/03-loss-1\.jsonl"/u.test(r)) out.push('the first attempt\'s evidence is not kept');
  // RECOVERY-01 Task 9.1 (R-7, QAN-BL-CI-04): the relative window with INFO (five runs read zero entries with --start and the
  // default level), the React Native subsystem, the warning apart from the log, and a status that counts the entries.
  if (!/^start_client_diagnostics$/mu.test(r) || !/log show --style compact --info --last "\$\{minutes\}m"/u.test(r) || !/^\s+collect_client_log$/mu.test(r)
    || !/client_snapshot "failure-\$1"/u.test(r)) out.push('the client-side diagnostics are missing');
  if (!r.includes('--predicate \'process == "ANDEEL" OR subsystem == "com.facebook.react.log"\' > "$OUT/client/app-log.txt" 2> "$OUT/client/app-log.err"')
    || !r.includes('printf \'exit %s\\nentries %s\\nwindow %sm\\n\' "$status" "${entries:-0}" "$minutes" > "$OUT/client/app-log.status"')) {
    out.push('the client log does not keep its warning apart and count its entries');
  }
  // R-7: the call's lifecycle from both sides, as closed enumerations: the server's signals and the closes it chose, and
  // the app's own stage, notice and unchosen end (the proof root's trace, on the loopback only).
  if (!s.includes("evidence(operation.startsWith('clock_') ? 'clock-signal' : 'call-signal', { operation, outcome });")) out.push('the call\'s lifecycle signals are not recorded');
  if (!/evidence\('connection-shut', \{ code: args\[0\] \?\? null, reason: args\[1\] \?\? null, phase: this\.phase \?\? null, epoch: this\.epoch \?\? null \}\)/u.test(s)) out.push('a close the server chose is not recorded with its reason and epoch');
  if (!s.includes("@Post('call/trace')") || !s.includes("evidence('client-call', { seq: Number(seq), stage, notice, stopped: stopped === 'YES', phoneAt: Number(at) });")
    || !s.includes("|| !/^[A-Z_]{1,32}$/u.test(stage ?? '') || !/^[A-Z_]{1,32}$/u.test(notice ?? '')) throw new HttpException")) out.push('the app\'s call trace is not received, or not as closed enumerations');
  if (!/const stopTrace = followProofCallTrace\(\{/u.test(root ?? '') || !/stopTrace\(\);/u.test(root ?? '')) out.push('the call trace is not mounted in the proof root');
  if (!(trace ?? '').includes('${PROOF_CALL_COMMANDS_BASE}/proof/call/trace?seq=') || /console\./u.test(trace ?? '')) out.push('the call trace does not report to the loopback proof server only');
  // Run 45612961224: ITG-02's tap reached the app and nothing followed, with no client evidence. They start before ITG-01.
  if (!/\nstart_client_diagnostics\nflow itg-call-launch\.yaml launch /u.test(r) || !/\( while :; do pid="\$\(pgrep -x ANDEEL \| head -n 1\)"/u.test(r)) {
    out.push('the client-side diagnostics do not cover the run from ITG-01');
  }
  // The functional cases start and end the call by the proof root's call commands, never a touch (PO, 2026-11-25, the
  // final functional validation approach; runs 45612961224, 45630621237, 45659136860 dropped the call-entry tap). The
  // ITG-02 touch-drop recovery exception is removed with its verifier; UI touch is checked SEPARATELY after them.
  {
    const from = runner.indexOf('# ITG-01 — launch');
    const to = runner.indexOf('# UI touch — SEPARATE');
    const functional = from >= 0 && to > from ? code(runner.slice(from, to)) : '';
    if (!functional || /itg-call-tap\.yaml|tapOn/u.test(functional)) out.push('a functional case depends on a touch');
    if (!functional.includes('call_command start 02-command \\\n  || fail ITG-02 ')) out.push('ITG-02 does not start the call by the start command');
    if (!functional.includes('call_command end 04-command \\\n  || fail ITG-04 ')) out.push('ITG-04 does not end the call by the end command');
    if (!functional.includes('flow itg-call-gone.yaml end -e ID=andeel-call-rail:end -e STAY_ID=andeel-depth-to-conversation')) out.push('ITG-04 does not see the call line go and the Analysis stay');
    if (!functional.includes('s.call.state === "ACTIVE"\' \\\n  || fail ITG-02')) out.push('ITG-02 does not require the server to hold the call ACTIVE');
    if (!r.includes('grep -q "\\"outcome\\":\\"$want\\"" "$OUT/host/$saved.jsonl"') || !r.includes('-X POST "$SERVER/proof/call?do=$op"')) {
      out.push("a call command does not wait for the app's own acknowledgement of executing it");
    }
    // R2 WP1 (QAN-BL-CI-12): no FUNCTIONAL case recovers from a dropped touch, for none makes one; ITG-T9's one tap may (below).
    if (/touch-drop|TAP_RECOVERED|connect-repeat/u.test(functional)) out.push('the removed ITG-02 touch-drop recovery is still in the runner');
    const ui = r.slice(r.indexOf('ui_touch() {'), r.indexOf('\nui_touch\n'));
    if (!/flow itg-call-tap\.yaml ut-3 [^\n]*WAIT_ID=andeel-depth-to-conversation [^\n]*\\\n\s+&& [^\n]*flow itg-call-gone\.yaml ut-3-gone -e ID=andeel-call-rail:end -e STAY_ID=andeel-depth-to-conversation /u.test(ui)) {
      out.push('UT-3 does not see the call line go and the Analysis stay (J3)');
    }
    if (!ui || /\b(fail|record|exit)\b/u.test(ui)) out.push('a UI touch check can change the functional results or the exit status');
    if (['ut-1', 'ut-2', 'ut-3'].some((l) => ui.split('flow itg-call-tap.yaml ' + l + ' ').length !== 2)) out.push('a UI touch check is not made exactly once');
    if (!r.includes('ut "$c" "NOT TESTED" "not reached') || /ut "\$c" PASS/u.test(r)) out.push('an unreached UI touch check is not NOT TESTED');
    if (!r.includes("printf 'case\\tresult\\tdetail\\n' > \"$UI_TOUCH\"") || !r.includes('UI_TOUCH="$OUT/ui-touch.tsv"')) out.push('the UI touch checks are not recorded separately');
    if (r.lastIndexOf('\nexit 0\n') < r.indexOf('\nui_touch\n')) out.push("the UI touch checks are not the run's last, exit-neutral step");
    if (!g.includes('cat "$RUNNER_TEMP/itg/ui-touch.tsv"')) out.push('the job summary does not show the UI touch checks');
  }
  {
    const c = code(commands ?? '');
    if (!c.includes("export const PROOF_CALL_COMMANDS_BASE = 'http://127.0.0.1:8806';")) out.push("the call commands reach beyond the simulator's loopback proof server");
    if (!c.includes("if (owner.getState().stage === 'PREPARING') return 'BUSY';\n  void owner.start();")) out.push("the start command is not the call entry's own call");
    if (!c.includes("if (command === 'end') {\n    owner.end();")) out.push("the end command is not End's own call");
    if (!c.includes('/proof/call/ack?id=')) out.push('the app does not acknowledge what it executed');
    if (!(root ?? '').includes("followProofCallCommands({\n      owner: () => {\n        const phase = runtime.getPhase();\n        return phase.kind === 'READY' ? phase.runtime.call : null;")) {
      out.push("the proof root does not follow the call commands on the session's own CallOwner");
    }
  }
  // INTEL-LIVE-01 CP2 (PO, 2026-11-25, §8): the gate extended only for protocol v3: negotiation (and v2's clock marks inside
  // it, answered NOCLOCK), disclosure and its updates, a restore after a cut connection, and the end's cleanup, read from the
  // proof app's probe, which only watches the production layer and the production Personal owner.
  {
    if (!/PROOF_ATTENTION=ON PROOF_ATTENTION_SCENARIO=d PROOF_PROBE=ON /u.test(r)) out.push('the runner does not run the v3 cases over scenario (d) with the probe ON');
    const order = ['record ITG-03 PASS ', 'record ITG-07 PASS ', 'record ITG-08 PASS ', 'record ITG-04 PASS ', 'record ITG-09 PASS ', 'record ITG-05 PASS '].map((m) => r.indexOf(m));
    if (order.some((at, i) => at < 0 || (i > 0 && at < order[i - 1]))) out.push('the v3 cases do not run inside the call, between its turn and its end, and the cleanup after the end');
    for (const [what, re] of [
      ["ITG-07 does not require v3 negotiated on the call's connection", /wait_check 10 07-v3 v3 "\$EPOCH" \|\| fail ITG-07/u],
      ['ITG-07 does not require NOCLOCK echoes inside v3', /wait_check 30 07-noclock noclock \|\| fail ITG-07/u],
      ['ITG-07 does not require the phone to hold exactly the open subjects', /wait_check 60 07-applied applied \|\| fail ITG-07/u],
      ['ITG-07 does not require a COSMOS stage with the mark', /wait_check 10 07-cosmos cosmos 0 \|\| fail ITG-07/u],
      ['ITG-08 does not withhold the frames before speaking', /proof\/attention-hold\?on=1"[^\n]*\n[^\n]*proof\/speak-scenario\?turn=1&from=6&to=9/u],
      ['ITG-08 does not prove the phone stayed behind', /behind > "\$OUT\/host\/08-behind\.txt" 2>&1 \\\n\s+\|\| fail ITG-08/u],
      ['ITG-08 does not cut the connection', /-X POST "\$SERVER\/proof\/drop"[^\n]*\|\| fail ITG-08/u],
      ['ITG-08 does not require the restore on a later connection', /wait_check 60 08-restored restored "\$EPOCH" "\$DROP_AT" \|\| fail ITG-08/u],
      ['ITG-09 does not require the cleanup after the end', /END_AT="\$\(now_ms\)"\ncall_command end 04-command[\s\S]*wait_check 30 09-cleanup cleanup "\$END_AT" \|\| fail ITG-09/u],
    ]) if (!re.test(r)) out.push(what);
    const k = code(checks ?? '');
    if (!k.includes('const ok = latest !== null && latest.seq >= a.lastSeq && latest.marks === openTotal(a);')) out.push("the applied check does not compare the phone with the database's open subjects at its latest event");
    if (!k.includes('done(noclock > 0 && noclock === echoes.length,')) out.push('the NOCLOCK check accepts a clock echo other than null');
    const pr = code(probe ?? '');
    if (!pr.includes('if (body?.on !== true) return;')) out.push('the probe runs although the proof server did not ask for it');
    if (/ProvisionalAttention\b|\.event\(|\.state\(|dispatch\(/u.test(pr)) out.push("the probe feeds the phone's layer or the map");
    if (!pr.includes('call.subscribeAttention(') || !pr.includes('createPersonalCosmosOwner({ runtime, language })')) out.push('the probe does not watch the production layer and the production Personal owner');
    if (!(root ?? '').includes('const stopProbe = followAttentionProbe({')) out.push('the proof root does not mount the probe');
    if (!s.includes("return { on: process.env.PROOF_PROBE === 'ON',")) out.push('the proof server turns the probe on by default');
    if (!s.includes('if (heldEpochs.has(channel.epoch)) {') || !s.includes('else for (const epoch of openEpochs) heldEpochs.add(epoch);')) out.push('the hold does not cover the connections open when it was asked');
    // R2 WP1 (QAN-BL-CI-16): a connection that replaces a lost one is held too; only the gate's own cut frees the next one.
    if (!s.includes('if (holdFollowsCall) {\n        heldEpochs.add(channel.epoch);') || !s.includes("holdFollowsCall = on === '1';") || !/drop\(\) \{\n\s+holdFollowsCall = false;/u.test(s)) {
      out.push('the hold does not follow the call until the cut');
    }
    if (!/HELD_EPOCH="\$\(active_epoch\)"\n\[ -n "\$HELD_EPOCH" \] \|\| fail ITG-08 [^\n]*\n[^\n]*\nEPOCH="\$HELD_EPOCH"\nDROP_AT=/u.test(r)) out.push('ITG-08 does not cut and compare with the connection open at the cut');
  }
  // RECOVERY-01 Task 9 (ITG-T9; Task 9 record §18.5, Task 9.1 record §19.9): the reply line on iOS against the REAL 0233
  // writer, on a call of its own after every other verdict (it needs two taps), recorded among the cases, read from the
  // database before the call, before the tap and after it, with each flow phase run once and never repeated.
  {
    const t = code(itgT9);
    if (!/^CASES="[^"\n]* ITG-T9"$/mu.test(r) || !/^\s*record ITG-T9 PASS /mu.test(t)) out.push('ITG-T9 is not recorded among the cases');
    if (t9At < 0 || t9At < runner.indexOf('\nui_touch\n') || r.lastIndexOf('\nexit 0\n') < r.indexOf('record ITG-T9 PASS ')) out.push('ITG-T9 does not run after every other verdict');
    const phases = ['in-call', 'after-end', 'save'].map((p) => t.indexOf(`flow itg-t9-reply-line.yaml t9-${p} -e PHASE=${p} `));
    if (phases.some((at, i) => at < 0 || (i > 0 && at < phases[i - 1])) || t.split('flow itg-t9-reply-line.yaml ').length !== 5) out.push('ITG-T9 does not run its three phases once each, in order');
    // R2 WP1 (QAN-BL-CI-12): the fourth is the ONE repeat of the in-call tap, behind the detector's proof, and never a plain PASS.
    const proof = t.indexOf('node "$REPO/scripts/ios-targeted-gate/touch-drop.mjs" "${T9_LOG:-none}"');
    const again = t.indexOf('flow itg-t9-reply-line.yaml t9-in-call-again -e PHASE=in-call ');
    if (proof < 0 || again < proof || !/touch-drop\.mjs" [^\n]*\\\n\s+\|\| fail ITG-T9 /u.test(t) || !/t9-in-call-again [^\n]*\\\n\s+\|\| fail ITG-T9 /u.test(t)) out.push('ITG-T9 repeats its tap without the simulator proven to have dropped it');
    if (!/if \[ -n "\$T9_RECOVERED" \]; then\n\s+record ITG-T9 "PASS AFTER RECOVERY"/u.test(t)) out.push('a recovered ITG-T9 is not recorded PASS AFTER RECOVERY');
    const at = (s) => t.indexOf(s);
    const steps = [at('wait_json 10 read_intents t9-01-before '), at('call_command start t9-02-command'), at('-X POST "$SERVER/proof/reply-marker"'),
      at('wait_json 30 read_intents t9-07-recorded '), at('call_command end t9-08-command'), at('read_intents > "$OUT/host/t9-10-before-tap.json"'),
      at('flow itg-t9-reply-line.yaml t9-save '), at('wait_json 30 read_intents t9-12-saved ')];
    if (steps.some((i, k) => i < 0 || (k > 0 && i < steps[k - 1]))) out.push('ITG-T9 does not read the database before its call, after the turn, before the tap and after it');
    if (!t.includes('s.rows.length === 0 && s.preferences === null') || !t.includes('outcome: "PROPOSED" }])\'')
      || (t.match(/&& \$T9_PROPOSED && s\.preferences === null/gu) ?? []).length !== 2
      || !t.includes('outcome: \\"SAVED\\" }])') || !t.includes('s.preferences.replyLength === \\"ALWAYS_BRIEF\\"')) out.push('ITG-T9 does not require nothing saved before the tap and the row SAVED after it');
    if (!t.includes('[ "$T9_PLAYED" -ne 2 ] || fail ITG-T9 ') || /retry|--repeat/u.test(t)) out.push('ITG-T9 repeats after a flake');
    const w = code(proofWorld ?? '');
    if (!w.includes("if (method === 'POST' && REPLY_ACTION_ROUTE.test(path)) return true;") || !/\\\/\(\?:open\|preferences\\\/confirm\)\$\/u;/u.test(w)) {
      out.push('the proof world does not forward exactly the reply line\'s open and preference confirmation');
    }
    // RE-PINNED by ISR-01 Stage 5 (CA-S5-01): the call reply takes the ONE request builder, composed from the production classes.
    if (!s.includes('const personalReply = productionPersonalReply({ serviceApi: serverApi, telemetry, correlation });')) out.push('the proof server does not build the call reply with the real request builder');
    if (!s.includes('personalReply, router, null, replyIntents);') || !/ConversationHistoricalProjectionController, ReplyIntentsController\]/u.test(s)) {
      out.push('the proof server does not pass the REAL reply intents service to the call reply and serve its REAL controller');
    }
    if (!s.includes("@Post('reply-marker')") || !s.includes('`\\n[[act:REPLAY | part: choose]]${said === null ? \'\' : `\\n[[pref:REPLY_LENGTH=ALWAYS_BRIEF | said: ${said}]]`}`')) {
      out.push('the proof server does not mark the next reply with the part to choose and one grounded preference');
    }
  }
  // Run 45601664395 (PO, 2026-11-25): the harness's own load on a runner with no idle CPU and 129 MB free.
  if (/log stream/u.test(r)) out.push('the runner streams the app log during the cases (measured at about a third of a core)');
  if (!/ts-node\/dist\/bin\.js" --transpile-only --project/u.test(r) || !/run: node node_modules\/typescript\/bin\/tsc -p apps\/api\/tsconfig\.scripts\.json --noEmit/u.test(g)) {
    out.push('the proof server is not type-checked in its own step and run transpile-only beside the simulator');
  }
  if (!/run: sudo mdutil -a -i off/u.test(g) || g.indexOf('sudo mdutil -a -i off') > g.indexOf('-configuration Release -sdk iphonesimulator')) out.push('Spotlight is not stopped before the build');

  if (!/id: andeel-call-entry/u.test(flows)) out.push('the launch flow does not wait for the production call entry');
  if (/hideKeyboard|retry:/u.test(code(flows))) out.push('a flow hides the keyboard or retries');

  // CALL-ATTR-01 CI R2 (run 45959082296): the launch flow's clearState reinstalled the app after the runner's grant, and
  // iOS held the call in PREPARING behind its microphone prompt. The runner's fresh install is the last state reset; the
  // grant is read back from the simulator's TCC record after it and again before the start command; nothing is waited out.
  if (/clearState:\s*true/u.test(code(flows))) out.push("a flow clears the app state, which reinstalls the app and drops the runner's microphone grant");
  {
    const rc = code(r);
    const at = [
      rc.indexOf('xcrun simctl install "$UDID" "$APP"'),
      rc.indexOf('xcrun simctl privacy "$UDID" grant microphone "$BUNDLE"'),
      rc.indexOf('mic_ready granted || infrastructure '),
      rc.indexOf('flow itg-call-launch.yaml launch'),
      rc.indexOf('mic_ready before-start || infrastructure '),
      rc.indexOf('call_command start 02-command'),
    ];
    if (at.some((i, k) => i < 0 || (k > 0 && i < at[k - 1]))) {
      out.push('the microphone is not granted after the last install and read back before the launch and again before the start command');
    }
    if (!rc.includes(`value="$(sqlite3 "$db" "SELECT auth_value FROM access WHERE service = 'kTCCServiceMicrophone' AND client = '$BUNDLE';" 2>&1)"`) || !rc.includes('[ "$value" = "2" ]')) {
      out.push("the microphone readiness is not read from the simulator's TCC record as allowed (auth_value 2)");
    }
    if (/mic_ready [^\n]*\|\|\s*(?:sleep|xcrun simctl privacy)/u.test(rc)) out.push('a missing microphone authorization is waited out or re-granted instead of stopping the run');
  }

  // INTEL-LIVE-01 CP2: the lane is composed once, bound into the engine, and told of the worker's settlements.
  if (!/const attentionLane = process\.env\.PROOF_ATTENTION === 'ON' \? liveCallAttentionOf\(/u.test(s) || !/if \(attentionLane\) \{\n\s+attentionBinding\.bind\(attentionLane\);/u.test(s)) {
    out.push('the proof server does not compose the production attention lane under PROOF_ATTENTION=ON');
  }
  if (!/attentionSettlement: attentionLane \? signallingAttentionSettlement\(new CallAttentionRepository\(serverApi\), attentionLane\) : undefined/u.test(s)) out.push('the proof server does not settle the attention lane at the call\'s end');
  if (!/if \(openStreams === 0\) throw new HttpException/u.test(s)) out.push('/proof/speak arms a stimulus with no open uplink');
  if (!/evidence\('connection-lose', \{ code: args\[0\] \?\? null, reason: args\[1\] \?\? null, phase: this\.phase \?\? null, epoch: this\.epoch \?\? null \}\)/u.test(s)) out.push('a connection loss is recorded without its epoch');
  if (!/evidence\('http', \{ method: req\.method, path: req\.url\.split\('\?'\)\[0\], status: res\.statusCode, ms: Date\.now\(\) - started \}\)/u.test(s)) {
    out.push('the proof server does not record each HTTP request\'s path and status, without its query');
  }

  if (!s.includes("if (callCommand !== null && !callCommand.acked) throw new HttpException('a call command is still unanswered', 409);")) out.push('a call command can be queued over an unanswered one');
  if (!s.includes('if (callCommand === null || callCommand.taken || req.socket?.destroyed === true) return { id: null };\n      callCommand.taken = true;')) {
    out.push('a call command can be handed out more than once, or to a request whose connection closed');
  }
  if (!s.includes('!callCommand.taken || callCommand.acked) throw new HttpException')) out.push('a call command can be acknowledged twice or before it was taken');
  if (!s.includes('const timer = setTimeout(wake, 20_000);')) out.push('the proof root polls instead of one held request');

  const worldPaths = prPaths(world);
  for (const p of ['apps/mobile/**', 'packages/**', 'package-lock.json', 'scripts/cosmos-ios-world/**', WORLD]) {
    if (!worldPaths.includes(p)) out.push(`the World gate no longer runs for ${p}`);
  }
  for (const p of ['apps/api/**', 'database/**']) {
    if (worldPaths.includes(p)) out.push(`the World gate re-runs its full matrix for ${p}, which its app cannot reach`);
  }
  if (!/it reaches no API and no database/u.test(world)) out.push('the World gate does not justify its narrowed scope');
  const w = code(world);
  if (!/push:\n\s+branches: \[main\]/u.test(w)) out.push('the World gate no longer runs on a push to main');
  if (!/scripts\/cosmos-ios-world\/run-world-gate\.sh/u.test(w) || !/run: npm run test:cosmos-ios-world-gate-composition-contract/u.test(w)) out.push('the World gate lost a suite');
  return out;
}

test('the iOS Targeted Gate, its flows and the World gate hold their scope', () => {
  for (const f of FLOWS) assert.ok(existsSync(new URL(`../apps/mobile/.maestro/${f}`, import.meta.url)), `${f} exists`);
  assert.deepEqual(violations(tree()), []);
});

test('the flows tap controls the production call surfaces still carry', () => {
  const views = read('apps/mobile/src/call/CallViews.tsx');
  const rail = read('apps/mobile/src/iconography/CallRail.tsx');
  assert.match(views, /export const CALL_ENTRY_TEST_ID = 'andeel-call-entry';/u);
  assert.match(rail, /export const CALL_RAIL_TEST_ID = 'andeel-call-rail';/u);
  assert.match(rail, /testID=\{`\$\{CALL_RAIL_TEST_ID\}:end`\}/u);
  assert.match(read('apps/mobile/src/conversation/AnalysisReturnBar.tsx'), /testID="andeel-depth-to-conversation"/u);
  const runner = read(RUNNER);
  assert.match(runner, /-e ID=andeel-call-entry -e WAIT_ID=andeel-call-rail:end/u);
  assert.match(runner, /-e ID=andeel-depth-to-conversation -e WAIT_ID=andeel-call-entry/u);
  assert.match(runner, /flow itg-call-gone\.yaml end /u);
});

test("ITG-T9's flow reads the reply line's own testIDs and words, and the proof server marks with the parser's own grammar", () => {
  const flow = read(T9_FLOW);
  const line = read('apps/mobile/src/reply-action/ReplyActionLine.tsx');
  const copy = read('apps/mobile/src/reply-action/copy.ts');
  for (const id of ['andeel-reply-action-in-call-', 'andeel-reply-action-open-', 'andeel-reply-preference-proposed-', 'andeel-reply-preference-save-', 'andeel-reply-preference-saved-']) {
    assert.ok(line.includes(`testID={\`${id}\${id}\`}`) || line.includes(`\`${id}\${id}\``), `the reply line draws ${id}`);
    assert.ok(flow.includes(`id: ${id}\${TURN}`), `the flow reads ${id}`);
  }
  // Run 48054846756 (d5bd6c87): the simulator's UI was English and the flow read Arabic only, so ITG-T9 failed on the
  // language, not on the line. Each phase accepts the line's own words in EITHER language, both from its copy, each as one
  // alternation of the same element's text — never a looser pattern.
  for (const [key, words, english] of [['choosePart', 'اختيار الجزء لإعادة العرض', 'Choose the part to replay'], ['savePreference', 'حفظ', 'Save'], ['preferenceSaved', 'حُفظ في تفضيلات التعامل:', 'Saved to Interaction Preferences:'], ['preferenceProposed', 'اقتراح لتفضيلات التعامل:', 'Suggested for Interaction Preferences:']]) {
    assert.ok(copy.includes(`${key}: { id: '`) && copy.includes(`ar: '${words}', en: '${english}'`), `${key} is «${words}» / '${english}' in the reply line's copy`);
    assert.ok(code(flow).includes(`(${words}|${english})`), `the flow reads «${words}» or '${english}', as one alternation`);
  }
  assert.ok(!/text: "\.[*+]"/u.test(code(flow)), 'no text pattern matches anything');
  assert.match(read('apps/mobile/src/conversation/AnalysisReturnBar.tsx'), /testID="andeel-depth-to-conversation"/u);
  assert.ok(!/clearState|retry:|hideKeyboard/u.test(code(flow)), 'the flow clears, retries or hides nothing');
  assert.match(code(flow), /assertTrue: \$\{PHASE == 'in-call' \|\| PHASE == 'after-end' \|\| PHASE == 'save'\}/u, 'an unknown phase fails instead of passing empty');
  // The marker the proof server writes is one the ONE parser reads: an action of a known kind and a well-shaped preference.
  const markup = read('apps/api/src/reply-intents/reply-intent-markup.ts');
  // RE-PINNED by ISR-01 Stage 5 (CA-S5-11): the same two openers, plus the Memory request's.
  assert.match(markup, /const OPENERS = \['\[\[act:', '\[\[pref:', '\[\[mem:', '\[\[rem:'\] as const;/u); // RE-PINNED by R3 WP5 (declared): and the reminder's
  assert.match(read('apps/api/src/capabilities/andeel-capability-catalogue.ts'), /part: \{ kind: 'CHOICE', values: \['whole', 'recent', 'topic', 'choose'\], required: true \}/u);
  assert.match(read('apps/api/src/interaction-preferences/interaction-preferences.types.ts'), /REPLY_LENGTH: \['DEFAULT', 'ALWAYS_BRIEF'\]/u);
});

test('ITG-04 asserts the approved end (S8B-06 CP3 J3): the call line goes and the Analysis stays; UT-1 taps back to the entry', () => {
  // Run 45571644129: the call ended USER_ENDED on the server at the tap and the call line went, but the flow waited for the
  // call entry on the Analysis, where it is never drawn. The person's own End does not move them (J3).
  const gone = code(read('apps/mobile/.maestro/itg-call-gone.yaml'));
  assert.ok(!/tapOn/u.test(gone), 'the end flow touches nothing');
  const goes = gone.indexOf('notVisible:\n      id: ${ID}');
  assert.ok(goes >= 0 && gone.indexOf('assertVisible:\n    id: ${STAY_ID}') > goes, 'the call line goes, then the Analysis is still there');
  const r = read(RUNNER);
  assert.match(r, /s\.call\.state === "ENDED" && s\.call\.end_reason === "USER_ENDED"/u, 'the server still must end the call USER_ENDED');
  assert.match(r, /flow itg-call-tap\.yaml ut-1 -e ID=andeel-depth-to-conversation -e WAIT_ID=andeel-call-entry/u, 'the door back to the entry is a UI touch check');
  assert.ok(!existsSync(new URL('../apps/mobile/.maestro/itg-call-end.yaml', import.meta.url)), 'the touch-driven end flow is gone');
  assert.match(read('docs/e2e/QANDEEL_S8B_06_CALL_UI_LIVE_MAP_DEVICE_CLOSURE_RECORD_v1.md'), /the person's own End \(app, notification, system UI\) does not move them/u,
    'the behaviour asserted is the approved one');
});

test('the call commands and the attention probe are proof-only: no Product module reaches them, and the Product entry is unchanged', () => {
  const walk = (dir) => readdirSync(new URL('../' + dir, import.meta.url), { withFileTypes: true }).flatMap((e) => {
    const p = dir + '/' + e.name;
    if (e.isDirectory()) return ['__validation__', '__tests__', 'node_modules'].includes(e.name) ? [] : walk(p);
    return /\.(ts|tsx|js|jsx)$/u.test(e.name) ? [p] : [];
  });
  const reaching = [...walk('apps/mobile/src'), ...walk('apps/api/src')].filter((p) => /s806cp3-call-commands|s806cp3-attention-probe|\/proof\/(call|probe|clock)/u.test(read(p)));
  assert.deepEqual(reaching, []);
  assert.match(read('apps/mobile/package.json'), /"main": "expo-router\/entry"/u);
});

test('BG-10 is clarified, not relaxed (PO directive 2026-11-25)', () => {
  const backlog = read('docs/qandeel-canonical-backlog-v1.md');
  assert.match(backlog, /\*\*BG-10 clarification — validation proportional to impact \(PO directive, 2026-11-25; recorded by\nINTEL-LIVE-01 CP1\)\.\*\*/u);
  for (const clause of [/iOS compatibility stays mandatory and no blanket exemption exists/u, /never marked NOT TESTED to avoid its cost/u,
    /a build alone is insufficient/u, /are never deleted or weakened/u, /reported as not run, never as passed/u, /\.github\/workflows\/ios-targeted-gate\.yml/u]) {
    assert.match(backlog.replace(/\s+/gu, ' '), clause);
  }
  assert.match(read('AGENTS.md'), /BG-10 clarification, PO 2026-11-25/u);
});

test('each refusal is real: planted regressions are caught', () => {
  const base = tree();
  const plant = (key, from, to) => {
    assert.ok(base[key].includes(from), `the plant anchor exists in ${key}: ${from.slice(0, 60)}`);
    return { ...base, [key]: base[key].replace(from, to) };
  };
  for (const [what, mutated] of [
    ['the attention lane trigger removed', plant('gate', "      - 'apps/api/src/live-attention/**'\n", '')],
    ['a retry added', plant('gate', '        run: bash scripts/ios-targeted-gate/run-live-call-gate.sh', '        continue-on-error: true\n        run: bash scripts/ios-targeted-gate/run-live-call-gate.sh')],
    ['the lane left OFF', plant('runner', 'PROOF_ATTENTION=ON PROOF_ATTENTION_SCENARIO=d', 'PROOF_ATTENTION_SCENARIO=d')],
    ['the probe left OFF', plant('runner', 'PROOF_ATTENTION_SCENARIO=d PROOF_PROBE=ON ', 'PROOF_ATTENTION_SCENARIO=d ')],
    ['v3 negotiation not required', plant('runner', 'wait_check 10 07-v3 v3 "$EPOCH" || fail ITG-07', 'wait_check 10 07-v3 v3 "$EPOCH" || true')],
    ['the phone not compared with the database', plant('checks', 'latest.seq >= a.lastSeq && latest.marks === openTotal(a)', 'latest.seq >= 0')],
    ['a clock echo other than null accepted', plant('checks', 'noclock > 0 && noclock === echoes.length', 'noclock >= 0')],
    ['the restore not checked', plant('runner', 'wait_check 60 08-restored restored "$EPOCH" "$DROP_AT" || fail ITG-08', 'true || fail ITG-08')],
    ['frames not withheld before the restore', plant('runner', 'curl -s -m 5 -f -X POST "$SERVER/proof/attention-hold?on=1"', 'true')],
    ['the cleanup not checked', plant('runner', 'wait_check 30 09-cleanup cleanup "$END_AT" || fail ITG-09', 'true || fail ITG-09')],
    ['the launch clearing state again', plant('flows', '- launchApp:\n    stopApp: true', '- launchApp:\n    clearState: true\n    stopApp: true')],
    ['the grant made before the last install', plant('runner', 'xcrun simctl install "$UDID" "$APP" || fail ITG-01', 'xcrun simctl privacy "$UDID" grant microphone "$BUNDLE" || true\nxcrun simctl install "$UDID" "$APP" || fail ITG-01')],
    ['the grant not read back', plant('runner', 'mic_ready granted || infrastructure ', 'true || infrastructure ')],
    ['no readiness before the start command', plant('runner', 'mic_ready before-start || infrastructure ', 'true || infrastructure ')],
    ['the readiness read after the start command', plant('runner', "mic_ready before-start || infrastructure \"the microphone authorization was not in place before the start command ($(cat \"$OUT/host/mic-before-start.txt\")); no start command was sent\"\n", '')],
    ['a missing grant waited out', plant('runner', 'mic_ready before-start || infrastructure ', 'mic_ready before-start || sleep 30 || infrastructure ')],
    ['the readiness not the TCC allow', plant('runner', '[ "$value" = "2" ]', '[ -n "$value" ]')],
    ['the probe on by default', plant('server', "return { on: process.env.PROOF_PROBE === 'ON',", 'return { on: true,')],
    ['the probe ignoring the server', plant('probe', 'if (body?.on !== true) return;', '')],
    ['the probe feeding the layer', plant('probe', '    const call: CallOwner = runtime.call;', '    const call: CallOwner = runtime.call;\n    void dispatch();')],
    ['the probe dropped from the proof root', plant('root', 'const stopProbe = followAttentionProbe({', 'const stopProbe = (({}) => () => undefined)({')],
    ['every new connection held', plant('server', 'if (heldEpochs.has(channel.epoch)) {', 'if (heldEpochs.size > 0) {')],
    ['an unrun case made PASS', plant('runner', 'record "$c" "NOT TESTED" "$1"', 'record "$c" PASS "$1"')],
    ['playout not required', plant('runner', 'e.close_reason === "PLAYED_OUT"', 'true')],
    ['a recovery recorded as PASS', plant('runner', 'record ITG-03 "PASS AFTER RECOVERY"', 'record ITG-03 PASS')],
    ['a second loss tolerated', plant('runner', '[ "$TURN" -ne 2 ] || fail ITG-03', 'true || fail ITG-03')],
    ['a repeat without a loss', plant('runner', 'if [ "$TURN" -eq 2 ]; then', 'if [ "$TURN" -ne 0 ]; then')],
    ['a repeat before reconnection', plant('runner', 's.call.epoch > $LOST_EPOCH', 'true')],
    ['a third stimulus', plant('runner', '  wait_turn 120 03-repeat "$BEFORE"', '  curl -s -X POST "$SERVER/proof/speak?ms=1500"\n  wait_turn 120 03-repeat "$BEFORE"')],
    ['the loss taken from elsewhere', plant('runner', 'if [ "$(losses)" -gt "$before" ]; then', 'if false; then')],
    ['the diagnostics dropped', plant('runner', '\nstart_client_diagnostics\n', '\n')],
    ['the diagnostics started late again', plant('runner', '\nstart_client_diagnostics\nflow itg-call-launch.yaml', '\nflow itg-call-launch.yaml')],
    ['the pid read once', plant('runner', '( while :; do pid="$(pgrep -x ANDEEL | head -n 1)"', 'pid="$(pgrep -x ANDEEL | head -n 1)"; ( while :; do')],
    ['the HTTP evidence dropped', plant('server', "evidence('http', {", 'void ({')],
    ['the HTTP evidence with its query', plant('server', "path: req.url.split('?')[0]", 'path: req.url')],
    ['a functional case by touch again', plant('runner', 'call_command start 02-command \\', 'flow itg-call-tap.yaml connect -e ID=andeel-call-entry -e WAIT_ID=andeel-call-rail:end -e SHOT=02-in-call \\')],
    ['the acknowledgement not awaited', plant('runner', 'grep -q "\\"outcome\\":\\"$want\\"" "$OUT/host/$saved.jsonl"', 'true')],
    ['a UI touch failure failing the job', plant('runner', 'ut UT-2 FAIL "a tap on the call entry did not draw', 'fail ITG-02 "a tap on the call entry did not draw')],
    ['a UI touch check repeated', plant('runner', '  FLOW_SECONDS=120 flow itg-call-tap.yaml ut-2 ', '  FLOW_SECONDS=120 flow itg-call-tap.yaml ut-2 -e ID=andeel-call-entry || FLOW_SECONDS=120 flow itg-call-tap.yaml ut-2 ')],
    ['an unreached UI touch check made PASS', plant('runner', 'ut "$c" "NOT TESTED" "not reached', 'ut "$c" PASS "not reached')],
    ['the UI touch results hidden', plant('gate', 'cat "$RUNNER_TEMP/itg/ui-touch.tsv"', 'true')],
    ['the touch-drop recovery kept', plant('runner', '# ITG-02 — connect, by the start command', 'TAP_RECOVERED=""\n# ITG-02 — connect, by the start command')],
    ['a command handed out twice', plant('server', 'callCommand === null || callCommand.taken || req.socket', 'callCommand === null || req.socket')],
    ['a command handed to a closed connection', plant('server', ' || req.socket?.destroyed === true) return { id: null };', ') return { id: null };')],
    ['a command queued over an unanswered one', plant('server', "if (callCommand !== null && !callCommand.acked) throw new HttpException('a call command is still unanswered', 409);", '')],
    ['the follower polling instead of one held request', plant('server', 'setTimeout(wake, 20_000);', 'setTimeout(wake, 0);')],
    ["start without the entry's guard", plant('commands', "  if (owner.getState().stage === 'PREPARING') return 'BUSY';\n", '')],
    ["end not the owner's", plant('commands', "if (command === 'end') {\n    owner.end();", "if (command === 'end') {")],
    ['a command from off the loopback', plant('commands', "'http://127.0.0.1:8806'", "'http://10.0.2.2:8806'")],
    ['the follower dropped from the proof root', plant('root', 'const stopCommands = followProofCallCommands({', 'const stopCommands = (({}) => () => undefined)({')],
    ['the loss epoch dropped', plant('server', ', epoch: this.epoch ?? null });', ' });')],
    ['the app log streamed again', plant('runner', '  CLIENT_LOG_FROM="$(date', '  xcrun simctl spawn "$UDID" log stream --style compact &\n  CLIENT_LOG_FROM="$(date')],
    ['the client log without INFO', plant('runner', 'log show --style compact --info --last', 'log show --style compact --last')],
    ['the client log warning mixed into the log again', plant('runner', '> "$OUT/client/app-log.txt" 2> "$OUT/client/app-log.err"', '> "$OUT/client/app-log.txt" 2>&1')],
    ['the lifecycle signals dropped', plant('server', "evidence(operation.startsWith('clock_') ? 'clock-signal' : 'call-signal', { operation, outcome });", "if (operation.startsWith('clock_')) evidence('clock-signal', { operation, outcome });")],
    ["the server's closes unrecorded", plant('server', "evidence('connection-shut', {", "void ('connection-shut', {")],
    ['the trace dropped from the proof root', plant('root', 'const stopTrace = followProofCallTrace({', 'const stopTrace = (({}) => () => undefined)({')],
    ['the trace sent off the loopback', plant('trace', '${PROOF_CALL_COMMANDS_BASE}/proof/call/trace?seq=', 'http://10.0.2.2:8806/proof/call/trace?seq=')],
    ['the trace accepting free text', plant('server', "|| !/^[A-Z_]{1,32}$/u.test(stage ?? '') || !/^[A-Z_]{1,32}$/u.test(notice ?? '')) throw new HttpException", "|| false) throw new HttpException")],
    ['the server type-checked beside the simulator', plant('runner', '/bin.js" --transpile-only --project', '/bin.js" --project')],
    ['transpile-only without a type-check', plant('gate', '        run: node node_modules/typescript/bin/tsc -p apps/api/tsconfig.scripts.json --noEmit', '        run: true')],
    ['Spotlight left indexing', plant('gate', '        run: sudo mdutil -a -i off', '        run: true')],
    ['the settlement dropped', plant('server', 'attentionSettlement: attentionLane ? signallingAttentionSettlement(new CallAttentionRepository(serverApi), attentionLane) : undefined,', '')],
    ['the API re-added to the World gate', plant('world', "      - 'packages/**'\n", "      - 'packages/**'\n      - 'apps/api/**'\n")],
    ['a World gate suite removed', plant('world', 'run: npm run test:cosmos-ios-world-gate-composition-contract', 'run: true')],
    ['ITG-T9 dropped from the cases', plant('runner', 'ITG-06 ITG-T9"', 'ITG-06"')],
    ['ITG-T9 not reading the database before the tap', plant('runner', 'read_intents > "$OUT/host/t9-10-before-tap.json"', 'true')],
    ['ITG-T9 accepting a preference saved before the tap', plant('runner', 's.rows.length === 0 && s.preferences === null', 's.rows.length === 0')],
    ['ITG-T9 not requiring the row SAVED', plant('runner', 'outcome: \\"SAVED\\" }])', 'outcome: \\"PROPOSED\\" }])')],
    ['ITG-T9 repeating its turn after a loss', plant('runner', '[ "$T9_PLAYED" -ne 2 ] || fail ITG-T9 ', '[ "$T9_PLAYED" -ne 2 ] || true || fail ITG-T9 ')],
    ['ITG-T9 a phase repeated', plant('runner', 'FLOW_SECONDS=180 flow itg-t9-reply-line.yaml t9-save ', 'FLOW_SECONDS=180 flow itg-t9-reply-line.yaml t9-save -e PHASE=save || FLOW_SECONDS=180 flow itg-t9-reply-line.yaml t9-save ')],
    ['ITG-T9 repeating its tap without proof of a drop', plant('runner', 'node "$REPO/scripts/ios-targeted-gate/touch-drop.mjs" "${T9_LOG:-none}"', 'true "${T9_LOG:-none}"')],
    ['ITG-T9 a proof that does not decide', plant('runner', '"$OUT/host/t9-07-touch.json" \\\n    || fail ITG-T9', '"$OUT/host/t9-07-touch.json" \\\n    || true || fail ITG-T9')],
    ['ITG-T9 a recovery recorded as PASS', plant('runner', 'record ITG-T9 "PASS AFTER RECOVERY"', 'record ITG-T9 PASS')],
    ['ITG-03 not waiting for the uplink', plant('runner', '> "$OUT/host/03-speak.json"; then SPOKE=0; break; fi', '> "$OUT/host/03-speak.json"; then SPOKE=0; fi; break')],
    ['the hold lost at a resume', plant('server', 'if (holdFollowsCall) {', 'if (false) {')],
    ['the hold kept after the cut', plant('server', '      holdFollowsCall = false;\n      const n', '      const n')],
    ['ITG-08 comparing with a connection that had already gone', plant('runner', 'EPOCH="$HELD_EPOCH"\n', '')],
    ['UT-3 waiting for the entry again', plant('runner', 'ut-3 -e ID=andeel-call-rail:end -e WAIT_ID=andeel-depth-to-conversation', 'ut-3 -e ID=andeel-call-rail:end -e WAIT_ID=andeel-call-entry')],
    ['ITG-T9 speaking twice', plant('runner', '  if curl -s -m 5 -f -X POST "$SERVER/proof/speak?ms=1500" > "$OUT/host/t9-05-speak.json"', '  curl -s -X POST "$SERVER/proof/speak?ms=1500"\n  if curl -s -m 5 -f -X POST "$SERVER/proof/speak?ms=1500" > "$OUT/host/t9-05-speak.json"')],
    ['the call reply without the real reply intents service', plant('server', 'router, null, replyIntents);', 'router);')],
    ['the reply intents controller not served', plant('server', 'ConversationHistoricalProjectionController, ReplyIntentsController]', 'ConversationHistoricalProjectionController]')],
    ['the reply marker ungrounded', plant('server', '| said: ${said}]]', '| said: anything]]')],
    ['the proof world not forwarding the confirmation', plant('proofWorld', "  if (method === 'POST' && REPLY_ACTION_ROUTE.test(path)) return true;\n", '')],
    ['the proof world forwarding every reply action', plant('proofWorld', '\\/(?:open|preferences\\/confirm)$/u;', '\\/.*$/u;')],
  ]) {
    assert.notDeepEqual(violations(mutated), [], `${what} must be refused`);
  }
});

// CALL-ATTR-01 CI R1 (PR #416, run 45927739108): ITG-09 failed although the phone and its stage held no mark and the call
// had ENDED. The USER half's settlement expired the mark (the database's latest event, seq 10, open set empty) while the
// call was ACTIVE, about 190 ms before the end command; the phone's `applied` row reached the server after the runner's
// END_AT, and the check took the first `applied` row after END_AT as the end's drop. The check now correlates the actual
// removal (the held row after the last one holding a mark) at the phone's own instant. These run the checker itself.
test("ITG-09's cleanup check correlates the actual mark removal, and still refuses a kept mark or a premature drop", () => {
  const END = 1_000_000;
  const mirror = createHarnessMirror('andeel-itg09-cleanup-');
  const checker = fileURLToPath(new URL(`../${CHECKS}`, import.meta.url));
  const row = (kind, phoneAt, seq, marks, stage, at = phoneAt + 80) => ({ at, kind: 'probe', row: kind, phoneAt, seq, marks, digest: kind === 'digest' ? `d${marks}` : null, stage });
  const held = [row('applied', END - 11_000, 9, 1, 'ACTIVE'), row('tick', END - 1_300, 9, 1, 'ACTIVE')];
  const run = (name, rows, attention, endAt = END) => {
    writeFileSync(join(mirror, `${name}.jsonl`), rows.map((r) => JSON.stringify(r)).join('\n'));
    writeFileSync(join(mirror, `${name}.json`), JSON.stringify(attention));
    const r = spawnSync(process.execPath, [checker, `${name}.jsonl`, `${name}.json`, 'cleanup', String(endAt)], { cwd: mirror, encoding: 'utf8' });
    return { ok: r.status === 0, out: `${r.stdout}${r.stderr}`.trim() };
  };
  const bare = row('digest', END + 5_900, 0, 0, 'IDLE');
  try {
    // The CI R1 shape: removed by the database's latest event while ACTIVE, received after END_AT (and, either way, the race).
    const dbRemoval = [...held, row('applied', END - 40, 10, 0, 'ACTIVE', END + 40), row('tick', END + 650, 10, 0, 'ENDING'), bare];
    for (const endAt of [END, END - 100, END + 100]) {
      const r = run(`db-${endAt}`, dbRemoval, { lastSeq: 10, open: [] }, endAt);
      assert.ok(r.ok, `the database's own removal is not a premature cleanup (END_AT ${endAt - END}): ${r.out}`);
      assert.match(r.out, /left with the database's latest event \(seq 10, open 0\) at the call's ACTIVE/u);
    }
    // The end's cleanup: a mark still shown at the end is dropped with the call no longer ACTIVE.
    const byEnd = [...held, row('tick', END + 650, 9, 0, 'ENDING'), bare];
    assert.ok(run('end', byEnd, { lastSeq: 9, open: [{ n: 1 }] }).ok, 'the end drops a mark it still showed');
    for (const [what, rows, attention] of [
      ['a mark kept after the end', [...held, row('tick', END + 650, 9, 1, 'ENDING'), bare], { lastSeq: 9, open: [{ n: 1 }] }],
      ['a mark kept by the stage', [...held, row('tick', END + 650, 9, 0, 'ENDING'), row('digest', END + 5_900, 9, 1, 'IDLE')], { lastSeq: 9, open: [{ n: 1 }] }],
      ['a premature drop while ACTIVE without an event', [...held, row('tick', END - 500, 9, 0, 'ACTIVE'), row('tick', END + 650, 9, 0, 'ENDING'), bare], { lastSeq: 9, open: [{ n: 1 }] }],
      ['a premature drop while ACTIVE received after the end', [...held, row('tick', END + 300, 9, 0, 'ACTIVE'), row('tick', END + 650, 9, 0, 'ENDING'), bare], { lastSeq: 9, open: [{ n: 1 }] }],
      ['a drop by an event that is not the database\'s latest', [...held, row('applied', END - 40, 10, 0, 'ACTIVE'), bare], { lastSeq: 11, open: [] }],
      ['a drop by an event while the database still holds a subject', [...held, row('applied', END - 40, 10, 0, 'ACTIVE'), bare], { lastSeq: 10, open: [{ n: 1 }] }],
      ['a drop not ACTIVE but before the end, without an event', [...held, row('tick', END - 300, 9, 0, 'ENDING'), bare], { lastSeq: 9, open: [{ n: 1 }] }],
      ['no stage compiled', [...held, row('tick', END + 650, 9, 0, 'ENDING')], { lastSeq: 9, open: [{ n: 1 }] }],
    ]) {
      const r = run(what.replace(/\W+/gu, '-'), rows, attention);
      assert.ok(!r.ok, `${what} must be refused: ${r.out}`);
    }
  } finally {
    removeHarnessMirror(mirror);
  }
});

// RECOVERY-01 Task 9.1 (QAN-BL-CI-11; Task 9 record §18.4.3, run 47917666161 on 78e7be55): the USER half's settlement
// expired the last mark at seq 6 (the lane SENT a STATE with 0 entries on the live connection; the phone applied it 6 ms
// later). Seq 7 – 9 were opened and closed while ITG-08 withheld their frames, and seq 10 expired again after the restore,
// so the removal was the database's own but not its LATEST event, and the check refused it. A removal is now also the
// database's when the lane SENT, no later than the phone applied it, a frame at exactly that seq that leaves nothing open.
test("ITG-09's cleanup accepts the database's own earlier removal only with the frame that made it, and still refuses every drop without one", () => {
  const END = 2_000_000;
  const mirror = createHarnessMirror('andeel-itg09-earlier-');
  const checker = fileURLToPath(new URL(`../${CHECKS}`, import.meta.url));
  const row = (kind, phoneAt, seq, marks, stage, at = phoneAt + 80) => ({ at, kind: 'probe', row: kind, phoneAt, seq, marks, digest: kind === 'digest' ? `d${marks}` : null, stage });
  const frame = (seq, sentAt, extra) => ({ at: sentAt, kind: 'attention-sent', epoch: 4, sentAt, seq, delivery: 'SENT', ...extra });
  const removedAt = END - 64_000;
  const before = [row('applied', END - 80_000, 5, 1, 'ACTIVE'), row('tick', END - 70_000, 5, 1, 'ACTIVE')];
  const after = [row('applied', removedAt, 6, 0, 'ACTIVE'), row('tick', END - 20_000, 6, 0, 'ACTIVE'), row('tick', END - 3_000, 10, 0, 'ACTIVE'),
    row('tick', END + 650, 10, 0, 'ENDING'), row('digest', END + 5_900, 0, 0, 'IDLE')];
  const emptied = frame(6, removedAt - 6, { frame: 'STATE', entries: 0 });
  const attention = { lastSeq: 10, open: [] };
  const run = (name, rows) => {
    writeFileSync(join(mirror, `${name}.jsonl`), rows.map((r) => JSON.stringify(r)).join('\n'));
    writeFileSync(join(mirror, `${name}.json`), JSON.stringify(attention));
    const r = spawnSync(process.execPath, [checker, `${name}.jsonl`, `${name}.json`, 'cleanup', String(END)], { cwd: mirror, encoding: 'utf8' });
    return { ok: r.status === 0, out: `${r.stdout}${r.stderr}`.trim() };
  };
  try {
    const state = run('state', [...before, emptied, ...after]);
    assert.ok(state.ok, `the database's own earlier removal is not a premature drop: ${state.out}`);
    assert.match(state.out, /left with the database's event at seq 6 \(STATE, 0 entries, sent on epoch 4 6 ms before applied; lastSeq 10, open 0\)/u);
    const expired = run('expired', [...before, frame(6, removedAt - 6, { frame: 'EVENT', op: 'EXPIRED', track: 'USER' }), ...after]);
    assert.ok(expired.ok, `an EVENT EXPIRED at the removal's seq is the database's removal: ${expired.out}`);
    for (const [what, frames] of [
      ['no frame at the removal seq', []],
      ['a frame that still held an entry', [{ ...emptied, entries: 1 }]],
      ['a frame sent after the phone dropped the mark', [{ ...emptied, sentAt: removedAt + 5_000, at: removedAt + 5_000 }]],
      ['a frame the lane withheld', [{ ...emptied, delivery: 'WITHHELD' }]],
      ['a frame that opens (EVENT SET)', [frame(6, removedAt - 6, { frame: 'EVENT', op: 'SET', track: 'USER' })]],
      ['an emptying frame at another seq', [{ ...emptied, seq: 7 }]],
    ]) {
      const r = run(what.replace(/\W+/gu, '-'), [...before, ...frames, ...after]);
      assert.ok(!r.ok, `${what} must be refused: ${r.out}`);
    }
    // The drop as a tick with no new seq stays refused even with the emptying frame present.
    const tick = run('tick', [...before, emptied, row('tick', removedAt, 5, 0, 'ACTIVE'), ...after.slice(1)]);
    assert.ok(!tick.ok, `a tick drop with no new seq must be refused: ${tick.out}`);
  } finally {
    removeHarnessMirror(mirror);
  }
});
