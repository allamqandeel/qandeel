-- R3 WP1 (QAN-BL-INTEL-55): a correction understood after its turn settled shows during the call.
-- The Product Owner decided on 2026-12-29 that the effect of a correction shows on the live map as soon as it is understood, and authorised this migration on
-- 2026-12-30. Until now 0204's writer refused the events of a result whose turn had already settled (STALE_AFTER_SETTLEMENT): the understanding had been computed and
-- paid for, what is kept for good was corrected, and the map alone was not told.
--
-- 1. The writer. Such a result is recorded for what it is, with its events, while the call is active. Nothing is dated back: its events carry the position at which
--    it was produced and take the next event numbers, so the phone receives them in order and Replay shows them no earlier than they were known (0205 is unchanged).
--    Unchanged: a result that arrives after the call ended (STALE_AFTER_END), one that overlaps what is accounted for (STALE_RESULT), a resend (ALREADY_COVERED) and an
--    older connection (FENCED). Rows recorded as STALE_AFTER_SETTLEMENT before this stay as they are; no new one is written.
-- 2. The settlement. What a late result opened is closed by the next settlement of its track, as any open subject is (or with the call). It is compared with the
--    durable reading of the turn its words belong to, which has settled already, and not with the later turn that happens to close it: otherwise a right correction
--    would be recorded as expired, and a person whose reconciliation is on would have it compared with words that are not its own. The closing event still names the
--    turn that closed it, so its position is never before the subject was shown.
--
-- No provider call is added, no table, column or right is changed, and nothing kept for good is written here. Forward only.

DO $migration$
DECLARE
  v_edit record;
  v_definition text;
BEGIN
  FOR v_edit IN SELECT * FROM (VALUES
    (1, 'public.server_record_call_attention_evaluation_v1(uuid,uuid,bigint,text,bigint,bigint,text,bigint,bigint,integer,integer,integer,integer,jsonb)',
     $e$      v_outcome := 'STALE_RESULT';
    ELSIF p_covers_to_clock_ms <= voice_private.call_attention_settled_through_v1(p_call_id, p_track) THEN
      v_outcome := 'STALE_AFTER_SETTLEMENT';
    END IF;$e$,
     $e$      v_outcome := 'STALE_RESULT';
    END IF; -- 0325: a result whose turn has settled is recorded with its events$e$),
    (2, 'voice_private.settle_call_attention_half_v1(uuid,integer,text)',
     $e$  v_confirm boolean;
BEGIN$e$,
     $e$  v_confirm boolean;
  v_own voice_private.call_analysis_queue; -- 0325: the turn the open subject's words belong to
BEGIN$e$),
    (3, 'voice_private.settle_call_attention_half_v1(uuid,integer,text)',
     $e$      v_confirm := v_q.queue_state = 'COMPLETE' AND v_open.thread_ref IS NOT NULL
                   AND v_open.thread_ref IN (SELECT voice_private.call_attention_turn_threads_v1(v_q.turn_id))$e$,
     $e$      -- 0325: a subject opened after its own turn settled is compared with that turn; every other one with this turn, as before.
      SELECT q.* INTO v_own FROM voice_private.call_attention_settlements s
        JOIN voice_private.call_analysis_queue q ON q.call_id = s.call_id AND q.call_turn_index = s.call_turn_index AND q.half = p_half
       WHERE s.call_id = p_call_id AND s.track = v_track AND v_open.anchor_clock_ms <= s.window_end_ms
         AND v_open.anchor_clock_ms >= s.window_start_ms - voice_private.call_attention_settlement_slack_ms_v1()
       ORDER BY s.window_end_ms LIMIT 1;
      IF NOT FOUND THEN v_own := v_q; END IF;
      v_confirm := v_own.queue_state = 'COMPLETE' AND v_open.thread_ref IS NOT NULL
                   AND v_open.thread_ref IN (SELECT voice_private.call_attention_turn_threads_v1(v_own.turn_id))$e$),
    (4, 'voice_private.settle_call_attention_half_v1(uuid,integer,text)',
     $e$PERFORM cognition_private.reconcile_settled_subject_v1(v_q, v_open, v_confirm);$e$,
     $e$PERFORM cognition_private.reconcile_settled_subject_v1(v_own, v_open, v_confirm);$e$)
  ) AS e(n, fn, was, becomes) ORDER BY n LOOP
    v_definition := replace(pg_get_functiondef(v_edit.fn::regprocedure), E'\r', '');
    IF (length(v_definition) - length(replace(v_definition, replace(v_edit.was, E'\r', ''), ''))) / length(replace(v_edit.was, E'\r', '')) <> 1 THEN
      RAISE EXCEPTION '0325: % is not the text this migration edits (edit %)', v_edit.fn, v_edit.n;
    END IF;
    EXECUTE replace(v_definition, replace(v_edit.was, E'\r', ''), replace(v_edit.becomes, E'\r', ''));
  END LOOP;
END$migration$;
