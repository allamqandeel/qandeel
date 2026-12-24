-- INTEL-SEMANTIC-REVIEW-01 (ISR-01) ARC 2 / Stage 5, Steps 2 and 3, part 4 (contract section 4, 2026-12-23): THE KNOWLEDGE SUPPLY.
--
-- What a reply is given of what ANDEEL knows, for a person on the unified path (0297). Nothing stands in every request, and nothing is
-- carried for a number of turns:
--   the opening note (0299), one short text of Luna's own;
--   what THIS message brought: found by the search, or the context of the topic the conversation is on (recorded links, never words);
--   what earlier messages of this conversation brought, each still beside the message that brought it, for as long as the conversation
--   is on the subject it was brought for (Luna's own recorded live focus). A subject left behind takes what it brought with it; the
--   search finds it again if it is needed;
--   what the person said in another conversation and no reflection has learned yet, as the conversation it is.
-- Every item is read as it stands now, through the one fenced read of 0292 / 0296; ids alone are kept.
--
-- For everybody else the present read answers, unchanged: this one says OTHER_PATH. Additive.

CREATE TABLE cognition_private.turn_supplies (
  turn_id uuid PRIMARY KEY REFERENCES public.conversation_turns(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  session_id uuid NOT NULL,
  -- What this message brought into the conversation: never what was already there.
  memory_ids uuid[] NOT NULL DEFAULT '{}',
  reading_ids uuid[] NOT NULL DEFAULT '{}',
  context_ids uuid[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
  CONSTRAINT cognition_turn_supplies_session_fk FOREIGN KEY (session_id, user_id) REFERENCES public.conversation_sessions(id, user_id) ON DELETE CASCADE,
  CONSTRAINT cognition_turn_supplies_some CHECK (cardinality(memory_ids) + cardinality(reading_ids) + cardinality(context_ids) BETWEEN 1 AND 1024)
);
CREATE INDEX cognition_turn_supplies_session ON cognition_private.turn_supplies (session_id, user_id);
ALTER TABLE cognition_private.turn_supplies OWNER TO postgres;
ALTER TABLE cognition_private.turn_supplies ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON cognition_private.turn_supplies FROM PUBLIC, anon, authenticated, service_role;
INSERT INTO account_erasure_private.coverage_registry (relation, coverage) VALUES ('cognition_private.turn_supplies', 'ACCOUNT_CASCADE');

-- The conversation's live focus as each exchange left it: the topic, or the focus that is not a topic yet. A focus that became a
-- topic is that topic throughout. Only exchanges that were read; focus null: the exchange left the conversation on nothing.
CREATE FUNCTION cognition_private.exchange_focus_v1(p_user_id uuid, p_session_id uuid) RETURNS TABLE (turn_id uuid, focus uuid, sp integer)
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT x.turn_id, coalesce((SELECT b.thread_id FROM public.conversation_thread_focus_bindings b WHERE b.emerging_focus_id = f.to_ref AND b.user_id = p_user_id ORDER BY b.created_at DESC LIMIT 1), f.to_ref), x.sp
    FROM (SELECT coalesce(t.source_turn_id, t.id) AS turn_id, max(u.session_position) AS sp
            FROM public.conversation_units u JOIN public.conversation_turns t ON t.id = u.source_turn_id
           WHERE u.session_id = p_session_id AND u.user_id = p_user_id GROUP BY 1) x
    LEFT JOIN LATERAL (SELECT l.to_ref FROM public.conversation_live_focus_transitions l
                        WHERE l.session_id = p_session_id AND l.user_id = p_user_id AND l.session_position <= x.sp
                        ORDER BY l.session_position DESC, l.same_sp_event_sequence DESC LIMIT 1) f ON true
$$;

-- What the person and ANDEEL said in their OTHER conversations that no reflection has learned, newest first within the budget, whole
-- exchanges, as they may still be shown. `after`: the last thing this conversation held when it was said.
CREATE FUNCTION cognition_private.said_elsewhere_v1(p_user_id uuid, p_session_id uuid, p_token_budget integer) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object('user', z.said, 'reply', z.reply, 'after', z.after) ORDER BY z.said_at, z.turn_id), '[]') FROM (
    SELECT y.*, sum(cognition_private.estimated_item_tokens_v1(y.said || y.reply)) OVER (ORDER BY y.said_at DESC, y.turn_id DESC) AS running FROM (
      SELECT u.turn_id, u.said_at, cognition_private.shown_words_v1(p_user_id, u.turn_id, t.content) AS said,
             coalesce((SELECT string_agg(cognition_private.shown_words_v1(p_user_id, a.id, a.content), E'\n' ORDER BY a.created_at, a.id)
                         FROM public.conversation_turns a WHERE a.id = ANY (u.reply_ids) AND a.status = 'COMPLETED' AND a.content <> ''), '') AS reply,
             (SELECT cognition_private.shown_words_v1(p_user_id, h.id, h.content) FROM public.conversation_turns h
               WHERE h.session_id = p_session_id AND h.role = 'USER' AND h.status = 'COMPLETED' AND h.created_at < u.said_at ORDER BY h.created_at DESC, h.id DESC LIMIT 1) AS after
        FROM public.conversation_sessions c
        CROSS JOIN LATERAL cognition_private.unlearned_turns_v1(p_user_id, c.id) u
        JOIN public.conversation_turns t ON t.id = u.turn_id
       WHERE c.user_id = p_user_id AND c.id <> p_session_id AND NOT cognition_private.subject_barred_v1(p_user_id, 'SESSION', c.id)) y) z
   WHERE z.running <= p_token_budget
$$;

CREATE FUNCTION public.server_living_reply_knowledge_v1(p_user_id uuid, p_session_id uuid, p_turn_id uuid, p_covered boolean, p_terms text[], p_query_embedding real[],
  p_embedding_model text, p_dimensions integer, p_elsewhere_tokens integer) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_focus uuid;
  v_last uuid;
  v_kept jsonb;
  v_read jsonb;
  v_contexts jsonb := '[]';
  v_note jsonb := '[]';
  v_wanted uuid[];
  v_to jsonb;
BEGIN
  IF p_session_id IS NULL OR p_turn_id IS NULL OR p_elsewhere_tokens IS NULL OR p_elsewhere_tokens NOT BETWEEN 0 AND 262144 THEN
    RAISE EXCEPTION 'PERSONAL_REPLY_KNOWLEDGE_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  IF NOT cognition_private.unified_v1(p_user_id) THEN RETURN jsonb_build_object('state', 'OTHER_PATH'); END IF;
  IF NOT EXISTS (SELECT 1 FROM public.conversation_sessions s WHERE s.id = p_session_id AND s.user_id = p_user_id) THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE = '42501'; END IF;

  -- WHAT EARLIER MESSAGES BROUGHT AND THE CONVERSATION IS STILL ON. An exchange that is not read yet keeps what it brought.
  SELECT e.turn_id, e.focus INTO v_last, v_focus FROM cognition_private.exchange_focus_v1(p_user_id, p_session_id) e
   WHERE e.turn_id <> p_turn_id ORDER BY e.sp DESC LIMIT 1;
  SELECT coalesce(jsonb_agg(jsonb_build_object('said', cognition_private.shown_words_v1(p_user_id, t.id, t.content), 'memories', to_jsonb(s.memory_ids),
                              'readings', to_jsonb(s.reading_ids), 'contexts', to_jsonb(s.context_ids)) ORDER BY t.created_at, t.id), '[]')
    INTO v_kept
    FROM cognition_private.turn_supplies s JOIN public.conversation_turns t ON t.id = s.turn_id
    LEFT JOIN cognition_private.exchange_focus_v1(p_user_id, p_session_id) e ON e.turn_id = s.turn_id
   WHERE s.session_id = p_session_id AND s.user_id = p_user_id AND s.turn_id <> p_turn_id
     AND (e.turn_id IS NULL OR e.turn_id = v_last OR e.focus = v_focus);

  -- THE SEARCH AND THE ITEMS, by the one read of 0292 / 0296: consent, bans, corrections' successors and expiry are its own.
  v_read := public.server_personal_reply_knowledge_v1(p_user_id, p_covered, p_terms, p_query_embedding, p_embedding_model, p_dimensions,
    ARRAY(SELECT DISTINCT i::uuid FROM jsonb_array_elements(v_kept) k, jsonb_array_elements_text(k -> 'memories') i LIMIT 512),
    ARRAY(SELECT DISTINCT i::uuid FROM jsonb_array_elements(v_kept) k, jsonb_array_elements_text(k -> 'readings') i LIMIT 128), '{}', '{}', NULL);
  IF v_read ->> 'state' <> 'ANSWERED' THEN RETURN v_read; END IF;

  IF p_covered THEN
    -- CONTEXTS: of the topic the conversation is on; those what was found belongs to, in the order it was found; those still in place.
    WITH found AS (
      SELECT f.id, min(f.o) AS o FROM (
        SELECT x.id::uuid AS id, x.o FROM jsonb_array_elements_text(v_read -> 'found') WITH ORDINALITY x(id, o)
        UNION ALL SELECT x.id::uuid, x.o FROM jsonb_array_elements_text(v_read -> 'foundReadings') WITH ORDINALITY x(id, o)) f GROUP BY f.id
    ), c AS (
      SELECT l.*, v_focus = ANY (l.thread_ids) AS on_topic,
             (SELECT min(f.o) FROM found f WHERE f.id = ANY (l.memory_ids) OR f.id = ANY (l.reading_ids)) AS found_at,
             EXISTS (SELECT 1 FROM jsonb_array_elements(v_kept) k WHERE (k -> 'contexts') ? l.id::text) AS kept
        FROM cognition_private.living_contexts_v1(p_user_id) l WHERE l.name IS NOT NULL AND l.description IS NOT NULL)
    SELECT coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'v', to_char(c.updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US'), 'name', c.name, 'description', c.description,
             'updatedAt', c.updated_at, 'wanted', coalesce(c.on_topic, false) OR c.found_at IS NOT NULL) ORDER BY coalesce(c.on_topic, false) DESC, c.found_at NULLS LAST, c.updated_at DESC, c.id), '[]')
      INTO v_contexts FROM c WHERE c.on_topic OR c.found_at IS NOT NULL OR c.kept;

    -- THE NOTE. Until a first reflection has written one, the sentences Luna wrote for the same purpose before (0288).
    IF EXISTS (SELECT 1 FROM cognition_private.reflections r WHERE r.user_id = p_user_id AND r.state = 'DONE') THEN
      SELECT coalesce(jsonb_agg(jsonb_build_object('id', p_user_id, 'sentence', n.sentence, 'formedAt', n.formed_at) ORDER BY n.position), '[]') INTO v_note
        FROM cognition_private.opening_note_v1(p_user_id) n;
    ELSE
      v_note := v_read -> 'picture';
    END IF;
  END IF;

  -- Only what may be sent: what was found, the nearest, what is in place, and the facts that go together with any of them.
  v_wanted := ARRAY(SELECT i::uuid FROM jsonb_array_elements_text((v_read -> 'found') || (v_read -> 'nearest') || (v_read -> 'retained')) i);
  v_wanted := v_wanted || ARRAY(SELECT m::uuid FROM jsonb_array_elements(v_read -> 'items') e, jsonb_array_elements_text(e -> 'mates') m WHERE (e ->> 'id')::uuid = ANY (v_wanted));
  RETURN (v_read - 'picture' - 'core' - 'unjudged' - 'keys' - 'bundles' - 'organized' - 'changed' - 'version')
    || jsonb_build_object('items', (SELECT coalesce(jsonb_agg(e), '[]') FROM jsonb_array_elements(v_read -> 'items') e WHERE (e ->> 'id')::uuid = ANY (v_wanted)),
         'note', v_note, 'contexts', v_contexts, 'inPlace', v_kept,
         'elsewhere', CASE WHEN p_covered AND p_elsewhere_tokens > 0 THEN cognition_private.said_elsewhere_v1(p_user_id, p_session_id, p_elsewhere_tokens) ELSE '[]'::jsonb END);
END$$;

-- What a message brought, once its request was made. A second try of the same message says it again.
CREATE FUNCTION public.server_record_turn_supply_v1(p_user_id uuid, p_turn_id uuid, p_memory_ids uuid[], p_reading_ids uuid[], p_context_ids uuid[]) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_session uuid;
BEGIN
  IF p_memory_ids IS NULL OR p_reading_ids IS NULL OR p_context_ids IS NULL OR cardinality(p_memory_ids) + cardinality(p_reading_ids) + cardinality(p_context_ids) NOT BETWEEN 1 AND 1024 THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT t.session_id INTO v_session FROM public.conversation_turns t WHERE t.id = p_turn_id AND t.user_id = p_user_id AND t.role = 'USER';
  IF v_session IS NULL OR NOT cognition_private.unified_v1(p_user_id) THEN RETURN false; END IF;
  -- An id of something that is no longer this person's is dropped by the read, which looks every id up again among what they may be given.
  INSERT INTO cognition_private.turn_supplies AS s (turn_id, user_id, session_id, memory_ids, reading_ids, context_ids)
  VALUES (p_turn_id, p_user_id, v_session, p_memory_ids, p_reading_ids, p_context_ids)
  ON CONFLICT (turn_id) DO UPDATE SET memory_ids = excluded.memory_ids, reading_ids = excluded.reading_ids, context_ids = excluded.context_ids;
  RETURN true;
END$$;

DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['cognition_private.exchange_focus_v1(uuid,uuid)', 'cognition_private.said_elsewhere_v1(uuid,uuid,integer)',
    'public.server_living_reply_knowledge_v1(uuid,uuid,uuid,boolean,text[],real[],text,integer,integer)', 'public.server_record_turn_supply_v1(uuid,uuid,uuid[],uuid[],uuid[])'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', f);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role', f);
    IF f LIKE 'public.%' THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f); END IF;
  END LOOP;
END$$;
