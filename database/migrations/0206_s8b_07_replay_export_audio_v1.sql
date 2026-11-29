-- S8B-07 CP2-A.2 CP-β.3 — the server's video-grade audio for a private Replay export, under the Product Owner's direction
-- "CP-β CONTINUATION / Q-1 – Q-5" (2026-11-29; Q-1 48 kHz server-side, Q-2 AAC-LC 96 kb/s mono muxed on the phone without
-- re-encoding) and the CP-α decisions D-2 / D-3 / D-4 / D-10 (record §22.1, §22.4, §22.5). Not hosted: every voice gate
-- stays DISABLED, REPLAY_AUDIO_DISTRIBUTION with them, and the I-06C package stays fail-closed in production, so no
-- export audio can be requested anywhere but in a disposable proof database (QAN-BL-PRIV-06 is unchanged).
--
-- ## What is added
--
--   A. A third transient owner kind, REPLAY_EXPORT (§22.4: a playback artifact is never a render input, so the video's
--      audio has its own kind). Its subject is a DOWNLOAD / SHARE_EXTERNALLY I-06C distribution package version; its
--      replay_version_id is the package's own version. It is readable only while ALL of these hold, and every existing
--      read, heartbeat, completion, status check and stream re-check of 0196 asks it again:
--        - the package is the creator's own, for DOWNLOAD or SHARE_EXTERNALLY, and AUTHORIZED_FOR_DELIVERY (I-06C);
--        - its version was FINALIZED (PREVIEW_READY is refused) and is V2 (a source window binding exists);
--        - the version is still CURRENT (the one I-06D derivation, which consults the recordings' readability);
--        - the REPLAY_AUDIO_DISTRIBUTION voice gate is open (seeded DISABLED; no migration opens it).
--   B. voice_private.export_audio_layouts: the export's presentation, once per package and immutable — each run's
--      start on the presentation clock and the ends of the parts the audio is split into. It holds numbers only (no key,
--      text or recording).
--   C. The layout is the phone's own presentation clock, rebuilt from the same plan rows (`replayPresentationClock`):
--      in entry order, a TEXT item for its declared reading pace (the phone states each, within the V1 bounds
--      [3500, 12000] ms, and no text ever reaches the server for it), the boundary pause before every later run
--      (SAME_RECORDING ≤ 3000 ms real, otherwise 1500 ms; CROSS_RECORDING 1500 ms), and each run's file length (the
--      0196 rule). The pauses and the reading time are MATERIALIZED as silence in the file, so the phone muxes it as it
--      is (§22.5).
--   D. AR-07 (split, not refuse; no duration cap): the audio is one file per PART of at most 20 minutes, so a part stays
--      inside the 0196 byte bound (25 MiB; 20 min at 96 kb/s is 14.4 MB) and the D-06.5 wall cap. A cut is a point of
--      the 64 ms grid (3 × 1024 samples at 48 kHz, so every AAC unit of one part abuts the next part's) inside silence
--      (a reading pause, a boundary pause or a held span, with 64 ms of silence on each side), the latest one within
--      the 20 minutes; only a stretch of 20 minutes with no such silence is cut on the grid alone. That cut never fails
--      the export and never loses, repeats or inserts a sample: the parts end to end are the presentation exactly, and
--      the encoders' overlap at every cut (F) keeps a cut through sound inaudible.
--   E. public.server_request_transient_export_audio_v1: validates the package and the paces, records the layout (a
--      different layout for the same package is refused), then asks the ONE request path of 0196 for the set, so the
--      ledger, the live-call refusal (RT-1, INFRA-07-04), the backpressure, the generations, the 58-minute cap and the
--      erasure ledger are the same code. It inserts no artifact itself: 0196's request stays the only writer.
--   F. public.server_read_transient_export_job_v1: a part's inputs under a live lease and a readable source — the part
--      and the presentation's end, every run that reaches into the part's ENCODED span (the part, 86 ms before it and
--      22 ms after it: the encoders' overlap at a cut, so a cut through sound is never heard; the PO's acceptance of
--      CP-β.3, 2026-11-29) with its presentation start, those runs' plan rows, and only their STORED segments that
--      intersect a selected track's AUDIBLE span (C-B4, as playback).
--
-- ## What 0196 functions are replaced (CREATE OR REPLACE, the same signatures; every LISTENING and REPLAY_PLAYBACK path
--    is kept as it was, byte for byte where nothing changes)
--
--   voice_private.transient_source_readable_v1     + the REPLAY_EXPORT rule (A)
--   voice_private.transient_unavailable_reason_v1  + the export's package resolves to its version's recordings
--   public.server_request_transient_media_v1       + the REPLAY_EXPORT kind, its parts from the layout (B)
--   public.server_read_transient_media_job_v1      + a REPLAY_EXPORT job answers its JOB row only; its inputs are F's
--
-- The two kind CHECKs are widened by one value. The completion's inline source lock already locks a version's recordings
-- by replay_version_id, which an export row carries.
--
-- ## What is deliberately NOT here
--
--   No gate is opened, no I-06C function is changed, no public replay* relation (the Replay census stays 36) and no
--   public function named replay; no advisory or table lock (the admission lock stays the request's alone); no dynamic
--   SQL; no route, copy or delivery (CP2-B). The video itself is made on the owner's phone (record §22.10).

BEGIN;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE KIND (A).
-- ---------------------------------------------------------------------------------------------------------------------
ALTER TABLE voice_private.transient_media_artifacts DROP CONSTRAINT transient_media_artifacts_kind_check;
ALTER TABLE voice_private.transient_media_artifacts ADD CONSTRAINT transient_media_artifacts_kind_check CHECK (
        (owner_kind = 'LISTENING' AND recording_id IS NOT NULL AND replay_version_id IS NULL
            AND subject_id = recording_id AND run_ordinal = 0)
     OR (owner_kind = 'REPLAY_PLAYBACK' AND recording_id IS NULL AND replay_version_id IS NOT NULL
            AND subject_id = replay_version_id AND run_ordinal >= 1)
     OR (owner_kind = 'REPLAY_EXPORT' AND recording_id IS NULL AND replay_version_id IS NOT NULL
            AND subject_id <> replay_version_id AND run_ordinal >= 1));
ALTER TABLE voice_private.transient_media_requests DROP CONSTRAINT transient_media_requests_kind_check;
ALTER TABLE voice_private.transient_media_requests ADD CONSTRAINT transient_media_requests_kind_check
    CHECK (owner_kind IN ('LISTENING', 'REPLAY_PLAYBACK', 'REPLAY_EXPORT'));

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. THE LAYOUT (B). Once per package; never updated.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE voice_private.export_audio_layouts (
    user_id uuid NOT NULL,
    package_id uuid NOT NULL,
    replay_version_id uuid NOT NULL,
    text_pace_ms integer[] NOT NULL,
    run_offsets_ms bigint[] NOT NULL,
    part_ends_ms bigint[] NOT NULL,
    layout_digest text NOT NULL,
    created_at timestamptz NOT NULL,
    CONSTRAINT export_audio_layouts_pk PRIMARY KEY (user_id, package_id),
    CONSTRAINT export_audio_layouts_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE,
    CONSTRAINT export_audio_layouts_shape_check CHECK (
        cardinality(run_offsets_ms) >= 1 AND cardinality(part_ends_ms) BETWEEN 1 AND 1000
        AND array_position(run_offsets_ms, NULL) IS NULL AND array_position(part_ends_ms, NULL) IS NULL
        AND array_position(text_pace_ms, NULL) IS NULL),
    CONSTRAINT export_audio_layouts_digest_check CHECK (layout_digest ~ '^sha256:[0-9a-f]{64}$')
);

CREATE FUNCTION voice_private.guard_export_audio_layout_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'TRANSIENT_MEDIA_IMMUTABLE' USING ERRCODE = '42501';
END$$;
CREATE TRIGGER export_audio_layouts_guard BEFORE UPDATE ON voice_private.export_audio_layouts
    FOR EACH ROW EXECUTE FUNCTION voice_private.guard_export_audio_layout_v1();

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. READABILITY (A), replaced: the REPLAY_EXPORT rule first; LISTENING and REPLAY_PLAYBACK as 0196 wrote them.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION voice_private.transient_source_readable_v1(p_user_id uuid, p_owner_kind text, p_subject_id uuid)
RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_replay uuid;
  v_availability text;
  v_version uuid;
BEGIN
  IF p_owner_kind = 'REPLAY_EXPORT' THEN
    -- The package (I-06C): the creator's own, for a download or an external share, authorized for delivery; its version
    -- FINALIZED and V2; then the voice gate. Any miss is false, with nothing to say why (no oracle).
    SELECT p.replay_id, p.replay_version_id INTO v_replay, v_version
      FROM public.replay_distribution_package_versions p
      JOIN public.replays r ON r.id = p.replay_id AND r.created_by_user_id = p_user_id
      JOIN public.replay_distribution_authorizations z
        ON z.distribution_package_version_id = p.id AND z.distribution_state = 'AUTHORIZED_FOR_DELIVERY'
      JOIN public.replay_version_finalizations f ON f.replay_version_id = p.replay_version_id AND f.replay_id = p.replay_id
      JOIN public.replay_versions v ON v.id = p.replay_version_id AND v.replay_id = p.replay_id
      JOIN public.replay_render_contract_versions c
        ON c.id = v.render_contract_version_id AND c.source_window_binding_digest IS NOT NULL
     WHERE p.id = p_subject_id AND p.destination_action IN ('DOWNLOAD', 'SHARE_EXTERNALLY');
    IF NOT FOUND OR NOT voice_private.capability_enabled_v1('REPLAY_AUDIO_DISTRIBUTION') THEN
      RETURN false;
    END IF;
    SELECT a.availability_state INTO v_availability
      FROM public.derive_replay_version_current_availability_v1(v_replay, v_version) a;
    RETURN v_availability IS NOT DISTINCT FROM 'CURRENT';
  END IF;
  IF p_owner_kind = 'LISTENING' THEN
    RETURN EXISTS (SELECT 1 FROM voice_private.recordings r
                    WHERE r.id = p_subject_id AND r.user_id = p_user_id AND r.recording_kind = 'LIVE_CALL')
       AND voice_private.recording_readable_v1(p_user_id, p_subject_id);
  END IF;
  SELECT v.replay_id INTO v_replay FROM public.replay_versions v JOIN public.replays r ON r.id = v.replay_id
   WHERE v.id = p_subject_id AND r.created_by_user_id = p_user_id;
  IF NOT FOUND THEN
    RETURN false;
  END IF;
  SELECT a.availability_state INTO v_availability
    FROM public.derive_replay_version_current_availability_v1(v_replay, p_subject_id) a;
  RETURN v_availability IS NOT DISTINCT FROM 'CURRENT';
END$$;

-- The proven reason, replaced: an export's package is resolved to its version, whose recordings are judged as playback's.
-- A closed gate or an unauthorized package is no recording's cause: NULL, as any other unproven cause.
CREATE OR REPLACE FUNCTION voice_private.transient_unavailable_reason_v1(p_user_id uuid, p_owner_kind text, p_subject_id uuid)
RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH src AS (
    SELECT r.id, r.recording_state, r.deleted_reason, r.retention_expires_at
      FROM voice_private.recordings r
     WHERE p_owner_kind = 'LISTENING' AND r.id = p_subject_id AND r.user_id = p_user_id
    UNION ALL
    SELECT r.id, r.recording_state, r.deleted_reason, r.retention_expires_at
      FROM public.replay_versions v
      JOIN public.replays rp ON rp.id = v.replay_id AND rp.created_by_user_id = p_user_id
      JOIN public.replay_source_manifest_items i ON i.manifest_version_id = v.source_manifest_version_id
      LEFT JOIN public.conversation_units cu ON cu.id = i.personal_conversation_unit_id
      LEFT JOIN public.conversation_turn_voice_sources vs ON vs.turn_id = cu.source_turn_id
      LEFT JOIN voice_private.recordings r ON r.id = vs.recording_id
     WHERE i.original_medium = 'ORIGINAL_AUDIO'
       AND ((p_owner_kind = 'REPLAY_PLAYBACK' AND v.id = p_subject_id)
         OR (p_owner_kind = 'REPLAY_EXPORT'
             AND v.id = (SELECT p.replay_version_id FROM public.replay_distribution_package_versions p WHERE p.id = p_subject_id)))
  ), gone AS (
    SELECT CASE WHEN s.id IS NULL THEN 'UNKNOWN'
                WHEN s.recording_state = 'EXPIRED'
                  OR (s.recording_state IN ('STORED', 'RECORDING') AND clock_timestamp() >= s.retention_expires_at) THEN 'EXPIRED'
                WHEN s.recording_state = 'DELETED' AND s.deleted_reason = 'OWNER' THEN 'DELETED'
                ELSE 'UNKNOWN' END AS cause
      FROM src s
     WHERE s.id IS NULL OR NOT voice_private.recording_readable_v1(p_user_id, s.id)
  )
  SELECT CASE WHEN count(*) = 0 THEN NULL
              WHEN bool_and(g.cause = 'EXPIRED') THEN 'EXPIRED'
              WHEN bool_and(g.cause = 'DELETED') THEN 'DELETED' END
    FROM gone g;
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. THE LAYOUT RULE (C, D). One read of the plan; every number a sum of the plan's own lengths and the stated paces.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION voice_private.transient_export_layout_v1(p_user_id uuid, p_replay_version_id uuid, p_text_pace_ms integer[])
RETURNS TABLE (run_offsets_ms bigint[], part_ends_ms bigint[])
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  -- 20 minutes per part (AR-07); the 64 ms grid (3 AAC units of 1024 samples at 48 kHz); the V1 reading-pace bounds.
  c_part_max bigint := 1200000;
  c_grid bigint := 64;
  c_pace_min integer := 3500;
  c_pace_max integer := 12000;
  v_kind text[];
  v_entry integer[];
  v_a bigint[];
  v_b bigint[];
  v_elapsed bigint[];
  v_boundary text[];
  v_cursor bigint := 0;
  v_texts integer := 0;
  v_runs integer := 0;
  v_pending boolean := false;
  v_pending_kind text;
  v_pending_elapsed bigint;
  v_pause bigint;
  v_run_entry integer;
  v_run_start bigint;
  v_removed bigint;
  v_held bigint;
  v_at bigint;
  v_offsets bigint[] := '{}';
  v_quiet_from bigint[] := '{}';
  v_quiet_to bigint[] := '{}';
  v_ends bigint[] := '{}';
  v_start bigint := 0;
  v_cut bigint;
  v_g bigint;
  i integer;
  j integer;
BEGIN
  IF p_text_pace_ms IS NULL OR array_position(p_text_pace_ms, NULL) IS NOT NULL
     OR EXISTS (SELECT 1 FROM unnest(p_text_pace_ms) x WHERE x < c_pace_min OR x > c_pace_max) THEN
    RAISE EXCEPTION 'TRANSIENT_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT array_agg(p.row_kind ORDER BY p.entry_ordinal, p.row_kind <> 'RUN', p.clock_start_ms),
         array_agg(p.entry_ordinal ORDER BY p.entry_ordinal, p.row_kind <> 'RUN', p.clock_start_ms),
         array_agg(p.clock_start_ms ORDER BY p.entry_ordinal, p.row_kind <> 'RUN', p.clock_start_ms),
         array_agg(p.clock_end_ms ORDER BY p.entry_ordinal, p.row_kind <> 'RUN', p.clock_start_ms),
         array_agg(p.elapsed_ms ORDER BY p.entry_ordinal, p.row_kind <> 'RUN', p.clock_start_ms),
         array_agg(p.boundary_kind ORDER BY p.entry_ordinal, p.row_kind <> 'RUN', p.clock_start_ms)
    INTO v_kind, v_entry, v_a, v_b, v_elapsed, v_boundary
    FROM public.resolve_replay_version_audio_plan_v1(p_user_id, p_replay_version_id) p
   WHERE p.row_kind IN ('RUN', 'TEXT', 'BOUNDARY', 'HELD');
  IF v_kind IS NULL THEN
    RAISE EXCEPTION 'TRANSIENT_NOT_AVAILABLE' USING ERRCODE = 'P0002';
  END IF;

  i := 1;
  WHILE i <= cardinality(v_kind) LOOP
    IF v_kind[i] = 'TEXT' THEN
      v_texts := v_texts + 1;
      IF v_texts > cardinality(p_text_pace_ms) THEN
        RAISE EXCEPTION 'TRANSIENT_REQUEST_INVALID' USING ERRCODE = '22023';
      END IF;
      v_quiet_from := v_quiet_from || v_cursor;
      v_cursor := v_cursor + p_text_pace_ms[v_texts];
      v_quiet_to := v_quiet_to || v_cursor;
      i := i + 1;
    ELSIF v_kind[i] = 'BOUNDARY' THEN
      IF v_pending OR v_runs = 0 THEN
        RAISE EXCEPTION 'TRANSIENT_NOT_AVAILABLE' USING ERRCODE = 'P0002';
      END IF;
      v_pending := true;
      v_pending_kind := v_boundary[i];
      v_pending_elapsed := v_elapsed[i];
      i := i + 1;
    ELSIF v_kind[i] = 'RUN' THEN
      v_runs := v_runs + 1;
      IF v_runs > 1 THEN
        -- The pause the phone's clock holds before a later run (`boundaryPauseMs`), wherever its text items fell.
        IF NOT v_pending THEN
          RAISE EXCEPTION 'TRANSIENT_NOT_AVAILABLE' USING ERRCODE = 'P0002';
        END IF;
        v_pause := CASE WHEN v_pending_kind = 'SAME_RECORDING' AND v_pending_elapsed IS NOT NULL AND v_pending_elapsed <= 3000
                        THEN v_pending_elapsed ELSE 1500 END;
        IF v_pending_kind NOT IN ('SAME_RECORDING', 'CROSS_RECORDING') OR v_pause < 0 THEN
          RAISE EXCEPTION 'TRANSIENT_NOT_AVAILABLE' USING ERRCODE = 'P0002';
        END IF;
        v_quiet_from := v_quiet_from || v_cursor;
        v_cursor := v_cursor + v_pause;
        v_quiet_to := v_quiet_to || v_cursor;
        v_pending := false;
      END IF;
      v_run_entry := v_entry[i];
      v_run_start := v_a[i];
      v_offsets := v_offsets || v_cursor;
      v_removed := 0;
      j := i + 1;
      -- The run's held spans, in clock order: each is silence at its presented place (≤ 3000 ms real, otherwise 1500 ms).
      WHILE j <= cardinality(v_kind) AND v_entry[j] = v_run_entry LOOP
        IF v_kind[j] = 'HELD' THEN
          v_held := v_b[j] - v_a[j];
          v_at := v_cursor + (v_a[j] - v_run_start) - v_removed;
          v_quiet_from := v_quiet_from || v_at;
          v_quiet_to := v_quiet_to || (v_at + CASE WHEN v_held > 3000 THEN 1500 ELSE v_held END);
          v_removed := v_removed + CASE WHEN v_held > 3000 THEN v_held - 1500 ELSE 0 END;
        END IF;
        j := j + 1;
      END LOOP;
      -- The run's file length: the 0196 rule (transient_plan_runs_v1), its clock span less what D-05.1 removes.
      v_cursor := v_cursor + (v_b[i] - v_run_start) - v_removed;
      i := j;
    ELSE
      i := i + 1;
    END IF;
  END LOOP;
  IF v_runs = 0 OR v_pending THEN
    RAISE EXCEPTION 'TRANSIENT_NOT_AVAILABLE' USING ERRCODE = 'P0002';
  END IF;
  IF v_texts <> cardinality(p_text_pace_ms) THEN
    RAISE EXCEPTION 'TRANSIENT_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;

  -- The parts: from each part's start, the latest grid point within 20 minutes that lies in silence with 64 ms of it
  -- on each side; only when no silence offers one, the grid point at 20 minutes.
  WHILE v_cursor - v_start > c_part_max LOOP
    v_cut := NULL;
    FOR j IN 1 .. coalesce(cardinality(v_quiet_from), 0) LOOP
      v_g := (least(v_quiet_to[j] - c_grid, v_start + c_part_max) / c_grid) * c_grid;
      IF v_g >= v_quiet_from[j] + c_grid AND v_g > v_start AND (v_cut IS NULL OR v_g > v_cut) THEN
        v_cut := v_g;
      END IF;
    END LOOP;
    v_cut := coalesce(v_cut, ((v_start + c_part_max) / c_grid) * c_grid);
    v_ends := v_ends || v_cut;
    v_start := v_cut;
  END LOOP;
  v_ends := v_ends || v_cursor;
  RETURN QUERY SELECT v_offsets, v_ends;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. THE REQUEST (§14.2 / §20), replaced: the REPLAY_EXPORT kind's parts come from its layout; every other line as 0196.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.server_request_transient_media_v1(p_user_id uuid, p_owner_kind text, p_subject_ref uuid,
                                                                    p_command_id uuid)
RETURNS TABLE (set_id uuid, artifact_id uuid, run_ordinal integer, generation integer, job_state text,
               failure_class text, expected_duration_ms bigint, duration_ms bigint, readable_for_ms bigint,
               reason text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_policy voice_private.transient_media_policy;
  v_subject uuid;
  v_set uuid := gen_random_uuid();
  v_known voice_private.transient_media_requests;
  v_inserted integer;
  v_now timestamptz;
  v_end timestamptz;
  v_live record;
  v_generation integer;
  v_expires timestamptz;
  v_runs integer[];
  v_recordings uuid[];
  v_expected bigint[];
  v_digests text[];
  v_binding text;
  v_version uuid;
  v_ends bigint[];
  v_layout text;
BEGIN
  IF p_user_id IS NULL OR p_subject_ref IS NULL OR p_command_id IS NULL OR p_owner_kind IS NULL
     OR p_owner_kind NOT IN ('LISTENING', 'REPLAY_PLAYBACK', 'REPLAY_EXPORT') THEN
    RAISE EXCEPTION 'TRANSIENT_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  -- The subject: a LISTENING request names the call; the subject is the person's own recording of it.
  IF p_owner_kind = 'LISTENING' THEN
    SELECT r.id INTO v_subject FROM voice_private.recordings r
     WHERE r.call_id = p_subject_ref AND r.user_id = p_user_id AND r.recording_kind = 'LIVE_CALL';
    IF NOT FOUND THEN
      RAISE EXCEPTION 'TRANSIENT_NOT_AVAILABLE' USING ERRCODE = 'P0002';
    END IF;
  ELSE
    v_subject := p_subject_ref;
  END IF;

  -- 1. The ledger first. A concurrent identical command waits on this row, then sees the conflict.
  INSERT INTO voice_private.transient_media_requests (user_id, command_id, owner_kind, subject_id, set_id, created_at)
  VALUES (p_user_id, p_command_id, p_owner_kind, v_subject, v_set, clock_timestamp())
  ON CONFLICT ON CONSTRAINT transient_media_requests_pk DO NOTHING;
  GET DIAGNOSTICS v_inserted = ROW_COUNT;

  -- 2. A known command: its own set in its current state, never anything new; another kind or subject is refused.
  IF v_inserted = 0 THEN
    SELECT q.* INTO v_known FROM voice_private.transient_media_requests q
     WHERE q.user_id = p_user_id AND q.command_id = p_command_id;
    IF v_known.owner_kind <> p_owner_kind OR v_known.subject_id <> v_subject THEN
      RAISE EXCEPTION 'COMMAND_REUSED' USING ERRCODE = 'P0001';
    END IF;
    RETURN QUERY SELECT * FROM voice_private.transient_set_rows_v1(p_user_id, v_known.set_id);
    RETURN;
  END IF;

  -- 3. A new command: ownership and readability now; no start during the person's live call (RT-1).
  IF NOT voice_private.transient_source_readable_v1(p_user_id, p_owner_kind, v_subject) THEN
    -- The proven reason rides in the refusal's DETAIL (EXPIRED | DELETED | empty), never in its message.
    RAISE EXCEPTION 'TRANSIENT_NOT_AVAILABLE' USING ERRCODE = 'P0002',
      DETAIL = coalesce(voice_private.transient_unavailable_reason_v1(p_user_id, p_owner_kind, v_subject), '');
  END IF;
  IF EXISTS (SELECT 1 FROM voice_private.calls c WHERE c.user_id = p_user_id AND c.state <> 'ENDED') THEN
    RAISE EXCEPTION 'LIVE_CALL_ACTIVE' USING ERRCODE = 'P0001';
  END IF;

  -- The plan of the set and the source's own end E.
  IF p_owner_kind = 'LISTENING' THEN
    SELECT ARRAY[0], ARRAY[r.id],
           ARRAY[greatest(voice_private.track_clock_end_v1(r.id, 'USER'), voice_private.track_clock_end_v1(r.id, 'QANDEEL'))],
           ARRAY['sha256:' || encode(sha256(convert_to(
             'LISTENING:' || r.id::text
             || '|O:' || coalesce((SELECT string_agg(o.track || ':' || o.segment_index || ':' || o.clock_start_ms || ':'
                                                     || o.clock_end_ms || ':' || o.byte_size, ','
                                                     ORDER BY o.track, o.segment_index)
                                     FROM voice_private.recording_objects o
                                    WHERE o.recording_id = r.id AND o.object_state = 'STORED'), '')
             || '|G:' || coalesce((SELECT string_agg(g.track || ':' || g.clock_start_ms || ':' || g.clock_end_ms || ':'
                                                     || g.gap_kind, ',' ORDER BY g.track, g.clock_start_ms)
                                     FROM voice_private.recording_gaps g WHERE g.recording_id = r.id), ''),
             'UTF8')), 'hex')],
           r.retention_expires_at
      INTO v_runs, v_recordings, v_expected, v_digests, v_end
      FROM voice_private.recordings r WHERE r.id = v_subject;
  ELSIF p_owner_kind = 'REPLAY_PLAYBACK' THEN
    SELECT c.source_window_binding_digest INTO v_binding
      FROM public.replay_versions v JOIN public.replay_render_contract_versions c ON c.id = v.render_contract_version_id
     WHERE v.id = v_subject;
    SELECT array_agg(p.run_ordinal ORDER BY p.run_ordinal), array_agg(p.recording_id ORDER BY p.run_ordinal),
           array_agg(p.expected_duration_ms ORDER BY p.run_ordinal),
           array_agg('sha256:' || encode(sha256(convert_to('REPLAY_PLAYBACK:' || v_subject::text || ':' || v_binding
                                                           || ':' || p.run_ordinal, 'UTF8')), 'hex') ORDER BY p.run_ordinal),
           min(rec.retention_expires_at)
      INTO v_runs, v_recordings, v_expected, v_digests, v_end
      FROM voice_private.transient_plan_runs_v1(p_user_id, v_subject) p
      LEFT JOIN voice_private.recordings rec ON rec.id = p.recording_id;
  ELSE
    -- REPLAY_EXPORT: one file per part of the package's layout (recorded by the export request); E is the earliest end
    -- of the version's recordings, as playback's.
    SELECT l.replay_version_id, l.part_ends_ms, l.layout_digest INTO v_version, v_ends, v_layout
      FROM voice_private.export_audio_layouts l WHERE l.user_id = p_user_id AND l.package_id = v_subject;
    -- No layout (a direct request of the kind, not through the export request): nothing to make.
    IF NOT FOUND THEN
      RAISE EXCEPTION 'TRANSIENT_NOT_AVAILABLE' USING ERRCODE = 'P0002';
    END IF;
    SELECT c.source_window_binding_digest INTO v_binding
      FROM public.replay_versions v JOIN public.replay_render_contract_versions c ON c.id = v.render_contract_version_id
     WHERE v.id = v_version;
    SELECT array_agg(n ORDER BY n), array_agg(v_ends[n] - coalesce(v_ends[n - 1], 0) ORDER BY n),
           array_agg('sha256:' || encode(sha256(convert_to('REPLAY_EXPORT:' || v_subject::text || ':' || v_version::text
                                                           || ':' || v_binding || ':' || v_layout || ':' || n, 'UTF8')), 'hex')
                     ORDER BY n)
      INTO v_runs, v_expected, v_digests
      FROM generate_subscripts(v_ends, 1) AS n;
    SELECT min(rec.retention_expires_at) INTO v_end
      FROM voice_private.transient_plan_runs_v1(p_user_id, v_version) p
      LEFT JOIN voice_private.recordings rec ON rec.id = p.recording_id;
  END IF;
  IF v_runs IS NULL OR cardinality(v_runs) = 0 OR v_binding IS NULL AND p_owner_kind <> 'LISTENING'
     OR EXISTS (SELECT 1 FROM unnest(v_expected) x WHERE x IS NULL OR x <= 0) THEN
    RAISE EXCEPTION 'TRANSIENT_NOT_AVAILABLE' USING ERRCODE = 'P0002';
  END IF;
  v_end := coalesce(v_end, 'infinity'::timestamptz);

  SELECT p.* INTO v_policy FROM voice_private.transient_media_policy p WHERE p.singleton;
  v_now := clock_timestamp();

  -- (a) This subject's past-cap rows leave the live states; their erasure is due at their cap.
  UPDATE voice_private.transient_media_artifacts a SET job_state = 'EXPIRED', terminal_at = v_now
   WHERE a.user_id = p_user_id AND a.owner_kind = p_owner_kind AND a.subject_id = v_subject
     AND a.job_state IN ('PENDING', 'RUNNING', 'READY') AND a.expires_at <= v_now;
  UPDATE voice_private.transient_media_erasures e SET due_at = least(e.due_at, a.expires_at)
    FROM voice_private.transient_media_artifacts a
   WHERE a.user_id = p_user_id AND a.owner_kind = p_owner_kind AND a.subject_id = v_subject
     AND a.job_state = 'EXPIRED' AND e.storage_key = a.storage_key AND e.erased_at IS NULL;

  -- G: the newest live generation of the subject.
  SELECT a.set_id, a.generation, a.expires_at INTO v_live FROM voice_private.transient_media_artifacts a
   WHERE a.user_id = p_user_id AND a.owner_kind = p_owner_kind AND a.subject_id = v_subject
     AND a.job_state IN ('PENDING', 'RUNNING', 'READY')
   ORDER BY a.generation DESC, a.created_at DESC LIMIT 1;

  -- (b) Reuse: G covers the source, or has at least L left.
  IF v_live.set_id IS NOT NULL
     AND (v_live.expires_at >= v_end OR v_live.expires_at - v_now >= make_interval(secs => v_policy.continuation_lead_seconds)) THEN
    UPDATE voice_private.transient_media_requests q SET set_id = v_live.set_id
     WHERE q.user_id = p_user_id AND q.command_id = p_command_id;
    RETURN QUERY SELECT * FROM voice_private.transient_set_rows_v1(p_user_id, v_live.set_id);
    RETURN;
  END IF;

  -- Backpressure (D-06.4): a set is one job; not a financial cap (P-7). Admission is serialized (found by V-24a): two
  -- requests that each counted 31 pending sets must not both add one, so the bounds hold under concurrency too.
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('qandeel.transient-admission.v1', 0));
  IF (SELECT count(DISTINCT a.set_id) FROM voice_private.transient_media_artifacts a
       WHERE a.user_id = p_user_id AND a.job_state IN ('PENDING', 'RUNNING')) >= v_policy.active_sets_per_user
     OR (SELECT count(DISTINCT a.set_id) FROM voice_private.transient_media_artifacts a
          WHERE a.job_state = 'PENDING') >= v_policy.pending_sets_max THEN
    RAISE EXCEPTION 'BUSY' USING ERRCODE = 'P0001';
  END IF;

  -- (c) / (d) A new set: generation G + 1, or 1; bounded by E. A concurrent winner's live set is used instead.
  v_generation := coalesce(v_live.generation + 1, 1);
  v_expires := least(v_now + interval '58 minutes', v_end);
  BEGIN
    INSERT INTO voice_private.transient_media_artifacts
        (user_id, owner_kind, recording_id, replay_version_id, set_id, subject_id, run_ordinal, generation, plan_digest,
         job_state, storage_key, expected_duration_ms, created_at, expires_at)
    SELECT p_user_id, p_owner_kind,
           CASE WHEN p_owner_kind = 'LISTENING' THEN v_subject END,
           CASE WHEN p_owner_kind = 'REPLAY_PLAYBACK' THEN v_subject WHEN p_owner_kind = 'REPLAY_EXPORT' THEN v_version END,
           v_set, v_subject, u.run_no, v_generation, u.digest, 'PENDING',
           'voice-transient/' || gen_random_uuid()::text, u.expected, v_now, v_expires
      FROM unnest(v_runs, v_expected, v_digests) AS u(run_no, expected, digest);
  EXCEPTION WHEN unique_violation THEN
    SELECT a.set_id, a.generation, a.expires_at INTO v_live FROM voice_private.transient_media_artifacts a
     WHERE a.user_id = p_user_id AND a.owner_kind = p_owner_kind AND a.subject_id = v_subject
       AND a.job_state IN ('PENDING', 'RUNNING', 'READY')
     ORDER BY a.generation DESC, a.created_at DESC LIMIT 1;
    IF v_live.set_id IS NULL THEN
      RAISE EXCEPTION 'BUSY' USING ERRCODE = 'P0001';
    END IF;
    UPDATE voice_private.transient_media_requests q SET set_id = v_live.set_id
     WHERE q.user_id = p_user_id AND q.command_id = p_command_id;
    RETURN QUERY SELECT * FROM voice_private.transient_set_rows_v1(p_user_id, v_live.set_id);
    RETURN;
  END;

  -- (e) Never more than two live generations of a subject: fail closed, nothing is kept.
  IF (SELECT count(DISTINCT a.generation) FROM voice_private.transient_media_artifacts a
       WHERE a.user_id = p_user_id AND a.owner_kind = p_owner_kind AND a.subject_id = v_subject
         AND a.job_state IN ('PENDING', 'RUNNING', 'READY')) > 2 THEN
    RAISE EXCEPTION 'TRANSIENT_GENERATION_LIMIT' USING ERRCODE = 'P0001';
  END IF;

  -- 4. Every new key enters the Replay erasure ledger now, before any byte exists, due at its cap.
  INSERT INTO voice_private.transient_media_erasures (storage_key, due_at)
  SELECT a.storage_key, a.expires_at FROM voice_private.transient_media_artifacts a WHERE a.set_id = v_set;

  RETURN QUERY SELECT * FROM voice_private.transient_set_rows_v1(p_user_id, v_set);
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. THE EXPORT REQUEST (E). The package first (the same refusal as the request's), then the paces and the layout, then
--    the one request path. A known package keeps its first layout: a different one is refused, never replaced.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.server_request_transient_export_audio_v1(p_user_id uuid, p_package_id uuid, p_command_id uuid,
                                                                p_text_pace_ms integer[])
RETURNS TABLE (set_id uuid, artifact_id uuid, run_ordinal integer, generation integer, job_state text,
               failure_class text, expected_duration_ms bigint, duration_ms bigint, readable_for_ms bigint,
               reason text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_version uuid;
  v_layout record;
  v_known voice_private.export_audio_layouts;
BEGIN
  IF p_user_id IS NULL OR p_package_id IS NULL OR p_command_id IS NULL OR p_text_pace_ms IS NULL
     OR cardinality(p_text_pace_ms) > 10000 THEN
    RAISE EXCEPTION 'TRANSIENT_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  IF NOT voice_private.transient_source_readable_v1(p_user_id, 'REPLAY_EXPORT', p_package_id) THEN
    RAISE EXCEPTION 'TRANSIENT_NOT_AVAILABLE' USING ERRCODE = 'P0002',
      DETAIL = coalesce(voice_private.transient_unavailable_reason_v1(p_user_id, 'REPLAY_EXPORT', p_package_id), '');
  END IF;
  SELECT p.replay_version_id INTO v_version FROM public.replay_distribution_package_versions p WHERE p.id = p_package_id;
  SELECT l.* INTO v_layout FROM voice_private.transient_export_layout_v1(p_user_id, v_version, p_text_pace_ms) l;
  INSERT INTO voice_private.export_audio_layouts (user_id, package_id, replay_version_id, text_pace_ms, run_offsets_ms,
                                                      part_ends_ms, layout_digest, created_at)
  VALUES (p_user_id, p_package_id, v_version, p_text_pace_ms, v_layout.run_offsets_ms, v_layout.part_ends_ms,
          'sha256:' || encode(sha256(convert_to(array_to_string(p_text_pace_ms, ',') || '|' || array_to_string(v_layout.run_offsets_ms, ',')
                                                || '|' || array_to_string(v_layout.part_ends_ms, ','), 'UTF8')), 'hex'),
          clock_timestamp())
  ON CONFLICT ON CONSTRAINT export_audio_layouts_pk DO NOTHING;
  SELECT l.* INTO v_known FROM voice_private.export_audio_layouts l
   WHERE l.user_id = p_user_id AND l.package_id = p_package_id;
  IF v_known.replay_version_id <> v_version OR v_known.text_pace_ms <> p_text_pace_ms
     OR v_known.run_offsets_ms <> v_layout.run_offsets_ms OR v_known.part_ends_ms <> v_layout.part_ends_ms THEN
    RAISE EXCEPTION 'EXPORT_LAYOUT_MISMATCH' USING ERRCODE = 'P0001';
  END IF;
  RETURN QUERY SELECT * FROM public.server_request_transient_media_v1(p_user_id, 'REPLAY_EXPORT', p_package_id, p_command_id);
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 7. THE WORKER'S READS. The 0196 job read, replaced: an export job answers its JOB row alone, so the worker reads its
--    inputs with F; every other line as 0196.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.server_read_transient_media_job_v1(p_job_id uuid, p_lease_id uuid)
RETURNS TABLE (entry text, owner_kind text, generation integer, storage_key text, expected_duration_ms bigint,
               track text, segment_index integer, content_type text, byte_size bigint, clock_start_ms bigint,
               clock_end_ms bigint, elapsed_ms bigint, gap_kind text, window_ordinal integer, selected_ordinal integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_job voice_private.transient_media_artifacts;
  v_run record;
BEGIN
  IF p_job_id IS NULL OR p_lease_id IS NULL THEN
    RAISE EXCEPTION 'TRANSIENT_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT a.* INTO v_job FROM voice_private.transient_media_artifacts a
   WHERE a.id = p_job_id AND a.job_state = 'RUNNING' AND a.lease_id = p_lease_id AND a.lease_until > clock_timestamp()
     AND a.expires_at > clock_timestamp();
  IF NOT FOUND OR NOT voice_private.transient_source_readable_v1(v_job.user_id, v_job.owner_kind, v_job.subject_id) THEN
    RETURN;
  END IF;
  IF v_job.owner_kind = 'REPLAY_EXPORT' THEN
    RETURN QUERY
      SELECT 'JOB'::text, v_job.owner_kind, v_job.generation, NULL::text, v_job.expected_duration_ms,
             NULL::text, NULL::integer, NULL::text, NULL::bigint, NULL::bigint, NULL::bigint, NULL::bigint,
             NULL::text, NULL::integer, NULL::integer;
    RETURN;
  END IF;
  IF v_job.owner_kind = 'LISTENING' THEN
    RETURN QUERY
      SELECT 'JOB'::text, v_job.owner_kind, v_job.generation, v_job.storage_key, v_job.expected_duration_ms,
             NULL::text, NULL::integer, NULL::text, NULL::bigint, 0::bigint, v_job.expected_duration_ms, NULL::bigint,
             NULL::text, NULL::integer, NULL::integer
      UNION ALL
      SELECT 'SEGMENT', NULL, NULL, o.storage_key, NULL, o.track, o.segment_index, o.content_type, o.byte_size,
             o.clock_start_ms, o.clock_end_ms, NULL, NULL, NULL, NULL
        FROM voice_private.recording_objects o
       WHERE o.recording_id = v_job.recording_id AND o.object_state = 'STORED' AND o.track IN ('USER', 'QANDEEL')
      UNION ALL
      SELECT 'GAP', NULL, NULL, NULL, NULL, g.track, NULL, NULL, NULL, g.clock_start_ms, g.clock_end_ms, NULL,
             g.gap_kind, NULL, NULL
        FROM voice_private.recording_gaps g WHERE g.recording_id = v_job.recording_id;
    RETURN;
  END IF;
  SELECT r.* INTO v_run FROM voice_private.transient_plan_runs_v1(v_job.user_id, v_job.subject_id) r
   WHERE r.run_ordinal = v_job.run_ordinal;
  IF NOT FOUND THEN
    RETURN;
  END IF;
  RETURN QUERY
    WITH plan AS (
      SELECT p.* FROM public.resolve_replay_version_audio_plan_v1(v_job.user_id, v_job.subject_id) p
       WHERE p.entry_ordinal = v_run.entry_ordinal
    )
    SELECT 'JOB'::text, v_job.owner_kind, v_job.generation, v_job.storage_key, v_job.expected_duration_ms,
           NULL::text, NULL::integer, NULL::text, NULL::bigint, v_run.clock_start_ms, v_run.clock_end_ms, NULL::bigint,
           NULL::text, NULL::integer, NULL::integer
    UNION ALL
    SELECT p.row_kind, NULL, NULL, NULL, NULL, p.track, NULL, NULL, NULL, p.clock_start_ms, p.clock_end_ms,
           p.elapsed_ms, p.gap_kind, p.window_ordinal, p.selected_ordinal
      FROM plan p WHERE p.row_kind IN ('WINDOW', 'AUDIBLE', 'MIX', 'HELD', 'GAP')
    UNION ALL
    SELECT 'SEGMENT', NULL, NULL, o.storage_key, NULL, o.track, NULL, o.content_type, o.byte_size,
           o.clock_start_ms, o.clock_end_ms, NULL, NULL, NULL, NULL
      FROM voice_private.recording_objects o
     WHERE o.recording_id = v_run.recording_id AND o.object_state = 'STORED'
       AND EXISTS (SELECT 1 FROM plan s WHERE s.row_kind = 'AUDIBLE' AND s.track = o.track
                     AND (o.track = 'NOTE' OR (o.clock_start_ms < s.clock_end_ms AND s.clock_start_ms < o.clock_end_ms)));
END$$;

-- F. A part's inputs: the JOB row (the file to write, the part's span on the presentation clock), each run that overlaps
--    the part (RUN: its ordinal, its presentation start, its clock span), those runs' plan rows, and only their STORED
--    segments that intersect a selected track's AUDIBLE span. Under a live lease and a readable source, or no row.
CREATE FUNCTION public.server_read_transient_export_job_v1(p_job_id uuid, p_lease_id uuid)
RETURNS TABLE (entry text, run_ordinal integer, offset_ms bigint, storage_key text, expected_duration_ms bigint,
               generation integer, track text, segment_index integer, content_type text, byte_size bigint,
               clock_start_ms bigint, clock_end_ms bigint, elapsed_ms bigint, gap_kind text, window_ordinal integer,
               selected_ordinal integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_job voice_private.transient_media_artifacts;
  v_layout voice_private.export_audio_layouts;
  v_from bigint;
  v_to bigint;
BEGIN
  IF p_job_id IS NULL OR p_lease_id IS NULL THEN
    RAISE EXCEPTION 'TRANSIENT_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT a.* INTO v_job FROM voice_private.transient_media_artifacts a
   WHERE a.id = p_job_id AND a.owner_kind = 'REPLAY_EXPORT' AND a.job_state = 'RUNNING' AND a.lease_id = p_lease_id
     AND a.lease_until > clock_timestamp() AND a.expires_at > clock_timestamp();
  IF NOT FOUND OR NOT voice_private.transient_source_readable_v1(v_job.user_id, v_job.owner_kind, v_job.subject_id) THEN
    RETURN;
  END IF;
  SELECT l.* INTO v_layout FROM voice_private.export_audio_layouts l
   WHERE l.user_id = v_job.user_id AND l.package_id = v_job.subject_id AND l.replay_version_id = v_job.replay_version_id;
  IF NOT FOUND OR v_job.run_ordinal > cardinality(v_layout.part_ends_ms) THEN
    RETURN;
  END IF;
  v_from := coalesce(v_layout.part_ends_ms[v_job.run_ordinal - 1], 0);
  v_to := v_layout.part_ends_ms[v_job.run_ordinal];
  RETURN QUERY
    WITH runs AS (
      SELECT r.run_ordinal AS n, r.entry_ordinal AS e, r.recording_id AS rec, r.clock_start_ms AS a, r.clock_end_ms AS b,
             o.off
        FROM voice_private.transient_plan_runs_v1(v_job.user_id, v_job.replay_version_id) r
        JOIN unnest(v_layout.run_offsets_ms) WITH ORDINALITY AS o(off, k) ON o.k = r.run_ordinal
       -- The encoded span: the part, its lead and its tail (transient-export-plan.ts, EXPORT_LEAD_MS_CEIL / _TAIL_):
       -- each encoder runs on past its cut, so the junction decodes as one stream (the PO's acceptance of CP-β.3).
       WHERE o.off < v_to + 22 AND o.off + r.expected_duration_ms > v_from - 86
    ), plan AS (
      SELECT p.*, r.n FROM public.resolve_replay_version_audio_plan_v1(v_job.user_id, v_job.replay_version_id) p
        JOIN runs r ON r.e = p.entry_ordinal
    )
    -- The JOB row's offset_ms is the presentation's end: the last part has no tail.
    SELECT 'JOB'::text, v_job.run_ordinal, v_layout.part_ends_ms[cardinality(v_layout.part_ends_ms)], v_job.storage_key, v_job.expected_duration_ms, v_job.generation,
           NULL::text, NULL::integer, NULL::text, NULL::bigint, v_from, v_to, NULL::bigint, NULL::text, NULL::integer,
           NULL::integer
    UNION ALL
    SELECT 'RUN', r.n, r.off, NULL, NULL, NULL, NULL, NULL, NULL, NULL, r.a, r.b, NULL, NULL, NULL, NULL FROM runs r
    UNION ALL
    SELECT p.row_kind, p.n, NULL, NULL, NULL, NULL, p.track, NULL, NULL, NULL, p.clock_start_ms, p.clock_end_ms,
           p.elapsed_ms, p.gap_kind, p.window_ordinal, p.selected_ordinal
      FROM plan p WHERE p.row_kind IN ('WINDOW', 'AUDIBLE', 'MIX', 'HELD', 'GAP')
    UNION ALL
    SELECT 'SEGMENT', r.n, NULL, o.storage_key, NULL, NULL, o.track, o.segment_index, o.content_type, o.byte_size,
           o.clock_start_ms, o.clock_end_ms, NULL, NULL, NULL, NULL
      FROM runs r JOIN voice_private.recording_objects o ON o.recording_id = r.rec AND o.object_state = 'STORED'
     WHERE EXISTS (SELECT 1 FROM plan s WHERE s.n = r.n AND s.row_kind = 'AUDIBLE' AND s.track = o.track
                     AND (o.track = 'NOTE' OR (o.clock_start_ms < s.clock_end_ms AND s.clock_start_ms < o.clock_end_ms)));
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 8. ACCOUNT ERASURE COVERAGE: the layout goes with the account row.
-- ---------------------------------------------------------------------------------------------------------------------
INSERT INTO account_erasure_private.coverage_registry (relation, coverage) VALUES
    ('voice_private.export_audio_layouts', 'ACCOUNT_CASCADE');

-- ---------------------------------------------------------------------------------------------------------------------
-- 9. OWNERSHIP AND ACL. No role holds any privilege on the new relation; the Replay pool's role executes the two new
--    definers; the helpers belong to no role. (The replaced functions keep their owner and grants.)
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  fn text;
  r text;
BEGIN
  ALTER TABLE voice_private.export_audio_layouts OWNER TO postgres;
  REVOKE ALL ON TABLE voice_private.export_audio_layouts FROM PUBLIC;
  FOREACH r IN ARRAY ARRAY['anon', 'authenticated', 'service_role', 'qandeel_replay_media'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('REVOKE ALL ON TABLE voice_private.export_audio_layouts FROM %I', r);
    END IF;
  END LOOP;
  FOREACH fn IN ARRAY ARRAY[
    'voice_private.guard_export_audio_layout_v1()',
    'voice_private.transient_export_layout_v1(uuid,uuid,integer[])',
    'public.server_request_transient_export_audio_v1(uuid,uuid,uuid,integer[])',
    'public.server_read_transient_export_job_v1(uuid,uuid)'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
    FOREACH r IN ARRAY ARRAY['anon', 'authenticated', 'service_role', 'qandeel_replay_media'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN EXECUTE format('REVOKE ALL ON FUNCTION %s FROM %I', fn, r); END IF;
    END LOOP;
    IF fn LIKE 'public.server\_%' THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO qandeel_replay_media', fn);
    END IF;
  END LOOP;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 10. DEPLOY SELF-ASSERTIONS.
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  v_writers text[];
BEGIN
  -- The export's gate is closed, as every voice scope.
  IF (SELECT count(*) FROM voice_private.voice_launch_capability_states s
       WHERE s.feature_flag_state = 'DISABLED' AND s.launch_requirements_state = 'UNSATISFIED') <> 4
     OR voice_private.capability_enabled_v1('REPLAY_AUDIO_DISTRIBUTION') THEN
    RAISE EXCEPTION 'S8B-07 CP-β.3: every voice capability scope, REPLAY_AUDIO_DISTRIBUTION with them, must remain closed';
  END IF;
  -- One write path, still: the 0196 request is the only function that inserts an artifact.
  SELECT array_agg(p.proname::text ORDER BY 1) INTO v_writers FROM pg_proc p
   WHERE p.prosrc ~* 'INSERT\s+INTO\s+voice_private\.transient_media_artifacts';
  IF v_writers IS DISTINCT FROM ARRAY['server_request_transient_media_v1'] THEN
    RAISE EXCEPTION 'S8B-07 CP-β.3: only the request may insert an artifact (found %)', v_writers;
  END IF;
  -- No voice relation is reachable by an application role, the new layout included.
  IF EXISTS (SELECT 1 FROM information_schema.role_table_grants g
              WHERE g.table_schema = 'voice_private'
                AND g.grantee IN ('anon', 'authenticated', 'service_role', 'qandeel_replay_media', 'PUBLIC')) THEN
    RAISE EXCEPTION 'S8B-07 CP-β.3: a voice relation is reachable by an application role';
  END IF;
  -- No client role executes a transient definer.
  IF EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
              WHERE n.nspname = 'public' AND p.proname ~ 'transient'
                AND (has_function_privilege('anon', p.oid, 'EXECUTE') OR has_function_privilege('authenticated', p.oid, 'EXECUTE')
                     OR has_function_privilege('service_role', p.oid, 'EXECUTE'))) THEN
    RAISE EXCEPTION 'S8B-07 CP-β.3: a transient definer is reachable by a client role';
  END IF;
END$$;

COMMIT;
