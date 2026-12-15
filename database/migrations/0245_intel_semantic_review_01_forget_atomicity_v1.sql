-- =====================================================================================================================
-- 0245 — INTEL-SEMANTIC-REVIEW-01 (ISR-01), ARC 1 stage 1 completion, DEC-11 / DEC-04 / DEC-12: the person's Memory FORGET
--        and its suppression are ONE transaction on every path; the historical FORGET tombstones get their governed erasure.
--
-- Authority: the Product Owner's Stage 1 Completion Decisions (2026-12-15, docs/e2e/intel-semantic-review-01/
-- QANDEEL_INTEL_SEMANTIC_REVIEW_01_STAGE1_COMPLETION_DECISIONS_v1.md):
--   DEC-11 "The proposed exception is NOT approved. No gap is accepted between confirming a deletion and preventing use on
--          every path. Solve the lock and transaction ordering so there is no deadlock ... Waiting for the next
--          erasure-worker cycle is not acceptable."
--   DEC-04 "Immediate prevention of use must never rely on [the erasure worker's] periodic cycle."
--   DEC-12 "The actual deletion of the content of Memories the person asked to forget is approved. Dry run first."
-- and the ISR-01 Phase C implementation contract v1 §4.4 / §4.6 step 1 ("in the same transaction"), the approval annex v1
-- §4 (nothing barred returns by late work, a retry, a restart or a rollback).
--
-- WHAT 0244 DID AND WHY IT IS SUPERSEDED. 0244 recorded the 0235 suppression of a Memory FORGET one round trip AFTER the
-- delete's commit (server_record_person_deletions_v1, three API attempts, then the erasure worker's sweep through
-- server_pending_person_deletions_v1); a FORGET the capture recognised bound only at the next sweep. That gap is rejected
-- (DEC-11). This migration binds the suppression INSIDE the deleting transaction on every path and retires 0244's
-- after-commit entry points (supersession: no parallel path remains).
--
-- 1. THE BINDING (every path). A DEFERRED constraint trigger on each of the two deletion records -
--      public.memory_control_commands     kind FORGET, outcome FORGOTTEN (the typed and the spoken FORGET:
--                                         server_finalize_memory_control_turn_v2, 0152 / 0186);
--      public.background_memory_commands  kind FORGET (the capture's recognised "forget that": complete_post_response_
--                                         personal_capture_v6 -> v4, 0228 / 0186 / 0223; and v3 / v4 called directly)
--    - issues the 0235 command server_suppress_cognitive_subjects_v1(person, <the deletion row's id>, 'MEMORY', [target]) at
--    the COMMIT of the transaction that wrote the row, after every other statement of it. The command id is the deletion
--    row's id (0244's rule), so a repeat is 0235's replay, never a second act. The mark's AFTER INSERT trigger (0237) opens
--    the OWNER_DELETION erasure run in the same transaction. Either the delete, its mark, the epoch advance and the erasure
--    run commit together, or nothing does: there is no instant at which the deletion is confirmed and its use not prevented.
--    It sits on the deletion records themselves, so ANY writer of a FORGET (a future one included) is bound the same way.
--    It runs last so the FORGET transaction's own fenced writes (a capture that forgets one fact and records another)
--    still meet the epoch they began with; the advance then discards every analysis still in flight (0236, conservative).
-- 2. THE LOCK ORDER (0236's rule: the person's lock FIRST, nothing before it). The two runtime FORGET entry points take the
--    person's lock EXCLUSIVE before anything else - before the source turn, the execution row, the Memory equivalence lock,
--    the Memory rows, the Session and World Semantic Clocks:
--      server_finalize_memory_control_turn_v2  when the outcome asked is FORGOTTEN;
--      complete_post_response_personal_capture_v6  when it carries Memories to forget.
--    The commit-time binding then finds the lock already held (re-entrant). A path that did not take it first (a direct
--    v3 / v4 call, not a runtime path) takes it at commit, bounded (below): it can fail whole, never bind half.
-- 3. NO DEADLOCK: BOUNDED WAITS AND A WHOLE RETRY. A writer reaches its fence (shared person lock) holding the rows it
--    locked before (0236: the Session clock, the World clock, its execution, the Memory equivalence lock); a FORGET holding
--    the exclusive lock may need one of them. Instead of rewriting every writer, the FORGET never holds-and-waits for long:
--    after the person's lock every lock wait of the FORGET is bounded by cognition_private.deletion_lock_wait_v1() (200 ms,
--    well below PostgreSQL's deadlock_timeout of 1 s), and the runtime entry points run their body as a SUBTRANSACTION
--    that is retried WHOLE on lock_not_available / deadlock_detected (cognition_private.deletion_attempts_v1(), growing
--    back-off): the attempt's locks, its writes and its queued commit-time binding are all rolled back, the writer that was
--    waiting for the person's lock proceeds, and the FORGET runs again from the beginning. A cycle is therefore always
--    broken by the FORGET's own back-off before the deadlock detector could abort anyone; when the attempts are exhausted
--    the FORGET fails whole (55P03) and nothing of it is confirmed. Every other outcome of the two functions behaves exactly
--    as before (one attempt, unbounded waits, the same errors).
--    Mechanically the live bodies are kept byte-identical in two internal CORE functions (each a counted copy of the live
--    definition plus one marked line), and v2 / v6 become the retrying wrappers with the same signatures and grants.
-- 4. RETIREMENT OF 0244's AFTER-COMMIT PATH. The FORGETs committed under 0244 and not yet suppressed are bound now, once,
--    by the same command; server_record_person_deletions_v1 and server_pending_person_deletions_v1 are dropped (the API's
--    retry and the worker's sweep are removed with them). cognition_private.pending_person_deletions_v1 stays as an
--    integrity reader (it must always be empty). The erasure worker still erases afterwards, automatically (DEC-04).
-- 5. DEC-12, THE HISTORICAL TOMBSTONES (operator only, never run by this migration). cognition_private.
--    operator_bind_historical_forget_tombstones_v1(p_execute, p_limit) issues the same 0235 command for every FORGET
--    committed BEFORE 0244's install instant whose target has no mark - after an integrity check per tombstone (the target
--    exists, is the person's, and is DELETED; anything else is reported, never bound) - and the 0237 erasure erases each
--    Memory's closure through the existing governed gate. p_execute false is a dry run (aggregates only). The read-only
--    dry run that runs on a database WITHOUT 0235+ objects is database/isr-01-dec12-forget-tombstones.mjs. The Product
--    Owner sees the dry run's result before any execution on original data.
-- No user-facing copy, no provider, no reply, no queue order, permit or latency rule changes.
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- 0. PRE-GUARD
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regprocedure('public.server_record_person_deletions_v1(uuid,uuid)') IS NULL
     OR to_regprocedure('public.server_pending_person_deletions_v1(integer)') IS NULL
     OR to_regprocedure('cognition_private.pending_person_deletions_v1(uuid,uuid)') IS NULL
     OR to_regprocedure('cognition_private.person_commands_installed_at_v1()') IS NULL
     OR to_regprocedure('cognition_private.lock_person_v1(uuid,boolean)') IS NULL
     OR to_regprocedure('cognition_private.person_lock_key_v1(uuid)') IS NULL
     OR to_regprocedure('public.server_suppress_cognitive_subjects_v1(uuid,uuid,text,uuid[])') IS NULL THEN
    RAISE EXCEPTION 'ISR-01 0245: 0235 / 0236 / 0244 must be applied first';
  END IF;
  IF to_regproc('public.server_finalize_memory_control_turn_core_v2') IS NOT NULL
     OR to_regproc('public.complete_post_response_personal_capture_core_v6') IS NOT NULL THEN
    RAISE EXCEPTION 'ISR-01 0245: already applied';
  END IF;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE BOUNDS AND THE PERSON'S DELETION LOCK
-- ---------------------------------------------------------------------------------------------------------------------
-- The longest single lock wait of a FORGET once it may hold the person's lock (below deadlock_timeout, 1 s).
CREATE FUNCTION cognition_private.deletion_lock_wait_v1() RETURNS text
LANGUAGE sql STABLE SET search_path = '' AS $$ SELECT '200ms'::text $$;
-- Whole attempts of a runtime FORGET before it fails whole (55P03); the back-off grows 20 ms per attempt up to 250 ms.
CREATE FUNCTION cognition_private.deletion_attempts_v1() RETURNS integer
LANGUAGE sql STABLE SET search_path = '' AS $$ SELECT 40 $$;

-- The person's lock for a deletion, FIRST in its transaction: every later lock wait of the transaction is bounded, then the
-- advisory lock EXCLUSIVE (queued at most that bound - never tried in a sleeping loop: the caller holds nothing yet and a
-- whole retry replaces the long wait), then the head row FOR UPDATE (0235 / 0236's lock_person_v1, re-entrant: it finds
-- the advisory lock held). Re-entrant itself. NULL person: nothing (the caller refuses on its own terms).
CREATE FUNCTION cognition_private.begin_person_deletion_v1(p_user_id uuid) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF p_user_id IS NULL THEN RETURN; END IF;
  PERFORM pg_catalog.set_config('lock_timeout', cognition_private.deletion_lock_wait_v1(), true);
  PERFORM pg_catalog.pg_advisory_xact_lock(cognition_private.person_lock_key_v1(p_user_id));
  PERFORM cognition_private.lock_person_v1(p_user_id, true);
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. THE BINDING: the 0235 command at the commit of the deleting transaction, on every path
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION cognition_private.bind_person_deletion_v1() RETURNS trigger
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_outcome text;
BEGIN
  -- Re-entrant for the runtime paths (they took the person's lock first); bounded for any other path.
  PERFORM cognition_private.begin_person_deletion_v1(NEW.user_id);
  SELECT s.outcome INTO v_outcome
    FROM public.server_suppress_cognitive_subjects_v1(NEW.user_id, NEW.id, 'MEMORY', ARRAY[NEW.target_memory_id]) s;
  -- Never a confirmed deletion without its mark: anything but these two aborts the whole deleting transaction.
  IF v_outcome IS NULL OR v_outcome NOT IN ('SUPPRESSED', 'NOTHING_TO_SUPPRESS') THEN
    RAISE EXCEPTION 'COGNITION_PERSON_DELETION_NOT_BOUND' USING ERRCODE = '55000', DETAIL = coalesce(v_outcome, 'NO_OUTCOME');
  END IF;
  RETURN NULL;
END$$;

CREATE CONSTRAINT TRIGGER memory_control_commands_cognition_forget_binds
  AFTER INSERT ON public.memory_control_commands DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW WHEN (NEW.kind = 'FORGET' AND NEW.outcome = 'FORGOTTEN' AND NEW.target_memory_id IS NOT NULL)
  EXECUTE FUNCTION cognition_private.bind_person_deletion_v1();
CREATE CONSTRAINT TRIGGER background_memory_commands_cognition_forget_binds
  AFTER INSERT ON public.background_memory_commands DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW WHEN (NEW.kind = 'FORGET' AND NEW.target_memory_id IS NOT NULL)
  EXECUTE FUNCTION cognition_private.bind_person_deletion_v1();

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. THE CORES (counted copies of the live bodies, one marked line each) AND THE RETRYING ENTRY POINTS
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  v_def text;
  v_out text;
  v_n integer;
  v_md5 text;
  edit record;
BEGIN
  FOR edit IN SELECT * FROM (VALUES
      ('public.server_finalize_memory_control_turn_v2'::text,
       'CREATE OR REPLACE FUNCTION public.server_finalize_memory_control_turn_v2(',
       'CREATE FUNCTION public.server_finalize_memory_control_turn_core_v2(',
       E'  -- Lock order: the source turn first, then the answered command, then the owner lock, then the Memory rows.\n',
       E'  IF p_outcome = ''FORGOTTEN'' THEN PERFORM cognition_private.begin_person_deletion_v1(p_user_id); END IF; -- ISR-01 0245 DEC-11: the person''s lock FIRST\n'
       || E'  -- Lock order: the source turn first, then the answered command, then the owner lock, then the Memory rows.\n'),
      ('public.complete_post_response_personal_capture_v6'::text,
       'CREATE OR REPLACE FUNCTION public.complete_post_response_personal_capture_v6(',
       'CREATE FUNCTION public.complete_post_response_personal_capture_core_v6(',
       E'  IF NOT public.post_response_owner_fence_v1(p_execution_id, p_attempt, ''UNDERSTANDING_CAPTURE_PROVIDER'') THEN RETURN ''NO_OP''; END IF;\n',
       E'  IF coalesce(cardinality(p_forget_memory_ids), 0) > 0 THEN PERFORM cognition_private.begin_person_deletion_v1((SELECT e.user_id FROM public.post_response_intelligence_executions e WHERE e.id = p_execution_id)); END IF; -- ISR-01 0245 DEC-11: the person''s lock FIRST\n'
       || E'  IF NOT public.post_response_owner_fence_v1(p_execution_id, p_attempt, ''UNDERSTANDING_CAPTURE_PROVIDER'') THEN RETURN ''NO_OP''; END IF;\n')
    ) AS e(fn, old_header, new_header, anchor, replacement) LOOP
    SELECT pg_catalog.pg_get_functiondef(p.oid), md5(replace(p.prosrc, E'\r', '')) INTO v_def, v_md5
      FROM pg_catalog.pg_proc p WHERE p.oid = to_regproc(edit.fn);
    v_def := replace(v_def, E'\r', '');
    -- Each substitution is counted: exactly one occurrence, or nothing is created.
    v_n := (length(v_def) - length(replace(v_def, edit.old_header, ''))) / length(edit.old_header);
    IF v_n <> 1 THEN RAISE EXCEPTION 'ISR-01 0245: % header found % times', edit.fn, v_n; END IF;
    v_n := (length(v_def) - length(replace(v_def, edit.anchor, ''))) / length(edit.anchor);
    IF v_n <> 1 THEN RAISE EXCEPTION 'ISR-01 0245: % anchor found % times', edit.fn, v_n; END IF;
    v_out := replace(replace(v_def, edit.old_header, edit.new_header), edit.anchor, edit.replacement);
    EXECUTE v_out;
    -- Byte-identical to the live body except the one marked line.
    IF (SELECT md5(array_to_string(ARRAY(SELECT l FROM unnest(string_to_array(replace(p.prosrc, E'\r', ''), E'\n')) WITH ORDINALITY u(l, o)
                                          WHERE l NOT LIKE '%-- ISR-01 0245 DEC-11:%' ORDER BY o), E'\n'))
          FROM pg_catalog.pg_proc p WHERE p.oid = to_regproc(substring(edit.new_header FROM 'FUNCTION ([a-z0-9_.]+)\('))) IS DISTINCT FROM v_md5 THEN
      RAISE EXCEPTION 'ISR-01 0245: the core of % is not the live body plus one marked line', edit.fn;
    END IF;
  END LOOP;
END$$;

-- The typed and the spoken FORGET (and every other Memory control outcome) - same signature, same grants. A FORGOTTEN
-- outcome is retried whole on a bounded lock wait or a deadlock refusal; every other outcome runs once, as before.
CREATE OR REPLACE FUNCTION public.server_finalize_memory_control_turn_v2(
  p_session_id uuid, p_user_id uuid, p_source_turn_id uuid, p_assistant_turn_id uuid,
  p_kind text, p_outcome text,
  p_target_memory_id uuid, p_new_memory_id uuid,
  p_type text, p_content text, p_confidence double precision, p_importance double precision, p_expires_at timestamptz,
  p_candidate_memory_ids uuid[], p_answers_command_id uuid,
  p_subject text, p_equivalent_memory_id uuid,
  p_reply text, p_reply_if_changed text, p_reply_if_existing text,
  p_event_id uuid, p_correlation_id uuid DEFAULT NULL, p_orchestration_id uuid DEFAULT NULL
) RETURNS TABLE(outcome text, user_turn jsonb, assistant_turn jsonb)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_wait text := pg_catalog.current_setting('lock_timeout');
  v_attempt integer := 0;
  v_found boolean := false;
  r record;
BEGIN
  LOOP
    v_attempt := v_attempt + 1;
    BEGIN
      SELECT c.outcome, c.user_turn, c.assistant_turn INTO r
        FROM public.server_finalize_memory_control_turn_core_v2(p_session_id, p_user_id, p_source_turn_id, p_assistant_turn_id,
          p_kind, p_outcome, p_target_memory_id, p_new_memory_id, p_type, p_content, p_confidence, p_importance, p_expires_at,
          p_candidate_memory_ids, p_answers_command_id, p_subject, p_equivalent_memory_id, p_reply, p_reply_if_changed,
          p_reply_if_existing, p_event_id, p_correlation_id, p_orchestration_id) c;
      v_found := FOUND;
      EXIT;
    EXCEPTION WHEN lock_not_available OR deadlock_detected THEN
      IF p_outcome IS DISTINCT FROM 'FORGOTTEN' OR v_attempt >= cognition_private.deletion_attempts_v1() THEN RAISE; END IF;
      PERFORM pg_catalog.pg_sleep(LEAST(0.02 * v_attempt, 0.25));
    END;
  END LOOP;
  PERFORM pg_catalog.set_config('lock_timeout', v_wait, true);
  IF v_found THEN RETURN QUERY SELECT r.outcome, r.user_turn, r.assistant_turn; END IF;
END$$;

-- The capture (the runtime's one capture path) - same signature, same grants. A capture carrying Memories to forget is
-- retried whole on a bounded lock wait or a deadlock refusal; every other capture runs once, as before.
CREATE OR REPLACE FUNCTION public.complete_post_response_personal_capture_v6(p_execution_id uuid, p_memory_ids uuid[], p_types text[],
  p_contents text[], p_importances double precision[], p_expires_at timestamp with time zone[], p_slots text[], p_temporals text[],
  p_subjects text[], p_person_names text[], p_person_relations text[], p_index_memory_ids uuid[], p_index_slots text[],
  p_index_temporals text[], p_term_memory_ids uuid[], p_terms text[], p_reaffirmed_memory_ids uuid[], p_ended_memory_ids uuid[],
  p_forget_memory_ids uuid[], p_correct_memory_ids uuid[], p_correct_new_ids uuid[], p_correct_types text[], p_correct_contents text[],
  p_correct_importances double precision[], p_correct_slots text[], p_correct_temporals text[], p_correct_person_names text[],
  p_correct_person_relations text[], p_confirmed_memory_ids uuid[], p_attempt integer)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_wait text := pg_catalog.current_setting('lock_timeout');
  v_attempt integer := 0;
  v_result text;
BEGIN
  LOOP
    v_attempt := v_attempt + 1;
    BEGIN
      v_result := public.complete_post_response_personal_capture_core_v6(p_execution_id, p_memory_ids, p_types, p_contents,
        p_importances, p_expires_at, p_slots, p_temporals, p_subjects, p_person_names, p_person_relations, p_index_memory_ids,
        p_index_slots, p_index_temporals, p_term_memory_ids, p_terms, p_reaffirmed_memory_ids, p_ended_memory_ids,
        p_forget_memory_ids, p_correct_memory_ids, p_correct_new_ids, p_correct_types, p_correct_contents, p_correct_importances,
        p_correct_slots, p_correct_temporals, p_correct_person_names, p_correct_person_relations, p_confirmed_memory_ids, p_attempt);
      EXIT;
    EXCEPTION WHEN lock_not_available OR deadlock_detected THEN
      IF coalesce(cardinality(p_forget_memory_ids), 0) = 0 OR v_attempt >= cognition_private.deletion_attempts_v1() THEN RAISE; END IF;
      PERFORM pg_catalog.pg_sleep(LEAST(0.02 * v_attempt, 0.25));
    END;
  END LOOP;
  PERFORM pg_catalog.set_config('lock_timeout', v_wait, true);
  RETURN v_result;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3b. DERIVED KNOWLEDGE AT ONCE: a Reading resting only on forgotten Memories is barred from the FORGET's commit
-- ---------------------------------------------------------------------------------------------------------------------
-- Until 0245 a Reading whose support was a forgotten Memory stayed readable until the erasure worker's cycle judged it
-- (0237's multi-source rule) - immediate prevention relied on the cycle (DEC-04 forbids it). The read and write fences now
-- apply the SAME rule at once: a Reading citing a barred Memory (supporting or contradicting) is barred unless support
-- remains - a supporting evidence Memory outside the barred Memories' deletion closure (0237's: whole chains, recorded
-- equivalents, covered compounds, to a fixpoint) and not barred, or a binding to a topic that is not barred. A Reading the
-- erasure keeps is therefore never hidden; one it erases is never used in between.
CREATE FUNCTION cognition_private.memory_deletion_closure_v1(p_user uuid, p_ids uuid[]) RETURNS uuid[]
LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE
  v_mem uuid[] := coalesce(p_ids, '{}'::uuid[]);
  v_prev integer;
BEGIN
  IF cardinality(v_mem) = 0 THEN RETURN v_mem; END IF;
  -- 0237 expand_erasure_v1's OWNER_DELETION loop, verbatim in its unions.
  LOOP
    v_prev := cardinality(v_mem);
    v_mem := cognition_private.memory_chains_v1(p_user, v_mem);
    v_mem := ARRAY(SELECT DISTINCT x FROM unnest(v_mem || ARRAY(
               SELECT d.memory_id FROM public.memory_equivalence_dispositions d WHERE d.user_id = p_user AND d.primary_memory_id = ANY (v_mem)
               UNION SELECT d.primary_memory_id FROM public.memory_equivalence_dispositions d
                WHERE d.user_id = p_user AND d.memory_id = ANY (v_mem) AND d.primary_memory_id IS NOT NULL
               UNION SELECT c.compound_memory_id FROM public.memory_compound_coverages c WHERE c.user_id = p_user AND c.covering_memory_ids && v_mem
               UNION SELECT d.compound_memory_id FROM public.memory_compound_dispositions d WHERE d.user_id = p_user AND d.cause_memory_id = ANY (v_mem))) x);
    EXIT WHEN cardinality(v_mem) <= v_prev;
  END LOOP;
  RETURN v_mem;
END$$;

CREATE FUNCTION cognition_private.readings_resting_on_barred_memories_v1(p_user_id uuid) RETURNS uuid[]
LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE
  v_barred uuid[] := ARRAY(SELECT m.subject_id FROM cognition_private.suppression_marks m WHERE m.user_id = p_user_id AND m.subject_kind = 'MEMORY');
  v_closure uuid[];
  v_links text[];
BEGIN
  IF p_user_id IS NULL OR cardinality(v_barred) = 0 THEN RETURN '{}'::uuid[]; END IF;
  v_closure := v_barred || cognition_private.memory_deletion_closure_v1(p_user_id, v_barred);
  v_links := ARRAY(SELECT 'memory:' || x::text FROM unnest(v_barred) x);
  RETURN ARRAY(
    SELECT h.id FROM public.hypotheses h
     WHERE h.user_id = p_user_id AND (h.supporting_evidence_ids || h.contradicting_evidence_ids) && v_links
       AND NOT EXISTS (SELECT 1 FROM unnest(h.supporting_evidence_ids) e JOIN public.memories m ON m.user_id = p_user_id AND e = 'memory:' || m.id::text
                        WHERE NOT (m.id = ANY (v_closure)) AND NOT cognition_private.subject_barred_v1(p_user_id, 'MEMORY', m.id))
       AND NOT EXISTS (SELECT 1 FROM public.thread_reading_bindings b WHERE b.user_id = p_user_id AND b.hypothesis_id = h.id
                        AND NOT cognition_private.subject_barred_v1(p_user_id, 'THREAD', b.thread_id))
     ORDER BY h.id);
END$$;

-- Two counted edits of 0236's live read-fence primitives (every SQL reader and the write fence go through them).
DO $$
DECLARE
  v_def text;
  v_n integer;
  edit record;
BEGIN
  FOR edit IN SELECT * FROM (VALUES
      ('cognition_private.reading_barred_v1(uuid,uuid)'::text,
       E'                  WHERE h.id = p_hypothesis_id AND h.user_id = p_user_id)\n',
       E'                  WHERE h.id = p_hypothesis_id AND h.user_id = p_user_id)\n'
       || E'      OR p_hypothesis_id = ANY (cognition_private.readings_resting_on_barred_memories_v1(p_user_id)) -- ISR-01 0245 DEC-11: derived Readings\n'),
      ('cognition_private.barred_ids_v1(uuid,text)'::text,
       E'    SELECT m.subject_id AS id FROM cognition_private.suppression_marks m WHERE m.user_id = p_user_id AND m.subject_kind = p_kind\n',
       E'    SELECT r.r AS id FROM unnest(CASE WHEN p_kind = ''READING'' THEN cognition_private.readings_resting_on_barred_memories_v1(p_user_id) ELSE ''{}''::uuid[] END) r(r) UNION ALL -- ISR-01 0245 DEC-11: derived Readings\n'
       || E'    SELECT m.subject_id AS id FROM cognition_private.suppression_marks m WHERE m.user_id = p_user_id AND m.subject_kind = p_kind\n')
    ) AS e(fn, anchor, replacement) LOOP
    v_def := replace(pg_catalog.pg_get_functiondef(edit.fn::regprocedure), E'\r', '');
    v_n := (length(v_def) - length(replace(v_def, edit.anchor, ''))) / length(edit.anchor);
    IF v_n <> 1 THEN RAISE EXCEPTION 'ISR-01 0245: % anchor found % times', edit.fn, v_n; END IF;
    EXECUTE replace(v_def, edit.anchor, edit.replacement);
  END LOOP;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. RETIREMENT OF 0244's AFTER-COMMIT PATH: bind what it left pending, then drop its entry points
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  r record;
  v_outcome text;
BEGIN
  FOR r IN SELECT p.user_id, p.command_id, p.subject_id FROM cognition_private.pending_person_deletions_v1(NULL, NULL) p
            ORDER BY p.recorded_at, p.command_id LOOP
    SELECT s.outcome INTO v_outcome FROM public.server_suppress_cognitive_subjects_v1(r.user_id, r.command_id, 'MEMORY', ARRAY[r.subject_id]) s;
    IF v_outcome NOT IN ('SUPPRESSED', 'NOTHING_TO_SUPPRESS') THEN
      RAISE EXCEPTION 'ISR-01 0245: a pending 0244 deletion could not be bound (%)', v_outcome;
    END IF;
  END LOOP;
END$$;
DROP FUNCTION public.server_record_person_deletions_v1(uuid, uuid);
DROP FUNCTION public.server_pending_person_deletions_v1(integer);

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. DEC-12: THE HISTORICAL FORGET TOMBSTONES (operator only; dry run unless p_execute)
-- ---------------------------------------------------------------------------------------------------------------------
-- The FORGETs committed before 0244's install instant, with the integrity verdict of each. Ids only.
CREATE FUNCTION cognition_private.historical_forget_tombstones_v1()
RETURNS TABLE (user_id uuid, command_id uuid, subject_id uuid, recorded_at timestamptz, verdict text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT d.user_id, d.command_id, d.subject_id, d.recorded_at,
         CASE WHEN m.id IS NULL THEN 'TARGET_MISSING'
              WHEN m.user_id <> d.user_id THEN 'TARGET_OF_ANOTHER_PERSON'
              WHEN m.status <> 'DELETED' THEN 'TARGET_NOT_DELETED'
              WHEN EXISTS (SELECT 1 FROM cognition_private.suppression_marks s
                            WHERE s.user_id = d.user_id AND s.subject_kind = 'MEMORY' AND s.subject_id = d.subject_id) THEN 'ALREADY_BOUND'
              ELSE 'BIND' END
    FROM (SELECT c.user_id, c.id AS command_id, c.target_memory_id AS subject_id, c.created_at AS recorded_at
            FROM public.memory_control_commands c
           WHERE c.kind = 'FORGET' AND c.outcome = 'FORGOTTEN' AND c.target_memory_id IS NOT NULL
             AND c.created_at < cognition_private.person_commands_installed_at_v1()
          UNION ALL
          SELECT b.user_id, b.id, b.target_memory_id, b.created_at
            FROM public.background_memory_commands b
           WHERE b.kind = 'FORGET' AND b.target_memory_id IS NOT NULL
             AND b.created_at < cognition_private.person_commands_installed_at_v1()) d
    LEFT JOIN public.memories m ON m.id = d.subject_id
$$;

-- The operator act. p_execute false: the counts only. p_execute true: for each tombstone judged BIND (oldest first, at
-- most p_limit), the person's own 0235 command under the deletion row's id - the mark binds the fences and opens the
-- OWNER_DELETION erasure run, which the CognitiveErasureWorker then erases through 0237's governed gate (the Memory's
-- whole closure; a Reading with remaining support is kept by 0237's multi-source rule). Each tombstone in its own
-- subtransaction: one that fails is counted, never half-bound. Returns content-free counts.
CREATE FUNCTION cognition_private.operator_bind_historical_forget_tombstones_v1(p_execute boolean, p_limit integer)
RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  r record;
  v_outcome text;
  v_bound integer := 0;
  v_failed integer := 0;
  v_counts jsonb;
BEGIN
  SELECT coalesce(jsonb_object_agg(x.verdict, x.n), '{}'::jsonb) INTO v_counts
    FROM (SELECT t.verdict, count(*) AS n FROM cognition_private.historical_forget_tombstones_v1() t GROUP BY t.verdict) x;
  IF p_execute IS TRUE THEN
    FOR r IN SELECT t.user_id, t.command_id, t.subject_id FROM cognition_private.historical_forget_tombstones_v1() t
              WHERE t.verdict = 'BIND' ORDER BY t.recorded_at, t.command_id
              LIMIT GREATEST(1, LEAST(coalesce(p_limit, 100), 5000)) LOOP
      BEGIN
        SELECT s.outcome INTO v_outcome
          FROM public.server_suppress_cognitive_subjects_v1(r.user_id, r.command_id, 'MEMORY', ARRAY[r.subject_id]) s;
        IF v_outcome = 'SUPPRESSED' THEN v_bound := v_bound + 1;
        ELSIF v_outcome <> 'NOTHING_TO_SUPPRESS' THEN RAISE EXCEPTION 'not bound' USING ERRCODE = '55000';
        END IF;
      EXCEPTION WHEN OTHERS THEN
        v_failed := v_failed + 1;
      END;
    END LOOP;
  END IF;
  RETURN jsonb_build_object('executed', p_execute IS TRUE, 'verdicts', v_counts, 'bound', v_bound, 'failed', v_failed);
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. OWNERSHIP AND GRANTS: the cores and every internal belong to no application role
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  fn text;
BEGIN
  FOREACH fn IN ARRAY ARRAY[
      'cognition_private.deletion_lock_wait_v1()', 'cognition_private.deletion_attempts_v1()',
      'cognition_private.begin_person_deletion_v1(uuid)', 'cognition_private.bind_person_deletion_v1()',
      'cognition_private.historical_forget_tombstones_v1()', 'cognition_private.operator_bind_historical_forget_tombstones_v1(boolean,integer)',
      'cognition_private.memory_deletion_closure_v1(uuid,uuid[])', 'cognition_private.readings_resting_on_barred_memories_v1(uuid)',
      'public.server_finalize_memory_control_turn_core_v2(uuid,uuid,uuid,uuid,text,text,uuid,uuid,text,text,double precision,double precision,timestamp with time zone,uuid[],uuid,text,uuid,text,text,text,uuid,uuid,uuid)',
      'public.complete_post_response_personal_capture_core_v6(uuid,uuid[],text[],text[],double precision[],timestamp with time zone[],text[],text[],text[],text[],text[],uuid[],text[],text[],uuid[],text[],uuid[],uuid[],uuid[],uuid[],uuid[],text[],text[],double precision[],text[],text[],text[],text[],uuid[],integer)'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN EXECUTE format('REVOKE ALL ON FUNCTION %s FROM anon', fn); END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN EXECUTE format('REVOKE ALL ON FUNCTION %s FROM authenticated', fn); END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN EXECUTE format('REVOKE ALL ON FUNCTION %s FROM service_role', fn); END IF;
  END LOOP;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 7. DEPLOY GUARD
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_proc p
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND p.pronamespace = 'cognition_private'::regnamespace
                AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR-01 0245: an application role executes a cognition_private internal';
  END IF;
  IF (SELECT count(*) FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgenabled = 'O' AND t.tgdeferrable AND t.tginitdeferred
        AND t.tgfoid = 'cognition_private.bind_person_deletion_v1()'::regprocedure
        AND t.tgrelid IN ('public.memory_control_commands'::regclass, 'public.background_memory_commands'::regclass)) <> 2 THEN
    RAISE EXCEPTION 'ISR-01 0245: the two deferred bindings are not in place';
  END IF;
  IF NOT has_function_privilege('service_role', 'public.server_finalize_memory_control_turn_v2(uuid,uuid,uuid,uuid,text,text,uuid,uuid,text,text,double precision,double precision,timestamp with time zone,uuid[],uuid,text,uuid,text,text,text,uuid,uuid,uuid)', 'EXECUTE')
     OR NOT has_function_privilege('service_role', 'public.complete_post_response_personal_capture_v6(uuid,uuid[],text[],text[],double precision[],timestamp with time zone[],text[],text[],text[],text[],text[],uuid[],text[],text[],uuid[],text[],uuid[],uuid[],uuid[],uuid[],uuid[],text[],text[],double precision[],text[],text[],text[],text[],uuid[],integer)', 'EXECUTE') THEN
    RAISE EXCEPTION 'ISR-01 0245: the runtime entry points lost their grant';
  END IF;
  IF to_regproc('public.server_record_person_deletions_v1') IS NOT NULL OR to_regproc('public.server_pending_person_deletions_v1') IS NOT NULL
     OR EXISTS (SELECT 1 FROM cognition_private.pending_person_deletions_v1(NULL, NULL)) THEN
    RAISE EXCEPTION 'ISR-01 0245: 0244''s after-commit path is not retired';
  END IF;
  -- Every earlier ISR-01 counted edit is still present (0236's fence and lock, 0237's erasure-run trigger on the marks).
  IF NOT EXISTS (SELECT 1 FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgenabled = 'O' AND t.tgrelid = 'cognition_private.suppression_marks'::regclass
                   AND t.tgname = 'cognition_suppression_marks_record_erasure')
     OR position('pg_try_advisory_xact_lock' IN (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.lock_person_v1(uuid,boolean)'::regprocedure)) = 0
     OR NOT EXISTS (SELECT 1 FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgrelid = 'public.memories'::regclass AND t.tgname = 'memories_cognition_fence')
     OR position('readings_resting_on_barred_memories_v1' IN (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.reading_barred_v1(uuid,uuid)'::regprocedure)) = 0
     OR position('readings_resting_on_barred_memories_v1' IN (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.barred_ids_v1(uuid,text)'::regprocedure)) = 0 THEN
    RAISE EXCEPTION 'ISR-01 0245: an earlier ISR-01 edit is missing';
  END IF;
END$$;
