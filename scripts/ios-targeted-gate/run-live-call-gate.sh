#!/usr/bin/env bash
# INTEL-LIVE-01 CP1 — the iOS Targeted Gate for the live call (PO directive 2026-11-25 §3/§4). VALIDATION ONLY.
#
# usage: DATABASE_URL=<loopback throwaway database, migrations applied> \
#          bash scripts/ios-targeted-gate/run-live-call-gate.sh <app-dir> <out-dir> <simulator-udid>
#
# The .app is the S8B-06 CP3 proof build (select-s806cp3-proof-entry.mjs pointed `main` at the proof root for that build
# only): the PRODUCTION runtime, Conversation and call surfaces and the REAL native call engine, over the S8B-06 CP3 proof
# server (apps/api/scripts/s8b-06-cp3-device-proof-server.ts) — the REAL S8B-05 live call (gateway, engine, endpointer,
# reply pacing, call analysis worker) with the INTEL-LIVE-01 provisional attention lane ON (PROOF_ATTENTION=ON, a fake
# evaluator). The simulator reaches it on 127.0.0.1:8806, its own loopback. A GitHub macOS runner has no microphone: the
# server replaces what it hears of THIS proof's uplink with a synthetic voiced signal for the length `/proof/speak` asks
# (energy, never speech) so the endpointer can end a turn. Nothing paid, no provider, no account, no credential.
#
# Cases, each PASS / FAIL / NOT TESTED in <out-dir>/results.tsv. A case after a failure is NOT TESTED, never PASS; the
# script exits non-zero unless every case passed. Nothing retries, with TWO exceptions, each recorded and never a plain PASS.
# ITG-T9's one tap DURING a call is repeated once, only when the flow's own simulator log proves that the simulator dropped it
# (touch-drop.mjs; QAN-BL-CI-12; the R2 contract's section 5, PO 2026-12-29). And (PO, 2026-11-25, option 1) ITG-03 repeats its
# spoken turn exactly once, and only after the server itself recorded the call's connection lost before PLAYED_OUT (the frozen
# 3 s silence rule ended it, run 45586185915). The first attempt's evidence is kept; the repeat is made only once the call is
# ACTIVE again at a later epoch; a repeat that plays out is recorded PASS AFTER RECOVERY, never PASS; a second loss fails it.
#
# The functional cases start and end the call WITHOUT a touch (PO, 2026-11-25, the final functional validation approach):
# the simulator's synthetic touch delivery dropped the call-entry tap three times (runs 45612961224, 45630621237,
# 45659136860). `POST /proof/call?do=start|end` queues ONE command; the proof root takes it once and calls the session's own
# CallOwner exactly as the call entry (`if (!preparing) void owner.start()`) and the call line's End (`owner.end()`) do
# (apps/mobile/src/voice-call/__validation__/s806cp3-call-commands.ts), then acknowledges it; each case waits for that
# acknowledgement in the server's evidence. Everything after it is the app's own call: capability, the server's truth, the
# microphone, consent, the platform call, the native engine, the socket and protocol, the backend and the attention lane.
# This proves the call, never a touch.
#
#   ITG-01 launch     the proof build installs and launches; the Conversation's call entry is drawn
#   ITG-02 connect    the start command (the call entry's own call) opens a call the server holds ACTIVE
#                     (qandeel.live-call.v1 HELLO accepted); the call line's End is drawn
#   ITG-03 turn       one turn through the live-call backend: endpointer commit, reply, and the reply PLAYED_OUT, which
#                     only the iOS engine's own PLAYOUT confirmations can produce; the call line is still drawn after it.
#                     PASS AFTER RECOVERY: the one repeat above played out (the interruption stays an open finding)
#   ITG-04 end        the end command (End's own call) ends the call USER_ENDED; the call line goes and the Analysis stays
#                     (S8B-06 CP3 J3: the person's own End does not move them)
#
# UI touch, reported SEPARATELY in <out-dir>/ui-touch.tsv after the functional cases (PASS / FAIL / NOT TESTED; it never
# changes the exit status and never counts as functional evidence; nothing repeats):
#   UT-1 the door back to the Conversation, by a tap: the call entry is drawn again
#   UT-2 a tap on the call entry opens a second call the server holds ACTIVE; the call line's End is drawn
#   UT-3 a tap on End ends that call USER_ENDED; the call line goes and the Analysis stays (J3, as ITG-04)
#   ITG-07 v3         INTEL-LIVE-01 CP2 (protocol v3, D-3): the iOS phone negotiated v3 (the lane SENT it an
#                     ATTENTION_STATE on the call's connection, which only a v3 connection ACTIVE on that call is sent) and
#                     answered v2's clock marks inside v3 with null (NOCLOCK); corpus scenario (d)'s segments 2–6 (a SET,
#                     then its correction: WITHDRAW and a new SET) reach the phone, which applies the database's latest
#                     event and then holds exactly its open subjects; the production Personal COSMOS owner compiles a stage
#                     with the mark (a new digest)
#   ITG-08 restore    with the connection's attention frames withheld (as if lost in transit), segments 7–10 (a SET, then
#                     its negation: WITHDRAW and a new SET) are written while the phone stays behind; the live-call
#                     sockets are cut (the hold follows the call until that cut, QAN-BL-CI-16), the phone resumes on a new connection, which is sent an ATTENTION_STATE, and the
#                     phone again holds exactly the database's open subjects at its latest event
#   ITG-09 cleanup    after the end, the phone holds no mark (any still shown at the end dropped with the call no longer
#                     ACTIVE) and the stage it compiles has none
# ITG-07 – ITG-09 read the proof app's attention probe (`s806cp3-attention-probe.ts`, ON only with PROOF_PROBE=ON): it
# watches the session's own CallOwner and a mirror of the production Personal owner and reports instants; nothing is
# injected into the phone's layer or the map, which the REAL v3 frames alone feed. Corpus scenario (d) runs with the
# annotation oracle (PROOF_ATTENTION_SCENARIO=d): ITG-03's one utterance is its first segment (no development); ANDEEL's
# side is CP1's proof subject (the scenario has no ANDEEL annotation). v1 and v2 compatibility is the API gateway's e2e
# and the client's tests (an iOS build offers v3 and v1 only and cannot be a v1 client here).
#   ITG-05 attention  the provisional attention lane evaluated and wrote both tracks (SET events) and settled both halves
#                     COMPLETE at the call's end; no write failed
#   ITG-06 stability  the app is still running and no crash report names it
#   ITG-T9 reply line RECOVERY-01 Task 9 (record §18.5, BG-10; Task 9.1 record §19.9): on a call of its own, a reply the
#                     proof server marked (`/proof/reply-marker`: a prepared Replay part to choose and one grounded
#                     REPLY_LENGTH proposal) is recorded by the REAL 0233 writer; once it played out, the quiet in-call line
#                     names the part; after End the reply line offers «اختيار الجزء لإعادة العرض» and the proposed
#                     preference with «حفظ»; a tap on «حفظ» saves it, said only with the server's answer, and the database
#                     row says SAVED. The database is read before the call, after the turn and before the tap: nothing is
#                     created or saved before the tap. It runs LAST (after the UI touch checks): the line is drawn in the
#                     Conversation only, which a call leaves for the Analysis (G1.2), so it needs two taps (the door back, and
#                     «حفظ»); inside ITG-03's call they would move the reader before ITG-04's J3 check and the UI touch checks'
#                     first tap. So no verdict above depends on it. Its FAIL ends the run red like any functional case; a
#                     flake is recorded as it is, never repeated.
#
# NOT proven here: the real microphone, echo cancellation, CallKit, Bluetooth, a physical iPhone (a separate future
# requirement), and the COSMOS World (the World gate's, when its own inputs change). Kept in <out-dir>: every screenshot,
# Maestro's debug output, the server's content-free evidence (counts and THIS proof's synthetic identifiers) and the host
# reads of the call and the attention lane. From before ITG-01 on, <out-dir>/client holds lightweight client-side diagnostics, never a
# verdict: the app's unified log at default level (this proof's synthetic data only; read once when the run ends, never
# streamed), a once-a-second host load and app CPU line, and a host `top` and largest-resident snapshot at each connection
# loss and failure.
set -u
if [ "$#" -ne 3 ]; then echo "usage: run-live-call-gate.sh <app-dir> <out-dir> <udid>"; exit 2; fi
APP="$1"
OUT="$2"
UDID="$3"
REPO="$(pwd)"
FLOWS="$REPO/apps/mobile/.maestro"
BUNDLE="com.andeel.mobile"
SERVER="http://127.0.0.1:8806"
BOUND="node $REPO/scripts/validation/bounded-run.mjs"
mkdir -p "$OUT/shots" "$OUT/host"
RESULTS="$OUT/results.tsv"
SUMMARY="$OUT/summary.txt"
EVENTS="$OUT/host/server-events.jsonl"
printf 'case\tresult\tdetail\n' > "$RESULTS"
: > "$SUMMARY"
: > "$EVENTS"
CASES="ITG-01 ITG-02 ITG-03 ITG-07 ITG-08 ITG-04 ITG-09 ITG-05 ITG-06 ITG-T9"
RECORDED=" "
note() { echo "$1" | tee -a "$SUMMARY"; }
record() {
  printf '%s\t%s\t%s\n' "$1" "$2" "$3" >> "$RESULTS"
  RECORDED="$RECORDED$1 "
  note "$2 $1 — $3"
}
# Every case not yet recorded is NOT TESTED (it did not run).
untested() {
  for c in $CASES; do
    case "$RECORDED" in *" $c "*) ;; *) record "$c" "NOT TESTED" "$1" ;; esac
  done
}
fail() {
  record "$1" FAIL "$2"
  xcrun simctl io "$UDID" screenshot "$OUT/shots/failure-$1.png" >/dev/null 2>&1 || true
  client_snapshot "failure-$1"
  untested "not reached: $1 failed"
  exit 1
}
infrastructure() {
  note "INFRASTRUCTURE — $1"
  untested "INFRASTRUCTURE: $1"
  exit 1
}
flow() {
  local file="$1" label="$2"
  shift 2
  $BOUND --seconds "${FLOW_SECONDS:-300}" --label "flow-$label" --out "$OUT" -- maestro --device "$UDID" test --debug-output "$OUT/debug-$label" \
    --test-output-dir "$OUT/shots" -e PREFIX=itg "$@" "$FLOWS/$file"
}
# call_command <start|end> <saved-name>: queues ONE call command and waits up to 30 s for the app's acknowledgement in the
# server's evidence (the proof root took it and called the owner: STARTED for start, ENDED for end). The command's queued,
# taken and executed lines are kept in host/<saved-name>.jsonl either way.
call_command() {
  local op="$1" saved="$2" id waited=0 want=STARTED
  [ "$op" = end ] && want=ENDED
  id="$(curl -s -m 5 -f -X POST "$SERVER/proof/call?do=$op" | node -e 'let s = ""; process.stdin.on("data", (d) => { s += d; }).on("end", () => { try { const j = JSON.parse(s); if (Number.isInteger(j.id)) process.stdout.write(String(j.id)); } catch {} });')"
  [ -n "$id" ] || { echo '{"refused":"the server did not queue the command"}' > "$OUT/host/$saved.jsonl"; return 1; }
  while [ "$waited" -le 30 ]; do
    if grep '"kind":"call-command","step":"executed"' "$EVENTS" | grep "\"id\":$id," | grep -q "\"outcome\":\"$want\""; then break; fi
    sleep 1
    waited=$((waited + 1))
  done
  grep '"kind":"call-command"' "$EVENTS" | grep "\"id\":$id," > "$OUT/host/$saved.jsonl" 2>/dev/null || true
  grep -q "\"outcome\":\"$want\"" "$OUT/host/$saved.jsonl"
}
read_state() { curl -s -m 5 "$SERVER/proof/state" || echo '{}'; }
read_attention() { curl -s -m 5 "$SERVER/proof/attention" || echo '{}'; }
# ITG-T9: what 0233 recorded for the proof person (kinds, states, outcomes; never a word) and their Interaction Preferences.
read_intents() { curl -s -m 5 "$SERVER/proof/reply-intents" || echo '{}'; }
# json_at <file> <JavaScript expression over the parsed body `s`>: the value, or nothing.
json_at() { node -e 'try { const s = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")); const v = eval(process.argv[2]); if (v !== undefined && v !== null) process.stdout.write(String(v)); } catch {}' "$1" "$2" 2>/dev/null; }
# Client-side diagnostics (PO, 2026-11-25): evidence only, never a verdict, and nothing here can fail a case. They start
# before ITG-01 (run 45612961224: ITG-02's tap reached the app and nothing followed, with no client evidence), so the
# app's pid is looked up on every tick: ITG-01's launch replaces the app process.
start_client_diagnostics() {
  mkdir -p "$OUT/client"
  # The app's log is read ONCE, when the run ends (collect_client_log), never streamed: run 45601664395 measured a live
  # `log stream` at about a third of a core (diagnosticd and log) on a host with no idle CPU.
  CLIENT_LOG_FROM="$(date '+%Y-%m-%d %H:%M:%S')"
  CLIENT_LOG_T0="$(date +%s)"
  # epoch seconds, host load average, the app's pid, %CPU and RSS (KiB)
  # The executable is named after expo.name: ANDEEL since the brand migration (2026-12-19), ANDEEL before.
  ( while :; do pid="$(pgrep -x ANDEEL | head -n 1)"
      printf '%s\t%s\t%s\t%s\n' "$(date +%s)" "$(sysctl -n vm.loadavg)" "${pid:--}" "$([ -n "$pid" ] && ps -o %cpu=,rss= -p "$pid" | tr -s ' ')"
      sleep 1; done ) \
    > "$OUT/client/load-1hz.tsv" 2>/dev/null &
  DIAG_PIDS="$DIAG_PIDS $!"
}
client_snapshot() {
  [ -d "$OUT/client" ] || return 0
  top -l 2 -s 1 -n 12 -o cpu -stats pid,command,cpu,mem > "$OUT/client/$1-top.txt" 2>&1 || true
  { echo; echo '# the largest resident processes'; ps -axm -o rss,pcpu,comm | head -n 16; } >> "$OUT/client/$1-top.txt" 2>&1 || true
}
# collect_client_log: the app's unified log from before ITG-01 on, read once at the end of the run.
# RECOVERY-01 Task 9.1 (R-7, QAN-BL-CI-04): five runs returned ZERO entries (the file held only the simulator's benign
# `getpwuid_r` warning). The window is now relative (`--last`, the World gate's working form) and INFO is included (React
# Native's console is os_log INFO in subsystem com.facebook.react.log; the bundle-id message clause matched nothing). The
# warning goes to app-log.err, and app-log.status records the exit, the entry count and the window, so zero entries read
# as zero entries, never as a failed collector; a SpringBoard canary proves the simulator's log store was readable. The app
# logs nothing of its own on the call path (by design): its account of a call is the proof root's call trace (`client-call`
# evidence), and the server's is its lifecycle evidence (`call-signal`, `connection-shut`, `connection-lose`).
CLIENT_LOG_FROM=""
CLIENT_LOG_T0=""
collect_client_log() {
  [ -n "$CLIENT_LOG_FROM" ] && [ -d "$OUT/client" ] || return 0
  local minutes=$(( ( $(date +%s) - CLIENT_LOG_T0 ) / 60 + 2 ))
  $BOUND --seconds 180 --label client-log --out "$OUT" --quiet -- xcrun simctl spawn "$UDID" log show --style compact --info --last "${minutes}m" \
    --predicate 'process == "ANDEEL" OR subsystem == "com.facebook.react.log"' > "$OUT/client/app-log.txt" 2> "$OUT/client/app-log.err"
  local status=$?
  local entries
  entries="$(grep -c '^20' "$OUT/client/app-log.txt" 2>/dev/null)"
  printf 'exit %s\nentries %s\nwindow %sm\n' "$status" "${entries:-0}" "$minutes" > "$OUT/client/app-log.status"
  $BOUND --seconds 60 --label client-log-canary --out "$OUT" --quiet -- xcrun simctl spawn "$UDID" log show --style compact --last 1m \
    --predicate 'process == "SpringBoard"' 2>/dev/null | head -n 3 > "$OUT/client/app-log.canary.txt" || true
}
# ITG-03's recovery record: the server's own connection-loss lines.
losses() { grep -c '"kind":"connection-lose"' "$EVENTS" 2>/dev/null || true; }
# loss_detail <losses before>: the next loss's code, reason and epoch, and how long after the latest stimulus it came.
loss_detail() {
  node -e 'const lines = require("fs").readFileSync(process.argv[1], "utf8").trim().split("\n").flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });
const loss = lines.filter((e) => e.kind === "connection-lose")[Number(process.argv[2])];
const stimulus = lines.filter((e) => e.kind === "stimulus" && e.at <= loss.at).pop();
process.stdout.write(`${loss.code} ${loss.reason} on connection epoch ${loss.epoch}, ${stimulus ? loss.at - stimulus.at : "?"} ms after the stimulus`);' "$EVENTS" "$1" 2>/dev/null \
    || echo "a loss the evidence does not parse"
}
# loss_epoch <losses before>: the epoch the next loss ended (empty if the evidence names none).
loss_epoch() {
  node -e 'const l = require("fs").readFileSync(process.argv[1], "utf8").trim().split("\n").flatMap((x) => { try { return [JSON.parse(x)]; } catch { return []; } }).filter((e) => e.kind === "connection-lose")[Number(process.argv[2])];
process.stdout.write(String(Number.isInteger(l && l.epoch) ? l.epoch : ""));' "$EVENTS" "$1" 2>/dev/null
}
PLAYED='s => Array.isArray(s.exchanges) && s.exchanges.some((e) => e.turn_channel === "SPEECH" && e.delivery_state === "COMPLETE" && e.close_reason === "PLAYED_OUT")'
# wait_turn <seconds> <saved-name> <losses before>: 0 = a spoken reply PLAYED_OUT; 2 = the server recorded a connection loss
# first (the wait stops at once); 1 = neither in time. The last body is kept either way.
wait_turn() {
  local seconds="$1" saved="$2" before="$3" waited=0 body='{}'
  while [ "$waited" -le "$seconds" ]; do
    body="$(read_state)"
    if node -e "const s = JSON.parse(process.argv[1]); process.exit((${PLAYED})(s) ? 0 : 1)" "$body" 2>/dev/null; then
      echo "$body" > "$OUT/host/$saved.json"
      return 0
    fi
    if [ "$(losses)" -gt "$before" ]; then
      echo "$body" > "$OUT/host/$saved.json"
      return 2
    fi
    sleep 2
    waited=$((waited + 2))
  done
  echo "$body" > "$OUT/host/$saved.json"
  return 1
}
# wait_json <seconds> <reader> <saved-name> <JavaScript predicate over the parsed body>: the last body is kept either way.
wait_json() {
  local seconds="$1" reader="$2" saved="$3" predicate="$4" waited=0 body='{}'
  while [ "$waited" -le "$seconds" ]; do
    body="$($reader)"
    if node -e "const s = JSON.parse(process.argv[1]); process.exit((${predicate})(s) ? 0 : 1)" "$body" 2>/dev/null; then
      echo "$body" > "$OUT/host/$saved.json"
      return 0
    fi
    sleep 2
    waited=$((waited + 2))
  done
  echo "$body" > "$OUT/host/$saved.json"
  return 1
}
# INTEL-LIVE-01 CP2: the v3 attention checks (attention-checks.mjs over the server's evidence and a fresh /proof/attention).
ATT_CHECKS="$REPO/scripts/ios-targeted-gate/attention-checks.mjs"
now_ms() { node -e 'process.stdout.write(String(Date.now()))'; }
# mic_ready <label>: this app's microphone authorization in the simulator's own TCC record (auth_value 2 = allowed), kept as
# evidence in host/mic-<label>.txt. Production permission and consent are untouched: this only reads what the harness granted.
mic_ready() {
  local db="$HOME/Library/Developer/CoreSimulator/Devices/$UDID/data/Library/TCC/TCC.db" value
  value="$(sqlite3 "$db" "SELECT auth_value FROM access WHERE service = 'kTCCServiceMicrophone' AND client = '$BUNDLE';" 2>&1)"
  echo "kTCCServiceMicrophone $BUNDLE auth_value=${value:-none} ($db)" > "$OUT/host/mic-$1.txt"
  [ "$value" = "2" ]
}
# The epoch of the call's ACTIVE connection, from the server (empty when none).
active_epoch() {
  read_state | node -e 'let s = ""; process.stdin.on("data", (d) => { s += d; }).on("end", () => { try { const j = JSON.parse(s); if (j.call && j.call.state === "ACTIVE" && Number.isInteger(j.call.epoch)) process.stdout.write(String(j.call.epoch)); } catch {} });'
}
# How many spoken replies have PLAYED_OUT so far.
played_count() {
  read_state | node -e 'let s = ""; process.stdin.on("data", (d) => { s += d; }).on("end", () => { let n = 0; try { n = (JSON.parse(s).exchanges || []).filter((e) => e.turn_channel === "SPEECH" && ["PLAYED_OUT"].includes(e.close_reason)).length; } catch {} process.stdout.write(String(n)); });'
}
# wait_check <seconds> <saved-name> <check> [args]: the check over the evidence and a fresh /proof/attention read
# (host/<saved>.json) every 2 s; its last answer is kept in host/<saved>.txt either way.
wait_check() {
  local seconds="$1" saved="$2" waited=0
  shift 2
  while [ "$waited" -le "$seconds" ]; do
    read_attention > "$OUT/host/$saved.json"
    if node "$ATT_CHECKS" "$EVENTS" "$OUT/host/$saved.json" "$@" > "$OUT/host/$saved.txt" 2>&1; then return 0; fi
    sleep 2
    waited=$((waited + 2))
  done
  return 1
}
# wait_event <seconds> <fixed string>: a server evidence line containing it.
wait_event() {
  local seconds="$1" needle="$2" waited=0
  while [ "$waited" -le "$seconds" ]; do
    grep -qF "$needle" "$EVENTS" 2>/dev/null && return 0
    sleep 1
    waited=$((waited + 1))
  done
  return 1
}

# The S8B-06 CP3 proof server, with the attention lane ON. It refuses anything but a loopback database. It runs
# --transpile-only: the workflow type-checks it in its own step before the build. Measured locally (one call, the lane ON):
# type-checking in process held 658 MB and spent 3.2 – 3.6 CPU-s on the call, transpile-only 312 MB and 2.4 CPU-s, on a
# runner that had 129 MB free during run 45601664395.
PROOF_ATTENTION=ON PROOF_ATTENTION_SCENARIO=d PROOF_PROBE=ON PROOF_EVENTS_FILE="$EVENTS" PORT=8806 NODE_ENV=development \
  node "$REPO/node_modules/ts-node/dist/bin.js" --transpile-only --project "$REPO/apps/api/tsconfig.scripts.json" \
  "$REPO/apps/api/scripts/s8b-06-cp3-device-proof-server.ts" > "$OUT/host/server.log" 2>&1 &
SERVER_PID=$!
DIAG_PIDS=""
finish() {
  kill $SERVER_PID $DIAG_PIDS 2>/dev/null || true
  collect_client_log
}
trap finish EXIT
for _ in $(seq 1 120); do grep -q '"kind":"listening"' "$EVENTS" 2>/dev/null && break; sleep 2; done
grep -q '"kind":"listening"' "$EVENTS" || infrastructure "the proof server did not start (host/server.log)"
grep -q '"kind":"attention-lane","state":"ON"' "$EVENTS" || infrastructure "the proof server's attention lane is not ON"
note "proof server: listening on 8806, attention lane ON"

$BOUND --seconds 300 --label simulator-boot --out "$OUT" -- xcrun simctl bootstatus "$UDID" -b || infrastructure "the simulator did not finish booting"
xcrun simctl uninstall "$UDID" "$BUNDLE" >/dev/null 2>&1 || true
xcrun simctl privacy "$UDID" reset all "$BUNDLE" >/dev/null 2>&1 || true
xcrun simctl install "$UDID" "$APP" || fail ITG-01 "the proof build did not install"
xcrun simctl privacy "$UDID" grant microphone "$BUNDLE" || infrastructure "simctl privacy grant microphone"
# CALL-ATTR-01 CI R2: this fresh install is the LAST state reset (the launch flow clears no state: Maestro's clearState
# uninstalls and reinstalls the app, which drops this grant and left its own best-effort re-grant to decide whether iOS
# would prompt). The grant is read back from the simulator's own TCC record here and again before the start command.
mic_ready granted || infrastructure "the microphone grant is not in the simulator's TCC record after simctl privacy ($(cat "$OUT/host/mic-granted.txt"))"
{
  echo "simulator: $UDID / $(xcrun simctl list devices | grep "$UDID" | head -n 1 | sed 's/^ *//')"
  echo "app: $APP"
} | tee -a "$SUMMARY"
DRIVER_START="$(date +%s)"
if ! $BOUND --seconds 300 --label driver-readiness --out "$OUT" --quiet -- maestro --device "$UDID" hierarchy --compact; then
  bash "$REPO/scripts/validation/ios-driver-diagnostics.sh" "$UDID" > "$OUT/driver-diagnostics.txt" 2>&1 || true
  infrastructure "the Maestro XCTest driver did not answer after $(( $(date +%s) - DRIVER_START )) s; no Product step was run"
fi
note "driver-readiness: answered after $(( $(date +%s) - DRIVER_START )) s"

# ITG-01 — launch: the call entry is drawn only after the production runtime reached the server.
start_client_diagnostics
flow itg-call-launch.yaml launch -e SHOT=01-launch || fail ITG-01 "the Conversation's call entry was not drawn after launch"
record ITG-01 PASS "the proof build installed and launched; the Conversation's call entry is drawn"

# ITG-02 — connect, by the start command (no touch; see above): the call entry's own owner.start(), then the same checks.
# The microphone authorization is in place before the command is sent (iOS would otherwise hold the call in PREPARING
# behind its own prompt): read, never waited for and never re-granted.
mic_ready before-start || infrastructure "the microphone authorization was not in place before the start command ($(cat "$OUT/host/mic-before-start.txt")); no start command was sent"
call_command start 02-command \
  || fail ITG-02 "the app did not take and execute the start command within 30 s (host/02-command.jsonl)"
wait_json 60 read_state 02-call-active 's => s.call != null && s.call.state === "ACTIVE"' \
  || fail ITG-02 "the start command was executed (host/02-command.jsonl), but the server holds no ACTIVE call (host/02-call-active.json)"
flow itg-call-visible.yaml connect -e ID=andeel-call-rail:end -e SHOT=02-in-call \
  || fail ITG-02 "the server holds the call ACTIVE, but the call line's End was not drawn"
record ITG-02 PASS "the start command (the call entry's own owner.start(), no touch; host/02-command.jsonl) opened a call the server holds ACTIVE; the call line's End is drawn"

# ITG-03 — one turn: the synthetic voiced signal, the endpointer's commit, the reply, played out by the iOS engine.
RECOVERED=""
BEFORE="$(losses)"
# QAN-BL-CI-15: End is drawn before the call's uplink is open, and the server refuses (409, nothing armed) until it is. The
# same bounded wait as the repeat's and ITG-T9's: the stimulus is still armed exactly once.
SPOKE=1
for _ in $(seq 1 15); do
  if curl -s -m 5 -f -X POST "$SERVER/proof/speak?ms=1500" > "$OUT/host/03-speak.json"; then SPOKE=0; break; fi
  sleep 2
done
[ "$SPOKE" -eq 0 ] || fail ITG-03 "no uplink opened on the call within 30 s"
wait_turn 120 03-attempt-1 "$BEFORE"
TURN=$?
if [ "$TURN" -eq 2 ]; then
  # The ONE repeat (PO, 2026-11-25): only after a server-confirmed loss before PLAYED_OUT, and only once the call is back.
  RECOVERED="$(loss_detail "$BEFORE")"
  LOST_EPOCH="$(loss_epoch "$BEFORE")"
  grep '"kind":"connection-lose"' "$EVENTS" | tail -n +"$((BEFORE + 1))" > "$OUT/host/03-loss-1.jsonl"
  note "ITG-03: the server recorded the connection lost before PLAYED_OUT: $RECOVERED (first attempt kept: host/03-attempt-1.json, host/03-loss-1.jsonl)"
  xcrun simctl io "$UDID" screenshot "$OUT/shots/itg-03-loss-1.png" >/dev/null 2>&1 || true
  client_snapshot 03-loss-1
  [ -n "$LOST_EPOCH" ] || fail ITG-03 "the connection was lost ($RECOVERED) and the evidence names no epoch; nothing was repeated"
  wait_json 60 read_state 03-reconnected "s => s.call != null && s.call.state === \"ACTIVE\" && s.call.epoch > $LOST_EPOCH" \
    || fail ITG-03 "the connection was lost ($RECOVERED) and the call was not ACTIVE again at a later epoch within 60 s (host/03-reconnected.json)"
  note "ITG-03: the call is ACTIVE again after epoch $LOST_EPOCH (host/03-reconnected.json); the spoken turn is repeated once"
  BEFORE="$(losses)"
  SPOKE=1
  for _ in $(seq 1 15); do
    if curl -s -m 5 -f -X POST "$SERVER/proof/speak?ms=1500" > "$OUT/host/03-speak-repeat.json"; then SPOKE=0; break; fi
    sleep 2
  done
  [ "$SPOKE" -eq 0 ] || fail ITG-03 "reconnected after the loss ($RECOVERED), but no uplink opened for the repeat within 30 s"
  wait_turn 120 03-repeat "$BEFORE"
  TURN=$?
  [ "$TURN" -ne 2 ] || fail ITG-03 "a second connection loss ($(loss_detail "$BEFORE")) after the first ($RECOVERED)"
  [ "$TURN" -eq 0 ] || fail ITG-03 "after recovering from the loss ($RECOVERED), the repeat's reply was not PLAYED_OUT within 120 s (host/03-repeat.json)"
  cp "$OUT/host/03-repeat.json" "$OUT/host/03-turn-played-out.json"
else
  [ "$TURN" -eq 0 ] || fail ITG-03 "no spoken turn's reply was PLAYED_OUT within 120 s (host/03-attempt-1.json)"
  cp "$OUT/host/03-attempt-1.json" "$OUT/host/03-turn-played-out.json"
fi
flow itg-call-visible.yaml after-turn -e ID=andeel-call-rail:end -e SHOT=03-after-turn \
  || fail ITG-03 "the call line was not drawn after the turn"
if [ -n "$RECOVERED" ]; then
  record ITG-03 "PASS AFTER RECOVERY" "the first attempt's connection was lost before PLAYED_OUT ($RECOVERED; kept in host/03-attempt-1.json, host/03-loss-1.jsonl, client/); the call was ACTIVE again at a later epoch and the ONE repeat's spoken turn was PLAYED_OUT through the iOS engine; the call line is still drawn. The interruption is unresolved"
else
  record ITG-03 PASS "a spoken turn committed, its reply PLAYED_OUT through the iOS engine's playout confirmations; the call line is still drawn"
fi

# ITG-07 — protocol v3 on iOS (INTEL-LIVE-01 CP2): negotiation, v2's clock marks inside v3, live disclosure and its
# correction, and the production Personal COSMOS owner's stage.
EPOCH="$(active_epoch)"
[ -n "$EPOCH" ] || fail ITG-07 "the server holds no ACTIVE call connection after ITG-03"
wait_check 10 07-v3 v3 "$EPOCH" || fail ITG-07 "no ATTENTION_STATE was sent on the call's connection: v3 was not negotiated ($(cat "$OUT/host/07-v3.txt"))"
wait_check 30 07-noclock noclock || fail ITG-07 "v2's clock marks inside v3 were not answered NOCLOCK only ($(cat "$OUT/host/07-noclock.txt"))"
PLAYED_BEFORE="$(played_count)"
curl -s -m 5 -f -X POST "$SERVER/proof/speak-scenario?turn=1&from=1&to=5" > "$OUT/host/07-speak.json" || fail ITG-07 "the server refused /proof/speak-scenario (no open uplink)"
wait_event 120 '"kind":"scenario-turn-end","scenario":"d","turn":1,"from":1' || fail ITG-07 "scenario (d) segments 2–6 were not spoken within 120 s"
wait_json 60 read_attention 07-written 's => (s.events || []).some((r) => r.track === "USER" && r.op === "SET") && (s.events || []).some((r) => r.track === "USER" && r.op === "WITHDRAW")' \
  || fail ITG-07 "the lane did not write the scenario's SET and its correction (host/07-written.json)"
wait_check 60 07-applied applied || fail ITG-07 "the phone did not apply the latest event and hold exactly the open subjects ($(cat "$OUT/host/07-applied.txt"))"
wait_check 10 07-cosmos cosmos 0 || fail ITG-07 "the Personal COSMOS owner compiled no stage with a mark ($(cat "$OUT/host/07-cosmos.txt"))"
xcrun simctl io "$UDID" screenshot "$OUT/shots/itg-07-disclosed.png" >/dev/null 2>&1 || true
wait_json 120 read_state 07-played-out "s => (s.exchanges || []).filter((e) => e.turn_channel === \"SPEECH\" && e.close_reason === \"PLAYED_OUT\").length > $PLAYED_BEFORE" \
  || fail ITG-07 "the scenario turn's reply was not PLAYED_OUT within 120 s (host/07-played-out.json)"
record ITG-07 PASS "v3 negotiated on iOS ($(cat "$OUT/host/07-v3.txt")); $(cat "$OUT/host/07-noclock.txt"); a SET and its correction reached the phone, which $(cat "$OUT/host/07-applied.txt"); $(cat "$OUT/host/07-cosmos.txt"); the turn's reply PLAYED_OUT"

# ITG-08 — restore: frames withheld (lost in transit), the connection cut, the state restored on the resumed connection.
EPOCH="$(active_epoch)"
[ -n "$EPOCH" ] || fail ITG-08 "the server holds no ACTIVE call connection after ITG-07"
curl -s -m 5 -f -X POST "$SERVER/proof/attention-hold?on=1" > "$OUT/host/08-hold.json" || fail ITG-08 "the server refused /proof/attention-hold"
curl -s -m 5 -f -X POST "$SERVER/proof/speak-scenario?turn=1&from=6&to=9" > "$OUT/host/08-speak.json" || fail ITG-08 "the server refused /proof/speak-scenario (no open uplink)"
# The negation (segment 9: a WITHDRAW and a new SET) written, read every 0.5 s: the connection is cut at once, while the
# last segment is still spoken and before the turn commits, so the restore carries what the phone missed (a settlement
# reaching it first would leave nothing to restore; the local rehearsal showed exactly that with a 2 s read).
NEGATED=1
for _ in $(seq 1 240); do
  read_attention > "$OUT/host/08-written.json"
  if node -e 'const s = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")); process.exit((s.events || []).filter((r) => r.track === "USER" && r.op === "WITHDRAW").reduce((n, r) => n + r.n, 0) >= 2 ? 0 : 1)' "$OUT/host/08-written.json" 2>/dev/null; then
    NEGATED=0
    break
  fi
  sleep 0.5
done
[ "$NEGATED" -eq 0 ] || fail ITG-08 "the lane did not write the scenario's negation within 120 s (host/08-written.json)"
node "$ATT_CHECKS" "$EVENTS" "$OUT/host/08-written.json" behind > "$OUT/host/08-behind.txt" 2>&1 \
  || fail ITG-08 "the phone applied the withheld events: nothing was withheld ($(cat "$OUT/host/08-behind.txt"))"
# QAN-BL-CI-16: the hold follows the call. A connection lost by itself during the hold (4008 SILENCE) resumed on one that was
# held too, so the restore is proven past the connection that is open NOW, never past one that had already gone.
HELD_EPOCH="$(active_epoch)"
[ -n "$HELD_EPOCH" ] || fail ITG-08 "the server holds no ACTIVE call connection to cut (the hold began on epoch $EPOCH)"
[ "$HELD_EPOCH" = "$EPOCH" ] || note "ITG-08: the connection held at epoch $EPOCH was lost by itself and resumed, still held, at epoch $HELD_EPOCH"
EPOCH="$HELD_EPOCH"
DROP_AT="$(now_ms)"
curl -s -m 5 -f -X POST "$SERVER/proof/drop" > "$OUT/host/08-drop.json" || fail ITG-08 "the server refused /proof/drop"
wait_json 60 read_state 08-resumed "s => s.call != null && s.call.state === \"ACTIVE\" && s.call.epoch > $EPOCH" \
  || fail ITG-08 "the call was not ACTIVE again on a later connection within 60 s after the cut (host/08-resumed.json)"
curl -s -m 5 -f -X POST "$SERVER/proof/attention-hold?on=0" > "$OUT/host/08-release.json" || true
wait_check 60 08-restored restored "$EPOCH" "$DROP_AT" || fail ITG-08 "the resumed connection did not restore the phone's attention ($(cat "$OUT/host/08-restored.txt"))"
xcrun simctl io "$UDID" screenshot "$OUT/shots/itg-08-restored.png" >/dev/null 2>&1 || true
# The last segment's stimulus is used up on the resumed connection; its end is evidence only.
wait_event 60 '"kind":"scenario-turn-end","scenario":"d","turn":1,"from":6' || note "ITG-08: the last segment's stimulus was not used up within 60 s (evidence only)"
record ITG-08 PASS "with the connection's frames withheld the phone stayed behind ($(cat "$OUT/host/08-behind.txt")); after the cut it resumed and $(cat "$OUT/host/08-restored.txt")"

# ITG-04 — end, by the end command (no touch): End's own owner.end(). The person's own End does not move them (S8B-06
# CP3 J3): the call line goes and the Analysis stays.
END_AT="$(now_ms)"
call_command end 04-command \
  || fail ITG-04 "the app did not take and execute the end command within 30 s (host/04-command.jsonl)"
flow itg-call-gone.yaml end -e ID=andeel-call-rail:end -e STAY_ID=andeel-depth-to-conversation -e SHOT=04-ended \
  || fail ITG-04 "after the end command (host/04-command.jsonl), the call line did not go or the Analysis did not stay"
wait_json 60 read_state 04-call-ended 's => s.call != null && s.call.state === "ENDED" && s.call.end_reason === "USER_ENDED"' \
  || fail ITG-04 "the server did not end the call USER_ENDED (host/04-call-ended.json)"
record ITG-04 PASS "the end command (End's own owner.end(), no touch; host/04-command.jsonl) ended the call USER_ENDED; the call line went and the Analysis stayed (J3)"

# ITG-09 — the call's attention leaves with it.
wait_check 30 09-cleanup cleanup "$END_AT" || fail ITG-09 "the phone or its stage still holds attention after the end ($(cat "$OUT/host/09-cleanup.txt"))"
record ITG-09 PASS "after the end: $(cat "$OUT/host/09-cleanup.txt")"

# ITG-05 — the provisional attention lane on both tracks, settled at the call's end.
wait_json 60 read_attention 05-attention \
  's => ["USER", "QANDEEL"].every((t) => (s.evaluations || []).some((r) => r.track === t && r.outcome === "DEVELOPMENTS") && (s.events || []).some((r) => r.track === t && r.op === "SET") && (s.settlements || []).some((r) => r.track === t && r.half_state === "COMPLETE"))' \
  || fail ITG-05 "the attention lane did not write and settle both tracks (host/05-attention.json)"
if grep -Eiq 'write_failed|integrity_failure' "$EVENTS"; then fail ITG-05 "an attention write failed (host/server-events.jsonl)"; fi
record ITG-05 PASS "both tracks evaluated, written (SET) and settled COMPLETE; no write failed"

# ITG-06 — stability.
xcrun simctl spawn "$UDID" launchctl list 2>/dev/null | grep -q "UIKitApplication:$BUNDLE" || fail ITG-06 "the app is no longer running"
if ls "$HOME/Library/Logs/DiagnosticReports" 2>/dev/null | grep -Eiq 'andeel'; then fail ITG-06 "a crash report names the app"; fi
record ITG-06 PASS "the app is still running; no crash report names it"

if [ -n "$RECOVERED" ]; then
  note "iOS Targeted Gate (live call): ITG-01 – ITG-09 passed, with recovery: ITG-03 PASS AFTER RECOVERY (an unresolved interruption: $RECOVERED); ITG-T9 runs last"
else
  note "iOS Targeted Gate (live call): ITG-01 – ITG-09 PASS; ITG-T9 runs last"
fi

# UI touch — SEPARATE from the functional cases above, which all passed: real taps through the simulator's synthetic touch
# delivery (the delivery that dropped the call-entry tap in runs 45612961224, 45630621237 and 45659136860). Each check is
# recorded once in ui-touch.tsv as PASS / FAIL / NOT TESTED; nothing repeats; each flow is bounded to 120 s. Nothing here
# changes the exit status, and none of it is functional evidence: a FAIL here is the touch's, reported as it is.
UI_TOUCH="$OUT/ui-touch.tsv"
printf 'case\tresult\tdetail\n' > "$UI_TOUCH"
ut() {
  printf '%s\t%s\t%s\n' "$1" "$2" "$3" >> "$UI_TOUCH"
  note "UI TOUCH $2 $1 — $3"
}
ut_untested() { for c in "$@"; do ut "$c" "NOT TESTED" "not reached: an earlier UI touch check did not pass"; done; }
FIRST_CALL="$(node -e 'try { process.stdout.write(String(JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")).call.id)); } catch {}' "$OUT/host/04-call-ended.json" 2>/dev/null)"
ui_touch() {
  FLOW_SECONDS=120 flow itg-call-tap.yaml ut-1 -e ID=andeel-depth-to-conversation -e WAIT_ID=andeel-call-entry -e SHOT=ut-1-conversation \
    || { ut UT-1 FAIL "a tap on the door back to the Conversation did not draw the call entry"; ut_untested UT-2 UT-3; return 0; }
  ut UT-1 PASS "a tap on the door back to the Conversation drew the call entry again"
  FLOW_SECONDS=120 flow itg-call-tap.yaml ut-2 -e ID=andeel-call-entry -e WAIT_ID=andeel-call-rail:end -e SHOT=ut-2-in-call \
    || { read_state > "$OUT/host/ut-2-state.json"; ut UT-2 FAIL "a tap on the call entry did not draw the call line's End (host/ut-2-state.json)"; ut_untested UT-3; return 0; }
  wait_json 60 read_state ut-2-call-active "s => s.call != null && s.call.id !== \"$FIRST_CALL\" && s.call.state === \"ACTIVE\"" \
    || { ut UT-2 FAIL "the call line's End was drawn, but the server holds no second ACTIVE call (host/ut-2-call-active.json)"; ut_untested UT-3; return 0; }
  ut UT-2 PASS "a tap on the call entry opened a second call the server holds ACTIVE; the call line's End is drawn"
  # J3 (ITG-04's own expectation): the person's End leaves them on the Analysis, where the call entry is never drawn. So the
  # call line's End goes and the Analysis's door back stays.
  FLOW_SECONDS=120 flow itg-call-tap.yaml ut-3 -e ID=andeel-call-rail:end -e WAIT_ID=andeel-depth-to-conversation -e SHOT=ut-3-tapped \
    && FLOW_SECONDS=120 flow itg-call-gone.yaml ut-3-gone -e ID=andeel-call-rail:end -e STAY_ID=andeel-depth-to-conversation -e SHOT=ut-3-ended \
    || { ut UT-3 FAIL "a tap on End did not take the call line away and leave the Analysis"; return 0; }
  wait_json 60 read_state ut-3-call-ended "s => s.call != null && s.call.id !== \"$FIRST_CALL\" && s.call.state === \"ENDED\" && s.call.end_reason === \"USER_ENDED\"" \
    || { ut UT-3 FAIL "the call line is gone, but the server did not end the second call USER_ENDED (host/ut-3-call-ended.json)"; return 0; }
  ut UT-3 PASS "a tap on End ended the second call USER_ENDED; the call line is gone and the Analysis stays (J3)"
}
ui_touch
note "UI touch (separate; not functional evidence): $(tail -n +2 "$UI_TOUCH" | cut -f1,2 | tr '\t' ' ' | paste -sd ',' - | sed 's/,/, /g')"

# ITG-T9 — RECOVERY-01 Task 9's reply line on iOS (record §18.5; see the header for why it runs last, on its own call).
# Each step's evidence is kept in host/t9-*; each flow phase takes its screenshot (shots/itg-t9-*). Nothing repeats.
# A call the UI touch checks left open is ended first by the end command (End's own call), so ITG-T9 starts from no call.
OPEN_CALL="$(read_state | node -e 'let s = ""; process.stdin.on("data", (d) => { s += d; }).on("end", () => { try { const j = JSON.parse(s); if (j.call && j.call.state !== "ENDED") process.stdout.write(String(j.call.id)); } catch {} });')"
if [ -n "$OPEN_CALL" ]; then
  { call_command end t9-00-close-open-call && wait_json 60 read_state t9-00-closed 's => s.call != null && s.call.state === "ENDED"'; } \
    || { untested "a call left open by the UI touch checks did not end (host/t9-00-close-open-call.jsonl); ITG-T9's own call was not started"; exit 1; }
fi
read_state > "$OUT/host/t9-00-state.json"
T9_PREVIOUS="$(json_at "$OUT/host/t9-00-state.json" 's.call && s.call.id')"
# Before anything: 0233 holds nothing for the proof person, who has no Interaction Preferences record, and no marker is armed.
wait_json 10 read_intents t9-01-before 's => Array.isArray(s.rows) && s.rows.length === 0 && s.preferences === null && s.markerArmed === false' \
  || fail ITG-T9 "before its call, 0233 already held a reply intent, the proof person had Interaction Preferences or a marker was armed (host/t9-01-before.json)"
mic_ready before-t9 || fail ITG-T9 "the microphone authorization was not in place before ITG-T9's start command ($(cat "$OUT/host/mic-before-t9.txt"))"
call_command start t9-02-command \
  || fail ITG-T9 "the app did not take and execute ITG-T9's start command within 30 s (host/t9-02-command.jsonl)"
wait_json 60 read_state t9-03-call-active "s => s.call != null && s.call.id !== \"$T9_PREVIOUS\" && s.call.state === \"ACTIVE\"" \
  || fail ITG-T9 "ITG-T9's start command was executed, but the server holds no new ACTIVE call (host/t9-03-call-active.json)"
T9_CALL="$(json_at "$OUT/host/t9-03-call-active.json" 's.call.id')"
curl -s -m 5 -f -X POST "$SERVER/proof/reply-marker" > "$OUT/host/t9-04-marker.json" || fail ITG-T9 "the server refused /proof/reply-marker"
# The stimulus is armed ONCE, as soon as the call's uplink is open (the server answers 409 until it is).
BEFORE="$(losses)"
SPOKE=1
for _ in $(seq 1 15); do
  if curl -s -m 5 -f -X POST "$SERVER/proof/speak?ms=1500" > "$OUT/host/t9-05-speak.json"; then SPOKE=0; break; fi
  sleep 2
done
[ "$SPOKE" -eq 0 ] || fail ITG-T9 "no uplink opened on ITG-T9's call within 30 s"
wait_turn 120 t9-06-played-out "$BEFORE"
T9_PLAYED=$?
[ "$T9_PLAYED" -ne 2 ] || fail ITG-T9 "the connection was lost before the marked reply PLAYED_OUT ($(loss_detail "$BEFORE")); recorded as it is, never repeated"
[ "$T9_PLAYED" -eq 0 ] || fail ITG-T9 "the marked reply was not PLAYED_OUT within 120 s (host/t9-06-played-out.json)"
xcrun simctl io "$UDID" screenshot "$OUT/shots/itg-t9-0-played-out.png" >/dev/null 2>&1 || true
grep '"kind":"reply-marker"' "$EVENTS" > "$OUT/host/t9-06-marker.jsonl" 2>/dev/null || true
grep -q '"step":"consumed".*"grounded":true' "$OUT/host/t9-06-marker.jsonl" \
  || fail ITG-T9 "the reply did not take the armed marker with words to cite (host/t9-06-marker.jsonl)"
# After the turn: ONE row, of THIS call's exchange: the part to choose PROPOSED and UNRESOLVED, the preference PROPOSED
# (grounded in the turn's own words), and still no Interaction Preferences record: nothing is saved before the tap.
T9_ROW='s.rows[0].actionKind === "REPLAY" && s.rows[0].part === "choose" && s.rows[0].resolution === "UNRESOLVED" && s.rows[0].notPrepared === false'
T9_PROPOSED='JSON.stringify(s.rows[0].preferences) === JSON.stringify([{ field: "REPLY_LENGTH", value: "ALWAYS_BRIEF", outcome: "PROPOSED" }])'
wait_json 30 read_intents t9-07-recorded "s => Array.isArray(s.rows) && s.rows.length === 1 && s.rows[0].callId === \"$T9_CALL\" && $T9_ROW && s.rows[0].actionState === \"PROPOSED\" && $T9_PROPOSED && s.preferences === null" \
  || fail ITG-T9 "0233 did not record exactly the marked reply's part to choose and its proposed preference, unsaved, for this call (host/t9-07-recorded.json)"
T9_TURN="$(json_at "$OUT/host/t9-07-recorded.json" 's.rows[0].sourceTurnId')"
# The door back is a synthetic touch during a call. QAN-BL-CI-12: it is repeated ONCE, only when this flow's own simulator log
# proves that the SIMULATOR dropped it (touch-drop.mjs). Everything else, a tap that was delivered included, stays FAIL. The
# first attempt is kept, and the case is then recorded PASS AFTER RECOVERY, never PASS.
T9_RECOVERED=""
if ! FLOW_SECONDS=180 flow itg-t9-reply-line.yaml t9-in-call -e PHASE=in-call -e TURN="$T9_TURN" -e SHOT=t9-1-in-call; then
  T9_LOG="$(ls -t "$OUT"/shots/*/itg-t9-reply-line/logs/device-simulator.log 2>/dev/null | head -n 1)"
  node "$REPO/scripts/ios-targeted-gate/touch-drop.mjs" "${T9_LOG:-none}" > "$OUT/host/t9-07-touch.json" \
    || fail ITG-T9 "during the call, after the door back to the Conversation, the quiet in-call line naming the part was not drawn (or a control was); not the simulator's proven touch drop ($(cat "$OUT/host/t9-07-touch.json"))"
  T9_RECOVERED="$(json_at "$OUT/host/t9-07-touch.json" 's.detail')"
  cp "$T9_LOG" "$OUT/host/t9-07-touch-simulator.log"
  note "ITG-T9: the door's tap never reached the app: $T9_RECOVERED (kept: host/t9-07-touch.json, host/t9-07-touch-simulator.log); it is repeated once"
  FLOW_SECONDS=180 flow itg-t9-reply-line.yaml t9-in-call-again -e PHASE=in-call -e TURN="$T9_TURN" -e SHOT=t9-1-in-call \
    || fail ITG-T9 "the ONE repeat of the door's tap, after the simulator dropped the first ($T9_RECOVERED), did not show the quiet in-call line naming the part"
fi
call_command end t9-08-command \
  || fail ITG-T9 "the app did not take and execute ITG-T9's end command within 30 s (host/t9-08-command.jsonl)"
wait_json 60 read_state t9-09-call-ended "s => s.call != null && s.call.id === \"$T9_CALL\" && s.call.state === \"ENDED\" && s.call.end_reason === \"USER_ENDED\"" \
  || fail ITG-T9 "the server did not end ITG-T9's call USER_ENDED (host/t9-09-call-ended.json)"
FLOW_SECONDS=180 flow itg-t9-reply-line.yaml t9-after-end -e PHASE=after-end -e TURN="$T9_TURN" -e SHOT=t9-2-after-end \
  || fail ITG-T9 "after End, the reply line did not offer «اختيار الجزء لإعادة العرض» and the proposed preference with «حفظ», unsaved"
# Before the tap: still PROPOSED, no record, and no confirmation was ever asked of the server.
T9_CONFIRM="\"path\":\"/andeel-actions/$T9_TURN/preferences/confirm\""
read_intents > "$OUT/host/t9-10-before-tap.json"
node -e "const s = JSON.parse(require('fs').readFileSync(process.argv[1], 'utf8')); process.exit(s.rows.length === 1 && s.rows[0].sourceTurnId === \"$T9_TURN\" && $T9_PROPOSED && s.preferences === null ? 0 : 1)" "$OUT/host/t9-10-before-tap.json" 2>/dev/null \
  || fail ITG-T9 "before the tap on «حفظ», the preference was no longer only proposed (host/t9-10-before-tap.json)"
[ "$(grep -c "$T9_CONFIRM" "$EVENTS" 2>/dev/null)" = "0" ] || fail ITG-T9 "the server was asked to confirm the preference before the tap"
FLOW_SECONDS=180 flow itg-t9-reply-line.yaml t9-save -e PHASE=save -e TURN="$T9_TURN" -e SHOT=t9-3-saved \
  || fail ITG-T9 "after the tap on «حفظ», «حُفظ في تفضيلات التعامل:» was not drawn, or «حفظ» stayed"
# After the tap: the server answered the ONE confirmation, and the row says SAVED, with the record holding the value.
grep '"kind":"http"' "$EVENTS" | grep "$T9_CONFIRM" > "$OUT/host/t9-11-confirm.jsonl" 2>/dev/null || true
[ "$(grep -c . "$OUT/host/t9-11-confirm.jsonl")" = "1" ] && grep -q '"status":200' "$OUT/host/t9-11-confirm.jsonl" \
  || fail ITG-T9 "the confirmation did not reach the server exactly once, answered 200 (host/t9-11-confirm.jsonl)"
wait_json 30 read_intents t9-12-saved "s => s.rows.length === 1 && s.rows[0].sourceTurnId === \"$T9_TURN\" && $T9_ROW && s.rows[0].actionState === \"PROPOSED\" && JSON.stringify(s.rows[0].preferences) === JSON.stringify([{ field: \"REPLY_LENGTH\", value: \"ALWAYS_BRIEF\", outcome: \"SAVED\" }]) && s.preferences !== null && s.preferences.replyLength === \"ALWAYS_BRIEF\"" \
  || fail ITG-T9 "after the server's answer, the database row does not say SAVED with the record holding ALWAYS_BRIEF (host/t9-12-saved.json)"
T9_PASS="a marked call reply was recorded by the REAL 0233 writer (a part to choose, UNRESOLVED; REPLY_LENGTH ALWAYS_BRIEF PROPOSED, grounded; nothing saved); once it played out the quiet in-call line named the part; after End the reply line offered «اختيار الجزء لإعادة العرض» and the proposal with «حفظ»; the tap's one confirmation was answered 200, «حُفظ في تفضيلات التعامل:» was drawn, and the row says SAVED (host/t9-*, shots/itg-t9-*)"
if [ -n "$T9_RECOVERED" ]; then
  record ITG-T9 "PASS AFTER RECOVERY" "the first tap on the door back was dropped by the simulator ($T9_RECOVERED) and repeated once; $T9_PASS"
else
  record ITG-T9 PASS "$T9_PASS"
fi
exit 0
