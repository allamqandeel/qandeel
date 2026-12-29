-- Protection & Memory Control Completion, part 6: a stored fact corrected by the person on the Understanding screen.
--   * The correction itself (what a yes in the conversation carries out) moves, as it is, into one function; the conversation and the screen both run it.
--   * server_correct_memory_v1: the screen's entry. Its record is the same command record, with no conversation and no message: it was made on the screen.
--   * Such a statement rests on nothing but itself. It outlives the conversation the old value came from; forgetting the fact itself still takes all of it.
--   * An older message read later does not bring the old value back, as after a correction in a conversation.
-- No engine, timer or request is added. Forward only.

CREATE FUNCTION pg_temp.pmc_0321_edit(p_function regprocedure, p_edits jsonb) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_definition text := replace(pg_get_functiondef(p_function), E'\r', '');
  v_edit jsonb;
  v_from text;
BEGIN
  FOR v_edit IN SELECT x FROM jsonb_array_elements(p_edits) x LOOP
    v_from := replace(v_edit ->> 'from', E'\r', '');
    IF (length(v_definition) - length(replace(v_definition, v_from, ''))) / length(v_from) <> 1 THEN
      RAISE EXCEPTION '0321: % is not the text this migration edits: %', p_function, left(v_from, 80);
    END IF;
    v_definition := replace(v_definition, v_from, replace(v_edit ->> 'to', E'\r', ''));
  END LOOP;
  EXECUTE v_definition;
END$$;

-- 1. The record of a correction made on the screen: no conversation, no message, no question.
ALTER TABLE public.memory_control_commands ALTER COLUMN session_id DROP NOT NULL, ALTER COLUMN source_turn_id DROP NOT NULL;
ALTER TABLE public.memory_control_commands ADD CONSTRAINT memory_control_commands_origin_check CHECK (
  (session_id IS NOT NULL AND source_turn_id IS NOT NULL)
  OR (session_id IS NULL AND source_turn_id IS NULL AND kind = 'CORRECT' AND outcome IN ('CORRECTED', 'CORRECTED_TO_EXISTING') AND answers_command_id IS NULL));
DO $$
DECLARE v text := (SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid = 'public.memory_control_commands'::regclass AND conname = 'memory_control_commands_shape_check');
BEGIN
  IF v IS NULL OR left(v, 7) <> 'CHECK (' THEN RAISE EXCEPTION '0321: the shape check is not where it was'; END IF;
  ALTER TABLE public.memory_control_commands DROP CONSTRAINT memory_control_commands_shape_check;
  -- (the replaced fact is no longer named once it was erased with the conversation it came from)
  EXECUTE 'ALTER TABLE public.memory_control_commands ADD CONSTRAINT memory_control_commands_shape_check CHECK (' || substr(v, 7)
    || ' OR (session_id IS NULL AND kind = ''CORRECT'' AND outcome IN (''CORRECTED'', ''CORRECTED_TO_EXISTING'') AND target_memory_id IS NULL AND result_memory_id IS NOT NULL AND cardinality(candidate_memory_ids) = 0))';
END$$;

-- 2. The one correction. Its body is the finalize core's own branch (0152 / 0186 / 0311), moved and not changed; section 2b proves it.
CREATE FUNCTION cognition_private.correct_memory_v1(
  p_user_id uuid, p_target_memory_id uuid, p_new_memory_id uuid, p_type text, p_content text, p_confidence double precision, p_importance double precision, p_expires_at timestamptz,
  p_subject text, p_equivalent_memory_id uuid, p_answers_command_id uuid, new_command_id uuid, pending public.memory_control_commands, source_row public.conversation_turns,
  v_source text, v_origin_voice boolean, v_turn_voice boolean,
  OUT applied text, OUT result_id uuid, OUT recorded_target uuid, OUT v_confirm_memory uuid, OUT v_confirm_turn uuid) RETURNS record LANGUAGE plpgsql SET search_path = '' AS $f$
DECLARE
  target public.memories;
  retained public.memories;
  changed public.memories;
  member record;
  successor_subject text;
  successor_basis text;
  target_subject text;
  new_key text;
  target_key text;
  equivalents uuid[] := '{}';
BEGIN
  applied := 'CORRECTED';
-- (moved)
    IF p_new_memory_id IS NULL OR p_target_memory_id IS NULL THEN RAISE EXCEPTION 'INVALID_MEMORY_CONTROL_SHAPE' USING ERRCODE='22023'; END IF;
    PERFORM public.assert_canonical_memory_shape_v1(p_type, p_content, v_source, p_confidence, p_importance, 'ACTIVE', p_expires_at);
    -- Memory content and type are immutable (0072), so the keys can be read before the locks.
    SELECT * INTO target FROM public.memories m WHERE m.id=p_target_memory_id AND m.user_id=p_user_id;
    target_key := public.memory_equivalence_key_v1(target.content);
    new_key := public.memory_equivalence_key_v1(btrim(p_content));
    PERFORM public.memory_equivalence_lock_v1(p_user_id);
    PERFORM 1 FROM public.memories m
      WHERE m.user_id=p_user_id AND (m.id=p_target_memory_id OR m.id=p_equivalent_memory_id
        OR (m.status='ACTIVE' AND ((m.type=p_type AND public.memory_equivalence_key_v1(m.content)=new_key)
                                OR (m.type=target.type AND public.memory_equivalence_key_v1(m.content)=target_key))))
      ORDER BY m.id FOR UPDATE;
    SELECT * INTO target FROM public.memories m WHERE m.id=p_target_memory_id AND m.user_id=p_user_id;
    IF target.status<>'ACTIVE' THEN
      applied := 'TARGET_CHANGED';
    ELSIF public.memory_subject_v1(p_user_id, target.id) IS NULL
          AND EXISTS (SELECT 1 FROM public.memories m
                       WHERE m.user_id=p_user_id AND m.id<>target.id AND m.type=target.type AND m.status='ACTIVE'
                         AND (m.expires_at IS NULL OR m.expires_at>CURRENT_TIMESTAMP)
                         AND public.memory_equivalence_key_v1(m.content)=target_key
                         AND public.memory_subject_v1(p_user_id, m.id) IS NOT NULL) THEN
      -- G-C2 (A): the corrected words are also remembered with an established subject. The server's read offers that
      -- Memory, never an UNATTRIBUTED copy of it, so this is reached only when it appeared after the read: whose fact the
      -- correction meant is not known, and an established fact is never changed because its words match. Nothing changes.
      applied := 'TARGET_CHANGED';
    ELSE
      target_subject := public.memory_subject_v1(p_user_id, target.id);
      successor_subject := coalesce(p_subject, target_subject);
      successor_basis := CASE WHEN p_subject IS NULL THEN 'CORRECTION_INHERITED'
                              WHEN pending.outcome='SUBJECT_CLARIFICATION_REQUIRED' THEN 'USER_CLARIFIED' ELSE 'EXPLICIT_STATEMENT' END;
      recorded_target := target.id;
      -- The replacement's equivalents (never the target). An UNATTRIBUTED successor is compatible with every subject.
      equivalents := ARRAY(
        SELECT m.id FROM public.memories m
         WHERE m.user_id=p_user_id AND m.id<>target.id AND m.type=p_type AND m.status='ACTIVE'
           AND (m.expires_at IS NULL OR m.expires_at>CURRENT_TIMESTAMP)
           AND (public.memory_equivalence_key_v1(m.content)=new_key OR m.id=p_equivalent_memory_id)
           AND (successor_subject IS NULL
                OR coalesce(public.memory_subject_v1(p_user_id, m.id), successor_subject) = successor_subject)
         ORDER BY m.id);
      SELECT m.* INTO retained FROM public.memories m WHERE m.id = (
        SELECT e FROM unnest(equivalents) AS e
         WHERE successor_subject IS NULL OR public.memory_subject_v1(p_user_id, e) = successor_subject ORDER BY e LIMIT 1);
      IF successor_subject IS NULL
         AND EXISTS (SELECT 1 FROM unnest(equivalents) AS e WHERE public.memory_subject_v1(p_user_id, e) IS NOT NULL) THEN
        -- L-11: an UNATTRIBUTED fact's new value is already remembered about the user or about someone else. Whose it is
        -- is never inferred: the server asks first, so this is reached only when such a Memory appeared after its read.
        -- Nothing changes.
        applied := 'TARGET_CHANGED';
      ELSIF retained.id IS NOT NULL THEN
        -- CORRECTED_TO_EXISTING: no second copy. The target is superseded status-only; this command row (target ->
        -- result = the retained Memory) is its auditable relation.
        IF NOT public.memory_status_only_supersede_v1(p_user_id, target.id) THEN
          RAISE EXCEPTION 'MEMORY_EQUIVALENCE_INTEGRITY' USING ERRCODE='55000'; END IF;
        applied := 'CORRECTED_TO_EXISTING';
        result_id := retained.id;
      ELSE
        SELECT * INTO changed FROM public.server_supersede_memory_v1(
          p_user_id, target.id, p_new_memory_id, p_type, p_content, v_source, p_confidence, p_importance, 'ACTIVE', p_expires_at);
        IF changed.id IS NULL THEN RAISE EXCEPTION 'MEMORY_EQUIVALENCE_INTEGRITY' USING ERRCODE='55000'; END IF;
        result_id := changed.id;
        PERFORM cognition_private.carry_passed_v1(p_user_id, target.id, changed.id); -- ISR-01 (0311)
        -- S8B-03 (0186, E9, C-57): a typed yes to the one-option question that showed the heard correction (old and new)
        -- confirms the new value as heard; the successor stays MACHINE_ASR.
        IF v_origin_voice AND NOT v_turn_voice AND p_answers_command_id IS NOT NULL
           AND pending.outcome = 'CLARIFICATION_REQUIRED' AND cardinality(pending.candidate_memory_ids) = 1 THEN
          v_confirm_memory := changed.id;
          v_confirm_turn := source_row.id;
        END IF;
        IF successor_subject IS NOT NULL THEN
          INSERT INTO public.memory_subject_attributions (memory_id, user_id, subject, basis, command_id)
            VALUES (changed.id, p_user_id, successor_subject, successor_basis, new_command_id);
        END IF;
      END IF;
      -- Unattributed copies of the new value are retired towards the Memory that now holds it.
      FOR member IN SELECT e AS id FROM unnest(equivalents) AS e
                     WHERE applied <> 'TARGET_CHANGED' AND public.memory_subject_v1(p_user_id, e) IS NULL AND e <> result_id ORDER BY e LOOP
        PERFORM public.memory_dispose_equivalent_v1(p_user_id, member.id, new_command_id, result_id, 'RECONFIRMED');
      END LOOP;
      -- Copies of the corrected fact (a legacy duplicate pair) leave with it: UNATTRIBUTED copies, and copies with the
      -- target's own established subject. An UNATTRIBUTED target never retires a SELF or OTHER copy (G-C2, A).
      FOR member IN
        SELECT m.id FROM public.memories m
         WHERE applied <> 'TARGET_CHANGED'
           AND m.user_id=p_user_id AND m.id<>target.id AND m.id<>result_id AND m.type=target.type AND m.status='ACTIVE'
           AND public.memory_equivalence_key_v1(m.content)=target_key
           AND coalesce(public.memory_subject_v1(p_user_id, m.id), target_subject) IS NOT DISTINCT FROM target_subject
         ORDER BY m.id
      LOOP
        PERFORM public.memory_dispose_equivalent_v1(p_user_id, member.id, new_command_id, target.id, 'CORRECTED');
      END LOOP;
    END IF;
-- (moved, end)
END$f$;

-- 2b. The conversation's executor runs it. What is taken out of the core must be, word for word, what the function above holds.
DO $$
DECLARE
  v_core regprocedure := 'public.server_finalize_memory_control_turn_core_v2(uuid,uuid,uuid,uuid,text,text,uuid,uuid,text,text,double precision,double precision,timestamp with time zone,uuid[],uuid,text,uuid,text,text,text,uuid,uuid,uuid)';
  v_definition text := replace(pg_get_functiondef(v_core), E'\r', '');
  v_moved text := (SELECT replace(prosrc, E'\r', '') FROM pg_proc WHERE oid = 'cognition_private.correct_memory_v1'::regproc);
  v_from integer := strpos(v_definition, E'\n  ELSIF p_outcome=''CORRECTED'' THEN\n');
  v_to integer := strpos(v_definition, E'\n  ELSIF p_outcome=''FORGOTTEN'' THEN\n');
  v_branch text;
  v_reply constant text := E'        reply := p_reply_if_existing;\n';
BEGIN
  IF v_from = 0 OR v_to <= v_from THEN RAISE EXCEPTION '0321: the core is not the text this migration edits'; END IF;
  v_from := v_from + length(E'\n  ELSIF p_outcome=''CORRECTED'' THEN\n');
  v_branch := substr(v_definition, v_from, v_to - v_from);
  IF (length(v_branch) - length(replace(v_branch, v_reply, ''))) / length(v_reply) <> 1
     OR rtrim(replace(v_branch, v_reply, ''), E'\n') <> split_part(split_part(v_moved, E'-- (moved)\n', 2), E'\n-- (moved, end)', 1)
  THEN RAISE EXCEPTION '0321: what is moved is not what the core holds'; END IF;
  EXECUTE substr(v_definition, 1, v_from - 1) || $e$    -- 0321: the one correction, the screen's as well.
    SELECT x.applied, x.result_id, x.recorded_target, x.v_confirm_memory, x.v_confirm_turn INTO applied, result_id, recorded_target, v_confirm_memory, v_confirm_turn
      FROM cognition_private.correct_memory_v1(p_user_id, p_target_memory_id, p_new_memory_id, p_type, p_content, p_confidence, p_importance, p_expires_at, p_subject, p_equivalent_memory_id,
             p_answers_command_id, new_command_id, pending, source_row, v_source, v_origin_voice, v_turn_voice) x;
    IF applied = 'CORRECTED_TO_EXISTING' THEN reply := p_reply_if_existing; END IF;
$e$ || substr(v_definition, v_to);
END$$;

-- 3a. What the person does not see of their own facts: as everywhere (0318), except that what only waits for a review because something it rests on was corrected is theirs to see
-- and to correct. While a forgetting is being searched nothing is excepted.
CREATE FUNCTION cognition_private.owner_facts_hidden_v1(p_user_id uuid) RETURNS uuid[] LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT coalesce(array_agg(h), '{}') FROM unnest(cognition_private.owner_hidden_v1(p_user_id, 'MEMORY')) h
   WHERE EXISTS (SELECT 1 FROM cognition_private.unfinished_forgettings_v1(p_user_id)) OR NOT h = ANY ((SELECT cognition_private.held_for_review_v1(p_user_id))::uuid[])
$$;

-- 3. The screen's entry. CORRECTED; UNCHANGED: these are the words it has; CHANGED: it is no longer the fact that was shown, and nothing was done.
CREATE FUNCTION public.server_correct_memory_v1(p_user_id uuid, p_command_id uuid, p_memory_id uuid, p_new_memory_id uuid, p_type text, p_content text, p_confidence double precision,
  p_importance double precision, p_expires_at timestamptz) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_done public.memory_control_commands;
  v_target public.memories;
  v_content text := btrim(p_content);
  r record;
BEGIN
  IF p_user_id IS NULL OR p_command_id IS NULL OR p_new_memory_id IS NULL OR v_content IS NULL OR v_content = '' OR length(v_content) > 280 THEN
    RAISE EXCEPTION 'INVALID_MEMORY_CONTROL_SHAPE' USING ERRCODE = '22023'; END IF;
  -- What the person asks to forget takes the same lock, so what is shown and what is corrected are decided one after the other.
  PERFORM public.memory_equivalence_lock_v1(p_user_id);
  SELECT * INTO v_done FROM public.memory_control_commands c WHERE c.id = p_command_id;
  IF FOUND THEN -- the same tap, sent again (by then the fact it named is no longer shown, and none may be named)
    IF v_done.user_id <> p_user_id OR v_done.session_id IS NOT NULL OR NOT EXISTS (SELECT 1 FROM public.memories m WHERE m.id = v_done.result_memory_id AND public.memory_equivalence_key_v1(m.content) = public.memory_equivalence_key_v1(v_content))
    THEN RAISE EXCEPTION 'INVALID_MEMORY_CONTROL_IDENTITY' USING ERRCODE = '42501'; END IF;
    RETURN 'CORRECTED';
  END IF;
  SELECT * INTO v_target FROM public.memories m WHERE m.id = p_memory_id AND m.user_id = p_user_id AND m.status = 'ACTIVE';
  IF p_memory_id IS NULL OR NOT FOUND OR p_memory_id = ANY (cognition_private.owner_facts_hidden_v1(p_user_id)) THEN RETURN 'CHANGED'; END IF;
  IF btrim(v_target.content) = v_content THEN RETURN 'UNCHANGED'; END IF;
  SELECT x.* INTO r FROM cognition_private.correct_memory_v1(p_user_id, p_memory_id, p_new_memory_id, p_type, v_content, p_confidence, p_importance, p_expires_at, NULL, NULL,
    NULL, p_command_id, NULL::public.memory_control_commands, NULL::public.conversation_turns, 'USER_STATED', false, false) x;
  IF r.applied = 'TARGET_CHANGED' THEN RETURN 'CHANGED'; END IF;
  INSERT INTO public.memory_control_commands (id, user_id, kind, outcome, target_memory_id, result_memory_id) VALUES (p_command_id, p_user_id, 'CORRECT', r.applied, r.recorded_target, r.result_id);
  RETURN 'CORRECTED';
END$$;

-- 3b. The facts that are kept, for the person's own eyes: what is held for a review as well, never what they asked to forget. A sentence whose own facts are all
-- there is not told twice. Newest first.
CREATE FUNCTION public.server_owner_facts_v1(p_user_id uuid) RETURNS TABLE (memory_id uuid, type text, content text, importance double precision, expires_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT m.id, m.type, m.content, m.importance, m.expires_at FROM public.memories m
   WHERE m.user_id = p_user_id AND m.status = 'ACTIVE' AND btrim(m.content) <> '' AND NOT m.id = ANY ((SELECT cognition_private.owner_facts_hidden_v1(p_user_id))::uuid[])
     AND NOT EXISTS (SELECT 1 FROM public.memory_compound_coverages c WHERE c.compound_memory_id = m.id AND c.user_id = p_user_id AND cardinality(c.covering_memory_ids) > 0
                        AND NOT EXISTS (SELECT 1 FROM unnest(c.covering_memory_ids) x WHERE NOT EXISTS (SELECT 1 FROM public.memories k WHERE k.id = x AND k.user_id = p_user_id AND k.status = 'ACTIVE')))
   ORDER BY m.updated_at DESC, m.id LIMIT 500
$$;

-- 4. What reads a command's message or conversation, where there is none.
-- 4a. An older message, read later, does not bring the corrected value back: the correction's own time counts.
SELECT pg_temp.pmc_0321_edit('cognition_private.learn_write_v1'::regproc::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$      SELECT 1 FROM public.memory_control_commands c
        JOIN public.conversation_turns later ON later.id = c.source_turn_id
$e$, 'to', $e$      SELECT 1 FROM public.memory_control_commands c
        LEFT JOIN public.conversation_turns later ON later.id = c.source_turn_id /* 0321 */
$e$),
  jsonb_build_object('from', $e$'CORRECTED','CORRECTED_TO_EXISTING')
         AND public.memory_equivalence_key_v1(m.content) = new_key
         AND (later.created_at, later.id) $e$, 'to', $e$'CORRECTED','CORRECTED_TO_EXISTING')
         AND public.memory_equivalence_key_v1(m.content) = new_key
         AND (coalesce(later.created_at, c.created_at), coalesce(later.id, c.id)) $e$)));
SELECT pg_temp.pmc_0321_edit('public.complete_post_response_personal_capture_write_v8'::regproc::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$      SELECT 1 FROM public.memory_control_commands c
        JOIN public.conversation_turns later ON later.id = c.source_turn_id
$e$, 'to', $e$      SELECT 1 FROM public.memory_control_commands c
        LEFT JOIN public.conversation_turns later ON later.id = c.source_turn_id /* 0321 */
$e$),
  jsonb_build_object('from', $e$'CORRECTED','CORRECTED_TO_EXISTING')
         AND public.memory_equivalence_key_v1(m.content) = new_key
         AND (later.created_at, later.id) $e$, 'to', $e$'CORRECTED','CORRECTED_TO_EXISTING')
         AND public.memory_equivalence_key_v1(m.content) = new_key
         AND (coalesce(later.created_at, c.created_at), coalesce(later.id, c.id)) $e$)));
SELECT pg_temp.pmc_0321_edit('public.complete_post_response_personal_capture_v4'::regproc::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$      SELECT 1 FROM public.memory_control_commands c
        JOIN public.conversation_turns later ON later.id = c.source_turn_id
$e$, 'to', $e$      SELECT 1 FROM public.memory_control_commands c
        LEFT JOIN public.conversation_turns later ON later.id = c.source_turn_id /* 0321 */
$e$),
  jsonb_build_object('from', $e$'CORRECTED','CORRECTED_TO_EXISTING')
         AND m.type = p_types[i] AND public.memory_equivalence_key_v1(m.content) = new_key
         AND (later.created_at, later.id) $e$, 'to', $e$'CORRECTED','CORRECTED_TO_EXISTING')
         AND m.type = p_types[i] AND public.memory_equivalence_key_v1(m.content) = new_key
         AND (coalesce(later.created_at, c.created_at), coalesce(later.id, c.id)) $e$)));
SELECT pg_temp.pmc_0321_edit('public.background_record_memory_v1'::regproc::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$    SELECT 1 FROM public.memory_control_commands c
      JOIN public.conversation_turns later ON later.id = c.source_turn_id
$e$, 'to', $e$    SELECT 1 FROM public.memory_control_commands c
      LEFT JOIN public.conversation_turns later ON later.id = c.source_turn_id /* 0321 */
$e$),
  jsonb_build_object('from', $e$       AND (later.created_at, later.id) > (source_row.created_at, source_row.id))
  THEN$e$, 'to', $e$       AND (coalesce(later.created_at, c.created_at), coalesce(later.id, c.id)) > (source_row.created_at, source_row.id))
  THEN$e$)));
-- 4b. Said on the screen is said somewhere else than in a message that is withheld.
SELECT pg_temp.pmc_0321_edit('cognition_private.memories_of_found_words_v1(uuid)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$'CORRECTED_TO_EXISTING') AND NOT k.source_turn_id = ANY (v_turns))$e$, 'to', $e$'CORRECTED_TO_EXISTING') AND (k.source_turn_id IS NULL /* 0321 */ OR NOT k.source_turn_id = ANY (v_turns)))$e$)));
-- 4c. A wording that waits for a yes about this very fact goes with a correction made on the screen.
SELECT pg_temp.pmc_0321_edit('cognition_private.settle_memory_correction_wording_v1()'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$w.session_id = NEW.session_id AND$e$, 'to', $e$(w.session_id = NEW.session_id OR NEW.session_id IS NULL /* 0321 */) AND$e$)));

-- 5. A deleted conversation: what the person said on the screen does not rest on it.
CREATE FUNCTION cognition_private.said_on_screen_v1(p_user_id uuid) RETURNS uuid[] LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT coalesce(array_agg(DISTINCT c.result_memory_id), '{}') FROM public.memory_control_commands c WHERE c.user_id = p_user_id AND c.session_id IS NULL
$$;
-- (memory_chains_v1, not entering what stands by itself)
CREATE FUNCTION cognition_private.memory_chains_beside_v1(p_user_id uuid, p_ids uuid[], p_beside uuid[]) RETURNS uuid[] LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH RECURSIVE chain(id) AS (
    SELECT m.id FROM public.memories m WHERE m.user_id = p_user_id AND m.id = ANY (p_ids) AND NOT m.id = ANY (p_beside)
    UNION
    SELECT m.id FROM chain c JOIN public.memories m ON m.user_id = p_user_id AND NOT m.id = ANY (p_beside)
       AND (m.supersedes_memory_id = c.id OR m.id = (SELECT x.supersedes_memory_id FROM public.memories x WHERE x.id = c.id)))
  SELECT coalesce(array_agg(id ORDER BY id), '{}'::uuid[]) FROM chain
$$;
SELECT pg_temp.pmc_0321_edit('cognition_private.erasure_memory_supported_v1(uuid,uuid,uuid[])'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$                    AND NOT (k.session_id = ANY (p_sl))
                    AND NOT cognition_private.subject_barred_v1(p_user_id, 'SESSION', k.session_id))$e$, 'to', $e$                    AND (k.session_id IS NULL /* 0321 */ OR (NOT (k.session_id = ANY (p_sl))
                    AND NOT cognition_private.subject_barred_v1(p_user_id, 'SESSION', k.session_id))))$e$)));
SELECT pg_temp.pmc_0321_edit('cognition_private.expand_erasure_v1'::regproc::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$  v_memk uuid[] := '{}';$e$, 'to', $e$  v_own uuid[] := CASE WHEN p_run.subject_kind = 'SESSION' THEN cognition_private.said_on_screen_v1(p_run.user_id) ELSE '{}' END; -- 0321
  v_memk uuid[] := '{}';$e$),
  jsonb_build_object('from', $e$      v_mem := cognition_private.memory_chains_v1(u, v_mem);
$e$, 'to', $e$      v_mem := cognition_private.memory_chains_beside_v1(u, v_mem, v_own); /* 0321 */
$e$),
  jsonb_build_object('from', $e$                    AND NOT cognition_private.memory_source_independent_v1(u, s.memory_id))) x);$e$, 'to', $e$                    AND NOT cognition_private.memory_source_independent_v1(u, s.memory_id))) x WHERE NOT x = ANY (v_own) /* 0321 */);$e$)));
-- The value it replaced is erased with that conversation; the link to it goes first.
SELECT pg_temp.pmc_0321_edit('cognition_private.erasure_detach_kept_origins_v1(cognition_private.erasure_runs)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$  IF cardinality(v_topics) = 0 AND cardinality(v_memories) = 0 THEN RETURN 0; END IF;$e$, 'to', $e$  IF EXISTS (SELECT 1 FROM public.memory_control_commands c WHERE c.user_id = u AND c.session_id IS NULL) THEN -- 0321
    PERFORM pg_catalog.set_config('cognition.origin_detach', pg_catalog.txid_current()::text, true);
    UPDATE public.memories m SET supersedes_memory_id = NULL
     WHERE m.user_id = u AND m.supersedes_memory_id = ANY (cognition_private.erasure_ids_v1(p_run.id, 'MEMORY')) AND NOT m.id = ANY (cognition_private.erasure_ids_v1(p_run.id, 'MEMORY'))
       AND m.id = ANY (cognition_private.said_on_screen_v1(u));
    GET DIAGNOSTICS k = ROW_COUNT; n := n + k;
    UPDATE public.memory_control_commands c SET target_memory_id = NULL
     WHERE c.user_id = u AND c.session_id IS NULL AND c.target_memory_id = ANY (cognition_private.erasure_ids_v1(p_run.id, 'MEMORY')) AND NOT c.result_memory_id = ANY (cognition_private.erasure_ids_v1(p_run.id, 'MEMORY'));
    GET DIAGNOSTICS k = ROW_COUNT; n := n + k;
    PERFORM pg_catalog.set_config('cognition.origin_detach', '', true);
  END IF;
  IF cardinality(v_topics) = 0 AND cardinality(v_memories) = 0 THEN RETURN n; END IF;$e$)));
SELECT pg_temp.pmc_0321_edit('public.guard_historical_canonical_row_preservation_v1()'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$  mutable := CASE TG_TABLE_NAME$e$, 'to', $e$  -- 0321: in the governed erasure's detach alone, a kept Memory loses the link to the one that is erased.
  IF TG_TABLE_NAME = 'memories' AND pg_catalog.current_setting('qandeel.personal_erasure', true) = pg_catalog.txid_current()::text
     AND pg_catalog.current_setting('cognition.origin_detach', true) = pg_catalog.txid_current()::text THEN
    IF personal_data_private.personal_erasure_authorized_v1() AND (to_jsonb(NEW) ->> 'supersedes_memory_id') IS NULL
       AND (to_jsonb(NEW) - 'supersedes_memory_id') = (to_jsonb(OLD) - 'supersedes_memory_id') THEN RETURN NEW; END IF;
  END IF;
  mutable := CASE TG_TABLE_NAME$e$)));
SELECT pg_temp.pmc_0321_edit('public.memory_control_command_facts_immutable_v1()'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$  RAISE EXCEPTION 'MEMORY_CONTROL_COMMAND_IMMUTABLE'$e$, 'to', $e$  IF pg_catalog.current_setting('qandeel.personal_erasure', true) = pg_catalog.txid_current()::text -- 0321: as above
     AND pg_catalog.current_setting('cognition.origin_detach', true) = pg_catalog.txid_current()::text THEN
    IF personal_data_private.personal_erasure_authorized_v1() AND OLD.session_id IS NULL AND NEW.target_memory_id IS NULL
       AND (to_jsonb(NEW) - 'target_memory_id') = (to_jsonb(OLD) - 'target_memory_id') THEN RETURN NEW; END IF;
  END IF;
  RAISE EXCEPTION 'MEMORY_CONTROL_COMMAND_IMMUTABLE'$e$)));

DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['cognition_private.correct_memory_v1', 'cognition_private.owner_facts_hidden_v1', 'cognition_private.said_on_screen_v1', 'cognition_private.memory_chains_beside_v1', 'public.server_correct_memory_v1', 'public.server_owner_facts_v1'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', f::regproc::regprocedure);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role', f::regproc::regprocedure);
    IF f LIKE 'public.%' THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f::regproc::regprocedure); END IF;
  END LOOP;
END$$;
