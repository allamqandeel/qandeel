-- =====================================================================================================================
-- 0246 — INTEL-SEMANTIC-REVIEW-01 (ISR-01), ARC 1, Stage 1 completion (work package s1f): THE REPLAY AND RECORDING REACH
--        OF A PERSON'S DELETION (§4.6 step 8), AND EVERY REPLAY READER BEHIND THE READ FILTER.
--
-- Authority: the ISR-01 Phase C implementation contract v1 - §4.4 row 2 (a conversation's deletion deletes its turns,
-- units, transcripts, recordings, its Replay versions and exports), §4.5 (the governed erasure gate, content-free
-- tombstones), §4.6 step 8 ("A finalised Replay version that shows deleted content is withdrawn; if the person opens that
-- Replay again, a new Replay version is built from the as-of projection without the deleted content ... before next
-- opening"), §4.7 (an export contains only content not deleted at build time), §9.6 (finalised Replay versions are
-- untouched; deletion is the one exception); the approval annex v1 §4 (immediate exclusion at the command; the write
-- fence for a late writer); Stage 1 completion decisions DEC-04 (prevention of use never relies on the worker cycle) and
-- DEC-11 (no gap); the Product Owner: "keep the historical Replay, applying the approved deletion exceptions on the
-- person's request".
--
-- Before 0246, 0237's erasure of a deleted conversation ended BLOCKED (residue VOICE / REPLAY): its recordings, its
-- Replays and its exports stayed, and only Replay's moment analysis (v4) was behind 0236's read filter. 0246:
--
-- 1. WITHDRAWAL (§4.6 step 8). cognition_private.replay_version_withdrawals: one content-free row per Replay version the
--    person's deletion withdrew (the version id, its Replay, the person, the cause; no subject, no text). A version is
--    withdrawn when it SHOWS deleted content: some analysed point of it (OWN / HELD, never ABSENT) re-derives, through the
--    canonical as-of projection (get_session_historical_projection_v1, as the owner), a projection that names a deleted
--    subject. That is decided
--      (a) at the command, BEFORE its mark is written (a trigger on cognition_private.suppression_marks for the THREAD /
--          READING / MEMORY / SESSION marks; a conversation's mark names the topics, Readings and emerging focuses formed
--          in it) - DEC-04: nothing waits for the job; and
--      (b) at the erasure, in step 0 of every pass, BEFORE anything is erased, for the whole closure the expansion found
--          (the chains, the dropped Readings, the topics originated from an erased one - items no mark names).
--    A withdrawn version is never current again (header 3). Nothing else of the Replay changes: every other version, of
--    this person and of everyone else, re-derives exactly as before (digest-equal; §9.6). The rebuild is the existing one
--    engine: open_my_replay_selection_v1 reuses a version only while it is VIEWABLE, so the next opening builds a NEW
--    version from the as-of projection, without the erased content. No new Replay path exists.
-- 2. THE CONVERSATION'S REACH (§4.4 row 2). When a person deletes a conversation, the erasure (step 10, before the evidence)
--    now deletes, through the existing media lifecycle and no new storage path:
--      - its recordings (voice notes and call recordings): every object key queued to the existing media erasure queue
--        (introduction_sharing_private.media_erasure_queue, as account erasure's erase_voice_v1 queues them), then the
--        recording rows, their transcriptions, gaps and objects, and every voice row of the conversation (its calls, the
--        replies' speech and archives - whose key the existing delete trigger queues - and the rest of the voice module's
--        rows hanging off the conversation, its turns or its units);
--      - its Replays: every Replay of the conversation, whole, with its private distribution packages and export
--        descriptors; the transient playback / export media of its recordings and versions (the existing delete
--        triggers bring each key's erasure due now) and the export layouts; the unpublished public-media uploads and
--        objects of its packages (the existing delete trigger releases each key to its erasure).
--    The account erasure's gate is NOT borrowed (ACCT-DEL-01: only its one coordinator opens it). The four Replay guards
--    and the voice module's deletion predicate instead admit, by a counted edit placed before their account-erasure
--    exemption (left byte-identical), a DELETE inside THE CONVERSATION'S REACH: the reach's own transaction-local setting
--    (cognition.replay_reach), set for exactly its statements, inside an erasure run (cognition.erasure) under the
--    governed Personal erasure gate (0130's authorization, written by erase_run_v1). Nothing else is admitted.
--    What the conversation's reach may NOT delete stays as reported residue, honestly (the run ends BLOCKED, the
--    conversation stays barred, the readers below refuse it):
--      VOICE   a call of the conversation not yet ENDED, or a call recording still being written (the live call holds its
--              evidence; 0237 D5 is unchanged);
--      REPLAY  a Replay of the conversation reconciled after finalisation (0208: never deletable) or built from another
--              world as well;
--      PUBLIC  a Replay of the conversation published to Public World, or shared with another approver, and every
--              publication provenance of the conversation (the Public module's rows; ACCT-DEL-02).
--    A published Replay video of a deleted conversation is withdrawn at once all the same: its publication no longer
--    STANDS (header 3), so the media is not served from the command's commit, and the existing public-media sweep withdraws
--    it (PUBLICATION_ENDED) and erases its key through the existing public-media lifecycle.
-- 3. THE READ FILTER ON EVERY REPLAY READER, at commit (annex §4; the marks and withdrawals at read time):
--      derive_replay_version_current_availability_v1 - a withdrawn version, or one of a deleted conversation, is
--          NOT_CURRENT / SOURCE_UNAVAILABLE. Every version reader goes through it: version_viewing_state_v1 (the version,
--          moments v1 / v2, moment analysis v1 .. v4, the open path's reuse), the audio plan (transient playback map,
--          job and export job, attention, availability), the video availability v1 / v2 and package preparation,
--          distribution eligibility, transient_source_readable_v1 (playback, export destinations, delivery checks, export
--          audio). The NOT_VIEWABLE vocabulary is the existing one (SOURCE_NOT_CURRENTLY_AVAILABLE): no new copy;
--      read_my_replay_v1 and list_my_conversation_replays_v1 - a Replay of a deleted conversation is not read or listed;
--      voice_private.recording_readable_v1 - a recording of a deleted conversation is not readable (every recording
--          reader, the playback object, LISTENING media and the Replay audio windows go through it);
--      voice_private.public_media_publication_stands_v1 - the publication of a withheld version does not stand (the
--          public media resolver serves nothing; the sweep withdraws the media).
-- 4. THE WRITE FENCE for a late Replay: a source manifest of a deleted conversation cannot be written (a trigger on
--    public.replay_source_manifest_versions, under the person's lock SHARED, the 0236 / 0243 posture). The open path
--    answers its existing UNAVAILABLE; a Replay never comes into being from a deleted conversation.
-- 5. ACCOUNT ERASURE: the withdrawals cascade from the account (ACCOUNT_CASCADE); nothing new survives it.
--
-- INERT for knowledge: every person stays LEGACY, the consent catalogue stays empty; no provider, prompt, reply, queue
-- order, permit or latency rule is touched. Counted CREATE OR REPLACE edits only; every earlier edit stays byte-identical.
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE WITHDRAWALS (content-free)
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE cognition_private.replay_version_withdrawals (
  replay_version_id uuid PRIMARY KEY,
  replay_id uuid NOT NULL,
  user_id uuid NOT NULL REFERENCES public.users (id) ON DELETE CASCADE,
  cause text NOT NULL CHECK (cause IN ('OWNER_DELETION', 'CONSENT_ERASURE')),
  withdrawn_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX replay_version_withdrawals_user_idx ON cognition_private.replay_version_withdrawals (user_id);

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. THE PREDICATES THE READERS USE (the marks and the withdrawals at read time)
-- ---------------------------------------------------------------------------------------------------------------------
-- The owner of a Personal Replay's conversation, and whether that conversation is deleted (its SESSION mark).
CREATE FUNCTION cognition_private.replay_of_barred_conversation_v1(p_replay_id uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.replay_source_manifest_versions m JOIN public.replays r ON r.id = m.replay_id
                  WHERE m.replay_id = p_replay_id AND m.personal_session_id IS NOT NULL
                    AND cognition_private.subject_barred_v1(coalesce(m.personal_owner_user_id, r.created_by_user_id),
                                                            'SESSION', m.personal_session_id))
$$;

-- A version withdrawn by the person's deletion, or a version of a deleted conversation.
CREATE FUNCTION cognition_private.replay_version_withheld_v1(p_replay_version_id uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM cognition_private.replay_version_withdrawals w WHERE w.replay_version_id = p_replay_version_id)
      OR EXISTS (SELECT 1 FROM public.replay_versions v
                  WHERE v.id = p_replay_version_id AND cognition_private.replay_of_barred_conversation_v1(v.replay_id))
$$;

-- A distribution package of a withheld version.
CREATE FUNCTION cognition_private.replay_package_withheld_v1(p_package_id uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.replay_distribution_package_versions p
                  WHERE p.id = p_package_id AND cognition_private.replay_version_withheld_v1(p.replay_version_id))
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. "SHOWS DELETED CONTENT" AND THE WITHDRAWAL (header 1)
-- ---------------------------------------------------------------------------------------------------------------------
-- Whether the canonical as-of projection of (session, tc), computed as its owner, names any of p_ids. A projection that
-- cannot be computed is treated as showing (the privacy-conservative answer; it could not re-derive either).
CREATE FUNCTION cognition_private.replay_projection_shows_v1(p_user_id uuid, p_session_id uuid, p_tc integer, p_ids uuid[])
RETURNS boolean
LANGUAGE plpgsql VOLATILE SET search_path = '' AS $$
DECLARE
  v_claims text := pg_catalog.current_setting('request.jwt.claims', true);
  v_text text;
  v_shows boolean;
BEGIN
  PERFORM pg_catalog.set_config('request.jwt.claims', pg_catalog.json_build_object('sub', p_user_id, 'role', 'authenticated')::text, true);
  BEGIN
    SELECT pg_catalog.to_jsonb(x)::text INTO v_text FROM public.get_session_historical_projection_v1(p_session_id, p_tc) x;
    v_shows := v_text IS NULL OR EXISTS (SELECT 1 FROM unnest(p_ids) i WHERE pg_catalog.strpos(v_text, i::text) > 0);
  EXCEPTION WHEN OTHERS THEN
    v_shows := true;
  END;
  PERFORM pg_catalog.set_config('request.jwt.claims', coalesce(v_claims, ''), true);
  RETURN v_shows;
END$$;

-- Withdraws every not-yet-withdrawn Replay version of the person that shows one of p_ids at an analysed point, and every
-- version of the conversation p_session_id (when given). Returns the number withdrawn. Idempotent.
CREATE FUNCTION cognition_private.withdraw_replays_showing_v1(p_user_id uuid, p_ids uuid[], p_session_id uuid, p_cause text)
RETURNS integer
LANGUAGE plpgsql VOLATILE SET search_path = '' AS $$
DECLARE
  v_pair record;
  v_n integer := 0;
  v_k integer;
BEGIN
  IF p_session_id IS NOT NULL THEN
    INSERT INTO cognition_private.replay_version_withdrawals (replay_version_id, replay_id, user_id, cause)
    SELECT v.id, v.replay_id, p_user_id, p_cause
      FROM public.replays r JOIN public.replay_versions v ON v.replay_id = r.id
     WHERE r.created_by_user_id = p_user_id
       AND EXISTS (SELECT 1 FROM public.replay_source_manifest_versions m WHERE m.replay_id = r.id AND m.personal_session_id = p_session_id)
    ON CONFLICT (replay_version_id) DO NOTHING;
    GET DIAGNOSTICS v_k = ROW_COUNT; v_n := v_n + v_k;
  END IF;
  IF coalesce(cardinality(p_ids), 0) = 0 THEN RETURN v_n; END IF;
  FOR v_pair IN
    SELECT DISTINCT m.personal_session_id AS session_id, coalesce(p.held_session_position, p.represented_session_position) AS tc
      FROM public.replays r
      JOIN public.replay_versions v ON v.replay_id = r.id
      JOIN public.replay_source_manifest_versions m ON m.id = v.source_manifest_version_id
      JOIN public.replay_analytical_projection_points p ON p.projection_version_id = v.analytical_projection_version_id
     WHERE r.created_by_user_id = p_user_id AND m.source_class = 'MY_WORLD' AND m.personal_session_id IS NOT NULL
       AND p.analysis_state <> 'ABSENT' AND coalesce(p.held_session_position, p.represented_session_position) IS NOT NULL
       AND NOT EXISTS (SELECT 1 FROM cognition_private.replay_version_withdrawals w WHERE w.replay_version_id = v.id)
     ORDER BY 1, 2
  LOOP
    IF cognition_private.replay_projection_shows_v1(p_user_id, v_pair.session_id, v_pair.tc, p_ids) THEN
      INSERT INTO cognition_private.replay_version_withdrawals (replay_version_id, replay_id, user_id, cause)
      SELECT DISTINCT v.id, v.replay_id, p_user_id, p_cause
        FROM public.replays r
        JOIN public.replay_versions v ON v.replay_id = r.id
        JOIN public.replay_source_manifest_versions m ON m.id = v.source_manifest_version_id
        JOIN public.replay_analytical_projection_points p ON p.projection_version_id = v.analytical_projection_version_id
       WHERE r.created_by_user_id = p_user_id AND m.personal_session_id = v_pair.session_id AND p.analysis_state <> 'ABSENT'
         AND coalesce(p.held_session_position, p.represented_session_position) = v_pair.tc
      ON CONFLICT (replay_version_id) DO NOTHING;
      GET DIAGNOSTICS v_k = ROW_COUNT; v_n := v_n + v_k;
    END IF;
  END LOOP;
  RETURN v_n;
END$$;

-- (a) At the command, before its mark is written (DEC-04). A conversation's mark names what was formed in it.
CREATE FUNCTION cognition_private.withdraw_replays_on_mark_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_ids uuid[];
BEGIN
  IF NEW.subject_kind = 'SESSION' THEN
    v_ids := ARRAY(SELECT t.id FROM public.conversation_threads t WHERE t.user_id = NEW.user_id AND t.established_session_id = NEW.subject_id
                   UNION SELECT h.id FROM public.hypotheses h WHERE h.user_id = NEW.user_id AND h.scope = 'CONVERSATION_SESSION:' || NEW.subject_id::text
                   UNION SELECT f.id FROM public.conversation_emerging_focuses f WHERE f.user_id = NEW.user_id AND f.session_id = NEW.subject_id);
    PERFORM cognition_private.withdraw_replays_showing_v1(NEW.user_id, v_ids, NEW.subject_id, 'OWNER_DELETION');
  ELSE
    PERFORM cognition_private.withdraw_replays_showing_v1(NEW.user_id, ARRAY[NEW.subject_id], NULL, 'OWNER_DELETION');
  END IF;
  RETURN NEW;
END$$;
CREATE TRIGGER suppression_marks_withdraw_replays BEFORE INSERT ON cognition_private.suppression_marks
  FOR EACH ROW WHEN (NEW.subject_kind IN ('THREAD', 'READING', 'MEMORY', 'SESSION'))
  EXECUTE FUNCTION cognition_private.withdraw_replays_on_mark_v1();

-- (b) At the erasure (step 0 of every pass, before anything is erased): the whole closure the expansion found.
CREATE FUNCTION cognition_private.erasure_withdraw_replays_v1(p_run cognition_private.erasure_runs) RETURNS bigint
LANGUAGE plpgsql VOLATILE SET search_path = '' AS $$
BEGIN
  RETURN cognition_private.withdraw_replays_showing_v1(p_run.user_id,
    ARRAY(SELECT s.id FROM cognition_private.erasure_run_subjects s
           WHERE s.run_id = p_run.id AND s.kind IN ('THREAD', 'READING', 'MEMORY', 'INFORMATION_GAP', 'EMERGING_FOCUS')),
    CASE WHEN p_run.origin = 'OWNER_DELETION' AND p_run.subject_kind = 'SESSION' THEN p_run.subject_id END,
    p_run.origin);
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. THE CONVERSATION'S REACH (header 2)
-- ---------------------------------------------------------------------------------------------------------------------
-- The live call holds its evidence: a call of the conversation not ENDED, or a call recording still being written.
CREATE FUNCTION cognition_private.session_voice_in_flight_v1(p_user_id uuid, p_session_id uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM voice_private.calls c WHERE c.user_id = p_user_id AND c.session_id = p_session_id AND c.state <> 'ENDED')
      OR EXISTS (SELECT 1 FROM voice_private.recordings r WHERE r.user_id = p_user_id AND r.session_id = p_session_id
                    AND r.recording_state = 'RECORDING')
$$;

-- Every Replay built from the conversation, and what (if anything) holds it: NULL = the reach deletes it.
CREATE FUNCTION cognition_private.session_replays_v1(p_user_id uuid, p_session_id uuid)
RETURNS TABLE (replay_id uuid, hold text)
LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH x AS (
    SELECT m.replay_id FROM public.replay_source_manifest_versions m WHERE m.personal_session_id = p_session_id
    UNION SELECT m.replay_id FROM public.replay_source_manifest_items i
      JOIN public.replay_source_manifest_versions m ON m.id = i.manifest_version_id WHERE i.personal_session_id = p_session_id)
  SELECT x.replay_id,
         CASE WHEN EXISTS (SELECT 1 FROM public.replay_distribution_package_versions p WHERE p.replay_id = x.replay_id
                             AND (EXISTS (SELECT 1 FROM public.replay_public_distribution_artifacts a WHERE a.distribution_package_version_id = p.id)
                                  OR EXISTS (SELECT 1 FROM public.replay_distribution_authorizations z
                                              WHERE z.distribution_package_version_id = p.id AND z.published_experience_version_id IS NOT NULL)
                                  OR EXISTS (SELECT 1 FROM public.replay_distribution_required_approvers ra
                                              WHERE ra.distribution_package_version_id = p.id AND ra.approver_user_id <> p_user_id)))
              THEN 'PUBLIC'
              WHEN NOT EXISTS (SELECT 1 FROM public.replays r WHERE r.id = x.replay_id AND r.created_by_user_id = p_user_id)
                OR EXISTS (SELECT 1 FROM public.replay_source_manifest_versions m WHERE m.replay_id = x.replay_id AND m.source_class <> 'MY_WORLD')
                OR EXISTS (SELECT 1 FROM public.replay_source_availability_reconciliation_events e WHERE e.replay_id = x.replay_id)
                OR EXISTS (SELECT 1 FROM public.replay_distribution_reconciliation_events e WHERE e.replay_id = x.replay_id)
                OR EXISTS (SELECT 1 FROM public.replay_reconciliation_commands e WHERE e.replay_id = x.replay_id)
              THEN 'REPLAY' END
    FROM x
$$;

-- A recursive delete of the Replay / voice module's rows (0237's erase_where_v1, for the module rows the conversation's
-- reach owns): children first along every deleting foreign key; a row of any other class is residue, never deleted here.
CREATE FUNCTION cognition_private.erase_module_rows_v1(p_rel regclass, p_pred text, p_depth integer DEFAULT 0) RETURNS bigint
LANGUAGE plpgsql VOLATILE SET search_path = '' AS $$
DECLARE
  v_exists boolean;
  v_class text;
  v_n bigint := 0;
  v_k bigint;
  e record;
BEGIN
  IF p_depth > 32 THEN RAISE EXCEPTION 'COGNITION_ERASURE_TOO_DEEP' USING ERRCODE = '54001'; END IF;
  EXECUTE format('SELECT EXISTS (SELECT 1 FROM %s WHERE %s)', p_rel, p_pred) INTO v_exists;
  IF NOT v_exists THEN RETURN 0; END IF;
  -- public.replays (the Replay module's root; 0237's class test reads only its 'replay_' relations) and the module rows.
  v_class := CASE WHEN p_rel = 'public.replays'::regclass THEN 'REPLAY' ELSE cognition_private.erasure_residue_class_v1(p_rel) END;
  IF v_class IS NULL OR v_class NOT IN ('VOICE', 'REPLAY') THEN
    RAISE EXCEPTION 'COGNITION_ERASURE_RESIDUE' USING ERRCODE = '55000', DETAIL = coalesce(v_class, 'UNREGISTERED');
  END IF;
  FOR e IN
    SELECT k.conrelid::regclass AS child,
           (SELECT string_agg(quote_ident(a.attname), ', ' ORDER BY x.n) FROM unnest(k.conkey) WITH ORDINALITY x(att, n)
              JOIN pg_catalog.pg_attribute a ON a.attrelid = k.conrelid AND a.attnum = x.att) AS ccols,
           (SELECT string_agg(quote_ident(a.attname), ', ' ORDER BY x.n) FROM unnest(k.confkey) WITH ORDINALITY x(att, n)
              JOIN pg_catalog.pg_attribute a ON a.attrelid = k.confrelid AND a.attnum = x.att) AS pcols
      FROM pg_catalog.pg_constraint k
     WHERE k.contype = 'f' AND k.confrelid = p_rel AND k.conrelid <> p_rel AND k.confdeltype NOT IN ('n', 'd')
     ORDER BY k.conrelid::regclass::text, k.conname
  LOOP
    v_n := v_n + cognition_private.erase_module_rows_v1(e.child,
             format('(%s) IN (SELECT %s FROM %s WHERE %s)', e.ccols, e.pcols, p_rel, p_pred), p_depth + 1);
  END LOOP;
  EXECUTE format('DELETE FROM %s WHERE %s', p_rel, p_pred);
  GET DIAGNOSTICS v_k = ROW_COUNT;
  RETURN v_n + v_k;
END$$;

-- The reach of a person's deletion of one conversation (OWNER_DELETION of a SESSION). Called by erasure step 10 before the
-- evidence; inside erase_run_v1's personal erasure gate.
CREATE FUNCTION cognition_private.erase_session_replays_and_voice_v1(p_run cognition_private.erasure_runs) RETURNS bigint
LANGUAGE plpgsql VOLATILE SET search_path = '' AS $$
DECLARE
  u uuid := p_run.user_id;
  s uuid := p_run.subject_id;
  v_replays uuid[];
  v_versions uuid[];
  v_packages uuid[];
  v_recordings uuid[];
  v_voice boolean;
  v_n bigint := 0;
  v_k bigint;
  e record;
BEGIN
  IF p_run.origin <> 'OWNER_DELETION' OR p_run.subject_kind <> 'SESSION' OR s IS NULL
     OR NOT EXISTS (SELECT 1 FROM public.conversation_sessions c WHERE c.id = s AND c.user_id = u) THEN
    RETURN 0;
  END IF;
  v_replays := ARRAY(SELECT x.replay_id FROM cognition_private.session_replays_v1(u, s) x WHERE x.hold IS NULL ORDER BY 1);
  v_versions := ARRAY(SELECT v.id FROM public.replay_versions v WHERE v.replay_id = ANY (v_replays));
  v_packages := ARRAY(SELECT p.id FROM public.replay_distribution_package_versions p WHERE p.replay_id = ANY (v_replays));
  v_voice := NOT cognition_private.session_voice_in_flight_v1(u, s);
  v_recordings := CASE WHEN v_voice THEN ARRAY(SELECT r.id FROM voice_private.recordings r WHERE r.user_id = u AND r.session_id = s)
                       ELSE '{}'::uuid[] END;
  IF cardinality(v_replays) = 0 AND NOT v_voice THEN RETURN 0; END IF;

  -- THE REACH (header 2): the Replay and voice guards admit these statements of this erasure transaction only.
  IF NOT (pg_catalog.current_setting('cognition.erasure', true) = pg_catalog.txid_current()::text
          AND personal_data_private.personal_erasure_authorized_v1()) THEN
    RAISE EXCEPTION 'COGNITION_ERASURE_NOT_AUTHORIZED' USING ERRCODE = '42501';
  END IF;
  PERFORM pg_catalog.set_config('cognition.replay_reach', pg_catalog.txid_current()::text, true);

  -- The recordings' stored objects: queued to the existing media erasure queue (erase_voice_v1's rule).
  INSERT INTO introduction_sharing_private.media_erasure_queue (storage_key, not_before)
  SELECT o.storage_key,
         CASE WHEN o.object_state = 'PENDING_UPLOAD'
              THEN greatest(clock_timestamp(), o.upload_deadline + voice_private.late_upload_grace_v1())
              ELSE clock_timestamp() END
    FROM voice_private.recording_objects o WHERE o.recording_id = ANY (v_recordings)
  ON CONFLICT ON CONSTRAINT media_erasure_queue_pk DO NOTHING;
  -- Transient playback / export media of the recordings and the versions (the delete trigger brings each key's erasure due
  -- now), the export layouts, and the packages' unpublished public media (the delete trigger releases each key).
  DELETE FROM voice_private.transient_media_artifacts a
   WHERE a.user_id = u AND (a.recording_id = ANY (v_recordings) OR a.replay_version_id = ANY (v_versions));
  GET DIAGNOSTICS v_k = ROW_COUNT; v_n := v_n + v_k;
  DELETE FROM voice_private.transient_media_requests t
   WHERE t.user_id = u AND t.subject_id = ANY (v_recordings || v_versions || v_packages);
  GET DIAGNOSTICS v_k = ROW_COUNT; v_n := v_n + v_k;
  DELETE FROM voice_private.export_audio_fingerprints f WHERE f.user_id = u AND f.replay_version_id = ANY (v_versions);
  GET DIAGNOSTICS v_k = ROW_COUNT; v_n := v_n + v_k;
  DELETE FROM voice_private.export_delivery_windows w WHERE w.user_id = u AND w.replay_version_id = ANY (v_versions);
  GET DIAGNOSTICS v_k = ROW_COUNT; v_n := v_n + v_k;
  DELETE FROM voice_private.export_audio_layouts l WHERE l.user_id = u AND l.replay_version_id = ANY (v_versions);
  GET DIAGNOSTICS v_k = ROW_COUNT; v_n := v_n + v_k;
  DELETE FROM voice_private.public_media_objects o WHERE o.user_id = u AND o.package_id = ANY (v_packages);
  GET DIAGNOSTICS v_k = ROW_COUNT; v_n := v_n + v_k;
  DELETE FROM voice_private.public_media_uploads o WHERE o.user_id = u AND o.package_id = ANY (v_packages);
  GET DIAGNOSTICS v_k = ROW_COUNT; v_n := v_n + v_k;

  -- The conversation's Replays, whole (versions, projections, render contracts, selections, manifests, private
  -- distribution packages and export descriptors, launch evidence), and their withdrawal rows.
  IF cardinality(v_replays) > 0 THEN
    v_n := v_n + cognition_private.erase_module_rows_v1('public.replays', format('id = ANY (%L::uuid[])', v_replays));
    DELETE FROM cognition_private.replay_version_withdrawals w WHERE w.replay_version_id = ANY (v_versions);
  END IF;

  -- Every voice row of the conversation, its turns and its units (recordings, transcriptions, gaps, objects, calls, the
  -- replies' speech, streams and archives, ...), children first.
  IF v_voice THEN
    FOR e IN
      SELECT k.conrelid::regclass AS child, k.confrelid::regclass AS parent,
             (SELECT string_agg(quote_ident(a.attname), ', ' ORDER BY x.n) FROM unnest(k.conkey) WITH ORDINALITY x(att, n)
                JOIN pg_catalog.pg_attribute a ON a.attrelid = k.conrelid AND a.attnum = x.att) AS ccols,
             (SELECT string_agg(quote_ident(a.attname), ', ' ORDER BY x.n) FROM unnest(k.confkey) WITH ORDINALITY x(att, n)
                JOIN pg_catalog.pg_attribute a ON a.attrelid = k.confrelid AND a.attnum = x.att) AS pcols
        FROM pg_catalog.pg_constraint k
       WHERE k.contype = 'f' AND k.confdeltype NOT IN ('n', 'd')
         AND k.confrelid IN ('public.conversation_sessions'::regclass, 'public.conversation_turns'::regclass, 'public.conversation_units'::regclass)
         AND cognition_private.erasure_residue_class_v1(k.conrelid::regclass) = 'VOICE'
       ORDER BY k.conrelid::regclass::text, k.conname
    LOOP
      v_n := v_n + cognition_private.erase_module_rows_v1(e.child,
               format('(%s) IN (SELECT %s FROM %s WHERE %s)', e.ccols, e.pcols, e.parent,
                      CASE WHEN e.parent = 'public.conversation_sessions'::regclass THEN format('id = %L::uuid', s)
                           ELSE format('session_id = %L::uuid', s) END));
    END LOOP;
  END IF;

  PERFORM pg_catalog.set_config('cognition.replay_reach', '', true);
  RETURN v_n;
END$$;

-- Whether a DELETE is the conversation's reach: its own setting, inside an erasure run, under the Personal erasure gate.
CREATE FUNCTION cognition_private.replay_reach_authorized_v1() RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT pg_catalog.current_setting('cognition.replay_reach', true) = pg_catalog.txid_current()::text
     AND pg_catalog.current_setting('cognition.erasure', true) = pg_catalog.txid_current()::text
     AND personal_data_private.personal_erasure_authorized_v1()
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. THE WRITE FENCE FOR A LATE REPLAY (header 4)
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION cognition_private.refuse_barred_replay_source_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_owner uuid;
BEGIN
  IF NEW.personal_session_id IS NOT NULL THEN
    v_owner := coalesce(NEW.personal_owner_user_id,
                        (SELECT c.user_id FROM public.conversation_sessions c WHERE c.id = NEW.personal_session_id));
    IF v_owner IS NOT NULL THEN
      -- Under the person's lock SHARED: serialised with the deletion command, which holds it exclusively.
      PERFORM pg_catalog.pg_advisory_xact_lock_shared(cognition_private.person_lock_key_v1(v_owner));
      IF cognition_private.subject_barred_v1(v_owner, 'SESSION', NEW.personal_session_id) THEN
        RAISE EXCEPTION 'REPLAY_NOT_AVAILABLE' USING ERRCODE = 'P0002';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END$$;
CREATE TRIGGER replay_source_manifest_versions_isr_fence BEFORE INSERT ON public.replay_source_manifest_versions
  FOR EACH ROW EXECUTE FUNCTION cognition_private.refuse_barred_replay_source_v1();

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. THE COUNTED EDITS OF LIVE DEFINITIONS (every earlier edit left byte-identical)
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION pg_temp.isr01_0249_edit(p_function regprocedure, p_edits jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.pg_get_functiondef(p_function);
  v_edit jsonb;
  v_found integer;
BEGIN
  FOR v_edit IN SELECT e FROM jsonb_array_elements(p_edits) e LOOP
    v_found := (length(v_def) - length(replace(v_def, v_edit ->> 'from', ''))) / length(v_edit ->> 'from');
    IF v_found <> (v_edit ->> 'count')::integer THEN
      RAISE EXCEPTION 'ISR-01 0246: % carries % occurrence(s) of a declared edit, expected %', p_function, v_found, v_edit ->> 'count';
    END IF;
    v_def := replace(v_def, v_edit ->> 'from', v_edit ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

-- 6a. erasure_step_v1: step 0 withdraws the versions showing the closure (after 0243's vectors, before anything is erased);
--     step 10 runs the conversation's reach before the evidence (the reach's count is kept).
SELECT pg_temp.isr01_0249_edit('cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)', jsonb_build_array(
  jsonb_build_object('count', 1, 'from', $e$    n := n + cognition_private.erase_knowledge_embeddings_v1(p_run);
$e$, 'to', $e$    n := n + cognition_private.erase_knowledge_embeddings_v1(p_run);
    -- ISR-01 (0246): §4.6 step 8 - the Replay versions showing the closure are withdrawn, before anything is erased.
    n := n + cognition_private.erasure_withdraw_replays_v1(p_run);
$e$),
  jsonb_build_object('count', 1, 'from', $e$    IF coalesce(cardinality(p_run.residue_classes), 0) = 0 THEN
      n := cognition_private.erase_where_v1('public.post_response_intelligence_executions',$e$,
    'to', $e$    -- ISR-01 (0246): §4.4 row 2 - the conversation's recordings and Replays first (the reach), then its evidence.
    n := cognition_private.erase_session_replays_and_voice_v1(p_run);
    IF coalesce(cardinality(p_run.residue_classes), 0) = 0 THEN
      n := n + cognition_private.erase_where_v1('public.post_response_intelligence_executions',$e$)));

-- 6b. session_evidence_residue_v1: VOICE and REPLAY are residue only where the reach may not delete (header 2); PUBLIC
--     also covers a published or shared Replay of the conversation.
SELECT pg_temp.isr01_0249_edit('cognition_private.session_evidence_residue_v1(uuid,uuid)', jsonb_build_array(
  jsonb_build_object('count', 1, 'from', $e$      CASE WHEN EXISTS (SELECT 1 FROM voice_private.recordings r WHERE r.user_id = p_user AND r.session_id = p_session)
             OR EXISTS (SELECT 1 FROM public.conversation_turn_voice_sources v WHERE v.user_id = p_user AND v.session_id = p_session)
             OR EXISTS (SELECT 1 FROM voice_private.note_transcriptions n WHERE n.session_id = p_session)
           THEN 'VOICE' END,$e$,
    'to', $e$      -- ISR-01 (0246): the conversation's reach deletes its recordings; only a live call holds its evidence.
      CASE WHEN cognition_private.session_voice_in_flight_v1(p_user, p_session)
           THEN 'VOICE' END,$e$),
  jsonb_build_object('count', 1, 'from', $e$      CASE WHEN EXISTS (SELECT 1 FROM public.replay_source_manifest_versions m WHERE m.personal_session_id = p_session)
             OR EXISTS (SELECT 1 FROM public.replay_source_manifest_items i WHERE i.personal_session_id = p_session)
           THEN 'REPLAY' END,$e$,
    'to', $e$      -- ISR-01 (0246): the conversation's reach deletes its Replays; a reconciled or cross-world one stays.
      CASE WHEN EXISTS (SELECT 1 FROM cognition_private.session_replays_v1(p_user, p_session) x WHERE x.hold = 'REPLAY')
           THEN 'REPLAY' END,$e$),
  jsonb_build_object('count', 1, 'from', $e$                          ON u.id = p.personal_conversation_unit_id WHERE u.session_id = p_session)
           THEN 'PUBLIC' END$e$,
    'to', $e$                          ON u.id = p.personal_conversation_unit_id WHERE u.session_id = p_session)
             OR EXISTS (SELECT 1 FROM cognition_private.session_replays_v1(p_user, p_session) x WHERE x.hold = 'PUBLIC')
           THEN 'PUBLIC' END$e$)));

-- 6c. derive_replay_version_current_availability_v1: a withheld version is not current (every version reader; header 3).
SELECT pg_temp.isr01_0249_edit('public.derive_replay_version_current_availability_v1(uuid,uuid)', jsonb_build_array(
  jsonb_build_object('count', 1, 'from', $e$    RAISE EXCEPTION 'REPLAY_NOT_AVAILABLE' USING ERRCODE='P0002';
  END IF;
$e$, 'to', $e$    RAISE EXCEPTION 'REPLAY_NOT_AVAILABLE' USING ERRCODE='P0002';
  END IF;
  -- ISR-01 (0246): a version the person's deletion withdrew, or of a conversation the person deleted, is not current
  -- (§4.6 step 8; the marks and withdrawals at read time).
  IF cognition_private.replay_version_withheld_v1(version.id) THEN
    RETURN QUERY SELECT 'NOT_CURRENT'::text, 'SOURCE_UNAVAILABLE'::text;
    RETURN;
  END IF;
$e$)));

-- 6d. read_my_replay_v1: a Replay of a deleted conversation is not read.
SELECT pg_temp.isr01_0249_edit('replay_private.read_my_replay_v1(uuid)', jsonb_build_array(
  jsonb_build_object('count', 1, 'from', $e$  IF NOT FOUND THEN
    RETURN;
  END IF;
  SELECT r.created_at INTO v_created$e$, 'to', $e$  IF NOT FOUND THEN
    RETURN;
  END IF;
  -- ISR-01 (0246): a Replay of a conversation the person deleted is not read (the marks at read time).
  IF cognition_private.replay_of_barred_conversation_v1(p_replay_id) THEN
    RETURN;
  END IF;
  SELECT r.created_at INTO v_created$e$)));

-- 6e. list_my_conversation_replays_v1: a deleted conversation lists no Replay.
SELECT pg_temp.isr01_0249_edit('replay_private.list_my_conversation_replays_v1(uuid)', jsonb_build_array(
  jsonb_build_object('count', 1, 'from', $e$     WHERE r.created_by_user_id = v_user AND m.source_class = 'MY_WORLD' AND m.personal_session_id = p_session_id
$e$, 'to', $e$     WHERE r.created_by_user_id = v_user AND m.source_class = 'MY_WORLD' AND m.personal_session_id = p_session_id
       -- ISR-01 (0246): a conversation the person deleted lists no Replay (the marks at read time).
       AND NOT cognition_private.subject_barred_v1(v_user, 'SESSION', p_session_id)
$e$)));

-- 6f. recording_readable_v1: a recording of a deleted conversation is not readable (every recording reader).
SELECT pg_temp.isr01_0249_edit('voice_private.recording_readable_v1(uuid,uuid)', jsonb_build_array(
  jsonb_build_object('count', 1, 'from', $e$       AND clock_timestamp() < r.retention_expires_at
$e$, 'to', $e$       AND clock_timestamp() < r.retention_expires_at
       -- ISR-01 (0246): not of a conversation the person deleted (the marks at read time).
       AND NOT cognition_private.subject_barred_v1(r.user_id, 'SESSION', r.session_id)
$e$)));

-- 6g. public_media_publication_stands_v1: the publication of a withheld version does not stand.
SELECT pg_temp.isr01_0249_edit('voice_private.public_media_publication_stands_v1(uuid)', jsonb_build_array(
  jsonb_build_object('count', 1, 'from', $e$                      WHERE s.effective_state <> 'EFFECTIVE')$e$,
    'to', $e$                      WHERE s.effective_state <> 'EFFECTIVE')
     -- ISR-01 (0246): not of a version the person's deletion withdrew, nor of a deleted conversation.
     AND NOT cognition_private.replay_package_withheld_v1(p_package_id)$e$)));

-- 6h. The four Replay guards admit the conversation's reach (before their account-erasure exemption, left as it was).
SELECT pg_temp.isr01_0249_edit('public.reject_replay_component_mutation_v1()', jsonb_build_array(
  jsonb_build_object('count', 1, 'from', $e$  IF TG_OP = 'DELETE' THEN
    IF pg_catalog.current_setting($e$, 'to', $e$  IF TG_OP = 'DELETE' THEN
    -- ISR-01 (0246): the conversation's reach of a person's deletion (the reach's own setting checked first).
    IF pg_catalog.current_setting('cognition.replay_reach', true) = pg_catalog.txid_current()::text THEN
      IF cognition_private.replay_reach_authorized_v1() THEN RETURN OLD; END IF;
    END IF;
    IF pg_catalog.current_setting($e$)));
SELECT pg_temp.isr01_0249_edit('public.reject_replay_version_component_mutation_v1()', jsonb_build_array(
  jsonb_build_object('count', 1, 'from', $e$  IF TG_OP = 'DELETE' THEN
    IF pg_catalog.current_setting($e$, 'to', $e$  IF TG_OP = 'DELETE' THEN
    -- ISR-01 (0246): the conversation's reach of a person's deletion (the reach's own setting checked first).
    IF pg_catalog.current_setting('cognition.replay_reach', true) = pg_catalog.txid_current()::text THEN
      IF cognition_private.replay_reach_authorized_v1() THEN RETURN OLD; END IF;
    END IF;
    IF pg_catalog.current_setting($e$)));
SELECT pg_temp.isr01_0249_edit('public.reject_replay_distribution_mutation_v1()', jsonb_build_array(
  jsonb_build_object('count', 1, 'from', $e$  IF TG_OP = 'DELETE' THEN
    IF pg_catalog.current_setting($e$, 'to', $e$  IF TG_OP = 'DELETE' THEN
    -- ISR-01 (0246): the conversation's reach of a person's deletion (the reach's own setting checked first).
    IF pg_catalog.current_setting('cognition.replay_reach', true) = pg_catalog.txid_current()::text THEN
      IF cognition_private.replay_reach_authorized_v1() THEN RETURN OLD; END IF;
    END IF;
    IF pg_catalog.current_setting($e$)));
SELECT pg_temp.isr01_0249_edit('replay_private.reject_personal_replay_launch_evidence_mutation_v1()', jsonb_build_array(
  jsonb_build_object('count', 1, 'from', $e$  IF TG_OP = 'DELETE' THEN
    IF pg_catalog.current_setting($e$, 'to', $e$  IF TG_OP = 'DELETE' THEN
    -- ISR-01 (0246): the conversation's reach of a person's deletion (the reach's own setting checked first).
    IF pg_catalog.current_setting('cognition.replay_reach', true) = pg_catalog.txid_current()::text THEN
      IF cognition_private.replay_reach_authorized_v1() THEN RETURN OLD; END IF;
    END IF;
    IF pg_catalog.current_setting($e$)));

-- 6i. The voice module's deletion predicate (every voice guard) admits the conversation's reach likewise.
SELECT pg_temp.isr01_0249_edit('voice_private.account_erasure_delete_v1()', jsonb_build_array(
  jsonb_build_object('count', 1, 'from', $e$BEGIN
  RETURN pg_catalog.current_setting($e$, 'to', $e$BEGIN
  -- ISR-01 (0246): the conversation's reach of a person's deletion (the reach's own setting checked first).
  IF pg_catalog.current_setting('cognition.replay_reach', true) = pg_catalog.txid_current()::text THEN
    IF cognition_private.replay_reach_authorized_v1() THEN RETURN true; END IF;
  END IF;
  RETURN pg_catalog.current_setting($e$)));

DROP FUNCTION pg_temp.isr01_0249_edit(regprocedure, jsonb);

-- ---------------------------------------------------------------------------------------------------------------------
-- 7. PRIVILEGES AND ERASURE COVERAGE
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  fn text;
BEGIN
  ALTER TABLE cognition_private.replay_version_withdrawals ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON cognition_private.replay_version_withdrawals FROM PUBLIC;
  FOR fn IN SELECT p.oid::regprocedure::text FROM pg_proc p WHERE p.pronamespace = 'cognition_private'::regnamespace LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
  END LOOP;
END$$;

INSERT INTO account_erasure_private.coverage_registry (relation, coverage) VALUES
    ('cognition_private.replay_version_withdrawals', 'ACCOUNT_CASCADE');

-- ---------------------------------------------------------------------------------------------------------------------
-- 8. DEPLOY GUARD
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class c WHERE c.relnamespace = 'cognition_private'::regnamespace AND c.relkind = 'r'
              AND (NOT c.relrowsecurity OR pg_get_userbyid(c.relowner) <> 'postgres')) THEN
    RAISE EXCEPTION 'ISR-01 0246: a cognition table is not default-deny';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_class c
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND c.relnamespace = 'cognition_private'::regnamespace
                AND c.relkind = 'r' AND has_table_privilege(r.rolname, c.oid, 'SELECT,INSERT,UPDATE,DELETE')) THEN
    RAISE EXCEPTION 'ISR-01 0246: an application role holds a direct privilege on a cognition table';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_proc p
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND p.pronamespace = 'cognition_private'::regnamespace
                AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR-01 0246: an application role executes a cognition_private internal';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_constraint c WHERE c.contype = 'f' AND c.confrelid = 'public.users'::regclass
               AND c.conrelid::regclass::text NOT IN (SELECT g.relation FROM account_erasure_private.coverage_registry g)) THEN
    RAISE EXCEPTION 'ISR-01 0246: a relation referencing the account is unregistered';
  END IF;
  -- Every earlier counted edit of the erasure is still in place, and 0246's are.
  IF NOT (SELECT bool_and(p.prosrc LIKE '%cognition_private.erasure_understanding_revisions_v1(%'
                      AND p.prosrc LIKE '%cognition_private.erasure_episode_sessions_v1(%'
                      AND p.prosrc LIKE '%cognition_private.erasure_hearing_sessions_v1(%'
                      AND p.prosrc LIKE '%cognition_private.erasure_evidence_items_v1(%'
                      AND (p.prosrc LIKE '%cognition_private.erase_knowledge_embeddings_v1(%'
                           OR p.prosrc LIKE '%cognition_private.erasure_embedding_targeted_v1(%')) FROM pg_proc p
           WHERE p.oid IN ('cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)'::regprocedure,
                           'cognition_private.erasure_remaining_v1(cognition_private.erasure_runs)'::regprocedure)) THEN
    RAISE EXCEPTION 'ISR-01 0246: an earlier counted edit of the 0237 erasure (0238 / 0239 / 0240 / 0242 / 0243) is missing';
  END IF;
  IF (SELECT count(*) FROM pg_proc p WHERE p.prosrc LIKE '%ISR-01 (0246)%' AND p.oid IN (
        'cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)'::regprocedure,
        'cognition_private.session_evidence_residue_v1(uuid,uuid)'::regprocedure,
        'public.derive_replay_version_current_availability_v1(uuid,uuid)'::regprocedure,
        'replay_private.read_my_replay_v1(uuid)'::regprocedure,
        'replay_private.list_my_conversation_replays_v1(uuid)'::regprocedure,
        'voice_private.recording_readable_v1(uuid,uuid)'::regprocedure,
        'voice_private.public_media_publication_stands_v1(uuid)'::regprocedure,
        'public.reject_replay_component_mutation_v1()'::regprocedure,
        'public.reject_replay_version_component_mutation_v1()'::regprocedure,
        'public.reject_replay_distribution_mutation_v1()'::regprocedure,
        'replay_private.reject_personal_replay_launch_evidence_mutation_v1()'::regprocedure,
        'voice_private.account_erasure_delete_v1()'::regprocedure)) <> 12 THEN
    RAISE EXCEPTION 'ISR-01 0246: a counted edit is not in place';
  END IF;
  IF (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)'::regprocedure)
       NOT LIKE '%erasure_withdraw_replays_v1(p_run)%erase_session_replays_and_voice_v1(p_run)%' THEN
    RAISE EXCEPTION 'ISR-01 0246: the erasure does not withdraw (step 0) and reach (step 10) in order';
  END IF;
  IF (SELECT count(*) FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgenabled = 'O' AND (
        (t.tgrelid = 'cognition_private.suppression_marks'::regclass AND t.tgfoid = 'cognition_private.withdraw_replays_on_mark_v1()'::regprocedure)
     OR (t.tgrelid = 'public.replay_source_manifest_versions'::regclass AND t.tgfoid = 'cognition_private.refuse_barred_replay_source_v1()'::regprocedure))) <> 2 THEN
    RAISE EXCEPTION 'ISR-01 0246: the withdrawal at the command or the late-Replay fence is not installed';
  END IF;
END$$;
