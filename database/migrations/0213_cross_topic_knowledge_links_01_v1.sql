-- =====================================================================================================================
-- 0213 — CROSS-TOPIC-KNOWLEDGE-LINKS-01 (RECOVERY-01 Task 6; the Product Owner's Final Decisions, Controlled Contract
-- Amendment & Parallel Execution Authorization, 2026-12-03). CP-1: knowledge and revision authority.
--
-- QANDEEL must understand the person continuously across conversations, topics and time. The discovery report
-- (CTKL-01_DISCOVERY_REPORT_v1, 34/34 executable checks on the production SQL path) established, on main 7b1b5fcb:
--
--   * QAN-BL-INTEL-09. A person's own correction of a Reading from inside an open Session («I see it differently», the
--     PG-02 re-evaluation inside a Session's own post-response execution) was captured WORLD-ONLY: the open Session
--     never disclosed it, a later Session took it by baseline. The 0072 law has a legitimate anchor the writers did not
--     use - the open Session's current Live Head as a same-SP event (0072 §7.2, 0065).
--   * QAN-BL-VIS-05 / F3 and K-1.4. QANDEEL's topic names (0210), the person's aliases (0198) and the topic relations
--     (0210) advanced NO revision: the World Semantic Clock stood still while the content changed, so no client could
--     notice a same-Live-Head change, and relations had no commit order.
--   * QAN-BL-INTEL-10 (admitted by this task). The 0210 relation law `understood_sp <= TC` let a relation recorded after
--     the Live Head moved on change an already SEALED historical position after the fact.
--   * E-C. The accumulated knowledge of one topic across the person's conversations exists in storage (the Readings'
--     appearances are Session-scoped, their identities user-wide) and no production read returned it.
--   * Reply time. The reply LLM received the eight most recently updated Readings, with no date, no topic and no
--     current date; an earlier Reading could gain no evidence in a later conversation (the association authority was
--     bound to the generating Session's scope).
--
-- This migration is the database half of CP-1 (D-CTKL-01 option B, D-CTKL-02 option S2, D-CTKL-03, D-CTKL-04, §8):
--
--   1. SEMANTIC REVISION AUTHORITY (CTKL-01/SRS, S2). The relation ledger gains a DISCLOSURE ANCHOR (nullable columns:
--      anchor_session_id, anchor_session_position, anchor_same_sp_event_sequence, anchor_world_version). The 0210 writer,
--      redefined in place with its exact signature, begins a Session-associated historical capture
--      (historical_capture_begin_v1(user, understood session, false)) ONLY when it is about to write something, and
--      stamps the capture on every new relation record: the understood position (understood_session_id / understood_sp,
--      the unit whose words made it clear) and the disclosure position (the Live Head at record time, as a same-SP
--      event) are DISTINCT facts. A name write rides the same capture (a present-tense fact: it needs the revision, not
--      an anchor). ALREADY_RECORDED writes nothing and advances nothing. The 0198 alias writer, redefined in place,
--      begins a world-only capture before its insert. So every actual semantic mutation now has its own commit-ordered
--      revision (the World Semantic Clock, +1 per capturing transaction, held until commit).
--   2. THE RELATION LAW (0210's reader, redefined in place). NOW: the latest record of a pair, by commit order
--      (anchor_world_version, then id). AT (S, TC): an ANCHORED record is known exactly as every 0072 family is -
--      (anchor_session_id = S AND anchor_session_position <= TC) OR anchor_world_version <= baseline(S); a LEGACY record
--      (no anchor: written before this migration) keeps 0210's commit-instant law unchanged. No history is rewritten, no
--      anchor is invented for a legacy row, and a relation recorded after a position sealed can no longer change it.
--   3. THE TEMPORAL SIGNAL. get_session_live_state_v2 = v1's columns + world_version (the person's World Semantic Clock),
--      so the additive temporal snapshot v2 can carry the revision a client compares; v1 is untouched (installed builds).
--   4. INTEL-09 CORRECTION AUTHORITY. understanding_private / public.record_understanding_disagreement_v2 = the 0134
--      command with ONE more argument, the open Session the act came from: the caller must own it, it must be open
--      (closed_at IS NULL), and the Reading must be known to it (an event of that Session, or one at or below its
--      baseline) - the legitimate connection between the act and its anchor; anything else is refused, never guessed.
--      It begins the Session-associated capture and delegates to the unchanged 0134 body, so the MIXED step is anchored
--      at that Session's Live Head as a same-SP event. v1 stays (world-only, the act from CURRENT or an older client).
--      The resolution («I agree now») changes no Hypothesis row (0134) and so has no historical effect: nothing to anchor.
--      background_reevaluate_withdrawn_hypothesis_evidence_v2(user, source turn, limit): PG-02 captured for the durable
--      post-response execution that owns the source turn (its Session), world-only when no such execution exists.
--   5. E-C: get_my_thread_knowledge_v1(thread, limit, offset) - the caller's accumulated, PRESENT-TENSE knowledge of one
--      topic across all their conversations: the topic (name law of 0210), the Sessions it grew in, its current relations,
--      and every Reading currently bound to it anywhere, each with its present status and version, the present reliance
--      gate exactly as projection v2 applies it (words withheld unless NONE), first-formed and last-revised instants, its
--      appearances (Session, position, wall time), its historical lineage, its evidence links with their present standing,
--      the reader's contests, its latest exact-version Confidence (missing information, alternatives), its open gaps and
--      its competing Readings. Reused authority only; no new table; bounded (limit <= 64, offset) with a total count.
--   6. REPLY-TIME CONTEXT: get_my_reading_context_v1(session, terms, recent limit, relevant limit) - the caller's current
--      Readings for the reply context: the most recently updated ones (as today) AND the ones RELEVANT to this turn by
--      two existing authorities - topic continuity (bound, in any conversation, to a topic of this Session) and the
--      0171 semantic index (linked, as evidence, to a Memory indexed under the message's terms) - each with its topic's
--      present name and the day its conversation began. Recency stays one signal; it is no longer the only one.
--   7. CROSS-SESSION READING EVOLUTION (§8). A Reading bound to a topic of this Session, formed in another conversation,
--      is an association target in this one: the per-target wrapper (0032) and the batch core's pre-lock (0150) admit a
--      target that is in the Session's context (its own scope, or bound to one of the Session's topics), and a
--      cross-conversation evidence commit also records the Reading's appearance in THIS Session at the execution's
--      capture position - so this conversation's map shows the developed Reading from here on, and the earlier
--      conversation's history (its own Session's events only, or its baseline) never gains what was learned later.
--      Identity, lineage, evidence attribution (the execution's own fresh Memory) and ownership rules are unchanged; the
--      model still decides whether anything relates (the authority only widens the universe it may choose from).
--
-- Unchanged: every projection family's shape; the 0198 shape guard of projection v2; the Replay moment reads (they wrap
-- the relation rule); user isolation; the account erasure (the new columns live on a CASCADEd ledger); Motion; v1 wires.
-- =====================================================================================================================

BEGIN;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE DISCLOSURE ANCHOR on the relation ledger (SRS). Nullable: a legacy record carries none and keeps 0210's law.
-- ---------------------------------------------------------------------------------------------------------------------
ALTER TABLE public.conversation_thread_semantic_relations
  ADD COLUMN anchor_session_id uuid,
  ADD COLUMN anchor_session_position integer,
  ADD COLUMN anchor_same_sp_event_sequence bigint,
  ADD COLUMN anchor_world_version bigint,
  ADD CONSTRAINT conversation_thread_semantic_relations_anchor_check CHECK (
    (anchor_world_version IS NULL AND anchor_session_id IS NULL AND anchor_session_position IS NULL AND anchor_same_sp_event_sequence IS NULL)
    OR (anchor_world_version >= 1 AND (anchor_session_position IS NULL OR anchor_session_id IS NOT NULL) AND (anchor_session_position IS NULL OR anchor_session_position >= 1))),
  ADD CONSTRAINT conversation_thread_semantic_relations_anchor_session_fk FOREIGN KEY (anchor_session_id)
    REFERENCES public.conversation_sessions (id) ON DELETE CASCADE;
CREATE INDEX conversation_thread_semantic_relations_anchor_idx
  ON public.conversation_thread_semantic_relations (user_id, anchor_session_id, anchor_session_position);

-- The one writer (0210), redefined in place: the same validation, the same orientation, the same first-record-wins name
-- and the same change-only relations; a capture begun ONLY when something is about to be written, stamped on every new
-- relation record as its disclosure anchor. Lock order: the Session Semantic Clock, the World Semantic Clock (both inside
-- historical_capture_begin_v1, the order every capturing transaction takes), then the per-pair advisory locks.
CREATE OR REPLACE FUNCTION public.server_record_thread_semantic_knowledge_v1(p_user_id uuid, p_thread_id uuid, p_topic_name text,
  p_relations jsonb, p_prompt_version text, p_session_id uuid, p_sp integer)
RETURNS text
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_name text := CASE WHEN p_topic_name IS NULL THEN NULL ELSE btrim(regexp_replace(p_topic_name, '\s+', ' ', 'g')) END;
  v_relation jsonb;
  v_related uuid;
  v_kind text;
  v_low uuid;
  v_high uuid;
  v_latest text;
  v_written integer := 0;
  v_count integer;
  v_pending jsonb := '[]'::jsonb;
  v_name_pending boolean := false;
  v_ctx record;
BEGIN
  IF p_user_id IS NULL OR p_thread_id IS NULL OR p_relations IS NULL OR jsonb_typeof(p_relations) <> 'array'
     OR p_prompt_version IS NULL OR char_length(p_prompt_version) NOT BETWEEN 1 AND 128
     OR p_session_id IS NULL OR p_sp IS NULL OR p_sp < 1
     OR (v_name IS NOT NULL AND char_length(v_name) NOT BETWEEN 1 AND 60) THEN
    RAISE EXCEPTION 'THREAD_UNDERSTANDING_INVALID' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.conversation_threads t WHERE t.id = p_thread_id AND t.user_id = p_user_id)
     OR NOT EXISTS (SELECT 1 FROM public.conversation_sessions s WHERE s.id = p_session_id AND s.user_id = p_user_id) THEN
    RAISE EXCEPTION 'THREAD_UNDERSTANDING_NOT_OWNED' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.session_semantic_clocks c WHERE c.session_id = p_session_id AND c.user_id = p_user_id AND c.current_sp >= p_sp) THEN
    RAISE EXCEPTION 'THREAD_UNDERSTANDING_INVALID' USING ERRCODE = '22023';
  END IF;
  FOR v_relation IN SELECT e.value FROM jsonb_array_elements(p_relations) AS e(value) LOOP
    IF jsonb_typeof(v_relation) <> 'object' OR jsonb_typeof(v_relation -> 'relatedThreadId') <> 'string'
       OR NOT coalesce(v_relation ->> 'relation' IN ('PART_OF', 'CONTAINS', 'RELATED', 'NOT_RELATED'), false)
       OR (v_relation ->> 'relatedThreadId') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' THEN
      RAISE EXCEPTION 'THREAD_UNDERSTANDING_INVALID' USING ERRCODE = '22023';
    END IF;
    v_related := (v_relation ->> 'relatedThreadId')::uuid;
    IF v_related = p_thread_id THEN
      RAISE EXCEPTION 'THREAD_UNDERSTANDING_INVALID' USING ERRCODE = '22023';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.conversation_threads t WHERE t.id = v_related AND t.user_id = p_user_id) THEN
      RAISE EXCEPTION 'THREAD_UNDERSTANDING_NOT_OWNED' USING ERRCODE = '42501';
    END IF;
    IF EXISTS (SELECT 1 FROM public.conversation_threads t WHERE t.id IN (p_thread_id, v_related)
                AND t.established_session_id = p_session_id AND t.established_sp > p_sp) THEN
      RAISE EXCEPTION 'THREAD_UNDERSTANDING_INVALID' USING ERRCODE = '22023';
    END IF;
  END LOOP;
  -- What would change. A name: only when the Thread has none yet (the first record wins). A relation: only when it
  -- CHANGES the pair's current understanding. Nothing to change: nothing is written and no revision is spent.
  IF v_name IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.conversation_thread_semantic_names n WHERE n.thread_id = p_thread_id) THEN
    v_name_pending := true;
  END IF;
  FOR v_relation IN SELECT e.value FROM jsonb_array_elements(p_relations) AS e(value) LOOP
    v_related := (v_relation ->> 'relatedThreadId')::uuid;
    v_kind := v_relation ->> 'relation';
    -- One orientation per pair: the relation is restated from the lower id's side.
    IF p_thread_id < v_related THEN
      v_low := p_thread_id; v_high := v_related;
    ELSE
      v_low := v_related; v_high := p_thread_id;
      v_kind := CASE v_kind WHEN 'PART_OF' THEN 'CONTAINS' WHEN 'CONTAINS' THEN 'PART_OF' ELSE v_kind END;
    END IF;
    PERFORM pg_advisory_xact_lock(hashtextextended('thread-relation:' || v_low::text || ':' || v_high::text, 0));
    SELECT r.relation INTO v_latest FROM public.conversation_thread_semantic_relations r
     WHERE r.user_id = p_user_id AND r.thread_id = v_low AND r.related_thread_id = v_high
     ORDER BY r.anchor_world_version DESC NULLS LAST, r.id DESC LIMIT 1;
    IF NOT FOUND THEN v_latest := NULL; END IF;
    CONTINUE WHEN v_latest IS NOT DISTINCT FROM v_kind OR (v_kind = 'NOT_RELATED' AND v_latest IS NULL);
    -- The same pair twice in one judgement: the later statement is the one meant; nothing is written twice.
    v_pending := (SELECT coalesce(jsonb_agg(p.value), '[]'::jsonb) FROM jsonb_array_elements(v_pending) AS p(value)
                   WHERE NOT (p.value ->> 'low' = v_low::text AND p.value ->> 'high' = v_high::text))
                 || jsonb_build_object('low', v_low, 'high', v_high, 'kind', v_kind);
  END LOOP;
  IF NOT v_name_pending AND jsonb_array_length(v_pending) = 0 THEN
    RETURN 'ALREADY_RECORDED';
  END IF;
  -- CTKL-01 (0213): the disclosure anchor - this transaction's Session-associated capture at the understood Session's
  -- current Live Head (a same-SP event), and its own World Semantic Clock version. The understood position stays what
  -- the record says it is; the anchor says when QANDEEL actually held it.
  SELECT * INTO v_ctx FROM public.historical_capture_begin_v1(p_user_id, p_session_id, false);
  IF v_name_pending THEN
    INSERT INTO public.conversation_thread_semantic_names (thread_id, user_id, name_text, prompt_version)
    VALUES (p_thread_id, p_user_id, v_name, p_prompt_version)
    ON CONFLICT (thread_id) DO NOTHING;
    GET DIAGNOSTICS v_count = ROW_COUNT;
    v_written := v_written + v_count;
  END IF;
  FOR v_relation IN SELECT p.value FROM jsonb_array_elements(v_pending) AS p(value) LOOP
    INSERT INTO public.conversation_thread_semantic_relations (thread_id, related_thread_id, user_id, relation, understood_session_id,
      understood_sp, prompt_version, anchor_session_id, anchor_session_position, anchor_same_sp_event_sequence, anchor_world_version)
    VALUES ((v_relation ->> 'low')::uuid, (v_relation ->> 'high')::uuid, p_user_id, v_relation ->> 'kind', p_session_id, p_sp, p_prompt_version,
            v_ctx.session_id, v_ctx.session_position, v_ctx.same_sp_event_sequence, v_ctx.world_version);
    v_written := v_written + 1;
  END LOOP;
  RETURN CASE WHEN v_written > 0 THEN 'RECORDED' ELSE 'ALREADY_RECORDED' END;
END$$;

-- The reader (0210), redefined in place: the same signature, rows and orientation. NOW: the latest record of each pair by
-- commit order. AT (S, TC): an anchored record by the 0072 law; a legacy record by 0210's commit-instant law.
CREATE OR REPLACE FUNCTION public.server_read_thread_relations_v1(p_user_id uuid, p_thread_ids uuid[], p_as_of_session_id uuid, p_as_of_sp integer)
RETURNS TABLE (thread_id uuid, related_thread_id uuid, relation text, understood_session_id uuid, understood_sp integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
DECLARE
  v_at timestamptz;
  v_baseline bigint;
BEGIN
  IF p_user_id IS NULL OR p_thread_ids IS NULL OR cardinality(p_thread_ids) > 256
     OR (p_as_of_session_id IS NULL) <> (p_as_of_sp IS NULL) OR p_as_of_sp < 1 THEN
    RAISE EXCEPTION 'VOICE_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  IF p_as_of_session_id IS NOT NULL THEN
    SELECT min(u.created_at) INTO v_at FROM public.conversation_units u
     WHERE u.session_id = p_as_of_session_id AND u.user_id = p_user_id AND u.session_position = p_as_of_sp;
    IF v_at IS NULL THEN RETURN; END IF;
    SELECT b.baseline_world_version INTO v_baseline FROM public.session_historical_baselines b
     WHERE b.session_id = p_as_of_session_id AND b.user_id = p_user_id;
    IF NOT FOUND THEN v_baseline := -1; END IF;
  END IF;
  RETURN QUERY
  SELECT latest.thread_id, latest.related_thread_id, latest.relation, latest.understood_session_id, latest.understood_sp
    FROM (SELECT DISTINCT ON (r.thread_id, r.related_thread_id) r.thread_id, r.related_thread_id, r.relation,
                 r.understood_session_id, r.understood_sp
            FROM public.conversation_thread_semantic_relations r
           WHERE r.user_id = p_user_id AND r.thread_id = ANY (p_thread_ids) AND r.related_thread_id = ANY (p_thread_ids)
             AND (p_as_of_session_id IS NULL
                  OR (r.anchor_world_version IS NULL
                      AND ((r.understood_session_id = p_as_of_session_id AND r.understood_sp <= p_as_of_sp)
                           OR (r.understood_session_id <> p_as_of_session_id AND r.created_at < v_at)))
                  OR (r.anchor_world_version IS NOT NULL
                      AND ((r.anchor_session_id = p_as_of_session_id AND r.anchor_session_position IS NOT NULL AND r.anchor_session_position <= p_as_of_sp)
                           OR r.anchor_world_version <= v_baseline)))
           ORDER BY r.thread_id, r.related_thread_id, r.anchor_world_version DESC NULLS LAST, r.id DESC) latest
   WHERE latest.relation <> 'NOT_RELATED'
   ORDER BY latest.thread_id, latest.related_thread_id;
END$$;

-- The person's alias (0198, replaced forward by 0208 with the naming lock, the FOR SHARE clocks and one bound per
-- Session), redefined in place: 0208's body verbatim plus one world-only capture after its locks and before the insert,
-- so a rename is a revision of the person's world (it was none). Signature, outputs, grants, refusals and lock_timeout kept.
CREATE OR REPLACE FUNCTION public.set_conversation_thread_alias_v1(p_thread_id uuid, p_alias text)
RETURNS TABLE (thread_id uuid, alias text, created_at timestamptz)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' SET lock_timeout = '500ms' AS $$
DECLARE
  caller uuid := auth.uid();
  normalised text;
  v_alias public.conversation_thread_aliases;
BEGIN
  IF caller IS NULL THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';
  END IF;
  IF p_thread_id IS NULL THEN
    RAISE EXCEPTION 'INVALID_THREAD_ID' USING ERRCODE='22023';
  END IF;
  normalised := btrim(regexp_replace(coalesce(p_alias, ''), '\s+', ' ', 'g'));
  IF length(normalised) < 1 OR length(normalised) > 60 THEN
    RAISE EXCEPTION 'INVALID_ALIAS' USING ERRCODE='22023',
      DETAIL='An alias is 1..60 characters after whitespace normalisation.';
  END IF;
  -- Ownership, with no existence oracle: an unknown Thread and another person's Thread answer alike.
  IF NOT EXISTS (SELECT 1 FROM public.conversation_threads t WHERE t.id = p_thread_id AND t.user_id = caller) THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';
  END IF;
  -- Each statement must see every Session committed before the lock: READ COMMITTED only (the API's level).
  IF pg_catalog.current_setting('transaction_isolation') <> 'read committed' THEN
    RAISE EXCEPTION 'ALIAS_ISOLATION_UNSUPPORTED' USING ERRCODE='25000';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(public.conversation_naming_lock_key_v1(caller));
  PERFORM 1 FROM public.session_semantic_clocks c WHERE c.user_id = caller ORDER BY c.session_id FOR SHARE;
  -- CTKL-01 (0213): a rename is a semantic revision of the person's present world (F3): one world-only capture, no
  -- Session anchor. It comes AFTER the naming lock and the clocks (0208's order is kept; the world clock is taken last,
  -- as every capturing transaction takes it, so no new wait cycle is introduced) and before the alias is written.
  PERFORM public.historical_capture_begin_v1(caller, NULL, false);
  INSERT INTO public.conversation_thread_aliases (thread_id, user_id, alias)
  VALUES (p_thread_id, caller, normalised)
  RETURNING * INTO v_alias;
  INSERT INTO public.conversation_thread_alias_session_bounds (alias_id, session_id, user_id, known_after_sp)
  SELECT v_alias.id, c.session_id, caller, c.current_sp
    FROM public.session_semantic_clocks c WHERE c.user_id = caller;
  RETURN QUERY SELECT v_alias.thread_id, v_alias.alias, v_alias.created_at;
END;
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. THE TEMPORAL SIGNAL: the Session live state v2 = v1 + the person's World Semantic Clock version (0 before any
--    capture). v1 is untouched; the wire stays a delivery of LH / LF / revision - no analysis, no text.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.get_session_live_state_v2(p_session_id uuid)
RETURNS TABLE(session_id uuid, live_head integer, live_focus_kind text, live_focus_ref uuid, live_focus_sp integer, world_version bigint)
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  caller uuid := (SELECT auth.uid());
BEGIN
  IF caller IS NULL OR p_session_id IS NULL THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';
  END IF;
  RETURN QUERY
    SELECT v.session_id, v.live_head, v.live_focus_kind, v.live_focus_ref, v.live_focus_sp,
           coalesce((SELECT w.current_version FROM public.historical_world_semantic_clocks w WHERE w.user_id = caller), 0)::bigint
      FROM public.get_session_live_state_v1(p_session_id) v;
END;$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. INTEL-09: the person's correction from inside an open Session, anchored at that Session's Live Head.
-- ---------------------------------------------------------------------------------------------------------------------
-- The legitimate connection between a correction and its anchor: the caller's own Session, still open, and a Reading
-- the Session actually knows (an event of that Session, or one at or below its historical baseline). Anything else is
-- refused with a bounded code; no Session is ever chosen by guessing.
CREATE FUNCTION understanding_private.assert_session_correction_anchor_v1(p_user_id uuid, p_session_id uuid, p_hypothesis_id uuid)
RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_baseline bigint;
BEGIN
  IF p_user_id IS NULL OR p_session_id IS NULL OR p_hypothesis_id IS NULL THEN
    RAISE EXCEPTION 'UNDERSTANDING_SESSION_ANCHOR_INVALID' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.conversation_sessions s WHERE s.id = p_session_id AND s.user_id = p_user_id AND s.closed_at IS NULL) THEN
    RAISE EXCEPTION 'UNDERSTANDING_SESSION_ANCHOR_INVALID' USING ERRCODE = '22023',
      DETAIL = 'A correction is anchored only to an open Session of the caller.';
  END IF;
  SELECT b.baseline_world_version INTO v_baseline FROM public.session_historical_baselines b
   WHERE b.session_id = p_session_id AND b.user_id = p_user_id;
  IF NOT FOUND THEN v_baseline := -1; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.historical_reading_events e
                  WHERE e.user_id = p_user_id AND e.hypothesis_id = p_hypothesis_id
                    AND (e.session_id = p_session_id OR e.world_version <= v_baseline)) THEN
    RAISE EXCEPTION 'UNDERSTANDING_SESSION_ANCHOR_INVALID' USING ERRCODE = '22023',
      DETAIL = 'The Session does not know this Reading; the correction has no legitimate anchor there.';
  END IF;
END$$;

-- «I see it differently» from inside an open Session: the 0134 command, after the anchor check and the Session-associated
-- capture (same transaction, so the MIXED step's event is anchored at the Session's Live Head as a same-SP event).
CREATE FUNCTION understanding_private.record_understanding_disagreement_v2(
  p_command_id uuid, p_hypothesis_id uuid, p_expected_version integer, p_session_id uuid
) RETURNS TABLE (outcome text, contested_version integer, reevaluated_version integer, confidence_evaluation_id uuid)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user uuid := (SELECT auth.uid());
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'an authenticated caller is required' USING ERRCODE = '42501';
  END IF;
  IF p_session_id IS NULL THEN
    RAISE EXCEPTION 'UNDERSTANDING_SESSION_ANCHOR_INVALID' USING ERRCODE = '22023';
  END IF;
  PERFORM understanding_private.assert_session_correction_anchor_v1(v_user, p_session_id, p_hypothesis_id);
  PERFORM public.historical_capture_begin_v1(v_user, p_session_id, false);
  RETURN QUERY SELECT r.outcome, r.contested_version, r.reevaluated_version, r.confidence_evaluation_id
    FROM understanding_private.record_understanding_disagreement_v1(p_command_id, p_hypothesis_id, p_expected_version) r;
END$$;

CREATE FUNCTION public.record_understanding_disagreement_v2(
  p_command_id uuid, p_hypothesis_id uuid, p_expected_version integer, p_session_id uuid
) RETURNS TABLE (outcome text, contested_version integer, reevaluated_version integer, confidence_evaluation_id uuid)
LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path = '' AS $$
  SELECT r.outcome, r.contested_version, r.reevaluated_version, r.confidence_evaluation_id
    FROM understanding_private.record_understanding_disagreement_v2(p_command_id, p_hypothesis_id, p_expected_version, p_session_id) r;
$$;

-- PG-02 (0151) inside the Session's own post-response execution: captured for the execution that owns the source turn,
-- so a detachment made while the person is in a conversation is disclosed there; world-only when no execution owns it.
CREATE FUNCTION public.background_reevaluate_withdrawn_hypothesis_evidence_v2(p_user_id uuid, p_source_turn_id uuid, p_limit integer DEFAULT 32)
RETURNS integer LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE
  execution_row public.post_response_intelligence_executions;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'INVALID_PERSONAL_EVIDENCE_REEVALUATION' USING ERRCODE='22023';
  END IF;
  IF p_source_turn_id IS NOT NULL THEN
    SELECT e.* INTO execution_row FROM public.post_response_intelligence_executions e
     WHERE e.source_turn_id = p_source_turn_id AND e.user_id = p_user_id;
    IF FOUND THEN
      PERFORM public.historical_capture_begin_v1(execution_row.user_id, execution_row.session_id, false);
    END IF;
  END IF;
  RETURN public.reevaluate_withdrawn_hypothesis_evidence_core_v1(p_user_id, p_limit);
END;$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. THE TOPICS OF A SESSION and a Reading IN A SESSION'S CONTEXT (shared by E-C, the reply context and §7).
-- ---------------------------------------------------------------------------------------------------------------------
-- The Threads a Session has bound, continued or established (the union server_read_call_attention_threads_v1 uses).
CREATE FUNCTION public.session_thread_ids_v1(p_user_id uuid, p_session_id uuid)
RETURNS TABLE (thread_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT DISTINCT x.id FROM (
    SELECT b.thread_id AS id FROM public.conversation_thread_focus_bindings b
     WHERE b.session_id = p_session_id AND b.user_id = p_user_id
    UNION ALL
    SELECT r.thread_id FROM public.conversation_thread_semantic_unit_results r
     WHERE r.session_id = p_session_id AND r.user_id = p_user_id AND r.thread_id IS NOT NULL
    UNION ALL
    SELECT t.id FROM public.conversation_threads t
     WHERE t.established_session_id = p_session_id AND t.user_id = p_user_id) x
$$;

-- A Reading is in a Session's context when it is the Session's own (its scope) or currently bound, in any conversation
-- of the person, to one of the Session's topics (topic continuity is the continuity judgement's, never inferred here).
CREATE FUNCTION public.reading_in_session_context_v1(p_user_id uuid, p_session_id uuid, p_hypothesis_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.hypotheses h
                  WHERE h.id = p_hypothesis_id AND h.user_id = p_user_id
                    AND h.scope = 'CONVERSATION_SESSION:' || p_session_id::text)
      OR EXISTS (SELECT 1 FROM public.thread_reading_bindings b
                  WHERE b.hypothesis_id = p_hypothesis_id AND b.user_id = p_user_id AND b.unbound_sp IS NULL
                    AND b.thread_id IN (SELECT s.thread_id FROM public.session_thread_ids_v1(p_user_id, p_session_id) s))
$$;

-- The current Readings in a Session's context that are NOT the Session's own: what the background association authority
-- may offer as targets beside the Session's own Readings (§7's admission, read ahead so the provider is offered exactly the
-- Readings the database will admit). service_role only; the owner is the execution's, never a caller's claim.
CREATE FUNCTION public.background_session_context_reading_ids_v1(p_user_id uuid, p_session_id uuid)
RETURNS TABLE (hypothesis_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT DISTINCT h.id
    FROM public.hypotheses h
    JOIN public.thread_reading_bindings b ON b.hypothesis_id = h.id AND b.user_id = h.user_id AND b.unbound_sp IS NULL
   WHERE h.user_id = p_user_id
     AND h.status IN ('CANDIDATE', 'ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK', 'REOPENED')
     AND h.scope <> 'CONVERSATION_SESSION:' || p_session_id::text
     AND b.thread_id IN (SELECT s.thread_id FROM public.session_thread_ids_v1(p_user_id, p_session_id) s)
   ORDER BY h.id
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. E-C: the caller's accumulated present-tense knowledge of ONE topic across all their conversations.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.get_my_thread_knowledge_v1(p_thread_id uuid, p_limit integer DEFAULT 32, p_offset integer DEFAULT 0)
RETURNS TABLE (as_of timestamptz, thread jsonb, sessions jsonb, relations jsonb, reading_count integer, readings jsonb)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  caller uuid := auth.uid();
  v_thread public.conversation_threads;
BEGIN
  IF caller IS NULL THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE = '42501';
  END IF;
  IF p_thread_id IS NULL OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 64 OR p_offset IS NULL OR p_offset < 0 THEN
    RAISE EXCEPTION 'THREAD_KNOWLEDGE_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  -- The caller's own topic with a Home (the Personal World's set); an unknown and another person's answer alike.
  SELECT t.* INTO v_thread FROM public.conversation_threads t
    JOIN public.conversation_thread_homes h ON h.thread_id = t.id
   WHERE t.id = p_thread_id AND t.user_id = caller;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  WITH current_bindings AS MATERIALIZED (
    SELECT b.hypothesis_id, b.session_id, b.bound_sp,
           public.historical_session_position_wall_time_v1(b.session_id, b.bound_sp) AS bound_at
      FROM public.thread_reading_bindings b
     WHERE b.thread_id = v_thread.id AND b.user_id = caller AND b.unbound_sp IS NULL
  ), reading_order AS MATERIALIZED (
    SELECT h.id, h.updated_at, min(cb.bound_at) AS first_bound_at
      FROM public.hypotheses h
      JOIN current_bindings cb ON cb.hypothesis_id = h.id
     WHERE h.user_id = caller
     GROUP BY h.id, h.updated_at
  ), page AS MATERIALIZED (
    SELECT ro.id, row_number() OVER (ORDER BY ro.updated_at DESC, ro.id) AS ordinal
      FROM reading_order ro
     ORDER BY ro.updated_at DESC, ro.id
     OFFSET p_offset LIMIT p_limit
  ), reliance AS MATERIALIZED (
    SELECT h.id AS reading_id,
           public.hypothesis_evidence_change_core_v1(h.user_id, h.id, h.supporting_evidence_ids, h.contradicting_evidence_ids, CURRENT_TIMESTAMP) AS change
      FROM public.hypotheses h JOIN page p ON p.id = h.id
     WHERE h.user_id = caller
  ), session_rows AS (
    SELECT cb.session_id, min(cb.bound_sp) AS first_sp, max(cb.bound_sp) AS last_sp, min(cb.bound_at) AS first_at, s.created_at
      FROM current_bindings cb JOIN public.conversation_sessions s ON s.id = cb.session_id AND s.user_id = caller
     GROUP BY cb.session_id, s.created_at
  )
  SELECT
    CURRENT_TIMESTAMP AS as_of,
    jsonb_build_object(
      'id', v_thread.id,
      'name', (SELECT CASE
                 WHEN al.alias IS NOT NULL THEN jsonb_build_object('text', al.alias, 'source', 'USER_ALIAS')
                 WHEN qn.name_text IS NOT NULL THEN jsonb_build_object('text', qn.name_text, 'source', 'QANDEEL_NAME')
                 WHEN gw.wording IS NOT NULL THEN jsonb_build_object('text', gw.wording, 'source', 'GROUNDING_WORDING')
                 ELSE jsonb_build_object('text', NULL, 'source', 'NONE') END
                FROM (SELECT 1) one
                LEFT JOIN LATERAL (SELECT a.alias FROM public.conversation_thread_aliases a
                                    WHERE a.thread_id = v_thread.id AND a.user_id = caller ORDER BY a.id DESC LIMIT 1) al ON true
                LEFT JOIN public.conversation_thread_semantic_names qn ON qn.thread_id = v_thread.id AND qn.user_id = caller
                LEFT JOIN LATERAL (
                  SELECT left(btrim(regexp_replace(r.anchor_text, '\s+', ' ', 'g')), 80) AS wording
                    FROM public.conversation_emerging_focuses f
                    JOIN public.conversation_reference_resolutions r ON r.resolved_handle_id = f.grounding_handle_id AND r.session_id = f.session_id
                   WHERE f.id = v_thread.grounding_emerging_focus_id AND r.session_position <= v_thread.established_sp AND btrim(r.anchor_text) <> ''
                   ORDER BY r.session_position, r.same_sp_event_sequence, r.reference_index LIMIT 1) gw ON true),
      'origin', jsonb_build_object('sessionId', v_thread.established_session_id, 'sp', v_thread.established_sp)) AS thread,
    (SELECT coalesce(jsonb_agg(jsonb_build_object('sessionId', sr.session_id, 'firstSp', sr.first_sp, 'lastSp', sr.last_sp,
                                                   'firstAt', sr.first_at, 'startedAt', sr.created_at)
                               ORDER BY sr.created_at, sr.session_id), '[]'::jsonb) FROM session_rows sr) AS sessions,
    public.thread_relations_known_v1(caller,
      ARRAY(SELECT v_thread.id UNION SELECT r.related_thread_id FROM public.conversation_thread_semantic_relations r WHERE r.user_id = caller AND r.thread_id = v_thread.id
            UNION SELECT r.thread_id FROM public.conversation_thread_semantic_relations r WHERE r.user_id = caller AND r.related_thread_id = v_thread.id),
      NULL, NULL) AS relations,
    (SELECT count(*)::integer FROM reading_order) AS reading_count,
    (SELECT coalesce(jsonb_agg(
       jsonb_build_object(
         'id', h.id, 'type', h.type, 'domain', h.domain, 'origin', h.origin, 'scope', h.scope,
         'status', h.status, 'version', h.version,
         'firstFormed', h.created_at, 'lastRevised', h.updated_at,
         'evidenceChange', rl.change,
         'statement', CASE WHEN rl.change = 'NONE' THEN h.statement END,
         'assumptions', CASE WHEN rl.change = 'NONE' THEN to_jsonb(h.assumptions) ELSE '[]'::jsonb END,
         'disconfirmingConditions', CASE WHEN rl.change = 'NONE' THEN to_jsonb(h.disconfirming_conditions) ELSE '[]'::jsonb END,
         'appearances', (SELECT coalesce(jsonb_agg(jsonb_build_object('sessionId', cb.session_id, 'boundSp', cb.bound_sp, 'at', cb.bound_at)
                                                   ORDER BY cb.bound_at, cb.session_id, cb.bound_sp), '[]'::jsonb)
                           FROM current_bindings cb WHERE cb.hypothesis_id = h.id),
         'lineage', (SELECT coalesce(jsonb_agg(jsonb_build_object('kind', e.event_kind, 'fromStatus', e.from_status, 'toStatus', e.to_status,
                                                 'fromVersion', e.from_version, 'toVersion', e.to_version,
                                                 'sessionId', e.session_id, 'sp', e.session_position, 'at', e.created_at)
                                               ORDER BY e.world_version, e.to_version, e.created_at), '[]'::jsonb)
                       FROM public.historical_reading_events e WHERE e.hypothesis_id = h.id AND e.user_id = caller),
         'evidence', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', l.link, 'role', l.role,
                                                 'standing', public.personal_evidence_standing_v1(caller, l.link, CURRENT_TIMESTAMP))
                                               ORDER BY l.role, l.ordinal), '[]'::jsonb)
                        FROM (SELECT 'SUPPORTING'::text AS role, s.link, s.ordinal FROM unnest(h.supporting_evidence_ids) WITH ORDINALITY AS s(link, ordinal)
                              UNION ALL
                              SELECT 'CONTRADICTING', c.link, c.ordinal FROM unnest(h.contradicting_evidence_ids) WITH ORDINALITY AS c(link, ordinal)) l),
         'contests', (SELECT coalesce(jsonb_agg(jsonb_build_object('contestedVersion', c.contested_version, 'lifecycle', c.lifecycle,
                                                 'at', c.created_at, 'resolvedAt', c.resolved_at, 'resolutionReason', c.resolution_reason)
                                               ORDER BY c.created_at), '[]'::jsonb)
                        FROM public.understanding_contests c WHERE c.hypothesis_id = h.id AND c.user_id = caller),
         'confidence', (SELECT jsonb_build_object('targetVersion', ce.target_version, 'missingInformationCodes', to_jsonb(ce.missing_information_codes),
                                                  'alternativeHypothesisIds', to_jsonb(ce.alternative_hypothesis_ids),
                                                  'assumptions', CASE WHEN rl.change = 'NONE' THEN to_jsonb(ce.assumptions) ELSE '[]'::jsonb END)
                          FROM public.confidence_evaluations ce
                         WHERE ce.target_id = h.id AND ce.user_id = caller AND ce.target_type = 'HYPOTHESIS'
                           AND ce.target_version = h.version AND ce.lifecycle_state = 'EVALUATED'
                         ORDER BY ce.version DESC, ce.created_at DESC LIMIT 1),
         'openGaps', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', g.id,
                                                 'informationNeeded', CASE WHEN rl.change = 'NONE' THEN g.information_needed END,
                                                 'whyItMatters', CASE WHEN rl.change = 'NONE' THEN g.why_it_matters END)
                                               ORDER BY g.created_at), '[]'::jsonb)
                        FROM public.information_gaps g
                       WHERE g.user_id = caller AND g.status = 'OPEN' AND h.id = ANY (g.related_hypothesis_ids)),
         'competingReadingIds', to_jsonb(h.competing_hypothesis_ids)
       ) ORDER BY p.ordinal), '[]'::jsonb)
       FROM page p
       JOIN public.hypotheses h ON h.id = p.id AND h.user_id = caller
       JOIN reliance rl ON rl.reading_id = h.id) AS readings;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. THE REPLY CONTEXT: the caller's current Readings - the most recently updated, and the ones relevant to this turn.
-- ---------------------------------------------------------------------------------------------------------------------
-- `selection` says why a row is here: RECENT (one of the most recently updated), TOPIC_CONTINUITY (bound, in any
-- conversation, to a topic of this Session), EVIDENCE_TERMS (linked as evidence to a Memory the 0171 index answers for
-- the message's terms), or TOPIC_CONTINUITY_AND_EVIDENCE_TERMS. A recent row that is also relevant says the relevance.
-- Each row carries its topic's present name (the person's alias, QANDEEL's name, the grounding wording) and the day its
-- conversation began (in UTC, explicitly: the one clock of every date the context carries, whatever time zone the database
-- session runs in - D-CTKL-05). The present reliance gate is the caller's (hypothesis_evidence_reliance_v1), read after this.
CREATE FUNCTION public.get_my_reading_context_v1(p_session_id uuid, p_terms text[], p_recent_limit integer DEFAULT 32, p_relevant_limit integer DEFAULT 16)
RETURNS TABLE (id uuid, user_id uuid, statement text, type text, domain text, scope text, origin text, status text, version integer,
               supporting_evidence_ids text[], contradicting_evidence_ids text[], competing_hypothesis_ids uuid[],
               assumptions text[], disconfirming_conditions text[], created_at timestamptz, updated_at timestamptz,
               selection text, topic_thread_id uuid, topic_name text, conversation_started_on date)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
DECLARE
  caller uuid := auth.uid();
BEGIN
  IF caller IS NULL THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE = '42501';
  END IF;
  IF p_recent_limit IS NULL OR p_recent_limit NOT BETWEEN 1 AND 32 OR p_relevant_limit IS NULL OR p_relevant_limit NOT BETWEEN 0 AND 16
     OR (p_terms IS NOT NULL AND cardinality(p_terms) > 64) THEN
    RAISE EXCEPTION 'READING_CONTEXT_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  IF p_session_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.conversation_sessions s WHERE s.id = p_session_id AND s.user_id = caller) THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  WITH active AS MATERIALIZED (
    SELECT h.* FROM public.hypotheses h
     WHERE h.user_id = caller AND h.status IN ('CANDIDATE', 'ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK', 'REOPENED')
  ), session_threads AS MATERIALIZED (
    SELECT s.thread_id FROM public.session_thread_ids_v1(caller, p_session_id) s WHERE p_session_id IS NOT NULL
  ), term_memories AS MATERIALIZED (
    SELECT DISTINCT 'memory:' || t.memory_id::text AS link
      FROM public.memory_retrieval_terms t
      JOIN public.memories m ON m.id = t.memory_id AND m.user_id = caller
     WHERE t.user_id = caller AND t.term = ANY (coalesce(p_terms, '{}'::text[]))
       AND m.status = 'ACTIVE' AND (m.expires_at IS NULL OR m.expires_at > CURRENT_TIMESTAMP)
  ), relevance AS MATERIALIZED (
    SELECT a.id,
           EXISTS (SELECT 1 FROM public.thread_reading_bindings b
                    WHERE b.hypothesis_id = a.id AND b.user_id = caller AND b.unbound_sp IS NULL
                      AND b.thread_id IN (SELECT st.thread_id FROM session_threads st)) AS by_topic,
           EXISTS (SELECT 1 FROM term_memories tm
                    WHERE tm.link = ANY (a.supporting_evidence_ids) OR tm.link = ANY (a.contradicting_evidence_ids)) AS by_terms
      FROM active a
  ), recent AS (
    SELECT a.id FROM active a ORDER BY a.updated_at DESC, a.id LIMIT p_recent_limit
  ), relevant AS (
    SELECT a.id FROM active a JOIN relevance r ON r.id = a.id
     WHERE (r.by_topic OR r.by_terms) AND a.id NOT IN (SELECT rc.id FROM recent rc)
     ORDER BY a.updated_at DESC, a.id LIMIT p_relevant_limit
  ), chosen AS (
    SELECT rc.id FROM recent rc UNION SELECT rv.id FROM relevant rv
  )
  SELECT a.id, a.user_id, a.statement, a.type, a.domain, a.scope, a.origin, a.status, a.version,
         a.supporting_evidence_ids, a.contradicting_evidence_ids, a.competing_hypothesis_ids, a.assumptions, a.disconfirming_conditions,
         a.created_at, a.updated_at,
         CASE WHEN r.by_topic AND r.by_terms THEN 'TOPIC_CONTINUITY_AND_EVIDENCE_TERMS'
              WHEN r.by_topic THEN 'TOPIC_CONTINUITY'
              WHEN r.by_terms THEN 'EVIDENCE_TERMS'
              ELSE 'RECENT' END AS selection,
         tp.thread_id AS topic_thread_id,
         tp.name AS topic_name,
         (SELECT (s.created_at AT TIME ZONE 'UTC')::date FROM public.conversation_sessions s
           WHERE s.user_id = caller AND a.scope = 'CONVERSATION_SESSION:' || s.id::text) AS conversation_started_on
    FROM active a
    JOIN chosen c ON c.id = a.id
    JOIN relevance r ON r.id = a.id
    LEFT JOIN LATERAL (
      -- The Reading's topic: one of this Session's topics when it is bound to one, else the topic it first appeared in.
      SELECT t.id AS thread_id, coalesce(al.alias, qn.name_text, gw.wording) AS name
        FROM public.thread_reading_bindings b
        JOIN public.conversation_threads t ON t.id = b.thread_id AND t.user_id = caller
        LEFT JOIN LATERAL (SELECT x.alias FROM public.conversation_thread_aliases x WHERE x.thread_id = t.id AND x.user_id = caller ORDER BY x.id DESC LIMIT 1) al ON true
        LEFT JOIN public.conversation_thread_semantic_names qn ON qn.thread_id = t.id AND qn.user_id = caller
        LEFT JOIN LATERAL (
          SELECT left(btrim(regexp_replace(rr.anchor_text, '\s+', ' ', 'g')), 80) AS wording
            FROM public.conversation_emerging_focuses f
            JOIN public.conversation_reference_resolutions rr ON rr.resolved_handle_id = f.grounding_handle_id AND rr.session_id = f.session_id
           WHERE f.id = t.grounding_emerging_focus_id AND rr.session_position <= t.established_sp AND btrim(rr.anchor_text) <> ''
           ORDER BY rr.session_position, rr.same_sp_event_sequence, rr.reference_index LIMIT 1) gw ON true
       WHERE b.hypothesis_id = a.id AND b.user_id = caller AND b.unbound_sp IS NULL
       ORDER BY (b.thread_id IN (SELECT st.thread_id FROM session_threads st)) DESC, b.created_at, b.binding_id
       LIMIT 1) tp ON true
   -- The Readings in this turn's context (topic continuity, evidence terms) first, then the merely recent: the model
   -- bound (8) is taken from this order, so a relevant older Reading is not displaced by a newer unrelated one.
   ORDER BY (r.by_topic OR r.by_terms) DESC, a.updated_at DESC, a.id;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 7. CROSS-SESSION READING EVOLUTION: an association target may be a Reading in the Session's context, not only its own.
-- ---------------------------------------------------------------------------------------------------------------------
-- The per-target wrapper (0032), redefined in place: the same core, the same return; the target must be in the Session's
-- context; a cross-conversation target that was mutated also appears in THIS Session (at the execution's own capture
-- position) in every topic of this Session it is bound to - the earlier conversation's history is untouched (its events
-- carry its Session; this evidence commit carries this one).
CREATE OR REPLACE FUNCTION public.background_apply_hypothesis_evidence_update_v1(
  p_user_id uuid,
  p_session_id uuid,
  p_update_id uuid,
  p_hypothesis_id uuid,
  p_expected_version integer,
  p_evidence_id text,
  p_evidence_role text
) RETURNS TABLE(update jsonb, hypothesis jsonb) LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  v_own boolean;
  v_ctx record;
  v_thread uuid;
BEGIN
  SELECT (h.scope = 'CONVERSATION_SESSION:' || p_session_id::text) INTO v_own
    FROM public.hypotheses h WHERE h.id = p_hypothesis_id AND h.user_id = p_user_id;
  IF NOT FOUND THEN RETURN; END IF;
  IF NOT v_own AND NOT public.reading_in_session_context_v1(p_user_id, p_session_id, p_hypothesis_id) THEN RETURN; END IF;
  RETURN QUERY SELECT * FROM public.apply_hypothesis_evidence_update_core_v1(
    p_user_id, p_update_id, p_hypothesis_id, p_expected_version, p_evidence_id, p_evidence_role);
  IF NOT v_own THEN
    SELECT * INTO v_ctx FROM public.historical_capture_context_v1(p_user_id);
    IF v_ctx.session_id = p_session_id AND v_ctx.session_position IS NOT NULL THEN
      FOR v_thread IN
        SELECT s.thread_id FROM public.session_thread_ids_v1(p_user_id, p_session_id) s
         WHERE EXISTS (SELECT 1 FROM public.thread_reading_bindings b
                        WHERE b.hypothesis_id = p_hypothesis_id AND b.user_id = p_user_id AND b.thread_id = s.thread_id AND b.unbound_sp IS NULL)
         ORDER BY s.thread_id
      LOOP
        PERFORM public.record_thread_reading_appearance_v1(p_user_id, p_session_id, v_thread, p_hypothesis_id,
          v_ctx.session_position, v_ctx.same_sp_event_sequence, v_ctx.world_version);
      END LOOP;
    END IF;
  END IF;
END; $$;

-- The batch core (0150's statement verbatim, with ONLY the pre-lock target predicate widened to the Session's context).
CREATE OR REPLACE FUNCTION public.execute_post_response_hypothesis_update_batch_v1_core(p_execution_id uuid,p_invocation_ids jsonb)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 execution_row public.post_response_intelligence_executions;
 association_effect public.post_response_intelligence_effects;
 memory_reference text;
 command_count integer; bound_count integer := 0;
 command jsonb; invocation jsonb; locked_id uuid;
 mutation_update jsonb; mutation_hypothesis jsonb;
 confidence_row public.confidence_evaluations;
 confidence_status text;
 receipts jsonb := '[]'::jsonb;
 ordinal integer := 0; item integer;
 rejected boolean := false;
BEGIN
 IF NOT public.post_response_hypothesis_update_invocation_ids_valid_v1(p_invocation_ids) THEN
  RAISE EXCEPTION 'INVALID_HYPOTHESIS_UPDATE_INVOCATION_IDS' USING ERRCODE='22023';END IF;
 SELECT * INTO execution_row FROM public.post_response_intelligence_executions WHERE id=p_execution_id AND state='RUNNING' FOR UPDATE;
 IF NOT FOUND THEN RETURN false;END IF;
 IF EXISTS(SELECT 1 FROM public.post_response_intelligence_effects WHERE execution_id=p_execution_id AND effect_key='HYPOTHESIS_UPDATE_BATCH') THEN RETURN false;END IF;
 -- The exact durable A2.3a result is the ONLY command authority.
 SELECT * INTO association_effect FROM public.post_response_intelligence_effects
   WHERE execution_id=p_execution_id AND effect_key='ASSOCIATION_PROVIDER' AND state='COMPLETED';
 IF NOT FOUND OR association_effect.result_code IS DISTINCT FROM 'AUTHORIZED_COMMANDS'
    OR association_effect.result_reference IS NOT NULL
    OR association_effect.result_payload IS NULL
    OR NOT public.post_response_association_commands_valid_v1(association_effect.result_payload)
 THEN RAISE EXCEPTION 'HYPOTHESIS_UPDATE_COMMANDS_UNAVAILABLE' USING ERRCODE='42501';END IF;
 command_count := jsonb_array_length(association_effect.result_payload);
 IF jsonb_array_length(p_invocation_ids) <> command_count THEN
  RAISE EXCEPTION 'INVALID_HYPOTHESIS_UPDATE_INVOCATION_IDS' USING ERRCODE='22023';END IF;
 -- Defense in depth: the commands must still be bound to THIS execution's
 -- durable fresh Evidence. No later Memory state is consulted.
 SELECT result_reference INTO memory_reference FROM public.post_response_intelligence_effects
   WHERE execution_id=p_execution_id AND effect_key='MEMORY_WRITE' AND state='COMPLETED' AND result_code='FRESH_EVIDENCE_CREATED';
 IF NOT FOUND OR memory_reference IS NULL THEN RAISE EXCEPTION 'HYPOTHESIS_UPDATE_EVIDENCE_UNAVAILABLE' USING ERRCODE='42501';END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(association_effect.result_payload) AS entry(value) WHERE entry.value->>'evidenceId' IS DISTINCT FROM memory_reference)
 THEN RAISE EXCEPTION 'HYPOTHESIS_UPDATE_EVIDENCE_MISMATCH' USING ERRCODE='42501';END IF;
 -- Internal claim: it lives and dies with this transaction, so no CLAIMED
 -- managed row can ever be observed by a redelivery.
 INSERT INTO public.post_response_intelligence_effects(execution_id,effect_key,state) VALUES(p_execution_id,'HYPOTHESIS_UPDATE_BATCH','CLAIMED');
 -- Deterministic pre-lock: every target, bound to the execution owner and the
 -- exact conversation-session scope, locked in id order. A missing binding is
 -- a deterministic canonical rejection, not an error.
 FOR locked_id IN
   SELECT h.id FROM public.hypotheses h
    WHERE h.user_id=execution_row.user_id
      -- CTKL-01 (0213): the Session's own Readings AND the Readings in its context (bound to one of its topics).
      AND (h.scope='CONVERSATION_SESSION:'||execution_row.session_id::text
           OR public.reading_in_session_context_v1(execution_row.user_id, execution_row.session_id, h.id))
      AND h.id IN (SELECT (entry.value->>'hypothesisId')::uuid FROM jsonb_array_elements(association_effect.result_payload) AS entry(value))
    ORDER BY h.id ASC
    FOR UPDATE
 LOOP
  bound_count := bound_count + 1;
 END LOOP;
 IF bound_count <> command_count THEN
  rejected := true;
 ELSE
  -- All-or-nothing mutation phase: one inner subtransaction around the whole
  -- batch. Any expected canonical rejection (stale version 40001, ineligible
  -- or already-attached Evidence 22023, a target that vanished from the bound
  -- scope) rolls back EVERY mutation and audit row of this batch. Anything
  -- unexpected propagates and aborts the entire managed transaction.
  BEGIN
   FOR command, invocation IN
     SELECT c.value, i.value
       FROM jsonb_array_elements(association_effect.result_payload) WITH ORDINALITY AS c(value,ord)
       JOIN jsonb_array_elements(p_invocation_ids) WITH ORDINALITY AS i(value,ord2) ON c.ord=i.ord2
      ORDER BY c.ord
   LOOP
    ordinal := ordinal + 1;
    mutation_update := NULL; mutation_hypothesis := NULL;
    SELECT m."update", m.hypothesis INTO mutation_update, mutation_hypothesis
      FROM public.background_apply_hypothesis_evidence_update_v1(
        execution_row.user_id,
        execution_row.session_id,
        (invocation->>'updateId')::uuid,
        (command->>'hypothesisId')::uuid,
        (command->>'expectedVersion')::integer,
        command->>'evidenceId',
        command->>'evidenceRole') m;
    IF mutation_update IS NULL OR mutation_hypothesis IS NULL THEN
     RAISE EXCEPTION 'HYPOTHESIS_UPDATE_TARGET_UNBOUND' USING ERRCODE='22023';END IF;
    -- The returned tuple must be exactly the canonical mutation this command
    -- asked for; anything else is an internal invariant failure that aborts
    -- the whole managed transaction (never a durable rejection).
    IF mutation_update->>'id' IS DISTINCT FROM invocation->>'updateId'
     OR mutation_update->>'user_id' IS DISTINCT FROM execution_row.user_id::text
     OR mutation_hypothesis->>'user_id' IS DISTINCT FROM execution_row.user_id::text
     OR mutation_update->>'hypothesis_id' IS DISTINCT FROM command->>'hypothesisId'
     OR mutation_hypothesis->>'id' IS DISTINCT FROM command->>'hypothesisId'
     OR mutation_update->>'evidence_id' IS DISTINCT FROM command->>'evidenceId'
     OR mutation_update->>'evidence_role' IS DISTINCT FROM command->>'evidenceRole'
     OR (mutation_update->>'before_version')::integer IS DISTINCT FROM (command->>'expectedVersion')::integer
     OR (mutation_update->>'after_version')::integer IS DISTINCT FROM (command->>'expectedVersion')::integer + 1
     OR (mutation_hypothesis->>'version')::integer IS DISTINCT FROM (mutation_update->>'after_version')::integer
     OR mutation_update->>'source' IS DISTINCT FROM 'QANDEEL_HYPOTHESIS_UPDATE_LOOP'
    THEN RAISE EXCEPTION 'HYPOTHESIS_UPDATE_BATCH_INTEGRITY' USING ERRCODE='XX000';END IF;
    receipts := receipts || jsonb_build_object(
      'commandOrdinal',ordinal,
      'updateId',invocation->>'updateId',
      'confidenceEvaluationId',invocation->>'confidenceEvaluationId',
      'hypothesisId',command->>'hypothesisId',
      'expectedVersion',(command->>'expectedVersion')::integer,
      'evidenceId',command->>'evidenceId',
      'evidenceRole',command->>'evidenceRole',
      'beforeVersion',(mutation_update->>'before_version')::integer,
      'afterVersion',(mutation_update->>'after_version')::integer,
      'confidenceStatus','PENDING_RETRY');
   END LOOP;
  EXCEPTION
   WHEN SQLSTATE '40001' OR SQLSTATE 'PT409' OR SQLSTATE '22023' THEN
    rejected := true;
  END;
 END IF;
 IF rejected THEN
  -- Deterministic canonical rejection: zero mutation from this batch
  -- committed, and the typed rejection is durable. No exception text, no
  -- stack trace, no provider data.
  UPDATE public.post_response_intelligence_effects SET state='COMPLETED',completed_at=CURRENT_TIMESTAMP,result_code='UPDATES_REJECTED'
   WHERE execution_id=p_execution_id AND effect_key='HYPOTHESIS_UPDATE_BATCH' AND state='CLAIMED' AND result_code IS NULL AND result_reference IS NULL AND result_payload IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'HYPOTHESIS_UPDATE_BATCH_INTEGRITY' USING ERRCODE='XX000';END IF;
  RETURN false;
 END IF;
 -- Exact-version Confidence phase: one isolated sub-block per mutation. The
 -- target version is EXACTLY the mutation's after_version - never a
 -- latest-version re-read, never a substitution (Finding 09). A failed attempt
 -- rolls back only that evaluation and becomes a durable PENDING_RETRY
 -- receipt; the mutation batch is never rolled back by Confidence.
 FOR item IN 1..command_count LOOP
  BEGIN
   confidence_row := NULL;
   SELECT * INTO confidence_row FROM public.background_create_confidence_evaluation_v1(
     execution_row.user_id,
     ((p_invocation_ids->(item-1))->>'confidenceEvaluationId')::uuid,
     ((receipts->(item-1))->>'hypothesisId')::uuid,
     ((receipts->(item-1))->>'afterVersion')::integer);
   IF confidence_row.id IS NULL
    OR confidence_row.id::text IS DISTINCT FROM (p_invocation_ids->(item-1))->>'confidenceEvaluationId'
    OR confidence_row.user_id IS DISTINCT FROM execution_row.user_id
    OR confidence_row.target_id::text IS DISTINCT FROM (receipts->(item-1))->>'hypothesisId'
    OR confidence_row.target_type IS DISTINCT FROM 'HYPOTHESIS'
    OR confidence_row.target_version IS DISTINCT FROM ((receipts->(item-1))->>'afterVersion')::integer
    OR confidence_row.provenance IS DISTINCT FROM 'QANDEEL_CONFIDENCE_RUNTIME'
   THEN RAISE EXCEPTION 'HYPOTHESIS_UPDATE_CONFIDENCE_INTEGRITY' USING ERRCODE='22023';END IF;
   confidence_status := 'EVALUATED';
  EXCEPTION WHEN OTHERS THEN
   confidence_status := 'PENDING_RETRY';
  END;
  IF confidence_status='EVALUATED' THEN
   receipts := jsonb_set(receipts, ARRAY[(item-1)::text,'confidenceStatus'], '"EVALUATED"'::jsonb);
  END IF;
 END LOOP;
 -- Atomic durable completion: mutations, audits, Confidence rows, durable
 -- PENDING_RETRY statuses and the typed receipt commit together.
 UPDATE public.post_response_intelligence_effects SET state='COMPLETED',completed_at=CURRENT_TIMESTAMP,result_code='UPDATES_APPLIED',result_payload=receipts
  WHERE execution_id=p_execution_id AND effect_key='HYPOTHESIS_UPDATE_BATCH' AND state='CLAIMED' AND result_code IS NULL AND result_reference IS NULL AND result_payload IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'HYPOTHESIS_UPDATE_BATCH_INTEGRITY' USING ERRCODE='XX000';END IF;
 RETURN true;
END;$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 8. OWNERSHIP AND GRANTS. Postgres-owned; the server commands reach service_role only; the three Personal reads reach
--    authenticated only; the helpers reach no role.
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  fn text;
  r text;
BEGIN
  FOREACH fn IN ARRAY ARRAY[
    'public.server_record_thread_semantic_knowledge_v1(uuid,uuid,text,jsonb,text,uuid,integer)',
    'public.server_read_thread_relations_v1(uuid,uuid[],uuid,integer)',
    'public.set_conversation_thread_alias_v1(uuid,text)',
    'public.get_session_live_state_v2(uuid)',
    'understanding_private.assert_session_correction_anchor_v1(uuid,uuid,uuid)',
    'understanding_private.record_understanding_disagreement_v2(uuid,uuid,integer,uuid)',
    'public.record_understanding_disagreement_v2(uuid,uuid,integer,uuid)',
    'public.background_reevaluate_withdrawn_hypothesis_evidence_v2(uuid,uuid,integer)',
    'public.session_thread_ids_v1(uuid,uuid)',
    'public.reading_in_session_context_v1(uuid,uuid,uuid)',
    'public.background_session_context_reading_ids_v1(uuid,uuid)',
    'public.get_my_thread_knowledge_v1(uuid,integer,integer)',
    'public.get_my_reading_context_v1(uuid,text[],integer,integer)',
    'public.background_apply_hypothesis_evidence_update_v1(uuid,uuid,uuid,uuid,integer,text,text)',
    'public.execute_post_response_hypothesis_update_batch_v1_core(uuid,jsonb)'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
    FOREACH r IN ARRAY ARRAY['anon', 'authenticated', 'service_role', 'qandeel_replay_media'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN EXECUTE format('REVOKE ALL ON FUNCTION %s FROM %I', fn, r); END IF;
    END LOOP;
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    FOREACH fn IN ARRAY ARRAY[
      'public.server_record_thread_semantic_knowledge_v1(uuid,uuid,text,jsonb,text,uuid,integer)',
      'public.server_read_thread_relations_v1(uuid,uuid[],uuid,integer)',
      'public.background_reevaluate_withdrawn_hypothesis_evidence_v2(uuid,uuid,integer)',
      'public.background_session_context_reading_ids_v1(uuid,uuid)',
      'public.background_apply_hypothesis_evidence_update_v1(uuid,uuid,uuid,uuid,integer,text,text)'] LOOP
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', fn);
    END LOOP;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    FOREACH fn IN ARRAY ARRAY[
      'public.set_conversation_thread_alias_v1(uuid,text)',
      'public.get_session_live_state_v2(uuid)',
      'understanding_private.record_understanding_disagreement_v2(uuid,uuid,integer,uuid)',
      'public.record_understanding_disagreement_v2(uuid,uuid,integer,uuid)',
      'public.get_my_thread_knowledge_v1(uuid,integer,integer)',
      'public.get_my_reading_context_v1(uuid,text[],integer,integer)'] LOOP
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', fn);
    END LOOP;
  END IF;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 9. DEPLOY GUARD.
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
BEGIN
  IF position('CTKL-01 (0213)' IN (SELECT p.prosrc FROM pg_proc p
       WHERE p.oid = 'public.server_record_thread_semantic_knowledge_v1(uuid,uuid,text,jsonb,text,uuid,integer)'::regprocedure)) = 0
     OR position('anchor_world_version' IN (SELECT p.prosrc FROM pg_proc p
       WHERE p.oid = 'public.server_read_thread_relations_v1(uuid,uuid[],uuid,integer)'::regprocedure)) = 0
     OR position('CTKL-01 (0213)' IN (SELECT p.prosrc FROM pg_proc p
       WHERE p.oid = 'public.set_conversation_thread_alias_v1(uuid,text)'::regprocedure)) = 0
     OR position('reading_in_session_context_v1' IN (SELECT p.prosrc FROM pg_proc p
       WHERE p.oid = 'public.execute_post_response_hypothesis_update_batch_v1_core(uuid,jsonb)'::regprocedure)) = 0 THEN
    RAISE EXCEPTION '0213: the forward-replaced statements must be in place';
  END IF;
  IF NOT (SELECT p.proconfig @> ARRAY['lock_timeout=500ms'] FROM pg_proc p
           WHERE p.oid = 'public.set_conversation_thread_alias_v1(uuid,text)'::regprocedure) THEN
    RAISE EXCEPTION '0213: the alias must keep 0208''s own lock_timeout';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated')
     AND (has_function_privilege('authenticated', 'public.server_record_thread_semantic_knowledge_v1(uuid,uuid,text,jsonb,text,uuid,integer)', 'EXECUTE')
       OR has_function_privilege('authenticated', 'public.server_read_thread_relations_v1(uuid,uuid[],uuid,integer)', 'EXECUTE')
       OR has_function_privilege('authenticated', 'public.background_reevaluate_withdrawn_hypothesis_evidence_v2(uuid,uuid,integer)', 'EXECUTE')
       OR has_function_privilege('authenticated', 'public.session_thread_ids_v1(uuid,uuid)', 'EXECUTE')
       OR has_function_privilege('authenticated', 'public.reading_in_session_context_v1(uuid,uuid,uuid)', 'EXECUTE')
       OR has_function_privilege('authenticated', 'public.background_session_context_reading_ids_v1(uuid,uuid)', 'EXECUTE')
       OR has_function_privilege('authenticated', 'understanding_private.assert_session_correction_anchor_v1(uuid,uuid,uuid)', 'EXECUTE')
       OR has_table_privilege('authenticated', 'public.conversation_thread_semantic_relations', 'SELECT')
       OR has_table_privilege('authenticated', 'public.thread_reading_bindings', 'SELECT')
       OR NOT has_function_privilege('authenticated', 'public.get_session_live_state_v2(uuid)', 'EXECUTE')
       OR NOT has_function_privilege('authenticated', 'public.record_understanding_disagreement_v2(uuid,uuid,integer,uuid)', 'EXECUTE')
       OR NOT has_function_privilege('authenticated', 'public.get_my_thread_knowledge_v1(uuid,integer,integer)', 'EXECUTE')
       OR NOT has_function_privilege('authenticated', 'public.get_my_reading_context_v1(uuid,text[],integer,integer)', 'EXECUTE')) THEN
    RAISE EXCEPTION '0213: the knowledge reaches a client only through the authorized reads';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
     AND (has_function_privilege('anon', 'public.get_session_live_state_v2(uuid)', 'EXECUTE')
       OR has_function_privilege('anon', 'public.record_understanding_disagreement_v2(uuid,uuid,integer,uuid)', 'EXECUTE')
       OR has_function_privilege('anon', 'public.get_my_thread_knowledge_v1(uuid,integer,integer)', 'EXECUTE')
       OR has_function_privilege('anon', 'public.get_my_reading_context_v1(uuid,text[],integer,integer)', 'EXECUTE')) THEN
    RAISE EXCEPTION '0213: no anonymous read or command';
  END IF;
  IF (SELECT pg_get_function_result('public.get_session_live_state_v2(uuid)'::regprocedure))
     <> regexp_replace((SELECT pg_get_function_result('public.get_session_live_state_v1(uuid)'::regprocedure)), '\)$', ', world_version bigint)') THEN
    RAISE EXCEPTION '0213: the live state v2 is v1 plus one column';
  END IF;
END$$;

COMMIT;
