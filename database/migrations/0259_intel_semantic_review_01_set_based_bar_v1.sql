-- =====================================================================================================================
-- 0259 — INTEL-SEMANTIC-REVIEW-01 (ISR-01), ARC 1 Stage 1 Final Corrective Round: B-1 THE SET-BASED READ BAR (retrieval
--        performance) and DEC-16 THE RETRIEVAL RESPONSIBILITY. Provisional number (integration may renumber it).
--
-- Authority: the Product Owner's Final Corrective Round decisions (2026-12-15), binding over everything earlier -
--   B-1     "Build: set-based privacy filtering, instead of the costly per-item check ... Must not: weaken privacy or
--           retrieval accuracy, or impose an artificial cap on the size of QANDEEL's knowledge. Prove: semantic and
--           security equivalence of the old and new bar, including deletion and consent races."
--   DEC-16  "RETRIEVAL is its own engineering responsibility. It is subject to consents, privacy, Activation Modes, HELD
--           and decision records. It is NOT a new agent, brain, or extra LLM request per retrieval. Retrieval stays
--           unified, and context stays shared effectively."
-- and the approval annex v1 §4 (the read fence: "every read that supplies knowledge ... filters on the consent state and
-- the suppression marks at read time"), DEC-10 / DEC-03 (HELD; the automatic hold), DEC-11 (the deletion closure bars at
-- once; derived Readings), the contract §9.3 / §9.4 (activation modes, owed work) and §4.9 (the index: knowledge items and
-- queries only).
--
-- NOTHING IS ACTIVATED. Every person stays LEGACY; the consent catalogue stays empty. For every person today the readers
-- answer exactly what they answered before (proven by verify-migration-0259 against the pre-0259 bodies, re-derived by
-- reversing this file's counted edits).
--
-- B-1. WHAT WAS SLOW. The read side barred items ONE AT A TIME: the unified search and the index work reader called
-- knowledge_item_barred_v1 per knowledge item, the read and suppression filters reading_barred_v1 / subject_barred_v1 per
-- id, the topic page per binding row; each call ran 4-6 non-inlinable functions, and reading_barred_v1 re-computed the
-- person's whole set of derived Readings (0249) on EVERY call. Measured (isr-retrieval-readiness): the per-item bar 1.9 s at
-- 5k and 9.8 s at 50k Readings; the hybrid query 14.4 s at 50k.
--
-- B-1. THE ONE DEFINITION OF "BARRED" (cognition_private; LANGUAGE sql, STABLE, no SET, not SECURITY DEFINER: INLINED into
-- every reader, so a reader computes the person's barred set ONCE per query and anti-joins it - a hash anti-join over the
-- knowledge, or an index probe per branch when a single id is asked; every name is schema-qualified, 0253's precedent):
--   owner_deletion_closure_v1(u)   (kind, id) the items in the person's owner deletions' lineage closures (0247, DEC-11)
--   barred_subjects_v1(u)          (kind, id) MARKED (0235's suppression marks: an owner deletion, a FORGET, a consent
--                                  erasure) or in an owner deletion's closure - what subject_barred_v1 answered per id
--   barred_set_v1(u)               (kind, id) barred_subjects_v1 plus the READINGS barred through another subject: a Reading
--                                  formed in a marked conversation (0236) and a Reading resting only on forgotten Memories
--                                  (0249's readings_resting_on_barred_memories_v1, computed once) and a Reading excluded as
--                                  an unstated sensitive inference (0255, B-4) - what reading_barred_v1 answered per
--                                  Reading; every other kind exactly as barred_subjects_v1. (A topic-name item whose QANDEEL
--                                  name 0255 excluded is barred by the knowledge-item bar: its text IS that name.)
--   knowledge_item_bar_kind_v1 / knowledge_item_bar_id_v1   the subject a knowledge item is barred through (0243's map:
--                                  READING -> READING, MEMORY_ITEM -> MEMORY, TOPIC_NAME_GIST -> THREAD, EPISODE_DIGEST ->
--                                  its conversation); NULL = barred (an unknown kind, a digest without its conversation)
--   unbarred_knowledge_items_v1(u) the person's knowledge items (0243's knowledge_items_v1) with the barred ones removed by
--                                  ONE anti-join - the readers' input
--   knowledge_lineage_v1(u)        (item_kind, item_id, turn_id) every knowledge item's lineage turns (0251)
--   paused_lineage_items_v1(u)     (item_kind, item_id) the items resting on a turn stamped "analysis not permitted" (0236's
--                                  evidence epochs; 0251's paused-period refusal), gated on the person having such a stamp
-- The PER-ITEM functions stay for single-item callers (the write fences, the deletion command, the revision fence, the
-- writers), each now DEFINED IN TERMS OF THE SAME RELATION (EXISTS over it, the id pushed into every branch): there is one
-- definition of "barred", not two competing ones. Each is a counted whole-body edit (the earlier body is the edit's `from`,
-- so verify-migration-0259 re-derives it exactly and compares old and new on fixture worlds):
--   in_deletion_closure_v1, subject_barred_v1, reading_barred_v1, barred_ids_v1, knowledge_item_barred_v1,
--   knowledge_item_lineage_v1, knowledge_item_paused_lineage_v1.
-- The earlier counted edits these bodies carried (0247's closure branch, 0249's derived Readings) are not lost: their
-- semantics are the relation's branches, which the deploy guard checks (0249's marked line moved verbatim with its branch; 0255's marked comment likewise).
--
-- B-1. THE READERS THAT BARRED PER ITEM, now set-based (counted edits of their live definitions):
--   public.server_unified_retrieval_v1          (0243) the hybrid search: its items are unbarred_knowledge_items_v1
--   public.server_read_knowledge_embedding_work_v1 (0243 / 0251) the index work reader: unbarred items, and the
--                                               paused-lineage refusal as an anti-join of paused_lineage_items_v1
--   public.server_cognition_read_filter_v1 / server_cognition_suppression_filter_v1 (0236) the API's filters: one anti-join
--   public.get_my_thread_knowledge_v2           (0236 / 0253) the topic page: its conversations and Readings anti-joined
-- and one reader that did not bar at all (a pre-existing gap package c2 reported): the reply's topic names
--   qandeel_reply_intent_private.topic_names_v1 (0253) a barred topic is no longer named to the reply (one anti-join)
-- 0256 (c2, DEC-14 K5): a kept topic / Memory is barred while its deletion run is open - a branch of the closure relation.
-- And the one per-row join left INSIDE the relation (measured: 63 s of the 50k bar): 0249's derived Readings matched each
-- evidence id against the person's Memories by text (`e = 'memory:' || m.id::text`, a scan of the Memories per evidence id).
--   cognition_private.readings_resting_on_barred_memories_v1 (0249) the same join, plus the Memory's id read from the
--                                               evidence id - an index probe; the text equality is kept, so the rows are identical
-- Left per row (reported): 0256's conversations page (subject_barred_v1 per listed conversation, a paginated page; its
-- marked line is kept byte-identical, so it is not edited here) and the topic page's one check of its own topic.
-- Everything else is unchanged and already reads the relation through the per-item functions or barred_ids_v1 (v5, the
-- personal world, the Replay moment analysis: computed once per call, as before). No reader gains a LIMIT, a sample or a
-- cap: the bar removes exactly the barred items, every other item stays a candidate.
--
-- B-1. INDEXES (additive): hypotheses (user_id, scope) - the Readings of a marked conversation as a set, and the person's
-- Readings for the derived-Reading scan (hypotheses had no index leading with user_id for every status);
-- reading_retrieval_keys (user_id) - the Reading branch of the lineage relation.
--
-- DEC-16. RETRIEVAL, ITS OWN RESPONSIBILITY, declared, gated and recorded like the seven (§9.3):
--   - declared: the activation modes, the hold policy (the conservative default, three failures within an hour), the
--     automatic hold's trigger, the failure recorder and the owed-work reader accept RETRIEVAL; the decision records already
--     did (0235). Nothing activates it: no mode row = LEGACY, for every person.
--   - the ONE consumer's responsibility (cognition_private.reply_retrieval_responsibility_v1, 0251's one place) is RETRIEVAL
--     (was INTERPRETATION, flagged by 0251 as an open point for the Product Owner; DEC-16 decides it). Retrieval stays ONE
--     unified consumer with one shared query vector per turn: no agent, no brain, no model call is added.
--   - gated: LEGACY - the legacy read path (v5) exactly as today; SHADOW - v5 read, the unified search recorded beside it,
--     content-free (0251); ACTIVE - the unified read instead of v5; HELD (DEC-10) - reads continue under the current
--     projection (v5 reads the current projection since 0253) and NOTHING is written: no index vector (the claim and the
--     writer answer only SHADOW / ACTIVE) and no owed record (below). The consent read fence (knowledge usable) and the
--     set-based bar hold in every mode.
--   - THE INDEX WRITER (0251's knowledge-embedding index worker) acts for RETRIEVAL. Reasoning: the index is retrieval's
--     own store - knowledge items and queries only (§4.9); it judges nothing (0252: the indexes "index knowledge that exists
--     rather than judge") and forms no knowledge, so it belongs to none of the seven judging responsibilities; its only
--     reader is the unified search; holding RETRIEVAL must stop it (DEC-10: the faulty writer stops) without stopping
--     interpretation, and holding INTERPRETATION must not freeze the index the reply reads. Its due work stays derivable
--     (the difference between the person's items and their vectors), so a HELD retrieval owes nothing that could be lost.
--   - recorded: retrieval owes no work - a read is not re-done later and the index work is derivable - so the HELD owed-
--     evidence trigger (0252) records no EVIDENCE_OWED for RETRIEVAL (one counted edit), and a retrieval failure is
--     recorded with no subject (it counts toward the automatic hold, is never listed as owed and ages out at 90 days).
--   - 0252's legacy-stop map is NOT edited: the contract names no present table whose writer RETRIEVAL replaces (the term
--     tables are read by the unified search itself). Mapping the legacy indexers is package c6's (reported).
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE ONE DEFINITION (inlinable relations)
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION cognition_private.owner_deletion_closure_v1(p_user_id uuid)
RETURNS TABLE (kind text, id uuid)
LANGUAGE sql STABLE AS $$
  SELECT s.kind, s.id FROM cognition_private.erasure_run_subjects s
    JOIN cognition_private.erasure_runs r ON r.id = s.run_id AND r.origin = 'OWNER_DELETION'
   WHERE s.user_id = p_user_id AND s.kind IN ('THREAD', 'READING', 'MEMORY', 'EMERGING_FOCUS')
  UNION ALL
  -- ISR-01 (0256) DEC-14 (K5): a kept topic / Memory, until the run has detached its deleted origin.
  SELECT k.kind, s.id FROM (VALUES ('THREAD'), ('MEMORY')) k(kind)
    JOIN cognition_private.erasure_run_subjects s ON s.user_id = p_user_id AND s.kind = k.kind || '_KEPT'
    JOIN cognition_private.erasure_runs r ON r.id = s.run_id AND r.origin = 'OWNER_DELETION' AND r.state IN ('PENDING', 'EXPANDED')
$$;

CREATE FUNCTION cognition_private.barred_subjects_v1(p_user_id uuid)
RETURNS TABLE (kind text, id uuid)
LANGUAGE sql STABLE AS $$
  SELECT m.subject_kind, m.subject_id FROM cognition_private.suppression_marks m WHERE m.user_id = p_user_id
  UNION ALL
  -- ISR-01 (0247): an item in an owner deletion's lineage closure is barred from the command's commit (DEC-11).
  SELECT c.kind, c.id FROM cognition_private.owner_deletion_closure_v1(p_user_id) c
$$;

CREATE FUNCTION cognition_private.barred_set_v1(p_user_id uuid)
RETURNS TABLE (kind text, id uuid)
LANGUAGE sql STABLE AS $$
  SELECT 'READING'::text, x.subject_id FROM cognition_private.sensitive_inference_exclusions x WHERE x.user_id = p_user_id AND x.subject_kind = 'READING' UNION ALL -- ISR-01 0255 B-4: a sensitive inference not stated
  SELECT 'READING'::text, r.id FROM unnest(cognition_private.readings_resting_on_barred_memories_v1(p_user_id)) r(id) UNION ALL -- ISR-01 0249 DEC-11: derived Readings
  SELECT b.kind, b.id FROM cognition_private.barred_subjects_v1(p_user_id) b
  UNION ALL
  -- ISR-01 (0236): a Reading is barred by the mark of the conversation it was formed in (its CONVERSATION_SESSION scope).
  SELECT 'READING'::text, h.id FROM cognition_private.suppression_marks m
    JOIN public.hypotheses h ON h.user_id = p_user_id AND h.scope = 'CONVERSATION_SESSION:' || m.subject_id::text
   WHERE m.user_id = p_user_id AND m.subject_kind = 'SESSION'
$$;

CREATE FUNCTION cognition_private.knowledge_item_bar_kind_v1(p_kind text) RETURNS text
LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE p_kind WHEN 'READING' THEN 'READING' WHEN 'MEMORY_ITEM' THEN 'MEMORY' WHEN 'TOPIC_NAME_GIST' THEN 'THREAD'
                     WHEN 'EPISODE_DIGEST' THEN 'SESSION' END
$$;

CREATE FUNCTION cognition_private.knowledge_item_bar_id_v1(p_kind text, p_item_id uuid, p_session_id uuid) RETURNS uuid
LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p_kind IN ('READING', 'MEMORY_ITEM', 'TOPIC_NAME_GIST') THEN p_item_id WHEN p_kind = 'EPISODE_DIGEST' THEN p_session_id END
$$;

CREATE FUNCTION cognition_private.unbarred_knowledge_items_v1(p_user_id uuid)
RETURNS TABLE (item_kind text, item_id uuid, embedding_text text, content_sha256 text, item_at timestamptz, session_id uuid)
LANGUAGE sql STABLE AS $$
  SELECT i.item_kind, i.item_id, i.embedding_text, i.content_sha256, i.item_at, i.session_id
    FROM cognition_private.knowledge_items_v1(p_user_id, NULL, NULL) i
   WHERE cognition_private.knowledge_item_bar_id_v1(i.item_kind, i.item_id, i.session_id) IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM cognition_private.barred_set_v1(p_user_id) b
                      WHERE b.kind = cognition_private.knowledge_item_bar_kind_v1(i.item_kind)
                        AND b.id = cognition_private.knowledge_item_bar_id_v1(i.item_kind, i.item_id, i.session_id))
     -- ISR-01 (0259, B-1 with 0255 B-4): a topic-name item's text is QANDEEL's name (0243's text format 1); a name excluded
     -- as an unstated sensitive inference is never retrieved nor indexed (the topic itself stays).
     AND NOT EXISTS (SELECT 1 FROM cognition_private.sensitive_inference_exclusions x
                      WHERE i.item_kind = 'TOPIC_NAME_GIST' AND x.user_id = p_user_id AND x.subject_kind = 'THREAD_NAME' AND x.subject_id = i.item_id)
$$;

CREATE FUNCTION cognition_private.knowledge_lineage_v1(p_user_id uuid)
RETURNS TABLE (item_kind text, item_id uuid, turn_id uuid)
LANGUAGE sql STABLE AS $$
  SELECT 'MEMORY_ITEM'::text, c.result_memory_id, c.source_turn_id FROM public.memory_control_commands c
   WHERE c.user_id = p_user_id
  UNION ALL
  SELECT 'MEMORY_ITEM'::text, b.new_memory_id, b.source_turn_id FROM public.background_memory_commands b
   WHERE b.user_id = p_user_id
  UNION ALL
  SELECT 'MEMORY_ITEM'::text, t.memory_id, t.source_turn_id FROM public.memory_typed_confirmations t
   WHERE t.user_id = p_user_id
  UNION ALL
  SELECT 'MEMORY_ITEM'::text, a.memory_id, e.source_turn_id FROM public.memory_subject_attributions a JOIN public.post_response_intelligence_executions e ON e.id = a.execution_id
   WHERE a.user_id = p_user_id
  UNION ALL
  SELECT 'TOPIC_NAME_GIST'::text, t.id, u.source_turn_id FROM public.conversation_threads t JOIN public.conversation_units u ON u.id = t.established_cu_id
   WHERE t.user_id = p_user_id
  UNION ALL
  SELECT 'READING'::text, k.hypothesis_id, e.source_turn_id FROM public.reading_retrieval_keys k JOIN public.post_response_intelligence_executions e ON e.id = k.execution_id
   WHERE k.user_id = p_user_id
$$;

CREATE FUNCTION cognition_private.paused_lineage_items_v1(p_user_id uuid)
RETURNS TABLE (item_kind text, item_id uuid)
LANGUAGE sql STABLE AS $$
  SELECT l.item_kind, l.item_id FROM cognition_private.knowledge_lineage_v1(p_user_id) l
   WHERE EXISTS (SELECT 1 FROM cognition_private.evidence_epochs g WHERE g.user_id = p_user_id AND NOT g.analysis_permitted)
     AND EXISTS (SELECT 1 FROM cognition_private.evidence_epochs e WHERE e.evidence_id = l.turn_id AND NOT e.analysis_permitted)
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. SUPPORTING INDEXES (additive)
-- ---------------------------------------------------------------------------------------------------------------------
CREATE INDEX isr01_hypotheses_user_scope_idx ON public.hypotheses (user_id, scope);
CREATE INDEX isr01_reading_retrieval_keys_user_idx ON public.reading_retrieval_keys (user_id);

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. THE PER-ITEM FUNCTIONS, DEFINED IN TERMS OF THE RELATION (counted whole-body edits)
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION pg_temp.isr01_0259_edit(p_function regprocedure, p_edits jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.pg_get_functiondef(p_function);
  v_edit jsonb;
  v_found integer;
BEGIN
  FOR v_edit IN SELECT e FROM jsonb_array_elements(p_edits) e LOOP
    v_found := (length(v_def) - length(replace(v_def, v_edit ->> 'from', ''))) / length(v_edit ->> 'from');
    IF v_found <> (v_edit ->> 'count')::integer THEN
      RAISE EXCEPTION 'ISR-01 0259: % carries % occurrence(s) of a declared edit, expected %', p_function, v_found, v_edit ->> 'count';
    END IF;
    v_def := replace(v_def, v_edit ->> 'from', v_edit ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

SELECT pg_temp.isr01_0259_edit('cognition_private.in_deletion_closure_v1(uuid,text,uuid)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$  SELECT p_kind IN ('THREAD', 'READING', 'MEMORY', 'EMERGING_FOCUS')
     AND EXISTS (SELECT 1 FROM cognition_private.erasure_run_subjects s
                   JOIN cognition_private.erasure_runs r ON r.id = s.run_id AND r.origin = 'OWNER_DELETION'
                  WHERE s.id = p_id AND s.user_id = p_user_id
                    AND (s.kind = p_kind
                         -- ISR-01 (0256) DEC-14 (K5): a kept topic / Memory, until the run has detached its deleted origin.
                         OR (p_kind IN ('THREAD', 'MEMORY') AND s.kind = p_kind || '_KEPT' AND r.state IN ('PENDING', 'EXPANDED'))))
$e$,
    'to', $e$  -- ISR-01 (0259, B-1): the one definition - the person's owner-deletion closure relation (with 0256's open-run kept
  -- topics / Memories), this id pushed into it.
  SELECT EXISTS (SELECT 1 FROM cognition_private.owner_deletion_closure_v1(p_user_id) c WHERE c.kind = p_kind AND c.id = p_id)
$e$)));

SELECT pg_temp.isr01_0259_edit('cognition_private.subject_barred_v1(uuid,text,uuid)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$  SELECT EXISTS (SELECT 1 FROM cognition_private.suppression_marks m
                  WHERE m.user_id = p_user_id AND m.subject_kind = p_kind AND m.subject_id = p_subject_id)
      -- ISR-01 (0247): an item in an owner deletion's lineage closure is barred from the command's commit (DEC-11).
      OR cognition_private.in_deletion_closure_v1(p_user_id, p_kind, p_subject_id)
$e$,
    'to', $e$  -- ISR-01 (0259, B-1): the one definition - marked or in an owner deletion's closure (barred_subjects_v1).
  SELECT EXISTS (SELECT 1 FROM cognition_private.barred_subjects_v1(p_user_id) b WHERE b.kind = p_kind AND b.id = p_subject_id)
$e$)));

SELECT pg_temp.isr01_0259_edit('cognition_private.reading_barred_v1(uuid,uuid)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$  SELECT cognition_private.subject_barred_v1(p_user_id, 'READING', p_hypothesis_id)
      OR EXISTS (SELECT 1 FROM public.hypotheses h JOIN cognition_private.suppression_marks m
                   ON m.user_id = p_user_id AND m.subject_kind = 'SESSION' AND h.scope = 'CONVERSATION_SESSION:' || m.subject_id::text
                  WHERE h.id = p_hypothesis_id AND h.user_id = p_user_id)
      OR p_hypothesis_id = ANY (cognition_private.readings_resting_on_barred_memories_v1(p_user_id)) -- ISR-01 0249 DEC-11: derived Readings
      OR cognition_private.sensitive_inference_excluded_v1(p_user_id, 'READING', p_hypothesis_id) -- ISR-01 0255 B-4: a sensitive inference not stated
$e$,
    'to', $e$  -- ISR-01 (0259, B-1): the one definition - a Reading in the person's barred set (its own mark or closure, its
  -- conversation's mark, resting only on forgotten Memories, excluded as an unstated sensitive inference - 0255).
  SELECT EXISTS (SELECT 1 FROM cognition_private.barred_set_v1(p_user_id) b WHERE b.kind = 'READING' AND b.id = p_hypothesis_id)
$e$)));

SELECT pg_temp.isr01_0259_edit('cognition_private.barred_ids_v1(uuid,text)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$  SELECT coalesce(array_agg(DISTINCT x.id), '{}'::uuid[]) FROM (
    SELECT x.subject_id AS id FROM cognition_private.sensitive_inference_exclusions x WHERE p_kind = 'READING' AND x.user_id = p_user_id AND x.subject_kind = 'READING' UNION ALL -- ISR-01 0255 B-4: a sensitive inference not stated
    SELECT r.r AS id FROM unnest(CASE WHEN p_kind = 'READING' THEN cognition_private.readings_resting_on_barred_memories_v1(p_user_id) ELSE '{}'::uuid[] END) r(r) UNION ALL -- ISR-01 0249 DEC-11: derived Readings
    SELECT m.subject_id AS id FROM cognition_private.suppression_marks m WHERE m.user_id = p_user_id AND m.subject_kind = p_kind
    UNION ALL
    SELECT h.id FROM cognition_private.suppression_marks m
      JOIN public.hypotheses h ON h.user_id = p_user_id AND h.scope = 'CONVERSATION_SESSION:' || m.subject_id::text
     WHERE p_kind = 'READING' AND m.user_id = p_user_id AND m.subject_kind = 'SESSION'
    UNION ALL
    -- ISR-01 (0247): the items of the person's owner deletions' lineage closures (DEC-11).
    SELECT s.id FROM cognition_private.erasure_run_subjects s
      JOIN cognition_private.erasure_runs r ON r.id = s.run_id AND r.origin = 'OWNER_DELETION'
     WHERE s.user_id = p_user_id AND p_kind IN ('THREAD', 'READING', 'MEMORY', 'EMERGING_FOCUS')
       AND (s.kind = p_kind
            -- ISR-01 (0256) DEC-14 (K5): a kept topic / Memory, until the run has detached its deleted origin.
            OR (p_kind IN ('THREAD', 'MEMORY') AND s.kind = p_kind || '_KEPT' AND r.state IN ('PENDING', 'EXPANDED')))) x
$e$,
    'to', $e$  -- ISR-01 (0259, B-1): the one definition - the person's barred set of this kind.
  SELECT coalesce(array_agg(DISTINCT b.id), '{}'::uuid[]) FROM cognition_private.barred_set_v1(p_user_id) b WHERE b.kind = p_kind
$e$)));

SELECT pg_temp.isr01_0259_edit('cognition_private.knowledge_item_barred_v1(uuid,text,uuid,uuid)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$  SELECT CASE p_kind
    WHEN 'READING' THEN cognition_private.reading_barred_v1(p_user_id, p_item_id)
    WHEN 'MEMORY_ITEM' THEN cognition_private.subject_barred_v1(p_user_id, 'MEMORY', p_item_id)
    WHEN 'TOPIC_NAME_GIST' THEN cognition_private.subject_barred_v1(p_user_id, 'THREAD', p_item_id)
    WHEN 'EPISODE_DIGEST' THEN p_session_id IS NULL OR cognition_private.subject_barred_v1(p_user_id, 'SESSION', p_session_id)
    ELSE true END
$e$,
    'to', $e$  -- ISR-01 (0259, B-1): the one definition - the item's subject (an unknown kind or a digest without its
  -- conversation is barred) in the person's barred set.
  SELECT cognition_private.knowledge_item_bar_id_v1(p_kind, p_item_id, p_session_id) IS NULL
      OR EXISTS (SELECT 1 FROM cognition_private.barred_set_v1(p_user_id) b
                  WHERE b.kind = cognition_private.knowledge_item_bar_kind_v1(p_kind)
                    AND b.id = cognition_private.knowledge_item_bar_id_v1(p_kind, p_item_id, p_session_id))
      -- ISR-01 (0259, B-1 with 0255 B-4): a topic-name item of a QANDEEL name excluded as an unstated sensitive inference.
      OR (p_kind = 'TOPIC_NAME_GIST' AND cognition_private.sensitive_inference_excluded_v1(p_user_id, 'THREAD_NAME', p_item_id))
$e$)));

SELECT pg_temp.isr01_0259_edit('cognition_private.knowledge_item_lineage_v1(uuid,text,uuid)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$  SELECT coalesce(array_agg(DISTINCT x.turn_id) FILTER (WHERE x.turn_id IS NOT NULL), '{}'::uuid[]) FROM (
    SELECT c.source_turn_id AS turn_id FROM public.memory_control_commands c
     WHERE p_kind = 'MEMORY_ITEM' AND c.user_id = p_user_id AND c.result_memory_id = p_item_id
    UNION ALL
    SELECT b.source_turn_id FROM public.background_memory_commands b
     WHERE p_kind = 'MEMORY_ITEM' AND b.user_id = p_user_id AND b.new_memory_id = p_item_id
    UNION ALL
    SELECT t.source_turn_id FROM public.memory_typed_confirmations t
     WHERE p_kind = 'MEMORY_ITEM' AND t.user_id = p_user_id AND t.memory_id = p_item_id
    UNION ALL
    SELECT e.source_turn_id FROM public.memory_subject_attributions a JOIN public.post_response_intelligence_executions e ON e.id = a.execution_id
     WHERE p_kind = 'MEMORY_ITEM' AND a.user_id = p_user_id AND a.memory_id = p_item_id
    UNION ALL
    SELECT u.source_turn_id FROM public.conversation_threads t JOIN public.conversation_units u ON u.id = t.established_cu_id
     WHERE p_kind = 'TOPIC_NAME_GIST' AND t.user_id = p_user_id AND t.id = p_item_id
    UNION ALL
    SELECT e.source_turn_id FROM public.reading_retrieval_keys k JOIN public.post_response_intelligence_executions e ON e.id = k.execution_id
     WHERE p_kind = 'READING' AND k.user_id = p_user_id AND k.hypothesis_id = p_item_id
  ) x
$e$,
    'to', $e$  -- ISR-01 (0259, B-1): the one definition of an item's lineage - the person's lineage relation, this item pushed into it.
  SELECT coalesce(array_agg(DISTINCT l.turn_id) FILTER (WHERE l.turn_id IS NOT NULL), '{}'::uuid[])
    FROM cognition_private.knowledge_lineage_v1(p_user_id) l WHERE l.item_kind = p_kind AND l.item_id = p_item_id
$e$)));

SELECT pg_temp.isr01_0259_edit('cognition_private.knowledge_item_paused_lineage_v1(uuid,text,uuid)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$  SELECT EXISTS (SELECT 1 FROM cognition_private.evidence_epochs e WHERE e.user_id = p_user_id AND NOT e.analysis_permitted)
     AND EXISTS (SELECT 1 FROM cognition_private.evidence_epochs e
                  WHERE e.evidence_id = ANY (cognition_private.knowledge_item_lineage_v1(p_user_id, p_kind, p_item_id))
                    AND NOT e.analysis_permitted)
$e$,
    'to', $e$  -- ISR-01 (0259, B-1): the one definition - the item in the person's paused-lineage relation.
  SELECT EXISTS (SELECT 1 FROM cognition_private.paused_lineage_items_v1(p_user_id) p WHERE p.item_kind = p_kind AND p.item_id = p_item_id)
$e$)));

-- 3-x. 0249's derived Readings: the live-support check probes the Memory by its id (the evidence id carries it) instead of
-- scanning the person's Memories per evidence id. The text equality stays, so a match is exactly the old match: a canonical
-- id is lower-case, and an evidence id that is not 'memory:' + a lower-case canonical id matched no Memory before either.
SELECT pg_temp.isr01_0259_edit('cognition_private.readings_resting_on_barred_memories_v1(uuid)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$JOIN public.memories m ON m.user_id = p_user_id AND e = 'memory:' || m.id::text
$e$,
    'to', $e$JOIN public.memories m ON m.user_id = p_user_id AND e = 'memory:' || m.id::text
                         -- ISR-01 (0259, B-1): the Memory probed by the id its evidence id carries (an index probe, same rows).
                         AND m.id = CASE WHEN e ~ '^memory:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN substr(e, 8)::uuid END
$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. THE READERS THAT BARRED PER ITEM, SET-BASED (counted edits; every other line, earlier edits included, byte-identical)
-- ---------------------------------------------------------------------------------------------------------------------
-- 4-1. The hybrid search (0243): the person's barred set once, anti-joined.
SELECT pg_temp.isr01_0259_edit('public.server_unified_retrieval_v1(uuid,text,text[],real[],text,integer,text[],uuid,uuid,timestamp with time zone,integer)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$      FROM cognition_private.knowledge_items_v1(p_user_id, NULL, NULL) i
     WHERE i.item_kind = ANY (v_kinds)
       AND NOT cognition_private.knowledge_item_barred_v1(p_user_id, i.item_kind, i.item_id, i.session_id)
$e$,
    'to', $e$      -- ISR-01 (0259, B-1): the set-based bar - the person's barred set computed once and anti-joined.
      FROM cognition_private.unbarred_knowledge_items_v1(p_user_id) i
     WHERE i.item_kind = ANY (v_kinds)
$e$)));

-- 4-2. The index work reader (0243 / 0251): unbarred items; the paused-lineage refusal as one anti-join. 0251's stage-kinds
--      line and its comment stay byte-identical.
SELECT pg_temp.isr01_0259_edit('public.server_read_knowledge_embedding_work_v1(uuid,text,text,integer,integer)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$    FROM cognition_private.knowledge_items_v1(p_user_id, NULL, NULL) i
   WHERE NOT cognition_private.knowledge_item_barred_v1(p_user_id, i.item_kind, i.item_id, i.session_id)
$e$,
    'to', $e$    -- ISR-01 (0259, B-1): the set-based bar - the person's barred set computed once and anti-joined.
    FROM cognition_private.unbarred_knowledge_items_v1(p_user_id) i
   WHERE true
$e$),
  jsonb_build_object('count', 1,
    'from', $e$     AND NOT cognition_private.knowledge_item_paused_lineage_v1(p_user_id, i.item_kind, i.item_id)
$e$,
    'to', $e$     AND NOT EXISTS (SELECT 1 FROM cognition_private.paused_lineage_items_v1(p_user_id) pl   -- ISR-01 (0259, B-1): set-based
                      WHERE pl.item_kind = i.item_kind AND pl.item_id = i.item_id)
$e$)));

-- 4-3. The API's filters (0236): one anti-join of the person's barred set of the asked kind (READING: the full set, as
--      reading_barred_v1; every other kind: the marks and the closure, as subject_barred_v1 - the set holds exactly that).
SELECT pg_temp.isr01_0259_edit('public.server_cognition_read_filter_v1(uuid,text,uuid[])', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$    WHERE s IS NOT NULL AND NOT CASE WHEN p_subject_kind = 'READING' THEN cognition_private.reading_barred_v1(p_user_id, s)
                                     ELSE cognition_private.subject_barred_v1(p_user_id, p_subject_kind, s) END;$e$,
    'to', $e$    WHERE s IS NOT NULL   -- ISR-01 (0259, B-1): the set-based bar
      AND NOT EXISTS (SELECT 1 FROM cognition_private.barred_set_v1(p_user_id) b WHERE b.kind = p_subject_kind AND b.id = s);$e$)));
SELECT pg_temp.isr01_0259_edit('public.server_cognition_suppression_filter_v1(uuid,text,uuid[])', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$    WHERE s IS NOT NULL AND NOT CASE WHEN p_subject_kind = 'READING' THEN cognition_private.reading_barred_v1(p_user_id, s)
                                     ELSE cognition_private.subject_barred_v1(p_user_id, p_subject_kind, s) END;$e$,
    'to', $e$    WHERE s IS NOT NULL   -- ISR-01 (0259, B-1): the set-based bar
      AND NOT EXISTS (SELECT 1 FROM cognition_private.barred_set_v1(p_user_id) b WHERE b.kind = p_subject_kind AND b.id = s);$e$)));

-- 4-4. The reply's topic names (qandeel_reply_intent_private.topic_names_v1, 0253): every topic in force was named, a barred
-- one too (a pre-existing gap reported by package c2). One anti-join of the set-based bar on the topics read
-- (0253's edited lines kept byte-identical and contiguous).
SELECT pg_temp.isr01_0259_edit('qandeel_reply_intent_private.topic_names_v1(uuid)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$    FROM public.conversation_threads th
$e$,
    'to', $e$    FROM (SELECT t.* FROM public.conversation_threads t   -- ISR-01 (0259, B-1): never a barred topic (set-based)
           WHERE NOT EXISTS (SELECT 1 FROM cognition_private.barred_set_v1(p_user_id) b WHERE b.kind = 'THREAD' AND b.id = t.id)) th
$e$)));

-- 4-5. The topic page (0236 / 0253): its conversations and its Readings anti-joined.
SELECT pg_temp.isr01_0259_edit('public.get_my_thread_knowledge_v2(uuid,integer,integer,text)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$       AND NOT cognition_private.subject_barred_v1(caller, 'SESSION', b.session_id)
$e$,
    'to', $e$       AND NOT EXISTS (SELECT 1 FROM cognition_private.barred_set_v1(caller) x WHERE x.kind = 'SESSION' AND x.id = b.session_id)   -- ISR-01 (0259, B-1)
$e$),
  jsonb_build_object('count', 1,
    'from', $e$       AND NOT cognition_private.reading_barred_v1(caller, h.id)
$e$,
    'to', $e$       AND NOT EXISTS (SELECT 1 FROM cognition_private.barred_set_v1(caller) x WHERE x.kind = 'READING' AND x.id = h.id)   -- ISR-01 (0259, B-1)
$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. DEC-16: RETRIEVAL, ITS OWN RESPONSIBILITY
-- ---------------------------------------------------------------------------------------------------------------------
ALTER TABLE cognition_private.activation_modes DROP CONSTRAINT cognition_activation_modes_responsibility_check,
  ADD CONSTRAINT cognition_activation_modes_responsibility_check CHECK (responsibility IN (
      'INTERPRETATION', 'RECONCILIATION', 'CONSOLIDATION', 'STEWARDSHIP', 'READING_FORMATION', 'PICTURE', 'INITIATIVE', 'RETRIEVAL'));
ALTER TABLE cognition_private.activation_hold_policy DROP CONSTRAINT cognition_activation_hold_policy_responsibility_check,
  ADD CONSTRAINT cognition_activation_hold_policy_responsibility_check CHECK (responsibility IN (
      'INTERPRETATION', 'RECONCILIATION', 'CONSOLIDATION', 'STEWARDSHIP', 'READING_FORMATION', 'PICTURE', 'INITIATIVE', 'RETRIEVAL'));
ALTER TABLE cognition_private.knowledge_index_leases DROP CONSTRAINT cognition_knowledge_index_leases_responsibility_check,
  ADD CONSTRAINT cognition_knowledge_index_leases_responsibility_check CHECK (responsibility IN (
      'INTERPRETATION', 'RECONCILIATION', 'CONSOLIDATION', 'STEWARDSHIP', 'READING_FORMATION', 'PICTURE', 'INITIATIVE', 'RETRIEVAL'));
-- The policy at the same conservative default as the seven (0241): three failures within one hour, operator-set.
INSERT INTO cognition_private.activation_hold_policy (responsibility, failure_threshold, window_seconds, reason)
VALUES ('RETRIEVAL', 3, 3600, 'CONSERVATIVE_DEFAULT');
-- The automatic hold (0241) evaluates RETRIEVAL's failures as it does the seven's.
DROP TRIGGER cognition_decision_records_hold_on_repeated_failure ON cognition_private.decision_records;
CREATE TRIGGER cognition_decision_records_hold_on_repeated_failure AFTER INSERT ON cognition_private.decision_records
    FOR EACH ROW
    WHEN (NEW.outcome = 'FAILED_OWED' AND NEW.mode IN ('SHADOW', 'ACTIVE') AND NEW.responsibility IN (
          'INTERPRETATION', 'RECONCILIATION', 'CONSOLIDATION', 'STEWARDSHIP', 'READING_FORMATION', 'PICTURE', 'INITIATIVE', 'RETRIEVAL'))
    EXECUTE FUNCTION cognition_private.decision_hold_on_failure_v1();

-- 5-1. The one consumer's responsibility (0251's one place): RETRIEVAL. The consumer, the claim and the API read it from here.
SELECT pg_temp.isr01_0259_edit('cognition_private.reply_retrieval_responsibility_v1()', jsonb_build_array(
  jsonb_build_object('count', 1, 'from', $e$ SELECT 'INTERPRETATION'::text $e$,
    'to', $e$ SELECT 'RETRIEVAL'::text /* ISR-01 (0259, DEC-16): retrieval is its own responsibility */ $e$)));

-- 5-2. The failure recorder and the owed-work reader (0241) accept RETRIEVAL.
SELECT pg_temp.isr01_0259_edit('public.server_record_cognitive_failure_v1(uuid,jsonb)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$v_resp NOT IN ('INTERPRETATION', 'RECONCILIATION', 'CONSOLIDATION', 'STEWARDSHIP', 'READING_FORMATION', 'PICTURE', 'INITIATIVE')$e$,
    'to', $e$v_resp NOT IN ('INTERPRETATION', 'RECONCILIATION', 'CONSOLIDATION', 'STEWARDSHIP', 'READING_FORMATION', 'PICTURE', 'INITIATIVE',
                                    'RETRIEVAL')   -- ISR-01 (0259, DEC-16)$e$)));
SELECT pg_temp.isr01_0259_edit('public.server_owed_cognitive_work_v1(uuid,text,integer)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$       'STEWARDSHIP', 'READING_FORMATION', 'PICTURE', 'INITIATIVE') THEN$e$,
    'to', $e$       'STEWARDSHIP', 'READING_FORMATION', 'PICTURE', 'INITIATIVE', 'RETRIEVAL') THEN   -- ISR-01 (0259, DEC-16)$e$)));

-- 5-3. HELD retrieval writes nothing (DEC-10 as DEC-16 applies it): no EVIDENCE_OWED record for RETRIEVAL - a read is never
--      re-done later and the index work is derivable, so nothing is owed (and a record nobody settles would be kept forever
--      by 0252's retention rule).
SELECT pg_temp.isr01_0259_edit('cognition_private.record_held_evidence_owed_v1()', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$   WHERE m.user_id = NEW.user_id AND m.mode = 'HELD'
   ORDER BY m.responsibility;$e$,
    'to', $e$   WHERE m.user_id = NEW.user_id AND m.mode = 'HELD'
     AND m.responsibility <> 'RETRIEVAL'   -- ISR-01 (0259, DEC-16): a held retrieval owes nothing
   ORDER BY m.responsibility;$e$)));
DROP FUNCTION pg_temp.isr01_0259_edit(regprocedure, jsonb);

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. PRIVILEGES: the relations belong to no application role
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  fn text;
BEGIN
  FOREACH fn IN ARRAY ARRAY['cognition_private.owner_deletion_closure_v1(uuid)', 'cognition_private.barred_subjects_v1(uuid)',
      'cognition_private.barred_set_v1(uuid)', 'cognition_private.knowledge_item_bar_kind_v1(text)',
      'cognition_private.knowledge_item_bar_id_v1(text,uuid,uuid)', 'cognition_private.unbarred_knowledge_items_v1(uuid)',
      'cognition_private.knowledge_lineage_v1(uuid)', 'cognition_private.paused_lineage_items_v1(uuid)'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
  END LOOP;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 7. DEPLOY GUARD
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  v_src text;
  v_fn text;
BEGIN
  -- The relations stay inlinable (LANGUAGE sql, not VOLATILE, no SET, not SECURITY DEFINER, not STRICT): otherwise every
  -- reader would scan them per row again.
  IF EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid IN ('cognition_private.owner_deletion_closure_v1(uuid)'::regprocedure,
                 'cognition_private.barred_subjects_v1(uuid)'::regprocedure, 'cognition_private.barred_set_v1(uuid)'::regprocedure,
                 'cognition_private.knowledge_item_bar_kind_v1(text)'::regprocedure, 'cognition_private.knowledge_item_bar_id_v1(text,uuid,uuid)'::regprocedure,
                 'cognition_private.unbarred_knowledge_items_v1(uuid)'::regprocedure, 'cognition_private.knowledge_lineage_v1(uuid)'::regprocedure,
                 'cognition_private.paused_lineage_items_v1(uuid)'::regprocedure)
               AND (p.prosecdef OR p.proconfig IS NOT NULL OR p.provolatile = 'v' OR p.proisstrict
                    OR p.prolang <> (SELECT l.oid FROM pg_language l WHERE l.lanname = 'sql'))) THEN
    RAISE EXCEPTION 'ISR-01 0259: a bar relation is not inlinable';
  END IF;
  -- Every earlier bar reason is a branch of the one relation: the marks (0235), the owner-deletion closure (0247), a
  -- conversation's Readings (0236), the derived Readings (0249, its marked line kept verbatim), an excluded sensitive
  -- inference (0255, its marked comment kept verbatim).
  v_src := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.barred_set_v1(uuid)'::regprocedure);
  IF strpos(v_src, 'cognition_private.readings_resting_on_barred_memories_v1(p_user_id)) r(id) UNION ALL -- ISR-01 0249 DEC-11: derived Readings') = 0
     OR strpos((SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.readings_resting_on_barred_memories_v1(uuid)'::regprocedure), 'THEN substr(e, 8)::uuid END') = 0
     OR strpos(v_src, '''CONVERSATION_SESSION:'' || m.subject_id::text') = 0 OR strpos(v_src, 'cognition_private.barred_subjects_v1(p_user_id)') = 0
     OR strpos((SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.barred_subjects_v1(uuid)'::regprocedure), 'cognition_private.suppression_marks m') = 0
     OR strpos((SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.barred_subjects_v1(uuid)'::regprocedure), 'cognition_private.owner_deletion_closure_v1(p_user_id)') = 0
     OR strpos((SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.owner_deletion_closure_v1(uuid)'::regprocedure), 'r.origin = ''OWNER_DELETION''') = 0
     -- 0255 (B-4): an excluded Reading is barred (its marked comment kept), an excluded name's topic-name item too, and 0255's
     -- own line in the current-names relation (not edited here) is still in place.
     OR strpos(v_src, 'FROM cognition_private.sensitive_inference_exclusions x WHERE x.user_id = p_user_id AND x.subject_kind = ''READING'' UNION ALL -- ISR-01 0255 B-4: a sensitive inference not stated') = 0
     OR strpos((SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.unbarred_knowledge_items_v1(uuid)'::regprocedure), 'x.subject_kind = ''THREAD_NAME''') = 0
     OR strpos((SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.knowledge_item_barred_v1(uuid,text,uuid,uuid)'::regprocedure), 'sensitive_inference_excluded_v1(p_user_id, ''THREAD_NAME'', p_item_id)') = 0
     OR strpos((SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.current_thread_names_v1()'::regprocedure), 'ISR-01 0255 B-4') = 0
     -- 0256 (DEC-14 K5): a kept topic / Memory is barred while its run is open (the marked comment kept verbatim).
     OR strpos((SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.owner_deletion_closure_v1(uuid)'::regprocedure),
               '-- ISR-01 (0256) DEC-14 (K5): a kept topic / Memory, until the run has detached its deleted origin.') = 0
     OR strpos((SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.owner_deletion_closure_v1(uuid)'::regprocedure),
               's.kind = k.kind || ''_KEPT''') = 0
     -- the reply's topic names: bar-aware, 0253's line kept
     OR strpos((SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'qandeel_reply_intent_private.topic_names_v1(uuid)'::regprocedure),
               'barred_set_v1(p_user_id) b WHERE b.kind = ''THREAD'' AND b.id = t.id)) th') = 0
     OR strpos((SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'qandeel_reply_intent_private.topic_names_v1(uuid)'::regprocedure),
               'cognition_private.thread_in_force_v1(p_user_id, th.id, NULL, NULL);   -- ISR-01 (0253): topics in force only') = 0 THEN
    RAISE EXCEPTION 'ISR-01 0259: the one relation lost a bar reason';
  END IF;
  -- Every per-item function is defined in terms of the relation; no reader of 0259's list still bars per item.
  FOR v_fn IN SELECT unnest(ARRAY['cognition_private.in_deletion_closure_v1(uuid,text,uuid)', 'cognition_private.subject_barred_v1(uuid,text,uuid)',
      'cognition_private.reading_barred_v1(uuid,uuid)', 'cognition_private.barred_ids_v1(uuid,text)', 'cognition_private.knowledge_item_barred_v1(uuid,text,uuid,uuid)',
      'cognition_private.knowledge_item_lineage_v1(uuid,text,uuid)', 'cognition_private.knowledge_item_paused_lineage_v1(uuid,text,uuid)',
      'public.server_unified_retrieval_v1(uuid,text,text[],real[],text,integer,text[],uuid,uuid,timestamp with time zone,integer)',
      'public.server_read_knowledge_embedding_work_v1(uuid,text,text,integer,integer)', 'public.server_cognition_read_filter_v1(uuid,text,uuid[])',
      'public.server_cognition_suppression_filter_v1(uuid,text,uuid[])', 'public.get_my_thread_knowledge_v2(uuid,integer,integer,text)']) LOOP
    -- (the topic page's one single-item check of its own topic stays per item: one id, one probe)
    v_src := replace((SELECT p.prosrc FROM pg_proc p WHERE p.oid = v_fn::regprocedure),
                     'IF cognition_private.subject_barred_v1(caller, ''THREAD'', v_thread.id) THEN', '');
    IF strpos(v_src, 'ISR-01 (0259, B-1)') = 0 OR v_src ~ 'knowledge_item_barred_v1\(|reading_barred_v1\(|subject_barred_v1\(|knowledge_item_paused_lineage_v1\(' THEN
      RAISE EXCEPTION 'ISR-01 0259: % is not set-based', v_fn;
    END IF;
  END LOOP;
  -- The earlier edits of the readers 0259 edits are still in place (0251's stage kinds; 0253's current names; 0236's fences).
  v_src := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'public.server_read_knowledge_embedding_work_v1(uuid,text,text,integer,integer)'::regprocedure);
  IF strpos(v_src, 'AND i.item_kind = ANY (cognition_private.knowledge_index_stage_kinds_v1())') = 0
     OR strpos(v_src, 'NOT IN (''SHADOW'', ''ACTIVE'') THEN RETURN; END IF;') = 0
     OR strpos(v_src, 'IF cognition_private.evidence_fence_v1(p_user_id, ''{}''::uuid[], ''{}''::uuid[], ''[]''::jsonb, false) <> ''PROCEED'' THEN RETURN; END IF;') = 0 THEN
    RAISE EXCEPTION 'ISR-01 0259: the work reader lost an earlier line';
  END IF;
  v_src := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'public.server_unified_retrieval_v1(uuid,text,text[],real[],text,integer,text[],uuid,uuid,timestamp with time zone,integer)'::regprocedure);
  IF strpos(v_src, 'IF NOT cognition_private.knowledge_usable_for_v1(p_user_id) THEN RETURN; END IF;') = 0
     OR strpos(v_src, 'IF v_mode NOT IN (''SHADOW'', ''ACTIVE'') THEN RETURN; END IF;') = 0 THEN
    RAISE EXCEPTION 'ISR-01 0259: the search lost its mode check or its consent read fence';
  END IF;
  v_src := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'public.get_my_thread_knowledge_v2(uuid,integer,integer,text)'::regprocedure);
  IF strpos(v_src, 'current_thread_names_v1()') = 0 OR strpos(v_src, 'ISR-01 (0236)') = 0
     OR strpos(v_src, 'IF cognition_private.subject_barred_v1(caller, ''THREAD'', v_thread.id) THEN') = 0 THEN
    RAISE EXCEPTION 'ISR-01 0259: the topic page lost an earlier edit';
  END IF;
  IF (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'public.server_cognition_read_filter_v1(uuid,text,uuid[])'::regprocedure)
       NOT LIKE '%NOT cognition_private.knowledge_usable_v1(cognition_private.state_of_v1(v_head)) THEN RETURN; END IF;%' THEN
    RAISE EXCEPTION 'ISR-01 0259: the read filter lost its consent check';
  END IF;
  -- DEC-16: RETRIEVAL declared everywhere the seven are, and the consumer acts for it.
  IF (SELECT cognition_private.reply_retrieval_responsibility_v1()) <> 'RETRIEVAL'
     OR NOT EXISTS (SELECT 1 FROM cognition_private.activation_hold_policy WHERE responsibility = 'RETRIEVAL')
     OR (SELECT count(*) FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgenabled = 'O'
           AND t.tgrelid = 'cognition_private.decision_records'::regclass
           AND t.tgfoid = 'cognition_private.decision_hold_on_failure_v1()'::regprocedure
           AND pg_get_triggerdef(t.oid) LIKE '%''RETRIEVAL''%') <> 1
     OR (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.record_held_evidence_owed_v1()'::regprocedure) NOT LIKE '%ISR-01 (0259, DEC-16)%' THEN
    RAISE EXCEPTION 'ISR-01 0259: RETRIEVAL is not declared as a responsibility';
  END IF;
  -- 0252's legacy-stop map is untouched: RETRIEVAL replaces no present writer.
  IF cognition_private.legacy_writer_responsibility_v1('cognition_private.knowledge_embeddings') IS NOT NULL THEN
    RAISE EXCEPTION 'ISR-01 0259: the legacy-stop map names the index';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_proc p
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND p.pronamespace = 'cognition_private'::regnamespace
                AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR-01 0259: an application role executes a cognition_private internal';
  END IF;
END$$;
