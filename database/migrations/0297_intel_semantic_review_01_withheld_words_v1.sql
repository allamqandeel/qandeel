-- 0297 - ISR-01 ARC 2 / Stage 5, Steps 2 and 3 "Unified Intelligence" (contract sections 5 and 6): the FORGETTING foundation.
--
-- 1. One switch per person (unified_people). No row: nothing in this migration applies to them and every function below
--    answers what it answered before. A row that is switched off again keeps what was forgotten withheld: the previous path
--    reads the same words through the same functions.
-- 2. A confirmed forgetting withholds the WORDS as well as the stored fact. The conversation itself is not changed (the
--    person's screen, the units, the map and Replay read what was said); what a MODEL is given reads shown_words_v1.
--      - Which words: named once, by meaning, by ANDEEL reading the conversation (forget_scopes, withheld_words).
--      - FAIL CLOSED: from the confirmation until they are named, EVERY earlier word of that conversation, and every word the
--        person said elsewhere that is not learned yet, is withheld whole.
--      - Never by naming alone, always: the reply that asked, the reply that answered, the request when nothing in it was
--        named, and the message a deleted Memory came from when nothing in it was named.
-- 3. Evidence said before a forgetting may still be learned by work that BEGAN after it (read_starts): the epoch moves so
--    that work already in flight is refused, not so that the rest of a conversation is lost.
--
-- Additive: no row of any person changes.

CREATE FUNCTION pg_temp.isr01_0297_edit(p_function regprocedure, p_edits jsonb) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.replace(pg_catalog.pg_get_functiondef(p_function), E'\r', '');
  v_n integer;
  e jsonb;
BEGIN
  FOR e IN SELECT x FROM pg_catalog.jsonb_array_elements(p_edits) x LOOP
    v_n := (length(v_def) - length(replace(v_def, e ->> 'from', ''))) / length(e ->> 'from');
    IF v_n <> coalesce((e ->> 'count')::integer, 1) THEN RAISE EXCEPTION 'ISR01_0297 % anchor found % times: %', p_function, v_n, e ->> 'from'; END IF;
    v_def := replace(v_def, e ->> 'from', e ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. TABLES
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE cognition_private.unified_people (
  user_id uuid PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  enabled boolean NOT NULL,
  -- When the person first entered the unified path: what was said before it was learned by the previous one.
  since timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
  changed_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp()
);

-- A message whose stretch Reflection has learned (0299 writes it, in the learning transaction).
CREATE TABLE cognition_private.learned_turns (
  turn_id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  session_id uuid NOT NULL,
  learned_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
  CONSTRAINT cognition_learned_turns_session_fk FOREIGN KEY (session_id, user_id) REFERENCES public.conversation_sessions(id, user_id) ON DELETE CASCADE
);
CREATE INDEX cognition_learned_turns_session ON cognition_private.learned_turns (session_id);

-- The person's epoch when the reading of a message (or its learning) began.
CREATE TABLE cognition_private.read_starts (
  turn_id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  session_id uuid NOT NULL,
  epoch bigint NOT NULL CHECK (epoch >= 1),
  CONSTRAINT cognition_read_starts_session_fk FOREIGN KEY (session_id, user_id) REFERENCES public.conversation_sessions(id, user_id) ON DELETE CASCADE
);

CREATE TABLE cognition_private.forget_scopes (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  session_id uuid NOT NULL,
  request_turn_id uuid NOT NULL,
  confirm_turn_id uuid,
  confirmed_at timestamptz,
  state text NOT NULL CHECK (state IN ('REQUESTED', 'CONFIRMED', 'DECLINED')),
  -- The words were named (possibly none beyond the ones always withheld).
  named_at timestamptz,
  attempts integer NOT NULL DEFAULT 0,
  -- Not looked for again before this: one worker at a time, and a growing pause after each try that found nothing.
  retry_at timestamptz NOT NULL DEFAULT '-infinity',
  -- The messages the deleted Memories came from.
  origin_turn_ids uuid[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
  CONSTRAINT cognition_forget_scopes_confirmed CHECK ((state = 'CONFIRMED') = (confirmed_at IS NOT NULL)),
  CONSTRAINT cognition_forget_scopes_session_fk FOREIGN KEY (session_id, user_id) REFERENCES public.conversation_sessions(id, user_id) ON DELETE CASCADE
);
CREATE INDEX cognition_forget_scopes_user ON cognition_private.forget_scopes (user_id, state);

-- Where the forgotten matter stands in a message: a place, never the words. No span: the whole message.
CREATE TABLE cognition_private.withheld_words (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  scope_id uuid NOT NULL REFERENCES cognition_private.forget_scopes(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  turn_id uuid NOT NULL,
  span_start integer,
  span_end integer,
  CONSTRAINT cognition_withheld_words_span CHECK ((span_start IS NULL AND span_end IS NULL) OR (span_start >= 0 AND span_end > span_start))
);
CREATE INDEX cognition_withheld_words_turn ON cognition_private.withheld_words (turn_id);

INSERT INTO account_erasure_private.coverage_registry (relation, coverage) VALUES
  ('cognition_private.unified_people', 'ACCOUNT_CASCADE'), ('cognition_private.learned_turns', 'ACCOUNT_CASCADE'),
  ('cognition_private.read_starts', 'ACCOUNT_CASCADE'), ('cognition_private.forget_scopes', 'ACCOUNT_CASCADE'),
  ('cognition_private.withheld_words', 'ACCOUNT_CASCADE');

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. THE SWITCH
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION cognition_private.unified_v1(p_user_id uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM cognition_private.unified_people u WHERE u.user_id = p_user_id AND u.enabled)
$$;

-- The whole new path or the whole previous one. On only where every responsibility it stands on is ACTIVE.
CREATE FUNCTION public.server_set_unified_v1(p_user_id uuid, p_enabled boolean) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF p_user_id IS NULL OR p_enabled IS NULL THEN RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  IF p_enabled AND (SELECT count(*) FROM cognition_private.activation_modes m WHERE m.user_id = p_user_id AND m.mode = 'ACTIVE'
                     AND m.responsibility IN ('INTERPRETATION', 'CONSOLIDATION', 'STEWARDSHIP', 'READING_FORMATION')) <> 4 THEN
    RETURN 'PREREQUISITES_NOT_ACTIVE';
  END IF;
  INSERT INTO cognition_private.unified_people AS u (user_id, enabled) VALUES (p_user_id, p_enabled)
  ON CONFLICT (user_id) DO UPDATE SET enabled = EXCLUDED.enabled, changed_at = pg_catalog.clock_timestamp();
  RETURN CASE WHEN p_enabled THEN 'ENABLED' ELSE 'DISABLED' END;
END$$;

CREATE FUNCTION public.server_unified_v1(p_user_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$ SELECT cognition_private.unified_v1(p_user_id) $$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. WHAT A MODEL IS GIVEN OF A MESSAGE
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION cognition_private.withheld_mark_v1() RETURNS text LANGUAGE sql IMMUTABLE SET search_path = '' AS $$ SELECT '[removed at their request]'::text $$;

-- The places of one message a model is not given: a row with a NULL span is the whole message. No row: nothing is withheld.
-- `p_but`: the forgetting whose words are being found reads its own; what was found for the others stays withheld from it.
CREATE FUNCTION cognition_private.withheld_spans_but_v1(p_turn_id uuid, p_but uuid) RETURNS TABLE (span_start integer, span_end integer)
LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH t AS (SELECT x.id, x.user_id, x.session_id, x.role, x.source_turn_id, x.created_at FROM public.conversation_turns x WHERE x.id = p_turn_id),
  s AS MATERIALIZED (SELECT f.* FROM cognition_private.forget_scopes f JOIN t ON t.user_id = f.user_id WHERE f.state = 'CONFIRMED' AND (p_but IS NULL OR (f.id <> p_but AND f.named_at IS NOT NULL)))
  SELECT w.span_start, w.span_end FROM s JOIN cognition_private.withheld_words w ON w.scope_id = s.id WHERE w.turn_id = p_turn_id
  UNION ALL
  SELECT NULL, NULL FROM t, s
   WHERE -- the reply that asked, and the one that answered
         (t.role = 'ASSISTANT' AND t.source_turn_id IN (s.request_turn_id, s.confirm_turn_id))
      -- the message that confirmed: a "yes" that may name the matter again
      OR t.id = s.confirm_turn_id
      -- the request itself, and the message a deleted Memory came from: whole, unless their words were named
      OR (s.named_at IS NOT NULL AND (t.id = s.request_turn_id OR t.id = ANY (s.origin_turn_ids))
          AND NOT EXISTS (SELECT 1 FROM cognition_private.withheld_words w WHERE w.scope_id = s.id AND w.turn_id = t.id))
      -- not named yet: everything of that conversation up to the confirmation, and everything elsewhere that is not learned
      OR (s.named_at IS NULL AND t.created_at <= s.confirmed_at
          AND (t.session_id = s.session_id OR t.id = ANY (s.origin_turn_ids)
               OR (t.created_at >= (SELECT p.since FROM cognition_private.unified_people p WHERE p.user_id = t.user_id)
                   AND NOT EXISTS (SELECT 1 FROM cognition_private.learned_turns l WHERE l.turn_id = coalesce(t.source_turn_id, t.id)))))
$$;
CREATE FUNCTION cognition_private.withheld_spans_v1(p_turn_id uuid) RETURNS TABLE (span_start integer, span_end integer)
LANGUAGE sql STABLE SET search_path = '' AS $$ SELECT w.span_start, w.span_end FROM cognition_private.withheld_spans_but_v1(p_turn_id, NULL) w $$;

CREATE FUNCTION cognition_private.forgetting_confirmed_v1(p_user_id uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM cognition_private.forget_scopes f WHERE f.user_id = p_user_id AND f.state = 'CONFIRMED')
$$;

-- The words of a message as a model is given them: the words themselves, or the mark where something was removed.
CREATE FUNCTION cognition_private.shown_words_but_v1(p_user_id uuid, p_turn_id uuid, p_content text, p_but uuid) RETURNS text
LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE
  v_out text := '';
  v_at integer := 0;
  r record;
BEGIN
  IF p_content IS NULL OR NOT cognition_private.forgetting_confirmed_v1(p_user_id) THEN RETURN p_content; END IF;
  IF EXISTS (SELECT 1 FROM cognition_private.withheld_spans_but_v1(p_turn_id, p_but) w WHERE w.span_start IS NULL) THEN RETURN cognition_private.withheld_mark_v1(); END IF;
  FOR r IN SELECT w.span_start AS s, w.span_end AS e FROM cognition_private.withheld_spans_but_v1(p_turn_id, p_but) w ORDER BY 1, 2 LOOP
    CONTINUE WHEN r.e <= v_at;
    IF r.s > v_at THEN v_out := v_out || substring(p_content FROM v_at + 1 FOR r.s - v_at); END IF;
    IF r.s >= v_at THEN v_out := v_out || cognition_private.withheld_mark_v1(); END IF;
    v_at := r.e;
  END LOOP;
  IF v_at = 0 THEN RETURN p_content; END IF;
  RETURN v_out || substring(p_content FROM v_at + 1);
END$$;
CREATE FUNCTION cognition_private.shown_words_v1(p_user_id uuid, p_turn_id uuid, p_content text) RETURNS text
LANGUAGE sql STABLE SET search_path = '' AS $$ SELECT cognition_private.shown_words_but_v1(p_user_id, p_turn_id, p_content, NULL) $$;

-- Does a committed unit hold withheld words? (Its text is one place of its message.)
CREATE FUNCTION cognition_private.unit_withheld_v1(p_user_id uuid, p_unit_id uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT cognition_private.forgetting_confirmed_v1(p_user_id) AND EXISTS (
    SELECT 1 FROM public.conversation_units u CROSS JOIN LATERAL cognition_private.withheld_spans_v1(u.source_turn_id) w
     WHERE u.id = p_unit_id AND u.user_id = p_user_id AND (w.span_start IS NULL OR (w.span_start < u.source_span_end AND w.span_end > u.source_span_start)))
$$;
CREATE FUNCTION cognition_private.shown_unit_v1(p_user_id uuid, p_unit_id uuid, p_text text) RETURNS text
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT CASE WHEN cognition_private.unit_withheld_v1(p_user_id, p_unit_id) THEN cognition_private.withheld_mark_v1() ELSE p_text END
$$;

-- A topic whose name may hold a forgotten matter: words that placed it were withheld since the name was given.
CREATE FUNCTION cognition_private.topic_name_withheld_v1(p_user_id uuid, p_thread_id uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT cognition_private.forgetting_confirmed_v1(p_user_id) AND EXISTS (
    SELECT 1 FROM cognition_private.projected_unit_results_v1(NULL, NULL) x
     WHERE x.thread_id = p_thread_id AND x.user_id = p_user_id AND cognition_private.unit_withheld_v1(p_user_id, x.cu_id))
    AND NOT EXISTS (
    SELECT 1 FROM cognition_private.understanding_revisions r
     WHERE r.thread_id = p_thread_id AND r.user_id = p_user_id AND r.revision_kind = 'NAME'
       AND r.committed_at > (SELECT max(f.confirmed_at) FROM cognition_private.forget_scopes f WHERE f.user_id = p_user_id AND f.state = 'CONFIRMED'))
    AND NOT EXISTS (
    SELECT 1 FROM public.conversation_thread_aliases a
     WHERE a.thread_id = p_thread_id AND a.user_id = p_user_id
       AND a.created_at > (SELECT max(f.confirmed_at) FROM cognition_private.forget_scopes f WHERE f.user_id = p_user_id AND f.state = 'CONFIRMED'))
$$;

-- The one read of a conversation's withheld words for a server that already holds its messages. Nothing withheld: no row.
CREATE FUNCTION public.server_withheld_words_v1(p_user_id uuid, p_session_id uuid) RETURNS TABLE (turn_id uuid, words text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF p_user_id IS NULL OR p_session_id IS NULL THEN RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  IF NOT cognition_private.forgetting_confirmed_v1(p_user_id) THEN RETURN; END IF;
  RETURN QUERY SELECT x.id, x.shown FROM (
    SELECT t.id, t.content, cognition_private.shown_words_v1(p_user_id, t.id, t.content) AS shown
      FROM public.conversation_turns t WHERE t.session_id = p_session_id AND t.user_id = p_user_id) x
   WHERE x.shown IS DISTINCT FROM x.content;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. THE REQUEST, THE CONFIRMATION, THE NAMING
-- ---------------------------------------------------------------------------------------------------------------------
-- What was asked and not learned yet is still a forgetting: the pending question may stand with no Memory behind it.
DO $$
DECLARE
  v_def text := (SELECT pg_get_constraintdef(c.oid) FROM pg_constraint c WHERE c.conrelid = 'public.memory_control_commands'::regclass AND c.conname = 'memory_control_commands_shape_check');
BEGIN
  IF v_def IS NULL OR v_def !~ '^CHECK \(' THEN RAISE EXCEPTION 'ISR01_0297 the command shape check is not the known one'; END IF;
  ALTER TABLE public.memory_control_commands DROP CONSTRAINT memory_control_commands_shape_check;
  EXECUTE 'ALTER TABLE public.memory_control_commands ADD CONSTRAINT memory_control_commands_shape_check CHECK ((' || substring(v_def FROM 7)
    || $c$) OR (kind = 'FORGET' AND target_memory_id IS NULL AND result_memory_id IS NULL AND cardinality(candidate_memory_ids) = 0
        AND ((outcome = 'CLARIFICATION_REQUIRED') OR (outcome = 'TARGET_NOT_FOUND' AND answers_command_id IS NOT NULL))))$c$;
END$$;

SELECT pg_temp.isr01_0297_edit('public.server_open_memory_confirmation_v1(uuid,uuid,text,text,uuid[],text)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$ELSIF p_kind = 'FORGET' THEN v_outcome := 'TARGET_NOT_FOUND';$e$,
    'to', $e$ELSIF p_kind = 'FORGET' THEN v_outcome := CASE WHEN cognition_private.unified_v1(p_user_id) THEN 'CLARIFICATION_REQUIRED' ELSE 'TARGET_NOT_FOUND' END;$e$)));

-- The messages a Memory came from: what recorded it, what it was told in, and the command that kept it.
CREATE FUNCTION cognition_private.memory_origin_turns_v1(p_user_id uuid, p_memory_ids uuid[]) RETURNS uuid[]
LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH RECURSIVE chain AS (
    SELECT m.id, m.supersedes_memory_id FROM public.memories m WHERE m.user_id = p_user_id AND m.id = ANY (p_memory_ids)
    UNION SELECT m.id, m.supersedes_memory_id FROM public.memories m JOIN chain c ON m.id = c.supersedes_memory_id WHERE m.user_id = p_user_id)
  SELECT coalesce(array_agg(DISTINCT x.id), '{}') FROM (
    SELECT e.source_turn_id AS id FROM chain c JOIN public.memory_subject_attributions a ON a.memory_id = c.id AND a.user_id = p_user_id
      JOIN public.post_response_intelligence_executions e ON e.id = a.execution_id
    UNION SELECT s.source_turn_id FROM chain c JOIN cognition_private.memory_evidence_sources s ON s.memory_id = c.id AND s.user_id = p_user_id
    UNION SELECT k.source_turn_id FROM chain c JOIN public.memory_control_commands k ON k.result_memory_id = c.id AND k.user_id = p_user_id) x
   WHERE x.id IS NOT NULL
$$;

-- The first message of a chain of questions: the one that asked.
CREATE FUNCTION cognition_private.forget_scope_of_v1(p_user_id uuid, p_command_id uuid) RETURNS uuid
LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH RECURSIVE up AS (
    SELECT c.id, c.answers_command_id, 0 AS depth FROM public.memory_control_commands c WHERE c.id = p_command_id AND c.user_id = p_user_id
    UNION ALL SELECT c.id, c.answers_command_id, u.depth + 1 FROM public.memory_control_commands c JOIN up u ON c.id = u.answers_command_id WHERE u.depth < 32)
  SELECT u.id FROM up u ORDER BY u.depth DESC LIMIT 1
$$;

CREATE FUNCTION cognition_private.record_forget_scope_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_scope uuid;
  v_confirmed boolean := NEW.outcome = 'FORGOTTEN' OR (NEW.outcome = 'TARGET_NOT_FOUND' AND NEW.answers_command_id IS NOT NULL);
BEGIN
  IF NOT EXISTS (SELECT 1 FROM cognition_private.unified_people u WHERE u.user_id = NEW.user_id) THEN RETURN NULL; END IF;
  v_scope := cognition_private.forget_scope_of_v1(NEW.user_id, NEW.id);
  IF NEW.outcome = 'CLARIFICATION_REQUIRED' OR v_confirmed THEN
    INSERT INTO cognition_private.forget_scopes (id, user_id, session_id, request_turn_id, state)
    SELECT v_scope, NEW.user_id, NEW.session_id, c.source_turn_id, 'REQUESTED' FROM public.memory_control_commands c WHERE c.id = v_scope
    ON CONFLICT (id) DO NOTHING;
  END IF;
  IF v_confirmed THEN
    UPDATE cognition_private.forget_scopes f
       SET state = 'CONFIRMED', confirm_turn_id = NEW.source_turn_id,
           confirmed_at = pg_catalog.clock_timestamp(),
           origin_turn_ids = cognition_private.memory_origin_turns_v1(NEW.user_id, ARRAY(
             SELECT NEW.target_memory_id WHERE NEW.target_memory_id IS NOT NULL
             UNION SELECT d.memory_id FROM public.memory_equivalence_dispositions d WHERE d.command_id = NEW.id AND d.disposition = 'FORGOTTEN')),
           -- A stored fact whose messages were not part of what was read for the naming is read again.
           named_at = CASE WHEN NEW.target_memory_id IS NOT NULL AND NOT (cognition_private.memory_origin_turns_v1(NEW.user_id, ARRAY[NEW.target_memory_id]) <@ f.origin_turn_ids)
                           THEN NULL ELSE f.named_at END
     WHERE f.id = v_scope;
  ELSIF NEW.outcome = 'CLARIFICATION_DECLINED' THEN
    UPDATE cognition_private.forget_scopes f SET state = 'DECLINED' WHERE f.id = v_scope AND f.state = 'REQUESTED';
  END IF;
  RETURN NULL;
END$$;
CREATE TRIGGER memory_control_commands_record_forget_scope AFTER INSERT ON public.memory_control_commands
  FOR EACH ROW WHEN (NEW.kind = 'FORGET') EXECUTE FUNCTION cognition_private.record_forget_scope_v1();

-- A confirmed forgetting with no stored fact still moves the person's epoch, in its own step as every forgetting does (0249).
CREATE FUNCTION cognition_private.bind_unlearned_forget_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_head cognition_private.consent_heads;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM cognition_private.forget_scopes f WHERE f.confirm_turn_id = NEW.source_turn_id AND f.user_id = NEW.user_id) THEN RETURN NULL; END IF;
  PERFORM cognition_private.begin_person_deletion_v1(NEW.user_id);
  v_head := cognition_private.lock_person_v1(NEW.user_id, true);
  IF cognition_private.replayed_command_v1(NEW.user_id, NEW.id, 'SUPPRESS') IS NULL THEN
    PERFORM cognition_private.advance_v1(NEW.user_id, NEW.id, 'SUPPRESS', v_head.consent_state, v_head.consent_version);
  END IF;
  RETURN NULL;
END$$;
CREATE CONSTRAINT TRIGGER memory_control_commands_cognition_unlearned_forget_binds AFTER INSERT ON public.memory_control_commands
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
  WHEN (NEW.kind = 'FORGET' AND NEW.outcome = 'TARGET_NOT_FOUND' AND NEW.answers_command_id IS NOT NULL) EXECUTE FUNCTION cognition_private.bind_unlearned_forget_v1();

-- A Memory deleted anywhere else (the app's own list): no request to read, so the messages it came from, whole.
CREATE FUNCTION cognition_private.withhold_origin_of_deleted_memory_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM cognition_private.unified_people u WHERE u.user_id = NEW.user_id) THEN RETURN NULL; END IF;
  INSERT INTO cognition_private.forget_scopes (id, user_id, session_id, request_turn_id, confirm_turn_id, state, confirmed_at, named_at, origin_turn_ids)
  SELECT pg_catalog.gen_random_uuid(), NEW.user_id, t.session_id, t.id, NULL, 'CONFIRMED', pg_catalog.clock_timestamp(), pg_catalog.clock_timestamp(), ARRAY[t.id]
    FROM (SELECT pg_catalog.unnest(cognition_private.memory_origin_turns_v1(NEW.user_id, ARRAY[NEW.subject_id])) AS id
          -- a forgetting the background carried out: the message that asked for it too
          UNION SELECT b.source_turn_id FROM public.background_memory_commands b WHERE b.user_id = NEW.user_id AND b.kind = 'FORGET' AND b.target_memory_id = NEW.subject_id) o
    JOIN public.conversation_turns t ON t.id = o.id AND t.user_id = NEW.user_id
   WHERE NOT EXISTS (SELECT 1 FROM cognition_private.forget_scopes f WHERE f.user_id = NEW.user_id AND f.state = 'CONFIRMED' AND t.id = ANY (f.origin_turn_ids));
  RETURN NULL;
END$$;
CREATE TRIGGER suppression_marks_withhold_origin AFTER INSERT ON cognition_private.suppression_marks
  FOR EACH ROW WHEN (NEW.subject_kind = 'MEMORY') EXECUTE FUNCTION cognition_private.withhold_origin_of_deleted_memory_v1();

-- One forgetting whose words are not named yet, with the messages to look in, oldest first. The person's exact words, but for what
-- another forgetting already withholds (`shown`: the message as it may be given): this is the one reading that finds them. Newest first within the budget; what does not fit is withheld whole when the rest is named.
CREATE FUNCTION public.server_claim_forget_scope_v1(p_scope_id uuid, p_user_id uuid, p_token_budget integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_scope cognition_private.forget_scopes;
  v_origins uuid[];
  v_turns jsonb;
BEGIN
  IF p_token_budget IS NULL OR p_token_budget NOT BETWEEN 1024 AND 262144 THEN RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  SELECT * INTO v_scope FROM cognition_private.forget_scopes f
   WHERE f.named_at IS NULL AND f.retry_at <= pg_catalog.clock_timestamp() AND f.state IN ('REQUESTED', 'CONFIRMED') AND (p_scope_id IS NULL OR f.id = p_scope_id) AND (p_user_id IS NULL OR f.user_id = p_user_id)
     -- In the order they were asked: until an earlier one is named, everything of that time is withheld, also from this reading.
     AND NOT EXISTS (SELECT 1 FROM cognition_private.forget_scopes g WHERE g.user_id = f.user_id AND g.named_at IS NULL AND g.state = 'CONFIRMED' AND g.created_at < f.created_at)
     AND (p_user_id IS NOT NULL OR p_scope_id IS NOT NULL OR f.state = 'CONFIRMED' OR f.created_at > CURRENT_TIMESTAMP - interval '1 day')
   ORDER BY f.state, f.attempts, f.created_at LIMIT 1 FOR UPDATE SKIP LOCKED;
  IF NOT FOUND THEN RETURN NULL; END IF;
  UPDATE cognition_private.forget_scopes f SET attempts = f.attempts + 1,
         retry_at = pg_catalog.clock_timestamp() + LEAST(interval '1 hour', interval '1 minute' * pg_catalog.power(2, LEAST(f.attempts, 10))) WHERE f.id = v_scope.id;
  -- Before the confirmation: the facts the question named.
  v_origins := CASE WHEN v_scope.state = 'CONFIRMED' THEN v_scope.origin_turn_ids ELSE cognition_private.memory_origin_turns_v1(v_scope.user_id,
    (SELECT c.candidate_memory_ids FROM public.memory_control_commands c WHERE c.id = v_scope.id)) END;
  WITH scope AS (
    SELECT t.id, t.role, t.content, t.created_at, t.session_id
      FROM public.conversation_turns t
     WHERE t.user_id = v_scope.user_id AND t.role IN ('USER', 'ASSISTANT') AND t.content <> '' AND t.status <> 'CANCELLED'
       AND t.created_at <= coalesce(v_scope.confirmed_at, pg_catalog.clock_timestamp())
       AND (t.session_id = v_scope.session_id
            OR t.session_id IN (SELECT o.session_id FROM public.conversation_turns o WHERE o.id = ANY (v_origins) AND o.user_id = v_scope.user_id)
            OR (t.created_at >= (SELECT u.since FROM cognition_private.unified_people u WHERE u.user_id = v_scope.user_id)
                AND NOT EXISTS (SELECT 1 FROM cognition_private.learned_turns l WHERE l.turn_id = coalesce(t.source_turn_id, t.id))))
  ), sized AS (
    SELECT s.*, sum(cognition_private.estimated_item_tokens_v1(s.content)) OVER (ORDER BY (s.id = v_scope.request_turn_id OR s.id = ANY (v_origins)) DESC, s.created_at DESC, s.id) AS running FROM scope s)
  SELECT coalesce(jsonb_agg(jsonb_build_object('turnId', z.id, 'role', z.role, 'content', z.content, 'fits', z.running <= p_token_budget) ORDER BY z.created_at, z.id), '[]'::jsonb)
    INTO v_turns FROM sized z;
  RETURN jsonb_build_object('scopeId', v_scope.id, 'userId', v_scope.user_id, 'sessionId', v_scope.session_id, 'requestTurnId', v_scope.request_turn_id,
    'confirmed', v_scope.state = 'CONFIRMED', 'originTurnIds', to_jsonb(v_origins),
    'turns', (SELECT coalesce(jsonb_agg(e - 'fits' || CASE WHEN w.shown = e ->> 'content' THEN '{}'::jsonb ELSE jsonb_build_object('shown', w.shown) END ORDER BY o), '[]'::jsonb)
                FROM jsonb_array_elements(v_turns) WITH ORDINALITY x(e, o)
                CROSS JOIN LATERAL (SELECT cognition_private.shown_words_but_v1(v_scope.user_id, (e ->> 'turnId')::uuid, e ->> 'content', v_scope.id) AS shown) w WHERE (e ->> 'fits')::boolean),
    'unread', (SELECT coalesce(jsonb_agg(e -> 'turnId'), '[]'::jsonb) FROM jsonb_array_elements(v_turns) e WHERE NOT (e ->> 'fits')::boolean));
END$$;

-- The words were named. `p_words`: [{turnId, start, end}] - no start: the whole message.
CREATE FUNCTION public.server_name_forgotten_words_v1(p_scope_id uuid, p_user_id uuid, p_origin_turn_ids uuid[], p_words jsonb) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_scope cognition_private.forget_scopes;
BEGIN
  IF p_words IS NULL OR jsonb_typeof(p_words) <> 'array' OR p_origin_turn_ids IS NULL THEN RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  SELECT * INTO v_scope FROM cognition_private.forget_scopes f WHERE f.id = p_scope_id AND f.user_id = p_user_id FOR UPDATE;
  IF NOT FOUND OR v_scope.state = 'DECLINED' OR v_scope.named_at IS NOT NULL THEN RETURN 'NO_OP'; END IF;
  -- Confirmed meanwhile, of a fact whose messages this naming did not read: it is read again.
  IF NOT (v_scope.origin_turn_ids <@ p_origin_turn_ids) THEN
    UPDATE cognition_private.forget_scopes f SET retry_at = '-infinity' WHERE f.id = p_scope_id;
    RETURN 'READ_AGAIN';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(p_words) w LEFT JOIN public.conversation_turns t ON t.id = (w ->> 'turnId')::uuid AND t.user_id = p_user_id
              WHERE t.id IS NULL OR ((w ->> 'start') IS NOT NULL AND ((w ->> 'start')::integer < 0 OR (w ->> 'end')::integer <= (w ->> 'start')::integer OR (w ->> 'end')::integer > char_length(t.content)))) THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  INSERT INTO cognition_private.withheld_words (scope_id, user_id, turn_id, span_start, span_end)
  SELECT DISTINCT p_scope_id, p_user_id, (w ->> 'turnId')::uuid, (w ->> 'start')::integer, (w ->> 'end')::integer FROM jsonb_array_elements(p_words) w;
  UPDATE cognition_private.forget_scopes f SET named_at = pg_catalog.clock_timestamp(),
         origin_turn_ids = CASE WHEN f.state = 'CONFIRMED' THEN f.origin_turn_ids ELSE p_origin_turn_ids END WHERE f.id = p_scope_id;
  RETURN 'NAMED';
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. EVIDENCE SAID BEFORE A FORGETTING, WORK BEGUN AFTER IT
-- ---------------------------------------------------------------------------------------------------------------------
-- Reading (or learning) these messages begins now. `withheld`: one of them holds withheld words.
CREATE FUNCTION public.server_read_begin_v1(p_user_id uuid, p_turn_ids uuid[]) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_epoch bigint;
BEGIN
  IF p_user_id IS NULL OR p_turn_ids IS NULL OR cardinality(p_turn_ids) NOT BETWEEN 1 AND 4096 OR array_position(p_turn_ids, NULL) IS NOT NULL THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM cognition_private.unified_people u WHERE u.user_id = p_user_id) THEN RETURN jsonb_build_object('unified', false, 'withheld', false); END IF;
  SELECT coalesce((SELECT h.epoch FROM cognition_private.consent_heads h WHERE h.user_id = p_user_id), 1) INTO v_epoch;
  INSERT INTO cognition_private.read_starts AS s (turn_id, user_id, session_id, epoch)
  SELECT t.id, t.user_id, t.session_id, v_epoch FROM public.conversation_turns t WHERE t.id = ANY (p_turn_ids) AND t.user_id = p_user_id
  ON CONFLICT (turn_id) DO UPDATE SET epoch = EXCLUDED.epoch;
  RETURN jsonb_build_object('unified', cognition_private.unified_v1(p_user_id), 'epoch', v_epoch,
    'withheld', EXISTS (SELECT 1 FROM unnest(p_turn_ids) t(id) CROSS JOIN LATERAL cognition_private.withheld_spans_v1(t.id) w));
END$$;

-- Everything since the evidence was given was a forgetting, and the work that uses it began after the last of them.
CREATE FUNCTION cognition_private.begun_after_forgetting_v1(p_user_id uuid, p_evidence_id uuid, p_given_at bigint, p_head bigint) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM cognition_private.read_starts s WHERE s.turn_id = p_evidence_id AND s.user_id = p_user_id AND s.epoch = p_head)
     AND p_head - p_given_at = (SELECT count(*) FROM cognition_private.consent_events v
                                 WHERE v.user_id = p_user_id AND v.act = 'SUPPRESS' AND v.epoch_after > p_given_at AND v.epoch_after <= p_head)
$$;
SELECT pg_temp.isr01_0297_edit('cognition_private.evidence_fence_v1(uuid,uuid[],uuid[],jsonb,boolean)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', 'IF v_stamp.epoch <> v_head.epoch THEN', 'to', 'IF v_stamp.epoch <> v_head.epoch AND NOT cognition_private.begun_after_forgetting_v1(p_user_id, v_id, v_stamp.epoch, v_head.epoch) THEN'),
  jsonb_build_object('from', 'ELSIF v_head.epoch <> 1 THEN', 'to', 'ELSIF v_head.epoch <> 1 AND NOT cognition_private.begun_after_forgetting_v1(p_user_id, v_id, 1, v_head.epoch) THEN')));

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. EVERY READER THAT FEEDS A MODEL
-- ---------------------------------------------------------------------------------------------------------------------
-- The person's own call context (their token): the same answer through a definer that reads for auth.uid() alone.
CREATE FUNCTION public.shown_words_v1(p_turn_id uuid, p_content text) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT CASE WHEN t.user_id IS NULL THEN p_content ELSE cognition_private.shown_words_v1(t.user_id, p_turn_id, p_content) END
    FROM (SELECT 1) one LEFT JOIN public.conversation_turns t ON t.id = p_turn_id AND t.content = p_content
$$;
SELECT pg_temp.isr01_0297_edit(p.oid::regprocedure, jsonb_build_array(
  jsonb_build_object('count', x.n, 'from', x.f, 'to', x.t)))
  FROM (VALUES ('call_context_exchanges_v1', 2, 'u.content, a.content', 'public.shown_words_v1(u.id, u.content), public.shown_words_v1(a.id, a.content)'),
               ('call_turn_retrieval_v1', 1, 'u.content, a.content', 'public.shown_words_v1(u.id, u.content), public.shown_words_v1(a.id, a.content)'),
               ('get_conversation_focus_runtime_context_v1', 1, $f$'committed_text', cu.committed_text$f$, $f$'committed_text', cognition_private.shown_unit_v1(p_user_id, cu.id, cu.committed_text)$f$)) x(name, n, f, t)
  JOIN pg_proc p ON p.proname = x.name AND p.pronamespace = 'public'::regnamespace;
SELECT pg_temp.isr01_0297_edit('cognition_private.consolidation_units_v1(uuid,uuid[])'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $f$'text', x.committed_text$f$, 'to', $f$'text', cognition_private.shown_unit_v1(p_user_id, x.id, x.committed_text)$f$)));
SELECT pg_temp.isr01_0297_edit('cognition_private.evidence_statement_readable_v1(uuid,uuid)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', 'AND cognition_private.evidence_item_refusal_v1(i.id) IS NULL',
    'to', E'AND cognition_private.evidence_item_refusal_v1(i.id) IS NULL\n       AND NOT (cognition_private.forgetting_confirmed_v1(p_user_id) AND EXISTS (SELECT 1 FROM cognition_private.evidence_references w WHERE w.item_id = i.id AND cognition_private.unit_withheld_v1(p_user_id, w.cu_id)))')));
-- A topic's name, in every reader that gives it to a model: the person's own alias too, when it was given before the forgetting.
SELECT pg_temp.isr01_0297_edit(f, jsonb_build_array(
  jsonb_build_object('from', $f$n.name_source <> 'USER_ALIAS' AND cognition_private.sensitive_inference_excluded_v1(p_user_id, 'THREAD_NAME', t.id)$f$,
    'to', $f$(n.name_source <> 'USER_ALIAS' AND cognition_private.sensitive_inference_excluded_v1(p_user_id, 'THREAD_NAME', t.id)) OR cognition_private.topic_name_withheld_v1(p_user_id, t.id)$f$)))
  FROM unnest(ARRAY['public.server_read_interpretation_topics_v1(uuid,uuid)', 'cognition_private.consolidation_topics_v1(uuid)',
                    'cognition_private.stewardship_topic_texts_v1(uuid,uuid[])', 'public.server_read_stewardship_world_v1(uuid,uuid,uuid)']::regprocedure[]) f;
SELECT pg_temp.isr01_0297_edit('public.server_read_understanding_current_v1(uuid,uuid[])'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', 'SELECT t.id, n.name_text,', 'to', 'SELECT t.id, CASE WHEN cognition_private.topic_name_withheld_v1(p_user_id, t.id) THEN NULL ELSE n.name_text END,')));
SELECT pg_temp.isr01_0297_edit('public.read_my_andeel_capability_availability_v1(uuid)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', 'WHERE n.name IS NOT NULL', 'to', 'WHERE n.name IS NOT NULL AND NOT cognition_private.topic_name_withheld_v1(v_user, n.thread_id)')));
SELECT pg_temp.isr01_0297_edit('public.server_read_call_attention_threads_v1(uuid,uuid,integer)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', 'WHERE coalesce(al.alias, qn.name_text, gw.wording) IS NOT NULL', 'to', 'WHERE coalesce(al.alias, qn.name_text, gw.wording) IS NOT NULL AND NOT cognition_private.topic_name_withheld_v1(p_user_id, t.id)')));
-- A name held for a question not answered yet: the question is asked without it.
SELECT pg_temp.isr01_0297_edit('public.server_read_pending_correction_v1(uuid,uuid)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', 'p.proposed_name, p.name_source', 'to', $f$CASE WHEN w.withheld THEN NULL ELSE p.proposed_name END, CASE WHEN w.withheld THEN NULL ELSE p.name_source END$f$),
  jsonb_build_object('from', 'FROM cognition_private.pending_corrections p', 'to', $f$FROM cognition_private.pending_corrections p
      CROSS JOIN LATERAL (SELECT cognition_private.forgetting_confirmed_v1(p_user_id)
        AND (EXISTS (SELECT 1 FROM unnest(p.subject_cu_ids || p.source_cu_id) c WHERE cognition_private.unit_withheld_v1(p_user_id, c))
             OR EXISTS (SELECT 1 FROM unnest(p.thread_ids) c WHERE cognition_private.topic_name_withheld_v1(p_user_id, c))) AS withheld) w$f$)));
SELECT pg_temp.isr01_0297_edit('public.server_read_sensitive_inference_review_v1(uuid,text,uuid,integer)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', 'array_agg(w.committed_text ORDER BY', 'to', 'array_agg(cognition_private.shown_unit_v1(p_user_id, w.id, w.committed_text) ORDER BY'),
  jsonb_build_object('from', $f$AND NOT cognition_private.sensitive_inference_excluded_v1(p_user_id, 'THREAD_NAME', n.thread_id)$f$,
    'to', $f$AND NOT cognition_private.sensitive_inference_excluded_v1(p_user_id, 'THREAD_NAME', n.thread_id) AND NOT cognition_private.topic_name_withheld_v1(p_user_id, n.thread_id)$f$)));

-- What the reply is told: a confirmed forgetting of something not learned yet is a forgetting.
SELECT pg_temp.isr01_0297_edit('public.server_reply_continuity_v1(uuid,uuid,text)'::regprocedure, jsonb_build_array(
  -- (the app wrote the reply to that yes: it is not ANDEEL's own previous one)
  jsonb_build_object('from', $f$AND c.outcome NOT IN ('CLARIFICATION_REQUIRED', 'NOT_HEARD_CLEARLY', 'TARGET_NOT_FOUND'))$f$,
    'to', $f$AND (c.outcome NOT IN ('CLARIFICATION_REQUIRED', 'NOT_HEARD_CLEARLY', 'TARGET_NOT_FOUND') OR (c.outcome = 'TARGET_NOT_FOUND' AND c.answers_command_id IS NOT NULL)))$f$),
  jsonb_build_object('from', $f$SELECT CASE WHEN c.outcome = 'FORGOTTEN' THEN 'FORGOTTEN' ELSE 'NOT_DONE' END, NULL, c.created_at$f$,
    'to', $f$SELECT CASE WHEN c.outcome = 'FORGOTTEN' OR EXISTS (SELECT 1 FROM cognition_private.forget_scopes g WHERE g.confirm_turn_id = c.source_turn_id AND g.state = 'CONFIRMED') THEN 'FORGOTTEN' ELSE 'NOT_DONE' END, NULL, c.created_at$f$)));
DROP FUNCTION pg_temp.isr01_0297_edit(regprocedure, jsonb);

-- ---------------------------------------------------------------------------------------------------------------------
-- 7. PRIVILEGES
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN SELECT unnest(ARRAY['unified_people', 'learned_turns', 'read_starts', 'forget_scopes', 'withheld_words']) AS t LOOP
    EXECUTE format('ALTER TABLE cognition_private.%I OWNER TO postgres', r.t);
    EXECUTE format('ALTER TABLE cognition_private.%I ENABLE ROW LEVEL SECURITY', r.t);
    EXECUTE format('REVOKE ALL ON cognition_private.%I FROM PUBLIC, anon, authenticated, service_role', r.t);
  END LOOP;
  FOR r IN SELECT p.oid::regprocedure::text AS f, n.nspname AS s FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
            WHERE (n.nspname = 'cognition_private' AND p.proname IN ('unified_v1', 'withheld_mark_v1', 'withheld_spans_v1', 'forgetting_confirmed_v1', 'shown_words_v1',
                     'unit_withheld_v1', 'shown_unit_v1', 'topic_name_withheld_v1', 'memory_origin_turns_v1', 'forget_scope_of_v1', 'record_forget_scope_v1',
                     'bind_unlearned_forget_v1', 'withhold_origin_of_deleted_memory_v1', 'begun_after_forgetting_v1', 'withheld_spans_but_v1', 'shown_words_but_v1'))
               OR (n.nspname = 'public' AND p.proname IN ('server_set_unified_v1', 'server_unified_v1', 'server_withheld_words_v1', 'server_claim_forget_scope_v1',
                     'server_name_forgotten_words_v1', 'server_read_begin_v1', 'shown_words_v1')) LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', r.f);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role', r.f);
    IF r.s = 'public' THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', r.f);
      IF r.f LIKE '%shown_words_v1%' THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', r.f); END IF;
    END IF;
  END LOOP;
END$$;
