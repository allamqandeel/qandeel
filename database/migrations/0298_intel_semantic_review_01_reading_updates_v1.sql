-- 0298 - ISR-01 ARC 2 / Stage 5, Steps 2 and 3 "Unified Intelligence" (contract sections 3 and 5): what the person changed takes
-- effect when their message is READ, not when it is reflected on.
--
-- The one reading of a message (Step 2) also says which stored facts, among those it was shown, the person corrected or said are
-- over. server_apply_read_updates_v1 applies them at once. The writes are the capture's own (0223 / 0228 / 0290 / 0291: the
-- person's lock, origin before the message, the voice band, the supersession, the person label, the lineage), taken from the
-- functions in force and separated from the post-response effect ledger, so that Reflection (0299) can use the same writes in
-- its own transaction. The functions the previous path runs are not changed.
--
-- Additive: no row of any person changes.

CREATE FUNCTION pg_temp.isr01_0298_copy(p_function regprocedure, p_edits jsonb) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.replace(pg_catalog.pg_get_functiondef(p_function), E'\r', '');
  v_n integer;
  e jsonb;
BEGIN
  FOR e IN SELECT x FROM pg_catalog.jsonb_array_elements(p_edits) x LOOP
    v_n := (length(v_def) - length(replace(v_def, e ->> 'from', ''))) / length(e ->> 'from');
    IF v_n <> coalesce((e ->> 'count')::integer, 1) THEN RAISE EXCEPTION 'ISR01_0298 % anchor found % times: %', p_function, v_n, e ->> 'from'; END IF;
    v_def := replace(v_def, e ->> 'from', e ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

-- The capture's writes, answering what they wrote (identifiers) instead of completing the effect.
SELECT pg_temp.isr01_0298_copy((SELECT p.oid::regprocedure FROM pg_proc p WHERE p.proname = 'complete_post_response_personal_capture_write_v8'), jsonb_build_array(
  jsonb_build_object('from', 'FUNCTION public.complete_post_response_personal_capture_write_v8(', 'to', 'FUNCTION cognition_private.learn_write_v1('),
  jsonb_build_object('from', E'\n RETURNS text\n', 'to', E'\n RETURNS jsonb\n'),
  jsonb_build_object('from', $q$   WHERE id = p_execution_id AND state = 'RUNNING' FOR UPDATE;
  IF NOT FOUND OR NOT EXISTS (
       SELECT 1 FROM public.post_response_intelligence_effects f
        WHERE f.execution_id = p_execution_id AND f.effect_key = 'UNDERSTANDING_CAPTURE_PROVIDER' AND f.state = 'CLAIMED') THEN
    RETURN 'NO_OP';
  END IF;
$q$, 'to', $q$   WHERE id = p_execution_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'LEARNING_SOURCE_UNAVAILABLE' USING ERRCODE = '55000'; END IF;
$q$),
  jsonb_build_object('from', $q$  UPDATE public.post_response_intelligence_effects
     SET state = 'COMPLETED', completed_at = CURRENT_TIMESTAMP,
         result_code = CASE WHEN cardinality(created_ids) + cardinality(indexed_ids) + cardinality(updated_ids) + cardinality(retired_ids) = 0
           THEN 'NO_UNDERSTANDING_RECORDED' ELSE 'UNDERSTANDING_RECORDED' END,
         result_payload = CASE WHEN cardinality(created_ids) + cardinality(indexed_ids) + cardinality(updated_ids) + cardinality(retired_ids) = 0
           THEN CASE WHEN skipped_count = 0 THEN NULL ELSE jsonb_build_object('skippedOperations', skipped_count) END
           ELSE jsonb_build_object('memoryIds', to_jsonb(created_ids::text[]), 'indexedMemoryIds', to_jsonb(indexed_ids::text[]),
                                   'updatedMemoryIds', to_jsonb(updated_ids::text[]), 'retiredMemoryIds', to_jsonb(retired_ids::text[]))
                || CASE WHEN skipped_count = 0 THEN '{}'::jsonb ELSE jsonb_build_object('skippedOperations', skipped_count) END END
   WHERE execution_id = p_execution_id AND effect_key = 'UNDERSTANDING_CAPTURE_PROVIDER' AND state = 'CLAIMED';
  IF NOT FOUND THEN RAISE EXCEPTION 'UNDERSTANDING_CAPTURE_COMPLETION_LOST' USING ERRCODE='55000'; END IF;
  RETURN 'COMPLETED';
$q$, 'to', $q$  RETURN jsonb_build_object('memoryIds', to_jsonb(created_ids::text[]), 'updatedMemoryIds', to_jsonb(updated_ids::text[]),
                            'retiredMemoryIds', to_jsonb(retired_ids::text[]), 'skipped', skipped_count);
$q$)));

SELECT pg_temp.isr01_0298_copy((SELECT p.oid::regprocedure FROM pg_proc p WHERE p.proname = 'complete_post_response_personal_capture_core_v8'), jsonb_build_array(
  jsonb_build_object('from', 'FUNCTION public.complete_post_response_personal_capture_core_v8(', 'to', 'FUNCTION cognition_private.learn_core_v1('),
  jsonb_build_object('from', E'\n RETURNS text\n', 'to', E'\n RETURNS jsonb\n'),
  jsonb_build_object('from', $q$  v_result text;$q$, 'to', $q$  v_result jsonb;$q$),
  jsonb_build_object('from', $q$  IF NOT public.post_response_owner_fence_v1(p_execution_id, p_attempt, 'UNDERSTANDING_CAPTURE_PROVIDER') THEN RETURN 'NO_OP'; END IF;
$q$, 'to', ''),
  jsonb_build_object('from', 'public.complete_post_response_personal_capture_write_v8(', 'to', 'cognition_private.learn_write_v1('),
  jsonb_build_object('from', $q$  IF v_result = 'COMPLETED' THEN$q$, 'to', $q$  IF v_result IS NOT NULL THEN$q$),
  jsonb_build_object('from', $q$               AND m.id IN (SELECT r.id::uuid FROM public.post_response_intelligence_effects e,
                                   jsonb_array_elements_text(coalesce(e.result_payload -> 'updatedMemoryIds', '[]'::jsonb)) r(id)
                             WHERE e.execution_id = p_execution_id AND e.effect_key = 'UNDERSTANDING_CAPTURE_PROVIDER')
$q$, 'to', $q$               AND m.id IN (SELECT r.id::uuid FROM jsonb_array_elements_text(v_result -> 'updatedMemoryIds') r(id))
$q$)));
REVOKE ALL ON FUNCTION cognition_private.learn_write_v1 FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION cognition_private.learn_core_v1 FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION cognition_private.command_texts_v1(p_command jsonb, p_key text) RETURNS text[]
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT ARRAY(SELECT x.v FROM pg_catalog.jsonb_array_elements_text(coalesce(p_command -> p_key, '[]'::jsonb)) WITH ORDINALITY x(v, o) ORDER BY x.o)
$$;
REVOKE ALL ON FUNCTION cognition_private.command_texts_v1(jsonb, text) FROM PUBLIC, anon, authenticated, service_role;

-- One message's facts, written by the capture's own writes with their provenance. The command is the capture command, field
-- by field (post-response-intelligence.repository.ts), as one object. The caller holds the transaction and its fence.
CREATE FUNCTION cognition_private.learn_turn_v1(p_user_id uuid, p_turn_id uuid, c jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  x public.post_response_intelligence_executions;
  v_ids uuid[] := cognition_private.command_texts_v1(c, 'p_memory_ids')::uuid[];
  v_names text[] := cognition_private.command_texts_v1(c, 'p_person_names');
  v_relations text[] := cognition_private.command_texts_v1(c, 'p_person_relations');
  v_correct uuid[] := cognition_private.command_texts_v1(c, 'p_correct_memory_ids')::uuid[];
  v_new uuid[] := cognition_private.command_texts_v1(c, 'p_correct_new_ids')::uuid[];
  v_correct_names text[] := cognition_private.command_texts_v1(c, 'p_correct_person_names');
  v_correct_relations text[] := cognition_private.command_texts_v1(c, 'p_correct_person_relations');
  v_subjects text[] := cognition_private.command_texts_v1(c, 'p_subjects');
  v_unlabelled uuid[];
  v_lineage jsonb := c -> 'p_lineage';
  v_result jsonb;
BEGIN
  IF NOT coalesce(cognition_private.capture_lineage_shape_valid_v2(v_lineage), false) THEN
    RAISE EXCEPTION 'INVALID_CAPTURE_LINEAGE' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO x FROM public.post_response_intelligence_executions e WHERE e.source_turn_id = p_turn_id AND e.user_id = p_user_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'LEARNING_SOURCE_UNAVAILABLE' USING ERRCODE = '55000'; END IF;
  v_unlabelled := cognition_private.capture_unlabelled_v1(v_ids, v_subjects, v_names, v_relations);
  PERFORM cognition_private.apply_capture_review_v1(x.id, v_lineage);
  v_result := cognition_private.learn_core_v1(x.id, v_ids, cognition_private.command_texts_v1(c, 'p_types'),
    cognition_private.command_texts_v1(c, 'p_contents'), cognition_private.command_texts_v1(c, 'p_importances')::double precision[],
    cognition_private.command_texts_v1(c, 'p_expires_at')::timestamptz[], cognition_private.command_texts_v1(c, 'p_slots'),
    cognition_private.command_texts_v1(c, 'p_temporals'), v_subjects, v_names,
    cognition_private.capture_relations_for_v4_v1(v_ids, v_relations, v_unlabelled),
    cognition_private.command_texts_v1(c, 'p_index_memory_ids')::uuid[], cognition_private.command_texts_v1(c, 'p_index_slots'),
    cognition_private.command_texts_v1(c, 'p_index_temporals'), cognition_private.command_texts_v1(c, 'p_term_memory_ids')::uuid[],
    cognition_private.command_texts_v1(c, 'p_terms'), cognition_private.command_texts_v1(c, 'p_reaffirmed_memory_ids')::uuid[],
    cognition_private.command_texts_v1(c, 'p_ended_memory_ids')::uuid[], '{}'::uuid[],
    v_correct, v_new, cognition_private.command_texts_v1(c, 'p_correct_types'), cognition_private.command_texts_v1(c, 'p_correct_contents'),
    cognition_private.command_texts_v1(c, 'p_correct_importances')::double precision[], cognition_private.command_texts_v1(c, 'p_correct_slots'),
    cognition_private.command_texts_v1(c, 'p_correct_temporals'), v_correct_names, v_correct_relations,
    cognition_private.command_texts_v1(c, 'p_confirmed_memory_ids')::uuid[], x.attempt_count);
  PERFORM cognition_private.apply_capture_person_labels_v1(x.id, v_unlabelled, v_correct, v_new, v_correct_names, v_correct_relations);
  PERFORM cognition_private.apply_capture_lineage_v1(x.id, v_lineage);
  RETURN v_result;
END$$;
REVOKE ALL ON FUNCTION cognition_private.learn_turn_v1(uuid, uuid, jsonb) FROM PUBLIC, anon, authenticated, service_role;

-- What one reading changed in the stored knowledge: applied once per message. `pending` holds the change only while the
-- message has no post-response record to carry its provenance yet (a call half is read while the reply is still being given);
-- it is applied, and cleared, the moment that record exists.
CREATE TABLE cognition_private.read_updates (
  turn_id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  session_id uuid NOT NULL,
  applied integer NOT NULL CHECK (applied >= 0),
  pending jsonb NULL,
  recorded_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
  CONSTRAINT cognition_read_updates_session_fk FOREIGN KEY (session_id, user_id) REFERENCES public.conversation_sessions(id, user_id) ON DELETE CASCADE
);
ALTER TABLE cognition_private.read_updates OWNER TO postgres;
ALTER TABLE cognition_private.read_updates ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON cognition_private.read_updates FROM PUBLIC, anon, authenticated, service_role;
INSERT INTO account_erasure_private.coverage_registry (relation, coverage) VALUES ('cognition_private.read_updates', 'ACCOUNT_CASCADE');

-- APPLIED, NO_OP (not a unified person, already applied, a hearing the capture lets change nothing) or DISCARDED (the fence: a
-- consent, deletion or forgetting since the reading began). Only corrections and endings of what is stored: a new fact is
-- Reflection's to write. p_updates: { corrected: [{ memoryId, newId, statement, temporal, terms, alsoIds }], ended: [id] }. The
-- corrected fact keeps its kind, weight, slot, owner and person label; ANDEEL gives only what is true instead.
-- WAITING: kept until the message's post-response record exists.
CREATE FUNCTION public.server_apply_read_updates_v1(p_user_id uuid, p_turn_id uuid, p_updates jsonb) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_turn public.conversation_turns;
BEGIN
  IF p_user_id IS NULL OR p_turn_id IS NULL OR p_updates IS NULL OR pg_catalog.jsonb_typeof(p_updates -> 'corrected') IS DISTINCT FROM 'array'
     OR pg_catalog.jsonb_typeof(p_updates -> 'ended') IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  IF NOT cognition_private.unified_v1(p_user_id) THEN RETURN 'NO_OP'; END IF;
  SELECT * INTO v_turn FROM public.conversation_turns t WHERE t.id = p_turn_id AND t.user_id = p_user_id AND t.role = 'USER';
  IF NOT FOUND THEN RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  IF cognition_private.evidence_fence_v1(p_user_id, ARRAY[p_turn_id], '{}'::uuid[],
       pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object('kind', 'SESSION', 'id', v_turn.session_id)), true) <> 'PROCEED' THEN
    RETURN 'DISCARDED';
  END IF;
  IF EXISTS (SELECT 1 FROM public.conversation_turn_voice_sources v WHERE v.turn_id = p_turn_id AND v.asr_confidence_band IS DISTINCT FROM 'HIGH') THEN RETURN 'NO_OP'; END IF;
  INSERT INTO cognition_private.read_updates (turn_id, user_id, session_id, applied, pending) VALUES (p_turn_id, p_user_id, v_turn.session_id, 0, p_updates)
    ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN RETURN 'NO_OP'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.post_response_intelligence_executions x WHERE x.source_turn_id = p_turn_id AND x.user_id = p_user_id) THEN RETURN 'WAITING'; END IF;
  RETURN cognition_private.apply_pending_read_updates_v1(p_user_id, p_turn_id);
END$$;
REVOKE ALL ON FUNCTION public.server_apply_read_updates_v1(uuid, uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.server_apply_read_updates_v1(uuid, uuid, jsonb) TO service_role;

CREATE FUNCTION cognition_private.apply_pending_read_updates_v1(p_user_id uuid, p_turn_id uuid) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  p_updates jsonb;
  v_session uuid;
  v_result jsonb;
  v_command jsonb;
  v_also uuid[];
BEGIN
  SELECT u.pending, u.session_id INTO p_updates, v_session FROM cognition_private.read_updates u WHERE u.turn_id = p_turn_id AND u.user_id = p_user_id FOR UPDATE;
  IF p_updates IS NULL THEN RETURN 'NO_OP'; END IF;
  UPDATE cognition_private.read_updates u SET pending = NULL WHERE u.turn_id = p_turn_id;
  IF cognition_private.evidence_fence_v1(p_user_id, ARRAY[p_turn_id], '{}'::uuid[],
       pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object('kind', 'SESSION', 'id', v_session)), true) <> 'PROCEED' THEN
    RETURN 'DISCARDED';
  END IF;
  v_also := ARRAY(SELECT a.id::uuid FROM pg_catalog.jsonb_array_elements(p_updates -> 'corrected') c, pg_catalog.jsonb_array_elements_text(c -> 'alsoIds') a(id));
  WITH c AS (
    SELECT x.o, x.e ->> 'memoryId' AS id, x.e ->> 'newId' AS new_id, x.e ->> 'statement' AS statement, x.e ->> 'temporal' AS temporal, m.type, m.importance,
           CASE WHEN x.e ->> 'temporal' IN ('CURRENT', 'PAST') THEN p.slot END AS slot
      FROM pg_catalog.jsonb_array_elements(p_updates -> 'corrected') WITH ORDINALITY x(e, o)
      JOIN public.memories m ON m.id = (x.e ->> 'memoryId')::uuid AND m.user_id = p_user_id AND m.type NOT IN ('INTERACTION_PREFERENCE', 'DERIVED_INSIGHT')
      LEFT JOIN public.memory_retrieval_profiles p ON p.memory_id = m.id AND p.user_id = m.user_id),
  t AS (SELECT x.e ->> 'newId' AS id, w.term FROM pg_catalog.jsonb_array_elements(p_updates -> 'corrected') x(e),
               pg_catalog.jsonb_array_elements_text(x.e -> 'terms') w(term) WHERE x.e ->> 'newId' IN (SELECT c.new_id FROM c))
  SELECT pg_catalog.jsonb_build_object(
    'p_correct_memory_ids', coalesce(pg_catalog.jsonb_agg(c.id ORDER BY c.o), '[]'), 'p_correct_new_ids', coalesce(pg_catalog.jsonb_agg(c.new_id ORDER BY c.o), '[]'),
    'p_correct_types', coalesce(pg_catalog.jsonb_agg(c.type ORDER BY c.o), '[]'), 'p_correct_contents', coalesce(pg_catalog.jsonb_agg(c.statement ORDER BY c.o), '[]'),
    'p_correct_importances', coalesce(pg_catalog.jsonb_agg(c.importance ORDER BY c.o), '[]'), 'p_correct_slots', coalesce(pg_catalog.jsonb_agg(c.slot ORDER BY c.o), '[]'),
    'p_correct_temporals', coalesce(pg_catalog.jsonb_agg(c.temporal ORDER BY c.o), '[]'),
    'p_correct_person_names', coalesce(pg_catalog.jsonb_agg(NULL::text), '[]'), 'p_correct_person_relations', coalesce(pg_catalog.jsonb_agg(NULL::text), '[]'),
    'p_ended_memory_ids', pg_catalog.to_jsonb(ARRAY(SELECT DISTINCT e.id::uuid FROM pg_catalog.jsonb_array_elements_text(p_updates -> 'ended') e(id)
                                                     UNION SELECT u FROM unnest(v_also) u)),
    'p_term_memory_ids', (SELECT coalesce(pg_catalog.jsonb_agg(t.id ORDER BY t.id, t.term), '[]') FROM t),
    'p_terms', (SELECT coalesce(pg_catalog.jsonb_agg(t.term ORDER BY t.id, t.term), '[]') FROM t),
    'p_lineage', pg_catalog.jsonb_build_object('sources', '[]'::jsonb, 'supersedes',
      (SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('memoryId', x.e ->> 'newId', 'targetIds', x.e -> 'alsoIds')), '[]')
         FROM pg_catalog.jsonb_array_elements(p_updates -> 'corrected') x(e) WHERE pg_catalog.jsonb_array_length(x.e -> 'alsoIds') > 0)))
    INTO v_command FROM c;
  v_result := cognition_private.learn_turn_v1(p_user_id, p_turn_id, v_command);
  UPDATE cognition_private.read_updates u
     SET applied = pg_catalog.jsonb_array_length(v_result -> 'updatedMemoryIds') + pg_catalog.jsonb_array_length(v_result -> 'retiredMemoryIds')
   WHERE u.turn_id = p_turn_id;
  RETURN 'APPLIED';
END$$;
REVOKE ALL ON FUNCTION cognition_private.apply_pending_read_updates_v1(uuid, uuid) FROM PUBLIC, anon, authenticated, service_role;

-- A waiting change is applied by the transaction that creates the record. It never costs that record: a refusal leaves the
-- change to Reflection, which reads the same message beside the same fact.
CREATE FUNCTION cognition_private.apply_waiting_read_updates_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM cognition_private.read_updates u WHERE u.turn_id = NEW.source_turn_id AND u.pending IS NOT NULL) THEN
    BEGIN
      PERFORM cognition_private.apply_pending_read_updates_v1(NEW.user_id, NEW.source_turn_id);
    EXCEPTION WHEN OTHERS THEN
      UPDATE cognition_private.read_updates u SET pending = NULL WHERE u.turn_id = NEW.source_turn_id;
    END;
  END IF;
  RETURN NULL;
END$$;
REVOKE ALL ON FUNCTION cognition_private.apply_waiting_read_updates_v1() FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER apply_waiting_read_updates AFTER INSERT ON public.post_response_intelligence_executions
  FOR EACH ROW EXECUTE FUNCTION cognition_private.apply_waiting_read_updates_v1();

-- What one reading is shown of the stored knowledge beside what the meaning of the message finds: the facts its reply was given
-- (0293). A person who corrects ANDEEL answers what ANDEEL just said.
CREATE FUNCTION public.server_turn_supply_v1(p_user_id uuid, p_turn_id uuid) RETURNS uuid[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT ARRAY(SELECT DISTINCT i.id FROM cognition_private.turn_memory_supplies s
                 JOIN public.conversation_turns t ON t.id = p_turn_id AND t.user_id = p_user_id
                 LEFT JOIN LATERAL (SELECT p.id FROM public.conversation_turns p WHERE p.session_id = t.session_id AND p.role = 'USER'
                                       AND (p.created_at, p.id) < (t.created_at, t.id) ORDER BY p.created_at DESC, p.id DESC LIMIT 1) before ON true
                 CROSS JOIN LATERAL unnest(s.memory_ids) i(id)
                WHERE s.source_turn_id IN (t.id, before.id) AND s.user_id = p_user_id ORDER BY 1 LIMIT 64)
$$;
REVOKE ALL ON FUNCTION public.server_turn_supply_v1(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.server_turn_supply_v1(uuid, uuid) TO service_role;
