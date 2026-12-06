-- =====================================================================================================================
-- 0228 — CROSS-TOPIC-KNOWLEDGE-LINKS-01 Task 6 (workstream D): TWO PERSONAL-MEMORY DEFECTS SHOWN BY THE END-TO-END PROOF
-- (workstream M) - CANDIDATE fixes for a Product Owner decision. They bind only if the Product Owner approves them, as the
-- controlled-amendment deltas D-1 / D-2 of the S8A-03 CP2 amendment (out-of-repo: ctkl/t6/d/AMENDMENT_DELTA_D1_D2.txt).
--
-- D-1 THE COMPOUND COPY (the evidence: M's run, memory-state.json; V's review "D-1 CONFIRMED"):
--   The deterministic MEMORY_WRITE templates (memory-write-evaluator.service.ts, residence and «بحب») keep a whole multi-
--   clause sentence («أنا ساكن في المنصورة وأختي اسمها منى.») beside the capture's atomic facts from the SAME turn. A
--   confirmed forget / correct then lands on ONE copy; the equivalence-key disposal (0223 :378-381, :410-414) cannot match
--   a compound, so the compound stays ACTIVE and the next conversation is served the old city as CORE, and the forgotten
--   words until the person repeats the request. S8A-03 recorded the compound as "a finding only" (amendment :797-798).
--
--   WHY THE COMPOUND IS NOT RETIRED AT CAPTURE TIME (the reviewer's first proposal, measured here and refused): the
--   compound is the turn's FRESH EVIDENCE. MEMORY_WRITE answers FRESH_EVIDENCE_CREATED memory:<compound>, the capture runs
--   BEFORE Association in the same execution (dispatcher, "AFTER the deterministic MEMORY_WRITE ... and BEFORE
--   Association"), and every Reading born of the turn links memory:<compound>. personal_evidence_standing_v1 (0151 / 0186 /
--   0213) reads a SUPERSEDED Memory as CORRECTED and canonical_eligible_memory_ids_v1 (0028 L2) drops it, so retiring the
--   compound at capture time would hand Association a non-eligible Evidence and taint every Reading of the turn
--   (INTEL-TM-01: "a current link ... CORRECTED" -> reliance withheld) although the person corrected nothing.
--   verify-migration-0228 D1-E shows both readings.
--
--   THE RULE (atomic facts win over an overlapping compound one - S8A-03 CP2 amendment :650 - extended across the two
--   writers, without touching the Evidence):
--   (1) COVERAGE, recorded by the capture: when the capture of a turn records atomic facts that COVER that same turn's
--       MEMORY_WRITE Memory, it records the coverage (memory_compound_coverages: the compound, the covering facts and their
--       equivalence keys). The compound stays ACTIVE: its Evidence standing, its place in Association and every Reading
--       that cites it are unchanged.
--       COVER is verbatim and conservative (memory_compound_cover_v1): on the 0152 equivalence key split into words (each
--       word stripped of leading / trailing punctuation), every atomic fact must occur in the compound as a contiguous
--       run of whole words - its first word may carry the one conjunction proclitic «و» that joined the clauses - at
--       least TWO different facts must occur, no fact may be as long as the compound, and every word of the compound must
--       lie inside an occurrence, except a standalone «و» / "and". Nothing fuzzy, no vocabulary: a compound holding one
--       word no atomic fact holds is never covered.
--   (2) THE COMPOUND FOLLOWS ITS FACTS: when a covering fact leaves ACTIVE - forgotten (DELETED), withdrawn (DISABLED) or
--       corrected (SUPERSEDED) - by ANY writer (the foreground Memory command, the capture, an equivalent-copy disposal),
--       and no other ACTIVE Memory of the person still holds that fact's equivalence key, the compound is disposed the same
--       way in the same transaction (FORGOTTEN -> DELETED, DISABLED, CORRECTED -> SUPERSEDED), through the existing writers
--       (server_mark_memory_deleted_v1, server_disable_memory_v1, memory_status_only_supersede_v1), recorded in
--       memory_compound_dispositions (identifiers only). Its Evidence then reads WITHDRAWN / CORRECTED - exactly as if the
--       person had named the compound itself, which is the existing granularity of Evidence. A restated or re-confirmed
--       copy (its key still held by an ACTIVE Memory) moves nothing.
--   Content is never rewritten; provenance (the compound's FIRST_PERSON_CAPTURE attribution, its execution) is kept; the
--   historical capture hooks record the disposal at the SP of the forget / correct that caused it (Replay authority).
--
-- D-2 THE STALE PERSON LABEL OF A CORRECTED NAME (the evidence: M's person B; V's review "D-2 CONFIRMED ... a contract
--   gap"): the capture CORRECT copies the old memory_person_labels row onto the successor (0173 :318-321 -> 0186 ->
--   0223 :403-405), because VerifiedUnderstandingCorrection has no person fields, so a corrected NAME keeps the old label
--   (Luna is shown «ليلى (ابنتي)» beside «اسم ابنتي في الحقيقة لينا.»).
--   THE RULE (capture v6, a fenced wrapper of v4 like 0224's v5): the correction may carry a verified person name and / or
--   relation (verified by the SAME rule as a new item: grounded in the span, the message, the user's own recent turns or a
--   known Memory - PERSON_NOT_GROUNDED otherwise - and refused on a SELF fact). The successor's label is then
--       name     := the verified name, else the old name - unless the old name was written in the corrected Memory's own
--                   words and is no longer written in the successor's words (the correction replaced the name), then none;
--       relation := the verified relation, else the old relation;
--   no label row when both are none. With nothing given and the name untouched, today's copy is exactly kept. A label
--   word heard below T_HIGH (0186 E11, v4's test for an item label) is NOT ACCEPTED: the label counts as not given and the
--   correction itself still applies (a refusal would be a typed 22023, which 0224's F1 law quarantines at once, and the
--   dispatcher's voice retry strips only OTHER items).
--
-- WHY A WRAPPER (no earlier function is rewritten): v4's live body is pinned by verify-migration-0223 (O1) and 0223's
--   deploy guard allows the source-order rule exactly two callers; v5 (0224) is md5-pinned below. v6 is v5's shape: the
--   0224 owner fence on UNDERSTANDING_CAPTURE_PROVIDER (NO_OP when not the owner), the owner token entered, v4 unchanged in
--   the same transaction, then the successor labels and the coverage, the token left. A stale label exists only inside
--   that transaction, never in a committed state. A re-claimed capture (0224's bounded recovery) re-runs v6 whole: v4's
--   commit, the labels and the coverage are one transaction, so an interrupted v6 left nothing to repair.
--
-- SUPERSESSION: v6 supersedes v5 in the application (the API calls v6 only; 0224's reclaim / recover / redrive never call a
--   capture version). v5 keeps its grant, as v1-v4 keep theirs, by 0224's rolling-deploy rule (an old-code instance keeps
--   its own semantics until it is replaced; a revoked grant would be a non-transient 42501 that F1 quarantines). Revoking
--   every superseded capture grant (v1-v5) after the deploy is a separate, proposed cleanup.
-- NOT CHANGED: v4, v5, 0223's source-order helper and read, 0224's fence, owner guard and recovery law, the
--   Evidence standing, Association, the MEMORY_WRITE templates, the effect result shapes. Forward-only; 0001-0227 are
--   byte-unchanged by this migration.
-- =====================================================================================================================

BEGIN;

-- ---------------------------------------------------------------------------------------------------------------------
-- 0. PRE-GUARD: v4 is 0223's statement and v5 is 0224's; none of 0228's objects exists.
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
BEGIN
  IF (SELECT md5(replace(p.prosrc, E'\r', '')) FROM pg_proc p
       WHERE p.oid = to_regprocedure('public.complete_post_response_personal_capture_v4(uuid,uuid[],text[],text[],double precision[],timestamp with time zone[],text[],text[],text[],text[],text[],uuid[],text[],text[],uuid[],text[],uuid[],uuid[],uuid[],uuid[],uuid[],text[],text[],double precision[],text[],text[],uuid[])'))
       IS DISTINCT FROM '44884620d4aabc4886057c8477c1a4d2'
     OR (SELECT md5(replace(p.prosrc, E'\r', '')) FROM pg_proc p
       WHERE p.oid = to_regprocedure('public.complete_post_response_personal_capture_v5(uuid,uuid[],text[],text[],double precision[],timestamp with time zone[],text[],text[],text[],text[],text[],uuid[],text[],text[],uuid[],text[],uuid[],uuid[],uuid[],uuid[],uuid[],text[],text[],double precision[],text[],text[],uuid[],integer)'))
       IS DISTINCT FROM '1cac6eefd5e7251a3c1736d119892078' THEN
    RAISE EXCEPTION '0228: the capture v4 in place must be 0223''s statement and v5 0224''s';
  END IF;
  IF to_regclass('public.memory_compound_coverages') IS NOT NULL OR to_regclass('public.memory_compound_dispositions') IS NOT NULL
     OR to_regproc('public.memory_clause_words_v1') IS NOT NULL OR to_regproc('public.memory_compound_cover_v1') IS NOT NULL
     OR to_regproc('public.memory_label_grounded_v1') IS NOT NULL OR to_regproc('public.memory_settle_covered_compound_v1') IS NOT NULL
     OR to_regproc('public.complete_post_response_personal_capture_v6') IS NOT NULL THEN
    RAISE EXCEPTION '0228: none of its objects may exist before this migration';
  END IF;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE WORDS AND THE TWO VERBATIM RULES (internal: owner postgres, no role executes them).
-- ---------------------------------------------------------------------------------------------------------------------
-- The words of a text on the 0152 equivalence key (NFKC, the Arabic letter folds, lower case, single spaces), each word
-- stripped of leading / trailing punctuation (ASCII . ! ? , ; : " ' ( ) [ ] { } - and « » ؟ ، ؛ …); empty words dropped.
CREATE FUNCTION public.memory_clause_words_v1(p_text text)
RETURNS text[]
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE SET search_path='' AS $$
  SELECT coalesce(array_agg(x.w ORDER BY x.o), '{}'::text[]) FROM (
    SELECT regexp_replace(t.w,
             '^[\]\[.!?,;:"''(){}' || chr(171) || chr(187) || chr(1567) || chr(1548) || chr(1563) || chr(8230) || '\-]+|'
             || '[\]\[.!?,;:"''(){}' || chr(171) || chr(187) || chr(1567) || chr(1548) || chr(1563) || chr(8230) || '\-]+$',
             '', 'g') AS w, t.o
      FROM regexp_split_to_table(public.memory_equivalence_key_v1(p_text), ' ') WITH ORDINALITY AS t(w, o)) x
   WHERE x.w <> '';
$$;

-- COVER: the 1-based indexes of the parts that occur in the compound when the parts cover it, NULL otherwise. A part
-- occurs as a contiguous run of whole words; its first word may carry the conjunction proclitic «و». At least two parts
-- occur; no part is as long as the compound; every compound word lies in an occurrence or is a standalone «و» / "and".
CREATE FUNCTION public.memory_compound_cover_v1(p_compound text, p_parts text[])
RETURNS integer[]
LANGUAGE plpgsql IMMUTABLE PARALLEL SAFE SET search_path='' AS $$
DECLARE
  w text[] := public.memory_clause_words_v1(coalesce(p_compound, ''));
  n integer := coalesce(cardinality(public.memory_clause_words_v1(coalesce(p_compound, ''))), 0);
  covered boolean[];
  part text[];
  m integer;
  s integer;
  k integer;
  i integer;
  ok boolean;
  used integer[] := '{}';
BEGIN
  IF n = 0 OR p_parts IS NULL THEN RETURN NULL; END IF;
  covered := array_fill(false, ARRAY[n]);
  FOR i IN 1..coalesce(cardinality(p_parts), 0) LOOP
    CONTINUE WHEN p_parts[i] IS NULL;
    part := public.memory_clause_words_v1(p_parts[i]);
    m := coalesce(cardinality(part), 0);
    CONTINUE WHEN m = 0 OR m >= n;
    FOR s IN 1..(n - m + 1) LOOP
      ok := w[s] = part[1] OR w[s] = (chr(1608) || part[1]);
      k := 2;
      WHILE ok AND k <= m LOOP
        ok := w[s + k - 1] = part[k];
        k := k + 1;
      END LOOP;
      IF ok THEN
        FOR k IN s..(s + m - 1) LOOP covered[k] := true; END LOOP;
        IF NOT i = ANY (used) THEN used := used || i; END IF;
      END IF;
    END LOOP;
  END LOOP;
  IF cardinality(used) < 2 THEN RETURN NULL; END IF;
  FOR k IN 1..n LOOP
    IF NOT covered[k] AND w[k] NOT IN (chr(1608), 'and') THEN RETURN NULL; END IF;
  END LOOP;
  RETURN used;
END;$$;

-- GROUNDED: the label's words occur in the content as a contiguous run of whole words; the first may carry a one-letter
-- proclitic (و ف ب ل ك), the article, or و/ف + article / ب / ل - the API's appearsIn rule on the same folded words.
CREATE FUNCTION public.memory_label_grounded_v1(p_content text, p_label text)
RETURNS boolean
LANGUAGE plpgsql IMMUTABLE PARALLEL SAFE SET search_path='' AS $$
DECLARE
  w text[] := public.memory_clause_words_v1(coalesce(p_content, ''));
  label text[] := public.memory_clause_words_v1(coalesce(p_label, ''));
  n integer;
  m integer;
  s integer;
  k integer;
  ok boolean;
  prefixes constant text[] := ARRAY['', chr(1608), chr(1601), chr(1576), chr(1604), chr(1603), chr(1575) || chr(1604),
    chr(1608) || chr(1575) || chr(1604), chr(1601) || chr(1575) || chr(1604), chr(1608) || chr(1576), chr(1608) || chr(1604),
    chr(1601) || chr(1576), chr(1601) || chr(1604)];
BEGIN
  n := coalesce(cardinality(w), 0);
  m := coalesce(cardinality(label), 0);
  IF m = 0 OR n < m THEN RETURN false; END IF;
  FOR s IN 1..(n - m + 1) LOOP
    ok := EXISTS (SELECT 1 FROM unnest(prefixes) p(x) WHERE w[s] = (p.x || label[1]));
    k := 2;
    WHILE ok AND k <= m LOOP
      ok := w[s + k - 1] = label[k];
      k := k + 1;
    END LOOP;
    IF ok THEN RETURN true; END IF;
  END LOOP;
  RETURN false;
END;$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. THE TWO PROVENANCE RECORDS (identifiers and keys only; owner-only RLS; immutable; erasure leaves with the Memory).
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE public.memory_compound_coverages (
  compound_memory_id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  execution_id uuid NOT NULL,
  covering_memory_ids uuid[] NOT NULL,
  covering_keys text[] NOT NULL,
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT memory_compound_coverages_memory_fk FOREIGN KEY (compound_memory_id, user_id)
    REFERENCES public.memories (id, user_id) ON DELETE CASCADE,
  CONSTRAINT memory_compound_coverages_shape_check CHECK (
    cardinality(covering_memory_ids) BETWEEN 2 AND 8 AND cardinality(covering_keys) = cardinality(covering_memory_ids)
    AND array_position(covering_memory_ids, NULL) IS NULL AND array_position(covering_keys, NULL) IS NULL
    AND NOT compound_memory_id = ANY (covering_memory_ids))
);
CREATE INDEX memory_compound_coverages_user_idx ON public.memory_compound_coverages (user_id);

CREATE TABLE public.memory_compound_dispositions (
  compound_memory_id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  cause_memory_id uuid NOT NULL,
  disposition text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT memory_compound_dispositions_coverage_fk FOREIGN KEY (compound_memory_id)
    REFERENCES public.memory_compound_coverages (compound_memory_id) ON DELETE CASCADE,
  CONSTRAINT memory_compound_dispositions_memory_fk FOREIGN KEY (compound_memory_id, user_id)
    REFERENCES public.memories (id, user_id) ON DELETE CASCADE,
  CONSTRAINT memory_compound_dispositions_kind_check CHECK (disposition IN ('FORGOTTEN','DISABLED','CORRECTED')),
  CONSTRAINT memory_compound_dispositions_not_self_check CHECK (compound_memory_id <> cause_memory_id)
);
CREATE INDEX memory_compound_dispositions_user_idx ON public.memory_compound_dispositions (user_id);

-- Durable provenance: never UPDATEd; DELETEd only by the governed Personal erasure (0152's guard, the same two checks).
CREATE TRIGGER memory_compound_coverages_immutable
  BEFORE UPDATE OR DELETE ON public.memory_compound_coverages
  FOR EACH ROW EXECUTE FUNCTION public.guard_memory_provenance_record_v1();
CREATE TRIGGER memory_compound_dispositions_immutable
  BEFORE UPDATE OR DELETE ON public.memory_compound_dispositions
  FOR EACH ROW EXECUTE FUNCTION public.guard_memory_provenance_record_v1();

ALTER TABLE public.memory_compound_coverages OWNER TO postgres;
ALTER TABLE public.memory_compound_dispositions OWNER TO postgres;
ALTER TABLE public.memory_compound_coverages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memory_compound_dispositions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.memory_compound_coverages FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON TABLE public.memory_compound_dispositions FROM PUBLIC, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. THE COMPOUND FOLLOWS ITS FACTS: one AFTER trigger on the Memory status, for every writer (0171's pattern).
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.memory_settle_covered_compound_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  fact_key text;
  compound_id uuid;
  disposition text;
  done boolean;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.memory_compound_coverages c WHERE c.user_id = NEW.user_id) THEN RETURN NULL; END IF;
  fact_key := public.memory_equivalence_key_v1(OLD.content);
  disposition := CASE NEW.status WHEN 'DELETED' THEN 'FORGOTTEN' WHEN 'DISABLED' THEN 'DISABLED' ELSE 'CORRECTED' END;
  FOR compound_id IN
    SELECT c.compound_memory_id FROM public.memory_compound_coverages c
      JOIN public.memories m ON m.id = c.compound_memory_id AND m.user_id = c.user_id
     WHERE c.user_id = NEW.user_id AND fact_key = ANY (c.covering_keys) AND m.status = 'ACTIVE' AND c.compound_memory_id <> NEW.id
     ORDER BY c.compound_memory_id
  LOOP
    -- The fact is still held (a restated or re-confirmed copy, or the successor of a same-key supersede): nothing moves.
    CONTINUE WHEN EXISTS (SELECT 1 FROM public.memories x
                           WHERE x.user_id = NEW.user_id AND x.status = 'ACTIVE' AND x.id <> compound_id
                             AND public.memory_equivalence_key_v1(x.content) = fact_key);
    IF disposition = 'FORGOTTEN' THEN
      PERFORM 1 FROM public.server_mark_memory_deleted_v1(NEW.user_id, compound_id);
      done := true;
    ELSIF disposition = 'DISABLED' THEN
      done := EXISTS (SELECT 1 FROM public.server_disable_memory_v1(NEW.user_id, compound_id) d WHERE d.status = 'DISABLED');
    ELSE
      done := public.memory_status_only_supersede_v1(NEW.user_id, compound_id);
    END IF;
    IF done THEN
      INSERT INTO public.memory_compound_dispositions (compound_memory_id, user_id, cause_memory_id, disposition)
      VALUES (compound_id, NEW.user_id, NEW.id, disposition);
    END IF;
  END LOOP;
  RETURN NULL;
END;$$;
CREATE TRIGGER memories_settle_covered_compound
  AFTER UPDATE OF status ON public.memories
  FOR EACH ROW WHEN (OLD.status = 'ACTIVE' AND NEW.status IN ('DELETED','DISABLED','SUPERSEDED'))
  EXECUTE FUNCTION public.memory_settle_covered_compound_v1();

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. CAPTURE v6: the 0224 fence, v4 unchanged, then the successors' labels (D-2) and the coverage (D-1).
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.complete_post_response_personal_capture_v6(
  p_execution_id uuid, p_memory_ids uuid[], p_types text[], p_contents text[], p_importances double precision[],
  p_expires_at timestamptz[], p_slots text[], p_temporals text[], p_subjects text[], p_person_names text[], p_person_relations text[],
  p_index_memory_ids uuid[], p_index_slots text[], p_index_temporals text[], p_term_memory_ids uuid[], p_terms text[],
  p_reaffirmed_memory_ids uuid[], p_ended_memory_ids uuid[], p_forget_memory_ids uuid[],
  p_correct_memory_ids uuid[], p_correct_new_ids uuid[], p_correct_types text[], p_correct_contents text[],
  p_correct_importances double precision[], p_correct_slots text[], p_correct_temporals text[],
  p_correct_person_names text[], p_correct_person_relations text[], p_confirmed_memory_ids uuid[],
  p_attempt integer)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  correct_count integer := coalesce(cardinality(p_correct_memory_ids), 0);
  execution_row public.post_response_intelligence_executions;
  labels_given boolean;
  v_band text;
  v_uncertain text[];
  v_tokens_known boolean;
  v_result text;
  i integer;
  given_name text;
  given_relation text;
  successor_subject text;
  old_label public.memory_person_labels;
  old_content text;
  new_name text;
  new_relation text;
  compound record;
  atomic_ids uuid[];
  atomic_contents text[];
  used integer[];
BEGIN
  -- The two new arrays: one entry per correction (NULL = not given), each given value 1..40 characters (0173's bound).
  IF coalesce(cardinality(p_correct_person_names), 0) <> correct_count
     OR coalesce(cardinality(p_correct_person_relations), 0) <> correct_count
     OR EXISTS (SELECT 1 FROM unnest(coalesce(p_correct_person_names, '{}') || coalesce(p_correct_person_relations, '{}')) l(v)
                 WHERE l.v IS NOT NULL AND char_length(btrim(l.v)) NOT BETWEEN 1 AND 40) THEN
    RAISE EXCEPTION 'INVALID_UNDERSTANDING_CAPTURE' USING ERRCODE='22023';
  END IF;
  IF NOT public.post_response_owner_fence_v1(p_execution_id, p_attempt, 'UNDERSTANDING_CAPTURE_PROVIDER') THEN RETURN 'NO_OP'; END IF;
  SELECT * INTO execution_row FROM public.post_response_intelligence_executions e WHERE e.id = p_execution_id;
  -- 0186 E11 for a correction's label, by v4's test for an item's: on a voice turn a label word heard below T_HIGH, or any
  -- label once the turn's words are no longer known, is NOT ACCEPTED. Where v4 refuses the whole capture for an item label
  -- (the dispatcher then retries without the other people's items), the correction itself is kept and only its given label
  -- is dropped: the successor's label then follows the no-label rule below (the old label, minus a replaced name).
  labels_given := EXISTS (SELECT 1 FROM unnest(coalesce(p_correct_person_names, '{}') || coalesce(p_correct_person_relations, '{}')) l(v)
                           WHERE l.v IS NOT NULL);
  IF labels_given THEN
    SELECT vs.asr_confidence_band INTO v_band FROM public.conversation_turn_voice_sources vs
     WHERE vs.turn_id = execution_row.source_turn_id AND vs.user_id = execution_row.user_id;
    IF FOUND THEN
      SELECT n.uncertain_tokens INTO v_uncertain FROM voice_private.note_transcriptions n
        JOIN voice_private.recordings r ON r.id = n.recording_id
       WHERE n.committed_turn_id = execution_row.source_turn_id AND n.user_id = execution_row.user_id AND r.recording_state = 'STORED';
      v_tokens_known := FOUND;
      IF NOT v_tokens_known
         OR EXISTS (SELECT 1 FROM unnest(coalesce(p_correct_person_names, '{}') || coalesce(p_correct_person_relations, '{}')) l(label),
                           regexp_split_to_table(public.memory_equivalence_key_v1(l.label), ' ') w(word)
                     WHERE l.label IS NOT NULL AND w.word <> ''
                       AND w.word IN (SELECT public.memory_equivalence_key_v1(u.token) FROM unnest(coalesce(v_uncertain, '{}')) u(token))) THEN
        labels_given := false;
      END IF;
    END IF;
  END IF;

  PERFORM public.post_response_owner_enter_v1(p_execution_id, p_attempt);
  v_result := public.complete_post_response_personal_capture_v4(p_execution_id, p_memory_ids, p_types, p_contents, p_importances,
    p_expires_at, p_slots, p_temporals, p_subjects, p_person_names, p_person_relations, p_index_memory_ids, p_index_slots,
    p_index_temporals, p_term_memory_ids, p_terms, p_reaffirmed_memory_ids, p_ended_memory_ids, p_forget_memory_ids,
    p_correct_memory_ids, p_correct_new_ids, p_correct_types, p_correct_contents, p_correct_importances, p_correct_slots,
    p_correct_temporals, p_confirmed_memory_ids);

  IF v_result = 'COMPLETED' THEN
    -- D-2: the label of every correction v4 applied in this execution (its CORRECT record names target and successor).
    FOR i IN 1..correct_count LOOP
      CONTINUE WHEN NOT EXISTS (
        SELECT 1 FROM public.background_memory_commands c
         WHERE c.execution_id = p_execution_id AND c.user_id = execution_row.user_id AND c.kind = 'CORRECT'
           AND c.target_memory_id = p_correct_memory_ids[i] AND c.new_memory_id = p_correct_new_ids[i]);
      -- A label not accepted under E11 above counts as not given.
      given_name := CASE WHEN labels_given THEN nullif(btrim(p_correct_person_names[i]), '') END;
      given_relation := CASE WHEN labels_given THEN nullif(btrim(p_correct_person_relations[i]), '') END;
      successor_subject := public.memory_subject_v1(execution_row.user_id, p_correct_new_ids[i]);
      IF successor_subject IS DISTINCT FROM 'OTHER' THEN
        -- The user's own fact never carries a person label (0173).
        IF given_name IS NOT NULL OR given_relation IS NOT NULL THEN
          RAISE EXCEPTION 'INVALID_UNDERSTANDING_CAPTURE' USING ERRCODE='22023';
        END IF;
        CONTINUE;
      END IF;
      SELECT * INTO old_label FROM public.memory_person_labels l
       WHERE l.memory_id = p_correct_memory_ids[i] AND l.user_id = execution_row.user_id;
      SELECT m.content INTO old_content FROM public.memories m
       WHERE m.id = p_correct_memory_ids[i] AND m.user_id = execution_row.user_id;
      new_name := coalesce(given_name, CASE
        WHEN old_label.person_name IS NOT NULL
             AND public.memory_label_grounded_v1(old_content, old_label.person_name)
             AND NOT public.memory_label_grounded_v1(p_correct_contents[i], old_label.person_name) THEN NULL
        ELSE old_label.person_name END);
      new_relation := coalesce(given_relation, old_label.person_relation);
      IF new_name IS NULL AND new_relation IS NULL THEN
        DELETE FROM public.memory_person_labels l WHERE l.memory_id = p_correct_new_ids[i] AND l.user_id = execution_row.user_id;
      ELSE
        INSERT INTO public.memory_person_labels AS l (memory_id, user_id, person_name, person_relation, execution_id)
          VALUES (p_correct_new_ids[i], execution_row.user_id, new_name, new_relation, execution_row.id)
          ON CONFLICT (memory_id) DO UPDATE SET person_name = EXCLUDED.person_name, person_relation = EXCLUDED.person_relation
          WHERE l.user_id = EXCLUDED.user_id AND l.execution_id = EXCLUDED.execution_id;
      END IF;
    END LOOP;

    -- D-1: this turn's atomic facts (the capture's own ACTIVE Memories of this execution) and the coverage of this turn's
    -- MEMORY_WRITE Memory. The compound stays ACTIVE; it only follows its facts from now on (section 3).
    SELECT coalesce(array_agg(m.id ORDER BY m.id), '{}'), coalesce(array_agg(m.content ORDER BY m.id), '{}')
      INTO atomic_ids, atomic_contents
      FROM public.memories m
      JOIN public.memory_subject_attributions a ON a.memory_id = m.id AND a.user_id = m.user_id
     WHERE a.execution_id = p_execution_id AND a.user_id = execution_row.user_id
       AND a.basis IN ('MODEL_ASSISTED_CAPTURE','MODEL_ASSISTED_RELATION_CAPTURE') AND m.status = 'ACTIVE';
    IF cardinality(atomic_ids) >= 2 THEN
      FOR compound IN
        SELECT m.id, m.content FROM public.memories m
          JOIN public.memory_subject_attributions a ON a.memory_id = m.id AND a.user_id = m.user_id
         WHERE a.execution_id = p_execution_id AND a.user_id = execution_row.user_id AND a.basis = 'FIRST_PERSON_CAPTURE'
           AND m.status = 'ACTIVE'
           AND NOT EXISTS (SELECT 1 FROM public.memory_compound_coverages c WHERE c.compound_memory_id = m.id)
      LOOP
        used := public.memory_compound_cover_v1(compound.content, atomic_contents);
        CONTINUE WHEN used IS NULL;
        INSERT INTO public.memory_compound_coverages (compound_memory_id, user_id, execution_id, covering_memory_ids, covering_keys)
        VALUES (compound.id, execution_row.user_id, p_execution_id,
                ARRAY(SELECT atomic_ids[u] FROM unnest(used) WITH ORDINALITY AS x(u, o) ORDER BY x.o),
                ARRAY(SELECT public.memory_equivalence_key_v1(atomic_contents[u]) FROM unnest(used) WITH ORDINALITY AS x(u, o) ORDER BY x.o));
      END LOOP;
    END IF;
  END IF;
  PERFORM public.post_response_owner_leave_v1();
  RETURN v_result;
END;$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. OWNERSHIP AND LEAST PRIVILEGE: the internals and the trigger function for no role; v6 for service_role only.
-- ---------------------------------------------------------------------------------------------------------------------
ALTER FUNCTION public.memory_clause_words_v1(text) OWNER TO postgres;
ALTER FUNCTION public.memory_compound_cover_v1(text,text[]) OWNER TO postgres;
ALTER FUNCTION public.memory_label_grounded_v1(text,text) OWNER TO postgres;
ALTER FUNCTION public.memory_settle_covered_compound_v1() OWNER TO postgres;
ALTER FUNCTION public.complete_post_response_personal_capture_v6(uuid,uuid[],text[],text[],double precision[],timestamptz[],text[],text[],text[],text[],text[],uuid[],text[],text[],uuid[],text[],uuid[],uuid[],uuid[],uuid[],uuid[],text[],text[],double precision[],text[],text[],text[],text[],uuid[],integer) OWNER TO postgres;
REVOKE ALL ON FUNCTION
  public.memory_clause_words_v1(text),
  public.memory_compound_cover_v1(text,text[]),
  public.memory_label_grounded_v1(text,text),
  public.memory_settle_covered_compound_v1(),
  public.complete_post_response_personal_capture_v6(uuid,uuid[],text[],text[],double precision[],timestamptz[],text[],text[],text[],text[],text[],uuid[],text[],text[],uuid[],text[],uuid[],uuid[],uuid[],uuid[],uuid[],text[],text[],double precision[],text[],text[],text[],text[],uuid[],integer)
FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.complete_post_response_personal_capture_v6(uuid,uuid[],text[],text[],double precision[],timestamptz[],text[],text[],text[],text[],text[],uuid[],text[],text[],uuid[],text[],uuid[],uuid[],uuid[],uuid[],uuid[],text[],text[],double precision[],text[],text[],text[],text[],uuid[],integer) TO service_role;

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. DEPLOY GUARD.
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  v6 constant regprocedure := 'public.complete_post_response_personal_capture_v6(uuid,uuid[],text[],text[],double precision[],timestamp with time zone[],text[],text[],text[],text[],text[],uuid[],text[],text[],uuid[],text[],uuid[],uuid[],uuid[],uuid[],uuid[],text[],text[],double precision[],text[],text[],text[],text[],uuid[],integer)';
  internal constant regprocedure[] := ARRAY[
    'public.memory_clause_words_v1(text)'::regprocedure,
    'public.memory_compound_cover_v1(text,text[])'::regprocedure,
    'public.memory_label_grounded_v1(text,text)'::regprocedure,
    'public.memory_settle_covered_compound_v1()'::regprocedure];
  f regprocedure;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid = v6 AND pg_get_userbyid(p.proowner) = 'postgres' AND p.prosecdef
                   AND p.proconfig = ARRAY['search_path=""'] AND p.provolatile = 'v')
     OR NOT has_function_privilege('service_role', v6, 'EXECUTE')
     OR has_function_privilege('anon', v6, 'EXECUTE') OR has_function_privilege('authenticated', v6, 'EXECUTE')
     OR EXISTS (SELECT 1 FROM pg_proc p, aclexplode(p.proacl) a WHERE p.oid = v6 AND a.grantee = 0) THEN
    RAISE EXCEPTION '0228: capture v6 must be the server channel only';
  END IF;
  FOREACH f IN ARRAY internal LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid = f AND pg_get_userbyid(p.proowner) = 'postgres'
                     AND p.proconfig = ARRAY['search_path=""'] AND p.proacl IS NOT NULL)
       OR has_function_privilege('service_role', f, 'EXECUTE') OR has_function_privilege('anon', f, 'EXECUTE')
       OR has_function_privilege('authenticated', f, 'EXECUTE')
       OR EXISTS (SELECT 1 FROM pg_proc p, aclexplode(p.proacl) a WHERE p.oid = f AND a.grantee = 0) THEN
      RAISE EXCEPTION '0228: the internal % must be owner-only', f;
    END IF;
  END LOOP;
  -- v6 runs v4 and v4 alone; v4 and v5 are untouched (their pinned bodies).
  IF (SELECT count(*) FROM regexp_matches((SELECT prosrc FROM pg_proc WHERE oid = v6), 'public\.complete_post_response_personal_capture_v[0-9]+\(', 'g')) <> 1
     OR position('public.complete_post_response_personal_capture_v4(' IN (SELECT prosrc FROM pg_proc WHERE oid = v6)) = 0
     OR position('memory_origin_precedes_turn_v1' IN (SELECT prosrc FROM pg_proc WHERE oid = v6)) > 0
     OR (SELECT md5(replace(p.prosrc, E'\r', '')) FROM pg_proc p WHERE p.proname = 'complete_post_response_personal_capture_v4' AND p.pronamespace = 'public'::regnamespace) <> '44884620d4aabc4886057c8477c1a4d2'
     OR (SELECT md5(replace(p.prosrc, E'\r', '')) FROM pg_proc p WHERE p.proname = 'complete_post_response_personal_capture_v5' AND p.pronamespace = 'public'::regnamespace) <> '1cac6eefd5e7251a3c1736d119892078' THEN
    RAISE EXCEPTION '0228: v6 must wrap v4 unchanged and nothing else';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger t WHERE t.tgrelid = 'public.memories'::regclass AND t.tgname = 'memories_settle_covered_compound'
                   AND t.tgenabled = 'O' AND pg_get_triggerdef(t.oid) ~ 'AFTER UPDATE OF status ON public\.memories FOR EACH ROW WHEN')
     OR (SELECT count(*) FROM pg_policy p WHERE p.polrelid IN ('public.memory_compound_coverages'::regclass, 'public.memory_compound_dispositions'::regclass)) <> 0
     OR NOT (SELECT bool_and(c.relrowsecurity) FROM pg_class c WHERE c.oid IN ('public.memory_compound_coverages'::regclass, 'public.memory_compound_dispositions'::regclass)) THEN
    RAISE EXCEPTION '0228: the settling trigger and the owner-only records must be in place';
  END IF;
END$$;

COMMIT;
