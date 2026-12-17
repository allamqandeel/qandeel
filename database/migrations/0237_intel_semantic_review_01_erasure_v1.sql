-- =====================================================================================================================
-- 0237 — INTEL-SEMANTIC-REVIEW-01 (ISR-01), ARC 1 stage 1, WP1.0: the governed ERASURE of barred knowledge - erasure on
--        request (a Memory, a Reading, a topic, a conversation) and the 30-day automatic erasure after a withdrawal.
--
-- Authority: the ISR-01 Phase C implementation contract v1 §4.4 (deletion: "erasure, not a status"), §4.5 (governed
-- deletion is the one exception to immutability: the existing gate, no trigger disabled, a content-free record, a
-- resurrection guard), §4.6 (propagation: lineage, regeneration "when support remains", suppression of the supporting
-- units, indexes and embeddings, decision records left dangling) and §4.8; the approval annex v1: OD-1 (use stops at once
-- on withdrawal; AUTOMATIC ERASURE 30 days later unless consent is renewed; immediate erasure on request) and §4 (deleted
-- or barred knowledge cannot be revived by ongoing or late work, a retry, a restart or a rollback).
--
-- 0235 installed the consent heads (with erase_due_at), the suppression marks and the 30-day work list; 0236 the read and
-- write fences (use stops at the command's commit). This migration adds the PHYSICAL erasure that follows them. Nothing in
-- it reads or writes conversation content into a new place: every new column is an id, a code, a count or an instant.
--
-- 1. THE DELETION RECORD (§4.5 step 4): cognition_private.erasure_runs, one content-free row per erasure:
--      OWNER_DELETION    written by an AFTER INSERT trigger on the suppression marks, in the SAME transaction as the
--                        person's command (server_suppress_cognitive_subjects_v1, unchanged), for a mark of kind MEMORY,
--                        READING, THREAD or SESSION. The command still writes only cognition_private rows of the same
--                        person, so 0236's lock order is unchanged.
--      CONSENT_ERASURE   written by the job for a person on 0235's 30-day work list (withdrawn, not renewed, due), keyed
--                        by the withdrawal it erases (withdrawn_at).
--    and cognition_private.erasure_run_subjects, the run's LINEAGE CLOSURE (ids and kinds only), computed once under the
--    person's lock and kept: a partly-done erasure resumes on exactly the same closure, and the closure is the
--    resurrection guard's list.
-- 2. WHAT IS ERASED AND WHAT IS KEPT (§4.4, §4.6):
--      MEMORY    the item's whole version chain (supersedes, both directions: a version cannot exist without the one it
--                supersedes - the FK - and an earlier version holds the deleted fact in other words), the Memories the
--                person's commands recorded as EQUIVALENT to it, the compound Memories it COVERS (their statement holds
--                it), and every row that cites them: attributions, person labels, retrieval terms and profiles, typed
--                confirmations, compound coverages / dispositions, equivalence dispositions, the person's Memory control
--                records naming them (and the records answering those), the background commands, the Replay history
--                (historical_material_events), the Shared-world grants of the Memory (ON DELETE CASCADE). KEPT: the
--                conversation (transcript, units): the units the Memory was formed from are SUPPRESSED instead (§4.6 s.4).
--      READING   the Reading and every row about it: updates, lifecycle transitions, confidence evaluations, contests,
--                discussion focus, topic bindings, subject groundings, relationships (its own and every relationship row
--                naming it), retrieval keys / terms, EMBEDDINGS (§4.6 s.5), withdrawal re-evaluations, confidence batch
--                items, its Replay history; the information gaps related to it (conservative: a gap's text may restate
--                it) with their questions, confidence sources, question bindings and history. KEPT: the evidence Memories
--                it rested on (they are sources, not derived from it); the units at its groundings are SUPPRESSED.
--      THREAD    the topic and every row about it: name, aliases, relations (either side), Home, establishment events and
--                evidence, identity evidence, lifecycle events, focus bindings, the thread-layer unit results naming it
--                (also as a candidate), the live focus transitions to / from it, Reading bindings, origin members, Replay
--                availability, the live call's provisional attention naming it, and the topics ORIGINATED from it
--                (recursively; conservative). KEPT: the conversation and its attention layer; the units and the emerging
--                focus the topic was established from are SUPPRESSED (§4.6 s.4) so it cannot be re-derived from them.
--      SESSION   (a conversation, §4.4 row 2) everything above for every derived item resting on it, the whole
--                interpretation of the conversation (focus, attention, references, claims, emerging focuses, every thread
--                layer, live focus, the post-response executions' outputs, the live call's provisional attention), the
--                topics established in it, the Readings formed in it, the Memories formed or commanded in it - AND its
--                EVIDENCE: turns, units, batches, clocks, title, reply records, Memory control records, the session row.
--                When the conversation has a footprint another module owns (a voice recording or voice source: VOICE; a
--                Replay manifest: REPLAY; a Public publication provenance: PUBLIC), the evidence part is not touched, the
--                run ends BLOCKED with those residue classes, and the conversation stays barred everywhere by its mark.
--      CONSENT_ERASURE (OD-1) everything QANDEEL understood: every topic, Reading, information gap and question, every
--                Memory chain that is NOT the person's explicit "remember" / "correct" command (§4.3: the explicit act is
--                the person's own instruction and works without consent), the whole interpretation layer of every
--                conversation, the executions' outputs, the provisional call attention, the Replay history of erased
--                items. KEPT: the account, every conversation's evidence (turns, units, recordings), the titles, the
--                explicit Memories, the consent record, the content-free decision records (§4.6 s.9 / OD-7 retention).
-- 3. THE MULTI-SOURCE RULE (§4.6 steps 2-3). A Reading that cites an erased subject (a supporting / contradicting evidence
--    Memory, a binding to an erased topic, a grounding in an erased conversation) is KEPT when support remains - a
--    supporting evidence Memory, or a binding to a topic, that is outside the closure and not barred - and only its link
--    rows to the erased subjects are erased; with no remaining support it is ERASED. Where the contract is silent the rule
--    is the conservative one, ERASE: information gaps, compound and equivalent Memories, originated topics. The kept
--    Reading's own evidence list (an immutable text[] of ids) may still name an erased Memory's id: a content-free dangling
--    id, as §4.6 step 9 leaves decision records'. No regeneration by a model happens here (§4.6 s.3 "pictures and digests"
--    do not exist before ARC 2).
-- 4. THE GATE (§4.5 step 1): the EXISTING governed Personal erasure boundary (0130): the transaction-local setting
--    qandeel.personal_erasure = the current transaction id AND an authorization row in
--    personal_data_private.erasure_authorizations for that transaction (deletion_id = the run's id), opened only inside
--    cognition_private.erase_run_v1 and closed before it returns. No trigger is disabled; every guard's UPDATE path and
--    every other refusal is unchanged. Rows the 0164 account gate alone admits (voice recordings, Replay) are not touched:
--    they are the VOICE / REPLAY residue above.
-- 5. THE LOCK. Every pass takes the person's lock EXCLUSIVE, as a command does (0236: the advisory lock first - tried
--    without queueing, then waited for - then the head row FOR UPDATE), under a 2-second lock_timeout; contention answers
--    RETRY and nothing of the pass remains. A CONSENT_ERASURE run is re-judged under the lock: a renewal that committed
--    first wins (the head is no longer WITHDRAWN for that withdrawal: CANCELLED, nothing erased); a renewal waiting behind
--    a running erasure commits after it. Once a run's closure is computed (EXPANDED) it is completed: what a committed
--    pass erased cannot be restored, and half an understanding is not left behind.
-- 6. BOUNDED, RESUMABLE, IDEMPOTENT. A pass runs at most p_step_budget erasure steps (fixed order, children first) and
--    records where it stopped (next_step); the next pass resumes there on the same closure. A pass that fails rolls back
--    whole. A completed run answers ALREADY_ERASED. After the last step a residue check runs; anything still citing the
--    closure starts another pass.
-- 7. RESURRECTION GUARD (§4.5 step 3): BEFORE INSERT on public.conversation_sessions, conversation_threads, hypotheses,
--    memories and conversation_emerging_focuses: an id in an erasure closure can never be inserted again (55000
--    COGNITION_ERASED_SUBJECT_CANNOT_RETURN) - a redelivered job, a retry, a restart or a rollback of an activation mode
--    re-inserting an erased id is refused. Every other late writer already meets 0236's fences (its epoch is stale, its
--    lineage barred) or the foreign keys of erased parents.
-- 8. THE JOB (service_role): server_claim_cognitive_erasures_v1(limit) schedules the due withdrawn persons (0235's work list)
--    and lists the runs to advance; server_erase_cognitive_run_v1(run, step_budget) advances one run in its own transaction.
--    The API's CognitiveErasureWorker calls them on a timer (contract §4.6 bound: within one hour).
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE DELETION RECORD AND ITS CLOSURE
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE cognition_private.erasure_runs (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL,
    origin text NOT NULL,
    subject_kind text,
    subject_id uuid,
    command_id uuid,
    withdrawn_at timestamptz,
    state text NOT NULL DEFAULT 'PENDING',
    next_step integer NOT NULL DEFAULT 0,
    passes integer NOT NULL DEFAULT 0,
    rows_erased bigint NOT NULL DEFAULT 0,
    residue_classes text[],
    requested_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    expanded_at timestamptz,
    finished_at timestamptz,
    updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    CONSTRAINT cognition_erasure_runs_pk PRIMARY KEY (id),
    CONSTRAINT cognition_erasure_runs_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE,
    CONSTRAINT cognition_erasure_runs_origin_check CHECK (
        (origin = 'OWNER_DELETION' AND subject_kind IN ('MEMORY', 'READING', 'THREAD', 'SESSION') AND subject_id IS NOT NULL
            AND command_id IS NOT NULL AND withdrawn_at IS NULL)
     OR (origin = 'CONSENT_ERASURE' AND subject_kind IS NULL AND subject_id IS NULL AND withdrawn_at IS NOT NULL)),
    CONSTRAINT cognition_erasure_runs_state_check CHECK (state IN ('PENDING', 'EXPANDED', 'ERASED', 'BLOCKED', 'CANCELLED')),
    CONSTRAINT cognition_erasure_runs_finished_check CHECK ((state IN ('ERASED', 'BLOCKED', 'CANCELLED')) = (finished_at IS NOT NULL)),
    CONSTRAINT cognition_erasure_runs_expanded_check CHECK ((state IN ('PENDING', 'CANCELLED')) OR expanded_at IS NOT NULL),
    CONSTRAINT cognition_erasure_runs_residue_check CHECK (
        residue_classes IS NULL OR residue_classes <@ ARRAY['VOICE', 'REPLAY', 'PUBLIC', 'UNREGISTERED']::text[]),
    CONSTRAINT cognition_erasure_runs_counts_check CHECK (next_step >= 0 AND passes >= 0 AND rows_erased >= 0)
);
CREATE UNIQUE INDEX cognition_erasure_runs_owner_subject_idx ON cognition_private.erasure_runs (user_id, subject_kind, subject_id)
    WHERE origin = 'OWNER_DELETION';
CREATE UNIQUE INDEX cognition_erasure_runs_withdrawal_idx ON cognition_private.erasure_runs (user_id, withdrawn_at)
    WHERE origin = 'CONSENT_ERASURE';
CREATE INDEX cognition_erasure_runs_open_idx ON cognition_private.erasure_runs (requested_at) WHERE state IN ('PENDING', 'EXPANDED');

CREATE TABLE cognition_private.erasure_run_subjects (
    run_id uuid NOT NULL,
    user_id uuid NOT NULL,
    kind text NOT NULL,
    id uuid NOT NULL,
    CONSTRAINT cognition_erasure_run_subjects_pk PRIMARY KEY (run_id, kind, id),
    CONSTRAINT cognition_erasure_run_subjects_run_fk FOREIGN KEY (run_id) REFERENCES cognition_private.erasure_runs (id) ON DELETE CASCADE,
    CONSTRAINT cognition_erasure_run_subjects_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE,
    CONSTRAINT cognition_erasure_run_subjects_kind_check CHECK (kind IN (
        'SESSION_EVIDENCE', 'SESSION_LAYERS', 'THREAD', 'READING', 'READING_KEPT', 'MEMORY', 'EMERGING_FOCUS', 'INFORMATION_GAP',
        'EXECUTION', 'EXECUTION_ROW', 'CALL', 'UNIT_MARK', 'FOCUS_MARK'))
);
CREATE INDEX cognition_erasure_run_subjects_id_idx ON cognition_private.erasure_run_subjects (id, kind);
CREATE INDEX cognition_erasure_run_subjects_user_idx ON cognition_private.erasure_run_subjects (user_id);

-- The record changes only through the erasure (a transaction-bound marker); it leaves only with the account.
CREATE FUNCTION cognition_private.guard_erasure_run_v1() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'DELETE' AND cognition_private.account_erasure_v1() THEN RETURN OLD; END IF;
  IF TG_OP = 'UPDATE' AND pg_catalog.current_setting('cognition.erasure', true) = pg_catalog.txid_current()::text
     AND NEW.id = OLD.id AND NEW.user_id = OLD.user_id AND NEW.origin = OLD.origin
     AND NEW.subject_kind IS NOT DISTINCT FROM OLD.subject_kind AND NEW.subject_id IS NOT DISTINCT FROM OLD.subject_id
     AND NEW.command_id IS NOT DISTINCT FROM OLD.command_id AND NEW.withdrawn_at IS NOT DISTINCT FROM OLD.withdrawn_at
     AND NEW.requested_at = OLD.requested_at AND OLD.state NOT IN ('ERASED', 'BLOCKED', 'CANCELLED') THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'COGNITION_ERASURE_RECORD_CHANGES_ONLY_BY_ITS_ERASURE' USING ERRCODE = '55000';
END$$;
CREATE TRIGGER cognition_erasure_runs_guarded BEFORE UPDATE OR DELETE ON cognition_private.erasure_runs
    FOR EACH ROW EXECUTE FUNCTION cognition_private.guard_erasure_run_v1();
CREATE TRIGGER cognition_erasure_run_subjects_append_only BEFORE UPDATE OR DELETE ON cognition_private.erasure_run_subjects
    FOR EACH ROW EXECUTE FUNCTION cognition_private.guard_append_only_v1();

-- The person's deletion command records the erasure in its own transaction (§4.5 step 4). The erasure's own suppression
-- of supporting units / focuses (kinds UNIT, EMERGING_FOCUS) is not a deletion of an item and records nothing.
CREATE FUNCTION cognition_private.record_owner_deletion_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.subject_kind IN ('MEMORY', 'READING', 'THREAD', 'SESSION') AND NEW.reason = 'OWNER_DELETION' THEN
    INSERT INTO cognition_private.erasure_runs (user_id, origin, subject_kind, subject_id, command_id)
    VALUES (NEW.user_id, 'OWNER_DELETION', NEW.subject_kind, NEW.subject_id, NEW.command_id)
    ON CONFLICT (user_id, subject_kind, subject_id) WHERE origin = 'OWNER_DELETION' DO NOTHING;
  END IF;
  RETURN NULL;
END$$;
CREATE TRIGGER cognition_suppression_marks_record_erasure AFTER INSERT ON cognition_private.suppression_marks
    FOR EACH ROW EXECUTE FUNCTION cognition_private.record_owner_deletion_v1();

-- Marks recorded before this migration (none outside local evaluation) get their erasure record.
INSERT INTO cognition_private.erasure_runs (user_id, origin, subject_kind, subject_id, command_id, requested_at)
SELECT m.user_id, 'OWNER_DELETION', m.subject_kind, m.subject_id, m.command_id, m.marked_at
  FROM cognition_private.suppression_marks m
 WHERE m.subject_kind IN ('MEMORY', 'READING', 'THREAD', 'SESSION') AND m.reason = 'OWNER_DELETION'
ON CONFLICT (user_id, subject_kind, subject_id) WHERE origin = 'OWNER_DELETION' DO NOTHING;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. THE RESURRECTION GUARD
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION cognition_private.refuse_erased_resurrection_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM cognition_private.erasure_run_subjects s WHERE s.id = NEW.id AND s.kind = TG_ARGV[0]) THEN
    RAISE EXCEPTION 'COGNITION_ERASED_SUBJECT_CANNOT_RETURN' USING ERRCODE = '55000',
      DETAIL = 'An erased item cannot be recorded again under its id (contract §4.5 step 3).';
  END IF;
  RETURN NEW;
END$$;
CREATE TRIGGER conversation_sessions_cognition_resurrection BEFORE INSERT ON public.conversation_sessions
    FOR EACH ROW EXECUTE FUNCTION cognition_private.refuse_erased_resurrection_v1('SESSION_EVIDENCE');
CREATE TRIGGER conversation_threads_cognition_resurrection BEFORE INSERT ON public.conversation_threads
    FOR EACH ROW EXECUTE FUNCTION cognition_private.refuse_erased_resurrection_v1('THREAD');
CREATE TRIGGER hypotheses_cognition_resurrection BEFORE INSERT ON public.hypotheses
    FOR EACH ROW EXECUTE FUNCTION cognition_private.refuse_erased_resurrection_v1('READING');
CREATE TRIGGER memories_cognition_resurrection BEFORE INSERT ON public.memories
    FOR EACH ROW EXECUTE FUNCTION cognition_private.refuse_erased_resurrection_v1('MEMORY');
CREATE TRIGGER conversation_emerging_focuses_cognition_resurrection BEFORE INSERT ON public.conversation_emerging_focuses
    FOR EACH ROW EXECUTE FUNCTION cognition_private.refuse_erased_resurrection_v1('EMERGING_FOCUS');

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. THE LINEAGE CLOSURE (computed once, under the person's lock)
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION cognition_private.erasure_ids_v1(p_run uuid, p_kind text) RETURNS uuid[]
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT coalesce(array_agg(s.id ORDER BY s.id), '{}'::uuid[]) FROM cognition_private.erasure_run_subjects s
   WHERE s.run_id = p_run AND s.kind = p_kind
$$;

-- Every version of the given Memories' chains (supersedes, both directions).
CREATE FUNCTION cognition_private.memory_chains_v1(p_user uuid, p_ids uuid[]) RETURNS uuid[]
LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH RECURSIVE chain(id) AS (
    SELECT m.id FROM public.memories m WHERE m.user_id = p_user AND m.id = ANY (p_ids)
    UNION
    SELECT m.id FROM chain c JOIN public.memories m ON m.user_id = p_user
       AND (m.supersedes_memory_id = c.id OR m.id = (SELECT x.supersedes_memory_id FROM public.memories x WHERE x.id = c.id)))
  SELECT coalesce(array_agg(id ORDER BY id), '{}'::uuid[]) FROM chain
$$;

-- The residue another module owns: a conversation's evidence is left to it (VOICE, REPLAY, PUBLIC).
CREATE FUNCTION cognition_private.session_evidence_residue_v1(p_user uuid, p_session uuid) RETURNS text[]
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT ARRAY(SELECT c FROM unnest(ARRAY[
      CASE WHEN EXISTS (SELECT 1 FROM voice_private.recordings r WHERE r.user_id = p_user AND r.session_id = p_session)
             OR EXISTS (SELECT 1 FROM public.conversation_turn_voice_sources v WHERE v.user_id = p_user AND v.session_id = p_session)
             OR EXISTS (SELECT 1 FROM voice_private.note_transcriptions n WHERE n.session_id = p_session)
           THEN 'VOICE' END,
      CASE WHEN EXISTS (SELECT 1 FROM public.replay_source_manifest_versions m WHERE m.personal_session_id = p_session)
             OR EXISTS (SELECT 1 FROM public.replay_source_manifest_items i WHERE i.personal_session_id = p_session)
           THEN 'REPLAY' END,
      CASE WHEN EXISTS (SELECT 1 FROM public.publication_package_item_provenance p JOIN public.conversation_units u
                          ON u.id = p.personal_conversation_unit_id WHERE u.session_id = p_session)
           THEN 'PUBLIC' END]) AS c WHERE c IS NOT NULL ORDER BY 1)
$$;

-- The analysis-produced Memories (OD-1 erases what cognitive analysis derived, §4.3 keeps the person's explicit acts): a
-- chain is erased by the 30-day erasure when one of its versions came from analysis (a background command, a model
-- capture, a SYSTEM_DERIVED or MACHINE_ASR source) and none is the result of the person's explicit command.
CREATE FUNCTION cognition_private.analysis_memory_chain_v1(p_user uuid, p_chain uuid[]) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT NOT EXISTS (SELECT 1 FROM public.memory_control_commands k WHERE k.user_id = p_user AND k.result_memory_id = ANY (p_chain))
     AND (EXISTS (SELECT 1 FROM public.background_memory_commands b WHERE b.user_id = p_user AND b.new_memory_id = ANY (p_chain))
       OR EXISTS (SELECT 1 FROM public.memory_subject_attributions a WHERE a.user_id = p_user AND a.memory_id = ANY (p_chain)
                    AND a.execution_id IS NOT NULL)
       OR EXISTS (SELECT 1 FROM public.memories m WHERE m.user_id = p_user AND m.id = ANY (p_chain)
                    AND m.source IN ('SYSTEM_DERIVED', 'MACHINE_ASR')))
$$;

-- The closure: computed once per run, under the person's exclusive lock, and kept (ids and kinds only).
CREATE FUNCTION cognition_private.expand_erasure_v1(p_run cognition_private.erasure_runs) RETURNS text[]
LANGUAGE plpgsql VOLATILE SET search_path = '' AS $$
DECLARE
  u uuid := p_run.user_id;
  v_sl uuid[] := '{}';       -- conversations whose interpretation is erased
  v_sev uuid[] := '{}';      -- conversations whose evidence is erased
  v_th uuid[] := '{}';
  v_rd uuid[] := '{}';
  v_kept uuid[] := '{}';
  v_drop uuid[] := '{}';
  v_mem uuid[] := '{}';
  v_ef uuid[] := '{}';
  v_gap uuid[] := '{}';
  v_exec uuid[] := '{}';
  v_exec_row uuid[] := '{}';
  v_call uuid[] := '{}';
  v_units uuid[] := '{}';
  v_focus uuid[] := '{}';
  v_turns uuid[] := '{}';
  v_residue text[] := '{}';
  v_prev integer;
BEGIN
  IF p_run.origin = 'CONSENT_ERASURE' THEN
    v_sl := ARRAY(SELECT s.id FROM public.conversation_sessions s WHERE s.user_id = u);
    v_th := ARRAY(SELECT t.id FROM public.conversation_threads t WHERE t.user_id = u);
    v_rd := ARRAY(SELECT h.id FROM public.hypotheses h WHERE h.user_id = u);
    v_gap := ARRAY(SELECT g.id FROM public.information_gaps g WHERE g.user_id = u);
    v_mem := ARRAY(SELECT DISTINCT c FROM public.memories m,
                     LATERAL unnest(cognition_private.memory_chains_v1(u, ARRAY[m.id])) c
                    WHERE m.user_id = u AND cognition_private.analysis_memory_chain_v1(u, cognition_private.memory_chains_v1(u, ARRAY[m.id])));
  ELSIF p_run.subject_kind = 'SESSION' THEN
    IF EXISTS (SELECT 1 FROM public.conversation_sessions s WHERE s.id = p_run.subject_id AND s.user_id = u) THEN
      v_sl := ARRAY[p_run.subject_id];
      v_residue := cognition_private.session_evidence_residue_v1(u, p_run.subject_id);
      IF cardinality(v_residue) = 0 THEN v_sev := ARRAY[p_run.subject_id]; END IF;
      -- The Memories formed or commanded in the conversation rest on it (§4.4: its derived items).
      v_mem := ARRAY(SELECT k.result_memory_id FROM public.memory_control_commands k
                      WHERE k.user_id = u AND k.session_id = p_run.subject_id AND k.result_memory_id IS NOT NULL
                     UNION SELECT b.new_memory_id FROM public.background_memory_commands b
                      WHERE b.user_id = u AND b.session_id = p_run.subject_id AND b.new_memory_id IS NOT NULL
                     UNION SELECT a.memory_id FROM public.memory_subject_attributions a
                       JOIN public.post_response_intelligence_executions e ON e.id = a.execution_id
                      WHERE a.user_id = u AND e.session_id = p_run.subject_id);
    END IF;
  ELSIF p_run.subject_kind = 'THREAD' THEN
    v_th := ARRAY(SELECT t.id FROM public.conversation_threads t WHERE t.id = p_run.subject_id AND t.user_id = u);
  ELSIF p_run.subject_kind = 'READING' THEN
    v_rd := ARRAY(SELECT h.id FROM public.hypotheses h WHERE h.id = p_run.subject_id AND h.user_id = u);
  ELSIF p_run.subject_kind = 'MEMORY' THEN
    v_mem := ARRAY(SELECT m.id FROM public.memories m WHERE m.id = p_run.subject_id AND m.user_id = u);
  END IF;

  -- The conversations' own derived items: their emerging focuses, the topics established in them, their Readings.
  v_ef := ARRAY(SELECT f.id FROM public.conversation_emerging_focuses f WHERE f.user_id = u AND f.session_id = ANY (v_sl));
  v_th := ARRAY(SELECT DISTINCT x FROM unnest(v_th || ARRAY(
            SELECT t.id FROM public.conversation_threads t
             WHERE t.user_id = u AND (t.established_session_id = ANY (v_sl) OR t.grounding_emerging_focus_id = ANY (v_ef)))) x);
  -- Topics originated from an erased topic (recursively; conservative).
  v_th := ARRAY(WITH RECURSIVE o(id) AS (SELECT unnest(v_th) UNION
                  SELECT m.thread_id FROM o JOIN public.conversation_thread_origin_members m ON m.origin_thread_id = o.id)
                SELECT DISTINCT o.id FROM o);
  v_rd := ARRAY(SELECT DISTINCT x FROM unnest(v_rd || ARRAY(
            SELECT h.id FROM public.hypotheses h
             WHERE h.user_id = u AND h.scope = ANY (ARRAY(SELECT 'CONVERSATION_SESSION:' || s::text FROM unnest(v_sl) s)))) x);
  v_exec := ARRAY(SELECT e.id FROM public.post_response_intelligence_executions e WHERE e.user_id = u AND e.session_id = ANY (v_sl));
  v_exec_row := ARRAY(SELECT e.id FROM public.post_response_intelligence_executions e WHERE e.user_id = u AND e.session_id = ANY (v_sev));
  v_call := ARRAY(SELECT c.id FROM voice_private.calls c WHERE c.user_id = u AND c.session_id = ANY (v_sl));

  -- Memories (a deletion): whole chains, the equivalents, the covered compounds, to a fixpoint.
  IF p_run.origin = 'OWNER_DELETION' THEN
    LOOP
      v_prev := cardinality(v_mem);
      v_mem := cognition_private.memory_chains_v1(u, v_mem);
      v_mem := ARRAY(SELECT DISTINCT x FROM unnest(v_mem || ARRAY(
                 SELECT d.memory_id FROM public.memory_equivalence_dispositions d WHERE d.user_id = u AND d.primary_memory_id = ANY (v_mem)
                 UNION SELECT d.primary_memory_id FROM public.memory_equivalence_dispositions d
                  WHERE d.user_id = u AND d.memory_id = ANY (v_mem) AND d.primary_memory_id IS NOT NULL
                 UNION SELECT c.compound_memory_id FROM public.memory_compound_coverages c WHERE c.user_id = u AND c.covering_memory_ids && v_mem
                 UNION SELECT d.compound_memory_id FROM public.memory_compound_dispositions d WHERE d.user_id = u AND d.cause_memory_id = ANY (v_mem))) x);
      EXIT WHEN cardinality(v_mem) = v_prev;
    END LOOP;
  END IF;

  -- THE MULTI-SOURCE RULE: a Reading citing an erased subject is kept when support remains outside the closure.
  WITH cand AS (
    SELECT h.id, h.supporting_evidence_ids FROM public.hypotheses h
     WHERE h.user_id = u AND NOT (h.id = ANY (v_rd)) AND (
           EXISTS (SELECT 1 FROM public.thread_reading_bindings b WHERE b.user_id = u AND b.hypothesis_id = h.id AND b.thread_id = ANY (v_th))
        OR EXISTS (SELECT 1 FROM public.hypothesis_subject_groundings g WHERE g.user_id = u AND g.hypothesis_id = h.id
                     AND (g.session_id = ANY (v_sl) OR g.emerging_focus_id = ANY (v_ef)))
        OR EXISTS (SELECT 1 FROM unnest(h.supporting_evidence_ids || h.contradicting_evidence_ids) e
                    WHERE e = ANY (ARRAY(SELECT 'memory:' || m::text FROM unnest(v_mem) m))))),
  judged AS (
    SELECT c.id, (
        EXISTS (SELECT 1 FROM unnest(c.supporting_evidence_ids) e JOIN public.memories m
                  ON m.user_id = u AND e = 'memory:' || m.id::text
                 WHERE NOT (m.id = ANY (v_mem)) AND NOT cognition_private.subject_barred_v1(u, 'MEMORY', m.id))
     OR EXISTS (SELECT 1 FROM public.thread_reading_bindings b WHERE b.user_id = u AND b.hypothesis_id = c.id
                   AND NOT (b.thread_id = ANY (v_th)) AND NOT cognition_private.subject_barred_v1(u, 'THREAD', b.thread_id))) AS supported
      FROM cand c)
  SELECT coalesce(array_agg(j.id) FILTER (WHERE NOT j.supported), '{}'), coalesce(array_agg(j.id) FILTER (WHERE j.supported), '{}')
    INTO v_drop, v_kept FROM judged j;
  v_rd := v_rd || v_drop;

  -- The information gaps about an erased Reading (conservative: a gap's text may restate it).
  v_gap := ARRAY(SELECT DISTINCT x FROM unnest(v_gap || ARRAY(
             SELECT g.id FROM public.information_gaps g WHERE g.user_id = u AND (g.related_hypothesis_ids && v_rd
                OR EXISTS (SELECT 1 FROM public.information_gap_hypotheses gh WHERE gh.user_id = u AND gh.gap_id = g.id AND gh.hypothesis_id = ANY (v_rd))
                OR EXISTS (SELECT 1 FROM public.confidence_evaluations ce WHERE ce.id = g.confidence_evaluation_id AND ce.target_id = ANY (v_rd))))) x);

  -- §4.6 step 4: the kept evidence an erased item was formed from is suppressed (a deletion, not the consent erasure).
  IF p_run.origin = 'OWNER_DELETION' THEN
    v_focus := ARRAY(SELECT DISTINCT t.grounding_emerging_focus_id FROM public.conversation_threads t
                      WHERE t.id = ANY (v_th) AND t.grounding_emerging_focus_id IS NOT NULL AND NOT (t.grounding_emerging_focus_id = ANY (v_ef)));
    v_turns := ARRAY(SELECT k.source_turn_id FROM public.memory_control_commands k WHERE k.user_id = u AND k.result_memory_id = ANY (v_mem)
                     UNION SELECT b.source_turn_id FROM public.background_memory_commands b WHERE b.user_id = u AND b.new_memory_id = ANY (v_mem)
                     UNION SELECT e.source_turn_id FROM public.memory_subject_attributions a
                       JOIN public.post_response_intelligence_executions e ON e.id = a.execution_id WHERE a.user_id = u AND a.memory_id = ANY (v_mem));
    v_units := ARRAY(SELECT DISTINCT x FROM (
                 SELECT t.established_cu_id AS x FROM public.conversation_threads t WHERE t.id = ANY (v_th)
                 UNION SELECT ev.cu_id FROM public.conversation_thread_establishment_evidence ev WHERE ev.thread_id = ANY (v_th)
                 UNION SELECT ie.cu_id FROM public.conversation_thread_identity_evidence ie WHERE ie.thread_id = ANY (v_th)
                 UNION SELECT cu.id FROM public.hypothesis_subject_groundings g JOIN public.conversation_units cu
                         ON cu.session_id = g.session_id AND cu.session_position = g.session_position
                        WHERE g.user_id = u AND g.hypothesis_id = ANY (v_rd)
                 UNION SELECT cu.id FROM public.conversation_units cu WHERE cu.user_id = u AND cu.source_turn_id = ANY (v_turns)) s
               JOIN public.conversation_units cu2 ON cu2.id = s.x
               WHERE x IS NOT NULL AND NOT (cu2.session_id = ANY (v_sl)));
  END IF;

  INSERT INTO cognition_private.erasure_run_subjects (run_id, user_id, kind, id)
  SELECT p_run.id, u, k.kind, k.id FROM (
    SELECT 'SESSION_LAYERS' AS kind, unnest(v_sl) AS id UNION ALL SELECT 'SESSION_EVIDENCE', unnest(v_sev)
    UNION ALL SELECT 'THREAD', unnest(v_th) UNION ALL SELECT 'READING', unnest(v_rd) UNION ALL SELECT 'READING_KEPT', unnest(v_kept)
    UNION ALL SELECT 'MEMORY', unnest(v_mem) UNION ALL SELECT 'EMERGING_FOCUS', unnest(v_ef)
    UNION ALL SELECT 'INFORMATION_GAP', unnest(v_gap) UNION ALL SELECT 'EXECUTION', unnest(v_exec)
    UNION ALL SELECT 'EXECUTION_ROW', unnest(v_exec_row) UNION ALL SELECT 'CALL', unnest(v_call)
    UNION ALL SELECT 'UNIT_MARK', unnest(v_units) UNION ALL SELECT 'FOCUS_MARK', unnest(v_focus)) k
  WHERE k.id IS NOT NULL
  ON CONFLICT DO NOTHING;
  RETURN v_residue;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. THE ERASURE STEPS
-- ---------------------------------------------------------------------------------------------------------------------
-- A module another erasure owns: a row there is never deleted here (the conversation's evidence is then BLOCKED).
CREATE FUNCTION cognition_private.erasure_residue_class_v1(p_rel regclass) RETURNS text
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT CASE
    WHEN n.nspname = 'voice_private' OR c.relname IN ('conversation_turn_voice_sources', 'conversation_call_turns') THEN 'VOICE'
    WHEN n.nspname = 'replay_private' OR c.relname LIKE 'replay\_%' THEN 'REPLAY'
    WHEN c.relname LIKE 'publication\_%' OR c.relname LIKE 'public\_%' THEN 'PUBLIC'
    ELSE NULL END
  FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace WHERE c.oid = p_rel
$$;

-- Erase the rows of p_rel matching p_pred and, first, every row that references them (every foreign key, children
-- first, a self-reference followed to its end). A relation with nothing matching is not visited further. A row of a
-- module another erasure owns raises COGNITION_ERASURE_RESIDUE (DETAIL = its class) instead of being deleted.
CREATE FUNCTION cognition_private.erase_where_v1(p_rel regclass, p_pred text, p_depth integer DEFAULT 0) RETURNS bigint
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
  v_class := cognition_private.erasure_residue_class_v1(p_rel);
  IF v_class IS NOT NULL THEN
    RAISE EXCEPTION 'COGNITION_ERASURE_RESIDUE' USING ERRCODE = '55000', DETAIL = v_class;
  END IF;
  FOR e IN
    SELECT k.conrelid::regclass AS child,
           (SELECT string_agg(quote_ident(a.attname), ', ' ORDER BY x.n) FROM unnest(k.conkey) WITH ORDINALITY x(att, n)
              JOIN pg_catalog.pg_attribute a ON a.attrelid = k.conrelid AND a.attnum = x.att) AS ccols,
           (SELECT string_agg(quote_ident(a.attname), ', ' ORDER BY x.n) FROM unnest(k.confkey) WITH ORDINALITY x(att, n)
              JOIN pg_catalog.pg_attribute a ON a.attrelid = k.confrelid AND a.attnum = x.att) AS pcols
      FROM pg_catalog.pg_constraint k
     WHERE k.contype = 'f' AND k.confrelid = p_rel AND k.confdeltype NOT IN ('n', 'd')
     ORDER BY k.conrelid::regclass::text, k.conname
  LOOP
    v_n := v_n + cognition_private.erase_where_v1(e.child,
             format('(%s) IN (SELECT %s FROM %s WHERE %s)', e.ccols, e.pcols, p_rel, p_pred), p_depth + 1);
  END LOOP;
  EXECUTE format('DELETE FROM %s WHERE %s', p_rel, p_pred);
  GET DIAGNOSTICS v_k = ROW_COUNT;
  RETURN v_n + v_k;
END$$;

CREATE FUNCTION cognition_private.erasure_set_v1(p_run uuid, p_kind text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT format('(SELECT s.id FROM cognition_private.erasure_run_subjects s WHERE s.run_id = %L::uuid AND s.kind = %L)', p_run, p_kind)
$$;

-- The fixed order (children first). 11 steps: 0 .. 10.
CREATE FUNCTION cognition_private.erasure_step_count_v1() RETURNS integer LANGUAGE sql IMMUTABLE SET search_path = '' AS $$ SELECT 11 $$;

CREATE FUNCTION cognition_private.erasure_step_v1(p_run cognition_private.erasure_runs, p_step integer) RETURNS bigint
LANGUAGE plpgsql VOLATILE SET search_path = '' AS $$
DECLARE
  r uuid := p_run.id;
  n bigint := 0;
  k bigint;
  v_rd text := cognition_private.erasure_set_v1(r, 'READING');
  v_th text := cognition_private.erasure_set_v1(r, 'THREAD');
  v_sl text := cognition_private.erasure_set_v1(r, 'SESSION_LAYERS');
  v_sev text := cognition_private.erasure_set_v1(r, 'SESSION_EVIDENCE');
  v_mem_ids text := format('(SELECT ''memory:'' || s.id::text FROM cognition_private.erasure_run_subjects s WHERE s.run_id = %L::uuid AND s.kind = ''MEMORY'')', r);
  t text;
BEGIN
  CASE p_step
  WHEN 0 THEN  -- §4.6 step 4: suppress the kept units / emerging focuses the erased items were formed from.
    INSERT INTO cognition_private.suppression_marks (user_id, subject_kind, subject_id, reason, command_id)
    SELECT p_run.user_id, CASE s.kind WHEN 'UNIT_MARK' THEN 'UNIT' ELSE 'EMERGING_FOCUS' END, s.id, 'OWNER_DELETION', p_run.command_id
      FROM cognition_private.erasure_run_subjects s WHERE s.run_id = r AND s.kind IN ('UNIT_MARK', 'FOCUS_MARK')
    ON CONFLICT (user_id, subject_kind, subject_id) DO NOTHING;
    GET DIAGNOSTICS k = ROW_COUNT; n := k;
  WHEN 1 THEN  -- The link rows citing an erased Memory (a kept Reading's evidence updates and history).
    n := cognition_private.erase_where_v1('public.hypothesis_updates', 'evidence_id IN ' || v_mem_ids)
       + cognition_private.erase_where_v1('public.historical_evidence_participation_events', 'evidence_id IN ' || v_mem_ids);
  WHEN 2 THEN  -- The rows naming an erased Reading in a list.
    n := cognition_private.erase_where_v1('public.hypothesis_reading_relationships', format('related_hypothesis_ids && ARRAY%s', v_rd))
       + cognition_private.erase_where_v1('public.question_candidates', format('target_hypothesis_ids && ARRAY%s', v_rd))
       + cognition_private.erase_where_v1('public.post_response_confidence_batch_items', format('hypothesis_id IN %s', v_rd));
  WHEN 3 THEN  -- The rows naming an erased topic outside a foreign key, the live call's provisional attention included.
    n := cognition_private.erase_where_v1('public.conversation_thread_semantic_unit_results', format('candidate_thread_ids && ARRAY%s', v_th))
       + cognition_private.erase_where_v1('public.conversation_live_focus_transitions', format('from_ref IN %1$s OR to_ref IN %1$s', v_th));
    EXECUTE format('DELETE FROM voice_private.call_attention_events WHERE thread_ref IN %s', v_th);
    GET DIAGNOSTICS k = ROW_COUNT; n := n + k;
  WHEN 4 THEN
    n := cognition_private.erase_where_v1('public.information_gaps', 'id IN ' || cognition_private.erasure_set_v1(r, 'INFORMATION_GAP'));
  WHEN 5 THEN
    n := cognition_private.erase_where_v1('public.hypotheses', 'id IN ' || v_rd);
  WHEN 6 THEN
    n := cognition_private.erase_where_v1('public.conversation_threads', 'id IN ' || v_th);
  WHEN 7 THEN
    n := cognition_private.erase_where_v1('public.memories', 'id IN ' || cognition_private.erasure_set_v1(r, 'MEMORY'));
    EXECUTE format('DELETE FROM shared_knowledge_private.uses WHERE memory_id IN %s', cognition_private.erasure_set_v1(r, 'MEMORY'));
    GET DIAGNOSTICS k = ROW_COUNT; n := n + k;
  WHEN 8 THEN  -- The outputs of the conversations' analysis runs (the run rows stay unless the evidence goes).
    FOREACH t IN ARRAY ARRAY['public.post_response_intelligence_effects', 'public.hypothesis_reading_relationship_proposals',
        'public.reading_retrieval_key_proposals', 'public.hypothesis_reading_relationships', 'public.reading_retrieval_keys',
        'public.hypothesis_subject_groundings', 'public.hypothesis_subject_grounding_universes', 'public.post_response_confidence_batch_items'] LOOP
      n := n + cognition_private.erase_where_v1(t::regclass, 'execution_id IN ' || cognition_private.erasure_set_v1(r, 'EXECUTION'));
    END LOOP;
  WHEN 9 THEN  -- The interpretation of the conversations: every layer above the units.
    FOREACH t IN ARRAY ARRAY['public.conversation_thread_semantic_commit_batches', 'public.conversation_thread_commit_batches',
        'public.conversation_live_focus_commit_batches', 'public.conversation_focus_commit_batches', 'public.conversation_emerging_focuses',
        'public.conversation_claim_attributions', 'public.conversation_unit_focus_semantics',
        'public.conversation_reference_resolution_candidates', 'public.conversation_reference_resolutions',
        'public.conversation_reference_handles', 'public.conversation_live_focus_transitions',
        'public.conversation_emerging_focus_attention_events', 'public.conversation_thread_establishment_events',
        'public.conversation_thread_establishment_evidence', 'public.conversation_thread_focus_bindings',
        'public.conversation_thread_identity_evidence', 'public.conversation_thread_lifecycle_events',
        'public.conversation_thread_semantic_unit_results', 'public.hypothesis_subject_groundings',
        'public.hypothesis_subject_grounding_universes', 'public.thread_reading_bindings',
        'public.historical_question_appearance_events'] LOOP
      n := n + cognition_private.erase_where_v1(t::regclass, 'session_id IN ' || v_sl);
    END LOOP;
    n := n + cognition_private.erase_where_v1('public.conversation_thread_semantic_relations',
                format('understood_session_id IN %1$s OR anchor_session_id IN %1$s', v_sl));
    -- The live call's provisional attention (the voice module's derived layer; the recording is the voice module's).
    FOREACH t IN ARRAY ARRAY['voice_private.call_attention_events', 'voice_private.call_attention_settlements',
        'voice_private.call_attention_evaluations'] LOOP
      EXECUTE format('DELETE FROM %s WHERE call_id IN %s', t, cognition_private.erasure_set_v1(r, 'CALL'));
      GET DIAGNOSTICS k = ROW_COUNT; n := n + k;
    END LOOP;
  WHEN 10 THEN  -- The evidence of a deleted conversation (§4.4 row 2), unless another module owns part of it.
    IF coalesce(cardinality(p_run.residue_classes), 0) = 0 THEN
      n := cognition_private.erase_where_v1('public.post_response_intelligence_executions',
             'id IN ' || cognition_private.erasure_set_v1(r, 'EXECUTION_ROW'))
         + cognition_private.erase_where_v1('public.background_memory_commands', 'session_id IN ' || v_sev)
         + cognition_private.erase_where_v1('public.memory_typed_confirmations',
             format('source_turn_id IN (SELECT t.id FROM public.conversation_turns t WHERE t.session_id IN %s)', v_sev))
         + cognition_private.erase_where_v1('public.runtime_event_outbox', 'subject_session_id IN ' || v_sev)
         + cognition_private.erase_where_v1('public.conversation_sessions', 'id IN ' || v_sev);
    END IF;
  END CASE;
  RETURN n;
END$$;

-- Whether anything of the closure is still present (the residue check after the last step).
CREATE FUNCTION cognition_private.erasure_remaining_v1(p_run cognition_private.erasure_runs) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH s AS (SELECT kind, id FROM cognition_private.erasure_run_subjects WHERE run_id = p_run.id)
  SELECT EXISTS (SELECT 1 FROM public.memories x JOIN s ON s.kind = 'MEMORY' AND s.id = x.id)
      OR EXISTS (SELECT 1 FROM public.hypotheses x JOIN s ON s.kind = 'READING' AND s.id = x.id)
      OR EXISTS (SELECT 1 FROM public.conversation_threads x JOIN s ON s.kind = 'THREAD' AND s.id = x.id)
      OR EXISTS (SELECT 1 FROM public.information_gaps x JOIN s ON s.kind = 'INFORMATION_GAP' AND s.id = x.id)
      OR EXISTS (SELECT 1 FROM public.conversation_emerging_focuses x JOIN s ON s.kind = 'EMERGING_FOCUS' AND s.id = x.id)
      OR EXISTS (SELECT 1 FROM public.post_response_intelligence_effects x JOIN s ON s.kind = 'EXECUTION' AND s.id = x.execution_id)
      OR EXISTS (SELECT 1 FROM public.conversation_unit_focus_semantics x JOIN s ON s.kind = 'SESSION_LAYERS' AND s.id = x.session_id)
      OR EXISTS (SELECT 1 FROM public.conversation_claim_attributions x JOIN s ON s.kind = 'SESSION_LAYERS' AND s.id = x.session_id)
      OR EXISTS (SELECT 1 FROM public.conversation_thread_semantic_unit_results x JOIN s ON s.kind = 'SESSION_LAYERS' AND s.id = x.session_id)
      OR EXISTS (SELECT 1 FROM public.hypothesis_updates x JOIN s ON s.kind = 'MEMORY' AND x.evidence_id = 'memory:' || s.id::text)
      OR (coalesce(cardinality(p_run.residue_classes), 0) = 0
          AND EXISTS (SELECT 1 FROM public.conversation_sessions x JOIN s ON s.kind = 'SESSION_EVIDENCE' AND s.id = x.id))
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. ONE PASS OF ONE RUN: the person's lock, the head re-judged, the closure, the gate, the steps, the residue check
-- ---------------------------------------------------------------------------------------------------------------------
-- ERASED | BLOCKED | IN_PROGRESS | CANCELLED | ALREADY_FINISHED | RETRY | UNKNOWN_RUN. Runs in the caller's transaction;
-- RETRY (the person's lock or a row was not obtained within 2 s, or a deadlock) leaves nothing of the pass behind.
CREATE FUNCTION cognition_private.erase_run_v1(p_run_id uuid, p_step_budget integer)
RETURNS TABLE (outcome text, run_state text, next_step integer, passes integer, rows_erased bigint, residue_classes text[])
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
DECLARE
  v_run cognition_private.erasure_runs;
  v_head cognition_private.consent_heads;
  v_budget integer := GREATEST(1, LEAST(coalesce(p_step_budget, 64), 64));
  v_count integer := cognition_private.erasure_step_count_v1();
  v_lock_timeout text := pg_catalog.current_setting('lock_timeout');
  v_step integer;
  v_n bigint := 0;
  v_outcome text;
  v_state text;
  v_residue text[];
  v_msg text;
  v_detail text;
BEGIN
  IF p_run_id IS NULL THEN RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  SELECT * INTO v_run FROM cognition_private.erasure_runs r WHERE r.id = p_run_id;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'UNKNOWN_RUN'::text, NULL::text, NULL::integer, NULL::integer, NULL::bigint, NULL::text[]; RETURN;
  END IF;
  IF v_run.state IN ('ERASED', 'BLOCKED', 'CANCELLED') THEN
    RETURN QUERY SELECT 'ALREADY_FINISHED'::text, v_run.state, v_run.next_step, v_run.passes, v_run.rows_erased, v_run.residue_classes;
    RETURN;
  END IF;
  BEGIN
    PERFORM pg_catalog.set_config('lock_timeout', '2s', true);
    v_head := cognition_private.lock_person_v1(v_run.user_id, true);
    SELECT * INTO v_run FROM cognition_private.erasure_runs r WHERE r.id = p_run_id FOR UPDATE;
    IF v_run.state IN ('ERASED', 'BLOCKED', 'CANCELLED') THEN
      v_outcome := 'ALREADY_FINISHED';
    ELSE
      PERFORM pg_catalog.set_config('cognition.erasure', pg_catalog.txid_current()::text, true);
      IF v_run.state = 'PENDING' AND v_run.origin = 'CONSENT_ERASURE'
         AND NOT (v_head.consent_state = 'WITHDRAWN' AND v_head.withdrawn_at = v_run.withdrawn_at
                  AND v_head.erase_due_at <= pg_catalog.clock_timestamp()) THEN
        -- The renewal (or anything else that ended this withdrawal) committed first: it wins, nothing is erased.
        UPDATE cognition_private.erasure_runs r SET state = 'CANCELLED', finished_at = pg_catalog.clock_timestamp(),
               updated_at = pg_catalog.clock_timestamp(), passes = r.passes + 1
         WHERE r.id = v_run.id RETURNING * INTO v_run;
        INSERT INTO cognition_private.decision_records (user_id, responsibility, mode, decision_kind, outcome, reason_code, consent_epoch)
        VALUES (v_run.user_id, 'ERASURE', 'ACTIVE', 'CONSENT_ERASURE', 'NO_CHANGE', 'CONSENT_NO_LONGER_WITHDRAWN', v_head.epoch);
        v_outcome := 'CANCELLED';
      ELSE
        IF v_run.state = 'PENDING' THEN
          v_residue := cognition_private.expand_erasure_v1(v_run);
          UPDATE cognition_private.erasure_runs r SET state = 'EXPANDED', expanded_at = pg_catalog.clock_timestamp(),
                 residue_classes = CASE WHEN cardinality(v_residue) = 0 THEN NULL ELSE v_residue END,
                 updated_at = pg_catalog.clock_timestamp()
           WHERE r.id = v_run.id RETURNING * INTO v_run;
        END IF;
        -- THE GATE (0130's governed Personal erasure boundary), for this transaction only.
        INSERT INTO personal_data_private.erasure_authorizations (transaction_id, deletion_id)
        VALUES (pg_catalog.txid_current(), v_run.id);
        PERFORM pg_catalog.set_config('qandeel.personal_erasure', pg_catalog.txid_current()::text, true);
        v_step := v_run.next_step;
        WHILE v_budget > 0 AND v_step < v_count LOOP
          BEGIN
            v_n := v_n + cognition_private.erasure_step_v1(v_run, v_step);
          EXCEPTION WHEN SQLSTATE '55000' THEN
            GET STACKED DIAGNOSTICS v_msg = MESSAGE_TEXT, v_detail = PG_EXCEPTION_DETAIL;
            IF v_msg <> 'COGNITION_ERASURE_RESIDUE' OR v_step <> v_count - 1 THEN RAISE; END IF;
            -- A footprint of another module the expansion did not foresee: the evidence stays, reported by class.
            v_run.residue_classes := ARRAY(SELECT DISTINCT x FROM unnest(coalesce(v_run.residue_classes, '{}'::text[])
                || CASE WHEN v_detail IN ('VOICE', 'REPLAY', 'PUBLIC') THEN v_detail ELSE 'UNREGISTERED' END) x ORDER BY 1);
          END;
          v_step := v_step + 1;
          v_budget := v_budget - 1;
        END LOOP;
        v_state := 'EXPANDED';
        v_outcome := 'IN_PROGRESS';
        IF v_step >= v_count THEN
          IF cognition_private.erasure_remaining_v1(v_run) THEN
            v_step := 0;                  -- something still cites the closure: another pass over the same closure
          ELSE
            v_state := CASE WHEN coalesce(cardinality(v_run.residue_classes), 0) > 0 THEN 'BLOCKED' ELSE 'ERASED' END;
            v_outcome := v_state;
          END IF;
        END IF;
        UPDATE cognition_private.erasure_runs r SET next_step = v_step, passes = r.passes + 1, rows_erased = r.rows_erased + v_n,
               residue_classes = v_run.residue_classes, state = v_state,
               finished_at = CASE WHEN v_state = 'EXPANDED' THEN NULL ELSE pg_catalog.clock_timestamp() END,
               updated_at = pg_catalog.clock_timestamp()
         WHERE r.id = v_run.id RETURNING * INTO v_run;
        IF v_state <> 'EXPANDED' THEN
          INSERT INTO cognition_private.decision_records (user_id, responsibility, mode, decision_kind, outcome, reason_code,
                                                          subject_ids, consent_epoch)
          VALUES (v_run.user_id, 'ERASURE', 'ACTIVE', v_run.origin, 'APPLIED',
                  CASE WHEN v_state = 'BLOCKED' THEN 'EVIDENCE_HELD_BY_OTHER_MODULE' ELSE 'ERASED' END,
                  CASE WHEN v_run.subject_id IS NULL THEN '{}'::uuid[] ELSE ARRAY[v_run.subject_id] END, v_head.epoch);
        END IF;
        DELETE FROM personal_data_private.erasure_authorizations a WHERE a.transaction_id = pg_catalog.txid_current();
        PERFORM pg_catalog.set_config('qandeel.personal_erasure', '', true);
      END IF;
      PERFORM pg_catalog.set_config('cognition.erasure', '', true);
    END IF;
    PERFORM pg_catalog.set_config('lock_timeout', v_lock_timeout, true);
  EXCEPTION WHEN lock_not_available OR deadlock_detected THEN
    v_outcome := 'RETRY';
    SELECT * INTO v_run FROM cognition_private.erasure_runs r WHERE r.id = p_run_id;
  END;
  RETURN QUERY SELECT v_outcome, v_run.state, v_run.next_step, v_run.passes, v_run.rows_erased, v_run.residue_classes;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. THE JOB'S ENTRY POINTS (service_role)
-- ---------------------------------------------------------------------------------------------------------------------
-- Schedules the due withdrawn persons (0235's work list: withdrawn, not renewed, 30 days passed) and lists the open runs,
-- oldest first. Scheduling erases nothing: every run is re-judged under the person's lock when it is advanced.
CREATE FUNCTION public.server_claim_cognitive_erasures_v1(p_limit integer)
RETURNS TABLE (run_id uuid, origin text, run_state text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
DECLARE
  v_limit integer := GREATEST(1, LEAST(coalesce(p_limit, 50), 500));
BEGIN
  INSERT INTO cognition_private.erasure_runs (user_id, origin, withdrawn_at)
  SELECT d.user_id, 'CONSENT_ERASURE', d.withdrawn_at FROM public.server_due_withdrawn_cognition_v1(v_limit) d
  ON CONFLICT (user_id, withdrawn_at) WHERE origin = 'CONSENT_ERASURE' DO NOTHING;
  RETURN QUERY SELECT r.id, r.origin, r.state FROM cognition_private.erasure_runs r
   WHERE r.state IN ('PENDING', 'EXPANDED') ORDER BY r.requested_at, r.id LIMIT v_limit;
END$$;

CREATE FUNCTION public.server_erase_cognitive_run_v1(p_run_id uuid, p_step_budget integer)
RETURNS TABLE (outcome text, run_state text, next_step integer, passes integer, rows_erased bigint, residue_classes text[])
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
  SELECT * FROM cognition_private.erase_run_v1(p_run_id, p_step_budget)
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 7. PRIVILEGES AND ERASURE COVERAGE
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  fn text;
BEGIN
  ALTER TABLE cognition_private.erasure_runs ENABLE ROW LEVEL SECURITY;
  ALTER TABLE cognition_private.erasure_run_subjects ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON cognition_private.erasure_runs FROM PUBLIC;
  REVOKE ALL ON cognition_private.erasure_run_subjects FROM PUBLIC;
  FOR fn IN SELECT p.oid::regprocedure::text FROM pg_proc p WHERE p.pronamespace = 'cognition_private'::regnamespace LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
  END LOOP;
  REVOKE ALL ON FUNCTION public.server_claim_cognitive_erasures_v1(integer) FROM PUBLIC;
  REVOKE ALL ON FUNCTION public.server_erase_cognitive_run_v1(uuid, integer) FROM PUBLIC;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION public.server_claim_cognitive_erasures_v1(integer) TO service_role;
    GRANT EXECUTE ON FUNCTION public.server_erase_cognitive_run_v1(uuid, integer) TO service_role;
  END IF;
END$$;

INSERT INTO account_erasure_private.coverage_registry (relation, coverage) VALUES
    ('cognition_private.erasure_runs', 'ACCOUNT_CASCADE'),
    ('cognition_private.erasure_run_subjects', 'ACCOUNT_CASCADE');

-- ---------------------------------------------------------------------------------------------------------------------
-- 8. DEPLOY GUARD
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class c WHERE c.relnamespace = 'cognition_private'::regnamespace AND c.relkind = 'r'
              AND (NOT c.relrowsecurity OR pg_get_userbyid(c.relowner) <> 'postgres')) THEN
    RAISE EXCEPTION 'ISR-01 0237: a cognition table is not default-deny';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_class c
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND c.relnamespace = 'cognition_private'::regnamespace
                AND c.relkind = 'r' AND has_table_privilege(r.rolname, c.oid, 'SELECT,INSERT,UPDATE,DELETE')) THEN
    RAISE EXCEPTION 'ISR-01 0237: an application role holds a direct privilege on a cognition table';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_proc p
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND p.pronamespace = 'cognition_private'::regnamespace
                AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR-01 0237: an application role executes a cognition_private internal';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r WHERE r.rolname IN ('anon', 'authenticated')
                AND (has_function_privilege(r.rolname, 'public.server_claim_cognitive_erasures_v1(integer)', 'EXECUTE')
                  OR has_function_privilege(r.rolname, 'public.server_erase_cognitive_run_v1(uuid,integer)', 'EXECUTE'))) THEN
    RAISE EXCEPTION 'ISR-01 0237: the erasure job is reachable by a person''s role';
  END IF;
  IF (SELECT count(*) FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgfoid = 'cognition_private.knowledge_write_fence_v1()'::regprocedure) <> 32 THEN
    RAISE EXCEPTION 'ISR-01 0237: the write fence is not installed on every knowledge table';
  END IF;
  IF (SELECT count(*) FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgfoid = 'cognition_private.refuse_erased_resurrection_v1()'::regprocedure) <> 5 THEN
    RAISE EXCEPTION 'ISR-01 0237: the resurrection guard is not installed';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM account_erasure_private.coverage_registry WHERE relation = 'cognition_private.erasure_runs')
     OR NOT EXISTS (SELECT 1 FROM account_erasure_private.coverage_registry WHERE relation = 'cognition_private.erasure_run_subjects') THEN
    RAISE EXCEPTION 'ISR-01 0237: the erasure record is not registered for account erasure';
  END IF;
END$$;
