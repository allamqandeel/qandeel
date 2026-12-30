import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { CorrelationService } from './correlation.service';
import { TelemetryService } from './telemetry.service';

/**
 * RECOVERY-01 Task 9.1 (WP-E) - the live call's operational outcomes. The turn engine, its reply and the voice note's live
 * reply emitted under domains the relation did not hold, so every one was dropped (a call's speech failures were
 * invisible). The legal relation is quoted here independently of the implementation, so a silent widening fails; and the
 * emitters' source is scanned, so a new signal the relation does not hold fails too.
 */
const F = ['transport_failure', 'integrity_failure'];
const LEGAL: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>> = {
  VOICE_LIVE_CALL: {
    ...Object.fromEntries(['begin', 'activate', 'resume', 'suspend', 'end', 'lease', 'truth', 'upgrade'].map((op) => [op, ['success', 'refused_expected', 'overloaded', ...F]])),
    suspend: ['success', 'refused_expected', 'overloaded', 'connecting_held', ...F],
    connection: ['fenced', 'violation', 'overloaded', ...F],
    sweep: ['success', ...F],
    clock_slot: ['success', 'skipped_busy', 'transport_failure'],
    clock_echo: ['noclock', 'dropped_unknown', 'dropped_expired', 'dropped_order'],
  },
  VOICE_LIVE_CALL_TURN: {
    open: ['not_configured'],
    attention: ['integrity_failure'],
    commit: ['success', 'no_speech', 'held_words', 'held_safety_unsettled', 'held_at_close', 'refused_expected', ...F],
    recognition: ['refused_expected', 'provider_failure', 'transport_failure'],
    // ISR-01 G2 Closure §5: the recognizer's in-connection recovery.
    recognition_recovery: ['started', 'attempt', 'recovered', 'exhausted', 'late_event_ignored'],
    echo: ['excluded'],
    resume: ['inherited_safety_settled'],
    drain: ['success', 'incomplete', 'safety_unsettled'],
    barge_in: ['success', 'refused_expected', 'transport_failure'],
    synthesis: ['success', 'refused_expected', 'overloaded', 'aborted', 'provider_failure', 'transport_failure'],
    synthesis_retry: ['scheduled', 'admission_wait', 'recovered', 'exhausted'],
    // RECOVERY-01 Task 10 (QRE-02): the provider failure's closed class, why a reply ended unheard, and what became of a
    // speech onset over a reply (the reversible interruption).
    synthesis_failure: ['overloaded', 'unavailable', 'network', 'unauthorized', 'rejected', 'first_byte_timeout', 'timeout', 'interrupted', 'empty', 'malformed', 'too_large', 'cancelled', 'credentials'],
    reply_unheard: ['person_continued', 'next_turn_before_audio', 'next_turn_before_heard', 'barge_in_no_turn', 'withheld_person_speaking'],
    false_numeric: ['resumed', 'reply_continued', 'kept_turn'],
    interruption: ['provisional', 'resumed_no_turn', 'resumed_no_speech', 'resumed_no_words', 'resumed_muted', 'resumed_false_numeric', 'confirmed_turn', 'confirmed_text', 'confirmed_closing', 'confirmed_cannot_resume'],
    // RECOVERY-01 Task 11 (final call reliability): whether a reply's audio left the server at the pace it plays.
    downlink: ['continuous', 'starved'],
    finish: ['unavailable'],
    close: ['unavailable', 'safety_unsettled', 'transport_failure'],
    qandeel_track: ['integrity_failure'],
    failure_line: ['played', 'played_after_speech', 'none', 'not_applicable', 'person_speaking'],
  },
  VOICE_LIVE_REPLY: {
    open: ['success', 'refused_expected', 'transport_failure'],
    status: ['transport_failure'],
    stream: ['success', 'replayed', 'archived', 'aborted', 'transport_failure'], // archived: RECOVERY-01 Task 11 (0234)
    cancel: ['success', 'transport_failure'],
    synthesis: ['success', 'refused_expected', 'overloaded', 'listener_gone', 'provider_failure', 'transport_failure'],
  },
  // R-1: the live voice note's transcript.
  VOICE_LIVE_NOTE: {
    open: ['success', 'refused_expected', 'provider_failure', 'transport_failure'],
    cancel: ['success'],
    append: ['unusable'],
    finish: ['success', 'not_found', 'gap', 'too_long', 'recognizer_failed', 'missing_chunks', 'no_speech', 'low_band', 'duration_mismatch', 'finalize_timeout'],
    close: ['transport_failure'],
  },
};

const legalKeys = (): string[] => Object.entries(LEGAL).flatMap(([d, ops]) => Object.entries(ops).flatMap(([op, outcomes]) => outcomes.map((o) => `${d}|${op}|${o}`)));

const harness = () => {
  const telemetry = new TelemetryService(new CorrelationService());
  const add = jest.fn();
  Object.assign(telemetry as never, { operationalOutcomes: { add } });
  return { telemetry, add };
};

const VOICE = join(__dirname, '..', 'voice');
const EMITTERS: ReadonlyArray<readonly [string, string]> = [['call', 'VOICE_LIVE_CALL'], ['call-turn', 'VOICE_LIVE_CALL_TURN'], ['live-reply', 'VOICE_LIVE_REPLY'], ['live-note', 'VOICE_LIVE_NOTE']];

const sources = (dir: string): string[] => readdirSync(dir).flatMap((name) => {
  const path = join(dir, name);
  if (statSync(path).isDirectory()) return name === 'testing' ? [] : sources(path);
  return name.endsWith('.ts') && !name.endsWith('.spec.ts') ? [path] : [];
});

/** Every `signal('op', <outcome expression>)` whose operation is a literal, with each quoted outcome in the expression. */
const literalSignals = (domain: string, dir: string): string[] => sources(join(VOICE, dir)).flatMap((path) => {
  const text = readFileSync(path, 'utf8');
  return [...text.matchAll(/signal(?:Outcome)?\('([a-z_]+)',([^;]*?)\);/g)].flatMap(([, op, expression]) =>
    [...expression!.matchAll(/'([a-z_]+)'/g)].map(([, outcome]) => `${domain}|${op}|${outcome}`));
});

/** The signals whose operation is a parameter, derived from their call sites (each named for review). */
const DERIVED: readonly string[] = [
  // live-call.connection.ts refuseAndClose(reason, operation): 'begin' and 'resume'.
  ...['begin', 'resume'].flatMap((op) => ['transport_failure', 'refused_expected'].map((o) => `VOICE_LIVE_CALL|${op}|${o}`)),
  // call-reply.ts settleRetrying(step): 'finish' and 'close'.
  'VOICE_LIVE_CALL_TURN|finish|unavailable', 'VOICE_LIVE_CALL_TURN|close|unavailable',
  // call-reply.ts backOff(cause): the two causes of a retry.
  'VOICE_LIVE_CALL_TURN|synthesis_retry|scheduled', 'VOICE_LIVE_CALL_TURN|synthesis_retry|admission_wait',
  // RECOVERY-01 Task 10: call-reply.ts synthesis_failure (the adapter's failure kind, lower-cased); live-call-turn.engine.ts
  // unheard(cause), resumeProvisional(cause) and confirmProvisional(cause).
  ...['overloaded', 'unavailable', 'network', 'unauthorized', 'rejected', 'first_byte_timeout', 'timeout', 'interrupted', 'empty', 'malformed', 'too_large', 'cancelled', 'credentials']
    .map((o) => `VOICE_LIVE_CALL_TURN|synthesis_failure|${o}`),
  ...['person_continued', 'next_turn_before_audio', 'next_turn_before_heard', 'barge_in_no_turn', 'withheld_person_speaking'].map((o) => `VOICE_LIVE_CALL_TURN|reply_unheard|${o}`),
  ...['resumed', 'reply_continued', 'kept_turn'].map((o) => `VOICE_LIVE_CALL_TURN|false_numeric|${o}`),
  ...['resumed_no_turn', 'resumed_no_speech', 'resumed_no_words', 'resumed_muted', 'resumed_false_numeric', 'confirmed_turn', 'confirmed_text', 'confirmed_closing', 'confirmed_cannot_resume'].map((o) => `VOICE_LIVE_CALL_TURN|interruption|${o}`),
  // live-reply.service.ts guarded(op): status, stream and cancel.
  ...['status', 'stream', 'cancel'].map((op) => `VOICE_LIVE_REPLY|${op}|transport_failure`),
  // R-1: live-voice-note.service.ts close(): finish carries an unusable transcript's reason, lower-cased - every member of
  // LiveUnusableReason, read from the source so a new reason the relation does not hold fails.
  ...[...(/export type LiveUnusableReason = ([^;]+);/u.exec(readFileSync(join(VOICE, 'live-note', 'live-voice-note.service.ts'), 'utf8'))?.[1] ?? '')
    .matchAll(/'([A-Z_]+)'/gu)].map(([, reason]) => `VOICE_LIVE_NOTE|finish|${reason!.toLowerCase()}`),
];

describe('RECOVERY-01 Task 9.1 (WP-E, R-1) - the live call and live voice note operational outcomes', () => {
  it('emits exactly the legal relation for the four live domains and drops every other combination', () => {
    const { telemetry, add } = harness();
    const operations = [...new Set(Object.values(LEGAL).flatMap((ops) => Object.keys(ops))), 'drop_table'];
    const outcomes = [...new Set(Object.values(LEGAL).flatMap((ops) => Object.values(ops).flat())), 'ERROR: duplicate key', 'success_with_text'];
    for (const domain of [...Object.keys(LEGAL), 'VOICE_LIVE_FUTURE']) for (const op of operations) for (const o of outcomes) telemetry.recordOperationalOutcome(domain, op, o);
    const emitted = add.mock.calls.map(([value, labels]) => {
      expect(value).toBe(1);
      expect(Object.keys(labels).sort()).toEqual(['domain', 'operation', 'outcome', 'policy_version']);
      return `${labels.domain}|${labels.operation}|${labels.outcome}`;
    });
    expect(emitted.sort()).toEqual(legalKeys().sort());
  });

  it('holds every signal the emitters actually send (literal call sites and the derived ones)', () => {
    const legal = new Set(legalKeys());
    const sent = [...EMITTERS.flatMap(([dir, domain]) => literalSignals(domain, dir)), ...DERIVED];
    // The scan must have found the emitters, or it proves nothing.
    expect(sent.filter((key) => key.startsWith('VOICE_LIVE_CALL_TURN|')).length).toBeGreaterThan(30);
    expect(sent.filter((key) => key.startsWith('VOICE_LIVE_REPLY|')).length).toBeGreaterThan(10);
    expect(sent.filter((key) => key.startsWith('VOICE_LIVE_NOTE|')).length).toBeGreaterThanOrEqual(19);
    expect(sent.filter((key) => !legal.has(key))).toEqual([]);
  });

  it('carries no attribute but the four finite labels on a retry signal of a call reply', () => {
    const { telemetry, add } = harness();
    telemetry.recordOperationalOutcome('VOICE_LIVE_CALL_TURN', 'synthesis_retry', 'scheduled', 'TRANSPORT');
    expect(add).not.toHaveBeenCalled();
    telemetry.recordOperationalOutcome('VOICE_LIVE_CALL_TURN', 'synthesis_retry', 'scheduled');
    expect(add).toHaveBeenCalledWith(1, { domain: 'VOICE_LIVE_CALL_TURN', operation: 'synthesis_retry', outcome: 'scheduled', policy_version: '1' });
  });
});
