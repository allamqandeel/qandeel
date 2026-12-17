-- =====================================================================================================================
-- 0244 — INTEL-SEMANTIC-REVIEW-01 (ISR-01), ARC 1 stage 1, WP1.0: the person's OWN deletion commands reach the immediate
--        exclusion (0236) and the governed erasure (0237). Until this migration nothing person-facing called
--        server_suppress_cognitive_subjects_v1 (0235): a Memory FORGET stayed the content-keeping tombstone of 0026.
--
-- Authority: the ISR-01 Phase C implementation contract v1 §4.4 row 1 ("Erasure, not a status ... This changes the frozen
-- Memory rule that FORGET is a status with content kept (0026:143)"), §4.5, §4.6 steps 1-4, §6.2 WP1.0 ("item erasure ...
-- replacing the FORGET tombstone"); the approval annex v1 §4 (immediate exclusion; nothing barred can return by late work,
-- a retry, a restart or a rollback) and OD-1 (immediate erasure on request).
--
-- THE PERSON-FACING DELETE PATHS THAT EXIST (contract §4.1: per-item deletion of a conversation, a Reading or a topic does
-- not exist today; account deletion (0130 / 0164) removes everything by its own cascade and needs no mark):
--   1. the conversational Memory FORGET (typed; and the spoken FORGET, executed only by the turn that answers its one-option
--      confirmation): server_finalize_memory_control_turn_v2 (0186) records public.memory_control_commands
--      (kind FORGET, outcome FORGOTTEN, target_memory_id) and sets the target DELETED;
--   2. the person's "forget that" recognised in a conversation turn by the post-response personal capture:
--      complete_post_response_personal_capture_v6 (0228 / 0229 via v4 of 0223) records public.background_memory_commands
--      (kind FORGET, target_memory_id) and sets the target DELETED.
-- Neither body is rewritten here (earlier migrations pin them by digest and body checks). The DELETION ROW each one commits
-- is the durable record of the person's command; this migration turns it into the 0235 suppression command:
--   * server_record_person_deletions_v1(person, source turn) - called by the API right after the delete's own commit -
--     issues server_suppress_cognitive_subjects_v1(person, <the deletion row's id>, 'MEMORY', [target]) for every such row of
--     that turn whose target is not yet marked. The command id IS the deletion row's id, so a repeat (an API retry, the
--     sweep, a redelivery) is the 0235 replay of the same command, never a second act. The mark's AFTER INSERT trigger
--     (0237) opens the OWNER_DELETION erasure run in the same transaction; the CognitiveErasureWorker erases the Memory's
--     closure (its version chain, equivalents, compound covers, every citing row, the deletion rows themselves) and the
--     resurrection guard refuses its id for ever.
--   * server_pending_person_deletions_v1(limit) - the worker's sweep, every cycle: the (person, source turn) pairs whose
--     deletion is committed and not yet marked. A command that failed after the delete committed (a contended lock, an
--     outage, a crash between the two) is therefore retried until it binds; it never undoes the delete.
--
-- WHY NOT IN THE DELETE'S OWN TRANSACTION (contract §4.6 step 1 says "in the same transaction"). 0236's LOCK ORDER is
-- binding: a command takes the person's advisory lock and head FIRST and then nothing else; the FORGET transaction already
-- holds the GENERATING turn, the Memory rows and the person's equivalence lock when it decides FORGOTTEN, so a suppression
-- inside it would wait for the person's exclusive lock while holding data rows a fenced writer may need (a lock cycle that
-- PostgreSQL resolves only by aborting one side - possibly the person's own FORGET). The command therefore runs in its own
-- transaction, holding nothing else, one round trip after the delete. Between the two commits the item is already gone from
-- every surface by the existing behaviour (status DELETED: no reader of the owner's view, the reply or analysis takes a
-- DELETED Memory); from the command's commit the fences bind (a late write naming it is discarded, the read filters drop it)
-- and the erasure follows. What the person sees does not change: the item is gone exactly as today; no copy, no screen.
--
-- TRANSITION. Until the Copy-Gated consent text is installed every person is GATE_NOT_INSTALLED; the suppression command does
-- not consult the consent state (0235: "pause, withdrawal and suppression still bind from the moment they are recorded"), so
-- this wiring binds for every person from this migration on, whatever the consent state.
--
-- CUT-OVER. Only deletions committed after this migration are turned into commands (cognition_private.
-- person_commands_installed_at_v1, the install instant fixed below). The tombstones of earlier FORGETs are NOT erased here:
-- erasing them is irreversible, applies a changed rule to the past, and is left to an explicit Product Owner decision.
-- =====================================================================================================================

-- The install instant, fixed at migration time (no table: nothing here is account data).
DO $$
BEGIN
  EXECUTE format('CREATE FUNCTION cognition_private.person_commands_installed_at_v1() RETURNS timestamptz '
    'LANGUAGE sql IMMUTABLE SET search_path = '''' AS %L', format('SELECT %L::timestamptz', clock_timestamp()::text));
END$$;

-- The committed person deletions (Memory FORGET, conversational or recognised by the capture) not yet suppressed, with the
-- id that is their command id. p_user_id / p_source_turn_id NULL = any.
CREATE FUNCTION cognition_private.pending_person_deletions_v1(p_user_id uuid, p_source_turn_id uuid)
RETURNS TABLE (user_id uuid, source_turn_id uuid, command_id uuid, subject_kind text, subject_id uuid, recorded_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT d.user_id, d.source_turn_id, d.command_id, 'MEMORY'::text, d.subject_id, d.recorded_at
    FROM (SELECT c.user_id, c.source_turn_id, c.id AS command_id, c.target_memory_id AS subject_id, c.created_at AS recorded_at
            FROM public.memory_control_commands c
           WHERE c.kind = 'FORGET' AND c.outcome = 'FORGOTTEN' AND c.target_memory_id IS NOT NULL
             AND c.created_at >= cognition_private.person_commands_installed_at_v1()
             AND (p_user_id IS NULL OR c.user_id = p_user_id) AND (p_source_turn_id IS NULL OR c.source_turn_id = p_source_turn_id)
          UNION ALL
          SELECT b.user_id, b.source_turn_id, b.id, b.target_memory_id, b.created_at
            FROM public.background_memory_commands b
           WHERE b.kind = 'FORGET' AND b.created_at >= cognition_private.person_commands_installed_at_v1()
             AND (p_user_id IS NULL OR b.user_id = p_user_id) AND (p_source_turn_id IS NULL OR b.source_turn_id = p_source_turn_id)) d
   WHERE NOT EXISTS (SELECT 1 FROM cognition_private.suppression_marks m
                      WHERE m.user_id = d.user_id AND m.subject_kind = 'MEMORY' AND m.subject_id = d.subject_id)
$$;

-- THE PERSON'S COMMAND for one turn's committed deletions: one 0235 suppression per deletion row, command id = that row's id.
-- Its own transaction, nothing locked before the person's lock (0236's order). A contended lock answers 55P03 after 2 s and
-- the whole call commits nothing: the deletion row stays pending and the sweep retries it.
-- Outcomes per row: SUPPRESSED | NOTHING_TO_SUPPRESS | UNAVAILABLE | COMMAND_CONFLICT (0235's).
CREATE FUNCTION public.server_record_person_deletions_v1(p_user_id uuid, p_source_turn_id uuid)
RETURNS TABLE (command_id uuid, subject_kind text, subject_id uuid, outcome text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' SET lock_timeout = '2s' AS $$
#variable_conflict use_column
DECLARE
  r record;
  v_outcome text;
BEGIN
  IF p_user_id IS NULL OR p_source_turn_id IS NULL THEN RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  FOR r IN SELECT p.command_id, p.subject_kind, p.subject_id
             FROM cognition_private.pending_person_deletions_v1(p_user_id, p_source_turn_id) p
            ORDER BY p.recorded_at, p.command_id LOOP
    SELECT s.outcome INTO v_outcome
      FROM public.server_suppress_cognitive_subjects_v1(p_user_id, r.command_id, r.subject_kind, ARRAY[r.subject_id]) s;
    command_id := r.command_id; subject_kind := r.subject_kind; subject_id := r.subject_id; outcome := v_outcome;
    RETURN NEXT;
  END LOOP;
END$$;

-- THE SWEEP's work list: (person, source turn) of committed deletions not yet suppressed, oldest first.
CREATE FUNCTION public.server_pending_person_deletions_v1(p_limit integer)
RETURNS TABLE (user_id uuid, source_turn_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT p.user_id, p.source_turn_id FROM cognition_private.pending_person_deletions_v1(NULL, NULL) p
   GROUP BY p.user_id, p.source_turn_id ORDER BY min(p.recorded_at), p.source_turn_id
   LIMIT GREATEST(1, LEAST(coalesce(p_limit, 50), 500))
$$;

DO $$
DECLARE
  fn text;
BEGIN
  FOREACH fn IN ARRAY ARRAY['cognition_private.person_commands_installed_at_v1()',
      'cognition_private.pending_person_deletions_v1(uuid,uuid)'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
  END LOOP;
  FOREACH fn IN ARRAY ARRAY['public.server_record_person_deletions_v1(uuid,uuid)', 'public.server_pending_person_deletions_v1(integer)'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN EXECUTE format('REVOKE ALL ON FUNCTION %s FROM anon', fn); END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN EXECUTE format('REVOKE ALL ON FUNCTION %s FROM authenticated', fn); END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', fn); END IF;
  END LOOP;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- DEPLOY GUARD
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_proc p
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND p.pronamespace = 'cognition_private'::regnamespace
                AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR-01 0244: an application role executes a cognition_private internal';
  END IF;
  IF to_regprocedure('public.server_suppress_cognitive_subjects_v1(uuid,uuid,text,uuid[])') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgenabled = 'O'
                     AND t.tgrelid = 'cognition_private.suppression_marks'::regclass) THEN
    RAISE EXCEPTION 'ISR-01 0244: the 0235 command or the 0237 erasure-run trigger on the marks is missing';
  END IF;
END$$;
