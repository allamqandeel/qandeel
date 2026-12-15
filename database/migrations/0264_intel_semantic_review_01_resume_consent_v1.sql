-- =====================================================================================================================
-- 0264 — INTEL-SEMANTIC-REVIEW-01 (ISR-01), ARC 1 G2 CLOSURE, package d6: A RESUMED CALL RE-CHECKS THE CURRENT VOICE
--        CONSENT (QAN-BL-VOICE-22). Provisional number 0264 (confirmed at integration).
--
-- Authority (binding order): the Product Owner's Final Decisions & G2 Closure Directions (2026-12-15) §1 ("VOICE_RECORDING_V5
-- is approved. Consent is re-asked before any voice processing that the new version covers."); the Final Corrective
-- Decision DEC-18; the backlog item QAN-BL-VOICE-22, exit criterion: "Resuming an ACTIVE call re-checks the current voice
-- consent, or the hosted install ends open calls first, proven with a negative control."
--
-- THE GAP (left by 0261): beginning (0189 server_begin_call_v1) and activating (0191 server_activate_call_v1) a call refuse
-- CONSENT_REQUIRED unless the person agreed to the CURRENT voice text, but a call that was already ACTIVE when a new text
-- became current (V5) was resumed without that check - and the API opens the call's recognizer (Speechmatics) on a resume.
--
-- THE FIX (one counted edit of the RESUME AUTHORITY, nothing per turn): public.server_resume_call_v1 re-checks the consent
-- exactly as activation does (voice_private.consent_state_v1 = GRANTED_CURRENT) for a call that has been ACTIVE (ACTIVE or
-- RECONNECTING; a CONNECTING call is checked at its activation by 0191). Without it the call ENDS through the one end path
-- (voice_private.end_call_v1, SERVER_ENDED - the server's own end - its recording sealed RECOVERY, as every recovery end of
-- this function) and the resume answers CONSENT_REQUIRED: the epoch does not move, no lease is renewed, and the API, which
-- opens media and the recognizer only on RESUMED, sends no audio anywhere. The phone's existing consent flow (notice
-- CONSENT, LC-16, then the existing V5 consent sheet before the next call) follows from the refusal; no copy is added.
-- The call's queue order, permits and latency rules are untouched: the check runs once, at the resume.
--
-- NOTHING IS ACTIVATED: every person stays LEGACY; no consent text, table or privilege changes.
-- =====================================================================================================================

CREATE FUNCTION pg_temp.isr01_0264_edit(p_function regprocedure, p_edits jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.pg_get_functiondef(p_function);
  v_edit jsonb;
  v_found integer;
BEGIN
  FOR v_edit IN SELECT e FROM jsonb_array_elements(p_edits) e LOOP
    v_found := (length(v_def) - length(replace(v_def, v_edit ->> 'from', ''))) / length(v_edit ->> 'from');
    IF v_found <> (v_edit ->> 'count')::integer THEN
      RAISE EXCEPTION 'ISR-01 0264: % carries % occurrence(s) of a declared edit, expected %', p_function, v_found, v_edit ->> 'count';
    END IF;
    v_def := replace(v_def, v_edit ->> 'from', v_edit ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

SELECT pg_temp.isr01_0264_edit('public.server_resume_call_v1(uuid,uuid,uuid)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$  v_until := v_now + make_interval(secs => v_policy.seat_lease_seconds);
$e$,
    'to', $e$  -- ISR-01 (0264, QAN-BL-VOICE-22 / DEC-18): a call that has been ACTIVE resumes only under the current voice text, as
  -- begin and activation require; otherwise it ends here (the one end path) and nothing reaches the recognizer.
  IF v_call.state <> 'CONNECTING' AND voice_private.consent_state_v1(p_user_id) <> 'GRANTED_CURRENT' THEN
    PERFORM voice_private.end_call_v1(p_call_id, 'SERVER_ENDED', 'RECOVERY');
    RETURN QUERY SELECT 'CONSENT_REQUIRED'::text, NULL::text, NULL::bigint, NULL::timestamptz, NULL::uuid; RETURN;
  END IF;
  v_until := v_now + make_interval(secs => v_policy.seat_lease_seconds);
$e$)));

DROP FUNCTION pg_temp.isr01_0264_edit(regprocedure, jsonb);

-- ---------------------------------------------------------------------------------------------------------------------
-- DEPLOY GUARD: the check present once, before the epoch moves; every end through the one end path; privileges unchanged.
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  v_src text := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'public.server_resume_call_v1(uuid,uuid,uuid)'::regprocedure);
BEGIN
  IF (length(v_src) - length(replace(v_src, 'voice_private.consent_state_v1(p_user_id) <> ''GRANTED_CURRENT''', '')))
       / length('voice_private.consent_state_v1(p_user_id) <> ''GRANTED_CURRENT''') <> 1
     OR strpos(v_src, 'ISR-01 (0264, QAN-BL-VOICE-22') = 0
     OR strpos(v_src, 'ISR-01 (0264, QAN-BL-VOICE-22') > strpos(v_src, 'connection_epoch = c.connection_epoch + 1')
     OR strpos(v_src, 'SET state = ''ENDED''') > 0
     OR strpos(v_src, 'voice_private.end_call_v1(p_call_id, ''PEER_LOST_AFTER_GRACE'', ''RECOVERY'')') = 0 THEN
    RAISE EXCEPTION 'ISR-01 0264: the resume authority does not re-check the voice consent once, before the epoch moves';
  END IF;
  IF NOT has_function_privilege('service_role', 'public.server_resume_call_v1(uuid,uuid,uuid)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.server_resume_call_v1(uuid,uuid,uuid)', 'EXECUTE')
     OR has_function_privilege('anon', 'public.server_resume_call_v1(uuid,uuid,uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'ISR-01 0264: the resume authority is service_role''s alone';
  END IF;
END$$;
