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
--   7b. D-CTKL-15 (the Product Owner, 2026-12-04). The ONE appearance recorder (0072) trusted its coordinate arguments:
--      a privileged caller could place an appearance at a SEALED position and only the Replay digest noticed, after the
--      fact. It now refuses, at the write boundary, any position other than the Session's open head, any same-SP
--      sequence the Session clock has not reserved, and any World version ahead of the person's clock. Every production
--      caller (bind, the two derivation triggers, the §7 wrapper) already writes at the head from the capture context,
--      so none changes; the idempotent return of an existing open appearance is kept (it writes nothing).
--   7c. §10 / D-CTKL-13 (the Product Owner, 2026-12-04). The reliance leaf (0151 / 0152 / 0186 personal_evidence_standing_v1)
--      is re-created ONCE as a parse-once plpgsql function: the same CASE, the evidence link parsed once per call instead
--      of once per row of the person's memories (measured: the v2 head projection of 402 Readings 1 072 ms -> 296 ms, the
--      answers byte-identical). A declared Controlled Change on a frozen predicate (the INTEL-TM-01 contract).
--   7d. D-CTKL-10, Option R (2026-12-04). A relationship between Readings is itself a Reading: a generated Reading may
--      carry the ids of the earlier Readings it relates to (nullable, at most eight), proposed by the generation's ONE
--      provider call from the current Readings the server showed it, recorded while the candidate claim is open, judged
--      against the durable candidate set and canonical truth when the Readings persist (the same transaction), immutable
--      after. E-C answers it as relatedReadingIds. No second engine, no relation kinds, no inferred relation.
--   8. §12 / D-CTKL-11 (2026-12-04). What a reply actually received is recorded for its turn BEFORE the turn completes
--      (conversation_turn_reading_supplies); a Reading so supplied to a COMPLETED turn of a Session is in that Session's
--      context (the third disjunct of reading_in_session_context_v1), so the turn's own background association may develop
--      it - knowledge formation stays the model's; retrieval itself forms nothing and shows nothing. The context ids the
--      association authority is offered are bounded (32, the most recently revised).
--
-- Unchanged: every projection family's shape; the 0198 shape guard of projection v2; the Replay moment reads (they wrap
-- the relation rule); user isolation; the account erasure (the new columns live on a CASCADEd ledger; the three records of
-- Step B cascade from the account and are registered with the census); the frozen 0021 / 0036 writers and the hypotheses
-- table (no new column); Motion; v1 wires.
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
-- 3b. THE THREE RECORDS OF STEP B (the Product Owner's Final Decisions, 2026-12-04): what a reply received, what a new
--     Reading relates to, and the proposal that relates it. Postgres-owned, row-level security on, reachable by no
--     application role; each hangs off the account (ON DELETE CASCADE) and off its parent row, and is registered with the
--     account erasure census as ACCOUNT_CASCADE. No column is added to the frozen hypotheses table (0130 keeps every column
--     but the six mutable ones immutable after INSERT, and the frozen 0021 writer takes no new argument), so the nullable
--     "related Readings" of a Reading (D-CTKL-10) live in a 1:1 side record keyed by the Reading itself.
-- ---------------------------------------------------------------------------------------------------------------------
-- §12 / D-CTKL-11: the Readings a reply actually received (the ones the reasoning context included for the turn), recorded
-- BEFORE the turn completes. Retrieval is not knowledge formation: this record forms nothing, revises nothing and shows
-- nothing; it only lets the turn's own background association (the model's judgement) develop a Reading the reply used.
CREATE TABLE public.conversation_turn_reading_supplies (
  source_turn_id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  session_id uuid NOT NULL,
  hypothesis_ids uuid[] NOT NULL,
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT conversation_turn_reading_supplies_turn_fk FOREIGN KEY (source_turn_id) REFERENCES public.conversation_turns (id) ON DELETE CASCADE,
  CONSTRAINT conversation_turn_reading_supplies_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE,
  CONSTRAINT conversation_turn_reading_supplies_session_fk FOREIGN KEY (session_id, user_id) REFERENCES public.conversation_sessions (id, user_id) ON DELETE CASCADE,
  CONSTRAINT conversation_turn_reading_supplies_bound_check CHECK (cardinality(hypothesis_ids) BETWEEN 1 AND 8)
);
CREATE INDEX conversation_turn_reading_supplies_session_idx ON public.conversation_turn_reading_supplies (user_id, session_id);

-- D-CTKL-10 (Option R): the Readings a Reading relates to - set once, when the Reading is persisted, from the proposal the
-- same generation made; never extended, never rewritten (the writer answers an identical replay as a no-op and refuses a
-- different payload under the same identity). The referenced Readings are the person's own and current when the relation
-- was authorized; a later status change of a referenced Reading is read through that Reading itself (the id stays, the
-- reader sees its present status); the account erasure removes everything with the account.
CREATE TABLE public.hypothesis_reading_relationships (
  hypothesis_id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  related_hypothesis_ids uuid[] NOT NULL,
  execution_id uuid NOT NULL,
  source_turn_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT hypothesis_reading_relationships_reading_fk FOREIGN KEY (hypothesis_id) REFERENCES public.hypotheses (id) ON DELETE CASCADE,
  CONSTRAINT hypothesis_reading_relationships_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE,
  CONSTRAINT hypothesis_reading_relationships_execution_fk FOREIGN KEY (execution_id) REFERENCES public.post_response_intelligence_executions (id) ON DELETE CASCADE,
  CONSTRAINT hypothesis_reading_relationships_bound_check CHECK (cardinality(related_hypothesis_ids) BETWEEN 1 AND 8),
  CONSTRAINT hypothesis_reading_relationships_not_self_check CHECK (NOT (hypothesis_id = ANY (related_hypothesis_ids)))
);
CREATE INDEX hypothesis_reading_relationships_related_idx ON public.hypothesis_reading_relationships USING gin (related_hypothesis_ids);

-- The generation's proposal (one per execution): recorded while the candidate claim is open, judged at persistence.
CREATE TABLE public.hypothesis_reading_relationship_proposals (
  execution_id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  relationships jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT hypothesis_reading_relationship_proposals_execution_fk FOREIGN KEY (execution_id) REFERENCES public.post_response_intelligence_executions (id) ON DELETE CASCADE,
  CONSTRAINT hypothesis_reading_relationship_proposals_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE,
  CONSTRAINT hypothesis_reading_relationship_proposals_shape_check CHECK (jsonb_typeof(relationships) = 'array' AND jsonb_array_length(relationships) <= 5)
);

DO $$
DECLARE
  t text;
  r text;
BEGIN
  FOREACH t IN ARRAY ARRAY['public.conversation_turn_reading_supplies', 'public.hypothesis_reading_relationships', 'public.hypothesis_reading_relationship_proposals'] LOOP
    EXECUTE format('ALTER TABLE %s OWNER TO postgres', t);
    EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON TABLE %s FROM PUBLIC', t);
    FOREACH r IN ARRAY ARRAY['anon', 'authenticated', 'service_role', 'qandeel_replay_media'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN EXECUTE format('REVOKE ALL ON TABLE %s FROM %I', t, r); END IF;
    END LOOP;
  END LOOP;
END$$;
-- The account erasure removes every row (cascade from the account, the turn, the Reading and the execution).
INSERT INTO account_erasure_private.coverage_registry (relation, coverage) VALUES
    ('conversation_turn_reading_supplies', 'ACCOUNT_CASCADE'),
    ('hypothesis_reading_relationships', 'ACCOUNT_CASCADE'),
    ('hypothesis_reading_relationship_proposals', 'ACCOUNT_CASCADE');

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

-- A Reading is in a Session's context when it is the Session's own (its scope), or currently bound, in any conversation
-- of the person, to one of the Session's topics (topic continuity is the continuity judgement's, never inferred here), or
-- (§12 / D-CTKL-11, Step B) was supplied to a reply of this Session that COMPLETED - what the reply actually received,
-- recorded by the server before the turn completed (never the turn's words, never the index; a stable record).
CREATE FUNCTION public.reading_in_session_context_v1(p_user_id uuid, p_session_id uuid, p_hypothesis_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.hypotheses h
                  WHERE h.id = p_hypothesis_id AND h.user_id = p_user_id
                    AND h.scope = 'CONVERSATION_SESSION:' || p_session_id::text)
      OR EXISTS (SELECT 1 FROM public.thread_reading_bindings b
                  WHERE b.hypothesis_id = p_hypothesis_id AND b.user_id = p_user_id AND b.unbound_sp IS NULL
                    AND b.thread_id IN (SELECT s.thread_id FROM public.session_thread_ids_v1(p_user_id, p_session_id) s))
      OR EXISTS (SELECT 1 FROM public.conversation_turn_reading_supplies s
                  JOIN public.conversation_turns t ON t.id = s.source_turn_id AND t.status = 'COMPLETED'
                 WHERE s.session_id = p_session_id AND s.user_id = p_user_id AND p_hypothesis_id = ANY (s.hypothesis_ids))
$$;

-- The current Readings in a Session's context that are NOT the Session's own: what the background association authority
-- may offer as targets beside the Session's own Readings (§7's admission, read ahead so the provider is offered exactly the
-- Readings the database will admit). service_role only; the owner is the execution's, never a caller's claim. Bounded as
-- the authority's own list is (the 32 most recently revised; the API refuses a longer answer) - D-CTKL-13.
CREATE FUNCTION public.background_session_context_reading_ids_v1(p_user_id uuid, p_session_id uuid)
RETURNS TABLE (hypothesis_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT h.id
    FROM public.hypotheses h
   WHERE h.user_id = p_user_id
     AND h.status IN ('CANDIDATE', 'ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK', 'REOPENED')
     AND h.scope <> 'CONVERSATION_SESSION:' || p_session_id::text
     AND (EXISTS (SELECT 1 FROM public.thread_reading_bindings b
                   WHERE b.hypothesis_id = h.id AND b.user_id = h.user_id AND b.unbound_sp IS NULL
                     AND b.thread_id IN (SELECT s.thread_id FROM public.session_thread_ids_v1(p_user_id, p_session_id) s))
          OR EXISTS (SELECT 1 FROM public.conversation_turn_reading_supplies s
                      JOIN public.conversation_turns t ON t.id = s.source_turn_id AND t.status = 'COMPLETED'
                     WHERE s.session_id = p_session_id AND s.user_id = p_user_id AND h.id = ANY (s.hypothesis_ids)))
   ORDER BY h.updated_at DESC, h.id
   LIMIT 32
$$;

-- §12 / D-CTKL-11: the server records, for ONE open turn of the person, the Readings its reply received. Keyed by the
-- canonical source turn (the owner and the Session are the turn's, never a caller's claim); the turn must be the person's
-- own USER turn still GENERATING (its reply is being finalized; a turn that is not open takes nothing - false); every
-- Reading must be the person's; the first record of a turn is the record (an identical replay is a no-op, a different one
-- is refused). It is read by reading_in_session_context_v1 only once the turn has COMPLETED, so a failed turn supplies
-- nothing. service_role only.
CREATE FUNCTION public.record_turn_reading_supply_v1(p_source_turn_id uuid, p_hypothesis_ids uuid[])
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  turn public.conversation_turns;
  stored uuid[];
BEGIN
  IF p_source_turn_id IS NULL OR p_hypothesis_ids IS NULL OR cardinality(p_hypothesis_ids) NOT BETWEEN 1 AND 8
     OR EXISTS (SELECT 1 FROM unnest(p_hypothesis_ids) x WHERE x IS NULL)
     OR (SELECT count(DISTINCT x) FROM unnest(p_hypothesis_ids) x) <> cardinality(p_hypothesis_ids) THEN
    RAISE EXCEPTION 'INVALID_READING_SUPPLY' USING ERRCODE = '22023',
      DETAIL = 'A supply names one to eight distinct Readings.';
  END IF;
  SELECT t.* INTO turn FROM public.conversation_turns t
   WHERE t.id = p_source_turn_id AND t.role = 'USER' AND t.status = 'GENERATING' FOR UPDATE;
  IF NOT FOUND THEN
    RETURN false;
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(p_hypothesis_ids) x
              WHERE NOT EXISTS (SELECT 1 FROM public.hypotheses h WHERE h.id = x AND h.user_id = turn.user_id)) THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.conversation_turn_reading_supplies (source_turn_id, user_id, session_id, hypothesis_ids)
  VALUES (turn.id, turn.user_id, turn.session_id, p_hypothesis_ids)
  ON CONFLICT (source_turn_id) DO NOTHING;
  IF NOT FOUND THEN
    SELECT s.hypothesis_ids INTO stored FROM public.conversation_turn_reading_supplies s WHERE s.source_turn_id = turn.id;
    IF stored IS DISTINCT FROM p_hypothesis_ids THEN
      RAISE EXCEPTION 'READING_SUPPLY_CONFLICT' USING ERRCODE = '22023',
        DETAIL = 'The first record of what a turn''s reply received is the record; a different one is refused, not merged.';
    END IF;
  END IF;
  RETURN true;
END$$;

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
         'competingReadingIds', to_jsonb(h.competing_hypothesis_ids),
         -- D-CTKL-10 (Step B): the Readings this Reading was formed in relation to; null when it relates to none.
         'relatedReadingIds', (SELECT to_jsonb(rr.related_hypothesis_ids) FROM public.hypothesis_reading_relationships rr
                                WHERE rr.hypothesis_id = h.id AND rr.user_id = caller)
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
-- Shape (Step B, the one §10 minimum correction, proven identical row for row on every abundance profile): the two relevance
-- predicates are two sets built once - the Readings bound to this Session's topics, the evidence links of the term-matched
-- Memories - tested by membership / array overlap over the active set; the facets of the CHOSEN rows (at most recent +
-- relevant) come from the row fetched by its key, and the projection starts from the chosen ids. No per-Reading correlated
-- subquery remains, so the cost is one indexed scan of the active set plus the chosen rows, whatever the planner's
-- statistics say (the correlated shape fell to nested loops at 2,000 Readings under stale statistics: 209 ms against 7 ms).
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
  ), topic_readings AS MATERIALIZED (
    -- The Readings currently bound to one of this Session's topics: one set, built once (the by_topic predicate).
    SELECT DISTINCT b.hypothesis_id FROM public.thread_reading_bindings b
     WHERE b.user_id = caller AND b.unbound_sp IS NULL AND b.thread_id IN (SELECT st.thread_id FROM session_threads st)
  ), term_links AS MATERIALIZED (
    -- The evidence links of the term-matched Memories as one array (the by_terms predicate: either evidence list overlaps it).
    SELECT coalesce(array_agg(tm.link), '{}'::text[]) AS links FROM term_memories tm
  ), recent AS (
    SELECT a.id FROM active a ORDER BY a.updated_at DESC, a.id LIMIT p_recent_limit
  ), relevant AS (
    SELECT a.id FROM active a, term_links tl
     WHERE (a.id IN (SELECT tr.hypothesis_id FROM topic_readings tr) OR a.supporting_evidence_ids && tl.links OR a.contradicting_evidence_ids && tl.links)
       AND a.id NOT IN (SELECT rc.id FROM recent rc)
     ORDER BY a.updated_at DESC, a.id LIMIT p_relevant_limit
  ), chosen AS (
    SELECT rc.id FROM recent rc UNION SELECT rv.id FROM relevant rv
  ), relevance AS MATERIALIZED (
    -- The two facets of the chosen Readings only (at most recent + relevant rows), from the row fetched by its key.
    SELECT h.id,
           (h.id IN (SELECT tr.hypothesis_id FROM topic_readings tr)) AS by_topic,
           (h.supporting_evidence_ids && tl.links OR h.contradicting_evidence_ids && tl.links) AS by_terms
      FROM chosen c JOIN public.hypotheses h ON h.id = c.id AND h.user_id = caller, term_links tl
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
    FROM chosen c
    JOIN public.hypotheses a ON a.id = c.id AND a.user_id = caller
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
-- 7b. D-CTKL-15: THE APPEARANCE RECORDER'S WRITE BOUNDARY. 0072's body verbatim plus the three refusals, placed after
--     the idempotent return (an existing open appearance is answered, never re-coordinated) and before the INSERT.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.record_thread_reading_appearance_v1(
  p_user_id uuid, p_session_id uuid, p_thread_id uuid, p_hypothesis_id uuid,
  p_session_position integer, p_event_sequence bigint, p_world_version bigint)
RETURNS TABLE(binding_id uuid, bound_sp integer, unbound_sp integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  existing public.thread_reading_bindings;
  derived uuid;
  clock_sp integer;
  clock_seq bigint;
  world_now bigint;
BEGIN
  IF p_user_id IS NULL OR p_session_id IS NULL OR p_thread_id IS NULL OR p_hypothesis_id IS NULL
     OR p_session_position IS NULL OR p_event_sequence IS NULL OR p_world_version IS NULL THEN
    RAISE EXCEPTION 'INVALID_THREAD_READING_BINDING_IDENTITY' USING ERRCODE='22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.conversation_threads t WHERE t.id = p_thread_id AND t.user_id = p_user_id)
     OR NOT EXISTS (SELECT 1 FROM public.hypotheses h WHERE h.id = p_hypothesis_id AND h.user_id = p_user_id) THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';
  END IF;
  SELECT * INTO existing FROM public.thread_reading_bindings b
   WHERE b.session_id = p_session_id AND b.thread_id = p_thread_id AND b.hypothesis_id = p_hypothesis_id AND b.unbound_sp IS NULL;
  IF FOUND THEN
    binding_id := existing.binding_id; bound_sp := existing.bound_sp; unbound_sp := existing.unbound_sp;
    RETURN NEXT; RETURN;
  END IF;
  -- CTKL-01 (0213) D-CTKL-15: the write boundary. An appearance is recorded at the Session's OPEN HEAD only, with a
  -- same-SP sequence the Session clock has reserved and a World version the person's clock has reached. A sealed
  -- position is history: it is never written, so the digest never has to catch it.
  SELECT c.current_sp, c.same_sp_event_sequence INTO clock_sp, clock_seq
    FROM public.session_semantic_clocks c WHERE c.session_id = p_session_id AND c.user_id = p_user_id;
  IF NOT FOUND OR clock_sp IS NULL THEN
    RAISE EXCEPTION 'SESSION_POSITION_NOT_ESTABLISHED' USING ERRCODE='55000',
      DETAIL='An appearance needs a Session with a committed open head.';
  END IF;
  IF p_session_position <> clock_sp THEN
    RAISE EXCEPTION 'THREAD_READING_APPEARANCE_POSITION_NOT_OPEN' USING ERRCODE='55000',
      DETAIL=format('An appearance is recorded at the Session''s open head (%s) only; position %s is %s.',
                    clock_sp, p_session_position, CASE WHEN p_session_position < clock_sp THEN 'sealed' ELSE 'not committed' END);
  END IF;
  IF p_event_sequence < 1 OR p_event_sequence > clock_seq THEN
    RAISE EXCEPTION 'THREAD_READING_APPEARANCE_SEQUENCE_NOT_RESERVED' USING ERRCODE='55000',
      DETAIL=format('Same-SP sequence %s is not reserved on the Session clock (reserved through %s).', p_event_sequence, clock_seq);
  END IF;
  SELECT w.current_version INTO world_now FROM public.historical_world_semantic_clocks w WHERE w.user_id = p_user_id;
  IF world_now IS NULL OR p_world_version > world_now THEN
    RAISE EXCEPTION 'THREAD_READING_APPEARANCE_WORLD_VERSION_AHEAD' USING ERRCODE='55000',
      DETAIL=format('World version %s is ahead of the person''s World Semantic Clock (%s).', p_world_version, coalesce(world_now::text, 'none'));
  END IF;
  derived := public.canonical_uuid_v5_v1('11be3a36-745a-54fd-a938-3f14eaedee14'::uuid,
    p_session_id::text || ':' || p_thread_id::text || ':' || p_hypothesis_id::text || ':' || p_session_position::text);
  IF EXISTS (SELECT 1 FROM public.thread_reading_bindings b WHERE b.binding_id = derived) THEN
    RAISE EXCEPTION 'THREAD_READING_BINDING_IDENTITY_CONFLICT' USING ERRCODE='22023',
      DETAIL='The same appearance identity already exists with a different validity; a Session Position never carries two lives of one appearance.';
  END IF;
  INSERT INTO public.thread_reading_bindings (
    binding_id, user_id, session_id, thread_id, hypothesis_id, bound_sp, bound_event_sequence, world_version)
  VALUES (derived, p_user_id, p_session_id, p_thread_id, p_hypothesis_id, p_session_position, p_event_sequence, p_world_version);
  binding_id := derived; bound_sp := p_session_position; unbound_sp := NULL;
  RETURN NEXT;
END;$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 7c. §10 / D-CTKL-13, the ONE evidence-backed performance correction: the reliance leaf, parsed once. The 0151 / 0152 /
--     0186 leaf personal_evidence_standing_v1 is an SQL function whose body holds a sublink, so it is never inlined and
--     runs on a generic plan in which the evidence link is parsed (personal_evidence_memory_id_v1, a regular expression)
--     for EVERY row of the person's memories (measured: ~219 evaluations per call, ~88 000 per head projection of 402
--     Readings; the reliance gate took ~1 040 ms of a ~1 460 ms projection). Here the link is parsed ONCE per call and the
--     lookup is the key probe it always meant to be. The CASE is 0186 E2's, verbatim; the answer is proven identical on
--     every evidence link of the fixture and on malformed links (reliance-leaf-task6-0213.json: standing, change core and
--     the whole v2 projection byte-identical; the v2 head projection 1 072 ms -> 296 ms). A Controlled Change on a frozen
--     predicate, declared in tests/intel-tm-01-personal-evidence-truth-maintenance-contract.test.mjs. Owner and grants are
--     the leaf's own (CREATE OR REPLACE keeps them).
-- ---------------------------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.personal_evidence_standing_v1(p_user_id uuid, p_evidence_id text, p_now timestamptz)
RETURNS text LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE
  v_memory_id uuid := public.personal_evidence_memory_id_v1(p_evidence_id);
  v_standing text;
BEGIN
  SELECT CASE
      WHEN m.status IN ('DELETED','DISABLED') THEN 'WITHDRAWN'
      WHEN m.status = 'SUPERSEDED' THEN 'CORRECTED'
      WHEN m.status IN ('ACTIVE','EXPIRED') AND m.source IN ('USER_STATED','USER_CONFIRMED','MACHINE_ASR') AND m.type <> 'DERIVED_INSIGHT' AND a.subject = 'OTHER' THEN 'NOT_SELF'
      WHEN m.status IN ('ACTIVE','EXPIRED') AND m.source IN ('USER_STATED','USER_CONFIRMED','MACHINE_ASR') AND m.type <> 'DERIVED_INSIGHT' AND a.subject IS NULL THEN 'UNATTRIBUTED'
      WHEN m.status = 'EXPIRED' OR (m.expires_at IS NOT NULL AND m.expires_at <= p_now) THEN 'LAPSED'
      WHEN m.status = 'ACTIVE' AND m.source IN ('USER_STATED','USER_CONFIRMED','MACHINE_ASR') AND m.type <> 'DERIVED_INSIGHT' AND a.subject = 'SELF' THEN 'CURRENT'
      ELSE 'OTHER' END
    INTO v_standing
    FROM public.memories m
    LEFT JOIN public.memory_subject_attributions a ON a.memory_id = m.id AND a.user_id = m.user_id
   WHERE m.user_id = p_user_id AND m.id = v_memory_id;
  RETURN coalesce(v_standing, 'OTHER');
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 7d. D-CTKL-10, Option R: a relationship between Readings is itself a Reading. The generation's ONE provider call
--     proposes, for each candidate it accepts, the earlier Readings the candidate relates to (ids drawn only from the
--     current Readings the server showed it); the server records the proposal while the candidate claim is OPEN (the set
--     is not durable yet; a redelivery that re-runs the provider replaces it), judges it against the durable candidate set
--     and canonical truth when the Readings are persisted, in the SAME transaction (the 0072 pattern of the subject
--     groundings), and never afterwards. One engine, no relation kinds, no inferred relation: the model's judgement, the
--     server's authorization.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.propose_post_response_reading_relationships_v1(p_execution_id uuid, p_relationships jsonb)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  uuid_pattern constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$';
  execution_row public.post_response_intelligence_executions;
  entry jsonb;
  related jsonb;
  candidate_ids text[] := '{}';
  related_ids uuid[];
  related_id uuid;
BEGIN
  IF p_execution_id IS NULL OR p_relationships IS NULL OR jsonb_typeof(p_relationships) <> 'array' OR jsonb_array_length(p_relationships) > 5 THEN
    RAISE EXCEPTION 'INVALID_READING_RELATIONSHIP_PROPOSAL' USING ERRCODE='22023',
      DETAIL='A proposal is a list of at most five entries, one per accepted candidate.';
  END IF;
  SELECT * INTO execution_row FROM public.post_response_intelligence_executions e WHERE e.id = p_execution_id AND e.state = 'RUNNING' FOR UPDATE;
  IF NOT FOUND THEN
    RETURN false;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.post_response_intelligence_effects f
                  WHERE f.execution_id = p_execution_id AND f.effect_key = 'CANDIDATE_PROVIDER' AND f.state = 'CLAIMED') THEN
    RAISE EXCEPTION 'READING_RELATIONSHIP_PROPOSAL_NOT_OPEN' USING ERRCODE='55000',
      DETAIL='A relationship proposal is recorded while the generation''s candidate claim is open, never after its candidate set became durable.';
  END IF;
  FOR entry IN SELECT e.value FROM jsonb_array_elements(p_relationships) AS e(value) LOOP
    IF jsonb_typeof(entry) <> 'object'
       OR (SELECT array_agg(k ORDER BY k COLLATE "C") FROM jsonb_object_keys(entry) k) IS DISTINCT FROM ARRAY['hypothesisId', 'relatedReadingIds']
       OR jsonb_typeof(entry -> 'hypothesisId') <> 'string' OR (entry ->> 'hypothesisId') !~* uuid_pattern
       OR jsonb_typeof(entry -> 'relatedReadingIds') <> 'array' THEN
      RAISE EXCEPTION 'INVALID_READING_RELATIONSHIP_PROPOSAL' USING ERRCODE='22023',
        DETAIL='An entry is exactly a candidate Hypothesis identity and its list of related Reading ids.';
    END IF;
    IF lower(entry ->> 'hypothesisId') = ANY (candidate_ids) THEN
      RAISE EXCEPTION 'INVALID_READING_RELATIONSHIP_PROPOSAL' USING ERRCODE='22023', DETAIL='A candidate is related at most once.';
    END IF;
    candidate_ids := array_append(candidate_ids, lower(entry ->> 'hypothesisId'));
    IF jsonb_array_length(entry -> 'relatedReadingIds') > 8 THEN
      RAISE EXCEPTION 'READING_RELATIONSHIP_LIMIT_EXCEEDED' USING ERRCODE='22023';
    END IF;
    related_ids := '{}';
    FOR related IN SELECT r.value FROM jsonb_array_elements(entry -> 'relatedReadingIds') AS r(value) LOOP
      IF jsonb_typeof(related) <> 'string' OR (related #>> '{}') !~* uuid_pattern THEN
        RAISE EXCEPTION 'INVALID_READING_RELATIONSHIP_PROPOSAL' USING ERRCODE='22023', DETAIL='A related Reading is named by its id.';
      END IF;
      related_id := (related #>> '{}')::uuid;
      IF related_id = (entry ->> 'hypothesisId')::uuid THEN
        RAISE EXCEPTION 'READING_RELATIONSHIP_SELF' USING ERRCODE='22023', DETAIL='A Reading does not relate to itself.';
      END IF;
      IF related_id = ANY (related_ids) THEN
        RAISE EXCEPTION 'READING_RELATIONSHIP_DUPLICATE' USING ERRCODE='22023';
      END IF;
      IF NOT EXISTS (SELECT 1 FROM public.hypotheses h WHERE h.id = related_id AND h.user_id = execution_row.user_id
                       AND h.status IN ('CANDIDATE', 'ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK', 'REOPENED')) THEN
        RAISE EXCEPTION 'READING_RELATIONSHIP_RELATED_NOT_ADMISSIBLE' USING ERRCODE='22023',
          DETAIL='A relation names a current Reading of the generation''s owner and nothing else: no other person''s, no retired or rejected one, no unknown id.';
      END IF;
      related_ids := array_append(related_ids, related_id);
    END LOOP;
  END LOOP;
  INSERT INTO public.hypothesis_reading_relationship_proposals (execution_id, user_id, relationships)
  VALUES (p_execution_id, execution_row.user_id, p_relationships)
  ON CONFLICT (execution_id) DO UPDATE SET relationships = EXCLUDED.relationships, created_at = CURRENT_TIMESTAMP;
  RETURN true;
END;$$;

-- Persisting the authorized relationships of a generation, called by the persist wrapper below in the SAME transaction as
-- the frozen core that created the Readings. The proposal must name exactly the durable candidate set (an empty list per
-- candidate is the explicit "relates to nothing"); every related Reading is re-verified against canonical truth; identity
-- is the Reading's own; an identical replay writes nothing; the same identity with a different payload fails closed.
CREATE FUNCTION public.persist_authorized_reading_relationships_v1(p_execution_id uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  proposal public.hypothesis_reading_relationship_proposals;
  execution_row public.post_response_intelligence_executions;
  candidate_effect public.post_response_intelligence_effects;
  candidate_ids text[];
  proposed_ids text[];
  entry jsonb;
  target uuid;
  related_ids uuid[];
  related_id uuid;
  expected jsonb;
  stored jsonb;
  inserted integer := 0;
BEGIN
  SELECT * INTO proposal FROM public.hypothesis_reading_relationship_proposals p WHERE p.execution_id = p_execution_id;
  IF NOT FOUND THEN
    RETURN 0;
  END IF;
  SELECT * INTO execution_row FROM public.post_response_intelligence_executions e WHERE e.id = p_execution_id;
  SELECT * INTO candidate_effect FROM public.post_response_intelligence_effects f
   WHERE f.execution_id = p_execution_id AND f.effect_key = 'CANDIDATE_PROVIDER' AND f.state = 'COMPLETED';
  IF NOT FOUND OR candidate_effect.result_code IS DISTINCT FROM 'VALIDATED_CANDIDATES' OR candidate_effect.result_payload IS NULL THEN
    RAISE EXCEPTION 'READING_RELATIONSHIP_PROPOSAL_MISMATCH' USING ERRCODE='55000',
      DETAIL='A relationship proposal belongs to the durable validated candidate set of its own generation.';
  END IF;
  SELECT coalesce(array_agg(lower(c.value ->> 'hypothesisId') ORDER BY lower(c.value ->> 'hypothesisId')), '{}') INTO candidate_ids
    FROM jsonb_array_elements(candidate_effect.result_payload) AS c(value);
  SELECT coalesce(array_agg(lower(e.value ->> 'hypothesisId') ORDER BY lower(e.value ->> 'hypothesisId')), '{}') INTO proposed_ids
    FROM jsonb_array_elements(proposal.relationships) AS e(value);
  IF proposed_ids IS DISTINCT FROM candidate_ids THEN
    RAISE EXCEPTION 'READING_RELATIONSHIP_PROPOSAL_MISMATCH' USING ERRCODE='55000',
      DETAIL='Exactly one entry per accepted candidate of the durable set; an empty list is the explicit statement that the candidate relates to nothing.';
  END IF;
  FOR entry IN SELECT e.value FROM jsonb_array_elements(proposal.relationships) AS e(value) LOOP
    IF jsonb_array_length(entry -> 'relatedReadingIds') = 0 THEN
      CONTINUE;
    END IF;
    target := (entry ->> 'hypothesisId')::uuid;
    IF NOT EXISTS (SELECT 1 FROM public.hypotheses h WHERE h.id = target AND h.user_id = execution_row.user_id) THEN
      RAISE EXCEPTION 'READING_RELATIONSHIP_TARGET_MISSING' USING ERRCODE='55000',
        DETAIL='A relationship is recorded only for a Reading this generation actually persisted for its owner.';
    END IF;
    related_ids := '{}';
    FOR related_id IN SELECT (r.value)::uuid FROM jsonb_array_elements_text(entry -> 'relatedReadingIds') AS r(value) LOOP
      IF related_id = target OR related_id = ANY (related_ids)
         OR NOT EXISTS (SELECT 1 FROM public.hypotheses h WHERE h.id = related_id AND h.user_id = execution_row.user_id
                          AND h.status IN ('CANDIDATE', 'ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK', 'REOPENED')) THEN
        RAISE EXCEPTION 'READING_RELATIONSHIP_RELATED_NOT_ADMISSIBLE' USING ERRCODE='55000',
          DETAIL='At persistence every related Reading is re-verified against canonical truth: the owner''s own, current, distinct, not the Reading itself.';
      END IF;
      related_ids := array_append(related_ids, related_id);
    END LOOP;
    expected := jsonb_build_object('hypothesis_id', target, 'user_id', execution_row.user_id, 'related_hypothesis_ids', to_jsonb(related_ids),
                                   'execution_id', p_execution_id, 'source_turn_id', execution_row.source_turn_id);
    INSERT INTO public.hypothesis_reading_relationships (hypothesis_id, user_id, related_hypothesis_ids, execution_id, source_turn_id)
    VALUES (target, execution_row.user_id, related_ids, p_execution_id, execution_row.source_turn_id)
    ON CONFLICT (hypothesis_id) DO NOTHING;
    IF FOUND THEN
      inserted := inserted + 1;
    ELSE
      SELECT to_jsonb(r) - 'created_at' INTO stored FROM public.hypothesis_reading_relationships r WHERE r.hypothesis_id = target;
      IF stored IS DISTINCT FROM expected THEN
        RAISE EXCEPTION 'READING_RELATIONSHIP_IDENTITY_CONFLICT' USING ERRCODE='22023',
          DETAIL='A Reading''s relations are set once, with the Reading; a different payload under the same identity is refused, never replaced.';
      END IF;
    END IF;
  END LOOP;
  RETURN inserted;
END;$$;

-- The 0072 persist wrapper, redefined in place (its text kept; ONE more PERFORM): the authorized relationships of this
-- generation become canonical in the SAME transaction as the Readings they belong to and the groundings they ride with.
-- Owner and the service_role grant are the wrapper's own (CREATE OR REPLACE keeps them); the frozen core is untouched.
CREATE OR REPLACE FUNCTION public.persist_post_response_hypothesis_generation_v1(p_execution_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  persisted boolean;
BEGIN
  PERFORM public.historical_capture_begin_for_execution_v1(p_execution_id);
  persisted := public.persist_post_response_hypothesis_generation_v1_core(p_execution_id);
  -- R2: the authorized subject groundings of this generation become canonical
  -- in the SAME transaction as the Hypotheses they ground (sections 5A / 11A),
  -- under the same execution association - a Hypothesis can never commit
  -- without the grounding it was authorized with, and a retry the frozen core
  -- answers as a bounded no-op persists nothing twice.
  IF persisted THEN
    PERFORM public.persist_authorized_subject_groundings_v1(p_execution_id);
    -- CTKL-01 (0213) D-CTKL-10: the authorized Reading relationships, judged and recorded here, with the Readings.
    PERFORM public.persist_authorized_reading_relationships_v1(p_execution_id);
  END IF;
  RETURN persisted;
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
    'public.execute_post_response_hypothesis_update_batch_v1_core(uuid,jsonb)',
    'public.record_thread_reading_appearance_v1(uuid,uuid,uuid,uuid,integer,bigint,bigint)',
    'public.record_turn_reading_supply_v1(uuid,uuid[])',
    'public.propose_post_response_reading_relationships_v1(uuid,jsonb)',
    'public.persist_authorized_reading_relationships_v1(uuid)'] LOOP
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
      'public.background_apply_hypothesis_evidence_update_v1(uuid,uuid,uuid,uuid,integer,text,text)',
      'public.record_turn_reading_supply_v1(uuid,uuid[])',
      'public.propose_post_response_reading_relationships_v1(uuid,jsonb)'] LOOP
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
       WHERE p.oid = 'public.execute_post_response_hypothesis_update_batch_v1_core(uuid,jsonb)'::regprocedure)) = 0
     OR position('THREAD_READING_APPEARANCE_POSITION_NOT_OPEN' IN (SELECT p.prosrc FROM pg_proc p
       WHERE p.oid = 'public.record_thread_reading_appearance_v1(uuid,uuid,uuid,uuid,integer,bigint,bigint)'::regprocedure)) = 0 THEN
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
       OR has_function_privilege('authenticated', 'public.record_thread_reading_appearance_v1(uuid,uuid,uuid,uuid,integer,bigint,bigint)', 'EXECUTE')
       OR (EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role')
           AND has_function_privilege('service_role', 'public.record_thread_reading_appearance_v1(uuid,uuid,uuid,uuid,integer,bigint,bigint)', 'EXECUTE'))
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

-- Step B (2026-12-04): the parse-once leaf, the supply predicate and bound, the relationship authority, the three records.
DO $$
DECLARE
  t text;
  r text;
  src text;
BEGIN
  SELECT p.prosrc INTO src FROM pg_proc p
   WHERE p.proname = 'personal_evidence_standing_v1' AND p.pronamespace = 'public'::regnamespace AND p.pronargs = 3;
  IF (SELECT l.lanname FROM pg_proc p JOIN pg_language l ON l.oid = p.prolang
       WHERE p.proname = 'personal_evidence_standing_v1' AND p.pronamespace = 'public'::regnamespace AND p.pronargs = 3) <> 'plpgsql'
     OR position('v_memory_id' IN src) = 0
     OR position('conversation_turn_reading_supplies' IN (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'public.reading_in_session_context_v1(uuid,uuid,uuid)'::regprocedure)) = 0
     OR position('LIMIT 32' IN (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'public.background_session_context_reading_ids_v1(uuid,uuid)'::regprocedure)) = 0
     OR position('persist_authorized_reading_relationships_v1' IN (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'public.persist_post_response_hypothesis_generation_v1(uuid)'::regprocedure)) = 0
     OR position('READING_RELATIONSHIP_PROPOSAL_NOT_OPEN' IN (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'public.propose_post_response_reading_relationships_v1(uuid,jsonb)'::regprocedure)) = 0
     OR position('relatedReadingIds' IN (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'public.get_my_thread_knowledge_v1(uuid,integer,integer)'::regprocedure)) = 0 THEN
    RAISE EXCEPTION '0213: the Step B statements must be in place';
  END IF;
  -- The leaf keeps the 0186 law: the same seven standings in the same order.
  IF position('WITHDRAWN' IN src) = 0 OR position('CORRECTED' IN src) < position('WITHDRAWN' IN src) OR position('NOT_SELF' IN src) < position('CORRECTED' IN src)
     OR position('UNATTRIBUTED' IN src) < position('NOT_SELF' IN src) OR position('LAPSED' IN src) < position('UNATTRIBUTED' IN src)
     OR position('CURRENT' IN src) < position('LAPSED' IN src) OR position('''OTHER'' END' IN src) < position('CURRENT' IN src) THEN
    RAISE EXCEPTION '0213: the reliance leaf must keep the 0186 standing law';
  END IF;
  FOREACH t IN ARRAY ARRAY['public.conversation_turn_reading_supplies', 'public.hypothesis_reading_relationships', 'public.hypothesis_reading_relationship_proposals'] LOOP
    IF NOT (SELECT c.relrowsecurity FROM pg_class c WHERE c.oid = t::regclass) OR (SELECT pg_get_userbyid(c.relowner) FROM pg_class c WHERE c.oid = t::regclass) <> 'postgres' THEN
      RAISE EXCEPTION '0213: % must be postgres-owned with row-level security on', t;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM account_erasure_private.coverage_registry g WHERE g.relation = t::regclass::text AND g.coverage = 'ACCOUNT_CASCADE') THEN
      RAISE EXCEPTION '0213: % must be registered with the account erasure census', t;
    END IF;
    FOREACH r IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r)
         AND (has_table_privilege(r, t, 'SELECT') OR has_table_privilege(r, t, 'INSERT') OR has_table_privilege(r, t, 'UPDATE') OR has_table_privilege(r, t, 'DELETE')) THEN
        RAISE EXCEPTION '0213: % reaches % directly', r, t;
      END IF;
    END LOOP;
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_constraint c WHERE c.contype = 'f' AND c.confrelid = 'public.users'::regclass
               AND c.conrelid::regclass::text NOT IN (SELECT g.relation FROM account_erasure_private.coverage_registry g)) THEN
    RAISE EXCEPTION '0213: a relation referencing the account is unregistered';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated')
     AND (has_function_privilege('authenticated', 'public.record_turn_reading_supply_v1(uuid,uuid[])', 'EXECUTE')
       OR has_function_privilege('authenticated', 'public.propose_post_response_reading_relationships_v1(uuid,jsonb)', 'EXECUTE')
       OR has_function_privilege('authenticated', 'public.persist_authorized_reading_relationships_v1(uuid)', 'EXECUTE')) THEN
    RAISE EXCEPTION '0213: the Step B commands are the server''s';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role')
     AND (NOT has_function_privilege('service_role', 'public.record_turn_reading_supply_v1(uuid,uuid[])', 'EXECUTE')
       OR NOT has_function_privilege('service_role', 'public.propose_post_response_reading_relationships_v1(uuid,jsonb)', 'EXECUTE')
       OR has_function_privilege('service_role', 'public.persist_authorized_reading_relationships_v1(uuid)', 'EXECUTE')
       OR NOT has_function_privilege('service_role', 'public.persist_post_response_hypothesis_generation_v1(uuid)', 'EXECUTE')) THEN
    RAISE EXCEPTION '0213: service_role reaches exactly the two Step B commands and the persist wrapper';
  END IF;
END$$;

COMMIT;
