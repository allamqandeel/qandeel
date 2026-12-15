// INTEL-SEMANTIC-REVIEW-01 WP1.1 (migration 0253): the frozen T-03D Session 1 (and its quiet exchange), committed through
// the FINAL coordinator's full semantic chain (`commit_finalized_exchange_with_full_semantic_chain_v1`) - the same history
// `replay-composite-proof-world.mjs` and `verify-migration-0072.mjs` build, copied here verbatim as a factory so a verifier
// can build it inside its own (rolled-back) transaction. The runtime-context readers (focus / lifecycle context, the
// cu relation, the live-focus and lifecycle derivations) need a COMPLETE semantic history to answer at all; this is one.
// The provenance strings below are the frozen fixture's labels only: no provider is called.
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';

export function createSemanticWorld(rt) {
  const { q, rows } = rt;
  const one = async (text, values = []) => (await rows(text, values))[0];
  // ------------------------------------------------------------ the frozen 0072 / T-03D provenance and identities
  const PROVENANCE = ['cu-anchor-mapper-v1', 'stage-1.2-cu-commitment-v1', 'OPENAI', 'gpt-5-mini', 'cu-segmentation-anchored-v1'];
  const FOCUS_PROVENANCE = ['conversational-focus-evaluator-v1', 'stage-1.2-1.3-reference-attention-v1', 'OPENAI', 'gpt-5-mini', 'focus-resolution-anchored-v2', 1];
  const THREAD_PROVENANCE = ['thread-establishment-evaluator-v1', 'stage-1.3-thread-establishment-v1', 'OPENAI', 'gpt-5-mini', 'thread-establishment-evidence-path-v1', 1];
  const CONTINUITY_PROVENANCE = ['thread-continuity-evaluator-v1', 'stage-1.3-thread-lifecycle-v1', 'OPENAI', 'gpt-5-mini', 'thread-continuity-identity-v1', 1, 'thread-lifecycle-reducer-v1'];
  const LF_REDUCER_VERSION = 'live-focus-reducer-v1';
  const ROUTE = ['FAST', 'RUNTIME_ROUTING_V2_FAST_DEFAULT'];

  const RFC4122_URL_NAMESPACE = '6ba7b811-9dad-11d1-80b4-00c04fd430c8';
  function uuidV5(namespace, name) {
    const digest = createHash('sha1').update(Buffer.from(namespace.replace(/-/gu, ''), 'hex')).update(Buffer.from(name, 'utf8')).digest();
    const bytes = Buffer.from(digest.subarray(0, 16));
    bytes[6] = (bytes[6] & 0x0f) | 0x50;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = bytes.toString('hex');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
  }
  const THREAD_NAMESPACE = uuidV5(RFC4122_URL_NAMESPACE, 'https://qandeel.app/world/thread/v1');
  const HOME_ANCHOR_NAMESPACE = uuidV5(RFC4122_URL_NAMESPACE, 'https://qandeel.app/world/home-anchor/v1');
  const THREAD_EVENT_NAMESPACE = uuidV5(RFC4122_URL_NAMESPACE, 'https://qandeel.app/runtime/thread-established/v1');
  const FOCUS_BINDING_NAMESPACE = uuidV5(RFC4122_URL_NAMESPACE, 'https://qandeel.app/runtime/thread-focus-binding/v1');
  const LIFECYCLE_NAMESPACE = uuidV5(RFC4122_URL_NAMESPACE, 'https://qandeel.app/runtime/thread-lifecycle-event/v1');
  const LIVE_FOCUS_NAMESPACE = uuidV5(RFC4122_URL_NAMESPACE, 'https://qandeel.app/runtime/live-focus-transition/v1');
  const threadIdOf = (userId, focusId) => uuidV5(THREAD_NAMESPACE, `${userId}:${focusId}`);
  const focusBindingIdOf = (sessionId, focusId, threadId) => uuidV5(FOCUS_BINDING_NAMESPACE, `${sessionId}:${focusId}:${threadId}`);
  const lifecycleEventIdOf = (sessionId, cuId, threadId, toState) => uuidV5(LIFECYCLE_NAMESPACE, `${sessionId}:${cuId}:${threadId}:${toState}`);
  const lfEventIdOf = (sessionId, cuId, kind, ref) => uuidV5(LIVE_FOCUS_NAMESPACE, `${sessionId}:${cuId}:${kind}:${ref ?? 'NONE'}`);
  const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

  // The frozen T-03D Session 1 (verify-migration-0072.mjs), word for word.
  const USER_TEXT = 'المدير بقى بيتعامل معايا بشكل غريب. أحمد اللي في الفريق قالّي إن الموضوع ده عادي. أحمد نفسه بدأ يقلقني.';
  const ASSISTANT_TEXT = 'تقصد إن أحمد بيتجنبك؟ وإمتى ده بدأ؟';
  const U1 = 'المدير بقى بيتعامل معايا بشكل غريب.';
  const U2 = 'أحمد اللي في الفريق قالّي إن الموضوع ده عادي.';
  const U3 = 'أحمد نفسه بدأ يقلقني.';
  const A1 = 'تقصد إن أحمد بيتجنبك؟';
  const A2 = 'وإمتى ده بدأ؟';
  const QUIET_TEXT = 'وكمان الشغل كتير الأيام دي.';
  const QUIET_REPLY = 'فاهم، ده ضغط زيادة.';

  const points = (value) => Array.from(value);
  function spanOf(content, excerpt, occurrence = 1) {
    const source = points(content);
    const needle = points(excerpt);
    let seen = 0;
    for (let start = 0; start + needle.length <= source.length; start += 1) {
      if (needle.every((ch, offset) => source[start + offset] === ch)) {
        seen += 1;
        if (seen === occurrence) return { start, end: start + needle.length };
      }
    }
    throw new Error(`fixture excerpt not found: ${excerpt}`);
  }
  const unit = (content, excerpt, occurrence = 1, id = randomUUID()) => {
    const { start, end } = spanOf(content, excerpt, occurrence);
    return { unit_id: id, span_start: start, span_end: end };
  };
  const anchor = (cuText, excerpt, occurrence = 1) => {
    const { start, end } = spanOf(cuText, excerpt, occurrence);
    return { anchor_text: excerpt, anchor_occurrence: occurrence, span_start: start, span_end: end };
  };
  const resolved = (cuText, excerpt, handle, creates = false, occurrence = 1) =>
    ({ ...anchor(cuText, excerpt, occurrence), state: 'RESOLVED', resolved_handle_id: handle, creates_handle: creates, candidate_handle_ids: [] });
  const claim = (cuText, excerpt, kind, handle, frame, occurrence = 1) =>
    ({ ...anchor(cuText, excerpt, occurrence), claimant_kind: kind, claimant_handle_id: handle, claim_frame: frame });
  const NO_FOCUS = { kind: 'NO_INDEPENDENT_FOCUS', reason: 'INCIDENTAL_OR_SUBORDINATE', emerging_focus_id: null, creates_focus: false, grounding_reference_index: null };
  const startFocus = (focusId, index, reason = 'DIRECT_SUBJECT') =>
    ({ kind: 'START_NEW_FOCUS', reason, emerging_focus_id: focusId, creates_focus: true, grounding_reference_index: index });
  const attendFocus = (focusId, index, reason = 'SUBSTANTIVE_ELABORATION') =>
    ({ kind: 'ATTEND_EXISTING_FOCUS', reason, emerging_focus_id: focusId, creates_focus: false, grounding_reference_index: index });
  const bundle = (unitId, overrides = {}) => ({
    unit_id: unitId,
    functions: overrides.functions ?? ['INFORM_REPORT'],
    sequence_position: overrides.sequence_position ?? 'UNMARKED',
    target_cu_id: overrides.target_cu_id ?? null,
    references: (overrides.references ?? []).map((reference, index) => ({ reference_index: index, ...reference })),
    claim_attributions: (overrides.claim_attributions ?? []).map((attribution, index) => ({ attribution_index: index, ...attribution })),
    attention: overrides.attention ?? NO_FOCUS,
  });
  const noEstablishment = (unitId, reason, focusId = null) => ({
    unit_id: unitId, decision: 'NO_ESTABLISHMENT', no_establishment_reason: reason,
    emerging_focus_id: focusId, path: null, thread_id: null, home_anchor_id: null,
    thread_established_event_id: null, evidence: [], explicit_selection_grounding: null,
    origin_state: 'NONE', origin_thread_ids: [],
  });
  const establish = (userId, unitId, focusId, path, evidenceCuIds, overrides = {}) => {
    const threadId = threadIdOf(userId, focusId);
    return {
      unit_id: unitId, decision: 'ESTABLISH_THREAD', no_establishment_reason: null, emerging_focus_id: focusId, path,
      thread_id: threadId,
      home_anchor_id: uuidV5(HOME_ANCHOR_NAMESPACE, threadId),
      thread_established_event_id: uuidV5(THREAD_EVENT_NAMESPACE, threadId),
      evidence: evidenceCuIds.map((cuId, index) => ({
        evidence_ordinal: index, cu_id: cuId,
        evidence_role: index === evidenceCuIds.length - 1 ? 'ESTABLISHING_CU' : 'PRIOR_EVIDENCE',
      })),
      explicit_selection_grounding: overrides.explicit_selection_grounding ?? null,
      origin_state: overrides.origin_state ?? 'NONE',
      origin_thread_ids: [...(overrides.origin_thread_ids ?? [])].sort(byText),
    };
  };
  const transition = (session, cuId, threadId, toState, reasonCode) =>
    ({ thread_id: threadId, to_state: toState, reason_code: reasonCode, lifecycle_event_id: lifecycleEventIdOf(session, cuId, threadId, toState) });
  const lifecycle = (unitId, overrides = {}) => ({
    unit_id: unitId,
    outcome: overrides.outcome ?? 'NO_THREAD_ACTION',
    emerging_focus_id: overrides.emerging_focus_id ?? null,
    thread_id: overrides.thread_id ?? null,
    binding_kind: overrides.binding_kind ?? null,
    focus_binding_id: overrides.focus_binding_id ?? null,
    identity_evidence: overrides.identity_evidence ?? [],
    prior_identity_evidence: overrides.prior_identity_evidence ?? [],
    candidate_thread_ids: [...(overrides.candidate_thread_ids ?? [])].sort(byText),
    lifecycle_transitions: [...(overrides.lifecycle_transitions ?? [])].sort((a, b) => byText(a.thread_id, b.thread_id)),
  });
  const establishNew = (session, unitId, focusId, threadId, evidence, transitions = []) => lifecycle(unitId, {
    outcome: 'ESTABLISH_NEW', emerging_focus_id: focusId, thread_id: threadId, binding_kind: 'ESTABLISHMENT',
    focus_binding_id: focusBindingIdOf(session, focusId, threadId), identity_evidence: evidence, lifecycle_transitions: transitions,
  });
  const attendExisting = (unitId, focusId, threadId, transitions = []) => lifecycle(unitId, {
    outcome: 'ATTEND_EXISTING', emerging_focus_id: focusId, thread_id: threadId, lifecycle_transitions: transitions,
  });
  const noAction = (unitId, focusId = null, transitions = []) => lifecycle(unitId, { emerging_focus_id: focusId, lifecycle_transitions: transitions });
  const lfChange = (session, unitId, kind, ref, reason) => ({
    unit_id: unitId, effective_kind: kind, effective_ref: ref, transition: true, reason_code: reason,
    transition_event_id: lfEventIdOf(session, unitId, kind, ref),
  });
  const lfSame = (unitId, kind, ref) => ({ unit_id: unitId, effective_kind: kind, effective_ref: ref, transition: false, reason_code: null, transition_event_id: null });

  // ------------------------------------------------------------ the substrate primitives (the 0072 verifier's own)
  async function identity(role, uid = null) {
    await q('RESET ROLE');
    if (role !== 'postgres') await q(`SET LOCAL ROLE ${role}`);
    await q("SELECT set_config('request.jwt.claims', $1, true)", [uid ? JSON.stringify({ sub: uid, role }) : '']);
  }
  /** One physical transaction stands for several logical ones: the capture context is cleared as a commit would clear it. */
  async function newLogicalTransaction() {
    await identity('postgres');
    await q("SELECT set_config('qandeel.historical_capture_context', '', true)");
  }
  const exchange = (session, user, userTurn, userBatch, userUnits, userBundles, userThreads, userLifecycle, userLiveFocus,
    assistantTurn, assistantBatch, assistantUnits, assistantBundles, assistantThreads, assistantLifecycle, assistantLiveFocus, token) =>
    rows(`SELECT * FROM commit_finalized_exchange_with_full_semantic_chain_v1(
      $1,$2,$3,$4,$5::jsonb,$6::jsonb,$7::jsonb,$8::jsonb,$9::jsonb,$10,$11,$12::jsonb,$13::jsonb,$14::jsonb,$15::jsonb,$16::jsonb,
      $17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,$33,$34,$35,$36,$37,$38,$39,$40,$41,$42,$43,$44)`,
    [session, user, userTurn, userBatch, JSON.stringify(userUnits), JSON.stringify(userBundles), JSON.stringify(userThreads), JSON.stringify(userLifecycle), JSON.stringify(userLiveFocus),
      assistantTurn, assistantBatch, JSON.stringify(assistantUnits), JSON.stringify(assistantBundles), JSON.stringify(assistantThreads), JSON.stringify(assistantLifecycle), JSON.stringify(assistantLiveFocus),
      ...PROVENANCE, ...FOCUS_PROVENANCE, ...THREAD_PROVENANCE, ...CONTINUITY_PROVENANCE, LF_REDUCER_VERSION, token.sp, token.seq, token.version]);
  const clockOf = (session) => one('SELECT current_sp, same_sp_event_sequence::text seq FROM public.session_semantic_clocks WHERE session_id=$1', [session]);
  const identityVersionOf = async (user) =>
    (await one('SELECT COALESCE((SELECT current_version FROM public.conversation_world_thread_identity_clocks WHERE user_id=$1), 0)::text v', [user])).v;

  /** A completed USER -> ASSISTANT exchange through the frozen turn authorities. */
  async function completedTurns(owner, session, content, reply) {
    await identity('authenticated', owner);
    const userTurn = randomUUID();
    await rows('SELECT * FROM create_user_conversation_turn($1,$2,$3,$4)', [userTurn, session, content, null]);
    await identity('service_role');
    await rows('SELECT * FROM claim_conversation_turn($1,$2,$3,$4,$5)', [session, owner, userTurn, ...ROUTE]);
    const assistantTurn = randomUUID();
    const finalized = await rows('SELECT * FROM finalize_conversation_turn_v2($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
      [session, owner, userTurn, assistantTurn, reply, 'ALLOW', randomUUID(), null, null, null]);
    assert.equal(finalized.length, 1, 'fixture exchange finalized');
    await identity('postgres');
    return { userTurn, assistantTurn };
  }

  /** T-03D Session 1 (SP1 .. SP5), exactly as `verify-migration-0072.mjs` commits it. */
  async function sessionOne(owner) {
    const session = randomUUID();
    await identity('postgres');
    await q("INSERT INTO public.conversation_sessions(id,user_id,status,channel) VALUES($1,$2,'ACTIVE','TEXT')", [session, owner]);
    const turns = await completedTurns(owner, session, USER_TEXT, ASSISTANT_TEXT);
    const ids = { u1: randomUUID(), u2: randomUUID(), u3: randomUUID(), a1: randomUUID(), a2: randomUUID() };
    const handles = { manager: randomUUID(), ahmed: randomUUID() };
    const focuses = { manager: randomUUID(), ahmed: randomUUID() };
    const threads = { manager: threadIdOf(owner, focuses.manager), ahmed: threadIdOf(owner, focuses.ahmed) };
    const userUnits = [unit(USER_TEXT, U1, 1, ids.u1), unit(USER_TEXT, U2, 1, ids.u2), unit(USER_TEXT, U3, 1, ids.u3)];
    const userBundles = [
      bundle(ids.u1, { sequence_position: 'INITIATING', references: [resolved(U1, 'المدير', handles.manager, true)], attention: startFocus(focuses.manager, 0) }),
      bundle(ids.u2, { sequence_position: 'FOLLOW_UP', target_cu_id: ids.u1,
        references: [resolved(U2, 'أحمد', handles.ahmed, true)],
        claim_attributions: [claim(U2, 'إن الموضوع ده عادي', 'REFERENCE_HANDLE', handles.ahmed, 'REPORTED_SPEECH')],
        attention: NO_FOCUS }),
      bundle(ids.u3, { functions: ['INFORM_REPORT', 'FOCUS_SHIFT'], sequence_position: 'FOLLOW_UP', target_cu_id: ids.u2,
        references: [resolved(U3, 'أحمد', handles.ahmed, false)], attention: startFocus(focuses.ahmed, 0, 'EXPLICIT_FOCUS_SHIFT') }),
    ];
    const userThreads = [
      establish(owner, ids.u1, focuses.manager, 'TE-01', [ids.u1], { explicit_selection_grounding: anchor(U1, 'المدير') }),
      noEstablishment(ids.u2, 'NO_INDEPENDENT_FOCUS'),
      establish(owner, ids.u3, focuses.ahmed, 'TE-01', [ids.u3],
        { explicit_selection_grounding: anchor(U3, 'أحمد'), origin_state: 'RESOLVED', origin_thread_ids: [threads.manager] }),
    ];
    const userLifecycle = [
      establishNew(session, ids.u1, focuses.manager, threads.manager, [{ cu_id: ids.u1, reference_index: 0 }]),
      noAction(ids.u2),
      establishNew(session, ids.u3, focuses.ahmed, threads.ahmed, [{ cu_id: ids.u3, reference_index: 0 }],
        [transition(session, ids.u3, threads.manager, 'DORMANT', 'EXPLICIT_FOCUS_SHIFT')]),
    ];
    const userLiveFocus = [
      lfChange(session, ids.u1, 'THREAD', threads.manager, 'NEW_INDEPENDENT_FOCUS'),
      lfSame(ids.u2, 'THREAD', threads.manager),
      lfChange(session, ids.u3, 'THREAD', threads.ahmed, 'FOCUS_REPLACEMENT'),
    ];
    const assistantUnits = [unit(ASSISTANT_TEXT, A1, 1, ids.a1), unit(ASSISTANT_TEXT, A2, 1, ids.a2)];
    const assistantBundles = [
      bundle(ids.a1, { functions: ['ASK'], sequence_position: 'RESPONSIVE', target_cu_id: ids.u3,
        references: [resolved(A1, 'أحمد', handles.ahmed, false)], attention: attendFocus(focuses.ahmed, 0, 'DIRECT_REQUEST_OR_QUESTION') }),
      bundle(ids.a2, { functions: ['ASK'], sequence_position: 'FOLLOW_UP', target_cu_id: ids.u3,
        references: [], attention: attendFocus(focuses.ahmed, null, 'LOCAL_CLARIFICATION_OR_CORRECTION') }),
    ];
    const assistantThreads = [noEstablishment(ids.a1, 'ALREADY_ESTABLISHED', focuses.ahmed), noEstablishment(ids.a2, 'ALREADY_ESTABLISHED', focuses.ahmed)];
    const assistantLifecycle = [attendExisting(ids.a1, focuses.ahmed, threads.ahmed), attendExisting(ids.a2, focuses.ahmed, threads.ahmed)];
    const assistantLiveFocus = [lfSame(ids.a1, 'THREAD', threads.ahmed), lfSame(ids.a2, 'THREAD', threads.ahmed)];
    await identity('postgres');
    const [result] = await exchange(session, owner, turns.userTurn, randomUUID(), userUnits, userBundles, userThreads, userLifecycle, userLiveFocus,
      turns.assistantTurn, randomUUID(), assistantUnits, assistantBundles, assistantThreads, assistantLifecycle, assistantLiveFocus,
      { sp: null, seq: 0, version: await identityVersionOf(owner) });
    assert.equal(result.live_head, 5, 'Session 1 committed SP1 .. SP5');
    return { session, ids, focuses, threads };
  }

  /** A quiet USER -> ASSISTANT exchange with no focus change: SP6 and SP7, the Live Focus unchanged (Ahmed's Thread). */
  async function quietExchange(owner, world) {
    const turns = await completedTurns(owner, world.session, QUIET_TEXT, QUIET_REPLY);
    const ids = { u: randomUUID(), a: randomUUID() };
    const clock = await clockOf(world.session);
    const version = await identityVersionOf(owner);
    await identity('postgres');
    const [result] = await exchange(world.session, owner, turns.userTurn, randomUUID(),
      [unit(QUIET_TEXT, QUIET_TEXT, 1, ids.u)],
      [bundle(ids.u, { sequence_position: 'FOLLOW_UP', references: [], attention: NO_FOCUS })],
      [noEstablishment(ids.u, 'NO_INDEPENDENT_FOCUS')], [noAction(ids.u)], [lfSame(ids.u, 'THREAD', world.threads.ahmed)],
      turns.assistantTurn, randomUUID(),
      [unit(QUIET_REPLY, QUIET_REPLY, 1, ids.a)],
      [bundle(ids.a, { functions: ['ACKNOWLEDGE'], sequence_position: 'RESPONSIVE', target_cu_id: ids.u, references: [], attention: NO_FOCUS })],
      [noEstablishment(ids.a, 'NO_INDEPENDENT_FOCUS')], [noAction(ids.a)], [lfSame(ids.a, 'THREAD', world.threads.ahmed)],
      { sp: clock.current_sp, seq: Number(clock.seq), version });
    assert.equal(result.live_head, 7, 'the quiet exchange committed SP6 and SP7');
    return { liveHead: result.live_head };
  }

  return { sessionOne, quietExchange, identity };
}
