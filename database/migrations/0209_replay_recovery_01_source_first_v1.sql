-- =====================================================================================================================
-- 0209 — REPLAY-RECOVERY-01: source-first Personal Replay (QANDEEL_REPLAY_RECOVERY_01_CONTROLLED_AMENDMENT_v1.0).
--
-- The Product Owner's decisions D-01 – D-10 (2026-12-01): Replay is the user's. Any existing conversation content the
-- user is legitimately entitled to access is eligible for Replay selection, regardless of analytical completion or the
-- current conversation head.
--
--   1. SOURCE FIRST (§5). A Personal manifest may be captured over conversation TURNS - everything the creator sees in
--      the conversation, typed or spoken, analysed or not - instead of Conversation Units. The manifest says so
--      (personal_source_basis = 'SOURCE_TURNS'); each item names its turn (personal_source_turn_id, bound by a guard,
--      never by a foreign key: a Replay binds identity, never a body) and, when the turn has committed analysis, that
--      analysis's highest Session Position as an OPTIONAL analytical binding. A unit manifest (NULL basis) is unchanged,
--      so every saved Replay keeps working exactly as it did. No relation is added (the census stays 36); nothing is
--      migrated; there is no second engine: the frozen create / preview / finalize core runs unchanged over either.
--   2. NO MOMENT IS REFUSED FOR ITS ANALYSIS (§6 / §7). REPLAY_ANALYTICAL_PROJECTION_OPEN_HEAD and MOMENT_NOT_SEALED are
--      gone. Each projection point now states its analytical state: OWN (its own sealed projection), HELD (the open
--      Live Head, or a turn whose analysis never committed, shows the latest SEALED analysis before it - never the open
--      head, never hindsight) or ABSENT (no analysis exists to show; none is fabricated). Conversation coverage and
--      analytical coverage are separate: an analytical failure never removes the original content. A held point never
--      moves: newly committed analysis enters only a Replay the user opens again (§7).
--   3. ONE ACT (§9 / §10). open_my_replay_selection_v1: the whole conversation, one finished call, a part of either, or one
--      message, opened directly - create, preview and finalize in one transaction under the PERSONAL_REPLAY gate, with
--      its launch evidence. No draft is required and none is left behind by a failure. Opening the same unchanged
--      source again answers the Replay already opened.
--   4. VIDEO (§16). A source-first Replay is always bound to its source windows (render contract V2; a text-only one
--      with zero windows), and the distribution source half admits the creator's own turns, so the established
--      save / share path works for it - the latest message, a held head, pending or failed analysis included. A Replay
--      of written messages alone has no recording run: its export audio is laid out on its written paces alone, as
--      silence (the export layout, forward-replaced, and the layouts' shape CHECK, replaced under its own name).
--   5. ONE PATH (the Product Owner's architectural clarification, 2026-12-01: one engine, no competing execution path,
--      no fallback to a mandatory draft). The five step-by-step commands of 0169 (draft, revise, preview, finalize,
--      reopen) are RETIRED: no application role reaches them, so the one act above is the only way a Replay is made.
--      They are not dropped: the engine the act runs is theirs, and every Replay they made stays readable, playable,
--      exportable and shareable through the same reads and the same video path.
--   6. THE PRODUCT OWNER'S FINAL DECISIONS (2026-12-01, on the REPLAY-RECOVERY-01 pull request).
--      (1) A conversation's Replay list is its newest 100, newest first (0169's list, forward-replaced). Nothing saved
--      is deleted to make room. (2) A spoken turn whose recording can no longer be read is presented by its words, and
--      every read says that its original voice is no longer available: the selection is never refused for it (section
--      2), and no voice is fabricated. Only a call still in progress, whose recording is stored when it ends, waits
--      (section 5). (3) Every viewable Replay can be made into a video: a Replay left at preview before 0209 is finalized
--      by the engine's own finalization when its video is prepared (0207's hint and preparation, forward-replaced). No
--      retired command runs, and nothing is recreated.
--
-- Unchanged and still enforced: the owner, the PERSONAL_REPLAY gate, whole items, contiguity, every digest, the
-- original recording's readability (its 30-day retention is a genuine protection, kept), the tiling of its windows,
-- the truth currency of every bound fact, the I-06D availability, and the account erasure. Every function replaced
-- below is its origin statement plus the declared edits in database/replay-recovery-0209-substitutions.mjs.
-- =====================================================================================================================

BEGIN;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE SOURCE-FIRST BINDING (additive columns; CHECKs replaced under their own names).
-- ---------------------------------------------------------------------------------------------------------------------
ALTER TABLE public.replay_source_manifest_versions ADD COLUMN personal_source_basis text;
ALTER TABLE public.replay_source_manifest_versions ADD CONSTRAINT replay_source_manifest_versions_source_basis_check
  CHECK (personal_source_basis IS NULL OR (source_class = 'MY_WORLD' AND personal_source_basis = 'SOURCE_TURNS'));
-- A source-first conversation whose analysis never committed has no analytical frontier yet: 0, and only then.
ALTER TABLE public.replay_source_manifest_versions DROP CONSTRAINT replay_source_manifest_versions_frontier_check;
ALTER TABLE public.replay_source_manifest_versions ADD CONSTRAINT replay_source_manifest_versions_frontier_check
  CHECK (personal_frontier_session_position IS NULL OR personal_frontier_session_position >= 1
         OR (personal_frontier_session_position = 0 AND personal_source_basis = 'SOURCE_TURNS'));

ALTER TABLE public.replay_source_manifest_items ADD COLUMN personal_source_turn_id uuid;
ALTER TABLE public.replay_source_manifest_items DROP CONSTRAINT replay_source_manifest_items_shape_check;
ALTER TABLE public.replay_source_manifest_items ADD CONSTRAINT replay_source_manifest_items_shape_check CHECK (
        (source_class = 'MY_WORLD'
            AND personal_session_id IS NOT NULL AND personal_source_role IS NOT NULL
            -- A Personal item is a unit at its position, or (source-first) a turn with an optional analytical position.
            AND ((personal_conversation_unit_id IS NOT NULL AND personal_session_position IS NOT NULL
                  AND personal_source_turn_id IS NULL)
              OR (personal_source_turn_id IS NOT NULL AND personal_conversation_unit_id IS NULL))
            AND original_medium IN ('ORIGINAL_TEXT', 'ORIGINAL_AUDIO', 'MIXED')
            AND shared_world_id IS NULL AND shared_material_id IS NULL AND shared_history_item_id IS NULL
            AND shared_material_kind IS NULL AND shared_occurred_at IS NULL
            AND captured_availability_state IS NULL AND captured_availability_revision IS NULL
            AND public_manifest_version_id IS NULL AND public_package_item_id IS NULL
            AND public_item_ordinal IS NULL AND public_derivative_classification IS NULL)
     OR (source_class = 'SHARED_WORLD'
            AND shared_world_id IS NOT NULL AND shared_material_id IS NOT NULL
            AND shared_history_item_id IS NOT NULL AND shared_material_kind IS NOT NULL
            AND shared_occurred_at IS NOT NULL
            AND captured_availability_state IS NOT NULL AND captured_availability_revision IS NOT NULL
            AND personal_session_id IS NULL AND personal_conversation_unit_id IS NULL
            AND personal_session_position IS NULL AND personal_source_role IS NULL AND personal_source_turn_id IS NULL
            AND public_manifest_version_id IS NULL AND public_package_item_id IS NULL
            AND public_item_ordinal IS NULL AND public_derivative_classification IS NULL)
     OR (source_class = 'PUBLIC_EXPERIENCE'
            AND public_manifest_version_id IS NOT NULL AND public_package_item_id IS NOT NULL
            AND public_item_ordinal IS NOT NULL AND public_derivative_classification IS NOT NULL
            AND original_medium = 'ORIGINAL_TEXT'
            AND personal_session_id IS NULL AND personal_conversation_unit_id IS NULL
            AND personal_session_position IS NULL AND personal_source_role IS NULL AND personal_source_turn_id IS NULL
            AND shared_world_id IS NULL AND shared_material_id IS NULL AND shared_history_item_id IS NULL
            AND shared_material_kind IS NULL AND shared_occurred_at IS NULL
            AND captured_availability_state IS NULL AND captured_availability_revision IS NULL));
-- One item per turn per manifest; and which manifests name this exact turn (source-loss enforcement, I-06D).
CREATE UNIQUE INDEX replay_source_manifest_items_personal_turn_idx
    ON public.replay_source_manifest_items (manifest_version_id, personal_source_turn_id)
    WHERE personal_source_turn_id IS NOT NULL;
CREATE INDEX replay_source_manifest_items_personal_turn_source_idx
    ON public.replay_source_manifest_items (personal_source_turn_id)
    WHERE personal_source_turn_id IS NOT NULL;

-- Each point states its analytical state. A pre-0209 point is OWN by construction (0103 refused every other kind).
ALTER TABLE public.replay_analytical_projection_points ADD COLUMN analysis_state text NOT NULL DEFAULT 'OWN';
ALTER TABLE public.replay_analytical_projection_points ADD COLUMN held_session_position integer;
-- A source-first turn with no committed analysis has no represented position (the 0102 position FK is MATCH SIMPLE).
ALTER TABLE public.replay_analytical_projection_points ALTER COLUMN represented_session_position DROP NOT NULL;
ALTER TABLE public.replay_analytical_projection_points ADD CONSTRAINT replay_analytical_projection_points_state_check
  CHECK ((analysis_state = 'OWN' AND represented_session_position IS NOT NULL AND held_session_position IS NULL)
      OR (analysis_state = 'HELD' AND held_session_position IS NOT NULL AND held_session_position >= 1
          AND (represented_session_position IS NULL OR held_session_position < represented_session_position))
      OR (analysis_state = 'ABSENT' AND held_session_position IS NULL AND NOT projection_sealed));
-- STILL ONLY SEALED ANALYSIS IS EVER BOUND: an OWN or HELD point carries the sealed answer of the position it shows,
-- strictly before the Live Head; only an ABSENT point, which binds no analysis at all, is unsealed.
ALTER TABLE public.replay_analytical_projection_points DROP CONSTRAINT replay_analytical_projection_points_sealed_check;
ALTER TABLE public.replay_analytical_projection_points ADD CONSTRAINT replay_analytical_projection_points_sealed_check
  CHECK (projection_sealed OR analysis_state = 'ABSENT');
ALTER TABLE public.replay_analytical_projection_points DROP CONSTRAINT replay_analytical_projection_points_live_head_check;
ALTER TABLE public.replay_analytical_projection_points ADD CONSTRAINT replay_analytical_projection_points_live_head_check
  CHECK (CASE analysis_state
           WHEN 'OWN' THEN projection_live_head > represented_session_position
           WHEN 'HELD' THEN projection_live_head > held_session_position
           ELSE true END);

-- RR-8 (a video for every Replay): a Replay of written messages alone has no recording run, so its export layout holds no
-- run offset; it still lays out something - a run or a written pace - and at least one part. Every other shape stays.
ALTER TABLE voice_private.export_audio_layouts DROP CONSTRAINT export_audio_layouts_shape_check;
ALTER TABLE voice_private.export_audio_layouts ADD CONSTRAINT export_audio_layouts_shape_check CHECK (
        (cardinality(run_offsets_ms) >= 1 OR cardinality(text_pace_ms) >= 1) AND cardinality(part_ends_ms) >= 1
        AND array_position(run_offsets_ms, NULL) IS NULL AND array_position(part_ends_ms, NULL) IS NULL
        AND array_position(text_pace_ms, NULL) IS NULL);

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. THE SOURCE-FIRST UNIVERSE: every turn the creator sees in the conversation, in the order they saw it.
--      Eligible: a human turn that was not superseded or cancelled; a QANDEEL turn that completed. A spoken turn only
--      when something of it was heard (an anchor with a duration); a typed turn only when it has text.
--      Medium (the Product Owner's final decision 2, 2026-12-01): a spoken turn is ORIGINAL_AUDIO while its recording can
--      be read now (0183's readability: stored, before its 30-day expiry, no account erasure). A spoken turn whose
--      recording can no longer be read is presented by its words (ORIGINAL_TEXT, when it has words) and every read says
--      that its original voice is no longer available: the selection keeps it, nothing replaces the voice. A recording
--      not yet stored (a call still in progress) is not this case: the one act refuses it (section 5).
--      Order: a call is one block at its start, ordered by its turn index; a typed exchange stands at its human turn's
--      instant; exchanges at the same instant keep their committed order (the earliest Session Position of the exchange)
--      and stay whole; within either the human turn precedes QANDEEL's; then the creation instant and the id.
--      exchange_turn_id: the human turn an answer belongs to (a human turn's is its own).
--    A helper: no application role executes it; definers call it as their owner.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION replay_private.personal_source_turns_v1(p_session_id uuid, p_user_id uuid)
RETURNS TABLE (turn_id uuid, source_rank integer, source_role text, original_medium text, call_id uuid,
               call_turn_index integer, exchange_turn_id uuid, analytical_position integer, heard_ms bigint)
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT e.id,
         (row_number() OVER (ORDER BY e.block_at, e.call_index, e.exchange_rank NULLS LAST, e.exchange_turn_id NULLS LAST,
                                      e.role_rank, e.created_at, e.id))::integer,
         e.role, e.medium, e.call_id, e.call_turn_index, e.exchange_turn_id, e.position, e.heard_ms
    FROM (SELECT x.*, min(x.position) OVER (PARTITION BY x.exchange_turn_id) AS exchange_rank FROM (
      SELECT t.id, t.role, t.created_at,
             CASE WHEN rv.kept THEN 'ORIGINAL_AUDIO' ELSE 'ORIGINAL_TEXT' END AS medium,
             ct.call_id, ct.call_turn_index,
             CASE WHEN t.role = 'USER' THEN t.id ELSE coalesce(cu2.turn_id, t.source_turn_id) END AS exchange_turn_id,
             CASE WHEN ct.turn_id IS NOT NULL THEN coalesce(c.started_at, c.created_at)
                  ELSE coalesce(src.created_at, t.created_at) END AS block_at,
             coalesce(ct.call_turn_index, 0) AS call_index,
             CASE t.role WHEN 'USER' THEN 0 ELSE 1 END AS role_rank,
             a.position,
             CASE WHEN vs.turn_id IS NOT NULL THEN vs.anchor_end_ms - vs.anchor_start_ms END AS heard_ms
        FROM public.conversation_turns t
        LEFT JOIN public.conversation_turn_voice_sources vs ON vs.turn_id = t.id AND vs.user_id = t.user_id
        LEFT JOIN LATERAL (SELECT voice_private.recording_readable_v1(p_user_id, vs.recording_id) AS kept) rv
          ON vs.turn_id IS NOT NULL
        LEFT JOIN public.conversation_call_turns ct ON ct.turn_id = t.id AND ct.user_id = t.user_id
        LEFT JOIN voice_private.calls c ON c.id = ct.call_id AND c.user_id = t.user_id
        LEFT JOIN public.conversation_call_turns cu2
          ON cu2.call_id = ct.call_id AND cu2.call_turn_index = ct.call_turn_index AND cu2.turn_role = 'USER'
         AND t.role = 'ASSISTANT'
        LEFT JOIN public.conversation_turns src
          ON src.id = t.source_turn_id AND src.session_id = t.session_id AND t.role = 'ASSISTANT' AND ct.turn_id IS NULL
        LEFT JOIN (SELECT u.source_turn_id, max(u.session_position) AS position
                     FROM public.conversation_units u
                    WHERE u.session_id = p_session_id AND u.user_id = p_user_id
                    GROUP BY u.source_turn_id) a ON a.source_turn_id = t.id
       WHERE p_session_id IS NOT NULL AND p_user_id IS NOT NULL
         AND t.session_id = p_session_id AND t.user_id = p_user_id
         AND ((t.role = 'USER' AND t.status NOT IN ('SUPERSEDED', 'CANCELLED'))
           OR (t.role = 'ASSISTANT' AND t.status = 'COMPLETED'))
         AND CASE WHEN vs.turn_id IS NOT NULL
                  THEN vs.anchor_start_ms IS NOT NULL AND vs.anchor_end_ms > vs.anchor_start_ms
                       AND (rv.kept OR length(t.content) > 0)
                  ELSE length(t.content) > 0 END
    ) x) e;
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. THE SAME-ROW GUARD OF A SOURCE-FIRST ITEM (the 0100 one-row rule, for a turn). A turn item exists only in a
--    source-first manifest and a source-first manifest holds only turn items; the turn is the manifest owner's own turn
--    of the manifest's Session, in the captured role and medium, and its analytical binding is exactly its turn's
--    highest committed Session Position (or none). It reads identity, never content.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.guard_replay_personal_source_turn_v1() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_basis text;
  v_owner uuid;
BEGIN
  SELECT m.personal_source_basis, m.personal_owner_user_id INTO v_basis, v_owner
    FROM public.replay_source_manifest_versions m WHERE m.id = NEW.manifest_version_id;
  IF (v_basis IS NOT DISTINCT FROM 'SOURCE_TURNS') <> (NEW.personal_source_turn_id IS NOT NULL) THEN
    RAISE EXCEPTION 'replay_source_manifest_items_shape_check: a source-first manifest holds turns, and only it does'
      USING ERRCODE = '23514';
  END IF;
  IF NEW.personal_source_turn_id IS NULL THEN
    RETURN NEW;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.conversation_turns t
                  WHERE t.id = NEW.personal_source_turn_id AND t.session_id = NEW.personal_session_id
                    AND t.user_id = v_owner AND t.role = NEW.personal_source_role)
     -- The universe's medium (section 2): ORIGINAL_AUDIO while the spoken turn's recording can be read, else its words.
     OR NEW.original_medium IS DISTINCT FROM
        coalesce((SELECT CASE WHEN voice_private.recording_readable_v1(v_owner, vs.recording_id) THEN 'ORIGINAL_AUDIO'
                              ELSE 'ORIGINAL_TEXT' END
                    FROM public.conversation_turn_voice_sources vs WHERE vs.turn_id = NEW.personal_source_turn_id),
                 'ORIGINAL_TEXT')
     OR NEW.personal_session_position IS DISTINCT FROM
        (SELECT max(u.session_position) FROM public.conversation_units u
          WHERE u.source_turn_id = NEW.personal_source_turn_id AND u.session_id = NEW.personal_session_id
            AND u.user_id = v_owner) THEN
    RAISE EXCEPTION 'REPLAY_SOURCE_BINDING_NOT_ONE_ROW' USING ERRCODE = 'P0001',
      DETAIL = 'A source-first item names the creator''s own turn of this Session, in its own role and medium, with its own analytical position or none.';
  END IF;
  RETURN NEW;
END$$;
CREATE TRIGGER replay_source_manifest_items_personal_turn_guard BEFORE INSERT ON public.replay_source_manifest_items
    FOR EACH ROW WHEN (NEW.source_class = 'MY_WORLD')
    EXECUTE FUNCTION public.guard_replay_personal_source_turn_v1();

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. THE FORWARD-REPLACED FUNCTIONS (database/replay-recovery-0209-substitutions.mjs; each keeps its signature, owner
--    and ACL).
-- ---------------------------------------------------------------------------------------------------------------------

-- Forward-replaced from 0183_s8b_02_voice_foundation_v1.sql (substitution "capture" in database/replay-recovery-0209-substitutions.mjs).
CREATE OR REPLACE FUNCTION public.replay_capture_source_manifest_v1(p_replay_id uuid, p_source_manifest_version_id uuid, p_manifest_revision integer, p_source_class text, p_source_context_id uuid, p_source_version_id uuid, p_source_item_ids uuid[], p_capture_instant timestamp with time zone)
 RETURNS TABLE(captured_item_count integer, captured_universe_item_count integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  u uuid := auth.uid();
  requested integer := cardinality(p_source_item_ids);
  locked integer;
  universe integer;
  frontier integer;
  visible uuid[];
  experience public.public_experiences;
  bound_version public.public_experience_versions;
  package public.publication_package_manifest_versions;
BEGIN
  IF u IS NULL THEN
    RAISE EXCEPTION 'REPLAY_AUTHENTICATION_REQUIRED' USING ERRCODE='42501';
  END IF;
  IF p_replay_id IS NULL OR p_source_manifest_version_id IS NULL OR p_manifest_revision IS NULL
     OR p_source_class IS NULL OR p_source_context_id IS NULL OR p_capture_instant IS NULL
     OR p_source_item_ids IS NULL OR requested = 0
     OR array_position(p_source_item_ids, NULL) IS NOT NULL
     OR (SELECT count(DISTINCT x) FROM unnest(p_source_item_ids) x) <> requested THEN
    RAISE EXCEPTION 'REPLAY_COMMAND_INVALID' USING ERRCODE='22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.replays r WHERE r.id = p_replay_id AND r.created_by_user_id = u) THEN
    RAISE EXCEPTION 'REPLAY_CONTRADICTORY_STATE' USING ERRCODE='P0001';
  END IF;

  IF p_source_class = 'MY_WORLD' THEN
    IF p_source_version_id IS NOT NULL THEN
      RAISE EXCEPTION 'REPLAY_COMMAND_INVALID' USING ERRCODE='22023';
    END IF;
    PERFORM 1 FROM public.session_semantic_clocks c
      WHERE c.session_id = p_source_context_id AND c.user_id = u FOR SHARE;
    -- REPLAY-RECOVERY-01 (0209, §5): a selection that names no Conversation Unit names conversation TURNS - the source-first
    -- universe of everything the creator can see in this conversation, analysed or not. Units become an optional
    -- analytical binding of each turn (its highest committed Session Position, when it has one). No clock is
    -- required: a conversation whose analysis never committed is still the creator's conversation.
    IF NOT EXISTS (SELECT 1 FROM public.conversation_units cu WHERE cu.id = ANY(p_source_item_ids)) THEN
      IF NOT EXISTS (SELECT 1 FROM public.conversation_sessions s WHERE s.id = p_source_context_id AND s.user_id = u) THEN
        RAISE EXCEPTION 'REPLAY_SOURCE_NOT_AVAILABLE' USING ERRCODE='P0002';
      END IF;
      SELECT count(*)::integer, count(*) FILTER (WHERE s.turn_id = ANY(p_source_item_ids))::integer
        INTO universe, locked
        FROM replay_private.personal_source_turns_v1(p_source_context_id, u) s;
      IF locked <> requested THEN
        RAISE EXCEPTION 'REPLAY_SOURCE_NOT_AVAILABLE' USING ERRCODE='P0002';
      END IF;
      SELECT coalesce(max(cu.session_position), 0) INTO frontier
        FROM public.conversation_units cu
       WHERE cu.session_id = p_source_context_id AND cu.user_id = u;
      INSERT INTO public.replay_source_manifest_versions
        (id, replay_id, manifest_revision, source_class, creation_authority_basis,
         personal_session_id, personal_owner_user_id, personal_frontier_session_position,
         item_count, authorized_universe_item_count, captured_at, personal_source_basis)
      VALUES (p_source_manifest_version_id, p_replay_id, p_manifest_revision, 'MY_WORLD', 'PERSONAL_SOURCE_OWNERSHIP',
              p_source_context_id, u, frontier, requested, universe, p_capture_instant, 'SOURCE_TURNS');
      INSERT INTO public.replay_source_manifest_items
        (manifest_version_id, source_item_ordinal, source_universe_rank, source_class, original_medium,
         captured_source_digest, personal_session_id, personal_source_turn_id,
         personal_session_position, personal_source_role)
      SELECT p_source_manifest_version_id,
             (row_number() OVER (ORDER BY s.source_rank))::integer, s.source_rank,
             'MY_WORLD', s.original_medium,
             'sha256:' || encode(sha256(convert_to(t.content, 'UTF8')), 'hex'),
             p_source_context_id, s.turn_id, s.analytical_position, s.source_role
        FROM replay_private.personal_source_turns_v1(p_source_context_id, u) s
        JOIN public.conversation_turns t ON t.id = s.turn_id
       WHERE s.turn_id = ANY(p_source_item_ids);
      RETURN QUERY SELECT requested, universe;
      RETURN;
    END IF;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'REPLAY_SOURCE_NOT_AVAILABLE' USING ERRCODE='P0002';
    END IF;
    PERFORM 1 FROM public.conversation_units cu
      WHERE cu.session_id = p_source_context_id AND cu.user_id = u AND cu.id = ANY(p_source_item_ids)
      ORDER BY cu.id FOR SHARE;
    GET DIAGNOSTICS locked = ROW_COUNT;
    IF locked <> requested THEN
      RAISE EXCEPTION 'REPLAY_SOURCE_NOT_AVAILABLE' USING ERRCODE='P0002';
    END IF;
    SELECT count(*)::integer, max(cu.session_position) INTO universe, frontier
      FROM public.conversation_units cu
     WHERE cu.session_id = p_source_context_id AND cu.user_id = u;

    INSERT INTO public.replay_source_manifest_versions
      (id, replay_id, manifest_revision, source_class, creation_authority_basis,
       personal_session_id, personal_owner_user_id, personal_frontier_session_position,
       item_count, authorized_universe_item_count, captured_at)
    VALUES (p_source_manifest_version_id, p_replay_id, p_manifest_revision, 'MY_WORLD', 'PERSONAL_SOURCE_OWNERSHIP',
            p_source_context_id, u, frontier, requested, universe, p_capture_instant);

    INSERT INTO public.replay_source_manifest_items
      (manifest_version_id, source_item_ordinal, source_universe_rank, source_class, original_medium,
       captured_source_digest, personal_session_id, personal_conversation_unit_id,
       personal_session_position, personal_source_role)
    SELECT p_source_manifest_version_id,
           (row_number() OVER (ORDER BY cu.session_position))::integer,
           (SELECT count(*) FROM public.conversation_units x
             WHERE x.session_id = cu.session_id AND x.user_id = cu.user_id
               AND x.session_position <= cu.session_position)::integer,
           -- S8B-02 (0183, R-1): the medium is the unit's turn's; a transcript is never ORIGINAL_TEXT.
           'MY_WORLD', voice_private.turn_original_medium_v1(cu.source_turn_id),
           'sha256:' || encode(sha256(convert_to(cu.committed_text, 'UTF8')), 'hex'),
           cu.session_id, cu.id, cu.session_position, cu.source_role
      FROM public.conversation_units cu
     WHERE cu.session_id = p_source_context_id AND cu.user_id = u AND cu.id = ANY(p_source_item_ids);

  ELSIF p_source_class = 'SHARED_WORLD' THEN
    IF p_source_version_id IS NOT NULL THEN
      RAISE EXCEPTION 'REPLAY_COMMAND_INVALID' USING ERRCODE='22023';
    END IF;
    PERFORM 1 FROM public.shared_worlds w WHERE w.id = p_source_context_id FOR SHARE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'REPLAY_SOURCE_NOT_AVAILABLE' USING ERRCODE='P0002';
    END IF;
    BEGIN
      SELECT array_agg(v.history_item_id ORDER BY v.occurred_at, v.history_item_id) INTO visible
        FROM public.resolve_shared_world_history_visibility_v1(p_source_context_id, u) v;
    EXCEPTION WHEN SQLSTATE 'P0002' OR SQLSTATE '0A000' THEN
      RAISE EXCEPTION 'REPLAY_SOURCE_NOT_AVAILABLE' USING ERRCODE='P0002';
    END;
    -- S6-02 (GATE-35 / D5): Introduction-era material of a Matching-born World is never a Replay source. It leaves the
    -- visible set, so a selected one is refused exactly like an item the creator cannot see, and it is not counted.
    visible := shared_private.without_introduction_era_history_v1(p_source_context_id, visible);
    IF visible IS NULL THEN
      RAISE EXCEPTION 'REPLAY_SOURCE_NOT_AVAILABLE' USING ERRCODE='P0002';
    END IF;
    PERFORM 1 FROM public.shared_world_materials m
      WHERE m.world_id = p_source_context_id AND m.id = ANY(p_source_item_ids) ORDER BY m.id FOR SHARE;
    GET DIAGNOSTICS locked = ROW_COUNT;
    IF locked <> requested THEN
      RAISE EXCEPTION 'REPLAY_SOURCE_NOT_AVAILABLE' USING ERRCODE='P0002';
    END IF;
    PERFORM 1 FROM public.shared_world_history_items i
      WHERE i.id IN (SELECT m.history_item_id FROM public.shared_world_materials m
                      WHERE m.world_id = p_source_context_id AND m.id = ANY(p_source_item_ids))
      ORDER BY i.id FOR SHARE;
    IF EXISTS (
      SELECT 1 FROM public.shared_world_materials m
       WHERE m.world_id = p_source_context_id AND m.id = ANY(p_source_item_ids)
         AND NOT (m.history_item_id = ANY(visible))
    ) THEN
      RAISE EXCEPTION 'REPLAY_SOURCE_NOT_AVAILABLE' USING ERRCODE='P0002';
    END IF;
    IF EXISTS (
      SELECT 1 FROM public.shared_world_materials m
       WHERE m.world_id = p_source_context_id AND m.id = ANY(p_source_item_ids)
         AND m.material_kind NOT IN ('HUMAN_TEXT', 'HUMAN_VOICE_NOTE', 'QANDEEL_OUTPUT')
    ) THEN
      RAISE EXCEPTION 'REPLAY_SOURCE_KIND_RESERVED' USING ERRCODE='0A000';
    END IF;
    IF EXISTS (
      SELECT 1 FROM public.shared_world_materials m
        JOIN public.shared_world_history_items i ON i.id = m.history_item_id
       WHERE m.world_id = p_source_context_id AND m.id = ANY(p_source_item_ids)
         AND (i.availability_state <> 'AVAILABLE'
              OR NOT EXISTS (SELECT 1 FROM public.shared_world_text_material_bodies t WHERE t.material_id = m.id)
                 AND NOT EXISTS (SELECT 1 FROM public.shared_world_voice_note_material_bodies vn WHERE vn.material_id = m.id))
    ) THEN
      RAISE EXCEPTION 'REPLAY_SOURCE_NOT_AVAILABLE' USING ERRCODE='P0002';
    END IF;
    visible := ARRAY(SELECT v.item FROM unnest(visible) WITH ORDINALITY AS v(item, rank)
                      WHERE NOT EXISTS (SELECT 1 FROM public.shared_world_materials m
                                         WHERE m.world_id = p_source_context_id AND m.history_item_id = v.item
                                           AND m.material_kind = 'QANDEEL_ANALYSIS')
                      ORDER BY v.rank);
    universe := cardinality(visible);

    INSERT INTO public.replay_source_manifest_versions
      (id, replay_id, manifest_revision, source_class, creation_authority_basis, shared_world_id,
       item_count, authorized_universe_item_count, captured_at)
    VALUES (p_source_manifest_version_id, p_replay_id, p_manifest_revision, 'SHARED_WORLD', 'SHARED_HISTORY_VISIBILITY',
            p_source_context_id, requested, universe, p_capture_instant);

    INSERT INTO public.replay_source_manifest_items
      (manifest_version_id, source_item_ordinal, source_universe_rank, source_class, original_medium,
       captured_source_digest, shared_world_id, shared_material_id, shared_history_item_id,
       shared_material_kind, shared_occurred_at, captured_availability_state, captured_availability_revision)
    SELECT p_source_manifest_version_id,
           (row_number() OVER (ORDER BY i.occurred_at, i.id))::integer,
           array_position(visible, i.id),
           'SHARED_WORLD',
           CASE WHEN m.material_kind = 'HUMAN_VOICE_NOTE' THEN 'ORIGINAL_AUDIO' ELSE 'ORIGINAL_TEXT' END,
           'sha256:' || encode(sha256(convert_to(
             CASE WHEN m.material_kind = 'HUMAN_VOICE_NOTE'
                  THEN vn.audio_object_ref || E'\n' || coalesce(vn.transcript_text, '')
                  ELSE t.body_text END, 'UTF8')), 'hex'),
           m.world_id, m.id, i.id, m.material_kind, i.occurred_at, i.availability_state, i.availability_revision
      FROM public.shared_world_materials m
      JOIN public.shared_world_history_items i ON i.id = m.history_item_id
      LEFT JOIN public.shared_world_text_material_bodies t ON t.material_id = m.id
      LEFT JOIN public.shared_world_voice_note_material_bodies vn ON vn.material_id = m.id
     WHERE m.world_id = p_source_context_id AND m.id = ANY(p_source_item_ids);

  ELSIF p_source_class = 'PUBLIC_EXPERIENCE' THEN
    IF p_source_version_id IS NULL THEN
      RAISE EXCEPTION 'REPLAY_COMMAND_INVALID' USING ERRCODE='22023';
    END IF;
    PERFORM 1 FROM public.public_world_state w WHERE w.singleton FOR SHARE;
    SELECT * INTO experience FROM public.public_experiences e WHERE e.id = p_source_context_id FOR SHARE;
    IF NOT FOUND OR NOT EXISTS (SELECT 1 FROM public.public_experience_controllers c
                                  WHERE c.experience_id = p_source_context_id AND c.controller_user_id = u) THEN
      RAISE EXCEPTION 'REPLAY_SOURCE_NOT_AVAILABLE' USING ERRCODE='P0002';
    END IF;
    IF experience.current_experience_version_id IS DISTINCT FROM p_source_version_id
       OR experience.current_lifecycle NOT IN ('DRAFT', 'READY_FOR_REVIEW', 'PUBLISHED') THEN
      RAISE EXCEPTION 'REPLAY_SOURCE_STALE' USING ERRCODE='40001';
    END IF;
    SELECT * INTO bound_version FROM public.public_experience_versions v
     WHERE v.id = p_source_version_id AND v.experience_id = p_source_context_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'REPLAY_CONTRADICTORY_STATE' USING ERRCODE='P0001';
    END IF;
    SELECT * INTO package FROM public.publication_package_manifest_versions pm
     WHERE pm.id = bound_version.package_manifest_version_id AND pm.experience_id = p_source_context_id FOR SHARE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'REPLAY_CONTRADICTORY_STATE' USING ERRCODE='P0001';
    END IF;
    SELECT count(*)::integer INTO locked FROM public.publication_package_manifest_items it
     WHERE it.manifest_version_id = package.id AND it.package_item_id = ANY(p_source_item_ids);
    IF locked <> requested THEN
      RAISE EXCEPTION 'REPLAY_SOURCE_NOT_AVAILABLE' USING ERRCODE='P0002';
    END IF;
    IF EXISTS (
      SELECT 1 FROM public.publication_package_manifest_items it
       WHERE it.manifest_version_id = package.id AND it.package_item_id = ANY(p_source_item_ids)
         AND it.public_body_form <> 'PUBLIC_TEXT'
    ) THEN
      RAISE EXCEPTION 'REPLAY_SOURCE_KIND_RESERVED' USING ERRCODE='0A000';
    END IF;
    IF EXISTS (
      SELECT 1 FROM public.publication_package_manifest_items it
       WHERE it.manifest_version_id = package.id AND it.package_item_id = ANY(p_source_item_ids)
         AND NOT EXISTS (SELECT 1 FROM public.public_experience_text_derivative_bodies b
                          WHERE b.package_item_id = it.package_item_id)
    ) THEN
      RAISE EXCEPTION 'REPLAY_SOURCE_NOT_AVAILABLE' USING ERRCODE='P0002';
    END IF;
    universe := package.item_count;

    INSERT INTO public.replay_source_manifest_versions
      (id, replay_id, manifest_revision, source_class, creation_authority_basis,
       public_experience_id, public_experience_version_id, public_manifest_version_id,
       item_count, authorized_universe_item_count, captured_at)
    VALUES (p_source_manifest_version_id, p_replay_id, p_manifest_revision, 'PUBLIC_EXPERIENCE', 'PUBLIC_EXPERIENCE_CONTROL',
            p_source_context_id, bound_version.id, package.id, requested, universe, p_capture_instant);

    INSERT INTO public.replay_source_manifest_items
      (manifest_version_id, source_item_ordinal, source_universe_rank, source_class, original_medium,
       captured_source_digest, public_manifest_version_id, public_package_item_id, public_item_ordinal,
       public_derivative_classification)
    SELECT p_source_manifest_version_id,
           (row_number() OVER (ORDER BY it.item_ordinal))::integer,
           it.item_ordinal, 'PUBLIC_EXPERIENCE', 'ORIGINAL_TEXT', it.public_body_digest,
           package.id, it.package_item_id, it.item_ordinal, it.derivative_classification
      FROM public.publication_package_manifest_items it
     WHERE it.manifest_version_id = package.id AND it.package_item_id = ANY(p_source_item_ids);

  ELSE
    RAISE EXCEPTION 'REPLAY_COMMAND_INVALID' USING ERRCODE='22023';
  END IF;

  RETURN QUERY SELECT requested, universe;
END$function$;

-- Forward-replaced from 0101_replay_authorized_draft_runtime_v1.sql (substitution "selection" in database/replay-recovery-0209-substitutions.mjs).
CREATE OR REPLACE FUNCTION public.replay_resolve_selection_spec_v1(
  p_replay_id uuid,
  p_source_manifest_version_id uuid,
  p_selection_spec_version_id uuid,
  p_selection_revision integer,
  p_selected_source_item_ids uuid[],
  p_range_starts integer[],
  p_range_ends integer[],
  p_requested_coverage_class text,
  p_selection_instant timestamptz
) RETURNS TABLE(resolved_coverage_class text, resolved_selected_item_count integer, resolved_source_contiguous boolean)
LANGUAGE plpgsql SECURITY DEFINER VOLATILE SET search_path='' AS $$
DECLARE
  u uuid := auth.uid();
  manifest public.replay_source_manifest_versions;
  selected integer := cardinality(p_selected_source_item_ids);
  matched integer;
  whole integer;
  contiguous boolean;
BEGIN
  IF u IS NULL THEN
    RAISE EXCEPTION 'REPLAY_AUTHENTICATION_REQUIRED' USING ERRCODE='42501';
  END IF;
  IF p_replay_id IS NULL OR p_source_manifest_version_id IS NULL OR p_selection_spec_version_id IS NULL
     OR p_selection_revision IS NULL OR p_selection_instant IS NULL
     OR p_requested_coverage_class IS NULL
     OR p_requested_coverage_class NOT IN ('FULL_SOURCE', 'SELECTED_EXCERPT', 'HIGHLIGHT_SELECTION')
     OR p_selected_source_item_ids IS NULL OR selected = 0
     OR array_position(p_selected_source_item_ids, NULL) IS NOT NULL
     OR (SELECT count(DISTINCT x) FROM unnest(p_selected_source_item_ids) x) <> selected
     OR p_range_starts IS NULL OR p_range_ends IS NULL
     OR cardinality(p_range_starts) <> selected OR cardinality(p_range_ends) <> selected THEN
    RAISE EXCEPTION 'REPLAY_SELECTION_INVALID' USING ERRCODE='22023';
  END IF;
  IF EXISTS (
    SELECT 1 FROM unnest(p_range_starts, p_range_ends) AS s(rs, re)
     WHERE (s.rs IS NULL) <> (s.re IS NULL) OR s.rs < 0 OR s.re <= s.rs
  ) THEN
    RAISE EXCEPTION 'REPLAY_SELECTION_INVALID' USING ERRCODE='22023';
  END IF;

  SELECT m.* INTO manifest FROM public.replay_source_manifest_versions m
    JOIN public.replays r ON r.id = m.replay_id
   WHERE m.id = p_source_manifest_version_id AND m.replay_id = p_replay_id AND r.created_by_user_id = u;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'REPLAY_CONTRADICTORY_STATE' USING ERRCODE='P0001';
  END IF;

  -- REPLAY-RECOVERY-01 (0209, §5): a Personal identity is a unit or, source-first, a conversation turn; a turn is selected whole.
  -- EVERY SELECTED IDENTITY IS AN ITEM OF THIS EXACT MANIFEST. An identity
  -- outside the authorized universe the manifest captured is not a selection.
  SELECT count(*)::integer INTO matched
    FROM public.replay_source_manifest_items mi
   WHERE mi.manifest_version_id = manifest.id
     AND coalesce(mi.personal_conversation_unit_id, mi.personal_source_turn_id, mi.shared_material_id, mi.public_package_item_id)
         = ANY(p_selected_source_item_ids);
  IF matched <> selected THEN
    RAISE EXCEPTION 'REPLAY_SELECTION_INVALID' USING ERRCODE='22023';
  END IF;

  -- A RANGE IS A SOURCE-NATIVE ANCHOR INSIDE A TEXT ITEM, bounded by the exact
  -- current length of that item; audio identity takes no code-point range here.
  IF EXISTS (
    SELECT 1
      FROM unnest(p_selected_source_item_ids, p_range_starts, p_range_ends) AS s(sid, rs, re)
      JOIN public.replay_source_manifest_items mi
        ON mi.manifest_version_id = manifest.id
       AND coalesce(mi.personal_conversation_unit_id, mi.personal_source_turn_id, mi.shared_material_id, mi.public_package_item_id) = s.sid
      LEFT JOIN public.conversation_units cu ON cu.id = mi.personal_conversation_unit_id
      LEFT JOIN public.shared_world_text_material_bodies t ON t.material_id = mi.shared_material_id
      LEFT JOIN public.public_experience_text_derivative_bodies pb ON pb.package_item_id = mi.public_package_item_id
     WHERE s.rs IS NOT NULL
       AND (mi.original_medium <> 'ORIGINAL_TEXT'
            OR s.re > coalesce(cu.source_span_end - cu.source_span_start, length(t.body_text), length(pb.public_text_body), -1))
  ) THEN
    RAISE EXCEPTION 'REPLAY_SELECTION_INVALID' USING ERRCODE='22023';
  END IF;

  SELECT count(*)::integer INTO whole FROM unnest(p_range_starts) AS s(rs) WHERE s.rs IS NULL;
  -- CONTIGUITY IN THE CAPTURED SOURCE UNIVERSE, derived: the selected items'
  -- universe ranks form one unbroken run, or they do not.
  SELECT (max(mi.source_universe_rank) - min(mi.source_universe_rank) + 1 = selected) INTO contiguous
    FROM public.replay_source_manifest_items mi
   WHERE mi.manifest_version_id = manifest.id
     AND coalesce(mi.personal_conversation_unit_id, mi.personal_source_turn_id, mi.shared_material_id, mi.public_package_item_id)
         = ANY(p_selected_source_item_ids);

  -- FULL_SOURCE IS PROVEN OR REFUSED. Never downgraded silently, never taken on
  -- the caller's word: the manifest must have captured the complete authorized
  -- universe and every item must be selected whole with no gap.
  IF p_requested_coverage_class = 'FULL_SOURCE'
     AND NOT (manifest.universe_complete AND selected = manifest.item_count AND whole = selected AND contiguous) THEN
    RAISE EXCEPTION 'REPLAY_COVERAGE_NOT_PROVABLE' USING ERRCODE='22023',
      DETAIL='FULL_SOURCE requires the complete authorized source universe selected whole and without a gap; a selection that omits source may never claim it.';
  END IF;

  INSERT INTO public.replay_selection_spec_versions
    (id, replay_id, source_manifest_version_id, manifest_universe_complete, selection_revision,
     selection_method, coverage_class, manifest_item_count, selected_item_count, whole_item_count,
     source_contiguous, created_at)
  VALUES (p_selection_spec_version_id, p_replay_id, manifest.id, manifest.universe_complete, p_selection_revision,
          'EXPLICIT_RESOLVED_ANCHORS', p_requested_coverage_class, manifest.item_count, selected, whole,
          contiguous, p_selection_instant);

  INSERT INTO public.replay_selection_spec_items
    (selection_spec_version_id, source_manifest_version_id, source_item_ordinal, selected_ordinal,
     anchor_kind, range_start, range_end)
  SELECT p_selection_spec_version_id, manifest.id, mi.source_item_ordinal,
         (row_number() OVER (ORDER BY mi.source_item_ordinal))::integer,
         CASE WHEN s.rs IS NULL THEN 'WHOLE_ITEM' ELSE 'TEXT_CODE_POINT_RANGE' END,
         s.rs, s.re
    FROM unnest(p_selected_source_item_ids, p_range_starts, p_range_ends) AS s(sid, rs, re)
    JOIN public.replay_source_manifest_items mi
      ON mi.manifest_version_id = manifest.id
     AND coalesce(mi.personal_conversation_unit_id, mi.personal_source_turn_id, mi.shared_material_id, mi.public_package_item_id) = s.sid
   ORDER BY mi.source_item_ordinal;

  RETURN QUERY SELECT p_requested_coverage_class, selected, contiguous;
END$$;

-- Forward-replaced from 0103_replay_preview_finalization_runtime_v1.sql (substitution "build-projection" in database/replay-recovery-0209-substitutions.mjs).
CREATE OR REPLACE FUNCTION public.build_replay_analytical_projection_v1(
  p_replay_id uuid,
  p_projection_version_id uuid,
  p_projection_revision integer,
  p_selection_spec_version_id uuid,
  p_projection_instant timestamptz
) RETURNS TABLE(built_point_count integer, built_projection_digest text)
LANGUAGE plpgsql SECURITY DEFINER VOLATILE SET search_path='' AS $$
DECLARE
  u uuid := auth.uid();
  spec public.replay_selection_spec_versions;
  manifest public.replay_source_manifest_versions;
  item record;
  projected record;
  ordinals integer[] := ARRAY[]::integer[];
  item_ordinals integer[] := ARRAY[]::integer[];
  positions integer[] := ARRAY[]::integer[];
  seals boolean[] := ARRAY[]::boolean[];
  heads integer[] := ARRAY[]::integer[];
  worlds bigint[] := ARRAY[]::bigint[];
  sequences bigint[] := ARRAY[]::bigint[];
  point_digests text[] := ARRAY[]::text[];
  tokens text[] := ARRAY[]::text[];
  point_ref text;
  total text;
  -- REPLAY-RECOVERY-01 (0209, §6 / §7): each point's analytical state, and the sealed position a held point shows.
  states text[] := ARRAY[]::text[];
  helds integer[] := ARRAY[]::integer[];
  state text;
  held integer;
  live integer;
  source_first boolean;
  prefix_turns uuid[];
  prefix_held integer[];
BEGIN
  IF u IS NULL THEN
    RAISE EXCEPTION 'REPLAY_AUTHENTICATION_REQUIRED' USING ERRCODE='42501';
  END IF;
  IF p_replay_id IS NULL OR p_projection_version_id IS NULL OR p_projection_revision IS NULL
     OR p_selection_spec_version_id IS NULL OR p_projection_instant IS NULL THEN
    RAISE EXCEPTION 'REPLAY_COMMAND_INVALID' USING ERRCODE='22023';
  END IF;
  SELECT sp.* INTO spec FROM public.replay_selection_spec_versions sp
    JOIN public.replays r ON r.id = sp.replay_id
   WHERE sp.id = p_selection_spec_version_id AND sp.replay_id = p_replay_id AND r.created_by_user_id = u;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'REPLAY_CONTRADICTORY_STATE' USING ERRCODE='P0001';
  END IF;
  SELECT m.* INTO manifest FROM public.replay_source_manifest_versions m
   WHERE m.id = spec.source_manifest_version_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'REPLAY_CONTRADICTORY_STATE' USING ERRCODE='P0001';
  END IF;

  -- THE REPOSITORY CENSUS, AS A REFUSAL. The canonical time-indexed,
  -- knowledge-time-truthful, version-valid, deterministically revalidatable,
  -- hindsight-free analytical state this repository actually has belongs to a
  -- covered Personal Session. A Shared QANDEEL_ANALYSIS history item is SOURCE
  -- CONTENT in a Shared World and a bounded Public derivative is PUBLIC SOURCE
  -- MATERIAL; neither is a historical analytical projection of QANDEEL, and
  -- neither is turned into one here to make the classes look symmetrical. The
  -- I-06A DRAFT of such a Replay stays exactly as valid as it was.
  IF manifest.source_class <> 'MY_WORLD' THEN
    RAISE EXCEPTION 'REPLAY_ANALYTICAL_PROJECTION_UNAVAILABLE' USING ERRCODE='0A000',
      DETAIL='No canonical historical analytical projection exists for this source class, and none is invented here: a Replay may remain a valid private draft without one.';
  END IF;

  -- EVERY POINT IS DERIVED FIRST, AND ONLY THEN IS ANYTHING WRITTEN. The
  -- version row carries the digest of the whole projection, so it cannot exist
  -- before every point is known; deriving first and writing once is what keeps
  -- these relations append-only for every role with no guard ever lifted.
  -- REPLAY-RECOVERY-01 (0209, §6 / §7): NO MOMENT IS REFUSED FOR ITS ANALYSIS. A sealed coordinate binds its own canonical
  -- projection (OWN). The open Live Head is never frozen: its point HOLDS the latest sealed position before it, so
  -- nothing is shown that QANDEEL had not understood by then and nothing at the open head is ever bound (HELD). A
  -- source-first turn whose analysis never committed holds the latest sealed analysis of the conversation up to
  -- it in source order (HELD); with none, the point is ABSENT - no analysis is fabricated, and the turn is still
  -- replayed. A held point never moves later: newly committed analysis enters only a newly opened Replay.
  source_first := manifest.personal_source_basis IS NOT DISTINCT FROM 'SOURCE_TURNS';
  SELECT c.current_sp INTO live FROM public.session_semantic_clocks c
   WHERE c.session_id = manifest.personal_session_id AND c.user_id = u;
  IF source_first THEN
    SELECT array_agg(x.turn_id ORDER BY x.source_rank), array_agg(x.prefix ORDER BY x.source_rank)
      INTO prefix_turns, prefix_held
      FROM (SELECT s.turn_id, s.source_rank,
                   max(CASE WHEN s.analytical_position IS NOT NULL
                            THEN least(s.analytical_position, coalesce(live, 0) - 1) END)
                     OVER (ORDER BY s.source_rank ROWS UNBOUNDED PRECEDING) AS prefix
              FROM replay_private.personal_source_turns_v1(manifest.personal_session_id, u) s) x;
  END IF;
  FOR item IN
    SELECT si.selected_ordinal, si.source_item_ordinal, mi.personal_session_position AS represented_tc,
           mi.personal_source_turn_id AS source_turn
      FROM public.replay_selection_spec_items si
      JOIN public.replay_source_manifest_items mi
        ON mi.manifest_version_id = si.source_manifest_version_id
       AND mi.source_item_ordinal = si.source_item_ordinal
     WHERE si.selection_spec_version_id = spec.id
     ORDER BY si.selected_ordinal
  LOOP
    state := 'OWN';
    held := NULL;
    IF item.represented_tc IS NOT NULL THEN
      BEGIN
        SELECT * INTO projected
          FROM public.get_session_historical_projection_v1(manifest.personal_session_id, item.represented_tc);
      EXCEPTION WHEN OTHERS THEN
        IF NOT source_first THEN
          RAISE EXCEPTION 'REPLAY_ANALYTICAL_PROJECTION_UNAVAILABLE' USING ERRCODE='0A000',
            DETAIL='The canonical historical projection is unavailable at a represented coordinate of this Replay; no analytical state is reconstructed from current rows.';
        END IF;
        state := 'ABSENT';
      END;
      IF state = 'OWN' THEN
        IF projected.tc IS NULL THEN
          IF NOT source_first THEN
            RAISE EXCEPTION 'REPLAY_ANALYTICAL_PROJECTION_UNAVAILABLE' USING ERRCODE='0A000';
          END IF;
          state := 'ABSENT';
        ELSIF NOT projected.sealed THEN
          -- A SEALED COORDINATE, OR A HELD ONE. Migration 0072: the result is stable for a sealed TC and may
          -- legitimately evolve while TC is the open head, so the open head is never frozen: it holds the
          -- position before it, which is sealed.
          state := 'HELD';
          held := projected.live_head - 1;
        END IF;
      END IF;
    ELSE
      state := 'HELD';
      held := prefix_held[array_position(prefix_turns, item.source_turn)];
    END IF;
    IF state = 'HELD' AND (held IS NULL OR held < 1) THEN
      state := 'ABSENT';
    ELSIF state = 'HELD' THEN
      BEGIN
        SELECT * INTO projected FROM public.get_session_historical_projection_v1(manifest.personal_session_id, held);
      EXCEPTION WHEN OTHERS THEN
        IF NOT source_first THEN
          RAISE EXCEPTION 'REPLAY_ANALYTICAL_PROJECTION_UNAVAILABLE' USING ERRCODE='0A000';
        END IF;
        state := 'ABSENT';
      END;
      IF state = 'HELD' THEN
        IF projected.tc IS DISTINCT FROM held OR projected.sealed IS NOT TRUE THEN
          IF NOT source_first THEN
            RAISE EXCEPTION 'REPLAY_ANALYTICAL_PROJECTION_UNAVAILABLE' USING ERRCODE='0A000';
          END IF;
          state := 'ABSENT';
        END IF;
      END IF;
    END IF;

    IF state = 'ABSENT' THEN
      held := NULL;
      point_ref := 'sha256:' || encode(sha256(convert_to('QANDEEL_REPLAY_ANALYTICAL_POINT_ABSENT_V1', 'UTF8')), 'hex');
      seals := seals || false;
      heads := heads || coalesce(live, 0);
      worlds := worlds || 0::bigint;
      sequences := sequences || 0::bigint;
    ELSE
      point_ref := public.replay_analytical_projection_point_digest_v1(
        projected.tc, projected.emerging_focuses, projected.live_focus, projected.threads,
        projected.thread_reading_appearances, projected.readings, projected.reading_relations,
        projected.evidence_participations, projected.materials, projected.gaps,
        projected.questions, projected.question_appearances, projected.confidences);
      seals := seals || projected.sealed;
      heads := heads || projected.live_head;
      worlds := worlds || (projected.revision ->> 'worldVersion')::bigint;
      sequences := sequences || (projected.revision ->> 'sameSpEventSequence')::bigint;
    END IF;

    ordinals := ordinals || item.selected_ordinal;
    item_ordinals := item_ordinals || item.source_item_ordinal;
    positions := positions || item.represented_tc;
    states := states || state;
    helds := helds || held;
    point_digests := point_digests || point_ref;
    -- An OWN point keeps the 0103 token, byte for byte; a held or absent point says so in its own token.
    tokens := tokens || CASE state
      WHEN 'OWN' THEN item.selected_ordinal::text || '@' || item.represented_tc::text || ':' || point_ref
      WHEN 'HELD' THEN item.selected_ordinal::text || '@' || coalesce(item.represented_tc::text, '-') || '~H'
                       || held::text || ':' || point_ref
      ELSE item.selected_ordinal::text || '@' || coalesce(item.represented_tc::text, '-') || '~A:' || point_ref END;
  END LOOP;

  IF cardinality(tokens) <> spec.selected_item_count THEN
    RAISE EXCEPTION 'REPLAY_CONTRADICTORY_STATE' USING ERRCODE='P0001',
      DETAIL='The projection covered a different number of points than the selection declares.';
  END IF;
  total := public.replay_analytical_projection_version_digest_v1(tokens);

  INSERT INTO public.replay_analytical_projection_versions
    (id, replay_id, source_manifest_version_id, selection_spec_version_id, projection_revision,
     source_class, projection_capability, projection_schema_id, point_count, projection_digest, created_at)
  VALUES (p_projection_version_id, p_replay_id, manifest.id, spec.id, p_projection_revision,
          'MY_WORLD', 'PERSONAL_SESSION_HISTORICAL_PROJECTION', 'QANDEEL_REPLAY_ANALYTICAL_PROJECTION_V1',
          spec.selected_item_count, total, p_projection_instant);

  INSERT INTO public.replay_analytical_projection_points
    (projection_version_id, selected_ordinal, selection_spec_version_id, source_manifest_version_id,
     source_item_ordinal, represented_session_position, projection_sealed, projection_live_head,
     projection_world_version, projection_same_sp_event_sequence, point_digest,
     analysis_state, held_session_position)
  -- The canonical projection's OWN sealed answer is carried, never a constant:
  -- REPLAY-RECOVERY-01 (0209): OWN and HELD points carry the sealed answer of the position they show (the 0209 CHECKs refuse an
  -- unsealed one and any point at the open head); only an ABSENT point, which binds no analysis, is unsealed.
  SELECT p_projection_version_id, x.ord, spec.id, manifest.id, x.item_ord, x.tc,
         x.is_sealed, x.head, x.world, x.seq, x.point_ref, x.state, x.held
    FROM unnest(ordinals, item_ordinals, positions, seals, heads, worlds, sequences, point_digests, states, helds)
         AS x(ord, item_ord, tc, is_sealed, head, world, seq, point_ref, state, held);

  RETURN QUERY SELECT spec.selected_item_count, total;
END$$;

-- Forward-replaced from 0195_s8b_07_replay_original_audio_source_truth_v1.sql (substitution "render-contract" in database/replay-recovery-0209-substitutions.mjs).
CREATE OR REPLACE FUNCTION public.build_replay_render_contract_v1(
  p_replay_id uuid,
  p_contract_version_id uuid,
  p_contract_revision integer,
  p_analytical_projection_version_id uuid,
  p_contract_instant timestamptz
) RETURNS TABLE(built_contract_digest text, built_discontinuity_count integer)
LANGUAGE plpgsql SECURITY DEFINER VOLATILE SET search_path='' AS $$
DECLARE
  u uuid := auth.uid();
  projection public.replay_analytical_projection_versions;
  gaps integer;
  unsafe integer;
  assessed integer;
  nontext integer;
  contract_ref text;
  -- S8B-07 CP1-A (0195): the source window binding of an original-audio selection, or its refusal.
  binding text;
  cause text;
BEGIN
  IF u IS NULL THEN
    RAISE EXCEPTION 'REPLAY_AUTHENTICATION_REQUIRED' USING ERRCODE='42501';
  END IF;
  IF p_replay_id IS NULL OR p_contract_version_id IS NULL OR p_contract_revision IS NULL
     OR p_analytical_projection_version_id IS NULL OR p_contract_instant IS NULL THEN
    RAISE EXCEPTION 'REPLAY_COMMAND_INVALID' USING ERRCODE='22023';
  END IF;
  SELECT v.* INTO projection FROM public.replay_analytical_projection_versions v
    JOIN public.replays r ON r.id = v.replay_id
   WHERE v.id = p_analytical_projection_version_id AND v.replay_id = p_replay_id
     AND r.created_by_user_id = u;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'REPLAY_CONTRADICTORY_STATE' USING ERRCODE='P0001';
  END IF;

  -- EVERY SELECTED CUT IS PROVEN SAFE, or the contract cannot truthfully claim
  -- WHOLE_ITEM_ONLY_PROVEN_SAFE.
  SELECT count(*)::integer, count(*) FILTER (WHERE a.assessment_result <> 'SAFE')::integer
    INTO assessed, unsafe
    FROM public.replay_semantic_cut_assessments a
   WHERE a.selection_spec_version_id = projection.selection_spec_version_id;
  IF assessed <> projection.point_count OR unsafe > 0 THEN
    RAISE EXCEPTION 'REPLAY_SEMANTIC_CUT_UNSAFE' USING ERRCODE='0A000',
      DETAIL='A selected cut is not proven to preserve negation, qualification, attribution and clause context. Widen the selection through an explicit new draft revision; a Replay never widens a selection silently.';
  END IF;

  SELECT count(*)::integer INTO nontext
    FROM public.replay_selection_spec_items si
    JOIN public.replay_source_manifest_items mi
      ON mi.manifest_version_id = si.source_manifest_version_id
     AND mi.source_item_ordinal = si.source_item_ordinal
   WHERE si.selection_spec_version_id = projection.selection_spec_version_id
     AND mi.original_medium <> 'ORIGINAL_TEXT';

  SELECT count(*)::integer INTO gaps FROM public.replay_temporal_discontinuities d
   WHERE d.selection_spec_version_id = projection.selection_spec_version_id;

  -- S8B-07 CP1-A (0195): AN ORIGINAL-AUDIO SELECTION IS BOUND TO ITS EXACT WINDOWS, OR IT IS REFUSED. Every window must
  -- resolve (anchor, readable recording, the role's track, whole turn, full coverage); there is no V1 fallback, nothing
  -- is reclassified as text, and an absent original medium is never fabricated.
  -- REPLAY-RECOVERY-01 (0209, §16): a source-first Replay is always bound to its source windows (V2), a text-only one with
  -- none, so every source-first Replay plays and exports on the one presentation clock. A spoken turn whose
  -- recording can no longer be read reaches here as its words (final decision 2: 0209 section 2): presented
  -- as words and said to be so, never as a spoken event, so no window is asked of it.
  IF nontext > 0 OR EXISTS (SELECT 1 FROM public.replay_source_manifest_versions m
                             WHERE m.id = projection.source_manifest_version_id AND m.personal_source_basis = 'SOURCE_TURNS') THEN
    SELECT b.binding_digest, b.refusal_cause INTO binding, cause
      FROM public.replay_derive_source_window_binding_v1(projection.selection_spec_version_id, u) b;
    IF binding IS NULL THEN
      RAISE EXCEPTION 'REPLAY_RENDER_MEDIUM_UNAVAILABLE' USING ERRCODE='0A000',
        DETAIL='REPLAY_SOURCE_WINDOW_' || coalesce(cause, 'UNRESOLVED') || ': a selected original-audio item does not resolve to a readable, covered, whole-turn window of its own track. An absent original medium is never fabricated, and a transcript is never promoted to an original spoken event.';
    END IF;
    contract_ref := public.replay_render_contract_digest_v2(
      p_replay_id, projection.source_manifest_version_id, projection.selection_spec_version_id,
      projection.id, projection.projection_digest, 'QANDEEL_REPLAY_RENDER_CONTRACT_V2',
      'ORIGINAL_MEDIA_PRESERVED', 'PRESERVE_ORIGINAL_MEDIUM_ONLY', 'EXACT_SOURCE_TEXT_AUDIO_TRANSCRIPT_DERIVED',
      'WHOLE_ITEM_ONLY_PROVEN_SAFE', 'PERCEPTIBLE_DISCONTINUITY_REQUIRED', 'ORIGINAL_SOURCE_CLOCK_WITH_DECLARED_TEXT_PACING',
      'BOUND_HISTORICAL_PROJECTION_DIGEST', 'EMPHASIS_WITHOUT_MEANING_CREATION', 'EXPLANATORY_MOTION_ONLY',
      'DERIVED_CAPTION_DISTINCT_FROM_SOURCE', 'EQUIVALENT_TRUTH_REQUIRED', 'EQUIVALENT_TRUTH_REQUIRED',
      'NO_EDITORIAL_ANNOTATION', gaps, projection.point_count, binding);
    INSERT INTO public.replay_render_contract_versions
      (id, replay_id, source_manifest_version_id, selection_spec_version_id,
       analytical_projection_version_id, contract_revision, contract_schema_id, source_medium_class,
       original_medium_policy, source_text_policy, semantic_cut_policy, temporal_discontinuity_policy,
       timing_integrity_policy, analytical_projection_policy, camera_emphasis_policy, motion_policy,
       caption_provenance_policy, accessibility_parity_policy, reduced_motion_parity_policy,
       editorial_annotation_policy, discontinuity_count, contract_digest, created_at, source_window_binding_digest)
    VALUES (p_contract_version_id, p_replay_id, projection.source_manifest_version_id,
            projection.selection_spec_version_id, projection.id, p_contract_revision,
            'QANDEEL_REPLAY_RENDER_CONTRACT_V2', 'ORIGINAL_MEDIA_PRESERVED',
            'PRESERVE_ORIGINAL_MEDIUM_ONLY', 'EXACT_SOURCE_TEXT_AUDIO_TRANSCRIPT_DERIVED', 'WHOLE_ITEM_ONLY_PROVEN_SAFE',
            'PERCEPTIBLE_DISCONTINUITY_REQUIRED', 'ORIGINAL_SOURCE_CLOCK_WITH_DECLARED_TEXT_PACING',
            'BOUND_HISTORICAL_PROJECTION_DIGEST', 'EMPHASIS_WITHOUT_MEANING_CREATION',
            'EXPLANATORY_MOTION_ONLY', 'DERIVED_CAPTION_DISTINCT_FROM_SOURCE',
            'EQUIVALENT_TRUTH_REQUIRED', 'EQUIVALENT_TRUTH_REQUIRED', 'NO_EDITORIAL_ANNOTATION',
            gaps, contract_ref, p_contract_instant, binding);
    RETURN QUERY SELECT contract_ref, gaps;
    RETURN;
  END IF;

  contract_ref := public.replay_render_contract_digest_v1(
    p_replay_id, projection.source_manifest_version_id, projection.selection_spec_version_id,
    projection.id, projection.projection_digest, 'QANDEEL_REPLAY_RENDER_CONTRACT_V1',
    'ORIGINAL_TEXT_ONLY', 'PRESERVE_ORIGINAL_MEDIUM_ONLY', 'EXACT_SOURCE_TEXT',
    'WHOLE_ITEM_ONLY_PROVEN_SAFE', 'PERCEPTIBLE_DISCONTINUITY_REQUIRED', 'PRESENTATION_PACING_DECLARED',
    'BOUND_HISTORICAL_PROJECTION_DIGEST', 'EMPHASIS_WITHOUT_MEANING_CREATION', 'EXPLANATORY_MOTION_ONLY',
    'DERIVED_CAPTION_DISTINCT_FROM_SOURCE', 'EQUIVALENT_TRUTH_REQUIRED', 'EQUIVALENT_TRUTH_REQUIRED',
    'NO_EDITORIAL_ANNOTATION', gaps, projection.point_count);

  INSERT INTO public.replay_render_contract_versions
    (id, replay_id, source_manifest_version_id, selection_spec_version_id,
     analytical_projection_version_id, contract_revision, contract_schema_id, source_medium_class,
     original_medium_policy, source_text_policy, semantic_cut_policy, temporal_discontinuity_policy,
     timing_integrity_policy, analytical_projection_policy, camera_emphasis_policy, motion_policy,
     caption_provenance_policy, accessibility_parity_policy, reduced_motion_parity_policy,
     editorial_annotation_policy, discontinuity_count, contract_digest, created_at)
  VALUES (p_contract_version_id, p_replay_id, projection.source_manifest_version_id,
          projection.selection_spec_version_id, projection.id, p_contract_revision,
          'QANDEEL_REPLAY_RENDER_CONTRACT_V1', 'ORIGINAL_TEXT_ONLY',
          'PRESERVE_ORIGINAL_MEDIUM_ONLY', 'EXACT_SOURCE_TEXT', 'WHOLE_ITEM_ONLY_PROVEN_SAFE',
          'PERCEPTIBLE_DISCONTINUITY_REQUIRED', 'PRESENTATION_PACING_DECLARED',
          'BOUND_HISTORICAL_PROJECTION_DIGEST', 'EMPHASIS_WITHOUT_MEANING_CREATION',
          'EXPLANATORY_MOTION_ONLY', 'DERIVED_CAPTION_DISTINCT_FROM_SOURCE',
          'EQUIVALENT_TRUTH_REQUIRED', 'EQUIVALENT_TRUTH_REQUIRED', 'NO_EDITORIAL_ANNOTATION',
          gaps, contract_ref, p_contract_instant);

  RETURN QUERY SELECT contract_ref, gaps;
END$$;

-- Forward-replaced from 0195_s8b_07_replay_original_audio_source_truth_v1.sql (substitution "truth-currency" in database/replay-recovery-0209-substitutions.mjs).
CREATE OR REPLACE FUNCTION public.derive_replay_version_truth_currency_v1(p_replay_version_id uuid)
RETURNS TABLE(currency_state text, divergence_class text)
LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path='' AS $$
DECLARE
  version public.replay_versions;
  projection public.replay_analytical_projection_versions;
  contract public.replay_render_contract_versions;
  manifest public.replay_source_manifest_versions;
  point record;
  projected record;
  recomputed text;
  assessed integer;
  unsafe integer;
  -- S8B-07 CP1-A (0195): the creator, and the binding re-derived from current source metadata.
  creator uuid;
  rebound record;
BEGIN
  IF p_replay_version_id IS NULL THEN
    RAISE EXCEPTION 'REPLAY_COMMAND_INVALID' USING ERRCODE='22023';
  END IF;
  SELECT v.* INTO version FROM public.replay_versions v WHERE v.id = p_replay_version_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'REPLAY_NOT_AVAILABLE' USING ERRCODE='P0002';
  END IF;
  SELECT p.* INTO projection FROM public.replay_analytical_projection_versions p
   WHERE p.id = version.analytical_projection_version_id;
  SELECT c.* INTO contract FROM public.replay_render_contract_versions c
   WHERE c.id = version.render_contract_version_id;
  SELECT m.* INTO manifest FROM public.replay_source_manifest_versions m
   WHERE m.id = version.source_manifest_version_id;

  -- Semantic Cut Safety, still complete and still entirely SAFE.
  SELECT count(*)::integer, count(*) FILTER (WHERE a.assessment_result <> 'SAFE')::integer
    INTO assessed, unsafe
    FROM public.replay_semantic_cut_assessments a
   WHERE a.selection_spec_version_id = version.selection_spec_version_id;
  IF assessed <> projection.point_count OR unsafe > 0 THEN
    RETURN QUERY SELECT 'DIVERGED'::text, 'CUT_UNSAFE'::text; RETURN;
  END IF;

  -- The analytical projection, re-derived at every represented coordinate.
  FOR point IN
    SELECT pt.* FROM public.replay_analytical_projection_points pt
     WHERE pt.projection_version_id = projection.id
     ORDER BY pt.selected_ordinal
  LOOP
    -- REPLAY-RECOVERY-01 (0209, §7): an ABSENT point binds no analysis and stays absent; a HELD point is current while its held
    -- (sealed) position still projects to the digest it bound.
    CONTINUE WHEN point.analysis_state = 'ABSENT';
    BEGIN
      SELECT * INTO projected
        FROM public.get_session_historical_projection_v1(manifest.personal_session_id,
                                                        coalesce(point.held_session_position, point.represented_session_position));
    EXCEPTION WHEN OTHERS THEN
      RETURN QUERY SELECT 'DIVERGED'::text, 'PROJECTION_UNAVAILABLE'::text; RETURN;
    END;
    IF projected IS NULL OR NOT projected.sealed THEN
      RETURN QUERY SELECT 'DIVERGED'::text, 'PROJECTION_UNSEALED'::text; RETURN;
    END IF;
    recomputed := public.replay_analytical_projection_point_digest_v1(
      projected.tc, projected.emerging_focuses, projected.live_focus, projected.threads,
      projected.thread_reading_appearances, projected.readings, projected.reading_relations,
      projected.evidence_participations, projected.materials, projected.gaps,
      projected.questions, projected.question_appearances, projected.confidences);
    IF recomputed IS DISTINCT FROM point.point_digest THEN
      RETURN QUERY SELECT 'DIVERGED'::text, 'PROJECTION_MOVED'::text; RETURN;
    END IF;
  END LOOP;

  -- The render contract, re-derived from its own bound composition.
  IF contract.contract_schema_id = 'QANDEEL_REPLAY_RENDER_CONTRACT_V2' THEN
    -- S8B-07 CP1-A (0195): a V2 contract is current only while its windows still re-derive to the binding it stored, and
    -- its digest still commits that binding. A refusal (unreadable, uncovered, partial, no anchor) is a moved contract.
    SELECT r.created_by_user_id INTO creator FROM public.replays r WHERE r.id = contract.replay_id;
    SELECT b.binding_digest, b.refusal_cause INTO rebound
      FROM public.replay_derive_source_window_binding_v1(contract.selection_spec_version_id, creator) b;
    IF rebound.binding_digest IS NULL
       OR rebound.binding_digest IS DISTINCT FROM contract.source_window_binding_digest THEN
      RETURN QUERY SELECT 'DIVERGED'::text, 'RENDER_CONTRACT_MOVED'::text; RETURN;
    END IF;
    recomputed := public.replay_render_contract_digest_v2(
      contract.replay_id, contract.source_manifest_version_id, contract.selection_spec_version_id,
      contract.analytical_projection_version_id, projection.projection_digest, contract.contract_schema_id,
      contract.source_medium_class, contract.original_medium_policy, contract.source_text_policy,
      contract.semantic_cut_policy, contract.temporal_discontinuity_policy, contract.timing_integrity_policy,
      contract.analytical_projection_policy, contract.camera_emphasis_policy, contract.motion_policy,
      contract.caption_provenance_policy, contract.accessibility_parity_policy,
      contract.reduced_motion_parity_policy, contract.editorial_annotation_policy,
      contract.discontinuity_count, projection.point_count, contract.source_window_binding_digest);
  ELSE
  recomputed := public.replay_render_contract_digest_v1(
    contract.replay_id, contract.source_manifest_version_id, contract.selection_spec_version_id,
    contract.analytical_projection_version_id, projection.projection_digest, contract.contract_schema_id,
    contract.source_medium_class, contract.original_medium_policy, contract.source_text_policy,
    contract.semantic_cut_policy, contract.temporal_discontinuity_policy, contract.timing_integrity_policy,
    contract.analytical_projection_policy, contract.camera_emphasis_policy, contract.motion_policy,
    contract.caption_provenance_policy, contract.accessibility_parity_policy,
    contract.reduced_motion_parity_policy, contract.editorial_annotation_policy,
    contract.discontinuity_count, projection.point_count);
  END IF;
  IF recomputed IS DISTINCT FROM contract.contract_digest THEN
    RETURN QUERY SELECT 'DIVERGED'::text, 'RENDER_CONTRACT_MOVED'::text; RETURN;
  END IF;
  IF (SELECT count(*)::integer FROM public.replay_temporal_discontinuities d
       WHERE d.selection_spec_version_id = version.selection_spec_version_id)
     <> contract.discontinuity_count THEN
    RETURN QUERY SELECT 'DIVERGED'::text, 'RENDER_CONTRACT_MOVED'::text; RETURN;
  END IF;

  RETURN QUERY SELECT 'CURRENT'::text, NULL::text;
END$$;

-- Forward-replaced from 0195_s8b_07_replay_original_audio_source_truth_v1.sql (substitution "source-currency" in database/replay-recovery-0209-substitutions.mjs).
CREATE OR REPLACE FUNCTION public.derive_replay_source_manifest_currency_v1(p_source_manifest_version_id uuid)
 RETURNS TABLE(currency_state text, staleness_class text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  manifest public.replay_source_manifest_versions;
  creator uuid;
  visible uuid[];
BEGIN
  IF p_source_manifest_version_id IS NULL THEN
    RAISE EXCEPTION 'REPLAY_COMMAND_INVALID' USING ERRCODE='22023';
  END IF;
  SELECT m.* INTO manifest FROM public.replay_source_manifest_versions m
   WHERE m.id = p_source_manifest_version_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'REPLAY_NOT_AVAILABLE' USING ERRCODE='P0002';
  END IF;
  SELECT r.created_by_user_id INTO creator FROM public.replays r WHERE r.id = manifest.replay_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'REPLAY_CONTRADICTORY_STATE' USING ERRCODE='P0001';
  END IF;

  IF manifest.source_class = 'MY_WORLD' THEN
    IF EXISTS (
      SELECT 1 FROM public.replay_source_manifest_items i
       WHERE i.manifest_version_id = manifest.id AND i.personal_conversation_unit_id IS NOT NULL
         AND NOT EXISTS (SELECT 1 FROM public.conversation_units cu
                          WHERE cu.id = i.personal_conversation_unit_id
                            AND cu.session_id = i.personal_session_id AND cu.user_id = creator
                            AND cu.session_position = i.personal_session_position)
    ) THEN
      RETURN QUERY SELECT 'STALE'::text, 'SOURCE_UNAVAILABLE'::text; RETURN;
    END IF;
    -- REPLAY-RECOVERY-01 (0209, §5): a source-first item is current while its turn is still an eligible turn of the creator in
    -- this Session, in the role and medium captured, and while its analytical binding (when it has one) is still a
    -- unit of that turn at that position.
    IF (SELECT count(*) FROM public.replay_source_manifest_items i
          JOIN replay_private.personal_source_turns_v1(manifest.personal_session_id, creator) s
            ON s.turn_id = i.personal_source_turn_id AND s.source_role = i.personal_source_role
           AND s.original_medium = i.original_medium
         WHERE i.manifest_version_id = manifest.id)
       <> (SELECT count(*) FROM public.replay_source_manifest_items i
            WHERE i.manifest_version_id = manifest.id AND i.personal_source_turn_id IS NOT NULL)
       OR EXISTS (SELECT 1 FROM public.replay_source_manifest_items i
                   WHERE i.manifest_version_id = manifest.id AND i.personal_source_turn_id IS NOT NULL
                     AND i.personal_session_position IS NOT NULL
                     AND NOT EXISTS (SELECT 1 FROM public.conversation_units cu
                                      WHERE cu.source_turn_id = i.personal_source_turn_id
                                        AND cu.session_id = i.personal_session_id AND cu.user_id = creator
                                        AND cu.session_position = i.personal_session_position)) THEN
      RETURN QUERY SELECT 'STALE'::text, 'SOURCE_UNAVAILABLE'::text; RETURN;
    END IF;
    IF EXISTS (
      SELECT 1 FROM public.replay_source_manifest_items i
        JOIN public.conversation_units cu ON cu.id = i.personal_conversation_unit_id
       WHERE i.manifest_version_id = manifest.id
         AND ('sha256:' || encode(sha256(convert_to(cu.committed_text, 'UTF8')), 'hex')) <> i.captured_source_digest
    ) OR EXISTS (
      SELECT 1 FROM public.replay_source_manifest_items i
        JOIN public.conversation_turns t ON t.id = i.personal_source_turn_id
       WHERE i.manifest_version_id = manifest.id
         AND ('sha256:' || encode(sha256(convert_to(t.content, 'UTF8')), 'hex')) <> i.captured_source_digest
    ) THEN
      RETURN QUERY SELECT 'STALE'::text, 'SOURCE_CHANGED'::text; RETURN;
    END IF;
    -- S8B-07 CP1-A (0195): an original-audio item is current only while its recording is readable by its creator now:
    -- stored, before its expiry instant (cut at the instant, whether or not the sweep has run), and with no due account
    -- erasure. A deleted, expired or erased recording makes the source unavailable.
    IF EXISTS (
      SELECT 1 FROM public.replay_source_manifest_items i
        LEFT JOIN public.conversation_units cu ON cu.id = i.personal_conversation_unit_id
        LEFT JOIN public.conversation_turn_voice_sources vs ON vs.turn_id = coalesce(i.personal_source_turn_id, cu.source_turn_id)
       WHERE i.manifest_version_id = manifest.id AND i.original_medium = 'ORIGINAL_AUDIO'
         AND (vs.turn_id IS NULL OR NOT voice_private.recording_readable_v1(creator, vs.recording_id))
    ) THEN
      RETURN QUERY SELECT 'STALE'::text, 'SOURCE_UNAVAILABLE'::text; RETURN;
    END IF;
  ELSIF manifest.source_class = 'SHARED_WORLD' THEN
    -- DEFENCE IN DEPTH, ANSWERED FIRST. The 0100 same-row guard makes a
    -- malformed binding unrepresentable at INSERT, and this derivation refuses
    -- to bless one anyway: a material and a history item that are each
    -- individually valid, but are not the SAME canonical event, describe a
    -- source that never happened. It can never read CURRENT, whatever the
    -- availability and digests of the independently named rows say.
    IF EXISTS (
      SELECT 1 FROM public.replay_source_manifest_items i
        LEFT JOIN public.shared_world_materials m
          ON m.id = i.shared_material_id AND m.world_id = i.shared_world_id
        LEFT JOIN public.shared_world_history_items h
          ON h.id = i.shared_history_item_id AND h.world_id = i.shared_world_id
       WHERE i.manifest_version_id = manifest.id
         AND (m.id IS NULL OR h.id IS NULL
              OR m.history_item_id IS DISTINCT FROM i.shared_history_item_id
              OR m.material_kind IS DISTINCT FROM i.shared_material_kind
              OR h.occurred_at IS DISTINCT FROM i.shared_occurred_at)
    ) THEN
      RETURN QUERY SELECT 'STALE'::text, 'SOURCE_CONTRADICTORY'::text; RETURN;
    END IF;
    IF EXISTS (
      SELECT 1 FROM public.replay_source_manifest_items i
        JOIN public.shared_world_history_items h ON h.id = i.shared_history_item_id
       WHERE i.manifest_version_id = manifest.id AND h.availability_state <> 'AVAILABLE'
    ) THEN
      RETURN QUERY SELECT 'STALE'::text, 'SOURCE_UNAVAILABLE'::text; RETURN;
    END IF;
    IF EXISTS (
      SELECT 1 FROM public.replay_source_manifest_items i
        JOIN public.shared_world_history_items h ON h.id = i.shared_history_item_id
        JOIN public.shared_world_materials m ON m.id = i.shared_material_id
        LEFT JOIN public.shared_world_text_material_bodies t ON t.material_id = m.id
        LEFT JOIN public.shared_world_voice_note_material_bodies vn ON vn.material_id = m.id
       WHERE i.manifest_version_id = manifest.id
         AND (h.availability_revision <> i.captured_availability_revision
              OR (t.material_id IS NULL AND vn.material_id IS NULL)
              OR ('sha256:' || encode(sha256(convert_to(
                    CASE WHEN m.material_kind = 'HUMAN_VOICE_NOTE'
                         THEN vn.audio_object_ref || E'\n' || coalesce(vn.transcript_text, '')
                         ELSE t.body_text END, 'UTF8')), 'hex')) IS DISTINCT FROM i.captured_source_digest)
    ) THEN
      RETURN QUERY SELECT 'STALE'::text, 'SOURCE_CHANGED'::text; RETURN;
    END IF;
    BEGIN
      SELECT array_agg(v.history_item_id) INTO visible
        FROM public.resolve_shared_world_history_visibility_v1(manifest.shared_world_id, creator) v;
    EXCEPTION WHEN OTHERS THEN
      RETURN QUERY SELECT 'STALE'::text, 'SOURCE_ACCESS_LOST'::text; RETURN;
    END;
    -- S6-02 (GATE-35 / D5): an Introduction-era item is not visible to any Replay, whenever it was captured.
    visible := shared_private.without_introduction_era_history_v1(manifest.shared_world_id, visible);
    IF EXISTS (
      SELECT 1 FROM public.replay_source_manifest_items i
       WHERE i.manifest_version_id = manifest.id
         AND NOT (i.shared_history_item_id = ANY(coalesce(visible, ARRAY[]::uuid[])))
    ) THEN
      RETURN QUERY SELECT 'STALE'::text, 'SOURCE_ACCESS_LOST'::text; RETURN;
    END IF;
  ELSE
    -- The same defence for the bounded Public derivative: an ordinal or a
    -- classification that does not belong to the exact package item named is a
    -- contradiction, never a current source.
    IF EXISTS (
      SELECT 1 FROM public.replay_source_manifest_items i
        LEFT JOIN public.publication_package_manifest_items it
          ON it.manifest_version_id = i.public_manifest_version_id
         AND it.package_item_id = i.public_package_item_id
       WHERE i.manifest_version_id = manifest.id
         AND (it.package_item_id IS NULL
              OR it.item_ordinal IS DISTINCT FROM i.public_item_ordinal
              OR it.derivative_classification IS DISTINCT FROM i.public_derivative_classification)
    ) THEN
      RETURN QUERY SELECT 'STALE'::text, 'SOURCE_CONTRADICTORY'::text; RETURN;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.public_experience_controllers c
                    WHERE c.experience_id = manifest.public_experience_id AND c.controller_user_id = creator) THEN
      RETURN QUERY SELECT 'STALE'::text, 'SOURCE_ACCESS_LOST'::text; RETURN;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.public_experiences e
                    WHERE e.id = manifest.public_experience_id
                      AND e.current_experience_version_id = manifest.public_experience_version_id
                      AND e.current_lifecycle IN ('DRAFT', 'READY_FOR_REVIEW', 'PUBLISHED')) THEN
      RETURN QUERY SELECT 'STALE'::text, 'SOURCE_VERSION_NOT_CURRENT'::text; RETURN;
    END IF;
    IF EXISTS (
      SELECT 1 FROM public.replay_source_manifest_items i
        LEFT JOIN public.publication_package_manifest_items it
          ON it.manifest_version_id = i.public_manifest_version_id AND it.package_item_id = i.public_package_item_id
        LEFT JOIN public.public_experience_text_derivative_bodies b ON b.package_item_id = it.package_item_id
       WHERE i.manifest_version_id = manifest.id
         AND (it.package_item_id IS NULL OR b.package_item_id IS NULL
              OR it.public_body_digest <> i.captured_source_digest)
    ) THEN
      RETURN QUERY SELECT 'STALE'::text, 'SOURCE_CHANGED'::text; RETURN;
    END IF;
  END IF;

  RETURN QUERY SELECT 'CURRENT'::text, NULL::text;
END$function$
;

-- Forward-replaced from 0195_s8b_07_replay_original_audio_source_truth_v1.sql (substitution "lock" in database/replay-recovery-0209-substitutions.mjs).
CREATE OR REPLACE FUNCTION public.replay_lock_source_manifest_v1(p_source_manifest_version_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER VOLATILE SET search_path='' AS $$
DECLARE
  u uuid := auth.uid();
  manifest public.replay_source_manifest_versions;
BEGIN
  IF u IS NULL THEN
    RAISE EXCEPTION 'REPLAY_AUTHENTICATION_REQUIRED' USING ERRCODE='42501';
  END IF;
  SELECT m.* INTO manifest FROM public.replay_source_manifest_versions m
    JOIN public.replays r ON r.id = m.replay_id
   WHERE m.id = p_source_manifest_version_id AND r.created_by_user_id = u;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'REPLAY_CONTRADICTORY_STATE' USING ERRCODE='P0001';
  END IF;
  IF manifest.source_class = 'MY_WORLD' THEN
    PERFORM 1 FROM public.session_semantic_clocks c
      WHERE c.session_id = manifest.personal_session_id AND c.user_id = u FOR SHARE;
    PERFORM 1 FROM public.conversation_units cu
      WHERE cu.id IN (SELECT i.personal_conversation_unit_id FROM public.replay_source_manifest_items i
                       WHERE i.manifest_version_id = manifest.id)
      ORDER BY cu.id FOR SHARE;
    -- S8B-07 CP1-A (0195): the recordings the original-audio items are bound to, after the units, ascending. An early
    -- deletion (FOR UPDATE) and this preview or finalization are serialized; the expiry needs no lock (it is cut at the
    -- instant), and a wait here never extends a recording's readability.
    PERFORM 1 FROM voice_private.recordings rec
      WHERE rec.id IN (SELECT vs.recording_id FROM public.replay_source_manifest_items i
                         -- REPLAY-RECOVERY-01 (0209): a source-first item names its turn directly.
                         LEFT JOIN public.conversation_units cu ON cu.id = i.personal_conversation_unit_id
                         JOIN public.conversation_turn_voice_sources vs ON vs.turn_id = coalesce(i.personal_source_turn_id, cu.source_turn_id)
                        WHERE i.manifest_version_id = manifest.id AND i.original_medium = 'ORIGINAL_AUDIO')
      ORDER BY rec.id FOR SHARE;
  ELSIF manifest.source_class = 'SHARED_WORLD' THEN
    PERFORM 1 FROM public.shared_worlds w WHERE w.id = manifest.shared_world_id FOR SHARE;
    PERFORM 1 FROM public.shared_world_materials m
      WHERE m.id IN (SELECT i.shared_material_id FROM public.replay_source_manifest_items i
                      WHERE i.manifest_version_id = manifest.id)
      ORDER BY m.id FOR SHARE;
    PERFORM 1 FROM public.shared_world_history_items i
      WHERE i.id IN (SELECT mi.shared_history_item_id FROM public.replay_source_manifest_items mi
                      WHERE mi.manifest_version_id = manifest.id)
      ORDER BY i.id FOR SHARE;
  ELSE
    PERFORM 1 FROM public.public_world_state w WHERE w.singleton FOR SHARE;
    PERFORM 1 FROM public.public_experiences e WHERE e.id = manifest.public_experience_id FOR SHARE;
    PERFORM 1 FROM public.publication_package_manifest_versions pm
      WHERE pm.id = manifest.public_manifest_version_id FOR SHARE;
  END IF;
END$$;

-- Forward-replaced from 0195_s8b_07_replay_original_audio_source_truth_v1.sql (substitution "resolve-windows" in database/replay-recovery-0209-substitutions.mjs).
CREATE OR REPLACE FUNCTION public.replay_resolve_source_windows_v1(p_selection_spec_version_id uuid, p_creator uuid)
RETURNS TABLE (entry text, selected_ordinal integer, window_ordinal integer, source_turn_id uuid, unit_count integer,
               recording_id uuid, recording_kind text, track text, clock_start_ms bigint, clock_end_ms bigint,
               segment_index integer, gap_kind text, refusal_cause text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_manifest public.replay_source_manifest_versions;
  v_item record;
  v_window record;
  v_piece record;
  v_reach bigint;
  v_first boolean;
  v_cause text;
BEGIN
  IF p_selection_spec_version_id IS NULL OR p_creator IS NULL THEN
    RAISE EXCEPTION 'REPLAY_COMMAND_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT m.* INTO v_manifest
    FROM public.replay_selection_spec_versions sp
    JOIN public.replay_source_manifest_versions m ON m.id = sp.source_manifest_version_id AND m.replay_id = sp.replay_id
    JOIN public.replays r ON r.id = m.replay_id
   WHERE sp.id = p_selection_spec_version_id AND r.created_by_user_id = p_creator;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'REFUSAL'::text, NULL::integer, NULL::integer, NULL::uuid, NULL::integer, NULL::uuid, NULL::text,
                        NULL::text, NULL::bigint, NULL::bigint, NULL::integer, NULL::text, 'OWNER_MISMATCH'::text;
    RETURN;
  END IF;

  -- PASS 1, THE ITEMS. A non-text item resolves only as a Personal unit of the creator, on a turn with a voice source of
  -- the creator, with an anchor, selected whole, with every unit of its turn selected (L-4).
  FOR v_item IN
    SELECT si.selected_ordinal AS ord, si.anchor_kind, mi.original_medium, cu.id AS unit_id, cu.user_id AS unit_user,
           coalesce(mi.personal_source_turn_id, cu.source_turn_id) AS turn_id, mi.personal_source_turn_id AS source_turn,
           vs.turn_id AS voiced_turn, vs.user_id AS source_user, vs.anchor_start_ms,
           (SELECT count(*) FROM public.conversation_units x WHERE x.source_turn_id = cu.source_turn_id) AS turn_units,
           (SELECT count(*) FROM public.replay_selection_spec_items s2
              JOIN public.replay_source_manifest_items m2
                ON m2.manifest_version_id = s2.source_manifest_version_id AND m2.source_item_ordinal = s2.source_item_ordinal
              JOIN public.conversation_units x ON x.id = m2.personal_conversation_unit_id
             WHERE s2.selection_spec_version_id = p_selection_spec_version_id AND s2.anchor_kind = 'WHOLE_ITEM'
               AND x.source_turn_id = cu.source_turn_id) AS selected_units
      FROM public.replay_selection_spec_items si
      JOIN public.replay_source_manifest_items mi
        ON mi.manifest_version_id = si.source_manifest_version_id AND mi.source_item_ordinal = si.source_item_ordinal
      LEFT JOIN public.conversation_units cu ON cu.id = mi.personal_conversation_unit_id
      LEFT JOIN public.conversation_turn_voice_sources vs
        ON vs.turn_id = coalesce(mi.personal_source_turn_id, cu.source_turn_id)
     WHERE si.selection_spec_version_id = p_selection_spec_version_id AND mi.original_medium <> 'ORIGINAL_TEXT'
     ORDER BY si.selected_ordinal
  LOOP
    -- A Shared or Public item, or a medium no Personal voice source explains, has no anchor this resolver may name.
    -- REPLAY-RECOVERY-01 (0209, §5): a source-first item is its whole turn: no unit, and no partial-turn selection exists.
    IF v_manifest.source_class <> 'MY_WORLD' OR v_item.original_medium <> 'ORIGINAL_AUDIO'
       OR (v_item.unit_id IS NULL AND v_item.source_turn IS NULL)
       OR v_item.voiced_turn IS NULL THEN
      v_cause := 'ANCHOR_ABSENT';
    ELSIF (v_item.unit_id IS NOT NULL AND v_item.unit_user <> p_creator) OR v_item.source_user <> p_creator THEN
      v_cause := 'OWNER_MISMATCH';
    ELSIF v_item.anchor_start_ms IS NULL THEN
      v_cause := 'ANCHOR_ABSENT';
    ELSIF v_item.anchor_kind <> 'WHOLE_ITEM' OR (v_item.unit_id IS NOT NULL AND v_item.selected_units <> v_item.turn_units) THEN
      v_cause := 'TURN_PARTIALLY_SELECTED';
    END IF;
    IF v_cause IS NOT NULL THEN
      RETURN QUERY SELECT 'REFUSAL'::text, NULL::integer, NULL::integer, NULL::uuid, NULL::integer, NULL::uuid, NULL::text,
                          NULL::text, NULL::bigint, NULL::bigint, NULL::integer, NULL::text, v_cause;
      RETURN;
    END IF;
  END LOOP;

  -- PASS 2, THE WINDOWS: one per turn. Readability first, then the role's track, then coverage.
  FOR v_window IN
    SELECT vs.turn_id, vs.recording_id AS rec, vs.source_role, vs.source_modality, vs.anchor_start_ms AS a,
           vs.anchor_end_ms AS b, min(coalesce(cu.source_role, mi.personal_source_role)) AS unit_role,
           max(coalesce(cu.source_role, mi.personal_source_role)) AS unit_role_max
      FROM public.replay_selection_spec_items si
      JOIN public.replay_source_manifest_items mi
        ON mi.manifest_version_id = si.source_manifest_version_id AND mi.source_item_ordinal = si.source_item_ordinal
      LEFT JOIN public.conversation_units cu ON cu.id = mi.personal_conversation_unit_id
      JOIN public.conversation_turn_voice_sources vs ON vs.turn_id = coalesce(mi.personal_source_turn_id, cu.source_turn_id)
     WHERE si.selection_spec_version_id = p_selection_spec_version_id AND mi.original_medium = 'ORIGINAL_AUDIO'
     GROUP BY vs.turn_id, vs.recording_id, vs.source_role, vs.source_modality, vs.anchor_start_ms, vs.anchor_end_ms
     ORDER BY min(si.selected_ordinal)
  LOOP
    IF NOT voice_private.recording_readable_v1(p_creator, v_window.rec) THEN
      v_cause := 'RECORDING_NOT_READABLE';
    ELSIF v_window.unit_role <> v_window.source_role OR v_window.unit_role_max <> v_window.source_role
       OR NOT EXISTS (SELECT 1 FROM voice_private.recordings r
                       WHERE r.id = v_window.rec
                         AND ((v_window.source_modality = 'VOICE_NOTE' AND v_window.source_role = 'USER'
                               AND r.recording_kind = 'VOICE_NOTE')
                           OR (v_window.source_modality = 'LIVE_CALL_SPEECH' AND r.recording_kind = 'LIVE_CALL'))) THEN
      v_cause := 'TRACK_ROLE_MISMATCH';
    ELSIF v_window.source_modality = 'VOICE_NOTE' THEN
      -- A note: exactly one STORED object, and the anchor is [0, the note's recorded duration).
      IF (SELECT count(*) FROM voice_private.recording_objects o
           WHERE o.recording_id = v_window.rec AND o.object_state = 'STORED') <> 1
         OR NOT EXISTS (SELECT 1 FROM voice_private.recording_objects o
                         WHERE o.recording_id = v_window.rec AND o.track = 'NOTE' AND o.segment_index = 0
                           AND o.object_state = 'STORED')
         OR v_window.a <> 0
         OR v_window.b IS DISTINCT FROM (SELECT n.duration_ms FROM voice_private.note_transcriptions n
                                          WHERE n.recording_id = v_window.rec) THEN
        v_cause := 'NOTE_SHAPE_INVALID';
      END IF;
    ELSE
      -- A call track: STORED segments and recorded gaps must tile [a, b) exactly.
      IF NOT EXISTS (SELECT 1 FROM voice_private.recording_objects o
                      WHERE o.recording_id = v_window.rec
                        AND o.track = CASE v_window.source_role WHEN 'USER' THEN 'USER' ELSE 'QANDEEL' END
                        AND o.object_state = 'STORED' AND o.clock_start_ms < v_window.b AND o.clock_end_ms > v_window.a) THEN
        v_cause := 'WINDOW_WITHOUT_STORED_AUDIO';
      ELSE
        v_reach := v_window.a;
        v_first := true;
        FOR v_piece IN
          SELECT x.s, x.e FROM (
            SELECT o.clock_start_ms AS s, o.clock_end_ms AS e FROM voice_private.recording_objects o
             WHERE o.recording_id = v_window.rec
               AND o.track = CASE v_window.source_role WHEN 'USER' THEN 'USER' ELSE 'QANDEEL' END
               AND o.object_state = 'STORED' AND o.clock_start_ms < v_window.b AND o.clock_end_ms > v_window.a
            UNION ALL
            SELECT g.clock_start_ms, g.clock_end_ms FROM voice_private.recording_gaps g
             WHERE g.recording_id = v_window.rec
               AND g.track = CASE v_window.source_role WHEN 'USER' THEN 'USER' ELSE 'QANDEEL' END
               AND g.clock_start_ms < v_window.b AND g.clock_end_ms > v_window.a) x
           ORDER BY x.s, x.e
        LOOP
          IF v_piece.s > v_reach THEN
            v_cause := 'COVERAGE_HOLE';
            EXIT;
          ELSIF NOT v_first AND v_piece.s < v_reach THEN
            v_cause := 'COVERAGE_OVERLAP';
            EXIT;
          END IF;
          v_reach := v_piece.e;
          v_first := false;
          EXIT WHEN v_reach >= v_window.b;
        END LOOP;
        IF v_cause IS NULL AND v_reach < v_window.b THEN
          v_cause := 'COVERAGE_HOLE';
        END IF;
      END IF;
    END IF;
    IF v_cause IS NOT NULL THEN
      RETURN QUERY SELECT 'REFUSAL'::text, NULL::integer, NULL::integer, NULL::uuid, NULL::integer, NULL::uuid, NULL::text,
                          NULL::text, NULL::bigint, NULL::bigint, NULL::integer, NULL::text, v_cause;
      RETURN;
    END IF;
  END LOOP;

  -- THE ANSWER. Every window resolved; the rows are the same facts the passes checked.
  RETURN QUERY
    WITH sel AS (
      SELECT si.selected_ordinal AS ord, mi.original_medium, coalesce(mi.personal_source_turn_id, cu.source_turn_id) AS turn_id
        FROM public.replay_selection_spec_items si
        JOIN public.replay_source_manifest_items mi
          ON mi.manifest_version_id = si.source_manifest_version_id AND mi.source_item_ordinal = si.source_item_ordinal
        LEFT JOIN public.conversation_units cu ON cu.id = mi.personal_conversation_unit_id
       WHERE si.selection_spec_version_id = p_selection_spec_version_id
    ), win AS (
      SELECT s.turn_id, (row_number() OVER (ORDER BY min(s.ord)))::integer AS k
        FROM sel s WHERE s.original_medium = 'ORIGINAL_AUDIO' GROUP BY s.turn_id
    ), w AS (
      SELECT win.k, vs.turn_id, vs.recording_id AS rec, r.recording_kind AS kind,
             CASE WHEN vs.source_modality = 'VOICE_NOTE' THEN 'NOTE' WHEN vs.source_role = 'USER' THEN 'USER' ELSE 'QANDEEL' END AS tr,
             vs.anchor_start_ms AS a, vs.anchor_end_ms AS b,
             -- REPLAY-RECOVERY-01 (0209): a source-first window binds its turn, never how much of it was analysed.
             CASE WHEN v_manifest.personal_source_basis = 'SOURCE_TURNS' THEN NULL::integer
                  ELSE (SELECT count(*)::integer FROM public.conversation_units x WHERE x.source_turn_id = vs.turn_id) END AS units
        FROM win
        JOIN public.conversation_turn_voice_sources vs ON vs.turn_id = win.turn_id
        JOIN voice_private.recordings r ON r.id = vs.recording_id
    )
    SELECT x.entry, x.selected_ordinal, x.window_ordinal, x.source_turn_id, x.unit_count, x.recording_id,
           x.recording_kind, x.track, x.clock_start_ms, x.clock_end_ms, x.segment_index, x.gap_kind, NULL::text
      FROM (
        SELECT 'ITEM'::text AS entry, s.ord AS selected_ordinal, win.k AS window_ordinal, NULL::uuid AS source_turn_id,
               NULL::integer AS unit_count, NULL::uuid AS recording_id, NULL::text AS recording_kind, NULL::text AS track,
               NULL::bigint AS clock_start_ms, NULL::bigint AS clock_end_ms, NULL::integer AS segment_index,
               NULL::text AS gap_kind, 0 AS block, s.ord AS o1, 0::bigint AS o2, 0::bigint AS o3
          FROM sel s LEFT JOIN win ON win.turn_id = s.turn_id AND s.original_medium = 'ORIGINAL_AUDIO'
        UNION ALL
        SELECT 'WINDOW', NULL, w.k, w.turn_id, w.units, w.rec, w.kind, w.tr, w.a, w.b, NULL, NULL, 1, w.k, 0, 0 FROM w
        UNION ALL
        SELECT 'SEGMENT', NULL, w.k, NULL, NULL, NULL, NULL, NULL, o.clock_start_ms, o.clock_end_ms, o.segment_index, NULL,
               1, w.k, 1, o.segment_index
          FROM w JOIN voice_private.recording_objects o
            ON o.recording_id = w.rec AND o.track = w.tr AND o.object_state = 'STORED'
           AND (w.tr = 'NOTE' OR (o.clock_start_ms < w.b AND o.clock_end_ms > w.a))
        UNION ALL
        SELECT 'GAP', NULL, w.k, NULL, NULL, NULL, NULL, NULL, g.clock_start_ms, g.clock_end_ms, NULL, g.gap_kind,
               1, w.k, 2, g.clock_start_ms
          FROM w JOIN voice_private.recording_gaps g
            ON g.recording_id = w.rec AND g.track = w.tr AND g.clock_start_ms < w.b AND g.clock_end_ms > w.a
      ) x
     ORDER BY x.block, x.o1, x.o2, x.o3;
END$$;

-- Forward-replaced from 0195_s8b_07_replay_original_audio_source_truth_v1.sql (substitution "window-binding" in database/replay-recovery-0209-substitutions.mjs).
CREATE OR REPLACE FUNCTION public.replay_derive_source_window_binding_v1(p_selection_spec_version_id uuid, p_creator uuid)
RETURNS TABLE (binding_digest text, refusal_cause text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_rows record;
  v_lines text[] := ARRAY[]::text[];
  v_items integer := 0;
  v_windows integer := 0;
  v_refusal text;
BEGIN
  IF p_selection_spec_version_id IS NULL OR p_creator IS NULL THEN
    RAISE EXCEPTION 'REPLAY_COMMAND_INVALID' USING ERRCODE = '22023';
  END IF;
  FOR v_rows IN SELECT * FROM public.replay_resolve_source_windows_v1(p_selection_spec_version_id, p_creator) LOOP
    IF v_rows.entry = 'REFUSAL' THEN
      v_refusal := v_rows.refusal_cause;
      EXIT;
    ELSIF v_rows.entry = 'ITEM' THEN
      v_items := v_items + 1;
      v_lines := v_lines || ('i|' || v_rows.selected_ordinal::text || '|'
                             || coalesce('W' || v_rows.window_ordinal::text, 'TEXT'));
    ELSIF v_rows.entry = 'WINDOW' THEN
      IF v_windows = 0 THEN
        v_lines := v_lines || '<windows>'::text;
      END IF;
      v_windows := v_windows + 1;
      v_lines := v_lines || ('W' || v_rows.window_ordinal::text || '|turn=' || lower(v_rows.source_turn_id::text)
                             -- REPLAY-RECOVERY-01 (0209): a source-first window names its turn and no unit count.
                             || CASE WHEN v_rows.unit_count IS NULL THEN '|source=TURN'
                                     ELSE '|units=' || v_rows.unit_count::text END
                             || '|recording=' || lower(v_rows.recording_id::text)
                             || '|kind=' || v_rows.recording_kind || '|track=' || v_rows.track
                             || '|start=' || v_rows.clock_start_ms::text || '|end=' || v_rows.clock_end_ms::text);
    ELSIF v_rows.entry = 'SEGMENT' THEN
      v_lines := v_lines || ('W' || v_rows.window_ordinal::text || '|s|' || v_rows.segment_index::text || '|'
                             || CASE WHEN v_rows.clock_start_ms IS NULL THEN 'NOTE'
                                     ELSE v_rows.clock_start_ms::text || '|' || v_rows.clock_end_ms::text END);
    ELSE
      v_lines := v_lines || ('W' || v_rows.window_ordinal::text || '|g|' || v_rows.gap_kind || '|'
                             || v_rows.clock_start_ms::text || '|' || v_rows.clock_end_ms::text);
    END IF;
  END LOOP;
  IF v_refusal IS NOT NULL THEN
    RETURN QUERY SELECT NULL::text, v_refusal;
    RETURN;
  END IF;
  -- The window count stands where the first window begins, or after the items when there is none.
  IF v_windows = 0 THEN
    v_lines := v_lines || 'windows=0'::text;
  ELSE
    v_lines := array_replace(v_lines, '<windows>', 'windows=' || v_windows::text);
  END IF;
  RETURN QUERY SELECT 'sha256:' || encode(sha256(convert_to(
         'QANDEEL_REPLAY_SOURCE_WINDOW_BINDING_V1' || E'\n'
      || 'selection=' || lower(p_selection_spec_version_id::text) || E'\n'
      || 'items=' || v_items::text || E'\n'
      || array_to_string(v_lines, E'\n'), 'UTF8')), 'hex'), NULL::text;
END$$;

-- Forward-replaced from 0183_s8b_02_voice_foundation_v1.sql (substitution "moments" in database/replay-recovery-0209-substitutions.mjs).
CREATE OR REPLACE FUNCTION replay_private.read_my_replay_moments_v1(p_replay_id uuid, p_replay_version_id uuid)
RETURNS TABLE (selected_ordinal integer, tc integer, source_role text, original_medium text,
               omitted_before integer, source_text text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user uuid := (SELECT auth.uid());
  v_view record;
  v_version public.replay_versions;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'REPLAY_AUTHENTICATION_REQUIRED' USING ERRCODE = '42501';
  END IF;
  IF p_replay_id IS NULL OR p_replay_version_id IS NULL THEN
    RAISE EXCEPTION 'REPLAY_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT w.* INTO v_view FROM replay_private.version_viewing_state_v1(p_replay_id, p_replay_version_id) w;
  IF NOT FOUND THEN
    RETURN;
  END IF;
  SELECT v.* INTO v_version FROM public.replay_versions v WHERE v.id = p_replay_version_id;
  RETURN QUERY
    SELECT si.selected_ordinal, mi.personal_session_position, mi.personal_source_role, mi.original_medium,
           coalesce((SELECT d.omitted_source_item_count FROM public.replay_temporal_discontinuities d
                      WHERE d.selection_spec_version_id = si.selection_spec_version_id
                        AND d.right_selected_ordinal = si.selected_ordinal), 0),
           CASE WHEN v_view.viewing_state = 'VIEWABLE' AND si.anchor_kind = 'WHOLE_ITEM'
                     -- S8B-02 (0183, R-1): a transcript is a derived transcript, never the source text.
                     AND mi.original_medium = 'ORIGINAL_TEXT'
                -- REPLAY-RECOVERY-01 (0209): a source-first item's text is its turn's own text. A spoken turn is
                -- ORIGINAL_TEXT only once its recording can no longer be read (final decision 2): its words are
                -- then shown, and moments v2 says so (voice_unavailable); they never pass for its voice.
                THEN coalesce((SELECT cu.committed_text FROM public.conversation_units cu
                                WHERE cu.id = mi.personal_conversation_unit_id),
                              (SELECT t.content FROM public.conversation_turns t
                                WHERE t.id = mi.personal_source_turn_id)) END
      FROM public.replay_selection_spec_items si
      JOIN public.replay_source_manifest_items mi
        ON mi.manifest_version_id = si.source_manifest_version_id AND mi.source_item_ordinal = si.source_item_ordinal
     WHERE si.selection_spec_version_id = v_version.selection_spec_version_id
       AND mi.source_class = 'MY_WORLD'
     ORDER BY si.selected_ordinal;
END$$;

-- Forward-replaced from 0169_replay_personal_secure_integration_erasure_v1.sql (substitution "moment-analysis" in database/replay-recovery-0209-substitutions.mjs).
CREATE OR REPLACE FUNCTION replay_private.read_my_replay_moment_analysis_v1(
  p_replay_id uuid, p_replay_version_id uuid, p_selected_ordinal integer
) RETURNS TABLE (outcome text, selected_ordinal integer, tc integer, analysis jsonb)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user uuid := (SELECT auth.uid());
  v_view record;
  v_version public.replay_versions;
  v_point public.replay_analytical_projection_points;
  v_session uuid;
  v_projected record;
  v_digest text;
  v_tc integer;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'REPLAY_AUTHENTICATION_REQUIRED' USING ERRCODE = '42501';
  END IF;
  IF p_replay_id IS NULL OR p_replay_version_id IS NULL OR p_selected_ordinal IS NULL OR p_selected_ordinal < 1 THEN
    RAISE EXCEPTION 'REPLAY_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT w.* INTO v_view FROM replay_private.version_viewing_state_v1(p_replay_id, p_replay_version_id) w;
  IF NOT FOUND THEN
    RETURN;
  END IF;
  SELECT v.* INTO v_version FROM public.replay_versions v WHERE v.id = p_replay_version_id;
  SELECT pt.* INTO v_point FROM public.replay_analytical_projection_points pt
   WHERE pt.projection_version_id = v_version.analytical_projection_version_id AND pt.selected_ordinal = p_selected_ordinal;
  IF NOT FOUND THEN
    RETURN;
  END IF;
  -- REPLAY-RECOVERY-01 (0209, §7): the position whose analysis this moment shows - its own, or the sealed one it holds.
  v_tc := coalesce(v_point.held_session_position, v_point.represented_session_position);
  IF v_view.viewing_state <> 'VIEWABLE' THEN
    RETURN QUERY SELECT 'NOT_VIEWABLE'::text, p_selected_ordinal, v_tc, NULL::jsonb;
    RETURN;
  END IF;
  IF v_point.analysis_state = 'ABSENT' THEN
    RETURN QUERY SELECT 'NOT_ANALYZED'::text, p_selected_ordinal, v_tc, NULL::jsonb;
    RETURN;
  END IF;
  SELECT m.personal_session_id INTO v_session FROM public.replay_source_manifest_versions m
   WHERE m.id = v_version.source_manifest_version_id AND m.source_class = 'MY_WORLD';
  BEGIN
    SELECT * INTO v_projected
      FROM public.get_session_historical_projection_v1(v_session, v_tc);
  EXCEPTION WHEN OTHERS THEN
    RETURN QUERY SELECT 'ANALYSIS_NOT_CURRENTLY_AVAILABLE'::text, p_selected_ordinal, v_tc,
                        NULL::jsonb;
    RETURN;
  END;
  IF v_projected.tc IS DISTINCT FROM v_tc OR v_projected.sealed IS NOT TRUE THEN
    RETURN QUERY SELECT 'ANALYSIS_NOT_CURRENTLY_AVAILABLE'::text, p_selected_ordinal, v_tc,
                        NULL::jsonb;
    RETURN;
  END IF;
  v_digest := public.replay_analytical_projection_point_digest_v1(
    v_projected.tc, v_projected.emerging_focuses, v_projected.live_focus, v_projected.threads,
    v_projected.thread_reading_appearances, v_projected.readings, v_projected.reading_relations,
    v_projected.evidence_participations, v_projected.materials, v_projected.gaps,
    v_projected.questions, v_projected.question_appearances, v_projected.confidences);
  IF v_digest IS DISTINCT FROM v_point.point_digest THEN
    RETURN QUERY SELECT 'ANALYSIS_NOT_CURRENTLY_AVAILABLE'::text, p_selected_ordinal, v_tc,
                        NULL::jsonb;
    RETURN;
  END IF;
  RETURN QUERY SELECT 'AVAILABLE'::text, p_selected_ordinal, v_tc,
    jsonb_build_object(
      'emerging_focuses', v_projected.emerging_focuses,
      'live_focus', v_projected.live_focus,
      'threads', v_projected.threads,
      'thread_reading_appearances', v_projected.thread_reading_appearances,
      'readings', v_projected.readings,
      'reading_relations', v_projected.reading_relations,
      'evidence_participations', v_projected.evidence_participations,
      'materials', (SELECT coalesce(jsonb_agg(e.value - 'expiry' ORDER BY e.ordinality), '[]'::jsonb)
                      FROM jsonb_array_elements(v_projected.materials) WITH ORDINALITY AS e(value, ordinality)),
      'gaps', v_projected.gaps,
      'questions', v_projected.questions,
      'question_appearances', v_projected.question_appearances,
      'confidences', v_projected.confidences);
END$$;

-- Forward-replaced from 0169_replay_personal_secure_integration_erasure_v1.sql (substitution "prepare-wrapper" in database/replay-recovery-0209-substitutions.mjs).
CREATE OR REPLACE FUNCTION replay_private.prepare_my_replay_preview_v1(
  p_command_id uuid, p_replay_id uuid, p_expected_draft_revision bigint
) RETURNS TABLE (outcome text, replay_id uuid, replay_version_id uuid, replay_version_revision integer,
                 moment_count integer, temporal_discontinuity_count integer)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user uuid := (SELECT auth.uid());
  v_retry boolean;
  v_gate record;
  v_result record;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'REPLAY_AUTHENTICATION_REQUIRED' USING ERRCODE = '42501';
  END IF;
  IF p_command_id IS NULL OR p_replay_id IS NULL OR p_expected_draft_revision IS NULL OR p_expected_draft_revision < 1 THEN
    RAISE EXCEPTION 'REPLAY_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  -- A committed command of this human is answered by the frozen primitive from its own history, gate or no gate.
  SELECT EXISTS (SELECT 1 FROM public.replay_preview_commands c WHERE c.id = p_command_id AND c.actor_user_id = v_user)
    INTO v_retry;
  IF NOT v_retry THEN
    SELECT * INTO v_gate FROM replay_private.bind_replay_launch_gate_v1();
    IF v_gate.verdict <> 'ALLOW' THEN
      RETURN QUERY SELECT 'NOT_AVAILABLE_NOW'::text, NULL::uuid, NULL::uuid, NULL::integer, NULL::integer, NULL::integer;
      RETURN;
    END IF;
  END IF;

  BEGIN
    SELECT * INTO v_result FROM public.prepare_replay_preview_v1(
      p_command_id, p_replay_id, p_expected_draft_revision,
      replay_private.derive_identity_v1('ANALYTICAL_PROJECTION', v_user, p_command_id),
      replay_private.derive_identity_v1('RENDER_CONTRACT', v_user, p_command_id),
      replay_private.derive_identity_v1('REPLAY_VERSION', v_user, p_command_id));
  EXCEPTION
    WHEN SQLSTATE '40001' OR SQLSTATE 'PT409' THEN
      RETURN QUERY SELECT CASE SQLERRM WHEN 'REPLAY_SOURCE_STALE' THEN 'SOURCE_CHANGED'
                                       ELSE 'CHANGED' END,
                          NULL::uuid, NULL::uuid, NULL::integer, NULL::integer, NULL::integer;
      RETURN;
    WHEN SQLSTATE '0A000' THEN
      RETURN QUERY SELECT CASE WHEN SQLERRM = 'REPLAY_ANALYTICAL_PROJECTION_UNAVAILABLE' THEN 'ANALYSIS_UNAVAILABLE'
                               ELSE 'SELECTION_NOT_SUPPORTED' END,
                          NULL::uuid, NULL::uuid, NULL::integer, NULL::integer, NULL::integer;
      RETURN;
    WHEN SQLSTATE '55000' THEN
      RETURN QUERY SELECT 'LIFECYCLE_NOT_ELIGIBLE'::text, NULL::uuid, NULL::uuid, NULL::integer, NULL::integer, NULL::integer;
      RETURN;
    WHEN SQLSTATE '23505' THEN
      RETURN QUERY SELECT 'COMMAND_CONFLICT'::text, NULL::uuid, NULL::uuid, NULL::integer, NULL::integer, NULL::integer;
      RETURN;
    WHEN SQLSTATE '22023' OR SQLSTATE 'P0002' OR SQLSTATE 'P0001' THEN
      RETURN QUERY SELECT 'UNAVAILABLE'::text, NULL::uuid, NULL::uuid, NULL::integer, NULL::integer, NULL::integer;
      RETURN;
  END;

  IF NOT v_retry THEN
    INSERT INTO replay_private.personal_replay_launch_evidence
      (command_kind, command_id, replay_id, capability_scope, restriction_version, feature_flag_state,
       launch_requirements_state, bound_at)
    VALUES ('PREVIEW', p_command_id, p_replay_id, 'PERSONAL_REPLAY', v_gate.restriction_version,
            v_gate.feature_flag_state, v_gate.launch_requirements_state, clock_timestamp())
    ON CONFLICT ON CONSTRAINT personal_replay_launch_evidence_pk DO NOTHING;
  END IF;

  RETURN QUERY SELECT 'PREVIEW_READY'::text, v_result.committed_replay_id, v_result.committed_replay_version_id,
                      v_result.replay_version_revision, v_result.projection_point_count,
                      v_result.temporal_discontinuity_count;
END$$;

-- Forward-replaced from 0206_s8b_07_replay_export_audio_v1.sql (substitution "transient-reason" in database/replay-recovery-0209-substitutions.mjs).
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
      -- REPLAY-RECOVERY-01 (0209): a source-first item names its turn directly.
      LEFT JOIN public.conversation_turn_voice_sources vs ON vs.turn_id = coalesce(i.personal_source_turn_id, cu.source_turn_id)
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

-- Forward-replaced from 0207_s8b_07_replay_distribution_delivery_v1.sql (substitution "complete-job" in database/replay-recovery-0209-substitutions.mjs).
CREATE OR REPLACE FUNCTION public.server_complete_transient_media_job_v1(p_job_id uuid, p_lease_id uuid, p_byte_size bigint,
                                                              p_duration_ms bigint, p_pcm_digest text, p_wall_ms bigint,
                                                              p_cpu_ms bigint, p_bytes_read bigint, p_store_ops integer)
RETURNS text
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_job voice_private.transient_media_artifacts;
  v_prior text;
  v_outcome text;
BEGIN
  IF p_job_id IS NULL OR p_lease_id IS NULL THEN
    RAISE EXCEPTION 'TRANSIENT_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT a.* INTO v_job FROM voice_private.transient_media_artifacts a WHERE a.id = p_job_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN 'LEASE_LOST';
  END IF;
  IF v_job.owner_kind = 'LISTENING' THEN
    PERFORM 1 FROM voice_private.recordings r WHERE r.id = v_job.recording_id FOR SHARE;
  ELSE
    -- 0195 H's lock, inline: replay_lock_source_manifest_v1 is scoped to auth.uid() and the Replay pool has no human
    -- session, so the version's bound recordings are locked here the same way (ascending, FOR SHARE), and an early
    -- deletion (FOR UPDATE) and this completion serialize.
    PERFORM 1 FROM voice_private.recordings rec
      WHERE rec.id IN (SELECT vs.recording_id FROM public.replay_versions v
                         JOIN public.replay_source_manifest_items i ON i.manifest_version_id = v.source_manifest_version_id
                         -- REPLAY-RECOVERY-01 (0209): a source-first item names its turn directly.
                         LEFT JOIN public.conversation_units cu ON cu.id = i.personal_conversation_unit_id
                         JOIN public.conversation_turn_voice_sources vs ON vs.turn_id = coalesce(i.personal_source_turn_id, cu.source_turn_id)
                        WHERE v.id = v_job.replay_version_id AND i.original_medium = 'ORIGINAL_AUDIO')
      ORDER BY rec.id FOR SHARE;
  END IF;

  IF v_job.job_state <> 'RUNNING' OR v_job.lease_id IS DISTINCT FROM p_lease_id OR v_job.lease_until <= clock_timestamp() THEN
    v_outcome := 'LEASE_LOST';
  ELSIF NOT voice_private.transient_source_readable_v1(v_job.user_id, v_job.owner_kind, v_job.subject_id) THEN
    PERFORM voice_private.end_transient_set_v1(v_job.set_id, 'FAILED', 'SOURCE_UNAVAILABLE',
      voice_private.transient_source_end_instant_v1(v_job.owner_kind, v_job.subject_id));
    v_outcome := 'FAILED';
  ELSIF v_job.expires_at <= clock_timestamp() THEN
    PERFORM voice_private.end_transient_set_v1(v_job.set_id, 'EXPIRED', NULL, v_job.expires_at);
    v_outcome := 'EXPIRED';
  ELSIF p_byte_size IS NULL OR p_byte_size < 1 OR p_byte_size > 26214400 OR p_duration_ms IS NULL
        OR abs(p_duration_ms - v_job.expected_duration_ms) > 43
        OR p_pcm_digest IS NULL OR p_pcm_digest !~ '^sha256:[0-9a-f]{64}$' THEN
    PERFORM voice_private.end_transient_set_v1(v_job.set_id, 'FAILED', 'LENGTH_MISMATCH', NULL);
    v_outcome := 'FAILED';
  ELSIF v_job.owner_kind = 'REPLAY_EXPORT'
        AND NOT EXISTS (SELECT 1 FROM voice_private.export_audio_fingerprints f WHERE f.artifact_id = v_job.id) THEN
    -- S8B-07 CP2-B (0207 B): an export part the worker could not fingerprint is not a part the video can be checked
    -- against; it never becomes READY.
    PERFORM voice_private.end_transient_set_v1(v_job.set_id, 'FAILED', 'DECODE_FAILED', NULL);
    v_outcome := 'FAILED';
  ELSE
    SELECT p.pcm_digest INTO v_prior FROM voice_private.transient_media_artifacts p
     WHERE p.user_id = v_job.user_id AND p.owner_kind = v_job.owner_kind AND p.subject_id = v_job.subject_id
       AND p.run_ordinal = v_job.run_ordinal AND p.plan_digest = v_job.plan_digest AND p.id <> v_job.id
       AND p.pcm_digest IS NOT NULL
     ORDER BY p.generation DESC, p.created_at DESC LIMIT 1;
    IF v_prior IS NOT NULL AND v_prior <> p_pcm_digest THEN
      PERFORM voice_private.end_transient_set_v1(v_job.set_id, 'FAILED', 'GENERATION_MISMATCH', NULL);
      v_outcome := 'FAILED';
    ELSE
      UPDATE voice_private.transient_media_artifacts a
         SET job_state = 'READY', ready_at = clock_timestamp(), byte_size = p_byte_size, duration_ms = p_duration_ms,
             pcm_digest = p_pcm_digest, wall_ms = p_wall_ms, cpu_ms = p_cpu_ms, bytes_read = p_bytes_read,
             store_ops = p_store_ops, lease_id = NULL, lease_until = NULL
       WHERE a.id = p_job_id;
      RETURN 'READY';
    END IF;
  END IF;
  IF v_outcome = 'LEASE_LOST' THEN
    -- Another lease may hold the job; this worker's upload (if any) is erased by the re-opened key below only when the
    -- job is no longer live.
    IF v_job.job_state NOT IN ('PENDING', 'RUNNING', 'READY') THEN
      UPDATE voice_private.transient_media_erasures e SET erased_at = NULL, due_at = least(e.due_at, clock_timestamp())
       WHERE e.storage_key = v_job.storage_key;
    END IF;
    RETURN v_outcome;
  END IF;
  -- The worker is done with this file: its lease ends, and the key is (re-)opened for erasure now.
  UPDATE voice_private.transient_media_artifacts a
     SET wall_ms = coalesce(a.wall_ms, p_wall_ms), cpu_ms = coalesce(a.cpu_ms, p_cpu_ms),
         bytes_read = coalesce(a.bytes_read, p_bytes_read), store_ops = coalesce(a.store_ops, p_store_ops),
         lease_id = NULL, lease_until = NULL
   WHERE a.id = p_job_id;
  UPDATE voice_private.transient_media_erasures e SET erased_at = NULL, due_at = least(e.due_at, clock_timestamp())
   WHERE e.storage_key = v_job.storage_key;
  RETURN v_outcome;
END$$;

-- Forward-replaced from 0208_s8b_07_replay_dist_01_v1.sql (substitution "approvers" in database/replay-recovery-0209-substitutions.mjs).
CREATE OR REPLACE FUNCTION public.derive_replay_distribution_required_approvers_v1(p_replay_version_id uuid)
RETURNS TABLE(source_authority_resolution text, analytical_authority_resolution text,
              authority_requirement_state text, required_approvers uuid[],
              required_approver_count integer)
LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path='' AS $$
DECLARE
  version public.replay_versions;
  manifest public.replay_source_manifest_versions;
  creator uuid;
  analytical record;
  source_state text;
  approvers uuid[];
BEGIN
  IF p_replay_version_id IS NULL THEN
    RAISE EXCEPTION 'REPLAY_DISTRIBUTION_COMMAND_INVALID' USING ERRCODE='22023';
  END IF;
  SELECT v.* INTO version FROM public.replay_versions v WHERE v.id = p_replay_version_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'REPLAY_NOT_AVAILABLE' USING ERRCODE='P0002';
  END IF;
  SELECT m.* INTO manifest FROM public.replay_source_manifest_versions m
   WHERE m.id = version.source_manifest_version_id;
  IF NOT FOUND OR manifest.source_class <> 'MY_WORLD' OR manifest.personal_owner_user_id IS NULL THEN
    RAISE EXCEPTION 'REPLAY_DISTRIBUTION_CONTRADICTORY_STATE' USING ERRCODE='P0001';
  END IF;
  SELECT r.created_by_user_id INTO creator FROM public.replays r WHERE r.id = version.replay_id;
  IF NOT FOUND OR creator IS DISTINCT FROM manifest.personal_owner_user_id THEN
    RAISE EXCEPTION 'REPLAY_DISTRIBUTION_CONTRADICTORY_STATE' USING ERRCODE='P0001';
  END IF;

  -- THE SOURCE HALF (REPLAY-DIST-01 §1 – §3). Every SELECTED item of the exact selection this version binds, and only
  -- the selected ones. Each must be the creator's own Personal material: a unit of the manifest's own Session, in the
  -- role the manifest captured, owned by the creator. Anything else - another person's unit, a unit of another Session,
  -- an item with no unit, a role the substrate does not know - keeps 0105's refusal.
  IF EXISTS (
    SELECT 1 FROM public.replay_selection_spec_items si
      JOIN public.replay_source_manifest_items mi
        ON mi.manifest_version_id = si.source_manifest_version_id
       AND mi.source_item_ordinal = si.source_item_ordinal
      LEFT JOIN public.conversation_units cu ON cu.id = mi.personal_conversation_unit_id
      -- REPLAY-RECOVERY-01 (0209, §16): a source-first item is the creator's own turn of this Session, in its captured role.
      LEFT JOIN public.conversation_turns ct ON ct.id = mi.personal_source_turn_id
     WHERE si.selection_spec_version_id = version.selection_spec_version_id
       AND (mi.source_class IS DISTINCT FROM 'MY_WORLD'
            OR (mi.personal_conversation_unit_id IS NULL AND mi.personal_source_turn_id IS NULL)
            OR (ct.id IS NOT NULL AND (ct.user_id IS DISTINCT FROM creator
                                       OR ct.session_id IS DISTINCT FROM mi.personal_session_id
                                       OR ct.role IS DISTINCT FROM mi.personal_source_role))
            OR mi.personal_source_role IS NULL
            OR mi.personal_source_role NOT IN ('USER', 'ASSISTANT')
            OR mi.personal_session_id IS DISTINCT FROM manifest.personal_session_id
            OR (cu.id IS NOT NULL AND (cu.user_id IS DISTINCT FROM creator
                                       OR cu.session_id IS DISTINCT FROM mi.personal_session_id
                                       OR cu.source_role IS DISTINCT FROM mi.personal_source_role)))
  ) THEN
    RAISE EXCEPTION 'REPLAY_DISTRIBUTION_SOURCE_AUTHORITY_UNRESOLVED' USING ERRCODE='55000',
      DETAIL='A distributed segment is not the creator''s own Personal material of this Session; its exact protected-human authority requirement is not resolvable from canonical truth, and unresolved never means approval-free.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.replay_selection_spec_items si
     WHERE si.selection_spec_version_id = version.selection_spec_version_id
  ) THEN
    RAISE EXCEPTION 'REPLAY_DISTRIBUTION_CONTRADICTORY_STATE' USING ERRCODE='P0001';
  END IF;
  source_state := 'RESOLVED_EXACT_HUMAN_REQUIREMENT';
  approvers := ARRAY[creator];

  -- THE ANALYTICAL HALF, delegated whole to the ONE seam (unchanged from 0105).
  SELECT a.resolution_state, a.required_approvers INTO analytical
    FROM public.resolve_replay_analytical_distribution_authority_v1(version.analytical_projection_version_id) a;
  IF NOT FOUND OR analytical.resolution_state NOT IN ('RESOLVED_EXACT_HUMAN_REQUIREMENT',
                                                      'RESOLVED_NO_HUMAN_REQUIREMENT') THEN
    RAISE EXCEPTION 'REPLAY_DISTRIBUTION_ANALYTICAL_AUTHORITY_UNRESOLVED' USING ERRCODE='55000',
      DETAIL='The exact human authority requirement of the represented QANDEEL analytical projection is not derivable from canonical truth; a Replay distribution package may not be prepared over it.';
  END IF;
  IF analytical.resolution_state = 'RESOLVED_EXACT_HUMAN_REQUIREMENT'
     AND coalesce(cardinality(analytical.required_approvers), 0) = 0 THEN
    RAISE EXCEPTION 'REPLAY_DISTRIBUTION_CONTRADICTORY_STATE' USING ERRCODE='P0001',
      DETAIL='An exact analytical human requirement that names nobody is contradictory metadata, never an empty requirement.';
  END IF;
  IF analytical.resolution_state = 'RESOLVED_NO_HUMAN_REQUIREMENT'
     AND coalesce(cardinality(analytical.required_approvers), 0) <> 0 THEN
    RAISE EXCEPTION 'REPLAY_DISTRIBUTION_CONTRADICTORY_STATE' USING ERRCODE='P0001',
      DETAIL='An empty analytical human requirement that still names approvers is contradictory metadata.';
  END IF;

  SELECT coalesce(array_agg(DISTINCT x ORDER BY x), ARRAY[]::uuid[]) INTO approvers
    FROM unnest(approvers || coalesce(analytical.required_approvers, ARRAY[]::uuid[])) x;

  RETURN QUERY SELECT source_state, analytical.resolution_state,
    CASE WHEN cardinality(approvers) > 0 THEN 'RESOLVED_EXACT_HUMAN_REQUIREMENT'
         ELSE 'RESOLVED_NO_HUMAN_REQUIREMENT' END,
    approvers, cardinality(approvers);
END$$;

-- Forward-replaced from 0202_s8b_07_replay_historical_availability_v1.sql (substitution "availability" in database/replay-recovery-0209-substitutions.mjs).
CREATE OR REPLACE FUNCTION public.server_read_replay_version_availability_v1(
  p_user_id uuid, p_replay_id uuid, p_replay_version_id uuid)
RETURNS TABLE (replay_id uuid, replay_version_id uuid, replay_version_revision integer,
               source_window_binding_digest text, ledger_through_sp integer, ledger_through_event_sequence bigint,
               selected_ordinal integer, availability_state text, placement text, run_ordinal integer, clock_ms bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_version public.replay_versions;
  v_contract public.replay_render_contract_versions;
  v_session uuid;
  v_availability text;
  v_plan_rows integer;
  v_run_recordings uuid[];
  v_run_starts bigint[];
  v_run_ends bigint[];
  v_ledger_rows integer;
  v_first_from_sp integer;
  v_breaks integer;
  v_head_sp integer;
  v_head_seq bigint;
  v_session_state text;
BEGIN
  IF p_user_id IS NULL OR p_replay_id IS NULL OR p_replay_version_id IS NULL THEN
    RAISE EXCEPTION 'REPLAY_AVAILABILITY_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;

  -- 1. The creator's own version of this Replay, and CURRENT (the ONE availability derivation, I-06D).
  SELECT v.* INTO v_version FROM public.replay_versions v JOIN public.replays r ON r.id = v.replay_id
   WHERE v.id = p_replay_version_id AND v.replay_id = p_replay_id AND r.created_by_user_id = p_user_id;
  IF NOT FOUND THEN
    RETURN;
  END IF;
  SELECT a.availability_state INTO v_availability
    FROM public.derive_replay_version_current_availability_v1(v_version.replay_id, v_version.id) a;
  IF v_availability IS DISTINCT FROM 'CURRENT' THEN
    RETURN;
  END IF;
  SELECT c.* INTO v_contract FROM public.replay_render_contract_versions c WHERE c.id = v_version.render_contract_version_id;
  SELECT m.personal_session_id INTO v_session FROM public.replay_source_manifest_versions m
   WHERE m.id = v_version.source_manifest_version_id;

  -- 2. The ledger watermark this answer is read at (NULL when the Session has no row).
  SELECT l.through_sp, l.through_event_sequence INTO v_head_sp, v_head_seq
    FROM public.session_semantic_commit_instants l WHERE l.session_id = v_session
   ORDER BY l.through_sp DESC, l.through_event_sequence DESC LIMIT 1;

  -- 3. A V1 version presents no audio: every moment is ORDINAL_ONLY.
  IF v_contract.contract_schema_id IS DISTINCT FROM 'QANDEEL_REPLAY_RENDER_CONTRACT_V2' THEN
    RETURN QUERY
      SELECT v_version.replay_id, v_version.id, v_version.replay_version_revision, NULL::text, v_head_sp, v_head_seq,
             p.selected_ordinal, 'ORDINAL_ONLY'::text, NULL::text, NULL::integer, NULL::bigint
        FROM public.replay_analytical_projection_points p
       WHERE p.projection_version_id = v_version.analytical_projection_version_id
       ORDER BY p.selected_ordinal;
    RETURN;
  END IF;

  -- 4. The presented recordings: the plan's runs, in presentation order. An empty plan is the plan's own refusal.
  SELECT count(*)::integer,
         array_agg(pl.recording_id ORDER BY pl.entry_ordinal) FILTER (WHERE pl.row_kind = 'RUN'),
         array_agg(pl.clock_start_ms ORDER BY pl.entry_ordinal) FILTER (WHERE pl.row_kind = 'RUN'),
         array_agg(pl.clock_end_ms ORDER BY pl.entry_ordinal) FILTER (WHERE pl.row_kind = 'RUN')
    INTO v_plan_rows, v_run_recordings, v_run_starts, v_run_ends
    FROM public.resolve_replay_version_audio_plan_v1(p_user_id, v_version.id) pl;
  IF v_plan_rows = 0 THEN
    RETURN;
  END IF;

  -- 5. The Session's chain: covered from its origin, one unbroken chain.
  SELECT count(*)::integer,
         min(c.from_sp) FILTER (WHERE c.k = 1),
         count(*) FILTER (WHERE c.k > 1 AND (c.from_sp, c.from_event_sequence) IS DISTINCT FROM (c.prev_sp, c.prev_seq))::integer
    INTO v_ledger_rows, v_first_from_sp, v_breaks
    FROM (SELECT l.from_sp, l.from_event_sequence,
                 lag(l.through_sp) OVER w AS prev_sp, lag(l.through_event_sequence) OVER w AS prev_seq,
                 row_number() OVER w AS k
            FROM public.session_semantic_commit_instants l WHERE l.session_id = v_session
          WINDOW w AS (ORDER BY l.through_sp, l.through_event_sequence)) c;
  v_session_state := CASE
    WHEN v_ledger_rows = 0 OR v_first_from_sp <> 0 THEN 'UNESTABLISHED'
    WHEN v_breaks > 0 THEN 'BROKEN'
    ELSE 'RECORDED' END;

  RETURN QUERY
    WITH points AS (
      -- REPLAY-RECOVERY-01 (0209, §7): a moment's analysis is placed at the position it shows (its own or the one it holds);
      -- an ABSENT moment has none to place.
      SELECT p.selected_ordinal AS ord, coalesce(p.held_session_position, p.represented_session_position) AS tc,
             p.analysis_state AS state
        FROM public.replay_analytical_projection_points p
       WHERE p.projection_version_id = v_version.analytical_projection_version_id
    ), runs AS (
      SELECT u.n::integer AS n, u.rec, u.a, u.b
        FROM unnest(coalesce(v_run_recordings, ARRAY[]::uuid[]), coalesce(v_run_starts, ARRAY[]::bigint[]),
                    coalesce(v_run_ends, ARRAY[]::bigint[])) WITH ORDINALITY AS u(rec, a, b, n)
    ), calls AS (
      -- Only a live call of the version's own Session can certify; a Voice Note has no call.
      SELECT DISTINCT r.id AS rec, r.call_id AS call
        FROM voice_private.recordings r JOIN voice_private.calls c ON c.id = r.call_id
       WHERE r.id IN (SELECT runs.rec FROM runs) AND r.recording_kind = 'LIVE_CALL'
         AND c.session_id = v_session AND c.user_id = p_user_id
    ), completing AS (
      -- The first row whose through passes TC (see the header): the earliest commit of the sealed K(TC).
      SELECT pt.ord, t.through_sp AS sp, t.through_event_sequence AS seq
        FROM points pt
        LEFT JOIN LATERAL (
          SELECT l.through_sp, l.through_event_sequence FROM public.session_semantic_commit_instants l
           WHERE l.session_id = v_session AND l.through_sp > pt.tc
           ORDER BY l.through_sp, l.through_event_sequence LIMIT 1) t ON true
    ), certified AS (
      SELECT k.ord, cl.rec, voice_private.replay_call_certified_capture_ms_v1(cl.call, k.sp, k.seq) AS x
        FROM completing k CROSS JOIN calls cl
       WHERE k.sp IS NOT NULL AND v_session_state = 'RECORDED'
    ), placed AS (
      SELECT DISTINCT ON (ce.ord) ce.ord, ru.n, greatest(ce.x, ru.a) AS at
        FROM certified ce JOIN runs ru ON ru.rec = ce.rec AND ru.b > ce.x
       WHERE ce.x IS NOT NULL
       ORDER BY ce.ord, ru.n, greatest(ce.x, ru.a)
    )
    SELECT v_version.replay_id, v_version.id, v_version.replay_version_revision, v_contract.source_window_binding_digest,
           v_head_sp, v_head_seq, k.ord,
           CASE WHEN pp.state = 'ABSENT' THEN 'NOT_ANALYZED'
                WHEN v_session_state <> 'RECORDED' THEN v_session_state
                WHEN k.sp IS NULL THEN 'BROKEN'
                ELSE 'RECORDED' END,
           CASE WHEN pp.state = 'ABSENT' OR v_session_state <> 'RECORDED' OR k.sp IS NULL THEN NULL
                WHEN pc.ord IS NOT NULL THEN 'IN_RECORDING'
                ELSE 'AFTER_END' END,
           CASE WHEN pp.state <> 'ABSENT' AND v_session_state = 'RECORDED' AND k.sp IS NOT NULL THEN pc.n END,
           CASE WHEN pp.state <> 'ABSENT' AND v_session_state = 'RECORDED' AND k.sp IS NOT NULL THEN pc.at END
      FROM completing k JOIN points pp ON pp.ord = k.ord LEFT JOIN placed pc ON pc.ord = k.ord
     ORDER BY k.ord;
END$$;

-- Forward-replaced from 0206_s8b_07_replay_export_audio_v1.sql (substitution "export-layout" in database/replay-recovery-0209-substitutions.mjs).
CREATE OR REPLACE FUNCTION voice_private.transient_export_layout_v1(p_user_id uuid, p_replay_version_id uuid, p_text_pace_ms integer[])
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
  -- REPLAY-RECOVERY-01 (0209, RR-8): a Replay of written messages alone is laid out on its paces alone; its parts are silence.
  IF (v_runs = 0 AND v_texts = 0) OR v_pending THEN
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

-- Forward-replaced from 0169_replay_personal_secure_integration_erasure_v1.sql (substitution "conversation-list" in database/replay-recovery-0209-substitutions.mjs).
CREATE OR REPLACE FUNCTION replay_private.list_my_conversation_replays_v1(p_session_id uuid)
RETURNS TABLE (replay_id uuid, replay_lifecycle text, created_at timestamptz, current_replay_version_id uuid,
               current_version_finalized boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user uuid := (SELECT auth.uid());
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'REPLAY_AUTHENTICATION_REQUIRED' USING ERRCODE = '42501';
  END IF;
  IF p_session_id IS NULL THEN
    RAISE EXCEPTION 'REPLAY_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  RETURN QUERY
    SELECT r.id, r.current_lifecycle, r.created_at, cv.current_replay_version_id,
           EXISTS (SELECT 1 FROM public.replay_version_finalizations f WHERE f.replay_version_id = cv.current_replay_version_id)
      FROM public.replays r
      JOIN public.replay_draft_state s ON s.replay_id = r.id
      JOIN public.replay_source_manifest_versions m ON m.id = s.current_source_manifest_version_id
      LEFT JOIN public.replay_current_version_state cv ON cv.replay_id = r.id
     WHERE r.created_by_user_id = v_user AND m.source_class = 'MY_WORLD' AND m.personal_session_id = p_session_id
     -- REPLAY-RECOVERY-01 (0209, final decision 1): the newest 100, newest first; an older Replay is kept, only not listed.
     ORDER BY r.created_at DESC, r.id DESC
     LIMIT 100;
END$$;

-- Forward-replaced from 0207_s8b_07_replay_distribution_delivery_v1.sql (substitution "video-hint" in database/replay-recovery-0209-substitutions.mjs).
CREATE OR REPLACE FUNCTION replay_private.read_my_replay_video_availability_v1(p_replay_id uuid, p_replay_version_id uuid)
RETURNS TABLE (create_available boolean, share_available boolean, publish_available boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user uuid := (SELECT auth.uid());
  v_projection uuid;
  v_ok boolean;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'REPLAY_AUTHENTICATION_REQUIRED' USING ERRCODE = '42501';
  END IF;
  IF p_replay_id IS NULL OR p_replay_version_id IS NULL THEN
    RAISE EXCEPTION 'REPLAY_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT v.analytical_projection_version_id INTO v_projection
    FROM public.replay_versions v
    JOIN public.replays r ON r.id = v.replay_id AND r.created_by_user_id = v_user
    JOIN public.replay_render_contract_versions c
      ON c.id = v.render_contract_version_id AND c.source_window_binding_digest IS NOT NULL
   WHERE v.id = p_replay_version_id AND v.replay_id = p_replay_id
     -- REPLAY-RECOVERY-01 (0209, final decision 3): every viewable Replay can be made into a video: a finalized
     -- version, or the current version of a Replay left at preview before 0209, which the engine's own finalization
     -- completes when the video is prepared (prepare_my_replay_video_package_v1). No retired command; nothing recreated.
     AND (EXISTS (SELECT 1 FROM public.replay_version_finalizations f
                   WHERE f.replay_version_id = v.id AND f.replay_id = v.replay_id)
          OR (r.current_lifecycle = 'PREVIEW_READY'
              AND EXISTS (SELECT 1 FROM public.replay_current_version_state cv
                           WHERE cv.replay_id = v.replay_id AND cv.current_replay_version_id = v.id)));
  v_ok := FOUND
    AND voice_private.capability_enabled_v1('REPLAY_AUDIO_DISTRIBUTION')
    AND EXISTS (SELECT 1 FROM replay_private.replay_launch_capability_states s
                 WHERE s.capability_scope = 'PERSONAL_REPLAY' AND s.feature_flag_state = 'ENABLED'
                   AND s.launch_requirements_state IN ('SATISFIED', 'WAIVED_BY_AUTHORIZED_GOVERNANCE'))
    AND (SELECT a.availability_state FROM public.derive_replay_version_current_availability_v1(p_replay_id, p_replay_version_id) a)
        IS NOT DISTINCT FROM 'CURRENT'
    AND coalesce((SELECT s.resolution_state ~ '^RESOLVED'
                    FROM public.resolve_replay_analytical_distribution_authority_v1(v_projection) s), false);
  -- The source half too, as I-06C's preparation derives it (the ONE derivation, frozen, unchanged): a version whose
  -- selection carries material whose protected-human authority is unresolved (QANDEEL-authored Personal material today)
  -- would be refused at the press; the hint offers nothing the server would then refuse (the HONOR dry run, 2026-11-30).
  IF v_ok THEN
    BEGIN
      PERFORM 1 FROM public.derive_replay_distribution_required_approvers_v1(p_replay_version_id);
    EXCEPTION WHEN SQLSTATE '55000' OR SQLSTATE 'P0001' OR SQLSTATE 'P0002' THEN
      v_ok := false;
    END;
  END IF;
  RETURN QUERY SELECT v_ok, v_ok,
    v_ok AND EXISTS (SELECT 1 FROM public.resolve_public_audience_admission_v1(v_user) a
                      WHERE a.admission = 'ADMITTED' AND a.viewer_class = 'REGISTERED');
END$$;

-- Forward-replaced from 0207_s8b_07_replay_distribution_delivery_v1.sql (substitution "video-prepare" in database/replay-recovery-0209-substitutions.mjs).
CREATE OR REPLACE FUNCTION replay_private.prepare_my_replay_video_package_v1(
  p_command_id uuid, p_replay_id uuid, p_replay_version_id uuid, p_destination_action text
) RETURNS TABLE (outcome text, package_id uuid, destination_action text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user uuid := (SELECT auth.uid());
  v_publish boolean := p_destination_action = 'PUBLISH_TO_PUBLIC_WORLD';
  v_package uuid;
  v_existing uuid;
  v_experience uuid;
  v_retry boolean;
  v_hint record;
  v_unfinished boolean;
  v_gate record;
  v_finalize uuid;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'REPLAY_AUTHENTICATION_REQUIRED' USING ERRCODE = '42501';
  END IF;
  IF p_command_id IS NULL OR p_replay_id IS NULL OR p_replay_version_id IS NULL OR p_destination_action IS NULL
     OR p_destination_action NOT IN ('DOWNLOAD', 'SHARE_EXTERNALLY', 'PUBLISH_TO_PUBLIC_WORLD') THEN
    RAISE EXCEPTION 'REPLAY_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  v_package := replay_private.derive_identity_v1('REPLAY_VIDEO_PACKAGE', v_user, p_command_id);
  -- A committed command of this human re-runs its chain from history (each step answers what it committed), gate or no.
  SELECT EXISTS (SELECT 1 FROM public.replay_distribution_prepare_commands c
                  WHERE c.id = p_command_id AND c.actor_user_id = v_user) INTO v_retry;
  IF NOT v_retry THEN
    SELECT h.* INTO v_hint FROM replay_private.read_my_replay_video_availability_v1(p_replay_id, p_replay_version_id) h;
    IF NOT v_hint.create_available OR (v_publish AND NOT v_hint.publish_available) THEN
      RETURN QUERY SELECT 'NOT_AVAILABLE_NOW'::text, NULL::uuid, p_destination_action;
      RETURN;
    END IF;
    -- One standing package per destination and version: the creator's own, approved by them and every approval still
    -- effective; a delivery package AUTHORIZED, a PUBLISH package not withdrawn and, once committed, still standing.
    SELECT p.id INTO v_existing
      FROM public.replay_distribution_package_versions p
      JOIN public.replays r ON r.id = p.replay_id AND r.created_by_user_id = v_user
     WHERE p.replay_id = p_replay_id AND p.replay_version_id = p_replay_version_id
       AND p.destination_action = p_destination_action
       AND EXISTS (SELECT 1 FROM public.replay_distribution_approvals a
                    WHERE a.distribution_package_version_id = p.id AND a.approver_user_id = v_user)
       AND NOT EXISTS (SELECT 1 FROM public.derive_replay_distribution_effective_approvals_v1(p.id) s
                        WHERE s.effective_state <> 'EFFECTIVE')
       AND CASE WHEN v_publish THEN
             NOT EXISTS (SELECT 1 FROM voice_private.public_media_objects m
                          WHERE m.package_id = p.id AND m.media_state = 'WITHDRAWN')
             AND (NOT EXISTS (SELECT 1 FROM public.replay_distribution_authorizations z
                               WHERE z.distribution_package_version_id = p.id)
                  OR voice_private.public_media_publication_stands_v1(p.id))
           ELSE EXISTS (SELECT 1 FROM public.replay_distribution_authorizations z
                         WHERE z.distribution_package_version_id = p.id
                           AND z.distribution_state = 'AUTHORIZED_FOR_DELIVERY') END
     ORDER BY p.package_revision DESC
     LIMIT 1;
    IF v_existing IS NOT NULL THEN
      RETURN QUERY SELECT 'ALREADY_PREPARED'::text, v_existing, p_destination_action;
      RETURN;
    END IF;
  END IF;

  -- REPLAY-RECOVERY-01 (0209, final decision 3): a Replay left at preview before 0209 is finalized by the engine first.
  v_unfinished := NOT EXISTS (SELECT 1 FROM public.replay_version_finalizations f
                               WHERE f.replay_version_id = p_replay_version_id AND f.replay_id = p_replay_id);
  IF v_unfinished THEN
    SELECT * INTO v_gate FROM replay_private.bind_replay_launch_gate_v1();
    IF v_gate.verdict <> 'ALLOW' THEN
      RETURN QUERY SELECT 'NOT_AVAILABLE_NOW'::text, NULL::uuid, p_destination_action;
      RETURN;
    END IF;
  END IF;
  BEGIN
    IF v_unfinished THEN
      v_finalize := replay_private.derive_identity_v1('REPLAY_VIDEO_FINALIZE', v_user, p_command_id);
      PERFORM 1 FROM public.finalize_replay_version_v1(v_finalize, p_replay_id, p_replay_version_id);
      INSERT INTO replay_private.personal_replay_launch_evidence
        (command_kind, command_id, replay_id, capability_scope, restriction_version, feature_flag_state,
         launch_requirements_state, bound_at)
      VALUES ('FINALIZE', v_finalize, p_replay_id, 'PERSONAL_REPLAY', v_gate.restriction_version,
              v_gate.feature_flag_state, v_gate.launch_requirements_state, clock_timestamp())
      ON CONFLICT ON CONSTRAINT personal_replay_launch_evidence_pk DO NOTHING;
    END IF;
    IF v_publish THEN
      SELECT d.experience_id INTO v_experience
        FROM public_authoring_private.start_own_public_experience_draft_v1(
               replay_private.derive_identity_v1('REPLAY_VIDEO_PUBLIC_DRAFT', v_user, p_command_id)) d;
    END IF;
    PERFORM 1 FROM public.prepare_replay_distribution_package_v1(
      p_command_id, p_replay_id, p_replay_version_id, v_package, p_destination_action, v_experience,
      CASE WHEN v_publish THEN replay_private.derive_identity_v1('REPLAY_VIDEO_PUBLIC_MANIFEST', v_user, p_command_id) END,
      CASE WHEN v_publish THEN replay_private.derive_identity_v1('REPLAY_VIDEO_PUBLIC_VERSION', v_user, p_command_id) END,
      CASE WHEN v_publish THEN replay_private.derive_identity_v1('REPLAY_VIDEO_PUBLIC_ITEM', v_user, p_command_id) END);
    PERFORM 1 FROM public.approve_replay_distribution_v1(
      replay_private.derive_identity_v1('REPLAY_VIDEO_APPROVAL', v_user, p_command_id), v_package,
      CASE WHEN v_publish THEN replay_private.derive_identity_v1('REPLAY_VIDEO_PUBLIC_APPROVAL', v_user, p_command_id) END);
    IF v_publish THEN
      -- READY through the canonical I-05A primitive (it checks the controller and the approvals and raises on any
      -- refusal); S5-02's own READY reads text bodies, which a video item does not have.
      PERFORM 1 FROM public.commit_public_experience_ready_for_review_v1(
        replay_private.derive_identity_v1('REPLAY_VIDEO_PUBLIC_READY', v_user, p_command_id), v_experience,
        replay_private.derive_identity_v1('REPLAY_VIDEO_PUBLIC_VERSION', v_user, p_command_id));
    ELSE
      PERFORM 1 FROM public.authorize_replay_distribution_v1(
        replay_private.derive_identity_v1('REPLAY_VIDEO_AUTHORIZE', v_user, p_command_id), v_package, NULL);
    END IF;
  EXCEPTION
    WHEN SQLSTATE '40001' OR SQLSTATE 'PT409' THEN
      RETURN QUERY SELECT 'SOURCE_CHANGED'::text, NULL::uuid, p_destination_action;
      RETURN;
    WHEN SQLSTATE '55000' OR SQLSTATE 'P0002' OR SQLSTATE '42501' OR SQLSTATE '0A000' THEN
      RETURN QUERY SELECT 'NOT_AVAILABLE_NOW'::text, NULL::uuid, p_destination_action;
      RETURN;
    WHEN SQLSTATE '23505' THEN
      RETURN QUERY SELECT 'COMMAND_CONFLICT'::text, NULL::uuid, p_destination_action;
      RETURN;
  END;
  RETURN QUERY SELECT CASE WHEN v_retry THEN 'ALREADY_PREPARED' ELSE 'PREPARED' END::text, v_package, p_destination_action;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. ONE ACT: OPEN MY REPLAY (§9 / §10 / §11). The whole conversation (no call, no turns), one finished call (its id),
--    a part of either (its first and last turn, in either order) or one message (the same turn twice), opened directly.
--    EXACTLY what the user chose (the Product Owner's architectural clarification, 2026-12-01): the range is never
--    extended or shortened - a human turn at its end does not bring QANDEEL's answer. Create, preview and finalize run in ONE
--    subtransaction under ONE gate binding: the act succeeds whole or leaves nothing behind - no draft, no half Replay.
--    Opening the same unchanged source again answers the Replay already opened (nothing moved, nothing duplicated); a
--    conversation whose analysis moved since opens a new one, so newly committed analysis enters only on the user's act.
--    Outcomes: OPENED; NOT_AVAILABLE_NOW (the gate); UNAVAILABLE (nothing the caller may replay there);
--    RECORDING_UNAVAILABLE (a selected spoken turn's recording is not stored yet: a call still in progress, the bound the
--    Product Owner approved, 2026-12-01; a recording no longer kept never refuses: section 2);
--    CHANGED / SOURCE_CHANGED (the conversation moved while opening: open again); COMMAND_CONFLICT.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION replay_private.open_my_replay_selection_v1(
  p_command_id uuid, p_session_id uuid, p_call_id uuid, p_first_turn_id uuid, p_last_turn_id uuid
) RETURNS TABLE (outcome text, replay_id uuid, replay_version_id uuid, moment_count integer, coverage_class text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user uuid := (SELECT auth.uid());
  v_replay uuid;
  v_preview_command uuid;
  v_finalize_command uuid;
  v_committed public.replay_create_commands;
  v_gate record;
  v_universe integer;
  v_ids uuid[];
  v_lo integer;
  v_hi integer;
  v_turns uuid[];
  v_words integer[];
  v_coverage text;
  v_live integer;
  v_existing record;
  v_created record;
  v_preview record;
  v_final record;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'REPLAY_AUTHENTICATION_REQUIRED' USING ERRCODE = '42501';
  END IF;
  IF p_command_id IS NULL OR p_session_id IS NULL OR (p_first_turn_id IS NULL) <> (p_last_turn_id IS NULL) THEN
    RAISE EXCEPTION 'REPLAY_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  v_replay := replay_private.derive_identity_v1('REPLAY', v_user, p_command_id);
  v_preview_command := replay_private.derive_identity_v1('OPEN_PREVIEW', v_user, p_command_id);
  v_finalize_command := replay_private.derive_identity_v1('OPEN_FINALIZE', v_user, p_command_id);

  -- An equivalent retry of a committed open answers that open, whatever the gate or the source say now.
  SELECT * INTO v_committed FROM public.replay_create_commands c WHERE c.id = p_command_id;
  IF FOUND THEN
    IF v_committed.actor_user_id = v_user AND v_committed.replay_id = v_replay
       AND EXISTS (SELECT 1 FROM public.replay_source_manifest_versions m
                    WHERE m.id = v_committed.source_manifest_version_id AND m.personal_session_id = p_session_id
                      AND m.personal_source_basis = 'SOURCE_TURNS') THEN
      RETURN QUERY SELECT 'OPENED'::text, v.replay_id, v.id, sp.selected_item_count, sp.coverage_class
        FROM public.replay_versions v
        JOIN public.replay_selection_spec_versions sp ON sp.id = v.selection_spec_version_id
       WHERE v.replay_id = v_replay
         AND v.id = replay_private.derive_identity_v1('REPLAY_VERSION', v_user, v_preview_command);
      RETURN;
    END IF;
    RETURN QUERY SELECT 'COMMAND_CONFLICT'::text, NULL::uuid, NULL::uuid, NULL::integer, NULL::text;
    RETURN;
  END IF;

  -- LOCK ORDER STEP 0: the capability snapshot, held FOR SHARE until this transaction ends.
  SELECT * INTO v_gate FROM replay_private.bind_replay_launch_gate_v1();
  IF v_gate.verdict <> 'ALLOW' THEN
    RETURN QUERY SELECT 'NOT_AVAILABLE_NOW'::text, NULL::uuid, NULL::uuid, NULL::integer, NULL::text;
    RETURN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.conversation_sessions s WHERE s.id = p_session_id AND s.user_id = v_user) THEN
    RETURN QUERY SELECT 'UNAVAILABLE'::text, NULL::uuid, NULL::uuid, NULL::integer, NULL::text;
    RETURN;
  END IF;

  -- THE RANGE, in the order the creator saw the conversation (the call's own turns when a call is named).
  SELECT count(*)::integer,
         array_agg(s.turn_id ORDER BY s.source_rank) FILTER (WHERE p_call_id IS NULL OR s.call_id = p_call_id)
    INTO v_universe, v_ids
    FROM replay_private.personal_source_turns_v1(p_session_id, v_user) s;
  IF v_ids IS NULL THEN
    RETURN QUERY SELECT 'UNAVAILABLE'::text, NULL::uuid, NULL::uuid, NULL::integer, NULL::text;
    RETURN;
  END IF;
  v_lo := 1;
  v_hi := cardinality(v_ids);
  IF p_first_turn_id IS NOT NULL THEN
    IF array_position(v_ids, p_first_turn_id) IS NULL OR array_position(v_ids, p_last_turn_id) IS NULL THEN
      RETURN QUERY SELECT 'UNAVAILABLE'::text, NULL::uuid, NULL::uuid, NULL::integer, NULL::text;
      RETURN;
    END IF;
    v_lo := least(array_position(v_ids, p_first_turn_id), array_position(v_ids, p_last_turn_id));
    v_hi := greatest(array_position(v_ids, p_first_turn_id), array_position(v_ids, p_last_turn_id));
  END IF;
  v_turns := v_ids[v_lo:v_hi];
  v_words := array_fill(NULL::integer, ARRAY[cardinality(v_turns)]);
  v_coverage := CASE WHEN cardinality(v_turns) = v_universe THEN 'FULL_SOURCE' ELSE 'SELECTED_EXCERPT' END;

  -- A CALL STILL IN PROGRESS (the Product Owner's final decisions, 2026-12-01): its recording is stored only when it ends,
  -- so a selection that includes one of its turns waits for the end. A recording no longer kept (past its 30-day
  -- retention, deleted, erased) never refuses the selection: the turn is presented by its words, said to be so, and its
  -- voice is never replaced (section 2).
  IF EXISTS (SELECT 1 FROM unnest(v_turns) AS t(id)
               JOIN public.conversation_turn_voice_sources vs ON vs.turn_id = t.id
               JOIN voice_private.recordings rc ON rc.id = vs.recording_id
              WHERE rc.recording_state IN ('PENDING_UPLOAD', 'RECORDING')) THEN
    RETURN QUERY SELECT 'RECORDING_UNAVAILABLE'::text, NULL::uuid, NULL::uuid, NULL::integer, NULL::text;
    RETURN;
  END IF;

  -- THE SAME SOURCE, ALREADY OPENED: the same turns, finalized, viewable now, and no analysis moved since it was opened
  -- (every moment its own sealed analysis, or held / absent at the Live Head that still stands).
  SELECT c.current_sp INTO v_live FROM public.session_semantic_clocks c
   WHERE c.session_id = p_session_id AND c.user_id = v_user;
  v_live := coalesce(v_live, 0);
  FOR v_existing IN
    SELECT r.id AS replay_id, v.id AS version_id, sp.selected_item_count, sp.coverage_class
      FROM public.replays r
      JOIN public.replay_current_version_state cv ON cv.replay_id = r.id
      JOIN public.replay_versions v ON v.id = cv.current_replay_version_id
      JOIN public.replay_version_finalizations f ON f.replay_version_id = v.id
      JOIN public.replay_source_manifest_versions m ON m.id = v.source_manifest_version_id
      JOIN public.replay_selection_spec_versions sp ON sp.id = v.selection_spec_version_id
     WHERE r.created_by_user_id = v_user AND r.current_lifecycle = 'FINALIZED'
       AND m.personal_session_id = p_session_id AND m.personal_source_basis = 'SOURCE_TURNS'
       AND m.item_count = cardinality(v_turns) AND sp.selected_item_count = m.item_count
       AND (SELECT array_agg(mi.personal_source_turn_id ORDER BY mi.source_item_ordinal)
              FROM public.replay_source_manifest_items mi WHERE mi.manifest_version_id = m.id) = v_turns
       AND NOT EXISTS (SELECT 1 FROM public.replay_analytical_projection_points pt
                        WHERE pt.projection_version_id = v.analytical_projection_version_id
                          AND pt.analysis_state <> 'OWN' AND pt.projection_live_head <> v_live)
     ORDER BY v.created_at DESC, v.id
  LOOP
    IF EXISTS (SELECT 1 FROM replay_private.version_viewing_state_v1(v_existing.replay_id, v_existing.version_id) w
                WHERE w.viewing_state = 'VIEWABLE') THEN
      RETURN QUERY SELECT 'OPENED'::text, v_existing.replay_id, v_existing.version_id, v_existing.selected_item_count,
                          v_existing.coverage_class;
      RETURN;
    END IF;
  END LOOP;

  BEGIN
    SELECT * INTO v_created FROM public.create_replay_draft_v1(
      p_command_id, v_replay,
      replay_private.derive_identity_v1('SOURCE_MANIFEST', v_user, p_command_id),
      replay_private.derive_identity_v1('SELECTION_SPEC', v_user, p_command_id),
      'MY_WORLD', p_session_id, NULL, v_turns, v_turns, v_words, v_words, v_coverage);
    SELECT * INTO v_preview FROM public.prepare_replay_preview_v1(
      v_preview_command, v_replay, v_created.resulting_draft_revision,
      replay_private.derive_identity_v1('ANALYTICAL_PROJECTION', v_user, v_preview_command),
      replay_private.derive_identity_v1('RENDER_CONTRACT', v_user, v_preview_command),
      replay_private.derive_identity_v1('REPLAY_VERSION', v_user, v_preview_command));
    SELECT * INTO v_final FROM public.finalize_replay_version_v1(
      v_finalize_command, v_replay, v_preview.committed_replay_version_id);
  EXCEPTION
    WHEN SQLSTATE '40001' OR SQLSTATE 'PT409' THEN
      RETURN QUERY SELECT CASE WHEN SQLERRM = 'REPLAY_SOURCE_STALE' THEN 'SOURCE_CHANGED' ELSE 'CHANGED' END,
                          NULL::uuid, NULL::uuid, NULL::integer, NULL::text;
      RETURN;
    WHEN SQLSTATE '0A000' THEN
      RETURN QUERY SELECT CASE WHEN SQLERRM = 'REPLAY_RENDER_MEDIUM_UNAVAILABLE' THEN 'RECORDING_UNAVAILABLE'
                               ELSE 'UNAVAILABLE' END,
                          NULL::uuid, NULL::uuid, NULL::integer, NULL::text;
      RETURN;
    WHEN SQLSTATE '55000' THEN
      RETURN QUERY SELECT 'CHANGED'::text, NULL::uuid, NULL::uuid, NULL::integer, NULL::text;
      RETURN;
    WHEN SQLSTATE '23505' THEN
      RETURN QUERY SELECT 'COMMAND_CONFLICT'::text, NULL::uuid, NULL::uuid, NULL::integer, NULL::text;
      RETURN;
    WHEN SQLSTATE '22023' OR SQLSTATE 'P0002' OR SQLSTATE 'P0001' THEN
      RETURN QUERY SELECT 'UNAVAILABLE'::text, NULL::uuid, NULL::uuid, NULL::integer, NULL::text;
      RETURN;
  END;

  -- The launch evidence of each act the open performed, under the one gate binding.
  INSERT INTO replay_private.personal_replay_launch_evidence
    (command_kind, command_id, replay_id, capability_scope, restriction_version, feature_flag_state,
     launch_requirements_state, bound_at)
  SELECT k.kind, k.id, v_replay, 'PERSONAL_REPLAY', v_gate.restriction_version, v_gate.feature_flag_state,
         v_gate.launch_requirements_state, clock_timestamp()
    FROM (VALUES ('CREATE', p_command_id), ('PREVIEW', v_preview_command), ('FINALIZE', v_finalize_command)) k(kind, id)
  ON CONFLICT ON CONSTRAINT personal_replay_launch_evidence_pk DO NOTHING;

  RETURN QUERY SELECT 'OPENED'::text, v_final.committed_replay_id, v_final.committed_replay_version_id,
                      v_created.resolved_selected_item_count, v_created.resolved_coverage_class;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. THE MOMENTS, WITH THEIR ANALYTICAL STATE (§7 / §12). The v1 read, unchanged, plus each moment's state, the
--    sealed position whose analysis it shows (none when ABSENT) and whether its original voice is no longer available
--    (final decision 2). The player says honestly what each moment carries.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION replay_private.read_my_replay_moments_v2(p_replay_id uuid, p_replay_version_id uuid)
RETURNS TABLE (selected_ordinal integer, tc integer, source_role text, original_medium text, omitted_before integer,
               source_text text, analysis_state text, analysis_tc integer, voice_unavailable boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user uuid := (SELECT auth.uid());
  v_projection uuid;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'REPLAY_AUTHENTICATION_REQUIRED' USING ERRCODE = '42501';
  END IF;
  IF p_replay_id IS NULL OR p_replay_version_id IS NULL THEN
    RAISE EXCEPTION 'REPLAY_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT v.analytical_projection_version_id INTO v_projection
    FROM public.replay_versions v JOIN public.replays r ON r.id = v.replay_id
   WHERE v.id = p_replay_version_id AND v.replay_id = p_replay_id AND r.created_by_user_id = v_user;
  IF NOT FOUND THEN
    RETURN;
  END IF;
  -- voice_unavailable (the Product Owner's final decision 2, 2026-12-01): the moment was spoken, its recording can no
  -- longer be read, and it is presented by its words (section 2). The reader is told so; the voice is never replaced.
  RETURN QUERY
    WITH spoken AS (
      SELECT si.selected_ordinal AS ord
        FROM public.replay_versions v
        JOIN public.replay_selection_spec_items si ON si.selection_spec_version_id = v.selection_spec_version_id
        JOIN public.replay_source_manifest_items mi
          ON mi.manifest_version_id = si.source_manifest_version_id AND mi.source_item_ordinal = si.source_item_ordinal
       WHERE v.id = p_replay_version_id AND mi.original_medium = 'ORIGINAL_TEXT'
         AND EXISTS (SELECT 1 FROM public.conversation_turn_voice_sources vs WHERE vs.turn_id = mi.personal_source_turn_id))
    SELECT m.selected_ordinal, m.tc, m.source_role, m.original_medium, m.omitted_before, m.source_text,
           pt.analysis_state,
           CASE WHEN pt.analysis_state = 'ABSENT' THEN NULL::integer
                ELSE coalesce(pt.held_session_position, pt.represented_session_position) END,
           sp.ord IS NOT NULL
      FROM replay_private.read_my_replay_moments_v1(p_replay_id, p_replay_version_id) m
      JOIN public.replay_analytical_projection_points pt
        ON pt.projection_version_id = v_projection AND pt.selected_ordinal = m.selected_ordinal
      LEFT JOIN spoken sp ON sp.ord = m.selected_ordinal
     ORDER BY m.selected_ordinal;
END$$;

-- The INVOKER wrappers: authenticated runs them; each is one read of its definer (the 0169 shape).
CREATE FUNCTION public.open_my_replay_selection_v1(
  p_command_id uuid, p_session_id uuid, p_call_id uuid, p_first_turn_id uuid, p_last_turn_id uuid
) RETURNS TABLE (outcome text, replay_id uuid, replay_version_id uuid, moment_count integer, coverage_class text)
LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path = '' AS $$
  SELECT r.outcome, r.replay_id, r.replay_version_id, r.moment_count, r.coverage_class
    FROM replay_private.open_my_replay_selection_v1(p_command_id, p_session_id, p_call_id, p_first_turn_id, p_last_turn_id) r;
$$;

CREATE FUNCTION public.read_my_replay_moments_v2(p_replay_id uuid, p_replay_version_id uuid)
RETURNS TABLE (selected_ordinal integer, tc integer, source_role text, original_medium text, omitted_before integer,
               source_text text, analysis_state text, analysis_tc integer, voice_unavailable boolean)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT r.selected_ordinal, r.tc, r.source_role, r.original_medium, r.omitted_before, r.source_text,
         r.analysis_state, r.analysis_tc, r.voice_unavailable
    FROM replay_private.read_my_replay_moments_v2(p_replay_id, p_replay_version_id) r;
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 7. ACL (the 0169 posture): owned by postgres; no role but authenticated reaches the two owner definers and their two
--    wrappers; the universe helper and the item guard are reached by no application role.
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  fn text;
  r text;
BEGIN
  FOREACH fn IN ARRAY ARRAY[
    'replay_private.personal_source_turns_v1(uuid,uuid)',
    'public.guard_replay_personal_source_turn_v1()',
    'replay_private.open_my_replay_selection_v1(uuid,uuid,uuid,uuid,uuid)',
    'replay_private.read_my_replay_moments_v2(uuid,uuid)',
    'public.open_my_replay_selection_v1(uuid,uuid,uuid,uuid,uuid)',
    'public.read_my_replay_moments_v2(uuid,uuid)'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
    FOREACH r IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM %I', fn, r);
      END IF;
    END LOOP;
  END LOOP;
END$$;
GRANT EXECUTE ON FUNCTION
  replay_private.open_my_replay_selection_v1(uuid, uuid, uuid, uuid, uuid),
  replay_private.read_my_replay_moments_v2(uuid, uuid),
  public.open_my_replay_selection_v1(uuid, uuid, uuid, uuid, uuid),
  public.read_my_replay_moments_v2(uuid, uuid)
  TO authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- 7b. THE RETIRED STEP-BY-STEP PATH (header point 5). SUPERSEDES the 0169 grants of these ten functions: the public
--     INVOKER wrapper and its replay_private definer of draft, revise, preview, finalize and reopen. The Data API
--     serves `public` to every signed-in human, so the grant - not the application's routes - is the boundary that
--     prevents a fallback. Nothing else changes: the frozen core they and the act share keeps its own grants.
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  fn text;
  r text;
BEGIN
  FOREACH fn IN ARRAY ARRAY[
    'public.create_my_replay_draft_v1(uuid,uuid,integer,integer)',
    'public.revise_my_replay_draft_v1(uuid,uuid,bigint,integer,integer)',
    'public.prepare_my_replay_preview_v1(uuid,uuid,bigint)',
    'public.finalize_my_replay_version_v1(uuid,uuid,uuid)',
    'public.reopen_my_replay_for_revision_v1(uuid,uuid,uuid)',
    'replay_private.create_my_replay_draft_v1(uuid,uuid,integer,integer)',
    'replay_private.revise_my_replay_draft_v1(uuid,uuid,bigint,integer,integer)',
    'replay_private.prepare_my_replay_preview_v1(uuid,uuid,bigint)',
    'replay_private.finalize_my_replay_version_v1(uuid,uuid,uuid)',
    'replay_private.reopen_my_replay_for_revision_v1(uuid,uuid,uuid)'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
    FOREACH r IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM %I', fn, r);
      END IF;
    END LOOP;
  END LOOP;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 8. TERMINAL SELF-ASSERTIONS. No relation was added; no function still refuses a moment for its analysis; the new
--    surface is pinned, gated and exactly as wide as reviewed.
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  n integer;
  fn text;
  r text;
BEGIN
  SELECT count(*)::integer INTO n FROM pg_class c JOIN pg_namespace ns ON ns.oid = c.relnamespace
   WHERE c.relkind = 'r' AND ((ns.nspname = 'public' AND c.relname ~ '^replay') OR ns.nspname = 'replay_private');
  IF n <> 36 THEN
    RAISE EXCEPTION '0209: the Replay relation census is %, not 36: REPLAY-RECOVERY-01 adds no relation', n;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_proc p WHERE p.prosrc LIKE '%REPLAY_ANALYTICAL_PROJECTION_OPEN_HEAD%'
                                        OR p.prosrc LIKE '%MOMENT_NOT_SEALED%') THEN
    RAISE EXCEPTION '0209: a function still refuses a moment for its analysis (OPEN_HEAD / MOMENT_NOT_SEALED)';
  END IF;
  FOREACH fn IN ARRAY ARRAY[
    'replay_private.personal_source_turns_v1(uuid,uuid)',
    'public.guard_replay_personal_source_turn_v1()',
    'replay_private.open_my_replay_selection_v1(uuid,uuid,uuid,uuid,uuid)',
    'replay_private.read_my_replay_moments_v2(uuid,uuid)',
    'public.open_my_replay_selection_v1(uuid,uuid,uuid,uuid,uuid)',
    'public.read_my_replay_moments_v2(uuid,uuid)'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid = fn::regprocedure
                      AND p.proconfig && ARRAY['search_path=""', 'search_path=']::text[]) THEN
      RAISE EXCEPTION '0209: % does not pin an empty search_path', fn;
    END IF;
    FOREACH r IN ARRAY ARRAY['anon', 'service_role'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) AND has_function_privilege(r, fn, 'EXECUTE') THEN
        RAISE EXCEPTION '0209: % executes %', r, fn;
      END IF;
    END LOOP;
    IF (fn LIKE '%open_my_replay%' OR fn LIKE '%moments_v2%') <> has_function_privilege('authenticated', fn, 'EXECUTE') THEN
      RAISE EXCEPTION '0209: authenticated reaches % other than as reviewed', fn;
    END IF;
  END LOOP;
  IF NOT EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid = 'replay_private.open_my_replay_selection_v1(uuid,uuid,uuid,uuid,uuid)'::regprocedure
                    AND p.prosecdef
                    AND position('replay_private.bind_replay_launch_gate_v1()' IN p.prosrc) > 0
                    AND position('replay_private.bind_replay_launch_gate_v1()' IN p.prosrc)
                        < position('public.create_replay_draft_v1(' IN p.prosrc)) THEN
    RAISE EXCEPTION '0209: open_my_replay_selection_v1 must bind the PERSONAL_REPLAY gate before the frozen core';
  END IF;
  -- The retired step-by-step path stays retired: no application role executes any of its ten functions.
  FOREACH fn IN ARRAY ARRAY[
    'public.create_my_replay_draft_v1(uuid,uuid,integer,integer)',
    'public.revise_my_replay_draft_v1(uuid,uuid,bigint,integer,integer)',
    'public.prepare_my_replay_preview_v1(uuid,uuid,bigint)',
    'public.finalize_my_replay_version_v1(uuid,uuid,uuid)',
    'public.reopen_my_replay_for_revision_v1(uuid,uuid,uuid)',
    'replay_private.create_my_replay_draft_v1(uuid,uuid,integer,integer)',
    'replay_private.revise_my_replay_draft_v1(uuid,uuid,bigint,integer,integer)',
    'replay_private.prepare_my_replay_preview_v1(uuid,uuid,bigint)',
    'replay_private.finalize_my_replay_version_v1(uuid,uuid,uuid)',
    'replay_private.reopen_my_replay_for_revision_v1(uuid,uuid,uuid)'] LOOP
    FOREACH r IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) AND has_function_privilege(r, fn, 'EXECUTE') THEN
        RAISE EXCEPTION '0209: % still executes the retired %', r, fn;
      END IF;
    END LOOP;
  END LOOP;
END$$;

COMMIT;
