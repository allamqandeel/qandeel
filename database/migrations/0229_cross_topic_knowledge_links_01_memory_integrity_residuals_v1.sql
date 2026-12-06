-- =====================================================================================================================
-- 0229 — CROSS-TOPIC-KNOWLEDGE-LINKS-01 Task 6, FINAL PRODUCT OUTCOME CORRECTION, stream D (knowledge integrity): the
-- residuals of 0228 (ADOPTED in direction by the Product Owner, 2026-12-06: PO-D1 / D2 / M1 / M2) that could still mislead
-- Luna, corrected under the Product Owner's directive (PO-D3, PO-D4, PO-D6, PO-D7, PO-D8, PO-D9 / O-1).
--
-- 0228's bodies are untouched (their md5 pins below); everything here is CREATEd, except the one Controlled Change on the
-- reliance leaf (section 2, declared in tests/intel-tm-01-personal-evidence-truth-maintenance-contract.test.mjs), the
-- retirement of capture v5 (section 7) and the one-time backfill (section 6).
--
-- 1. PO-D7 — ONE CLAUSE'S CORRECTION NO LONGER WITHDRAWS THE COMPOUND'S UNTOUCHED CLAUSES (section 2).
--    0228 settles a covered compound CORRECTED (SUPERSEDED) when one covering fact is corrected, so INTEL-TM-01's L1 read
--    it CORRECTED and L3 tainted - for ever ("taint never returns to false") - every Reading that cited it, including the
--    Readings about the clauses the person never touched.
--    THE RULE: the compound's Evidence is carried by its atomic facts. A compound that left ACTIVE ONLY because 0228 made
--    it follow a CORRECTED covering fact (its status SUPERSEDED with a memory_compound_dispositions CORRECTED row) reads in
--    L1 as OTHER: it no longer supports anything (it states a corrected value) and it taints nothing (the person corrected
--    one of its clauses, not the compound). A Reading's reliance is then decided by its own atomic links, exactly as
--    INTEL-TM-01 decides it for any Reading:
--      - it cites the corrected atomic fact            -> that link is CORRECTED -> tainted -> withheld (unchanged);
--      - it rests on the compound alone                -> no current support -> NO_REMAINING_SUPPORT -> withheld (the clause
--                                                         it rests on is unknown; nothing stale is ever relied on), but it is
--                                                         no longer tainted for ever: fresh Evidence can support it again;
--      - it also cites an untouched atomic fact (CURRENT) -> relied on, through that fact.
--    Why only CORRECTED (INTEL-TM-01 / 0151 read together with the Product Owner's "no resurrection of forgotten facts"):
--    a FORGOTTEN or DISABLED compound stays WITHDRAWN. Withdrawal is the person taking words back; L3's withdrawal taint
--    is what guarantees that no Reading resting on those words is ever relied on again, and a neutral link could let a
--    Reading resting on forgotten words be revived by later Evidence. The untouched clauses keep their own atomic
--    Memories (ACTIVE, CURRENT, eligible, served) in every case.
--    The L1 body is 0213 §7c's verbatim plus exactly ONE marked line (-- CTKL-01 0229 PO-D7) before the SUPERSEDED line.
--
-- 2. PO-D4 — ENDED PROPAGATES TO A COMPOUND COVERING AN ENDED FACT (section 3). The living-state rule of 0172 (an ended
--    Memory stays ACTIVE and true as history: temporal PAST, ended_at, ended_execution_id; once ended always ended): when
--    a covering fact is ended, by any writer, the compound is ended the same way in the same transaction (the same instant
--    and execution) unless another ACTIVE, unexpired, un-ended Memory of the person still holds the same fact (same type,
--    subject, equivalence key: 0228's "still held" test). The compound then serves as HISTORICAL, never as current; its
--    untouched clauses stay current through their own atomic Memories; its Evidence standing is unchanged (an ended
--    Memory is still true as history - 0172).
--
-- 3. PO-D9 / O-1 — A FOREGROUND CORRECTION OF ANOTHER PERSON'S MEMORY KEEPS ITS VERIFIED LABEL (section 4). Only 0173 /
--    0186 / 0223 / 0228 wrote person labels, all on the capture path, so the request-path correction (0152 / 0186
--    server_finalize_memory_control_turn_v2, CORRECTED) left the successor of an OTHER Memory with no label. An AFTER
--    INSERT trigger on its command record (memory_control_commands, kind CORRECT, outcome CORRECTED, the target ->
--    successor relation every writer records) now gives an OTHER successor the corrected Memory's label by 0228's D-2
--    rule, with the person's own correction as the message:
--      name     := the old name unless it is stale (memory_label_stale_v1: the new words do not affirm it and the old words
--                  held it, or the new words / the message only negate it); a stale name is RE-DERIVED from the person's
--                  own words when the correction replaced exactly that run of words in place («أختي اسمها ليلى» ->
--                  «أختي اسمها لينا» gives لينا), else none;
--      relation := the old relation unless it is stale by the same rule, else none;
--    no label row when both are none. Its provenance (execution_id) stays the execution that verified the original label.
--    A SELF successor never carries a label (0173). A stale or negated name is never the label.
--
-- 4. PO-D3 — THE CLARIFICATION PREFERS THE ATOMIC FACT (section 5): get_my_memory_compound_coverage_v1, the caller's own
--    coverage of the Memories a Memory-control clarification offered (identifiers only), so MemoryControlService acts on
--    the covering fact the request's words name when the person picks the compound - and the compound follows its fact
--    (0228). Owner-scoped (auth.uid()), SECURITY DEFINER over the owner-only table, authenticated only.
--
-- 5. PO-D8 — COMPOUNDS WRITTEN BEFORE 0228 (section 6): memory_backfill_compound_coverage_v1 applies 0228's coverage rule
--    VERBATIM (memory_compound_cover_v1 over the same execution's MODEL_ASSISTED_* facts and the Memories its capture
--    restated - its durable updatedMemoryIds - never its FIRST_PERSON_CAPTURE Memory) to every ACTIVE FIRST_PERSON_CAPTURE
--    Memory that has no coverage yet, then settles what already happened: a covering fact no ACTIVE copy still holds moves
--    the compound with the existing writers (FORGOTTEN > DISABLED > CORRECTED when several did: withdrawal first, the
--    privacy-safe order) and an already-ended covering fact ends it (section 3). Content, provenance and the execution's
--    attributions are durable (a forget / disable / correct changes the status only), so coverage is established from
--    committed facts with the same deterministic rule; where the rule refuses, the Memory is not a tiling of its turn's
--    facts and stays exactly as an uncovered post-0228 Memory stays. Idempotent (a covered compound is skipped). The
--    migration runs it once for every person who has such a Memory.
--
-- 6. PO-D6 — CAPTURE v5 RETIRED (section 7): the API calls v6 only (post-response-intelligence.repository.ts); v5 leaves
--    every role. Its body stays (md5-pinned; the historical verifiers read it as its owner). v1 - v4 keep their grants.
--
-- 7. THE HISTORY OF A FOREGROUND MEMORY COMMAND IN ITS OWN CONVERSATION (section 6b; the acceptance stream's finding 4e).
--    server_finalize_memory_control_turn_v2 (0152 / 0186) - the ONE foreground Memory writer: correct, forget, disable,
--    remember, reconfirm all go through it - opens no historical capture, so 0072's memories hook records its material
--    events WORLD-ONLY (no Session, no position). K(TC) of the conversation in which the person corrected a fact
--    (get_session_historical_projection_v1 / v2, known(e) = (Session S and position <= TC) or world_version <= S's
--    baseline) therefore kept the corrected fact ACTIVE at every position after the correction and never showed the new
--    one; only later conversations (through their baseline) were right.
--    WHY NOT BEGIN THE CAPTURE IN THE FINALIZE: the command is finalized BEFORE its turn has a Session Position - the
--    exchange's units, and with them SP(turn), are committed afterwards by the semantic establishment
--    (commit_finalized_exchange_with_full_semantic_chain_v2, 0222). historical_capture_begin_v1 at that moment would
--    reserve the OPEN head, the last position of the PREVIOUS exchange, and K(TC) would show the correction before the
--    person said it (the Product Owner's temporal-safety rule: no analysis before speech). verify-migration-0229 H-N2
--    proves it.
--    THE RULE: when the command turn's own units are committed (its USER units get their Session Positions), the material
--    events the command's transaction recorded world-only are re-stated ONCE in that Session, positioned at the command
--    turn's LAST user position (the whole message has been said), same-SP order 0 (with that unit), with their own world
--    version (so the latest-status order is the true commit order) and a stable identity derived from the original event
--    ('material-in-session:' || event_id; stated once, at the turn's first establishment): history_material_in_session_v1, an
--    ordinary (immediate) AFTER INSERT row trigger on conversation_units that acts on the LAST unit of a USER commit batch
--    (conversation_unit_commit_batches.unit_count units in place - the establishment inserts a batch's units one statement
--    at a time, so that is the moment every unit of the message has its position). It is deliberately NOT a deferred
--    constraint trigger: a deferred row trigger queues a pending event for every USER unit until commit, and any
--    transaction that then ALTERs conversation_units fails with 55006 (verify-migration-0093 / 0098 do exactly that).
--    The command's transaction is identified exactly by its rows: the command row and its material events carry the same
--    transaction timestamp (both default CURRENT_TIMESTAMP) and one world version, the version of the event of the
--    command's own target or result Memory. The world-only original stays (later conversations' baselines read it, as
--    before); nothing is rewritten (the event tables are immutable). A command that changed nothing has no event and
--    nothing is re-stated; an exchange never established leaves the conversation's history exactly as before (never
--    earlier than the speech).
--    THE BASELINE OF THE COMMAND'S OWN CONVERSATION (the acceptance stage's finding 4d / 7c, REAL PROVIDER run on bb66689d):
--    0072 cuts a Session's historical baseline when its SP(1) unit is committed, i.e. when its FIRST exchange is
--    established - with the real provider tens of seconds after that exchange was spoken and answered. A Memory command
--    of the conversation's SECOND message (sent as soon as the first reply arrives) is finalized in between, so its
--    world-only events had a world version at or below the late baseline and entered K(TC) at EVERY position of its own
--    conversation, from SP 1 - the correction shown before the person said it. THE RULE: a Session's baseline never
--    includes the world-only events of its OWN Memory commands (they belong to its timeline, re-stated at the command
--    turn's position above): history_session_baseline_before_own_commands_v1, a BEFORE INSERT trigger on
--    session_historical_baselines, lowers the cut to just below the earliest such event's world version. Every event at or
--    above that version was committed after the command's transaction took its version (versions commit in order), so
--    after the conversation's first message was spoken - nothing that preceded the conversation is lost; a baseline cut
--    before any command of its conversation is unchanged.
--
-- NOT CHANGED: 0228's functions, tables, trigger and capture v6 (md5-pinned below); the L3 core; L2; v4; 0224's fence; the
-- MEMORY_WRITE templates; the effect result shapes; server_finalize_memory_control_turn_v2; 0072's capture hooks and
-- projection; the semantic establishment. Forward-only; 0001-0228 are byte-unchanged by this migration.
-- =====================================================================================================================

BEGIN;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. PRE-GUARD: 0228 as adopted, L1 as 0213 §7c left it, and none of 0229's objects.
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
BEGIN
  IF (SELECT md5(replace(p.prosrc, E'\r', '')) FROM pg_proc p WHERE p.oid = to_regprocedure('public.memory_settle_covered_compound_v1()'))
       IS DISTINCT FROM '6bde0463b309aabb35caa8cc39e541dd'
     OR (SELECT md5(replace(p.prosrc, E'\r', '')) FROM pg_proc p WHERE p.oid = to_regprocedure('public.memory_label_stale_v1(text,text,text,text)'))
       IS DISTINCT FROM '9bdd61644e5e3cd83301fcbb053d3902'
     OR (SELECT md5(replace(p.prosrc, E'\r', '')) FROM pg_proc p WHERE p.proname = 'complete_post_response_personal_capture_v6' AND p.pronamespace = 'public'::regnamespace)
       IS DISTINCT FROM '0f3c48086968952cc8934118321970ab'
     OR (SELECT md5(replace(p.prosrc, E'\r', '')) FROM pg_proc p WHERE p.oid = to_regprocedure('public.personal_evidence_standing_v1(uuid,text,timestamp with time zone)'))
       IS DISTINCT FROM '96eec10df53a3358e268c14af45cf014' THEN
    RAISE EXCEPTION '0229: 0228 must be as adopted and L1 as 0213 left it';
  END IF;
  IF to_regproc('public.memory_propagate_compound_ended_v1') IS NOT NULL OR to_regproc('public.memory_compound_follow_ended_v1') IS NOT NULL
     OR to_regproc('public.memory_label_rederive_name_v1') IS NOT NULL OR to_regproc('public.memory_carry_correction_label_v1') IS NOT NULL
     OR to_regproc('public.get_my_memory_compound_coverage_v1') IS NOT NULL OR to_regproc('public.memory_backfill_compound_coverage_v1') IS NOT NULL
     OR to_regproc('public.history_material_in_session_v1') IS NOT NULL
     OR to_regproc('public.history_session_baseline_before_own_commands_v1') IS NOT NULL THEN
    RAISE EXCEPTION '0229: none of its objects may exist before this migration';
  END IF;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. PO-D7: the reliance leaf, 0213 §7c verbatim plus ONE marked line (a Controlled Change on the frozen L1 predicate).
-- ---------------------------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.personal_evidence_standing_v1(p_user_id uuid, p_evidence_id text, p_now timestamptz)
RETURNS text LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE
  v_memory_id uuid := public.personal_evidence_memory_id_v1(p_evidence_id);
  v_standing text;
BEGIN
  SELECT CASE
      WHEN m.status IN ('DELETED','DISABLED') THEN 'WITHDRAWN'
      WHEN m.status = 'SUPERSEDED' AND EXISTS (SELECT 1 FROM public.memory_compound_dispositions d WHERE d.compound_memory_id = m.id AND d.user_id = m.user_id AND d.disposition = 'CORRECTED') THEN 'OTHER' -- CTKL-01 0229 PO-D7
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
-- 3. PO-D4: ENDED follows into the covered compound (0172's living state, for every writer).
-- ---------------------------------------------------------------------------------------------------------------------
-- Ends every ACTIVE, un-ended compound covering the fact's equivalence key, unless another ACTIVE, unexpired, un-ended
-- Memory of the person still holds the same fact (same type, subject and key). The same instant and execution as the fact.
CREATE FUNCTION public.memory_propagate_compound_ended_v1(p_user_id uuid, p_fact_id uuid, p_ended_at timestamptz, p_ended_execution_id uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  fact public.memories;
  fact_key text;
  fact_subject text;
  compound_id uuid;
  ended integer := 0;
BEGIN
  IF p_user_id IS NULL OR p_fact_id IS NULL OR p_ended_at IS NULL OR p_ended_execution_id IS NULL THEN RETURN 0; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.memory_compound_coverages c WHERE c.user_id = p_user_id) THEN RETURN 0; END IF;
  SELECT * INTO fact FROM public.memories m WHERE m.id = p_fact_id AND m.user_id = p_user_id;
  IF NOT FOUND OR fact.content IS NULL THEN RETURN 0; END IF;
  fact_key := public.memory_equivalence_key_v1(fact.content);
  fact_subject := coalesce(public.memory_subject_v1(p_user_id, p_fact_id), 'SELF');
  FOR compound_id IN
    SELECT c.compound_memory_id FROM public.memory_compound_coverages c
      JOIN public.memories m ON m.id = c.compound_memory_id AND m.user_id = c.user_id
     WHERE c.user_id = p_user_id AND fact_key = ANY (c.covering_keys) AND c.compound_memory_id <> p_fact_id AND m.status = 'ACTIVE'
       AND NOT EXISTS (SELECT 1 FROM public.memory_retrieval_profiles p WHERE p.memory_id = c.compound_memory_id AND p.ended_at IS NOT NULL)
     ORDER BY c.compound_memory_id
  LOOP
    CONTINUE WHEN EXISTS (SELECT 1 FROM public.memories x
                           WHERE x.user_id = p_user_id AND x.status = 'ACTIVE' AND x.id <> compound_id AND x.id <> p_fact_id
                             AND (x.expires_at IS NULL OR x.expires_at > CURRENT_TIMESTAMP)
                             AND x.type = fact.type
                             AND public.memory_equivalence_key_v1(x.content) = fact_key
                             AND coalesce(public.memory_subject_v1(p_user_id, x.id), 'SELF') = fact_subject
                             AND NOT EXISTS (SELECT 1 FROM public.memory_retrieval_profiles p WHERE p.memory_id = x.id AND p.ended_at IS NOT NULL));
    INSERT INTO public.memory_retrieval_profiles AS p (memory_id, user_id, semantic_indexed, slot, temporal, ended_at, ended_execution_id)
      VALUES (compound_id, p_user_id, false, NULL, 'PAST', p_ended_at, p_ended_execution_id)
      ON CONFLICT (memory_id) DO UPDATE SET temporal = 'PAST', ended_at = EXCLUDED.ended_at, ended_execution_id = EXCLUDED.ended_execution_id
      WHERE p.ended_at IS NULL AND p.user_id = EXCLUDED.user_id;
    ended := ended + 1;
  END LOOP;
  RETURN ended;
END;$$;

CREATE FUNCTION public.memory_compound_follow_ended_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF TG_OP = 'INSERT' OR OLD.ended_at IS NULL THEN
    PERFORM public.memory_propagate_compound_ended_v1(NEW.user_id, NEW.memory_id, NEW.ended_at, NEW.ended_execution_id);
  END IF;
  RETURN NULL;
END;$$;
CREATE TRIGGER memory_retrieval_profiles_compound_follows_ended
  AFTER INSERT OR UPDATE OF ended_at ON public.memory_retrieval_profiles
  FOR EACH ROW WHEN (NEW.ended_at IS NOT NULL)
  EXECUTE FUNCTION public.memory_compound_follow_ended_v1();

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. PO-D9 / O-1: the foreground correction of an OTHER Memory keeps (or re-derives) its verified label.
-- ---------------------------------------------------------------------------------------------------------------------
-- RE-DERIVE: the new name is the run of the person's own words that replaced the old name IN PLACE - the old name occurs
-- exactly once in the old words as a whole-word run (no proclitic), the new words equal the old words before and after
-- that run, and 1..3 different words stand where the name stood (no negator among them, 1..40 characters). Returned in
-- the person's own spelling (the new content's words, not the folded comparison key); NULL otherwise.
CREATE FUNCTION public.memory_label_rederive_name_v1(p_old_content text, p_new_content text, p_old_name text)
RETURNS text LANGUAGE plpgsql IMMUTABLE PARALLEL SAFE SET search_path='' AS $$
DECLARE
  old_w text[] := public.memory_clause_words_v1(coalesce(p_old_content, ''));
  new_w text[] := public.memory_clause_words_v1(coalesce(p_new_content, ''));
  name_w text[] := public.memory_clause_words_v1(coalesce(p_old_name, ''));
  own_w text[];
  n integer;
  m integer;
  k integer;
  s integer := NULL;
  i integer;
  candidate text;
BEGIN
  n := coalesce(cardinality(old_w), 0);
  m := coalesce(cardinality(name_w), 0);
  IF m = 0 OR n < m OR coalesce(cardinality(new_w), 0) = 0 THEN RETURN NULL; END IF;
  FOR i IN 1..(n - m + 1) LOOP
    IF old_w[i:i + m - 1] = name_w THEN
      IF s IS NOT NULL THEN RETURN NULL; END IF;
      s := i;
    END IF;
  END LOOP;
  IF s IS NULL THEN RETURN NULL; END IF;
  k := cardinality(new_w) - (n - m);
  IF k < 1 OR k > 3 THEN RETURN NULL; END IF;
  IF (s > 1 AND new_w[1:s - 1] IS DISTINCT FROM old_w[1:s - 1])
     OR (s + m <= n AND new_w[s + k:cardinality(new_w)] IS DISTINCT FROM old_w[s + m:n])
     OR new_w[s:s + k - 1] = name_w
     OR EXISTS (SELECT 1 FROM unnest(new_w[s:s + k - 1]) x(t) WHERE public.memory_clause_negator_v1(x.t)) THEN
    RETURN NULL;
  END IF;
  -- The person's own spelling: the new content split the same way, without the comparison folds; it must align word for word.
  own_w := ARRAY(SELECT x.w FROM (
      SELECT regexp_replace(t.w,
               '^[\]\[.!?,;:"''(){}' || chr(171) || chr(187) || chr(1567) || chr(1548) || chr(1563) || chr(8230) || '\-]+|'
               || '[\]\[.!?,;:"''(){}' || chr(171) || chr(187) || chr(1567) || chr(1548) || chr(1563) || chr(8230) || '\-]+$',
               '', 'g') AS w, t.o
        FROM regexp_split_to_table(btrim(regexp_replace(normalize(coalesce(p_new_content, ''), NFKC), '\s+', ' ', 'g')), ' ') WITH ORDINALITY AS t(w, o)) x
     WHERE x.w <> '' ORDER BY x.o);
  IF cardinality(own_w) <> cardinality(new_w)
     OR EXISTS (SELECT 1 FROM generate_series(s, s + k - 1) g WHERE public.memory_clause_words_v1(own_w[g]) IS DISTINCT FROM ARRAY[new_w[g]]) THEN
    RETURN NULL;
  END IF;
  candidate := array_to_string(own_w[s:s + k - 1], ' ');
  IF char_length(btrim(candidate)) NOT BETWEEN 1 AND 40 THEN RETURN NULL; END IF;
  RETURN candidate;
END;$$;

CREATE FUNCTION public.memory_carry_correction_label_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  old_label public.memory_person_labels;
  old_content text;
  new_content text;
  v_message text;
  new_name text;
  new_relation text;
BEGIN
  IF NEW.target_memory_id IS NULL OR NEW.result_memory_id IS NULL OR NEW.target_memory_id = NEW.result_memory_id THEN RETURN NULL; END IF;
  -- Only a successor this command created (a CORRECTED_TO_EXISTING retained Memory keeps its own label) and only OTHER.
  IF NOT EXISTS (SELECT 1 FROM public.memories m WHERE m.id = NEW.result_memory_id AND m.user_id = NEW.user_id
                   AND m.supersedes_memory_id = NEW.target_memory_id) THEN RETURN NULL; END IF;
  IF public.memory_subject_v1(NEW.user_id, NEW.result_memory_id) IS DISTINCT FROM 'OTHER' THEN RETURN NULL; END IF;
  IF EXISTS (SELECT 1 FROM public.memory_person_labels l WHERE l.memory_id = NEW.result_memory_id) THEN RETURN NULL; END IF;
  SELECT * INTO old_label FROM public.memory_person_labels l WHERE l.memory_id = NEW.target_memory_id AND l.user_id = NEW.user_id;
  IF NOT FOUND THEN RETURN NULL; END IF;
  SELECT m.content INTO old_content FROM public.memories m WHERE m.id = NEW.target_memory_id AND m.user_id = NEW.user_id;
  SELECT m.content INTO new_content FROM public.memories m WHERE m.id = NEW.result_memory_id AND m.user_id = NEW.user_id;
  SELECT t.content INTO v_message FROM public.conversation_turns t WHERE t.id = NEW.source_turn_id AND t.user_id = NEW.user_id;
  new_name := CASE
    WHEN old_label.person_name IS NULL THEN NULL
    WHEN NOT public.memory_label_stale_v1(new_content, old_content, v_message, old_label.person_name) THEN old_label.person_name
    ELSE public.memory_label_rederive_name_v1(old_content, new_content, old_label.person_name) END;
  IF new_name IS NOT NULL AND public.memory_label_stale_v1(new_content, old_content, v_message, new_name) THEN new_name := NULL; END IF;
  new_relation := CASE
    WHEN old_label.person_relation IS NULL THEN NULL
    WHEN public.memory_label_stale_v1(new_content, old_content, v_message, old_label.person_relation) THEN NULL
    ELSE old_label.person_relation END;
  IF new_name IS NULL AND new_relation IS NULL THEN RETURN NULL; END IF;
  INSERT INTO public.memory_person_labels (memory_id, user_id, person_name, person_relation, execution_id)
    VALUES (NEW.result_memory_id, NEW.user_id, new_name, new_relation, old_label.execution_id)
    ON CONFLICT (memory_id) DO NOTHING;
  RETURN NULL;
END;$$;
CREATE TRIGGER memory_control_commands_carry_correction_label
  AFTER INSERT ON public.memory_control_commands
  FOR EACH ROW WHEN (NEW.kind = 'CORRECT' AND NEW.outcome = 'CORRECTED')
  EXECUTE FUNCTION public.memory_carry_correction_label_v1();

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. PO-D3: the caller's own coverage of the Memories a clarification offered (identifiers only).
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.get_my_memory_compound_coverage_v1(p_memory_ids uuid[])
RETURNS TABLE (compound_memory_id uuid, covering_memory_ids uuid[])
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE
  caller uuid := (SELECT auth.uid());
BEGIN
  IF caller IS NULL THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
  IF p_memory_ids IS NULL OR cardinality(p_memory_ids) > 8 OR array_position(p_memory_ids, NULL) IS NOT NULL THEN
    RAISE EXCEPTION 'INVALID_MEMORY_COVERAGE_REQUEST' USING ERRCODE='22023';
  END IF;
  RETURN QUERY
    SELECT c.compound_memory_id, c.covering_memory_ids FROM public.memory_compound_coverages c
     WHERE c.user_id = caller AND c.compound_memory_id = ANY (p_memory_ids)
     ORDER BY c.compound_memory_id;
END;$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. PO-D8: 0228's coverage rule over the compounds written before it, then what already happened is settled.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.memory_backfill_compound_coverage_v1(p_user_id uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  compound record;
  fact record;
  part_ids uuid[];
  part_contents text[];
  used integer[];
  c_ids uuid[];
  c_keys text[];
  v_disposition text;
  v_cause uuid;
  v_rank integer;
  done boolean;
  covered integer := 0;
BEGIN
  IF p_user_id IS NULL THEN RAISE EXCEPTION 'INVALID_MEMORY_BACKFILL' USING ERRCODE='22023'; END IF;
  FOR compound IN
    SELECT m.id, m.content, a.execution_id FROM public.memories m
      JOIN public.memory_subject_attributions a ON a.memory_id = m.id AND a.user_id = m.user_id
     WHERE m.user_id = p_user_id AND a.basis = 'FIRST_PERSON_CAPTURE' AND a.execution_id IS NOT NULL
       AND m.status = 'ACTIVE' AND m.content IS NOT NULL
       AND NOT EXISTS (SELECT 1 FROM public.memory_compound_coverages c WHERE c.compound_memory_id = m.id)
     ORDER BY m.id
  LOOP
    -- The parts, as v6 reads them: the execution's own MODEL_ASSISTED_* facts and the Memories its capture restated.
    SELECT coalesce(array_agg(x.id ORDER BY x.id), '{}'), coalesce(array_agg(x.content ORDER BY x.id), '{}')
      INTO part_ids, part_contents
      FROM (SELECT m.id, m.content FROM public.memories m
              JOIN public.memory_subject_attributions a ON a.memory_id = m.id AND a.user_id = m.user_id
             WHERE a.execution_id = compound.execution_id AND a.user_id = p_user_id
               AND a.basis IN ('MODEL_ASSISTED_CAPTURE','MODEL_ASSISTED_RELATION_CAPTURE') AND m.content IS NOT NULL
            UNION
            SELECT m.id, m.content FROM public.memories m
             WHERE m.user_id = p_user_id AND m.content IS NOT NULL AND m.id <> compound.id
               AND m.id IN (SELECT r.id::uuid FROM public.post_response_intelligence_effects e,
                                   jsonb_array_elements_text(CASE WHEN jsonb_typeof(e.result_payload -> 'updatedMemoryIds') = 'array'
                                                                  THEN e.result_payload -> 'updatedMemoryIds' ELSE '[]'::jsonb END) r(id)
                             WHERE e.execution_id = compound.execution_id AND e.effect_key = 'UNDERSTANDING_CAPTURE_PROVIDER'
                               AND r.id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
               AND NOT EXISTS (SELECT 1 FROM public.memory_retrieval_profiles p WHERE p.memory_id = m.id AND p.ended_execution_id = compound.execution_id)
               AND NOT EXISTS (SELECT 1 FROM public.memory_subject_attributions a
                                WHERE a.memory_id = m.id AND a.user_id = m.user_id AND a.execution_id = compound.execution_id
                                  AND a.basis = 'FIRST_PERSON_CAPTURE')) x;
    CONTINUE WHEN cardinality(part_ids) < 2;
    used := public.memory_compound_cover_v1(compound.content, part_contents);
    CONTINUE WHEN used IS NULL OR cardinality(used) > 8;
    c_ids := ARRAY(SELECT part_ids[u] FROM unnest(used) WITH ORDINALITY AS x(u, o) ORDER BY x.o);
    c_keys := ARRAY(SELECT public.memory_equivalence_key_v1(part_contents[u]) FROM unnest(used) WITH ORDINALITY AS x(u, o) ORDER BY x.o);
    INSERT INTO public.memory_compound_coverages (compound_memory_id, user_id, execution_id, covering_memory_ids, covering_keys)
    VALUES (compound.id, p_user_id, compound.execution_id, c_ids, c_keys);
    covered := covered + 1;
    -- What already happened to a covering fact, when no ACTIVE, unexpired copy of the person still holds it (0228's test).
    v_disposition := NULL; v_cause := NULL; v_rank := 0;
    FOR fact IN
      SELECT m.id, m.status, m.type, m.content, u.o FROM unnest(c_ids) WITH ORDINALITY AS u(id, o)
        JOIN public.memories m ON m.id = u.id AND m.user_id = p_user_id
       WHERE m.status IN ('DELETED','DISABLED','SUPERSEDED')
       ORDER BY u.o
    LOOP
      CONTINUE WHEN EXISTS (SELECT 1 FROM public.memories x
                             WHERE x.user_id = p_user_id AND x.status = 'ACTIVE' AND x.id <> compound.id AND x.id <> fact.id
                               AND (x.expires_at IS NULL OR x.expires_at > CURRENT_TIMESTAMP)
                               AND x.type = fact.type
                               AND public.memory_equivalence_key_v1(x.content) = public.memory_equivalence_key_v1(fact.content)
                               AND coalesce(public.memory_subject_v1(p_user_id, x.id), 'SELF') = coalesce(public.memory_subject_v1(p_user_id, fact.id), 'SELF'));
      IF (CASE fact.status WHEN 'DELETED' THEN 3 WHEN 'DISABLED' THEN 2 ELSE 1 END) > v_rank THEN
        v_rank := CASE fact.status WHEN 'DELETED' THEN 3 WHEN 'DISABLED' THEN 2 ELSE 1 END;
        v_disposition := CASE fact.status WHEN 'DELETED' THEN 'FORGOTTEN' WHEN 'DISABLED' THEN 'DISABLED' ELSE 'CORRECTED' END;
        v_cause := fact.id;
      END IF;
    END LOOP;
    IF v_disposition IS NOT NULL THEN
      IF v_disposition = 'FORGOTTEN' THEN
        PERFORM 1 FROM public.server_mark_memory_deleted_v1(p_user_id, compound.id);
        done := EXISTS (SELECT 1 FROM public.memories m WHERE m.id = compound.id AND m.status = 'DELETED');
      ELSIF v_disposition = 'DISABLED' THEN
        done := EXISTS (SELECT 1 FROM public.server_disable_memory_v1(p_user_id, compound.id) d WHERE d.status = 'DISABLED');
      ELSE
        done := public.memory_status_only_supersede_v1(p_user_id, compound.id);
      END IF;
      IF done THEN
        INSERT INTO public.memory_compound_dispositions (compound_memory_id, user_id, cause_memory_id, disposition)
        VALUES (compound.id, p_user_id, v_cause, v_disposition)
        ON CONFLICT (compound_memory_id, disposition) DO NOTHING;
      END IF;
    ELSE
      -- An already-ended covering fact ends the compound (section 3).
      FOR fact IN
        SELECT p.memory_id, p.ended_at, p.ended_execution_id FROM unnest(c_ids) WITH ORDINALITY AS u(id, o)
          JOIN public.memory_retrieval_profiles p ON p.memory_id = u.id AND p.user_id = p_user_id
         WHERE p.ended_at IS NOT NULL ORDER BY u.o
      LOOP
        PERFORM public.memory_propagate_compound_ended_v1(p_user_id, fact.memory_id, fact.ended_at, fact.ended_execution_id);
      END LOOP;
    END IF;
  END LOOP;
  RETURN covered;
END;$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 6b. The history of a foreground Memory command in its own conversation (header item 7).
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.history_material_in_session_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  cmd public.memory_control_commands;
  v_position integer;
  v_world bigint;
  v_versions integer;
  e public.historical_material_events;
  restated uuid;
BEGIN
  SELECT * INTO cmd FROM public.memory_control_commands c
   WHERE c.source_turn_id = NEW.source_turn_id AND c.user_id = NEW.user_id AND c.session_id = NEW.session_id;
  IF NOT FOUND OR (cmd.target_memory_id IS NULL AND cmd.result_memory_id IS NULL) THEN RETURN NULL; END IF;
  -- Only once the batch's last unit is in place (the establishment inserts its units one statement at a time).
  IF EXISTS (SELECT 1 FROM public.conversation_unit_commit_batches b
              WHERE b.id = NEW.commit_batch_id
                AND b.unit_count > (SELECT count(*) FROM public.conversation_units u WHERE u.commit_batch_id = NEW.commit_batch_id)) THEN
    RETURN NULL;
  END IF;
  -- The command turn's LAST user position: the whole message has been said.
  SELECT max(u.session_position) INTO v_position FROM public.conversation_units u
   WHERE u.source_turn_id = NEW.source_turn_id AND u.session_id = NEW.session_id AND u.user_id = NEW.user_id AND u.source_role = 'USER';
  IF v_position IS NULL THEN RETURN NULL; END IF;
  -- The command's transaction: its own target / result Memory's world-only event of the same transaction timestamp.
  SELECT count(DISTINCT m.world_version), min(m.world_version) INTO v_versions, v_world FROM public.historical_material_events m
   WHERE m.user_id = cmd.user_id AND m.session_id IS NULL AND m.created_at = cmd.created_at
     AND m.memory_id IN (cmd.target_memory_id, cmd.result_memory_id);
  IF v_versions <> 1 THEN RETURN NULL; END IF;
  FOR e IN
    SELECT * FROM public.historical_material_events m
     WHERE m.user_id = cmd.user_id AND m.session_id IS NULL AND m.world_version = v_world AND m.created_at = cmd.created_at
     ORDER BY m.event_id
  LOOP
    restated := public.historical_event_identity_v1('material-in-session:' || e.event_id::text);
    -- Once: the first establishment of the turn's user units positions it; the trigger of the turn's next user unit, or
    -- a later batch of the same turn, finds it in place and changes nothing.
    CONTINUE WHEN EXISTS (SELECT 1 FROM public.historical_material_events r WHERE r.event_id = restated);
    INSERT INTO public.historical_material_events (
      event_id, user_id, memory_id, event_kind, from_status, to_status, memory_version, supersedes_memory_id,
      session_id, session_position, same_sp_event_sequence, world_version)
    VALUES (restated, e.user_id, e.memory_id, e.event_kind, e.from_status, e.to_status, e.memory_version, e.supersedes_memory_id,
      cmd.session_id, v_position, 0, e.world_version)
    ON CONFLICT (event_id) DO NOTHING;
  END LOOP;
  RETURN NULL;
END;$$;
CREATE TRIGGER conversation_units_memory_command_history
  AFTER INSERT ON public.conversation_units
  FOR EACH ROW WHEN (NEW.source_role = 'USER')
  EXECUTE FUNCTION public.history_material_in_session_v1();

-- The baseline of the command's own conversation never includes the command's world-only events (header item 7).
CREATE FUNCTION public.history_session_baseline_before_own_commands_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  v_first bigint;
BEGIN
  SELECT min(m.world_version) INTO v_first
    FROM public.memory_control_commands c
    JOIN public.historical_material_events m
      ON m.user_id = c.user_id AND m.session_id IS NULL AND m.created_at = c.created_at
     AND m.memory_id IN (c.target_memory_id, c.result_memory_id)
   WHERE c.session_id = NEW.session_id AND c.user_id = NEW.user_id;
  IF v_first IS NOT NULL AND v_first <= NEW.baseline_world_version THEN
    NEW.baseline_world_version := v_first - 1;
  END IF;
  RETURN NEW;
END;$$;
CREATE TRIGGER session_historical_baselines_before_own_commands
  BEFORE INSERT ON public.session_historical_baselines
  FOR EACH ROW EXECUTE FUNCTION public.history_session_baseline_before_own_commands_v1();

-- ---------------------------------------------------------------------------------------------------------------------
-- 7. OWNERSHIP, LEAST PRIVILEGE AND THE RETIREMENT OF CAPTURE v5.
-- ---------------------------------------------------------------------------------------------------------------------
ALTER FUNCTION public.memory_propagate_compound_ended_v1(uuid,uuid,timestamptz,uuid) OWNER TO postgres;
ALTER FUNCTION public.memory_compound_follow_ended_v1() OWNER TO postgres;
ALTER FUNCTION public.memory_label_rederive_name_v1(text,text,text) OWNER TO postgres;
ALTER FUNCTION public.memory_carry_correction_label_v1() OWNER TO postgres;
ALTER FUNCTION public.get_my_memory_compound_coverage_v1(uuid[]) OWNER TO postgres;
ALTER FUNCTION public.memory_backfill_compound_coverage_v1(uuid) OWNER TO postgres;
ALTER FUNCTION public.history_material_in_session_v1() OWNER TO postgres;
ALTER FUNCTION public.history_session_baseline_before_own_commands_v1() OWNER TO postgres;
REVOKE ALL ON FUNCTION
  public.memory_propagate_compound_ended_v1(uuid,uuid,timestamptz,uuid),
  public.memory_compound_follow_ended_v1(),
  public.memory_label_rederive_name_v1(text,text,text),
  public.memory_carry_correction_label_v1(),
  public.get_my_memory_compound_coverage_v1(uuid[]),
  public.memory_backfill_compound_coverage_v1(uuid),
  public.history_material_in_session_v1(),
  public.history_session_baseline_before_own_commands_v1()
FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_my_memory_compound_coverage_v1(uuid[]) TO authenticated;
-- PO-D6: v5 leaves every role (the API calls v6 only).
REVOKE ALL ON FUNCTION public.complete_post_response_personal_capture_v5(uuid,uuid[],text[],text[],double precision[],timestamptz[],text[],text[],text[],text[],text[],uuid[],text[],text[],uuid[],text[],uuid[],uuid[],uuid[],uuid[],uuid[],text[],text[],double precision[],text[],text[],uuid[],integer)
  FROM PUBLIC, anon, authenticated, service_role;

-- The one-time backfill (PO-D8): every person with an uncovered ACTIVE FIRST_PERSON_CAPTURE Memory.
DO $$
DECLARE
  person uuid;
BEGIN
  FOR person IN
    SELECT DISTINCT m.user_id FROM public.memories m
      JOIN public.memory_subject_attributions a ON a.memory_id = m.id AND a.user_id = m.user_id
     WHERE a.basis = 'FIRST_PERSON_CAPTURE' AND a.execution_id IS NOT NULL AND m.status = 'ACTIVE'
       AND NOT EXISTS (SELECT 1 FROM public.memory_compound_coverages c WHERE c.compound_memory_id = m.id)
     ORDER BY m.user_id
  LOOP
    PERFORM public.memory_backfill_compound_coverage_v1(person);
  END LOOP;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 8. DEPLOY GUARD.
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  v5 constant regprocedure := 'public.complete_post_response_personal_capture_v5(uuid,uuid[],text[],text[],double precision[],timestamp with time zone[],text[],text[],text[],text[],text[],uuid[],text[],text[],uuid[],text[],uuid[],uuid[],uuid[],uuid[],uuid[],text[],text[],double precision[],text[],text[],uuid[],integer)';
  coverage_read constant regprocedure := 'public.get_my_memory_compound_coverage_v1(uuid[])';
  internal constant regprocedure[] := ARRAY[
    'public.memory_propagate_compound_ended_v1(uuid,uuid,timestamp with time zone,uuid)'::regprocedure,
    'public.memory_compound_follow_ended_v1()'::regprocedure,
    'public.memory_label_rederive_name_v1(text,text,text)'::regprocedure,
    'public.memory_carry_correction_label_v1()'::regprocedure,
    'public.memory_backfill_compound_coverage_v1(uuid)'::regprocedure,
    'public.history_material_in_session_v1()'::regprocedure,
    'public.history_session_baseline_before_own_commands_v1()'::regprocedure];
  f regprocedure;
  l1 text;
BEGIN
  FOREACH f IN ARRAY internal LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid = f AND pg_get_userbyid(p.proowner) = 'postgres'
                     AND p.proconfig = ARRAY['search_path=""'] AND p.proacl IS NOT NULL)
       OR has_function_privilege('service_role', f, 'EXECUTE') OR has_function_privilege('anon', f, 'EXECUTE')
       OR has_function_privilege('authenticated', f, 'EXECUTE')
       OR EXISTS (SELECT 1 FROM pg_proc p, aclexplode(p.proacl) a WHERE p.oid = f AND a.grantee = 0) THEN
      RAISE EXCEPTION '0229: the internal % must be owner-only', f;
    END IF;
  END LOOP;
  IF NOT EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid = coverage_read AND pg_get_userbyid(p.proowner) = 'postgres' AND p.prosecdef
                   AND p.proconfig = ARRAY['search_path=""'])
     OR NOT has_function_privilege('authenticated', coverage_read, 'EXECUTE')
     OR has_function_privilege('anon', coverage_read, 'EXECUTE') OR has_function_privilege('service_role', coverage_read, 'EXECUTE')
     OR EXISTS (SELECT 1 FROM pg_proc p, aclexplode(p.proacl) a WHERE p.oid = coverage_read AND a.grantee = 0) THEN
    RAISE EXCEPTION '0229: the coverage read must be the authenticated owner read only';
  END IF;
  IF has_function_privilege('service_role', v5, 'EXECUTE') OR has_function_privilege('authenticated', v5, 'EXECUTE')
     OR has_function_privilege('anon', v5, 'EXECUTE') OR EXISTS (SELECT 1 FROM pg_proc p, aclexplode(p.proacl) a WHERE p.oid = v5 AND a.grantee = 0)
     OR NOT has_function_privilege('service_role', 'public.complete_post_response_personal_capture_v6(uuid,uuid[],text[],text[],double precision[],timestamp with time zone[],text[],text[],text[],text[],text[],uuid[],text[],text[],uuid[],text[],uuid[],uuid[],uuid[],uuid[],uuid[],text[],text[],double precision[],text[],text[],text[],text[],uuid[],integer)'::regprocedure, 'EXECUTE') THEN
    RAISE EXCEPTION '0229: capture v5 must be retired and v6 the one server channel';
  END IF;
  -- L1: exactly 0213 §7c's body plus the one marked PO-D7 line; owner, grants (none) and posture unchanged.
  SELECT replace(p.prosrc, E'\r', '') INTO l1 FROM pg_proc p WHERE p.oid = 'public.personal_evidence_standing_v1(uuid,text,timestamp with time zone)'::regprocedure;
  IF md5(array_to_string(ARRAY(SELECT x FROM unnest(string_to_array(l1, E'\n')) x WHERE position('-- CTKL-01 0229 PO-D7' IN x) = 0), E'\n')) <> '96eec10df53a3358e268c14af45cf014'
     OR (SELECT count(*) FROM unnest(string_to_array(l1, E'\n')) x WHERE position('-- CTKL-01 0229 PO-D7' IN x) > 0) <> 1
     OR EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid = 'public.personal_evidence_standing_v1(uuid,text,timestamp with time zone)'::regprocedure
                 AND (p.prosecdef OR pg_get_userbyid(p.proowner) <> 'postgres' OR has_function_privilege('authenticated', p.oid, 'EXECUTE')
                      OR has_function_privilege('service_role', p.oid, 'EXECUTE') OR has_function_privilege('anon', p.oid, 'EXECUTE'))) THEN
    RAISE EXCEPTION '0229: L1 must be 0213''s body plus the one PO-D7 line, with its posture unchanged';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger t WHERE t.tgrelid = 'public.memory_retrieval_profiles'::regclass
                   AND t.tgname = 'memory_retrieval_profiles_compound_follows_ended' AND t.tgenabled = 'O')
     OR NOT EXISTS (SELECT 1 FROM pg_trigger t WHERE t.tgrelid = 'public.memory_control_commands'::regclass
                   AND t.tgname = 'memory_control_commands_carry_correction_label' AND t.tgenabled = 'O')
     OR NOT EXISTS (SELECT 1 FROM pg_trigger t WHERE t.tgrelid = 'public.memories'::regclass
                   AND t.tgname = 'memories_settle_covered_compound' AND t.tgenabled = 'O')
     OR NOT EXISTS (SELECT 1 FROM pg_trigger t WHERE t.tgrelid = 'public.conversation_units'::regclass
                   AND t.tgname = 'conversation_units_memory_command_history' AND t.tgenabled = 'O'
                   AND NOT t.tgdeferrable AND t.tgconstraint = 0)
     OR NOT EXISTS (SELECT 1 FROM pg_trigger t WHERE t.tgrelid = 'public.session_historical_baselines'::regclass
                   AND t.tgname = 'session_historical_baselines_before_own_commands' AND t.tgenabled = 'O') THEN
    RAISE EXCEPTION '0229: the five triggers must be in place';
  END IF;
END$$;

COMMIT;
