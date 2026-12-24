-- 0293 - ISR-01 ARC 2 / Stage 5 (contract sections 3.2, 3.5, 3.6; CA-S5-02, CA-S5-09, CA-S5-11): what the reply knows about
--        the shared history and about what the app really did, and the Memory request a reply asks the person to confirm.
--
-- WHY. The reply had no fact about how long ANDEEL has known a person, and it was never told what the app then did with what
-- they said. And a request to forget said on a call, or in words the fixed grammar does not read, was carried out by nothing.
--
-- WHAT THIS ADDS
--   1. public.server_reply_continuity_v1      one read a turn: the days and the number of conversations, and the Memory
--      operations committed for THIS conversation since ANDEEL's own previous reply. A forgotten statement is never returned:
--      FORGOTTEN names nothing. What was kept or corrected is named only while it may still be served (0289's servable set).
--   2. public.server_open_memory_confirmation_v1   opens the EXISTING pending question (0152: CLARIFICATION_REQUIRED) after a
--      reply that understood the person wants something forgotten or a specific item changed. It changes no Memory. The words
--      the reply cites must be the person's own words in this message (0233's comparison): provenance, not a rule of meaning.
--      The next turn answers it through the EXISTING executor, whose deletion, suppression, hearing and equivalence rules are
--      untouched. A turn heard with LOW confidence opens nothing.
--      cognition_private.memory_correction_wordings   how a corrected statement should read, held only until the question is
--      answered or another command of the conversation is recorded; it leaves with the conversation, the consent, any
--      deletion of the person's, and the account.
--   3. The executor on a live call: 0186's core (0249) finalizes a written turn itself; a call's exchange is closed by the
--      call authority (0190), so for a call turn the core commits the same command and answers the reply to be spoken.
--   4. public.call_context_exchanges_v1       its page bound: 24 becomes 200 rows a kind. How much of it a call's reply carries
--      is the caller's token budget; the Safety gate's own window is the same.
--   5. cognition_private.turn_memory_supplies   which Memories a turn's reply was GIVEN (identifiers only, never content), as
--      0213 already records its Readings, so the background reading of the same message starts from what the reply knew. The
--      reply writes it while its turn is open; only that turn's own RUNNING execution reads it, and 0291's read decides again
--      what may still be shown. It leaves with the conversation and the account.

CREATE FUNCTION pg_temp.isr01_0293_edit(p_function regprocedure, p_edits jsonb) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.replace(pg_catalog.pg_get_functiondef(p_function), E'\r', '');
  v_n integer;
  e jsonb;
BEGIN
  FOR e IN SELECT x FROM pg_catalog.jsonb_array_elements(p_edits) x LOOP
    v_n := (length(v_def) - length(replace(v_def, e ->> 'from', ''))) / length(e ->> 'from');
    IF v_n <> (e ->> 'times')::integer THEN RAISE EXCEPTION 'ISR01_0293 % anchor found % times', p_function, v_n; END IF;
    v_def := replace(v_def, e ->> 'from', e ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE SHARED HISTORY AND WHAT WAS COMMITTED
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.server_reply_continuity_v1(p_user_id uuid, p_session_id uuid, p_time_zone text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_zone text;
  v_since timestamptz;
  v_history jsonb;
  v_outcomes jsonb;
  v_forgotten jsonb;
BEGIN
  IF p_user_id IS NULL OR p_session_id IS NULL OR NOT EXISTS (
       SELECT 1 FROM public.conversation_sessions s WHERE s.id = p_session_id AND s.user_id = p_user_id) THEN
    RAISE EXCEPTION 'REPLY_CONTINUITY_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  -- Tried, not looked up: the catalogue of zone names reads every zone file (hundreds of milliseconds on every turn).
  v_zone := coalesce(nullif(p_time_zone, ''), 'UTC');
  BEGIN
    PERFORM pg_catalog.clock_timestamp() AT TIME ZONE v_zone;
  EXCEPTION WHEN invalid_parameter_value THEN
    v_zone := 'UTC';
  END;

  -- A conversation counts once the person was answered in it. This one is not one of the earlier ones.
  SELECT pg_catalog.jsonb_strip_nulls(pg_catalog.jsonb_build_object(
           'knownSince', pg_catalog.to_char(min(t.first_at) AT TIME ZONE v_zone, 'YYYY-MM-DD'),
           'conversations', nullif(count(*), 0),
           'lastTalkedOn', pg_catalog.to_char(max(t.last_at) FILTER (WHERE t.session_id <> p_session_id) AT TIME ZONE v_zone, 'YYYY-MM-DD')))
    INTO v_history
    FROM (SELECT c.session_id, min(c.created_at) AS first_at, max(c.created_at) AS last_at
            FROM public.conversation_turns c
           WHERE c.user_id = p_user_id AND c.role = 'ASSISTANT' AND c.status = 'COMPLETED' GROUP BY c.session_id) t;

  -- ANDEEL's own previous reply here: a reply the app wrote for a Memory command is not one.
  SELECT max(a.created_at) INTO v_since FROM public.conversation_turns a
   WHERE a.session_id = p_session_id AND a.user_id = p_user_id AND a.role = 'ASSISTANT' AND a.status = 'COMPLETED'
     AND NOT EXISTS (SELECT 1 FROM public.memory_control_commands c WHERE c.source_turn_id = a.source_turn_id
                      AND c.outcome NOT IN ('CLARIFICATION_REQUIRED', 'NOT_HEARD_CLEARLY', 'TARGET_NOT_FOUND'));

  IF v_since IS NOT NULL AND cognition_private.knowledge_usable_for_v1(p_user_id) THEN
    WITH named AS (
      -- What the capture of this conversation's turns wrote (its own typed result), or the person's own command.
      SELECT DISTINCT (v.id #>> '{}')::uuid AS id
        FROM public.post_response_intelligence_executions x
        JOIN public.post_response_intelligence_effects f ON f.execution_id = x.id AND f.effect_key = 'UNDERSTANDING_CAPTURE_PROVIDER' AND f.completed_at > v_since
       CROSS JOIN LATERAL pg_catalog.jsonb_array_elements(coalesce(f.result_payload -> 'memoryIds', '[]'::jsonb) || coalesce(f.result_payload -> 'updatedMemoryIds', '[]'::jsonb)) v(id)
       WHERE x.session_id = p_session_id AND x.user_id = p_user_id AND f.result_code = 'UNDERSTANDING_RECORDED'
      UNION
      SELECT c.result_memory_id FROM public.memory_control_commands c
       WHERE c.user_id = p_user_id AND c.session_id = p_session_id AND c.created_at > v_since AND c.result_memory_id IS NOT NULL
    ), kept AS (
      SELECT m.id, m.content, m.supersedes_memory_id, m.created_at FROM public.memories m JOIN named n ON n.id = m.id
       WHERE m.user_id = p_user_id AND m.created_at > v_since
    ), servable AS (
      SELECT x AS id FROM cognition_private.servable_memory_ids_v1(p_user_id, ARRAY(SELECT k.id FROM kept k)) x
    ), rows AS (
      SELECT CASE WHEN k.supersedes_memory_id IS NULL THEN 'KEPT' ELSE 'CORRECTED' END AS outcome, k.content AS what, k.created_at AS at
        FROM kept k JOIN servable s ON s.id = k.id
      UNION ALL
      SELECT CASE WHEN c.outcome = 'FORGOTTEN' THEN 'FORGOTTEN' ELSE 'NOT_DONE' END, NULL, c.created_at
        FROM public.memory_control_commands c
       WHERE c.user_id = p_user_id AND c.session_id = p_session_id AND c.created_at > v_since
         AND c.outcome IN ('FORGOTTEN', 'TARGET_NOT_FOUND', 'TARGET_NOT_SPECIFIED', 'TARGET_CHANGED', 'DECLINED_SENSITIVE', 'NOT_HEARD_CLEARLY')
      UNION ALL
      SELECT 'FORGOTTEN', NULL, b.created_at FROM public.background_memory_commands b
       WHERE b.user_id = p_user_id AND b.session_id = p_session_id AND b.kind = 'FORGET' AND b.created_at > v_since
      UNION ALL
      -- Asked for in a message and not carried out (0291, 1.8), while it is still held. Not what the message's own command
      -- already put to the person.
      SELECT 'NOT_FORGOTTEN', CASE WHEN m.id IN (SELECT cognition_private.servable_memory_ids_v1(p_user_id, ARRAY[m.id])) THEN m.content END, l.created_at
        FROM cognition_private.forgets_left l JOIN public.conversation_turns t ON t.id = l.source_turn_id AND t.session_id = p_session_id
        JOIN public.memories m ON m.id = l.memory_id AND m.user_id = l.user_id AND m.status <> 'DELETED'
       WHERE l.user_id = p_user_id AND l.created_at > v_since
         AND NOT EXISTS (SELECT 1 FROM public.memory_control_commands c WHERE c.source_turn_id = l.source_turn_id AND c.user_id = p_user_id
                          AND (c.target_memory_id = l.memory_id OR l.memory_id = ANY (c.candidate_memory_ids))))
    SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_strip_nulls(pg_catalog.jsonb_build_object('outcome', r.outcome, 'what', r.what)) ORDER BY r.at, r.what)
      INTO v_outcomes FROM rows r;
  END IF;
  -- The messages of this conversation that something since forgotten was formed from: a reply that reaches back to earlier
  -- exchanges (beyond the newest ones) leaves these out. By recorded provenance only - before the erasure the Memory's own
  -- records, after it the marks the erasure left on the evidence - and with them the messages that asked for the forgetting
  -- (0291, asked_deletions). As digests: neither the words nor what they said.
  IF EXISTS (SELECT 1 FROM cognition_private.suppression_marks s WHERE s.user_id = p_user_id) THEN
    WITH gone AS (
      SELECT s.subject_id AS id FROM cognition_private.suppression_marks s WHERE s.user_id = p_user_id AND s.subject_kind = 'MEMORY'
      UNION SELECT d.id FROM cognition_private.owner_deletion_closure_v1(p_user_id) d WHERE d.kind = 'MEMORY'
    ), said AS (
      SELECT x.source_turn_id AS id FROM gone g JOIN public.memory_subject_attributions a ON a.memory_id = g.id AND a.user_id = p_user_id
        JOIN public.post_response_intelligence_executions x ON x.id = a.execution_id
      UNION SELECT e.source_turn_id FROM gone g JOIN cognition_private.memory_evidence_sources e ON e.memory_id = g.id AND e.user_id = p_user_id
      UNION SELECT c.source_turn_id FROM gone g JOIN public.memory_control_commands c ON c.result_memory_id = g.id AND c.user_id = p_user_id
      UNION SELECT b.source_turn_id FROM gone g JOIN public.background_memory_commands b ON b.new_memory_id = g.id AND b.user_id = p_user_id
      UNION SELECT u.source_turn_id FROM cognition_private.suppression_marks s JOIN public.conversation_units u ON u.id = s.subject_id
             WHERE s.user_id = p_user_id AND s.subject_kind = 'UNIT'
      UNION SELECT d.source_turn_id FROM cognition_private.asked_deletions d WHERE d.user_id = p_user_id)
    SELECT pg_catalog.jsonb_agg(DISTINCT pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(t.content, 'UTF8')), 'hex')) INTO v_forgotten
      FROM public.conversation_turns t WHERE t.session_id = p_session_id AND t.user_id = p_user_id AND t.role = 'USER' AND t.id IN (SELECT id FROM said);
  END IF;
  RETURN v_history || pg_catalog.jsonb_build_object('outcomes', coalesce(v_outcomes, '[]'::jsonb), 'forgottenFrom', coalesce(v_forgotten, '[]'::jsonb));
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. A MEMORY REQUEST THE PERSON IS ASKED TO CONFIRM
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE cognition_private.memory_correction_wordings (
  command_id uuid NOT NULL,
  user_id uuid NOT NULL,
  session_id uuid NOT NULL,
  -- The corrected statement as the reply worded it. It becomes a Memory only when the person confirms.
  wording text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
  CONSTRAINT memory_correction_wordings_pk PRIMARY KEY (command_id),
  CONSTRAINT memory_correction_wordings_command_fk FOREIGN KEY (command_id) REFERENCES public.memory_control_commands (id) ON DELETE CASCADE,
  CONSTRAINT memory_correction_wordings_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE,
  CONSTRAINT memory_correction_wordings_session_fk FOREIGN KEY (session_id, user_id) REFERENCES public.conversation_sessions (id, user_id) ON DELETE CASCADE,
  -- PAYLOAD SANITY: the longest marker a reply may carry.
  CONSTRAINT memory_correction_wordings_text_check CHECK (length(btrim(wording)) > 0 AND length(wording) <= 2400)
);
CREATE INDEX memory_correction_wordings_user_idx ON cognition_private.memory_correction_wordings (user_id, session_id);

-- The wording follows a question asked again in the same chain and leaves at any other command of the conversation.
CREATE FUNCTION cognition_private.settle_memory_correction_wording_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.kind = 'CORRECT' AND NEW.answers_command_id IS NOT NULL AND NEW.outcome IN ('CLARIFICATION_REQUIRED', 'SUBJECT_CLARIFICATION_REQUIRED') THEN
    UPDATE cognition_private.memory_correction_wordings w SET command_id = NEW.id WHERE w.command_id = NEW.answers_command_id AND w.user_id = NEW.user_id;
  END IF;
  DELETE FROM cognition_private.memory_correction_wordings w WHERE w.user_id = NEW.user_id AND w.session_id = NEW.session_id AND w.command_id <> NEW.id;
  RETURN NULL;
END$$;
CREATE TRIGGER memory_control_commands_settle_correction_wording AFTER INSERT ON public.memory_control_commands
  FOR EACH ROW EXECUTE FUNCTION cognition_private.settle_memory_correction_wording_v1();

-- Any deletion the person makes (a conversation, a topic, a Memory) and a withdrawal of consent erase every open wording.
CREATE FUNCTION cognition_private.erase_memory_correction_wordings_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  DELETE FROM cognition_private.memory_correction_wordings w WHERE w.user_id = NEW.user_id;
  RETURN NULL;
END$$;
CREATE TRIGGER suppression_marks_erase_memory_correction_wordings AFTER INSERT ON cognition_private.suppression_marks
  FOR EACH ROW EXECUTE FUNCTION cognition_private.erase_memory_correction_wordings_v1();
CREATE TRIGGER consent_heads_erase_memory_correction_wordings AFTER UPDATE ON cognition_private.consent_heads
  FOR EACH ROW WHEN (NEW.consent_state = 'WITHDRAWN' AND OLD.consent_state IS DISTINCT FROM 'WITHDRAWN')
  EXECUTE FUNCTION cognition_private.erase_memory_correction_wordings_v1();

-- OPENED, NOT_HEARD, NOT_FOUND, UNGROUNDED, ALREADY_RECORDED or SOURCE_NOT_READY. No Memory is written, read out or changed.
CREATE FUNCTION public.server_open_memory_confirmation_v1(p_user_id uuid, p_source_turn_id uuid, p_kind text, p_said text,
  p_candidate_memory_ids uuid[], p_wording text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_turn public.conversation_turns;
  v_band text;
  v_said text;
  v_id uuid := pg_catalog.gen_random_uuid();
  v_outcome text;
BEGIN
  IF p_user_id IS NULL OR p_source_turn_id IS NULL OR p_kind IS NULL OR p_kind NOT IN ('FORGET', 'CORRECT') OR p_said IS NULL
     OR p_candidate_memory_ids IS NULL OR pg_catalog.cardinality(p_candidate_memory_ids) > 3
     OR (p_kind = 'CORRECT') <> (p_wording IS NOT NULL)
     OR pg_catalog.cardinality(p_candidate_memory_ids) <> (SELECT count(DISTINCT x) FROM pg_catalog.unnest(p_candidate_memory_ids) x) THEN
    RAISE EXCEPTION 'MEMORY_CONFIRMATION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  -- The exchange, as 0233 reads it: a written turn completed with its reply, or a live call's half whose reply was generated.
  SELECT * INTO v_turn FROM public.conversation_turns t
   WHERE t.id = p_source_turn_id AND t.user_id = p_user_id AND t.role = 'USER' FOR UPDATE;
  IF NOT FOUND
     OR NOT (CASE WHEN EXISTS (SELECT 1 FROM public.conversation_call_turns ct
                               WHERE ct.turn_id = p_source_turn_id AND ct.user_id = p_user_id AND ct.turn_role = 'USER')
                 THEN v_turn.status IN ('GENERATING', 'COMPLETED')
                 ELSE v_turn.status = 'COMPLETED'
                      AND EXISTS (SELECT 1 FROM public.conversation_turns a
                                   WHERE a.source_turn_id = p_source_turn_id AND a.user_id = p_user_id
                                     AND a.role = 'ASSISTANT' AND a.status = 'COMPLETED') END) THEN
    RETURN 'SOURCE_NOT_READY';
  END IF;
  IF EXISTS (SELECT 1 FROM public.memory_control_commands c WHERE c.source_turn_id = p_source_turn_id) THEN RETURN 'ALREADY_RECORDED'; END IF;
  v_said := andeel_reply_intent_private.norm_v1(p_said);
  IF length(v_said) < 2 OR strpos(andeel_reply_intent_private.norm_v1(v_turn.content), v_said) = 0 THEN RETURN 'UNGROUNDED'; END IF;
  IF EXISTS (SELECT 1 FROM pg_catalog.unnest(p_candidate_memory_ids) c
              WHERE NOT EXISTS (SELECT 1 FROM public.memories m WHERE m.id = c AND m.user_id = p_user_id AND m.status IN ('ACTIVE', 'DISABLED'))
                 OR cognition_private.subject_barred_v1(p_user_id, 'MEMORY', c)) THEN
    RAISE EXCEPTION 'INVALID_MEMORY_CONTROL_CANDIDATES' USING ERRCODE = '42501';
  END IF;
  SELECT vs.asr_confidence_band INTO v_band FROM public.conversation_turn_voice_sources vs WHERE vs.turn_id = v_turn.id AND vs.user_id = p_user_id;
  IF FOUND AND v_band NOT IN ('HIGH', 'MEDIUM') THEN v_outcome := 'NOT_HEARD_CLEARLY';
  ELSIF pg_catalog.cardinality(p_candidate_memory_ids) > 0 THEN v_outcome := 'CLARIFICATION_REQUIRED';
  ELSIF p_kind = 'FORGET' THEN v_outcome := 'TARGET_NOT_FOUND';
  ELSE RETURN 'NOT_FOUND';
  END IF;
  INSERT INTO public.memory_control_commands (id, user_id, session_id, source_turn_id, kind, outcome, candidate_memory_ids)
  VALUES (v_id, p_user_id, v_turn.session_id, v_turn.id, p_kind, v_outcome,
          CASE WHEN v_outcome = 'CLARIFICATION_REQUIRED' THEN p_candidate_memory_ids ELSE '{}'::uuid[] END);
  IF v_outcome = 'CLARIFICATION_REQUIRED' AND p_kind = 'CORRECT' THEN
    INSERT INTO cognition_private.memory_correction_wordings (command_id, user_id, session_id, wording) VALUES (v_id, p_user_id, v_turn.session_id, pg_catalog.btrim(p_wording));
  END IF;
  RETURN CASE v_outcome WHEN 'CLARIFICATION_REQUIRED' THEN 'OPENED' WHEN 'NOT_HEARD_CLEARLY' THEN 'NOT_HEARD' ELSE 'NOT_FOUND' END;
END$$;

-- How the correction awaiting this answer should read, or NULL (a question the fixed grammar asked holds none).
CREATE FUNCTION public.server_memory_correction_wording_v1(p_user_id uuid, p_command_id uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT w.wording FROM cognition_private.memory_correction_wordings w WHERE w.command_id = p_command_id AND w.user_id = p_user_id
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. THE EXECUTOR ON A LIVE CALL, AND THE CALL'S PAGE
-- ---------------------------------------------------------------------------------------------------------------------
SELECT pg_temp.isr01_0293_edit(p.oid::regprocedure, pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object('times', 1,
  'from', E'  SELECT f.user_turn, f.assistant_turn INTO finalized_user, finalized_assistant FROM public.finalize_conversation_turn_v2(',
  'to', E'  -- ISR-01 0293: a live call closes its own exchange (0190); the command is committed and its reply is spoken by the call.\n'
     || E'  IF EXISTS (SELECT 1 FROM public.conversation_call_turns ct WHERE ct.turn_id = p_source_turn_id AND ct.user_id = p_user_id AND ct.turn_role = ''USER'') THEN\n'
     || E'    RETURN QUERY SELECT applied, pg_catalog.to_jsonb(source_row), pg_catalog.jsonb_build_object(''content'', reply);\n'
     || E'    RETURN;\n'
     || E'  END IF;\n\n'
     || E'  SELECT f.user_turn, f.assistant_turn INTO finalized_user, finalized_assistant FROM public.finalize_conversation_turn_v2(')))
  FROM pg_catalog.pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = 'server_finalize_memory_control_turn_core_v2';

SELECT pg_temp.isr01_0293_edit('public.call_context_exchanges_v1(uuid,uuid,integer)'::regprocedure, pg_catalog.jsonb_build_array(
  pg_catalog.jsonb_build_object('times', 2, 'from', 'least(greatest(coalesce(p_limit, 0), 0), 24)', 'to', 'least(greatest(coalesce(p_limit, 0), 0), 200)')));

DROP FUNCTION pg_temp.isr01_0293_edit(regprocedure, jsonb);

-- ---------------------------------------------------------------------------------------------------------------------
-- 3b. THE MEMORIES A REPLY WAS GIVEN
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE cognition_private.turn_memory_supplies (
  source_turn_id uuid NOT NULL,
  user_id uuid NOT NULL,
  memory_ids uuid[] NOT NULL,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
  CONSTRAINT turn_memory_supplies_pk PRIMARY KEY (source_turn_id),
  CONSTRAINT turn_memory_supplies_turn_fk FOREIGN KEY (source_turn_id) REFERENCES public.conversation_turns (id) ON DELETE CASCADE,
  CONSTRAINT turn_memory_supplies_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE,
  -- PAYLOAD SANITY: what background_known_memories_v4 accepts.
  CONSTRAINT turn_memory_supplies_bound_check CHECK (cardinality(memory_ids) BETWEEN 1 AND 1024)
);
CREATE INDEX turn_memory_supplies_user_idx ON cognition_private.turn_memory_supplies (user_id);

-- False when the turn is no longer open: nothing was written. The person is the turn's own; another's Memory is refused.
CREATE FUNCTION public.record_turn_memory_supply_v1(p_source_turn_id uuid, p_memory_ids uuid[]) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_owner uuid;
BEGIN
  IF p_source_turn_id IS NULL OR p_memory_ids IS NULL OR cardinality(p_memory_ids) NOT BETWEEN 1 AND 1024
     OR (SELECT count(DISTINCT x) FROM pg_catalog.unnest(p_memory_ids) x) <> cardinality(p_memory_ids) THEN
    RAISE EXCEPTION 'INVALID_MEMORY_SUPPLY' USING ERRCODE = '22023';
  END IF;
  SELECT t.user_id INTO v_owner FROM public.conversation_turns t
   WHERE t.id = p_source_turn_id AND t.role = 'USER' AND t.status = 'GENERATING' FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  IF EXISTS (SELECT 1 FROM pg_catalog.unnest(p_memory_ids) x WHERE NOT EXISTS (SELECT 1 FROM public.memories m WHERE m.id = x AND m.user_id = v_owner)) THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE = '42501';
  END IF;
  INSERT INTO cognition_private.turn_memory_supplies (source_turn_id, user_id, memory_ids) VALUES (p_source_turn_id, v_owner, p_memory_ids)
  ON CONFLICT (source_turn_id) DO NOTHING;
  RETURN true;
END$$;

CREATE FUNCTION public.background_turn_memory_supply_v1(p_source_turn_id uuid) RETURNS uuid[]
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_owner uuid;
BEGIN
  SELECT e.user_id INTO v_owner FROM public.post_response_intelligence_executions e
   WHERE e.source_turn_id = p_source_turn_id AND e.state = 'RUNNING';
  IF v_owner IS NULL THEN RAISE EXCEPTION 'UNDERSTANDING_EXECUTION_NOT_ASSOCIATED' USING ERRCODE = '42501'; END IF;
  RETURN coalesce((SELECT s.memory_ids FROM cognition_private.turn_memory_supplies s WHERE s.source_turn_id = p_source_turn_id AND s.user_id = v_owner), '{}'::uuid[]);
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. PRIVILEGES, ERASURE COVERAGE AND THE DEPLOY GUARD
-- ---------------------------------------------------------------------------------------------------------------------
ALTER TABLE cognition_private.memory_correction_wordings OWNER TO postgres;
ALTER TABLE cognition_private.memory_correction_wordings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON cognition_private.memory_correction_wordings FROM PUBLIC;
ALTER TABLE cognition_private.turn_memory_supplies OWNER TO postgres;
ALTER TABLE cognition_private.turn_memory_supplies ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON cognition_private.turn_memory_supplies FROM PUBLIC;
INSERT INTO account_erasure_private.coverage_registry (relation, coverage) VALUES
  ('cognition_private.memory_correction_wordings', 'ACCOUNT_CASCADE'), ('cognition_private.turn_memory_supplies', 'ACCOUNT_CASCADE');

DO $$
DECLARE
  fn text;
BEGIN
  FOREACH fn IN ARRAY ARRAY['cognition_private.settle_memory_correction_wording_v1()', 'cognition_private.erase_memory_correction_wordings_v1()'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
  END LOOP;
  FOREACH fn IN ARRAY ARRAY['public.server_reply_continuity_v1(uuid,uuid,text)', 'public.server_memory_correction_wording_v1(uuid,uuid)',
      'public.server_open_memory_confirmation_v1(uuid,uuid,text,text,uuid[],text)', 'public.record_turn_memory_supply_v1(uuid,uuid[])',
      'public.background_turn_memory_supply_v1(uuid)'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN EXECUTE format('REVOKE ALL ON FUNCTION %s FROM anon, authenticated', fn); END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', fn); END IF;
  END LOOP;
END$$;

DO $$
DECLARE
  t regclass;
BEGIN
  FOREACH t IN ARRAY ARRAY['cognition_private.memory_correction_wordings'::regclass, 'cognition_private.turn_memory_supplies'::regclass] LOOP
    IF EXISTS (SELECT 1 FROM pg_class c WHERE c.oid = t AND (NOT c.relrowsecurity OR pg_get_userbyid(c.relowner) <> 'postgres')) THEN
      RAISE EXCEPTION 'ISR01_0293_GUARD % is not default-deny', t;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles r WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND has_table_privilege(r.rolname, t, 'SELECT,INSERT,UPDATE,DELETE')) THEN
      RAISE EXCEPTION 'ISR01_0293_GUARD an application role holds a direct privilege on %', t;
    END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_proc p
              WHERE r.rolname IN ('anon', 'authenticated') AND p.pronamespace = 'public'::regnamespace
                AND p.proname IN ('server_reply_continuity_v1', 'server_open_memory_confirmation_v1', 'server_memory_correction_wording_v1', 'record_turn_memory_supply_v1', 'background_turn_memory_supply_v1', 'server_finalize_memory_control_turn_core_v2')
                AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR01_0293_GUARD a client role executes a server command';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_proc p
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND p.pronamespace = 'cognition_private'::regnamespace
                AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR01_0293_GUARD an application role executes a cognition_private internal';
  END IF;
END$$;
