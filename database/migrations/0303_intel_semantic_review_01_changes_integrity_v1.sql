-- 0303 - ISR-01 ARC 2 / Stage 6A, WP6A.0 (execution contract 4.1; Product Owner decisions D-1, D-2; amendment A5; INTEL-46):
--        what a person asks to be changed is carried out once, tied to its own request, and reported as it stands.
--
-- WHY. The confirmed activation showed changes lost although the person's words were clear: an answer given before ANDEEL's question
-- was refused, a corrected fact lost the mark that it is over, and a reply had no way to know what became of a request.
--
-- WHAT THIS CHANGES
--   1. server_resolve_pending_correction_v1: a confirmation or a refusal counts from any message of the person's after the one that
--      proposed the change. "The person moved on" still needs a question that was asked.
--   2. cognition_private.topic_changes_asked: one row for each change of topics a person asked for, opened before it is carried out.
--      It holds identifiers and codes only. What became of the change is never claimed by it: it is read from the act, the open
--      confirmation, or - for a name - the alias written in the same transaction that settles the row.
--   3. server_reply_continuity_v1 also answers `changes` (each request with its topics, the person's own words, and DONE, WAITING or
--      NOT_DONE) and `notWorkedThrough` (earlier messages of this conversation that are not read yet); and it names what the reading
--      and the reflection of this conversation kept or corrected, which it did only for the previous path.
--   4. cognition_private.learn_turn_v1: a corrected fact that was over stays over, unless the person said it holds again.
--   5. server_record_understanding_act_v1: no fixed number of topic changes for a conversation (D-2). `episodeActBound` is still
--      accepted, and means nothing, so that a recovery reference of older code keeps working.
--
-- No row of any person changes.

CREATE FUNCTION pg_temp.isr01_0303_edit(p_function regprocedure, p_edits jsonb) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.replace(pg_catalog.pg_get_functiondef(p_function), E'\r', '');
  v_n integer;
  e jsonb;
BEGIN
  FOR e IN SELECT x FROM pg_catalog.jsonb_array_elements(p_edits) x LOOP
    v_n := (length(v_def) - length(replace(v_def, e ->> 'from', ''))) / length(e ->> 'from');
    IF v_n <> 1 THEN RAISE EXCEPTION 'ISR01_0303 % anchor found % times: %', p_function, v_n, left(e ->> 'from', 80); END IF;
    v_def := replace(v_def, e ->> 'from', e ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. AN ANSWER GIVEN BEFORE THE QUESTION
-- ---------------------------------------------------------------------------------------------------------------------
SELECT pg_temp.isr01_0303_edit('public.server_resolve_pending_correction_v1(uuid,uuid,text,uuid,jsonb)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $q$    -- Only a unit of a turn after the asking reply answers the question.
    IF v_row.asked_at IS NULL OR v_turn_at IS NULL OR v_asked_at IS NULL OR v_turn_at <= v_asked_at THEN$q$,
    'to', $q$    -- ISR-01 (0303): yes or no counts from any message after the one that proposed the change; moving on needs a question.
    IF v_turn_at IS NULL
       OR (p_resolution = 'IGNORE' AND (v_row.asked_at IS NULL OR v_asked_at IS NULL OR v_turn_at <= v_asked_at))
       OR (p_resolution <> 'IGNORE' AND v_turn_at <= (SELECT t.created_at FROM public.conversation_units s JOIN public.conversation_turns t ON t.id = s.source_turn_id
                                                       WHERE s.id = v_row.source_cu_id)) THEN$q$),
  jsonb_build_object('from', $q$    IF v_subjects IS NULL THEN
$q$, 'to', $q$    IF v_subjects IS NULL AND v_row.asked_at IS NULL THEN
      -- What to separate is not clear yet and nobody asked: the question still comes.
      RETURN QUERY SELECT 'NOT_ASKED'::text, 'PENDING'::text, NULL::text; RETURN;
    END IF;
    IF v_subjects IS NULL THEN
$q$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. ONE ROW FOR EACH CHANGE THAT WAS ASKED FOR
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE cognition_private.topic_changes_asked (
  -- The operation's own id: the act's, or the open confirmation's (the act a confirmation becomes carries the same id).
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  session_id uuid NOT NULL,
  -- The person's words that asked for it.
  source_cu_id uuid NOT NULL REFERENCES public.conversation_units(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('SAME_AS', 'NOT_A_TOPIC', 'NOT_PART_OF', 'BELONGS_TO', 'SEPARATE', 'CALL_IT')),
  thread_ids uuid[] NOT NULL CHECK (cardinality(thread_ids) <= 2 AND array_position(thread_ids, NULL) IS NULL),
  -- A name only: set in the transaction that wrote the alias, or that refused it.
  alias_outcome text NULL CHECK (alias_outcome IS NULL OR (kind = 'CALL_IT' AND alias_outcome ~ '^[A-Z][A-Z0-9_]{2,63}$')),
  asked_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
  CONSTRAINT cognition_topic_changes_asked_session_fk FOREIGN KEY (session_id, user_id) REFERENCES public.conversation_sessions(id, user_id) ON DELETE CASCADE
);
CREATE INDEX cognition_topic_changes_asked_session_idx ON cognition_private.topic_changes_asked (session_id, asked_at);
CREATE INDEX cognition_topic_changes_asked_source_idx ON cognition_private.topic_changes_asked (source_cu_id);
CREATE INDEX cognition_topic_changes_asked_user_idx ON cognition_private.topic_changes_asked (user_id);
ALTER TABLE cognition_private.topic_changes_asked OWNER TO postgres;
ALTER TABLE cognition_private.topic_changes_asked ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON cognition_private.topic_changes_asked FROM PUBLIC, anon, authenticated, service_role;
INSERT INTO account_erasure_private.coverage_registry (relation, coverage) VALUES ('cognition_private.topic_changes_asked', 'ACCOUNT_CASCADE');

-- Opened before the change is carried out, so that one interrupted afterwards is known as not done. The same request read again is
-- the same row. p_alias: a name is written, and its row settled, here and in one transaction.
-- OPENED | ALREADY_OPEN | NOT_FOUND (words, or a topic, that are not this person's) | NOT_PERMITTED | the alias writer's own answer.
CREATE FUNCTION public.server_open_topic_change_v1(p_user_id uuid, p_change jsonb, p_alias text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_id uuid;
  v_source uuid;
  v_session uuid;
  v_threads uuid[];
  v_outcome text;
BEGIN
  IF p_user_id IS NULL OR p_change IS NULL OR pg_catalog.jsonb_typeof(p_change) <> 'object' OR pg_catalog.jsonb_typeof(p_change -> 'threadIds') IS DISTINCT FROM 'array'
     OR EXISTS (SELECT 1 FROM pg_catalog.jsonb_object_keys(p_change) k WHERE k NOT IN ('id', 'sessionId', 'sourceCuId', 'kind', 'threadIds'))
     OR (p_alias IS NOT NULL) <> (p_change ->> 'kind' = 'CALL_IT') THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  v_id := (p_change ->> 'id')::uuid; v_session := (p_change ->> 'sessionId')::uuid; v_source := (p_change ->> 'sourceCuId')::uuid;
  v_threads := ARRAY(SELECT x.v::uuid FROM pg_catalog.jsonb_array_elements_text(p_change -> 'threadIds') WITH ORDINALITY x(v, o) ORDER BY x.o);
  PERFORM cognition_private.lock_person_v1(p_user_id, false);
  IF NOT cognition_private.knowledge_usable_for_v1(p_user_id) OR cognition_private.subject_barred_v1(p_user_id, 'SESSION', v_session) THEN RETURN 'NOT_PERMITTED'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.conversation_units u WHERE u.id = v_source AND u.user_id = p_user_id AND u.session_id = v_session AND u.source_role = 'USER')
     OR EXISTS (SELECT 1 FROM unnest(v_threads) t WHERE NOT EXISTS (SELECT 1 FROM public.conversation_threads c WHERE c.id = t AND c.user_id = p_user_id)
                                                       OR cognition_private.subject_barred_v1(p_user_id, 'THREAD', t)) THEN
    RETURN 'NOT_FOUND';
  END IF;
  INSERT INTO cognition_private.topic_changes_asked (id, user_id, session_id, source_cu_id, kind, thread_ids)
    VALUES (v_id, p_user_id, v_session, v_source, p_change ->> 'kind', v_threads) ON CONFLICT (id) DO NOTHING;
  IF NOT FOUND THEN
    IF NOT EXISTS (SELECT 1 FROM cognition_private.topic_changes_asked a WHERE a.id = v_id AND a.user_id = p_user_id) THEN RETURN 'NOT_FOUND'; END IF;
    IF p_alias IS NULL OR EXISTS (SELECT 1 FROM cognition_private.topic_changes_asked a WHERE a.id = v_id AND a.alias_outcome = 'APPLIED') THEN RETURN 'ALREADY_OPEN'; END IF;
  END IF;
  IF p_alias IS NULL THEN RETURN 'OPENED'; END IF;
  SELECT s.outcome INTO v_outcome FROM public.server_set_person_thread_alias_v1(p_user_id, v_threads[1], p_alias) s;
  UPDATE cognition_private.topic_changes_asked a SET alias_outcome = coalesce(v_outcome, 'NOT_APPLIED') WHERE a.id = v_id;
  RETURN coalesce(v_outcome, 'NOT_APPLIED');
END$$;
REVOKE ALL ON FUNCTION public.server_open_topic_change_v1(uuid, jsonb, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.server_open_topic_change_v1(uuid, jsonb, text) TO service_role;

-- The changes of topics asked for in this conversation, as they stand, the newest last. DONE: the act exists (or the name was
-- written). WAITING: its confirmation is open. NOT_DONE: anything else. One a newer request replaced is not listed.
CREATE FUNCTION cognition_private.topic_changes_v1(p_user_id uuid, p_session_id uuid) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT coalesce(pg_catalog.jsonb_agg(x.change ORDER BY x.asked_at, x.id), '[]'::jsonb) FROM (
    SELECT c.id, c.asked_at, pg_catalog.jsonb_strip_nulls(pg_catalog.jsonb_build_object(
             'kind', c.kind,
             'state', CASE WHEN c.alias_outcome = 'APPLIED' OR EXISTS (SELECT 1 FROM cognition_private.understanding_act_revisions r WHERE r.act_id = c.id AND r.user_id = p_user_id) THEN 'DONE'
                           WHEN p.state = 'PENDING' THEN 'WAITING' ELSE 'NOT_DONE' END,
             'topics', (SELECT pg_catalog.jsonb_agg(n.name_text ORDER BY t.o) FROM unnest(c.thread_ids) WITH ORDINALITY t(id, o)
                          CROSS JOIN LATERAL cognition_private.understanding_name_at_v1(p_user_id, t.id, NULL, NULL) n
                         WHERE n.name_text IS NOT NULL AND NOT cognition_private.topic_name_withheld_v1(p_user_id, t.id)),
             'asked', CASE WHEN NOT cognition_private.unit_withheld_v1(p_user_id, u.id) AND NOT cognition_private.subject_barred_v1(p_user_id, 'UNIT', u.id)
                           THEN left(u.committed_text, 300) END)) AS change
      FROM cognition_private.topic_changes_asked c
      JOIN public.conversation_units u ON u.id = c.source_cu_id
      LEFT JOIN cognition_private.pending_corrections p ON p.id = c.id AND p.user_id = c.user_id
     WHERE c.user_id = p_user_id AND c.session_id = p_session_id AND p.outcome_code IS DISTINCT FROM 'SUPERSEDED'
       AND NOT EXISTS (SELECT 1 FROM unnest(c.thread_ids) t WHERE cognition_private.subject_barred_v1(p_user_id, 'THREAD', t))
     ORDER BY c.asked_at DESC, c.id DESC LIMIT 8) x
$$;
REVOKE ALL ON FUNCTION cognition_private.topic_changes_v1(uuid, uuid) FROM PUBLIC, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. WHAT THE REPLY IS TOLD
-- ---------------------------------------------------------------------------------------------------------------------
SELECT pg_temp.isr01_0303_edit('public.server_reply_continuity_v1(uuid,uuid,text)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $q$ AND f.result_code = 'UNDERSTANDING_RECORDED'
$q$, 'to', $q$ AND f.result_code = 'UNDERSTANDING_RECORDED'
      UNION
      -- ISR-01 (0303): what the reading or the reflection of this conversation's own messages wrote (0298, 0299).
      SELECT s.memory_id FROM public.memory_subject_attributions s JOIN public.post_response_intelligence_executions x ON x.id = s.execution_id
       WHERE x.session_id = p_session_id AND x.user_id = p_user_id AND s.user_id = p_user_id
$q$),
  jsonb_build_object('from', $q$  RETURN v_history || $q$, 'to', $q$  -- ISR-01 (0303): each change the person asked for here, as it stands; and their earlier messages that are not read yet.
  IF cognition_private.knowledge_usable_for_v1(p_user_id) THEN
    v_history := v_history || pg_catalog.jsonb_strip_nulls(pg_catalog.jsonb_build_object('changes', nullif(cognition_private.topic_changes_v1(p_user_id, p_session_id), '[]'::jsonb),
      'notWorkedThrough', (SELECT pg_catalog.jsonb_agg(left(w.content, 300) ORDER BY w.created_at, w.id) FROM (
         SELECT t.id, t.content, t.created_at, row_number() OVER (ORDER BY t.created_at DESC, t.id DESC) AS n FROM public.conversation_turns t
          WHERE t.session_id = p_session_id AND t.user_id = p_user_id AND t.role = 'USER' AND t.status <> 'CANCELLED' AND t.content <> '') w
        WHERE w.n BETWEEN 2 AND 4 AND NOT EXISTS (SELECT 1 FROM public.conversation_unit_commit_batches b WHERE b.source_turn_id = w.id))));
  END IF;
  RETURN v_history || $q$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. WHAT WAS OVER STAYS OVER
-- ---------------------------------------------------------------------------------------------------------------------
-- p_correct_holds_again: the corrected facts (by their old ids) that are so again now. The mark carries its own date and origin. A
-- fact that also replaces one still going on is not over.
SELECT pg_temp.isr01_0303_edit('cognition_private.learn_turn_v1(uuid,uuid,jsonb)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $q$  v_result jsonb;
BEGIN$q$, 'to', $q$  v_result jsonb;
  v_over jsonb;
BEGIN$q$),
  jsonb_build_object('from', $q$  PERFORM cognition_private.apply_capture_review_v1(x.id, v_lineage);$q$, 'to', $q$  -- ISR-01 (0303): the corrected facts that are over, as they stand before this message changes anything.
  SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('newId', c2.new_id, 'endedAt', p.ended_at, 'by', p.ended_execution_id)), '[]'::jsonb) INTO v_over
    FROM unnest(v_correct, v_new) c2(old_id, new_id) JOIN public.memory_retrieval_profiles p ON p.memory_id = c2.old_id AND p.user_id = p_user_id AND p.ended_at IS NOT NULL
   WHERE NOT c2.old_id = ANY (cognition_private.command_texts_v1(c, 'p_correct_holds_again')::uuid[])
     AND NOT EXISTS (SELECT 1 FROM pg_catalog.jsonb_array_elements(coalesce(v_lineage -> 'supersedes', '[]'::jsonb)) l, pg_catalog.jsonb_array_elements_text(l -> 'targetIds') o(id)
                      WHERE (l ->> 'memoryId')::uuid = c2.new_id AND NOT EXISTS (SELECT 1 FROM public.memory_retrieval_profiles q WHERE q.memory_id = o.id::uuid AND q.ended_at IS NOT NULL));
  PERFORM cognition_private.apply_capture_review_v1(x.id, v_lineage);$q$),
  jsonb_build_object('from', $q$  PERFORM cognition_private.apply_capture_lineage_v1(x.id, v_lineage);$q$, 'to', $q$  PERFORM cognition_private.apply_capture_lineage_v1(x.id, v_lineage);
  UPDATE public.memory_retrieval_profiles p SET temporal = 'PAST', ended_at = (o.e ->> 'endedAt')::timestamptz, ended_execution_id = (o.e ->> 'by')::uuid
    FROM pg_catalog.jsonb_array_elements(v_over) o(e) WHERE p.memory_id = (o.e ->> 'newId')::uuid AND p.user_id = p_user_id AND p.ended_at IS NULL;$q$)));

SELECT pg_temp.isr01_0303_edit('cognition_private.apply_pending_read_updates_v1(uuid,uuid)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $q$    'p_ended_memory_ids', $q$, 'to', $q$    'p_correct_holds_again', (SELECT coalesce(pg_catalog.jsonb_agg(h.e ->> 'memoryId'), '[]') FROM pg_catalog.jsonb_array_elements(p_updates -> 'corrected') h(e)
                               WHERE h.e -> 'holdsAgain' = 'true'::jsonb),
    'p_ended_memory_ids', $q$)));

-- The reading is shown which stored facts are over (one more column; every other word of the function in force stands).
DO $$
DECLARE
  v_fn regprocedure := 'public.server_read_interpretation_earlier_v1(uuid,uuid,uuid[])'::regprocedure;
  v_def text := pg_catalog.replace(pg_catalog.pg_get_functiondef(v_fn), E'\r', '');
  v_new text;
BEGIN
  v_new := replace(replace(replace(v_def, 'unit_ids uuid[])', 'unit_ids uuid[], ended boolean)'), 'o.item_at, o.unit_ids FROM (', 'o.item_at, o.unit_ids, false FROM ('),
    E'm.created_at, \'{}\'::uuid[]\n', E'm.created_at, \'{}\'::uuid[],\n           EXISTS (SELECT 1 FROM public.memory_retrieval_profiles e WHERE e.memory_id = m.id AND e.ended_at IS NOT NULL)\n');
  IF position('unit_ids uuid[], ended boolean)' in v_new) = 0 OR position('o.unit_ids, false FROM (' in v_new) = 0 OR position('e.ended_at IS NOT NULL)' in v_new) = 0 THEN
    RAISE EXCEPTION 'ISR01_0303 the earlier read: an anchor moved';
  END IF;
  EXECUTE 'DROP FUNCTION ' || v_fn;
  EXECUTE v_new;
  ALTER FUNCTION public.server_read_interpretation_earlier_v1(uuid,uuid,uuid[]) OWNER TO postgres;
  REVOKE ALL ON FUNCTION public.server_read_interpretation_earlier_v1(uuid,uuid,uuid[]) FROM PUBLIC, anon, authenticated;
  GRANT EXECUTE ON FUNCTION public.server_read_interpretation_earlier_v1(uuid,uuid,uuid[]) TO service_role;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. NO FIXED NUMBER OF TOPIC CHANGES (D-2)
-- ---------------------------------------------------------------------------------------------------------------------
SELECT pg_temp.isr01_0303_edit('public.server_record_understanding_act_v1(uuid,jsonb)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $q$      -- PO proof B: the episode's act bound, counted under the episode's lock (what the world read counts as actsThisEpisode).
      IF v_author = 'STEWARDSHIP' AND v_episode IS NOT NULL
         AND (SELECT count(*) FROM cognition_private.decision_records d
               WHERE d.user_id = p_user_id AND d.responsibility = 'STEWARDSHIP' AND d.decision_kind = 'UNDERSTANDING_ACT'
                 AND d.outcome IN ('APPLIED', 'SHADOW_ONLY') AND v_episode = ANY (d.subject_ids))
             >= coalesce((p_act ->> 'episodeActBound')::integer, 3) THEN
        PERFORM cognition_private.act_refuse_v1('STEWARDSHIP_EPISODE_ACT_BOUND');
      END IF;
$q$, 'to', '')));
