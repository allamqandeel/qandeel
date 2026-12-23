-- INTEL-SEMANTIC-REVIEW-01 (ISR-01) ARC 2 / Stage 5, Steps 2 and 3, part 3 (contract section 3, 2026-12-23): REFLECT.
--
-- One operation learns from the real conversation, at a pause, when the person goes on elsewhere, or before unlearned words would
-- leave the conversation window. Its claim, what it is shown, and its ONE write: facts, Readings, open matters, contexts, the
-- opening note and the marker of what was learned commit together or not at all. Topic changes pass afterwards through their own
-- writers; what they are is kept here until they were offered, so a crash between the two loses nothing.
--
-- Two new things are stored, both ANDEEL's own words over what is already evidence, never a source of facts:
--   a CONTEXT, a part of the person's life, named and described by Luna, linked to the facts, Readings and topics it rests on;
--   the OPENING NOTE, what Luna wants in mind when they next talk.
-- A forgetting removes both kinds of words at once, in its own transaction (section 4).
--
-- Only for a person on the unified path (0297). For everybody else nothing here is read or written. Additive.

CREATE FUNCTION pg_temp.isr01_0299_edit(p_function regprocedure, p_edits jsonb) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.replace(pg_catalog.pg_get_functiondef(p_function), E'\r', '');
  v_n integer;
  e jsonb;
BEGIN
  FOR e IN SELECT x FROM pg_catalog.jsonb_array_elements(p_edits) x LOOP
    v_n := (length(v_def) - length(replace(v_def, e ->> 'from', ''))) / length(e ->> 'from');
    IF v_n <> 1 THEN RAISE EXCEPTION 'ISR01_0299 % anchor found % times: %', p_function, v_n, e ->> 'from'; END IF;
    v_def := replace(v_def, e ->> 'from', e ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. TABLES
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE cognition_private.reflections (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  session_id uuid NOT NULL,
  -- The person's messages of the stretch, in order (their replies with them).
  turn_ids uuid[] NOT NULL CHECK (pg_catalog.cardinality(turn_ids) >= 1),
  epoch bigint NOT NULL CHECK (epoch >= 1),
  state text NOT NULL CHECK (state IN ('CLAIMED', 'DONE')),
  attempt integer NOT NULL DEFAULT 1 CHECK (attempt >= 1),
  lease_until timestamptz NOT NULL,
  claimed_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
  completed_at timestamptz,
  -- The topic changes still to be offered to their own writers, by id; cleared once they were.
  topics jsonb,
  CONSTRAINT cognition_reflections_session_fk FOREIGN KEY (session_id, user_id) REFERENCES public.conversation_sessions(id, user_id) ON DELETE CASCADE,
  CONSTRAINT cognition_reflections_topics CHECK (topics IS NULL OR state = 'DONE')
);
-- One reflection of a person at a time: two would each describe the same contexts.
CREATE UNIQUE INDEX cognition_reflections_one_at_a_time ON cognition_private.reflections (user_id) WHERE state = 'CLAIMED';
CREATE INDEX cognition_reflections_topics_waiting ON cognition_private.reflections (lease_until) WHERE topics IS NOT NULL;

CREATE TABLE cognition_private.living_contexts (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  -- Null: its words were removed with something the person asked to forget; what it holds together stands until it is named again.
  name text CHECK (pg_catalog.char_length(name) BETWEEN 1 AND 200),
  description text CHECK (pg_catalog.char_length(description) BETWEEN 1 AND 4000),
  state text NOT NULL DEFAULT 'OPEN' CHECK (state IN ('OPEN', 'CLOSED')),
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
  UNIQUE (id, user_id)
);
CREATE INDEX cognition_living_contexts_user ON cognition_private.living_contexts (user_id, state);

CREATE TABLE cognition_private.living_context_links (
  context_id uuid NOT NULL,
  user_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('MEMORY', 'READING', 'THREAD')),
  item_id uuid NOT NULL,
  added_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
  PRIMARY KEY (context_id, kind, item_id),
  CONSTRAINT cognition_living_context_links_context_fk FOREIGN KEY (context_id, user_id) REFERENCES cognition_private.living_contexts(id, user_id) ON DELETE CASCADE
);
CREATE INDEX cognition_living_context_links_item ON cognition_private.living_context_links (user_id, kind, item_id);

-- What a context was before each change (its evolution). Words only while the context has them.
CREATE TABLE cognition_private.living_context_versions (
  context_id uuid NOT NULL,
  user_id uuid NOT NULL,
  version integer NOT NULL,
  name text,
  description text,
  state text NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
  PRIMARY KEY (context_id, version),
  CONSTRAINT cognition_living_context_versions_context_fk FOREIGN KEY (context_id, user_id) REFERENCES cognition_private.living_contexts(id, user_id) ON DELETE CASCADE
);

CREATE TABLE cognition_private.opening_notes (
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  position integer NOT NULL CHECK (position >= 1),
  sentence text NOT NULL CHECK (pg_catalog.char_length(sentence) BETWEEN 1 AND 1000),
  memory_ids uuid[] NOT NULL DEFAULT '{}',
  reading_ids uuid[] NOT NULL DEFAULT '{}',
  formed_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
  PRIMARY KEY (user_id, position),
  CONSTRAINT cognition_opening_notes_rests CHECK (pg_catalog.cardinality(memory_ids) + pg_catalog.cardinality(reading_ids) >= 1)
);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['reflections', 'living_contexts', 'living_context_links', 'living_context_versions', 'opening_notes'] LOOP
    EXECUTE format('ALTER TABLE cognition_private.%I OWNER TO postgres', t);
    EXECUTE format('ALTER TABLE cognition_private.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON cognition_private.%I FROM PUBLIC, anon, authenticated, service_role', t);
    INSERT INTO account_erasure_private.coverage_registry (relation, coverage) VALUES ('cognition_private.' || t, 'ACCOUNT_CASCADE');
  END LOOP;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. WHAT IS STILL TO BE LEARNED
-- ---------------------------------------------------------------------------------------------------------------------
-- A request to forget whose question can still be answered: its answer is the person's next message (0051's own rule).
CREATE FUNCTION cognition_private.forgetting_awaited_v1(p_user_id uuid) RETURNS TABLE (scope_id uuid, named boolean, created_at timestamptz)
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT f.id, f.named_at IS NOT NULL, f.created_at FROM cognition_private.forget_scopes f
   WHERE f.user_id = p_user_id AND f.state = 'REQUESTED'
     AND NOT EXISTS (SELECT 1 FROM public.conversation_turns t
                      WHERE t.session_id = f.session_id AND t.role = 'USER' AND t.status <> 'CANCELLED'
                        AND t.created_at > (SELECT max(q.created_at) FROM public.memory_control_commands c JOIN public.conversation_turns q ON q.id = c.source_turn_id
                                             WHERE c.user_id = p_user_id AND c.session_id = f.session_id AND c.kind = 'FORGET' AND c.outcome = 'CLARIFICATION_REQUIRED'
                                               AND c.created_at >= f.created_at - interval '1 second'))
$$;

-- The person's messages of a conversation that no reflection has learned, in order. READY: read (its units, and its reply's, are
-- committed) and its post-response record exists and is not running. HELD: words of it wait for the answer to "shall I forget it?".
CREATE FUNCTION cognition_private.unlearned_turns_v1(p_user_id uuid, p_session_id uuid)
RETURNS TABLE (turn_id uuid, reply_ids uuid[], said_at timestamptz, ready boolean, held boolean, tokens integer)
LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH awaited AS MATERIALIZED (SELECT a.scope_id FROM cognition_private.forgetting_awaited_v1(p_user_id) a)
  SELECT t.id, r.ids, t.created_at,
         EXISTS (SELECT 1 FROM public.conversation_unit_commit_batches b WHERE b.source_turn_id = t.id) AND r.read
           AND EXISTS (SELECT 1 FROM public.post_response_intelligence_executions e WHERE e.source_turn_id = t.id AND e.user_id = p_user_id AND e.state <> 'RUNNING'),
         EXISTS (SELECT 1 FROM awaited a JOIN cognition_private.forget_scopes f ON f.id = a.scope_id WHERE f.request_turn_id = t.id)
           OR EXISTS (SELECT 1 FROM awaited a JOIN cognition_private.withheld_words w ON w.scope_id = a.scope_id WHERE w.turn_id = t.id OR w.turn_id = ANY (r.ids)),
         (cognition_private.estimated_item_tokens_v1(t.content) + r.tokens)::integer
    FROM public.conversation_turns t
    CROSS JOIN LATERAL (
      SELECT coalesce(array_agg(a.id ORDER BY a.created_at, a.id), '{}') AS ids,
             coalesce(bool_and(EXISTS (SELECT 1 FROM public.conversation_unit_commit_batches b WHERE b.source_turn_id = a.id)), true) AS read,
             coalesce(sum(cognition_private.estimated_item_tokens_v1(a.content)), 0) AS tokens
        FROM public.conversation_turns a
       WHERE a.source_turn_id = t.id AND a.role = 'ASSISTANT' AND a.status NOT IN ('CANCELLED', 'FAILED') AND (a.content <> '' OR a.status = 'GENERATING')) r
   WHERE t.session_id = p_session_id AND t.user_id = p_user_id AND t.role = 'USER' AND t.status <> 'CANCELLED' AND t.content <> ''
     AND t.created_at >= (SELECT u.since FROM cognition_private.unified_people u WHERE u.user_id = p_user_id)
     AND NOT EXISTS (SELECT 1 FROM cognition_private.learned_turns l WHERE l.turn_id = t.id)
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. THE CLAIM AND WHAT IT IS SHOWN
-- ---------------------------------------------------------------------------------------------------------------------
-- When a conversation is due is WORKLOAD, never meaning: silence; the person going on in another conversation; or unlearned words
-- close to the size of that surface's own window (p_text_tokens, p_call_tokens). A long stretch is read in parts, whole exchanges.
-- One row is claimed: a new stretch, one whose worker was lost (a growing pause between its tries, never given up), or the topic
-- changes of a finished one that were not offered yet ('kind': 'TOPICS').
CREATE FUNCTION public.server_claim_reflection_v1(p_quiet_ms integer, p_lease_ms integer, p_token_budget integer, p_text_tokens integer, p_call_tokens integer)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_lease interval := pg_catalog.make_interval(secs => p_lease_ms / 1000.0);
  v_row cognition_private.reflections;
  v_due record;
  v_turns uuid[];
  v_all uuid[];
  v_first timestamptz;
  v_epoch bigint;
BEGIN
  IF p_quiet_ms IS NULL OR p_quiet_ms NOT BETWEEN 1000 AND 86400000 OR p_lease_ms IS NULL OR p_lease_ms NOT BETWEEN 30000 AND 600000
     OR p_token_budget IS NULL OR p_token_budget NOT BETWEEN 256 AND 262144 OR p_text_tokens IS NULL OR p_text_tokens NOT BETWEEN 256 AND 262144
     OR p_call_tokens IS NULL OR p_call_tokens NOT BETWEEN 128 AND 262144 THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_row FROM cognition_private.reflections r WHERE r.topics IS NOT NULL AND r.lease_until <= pg_catalog.clock_timestamp()
   ORDER BY r.completed_at LIMIT 1 FOR UPDATE SKIP LOCKED;
  IF FOUND THEN
    -- Offered three times at most: each offer costs one refused change its own place, never the knowledge already committed.
    IF v_row.attempt > 3 THEN UPDATE cognition_private.reflections r SET topics = NULL WHERE r.id = v_row.id;
    ELSE
      UPDATE cognition_private.reflections r SET lease_until = pg_catalog.clock_timestamp() + v_lease, attempt = r.attempt + 1 WHERE r.id = v_row.id RETURNING r.* INTO v_row;
      RETURN jsonb_build_object('kind', 'TOPICS', 'reflectionId', v_row.id, 'attempt', v_row.attempt, 'userId', v_row.user_id, 'sessionId', v_row.session_id,
        'epoch', v_row.epoch, 'proposal', v_row.topics, 'topics', cognition_private.reflection_topics_v1(v_row.user_id, '{}', 262144),
        'units', cognition_private.reflection_units_v1(v_row.user_id, v_row.turn_ids || ARRAY(SELECT a.id FROM public.conversation_turns a WHERE a.source_turn_id = ANY (v_row.turn_ids) AND a.role = 'ASSISTANT')));
    END IF;
  END IF;

  FOR v_due IN
    SELECT s.user_id, s.session_id, s.reflection_id, s.on_call FROM (
      SELECT p.user_id, c.id AS session_id, held.id AS reflection_id, x.*,
             EXISTS (SELECT 1 FROM public.conversation_call_turns k WHERE k.turn_id = x.last_turn) AS on_call,
             EXISTS (SELECT 1 FROM public.conversation_turns o WHERE o.user_id = p.user_id AND o.role = 'USER' AND o.session_id <> c.id AND o.created_at > x.last_at) AS elsewhere
        FROM cognition_private.unified_people p
        JOIN public.conversation_sessions c ON c.user_id = p.user_id
        LEFT JOIN cognition_private.reflections held ON held.user_id = p.user_id AND held.state = 'CLAIMED'
        CROSS JOIN LATERAL (
          SELECT count(*) FILTER (WHERE u.ready AND NOT u.held) AS ready_n, coalesce(sum(u.tokens) FILTER (WHERE u.ready AND NOT u.held), 0) AS tokens,
                 max(u.said_at) AS last_at, (array_agg(u.turn_id ORDER BY u.said_at DESC, u.turn_id DESC))[1] AS last_turn,
                 min(u.said_at) FILTER (WHERE u.ready AND NOT u.held) AS first_at,
                 bool_or(NOT u.ready AND u.said_at > pg_catalog.clock_timestamp() - interval '10 minutes') AS working
            FROM cognition_private.unlearned_turns_v1(p.user_id, c.id) u) x
       WHERE p.enabled AND x.ready_n > 0
         -- nobody works on this person now; a lost worker's stretch waits longer after each try
         AND (held.id IS NULL OR (held.session_id = c.id
              AND held.lease_until + LEAST(interval '1 day', v_lease * (pg_catalog.power(2, LEAST(held.attempt, 12) - 1) - 1)) <= pg_catalog.clock_timestamp()))
         AND NOT cognition_private.subject_barred_v1(p.user_id, 'SESSION', c.id)
         AND cognition_private.formation_active_v1(p.user_id) AND cognition_private.knowledge_usable_for_v1(p.user_id)
         -- the words of a forgetting are not found yet: nothing of this person is learned until they are
         AND NOT EXISTS (SELECT 1 FROM cognition_private.forget_scopes f WHERE f.user_id = p.user_id AND f.state = 'CONFIRMED' AND f.named_at IS NULL)
         AND NOT EXISTS (SELECT 1 FROM cognition_private.forgetting_awaited_v1(p.user_id) f WHERE NOT f.named)) s
     WHERE s.reflection_id IS NOT NULL
        OR (NOT s.working AND (s.last_at < pg_catalog.clock_timestamp() - pg_catalog.make_interval(secs => p_quiet_ms / 1000.0) OR s.elsewhere))
        OR s.tokens >= CASE WHEN s.on_call THEN p_call_tokens ELSE p_text_tokens END
     ORDER BY s.first_at LIMIT 20
  LOOP
    PERFORM 1 FROM cognition_private.unified_people p WHERE p.user_id = v_due.user_id FOR UPDATE SKIP LOCKED;
    CONTINUE WHEN NOT FOUND;
    -- The oldest exchanges first, up to one that is still being read, whole, within the budget (always at least one).
    SELECT array_agg(z.turn_id ORDER BY z.said_at, z.turn_id), min(z.said_at) INTO v_turns, v_first FROM (
      SELECT u.*, sum(u.tokens) OVER (ORDER BY u.said_at, u.turn_id) AS running, row_number() OVER (ORDER BY u.said_at, u.turn_id) AS n
        FROM cognition_private.unlearned_turns_v1(v_due.user_id, v_due.session_id) u
       WHERE u.ready AND NOT u.held
         AND u.said_at < coalesce((SELECT min(w.said_at) FROM cognition_private.unlearned_turns_v1(v_due.user_id, v_due.session_id) w
                                    WHERE NOT w.ready AND w.said_at > pg_catalog.clock_timestamp() - interval '10 minutes'), 'infinity')) z
     WHERE z.running <= p_token_budget OR z.n = 1;
    CONTINUE WHEN v_turns IS NULL;
    v_all := v_turns || ARRAY(SELECT a.id FROM public.conversation_turns a WHERE a.source_turn_id = ANY (v_turns) AND a.role = 'ASSISTANT');
    v_epoch := (public.server_read_begin_v1(v_due.user_id, v_all) ->> 'epoch')::bigint;
    IF v_due.reflection_id IS NULL THEN
      INSERT INTO cognition_private.reflections AS r (user_id, session_id, turn_ids, epoch, state, lease_until)
      VALUES (v_due.user_id, v_due.session_id, v_turns, v_epoch, 'CLAIMED', pg_catalog.clock_timestamp() + v_lease)
      ON CONFLICT DO NOTHING RETURNING r.* INTO v_row;
    ELSE
      UPDATE cognition_private.reflections r SET turn_ids = v_turns, epoch = v_epoch, attempt = r.attempt + 1, claimed_at = pg_catalog.clock_timestamp(),
             lease_until = pg_catalog.clock_timestamp() + v_lease
       WHERE r.id = v_due.reflection_id AND r.state = 'CLAIMED' AND r.lease_until <= pg_catalog.clock_timestamp() RETURNING r.* INTO v_row;
    END IF;
    CONTINUE WHEN NOT FOUND;
    RETURN jsonb_build_object('kind', 'STRETCH', 'reflectionId', v_row.id, 'attempt', v_row.attempt, 'userId', v_row.user_id, 'sessionId', v_row.session_id, 'epoch', v_epoch,
      'turns', (SELECT jsonb_agg(jsonb_build_object('turnId', t.id, 'said', to_char(t.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI'), 'channel',
                                   CASE WHEN EXISTS (SELECT 1 FROM public.conversation_call_turns k WHERE k.turn_id = t.id) THEN 'CALL' WHEN v.turn_id IS NOT NULL THEN 'VOICE' ELSE 'TEXT' END,
                                   'band', CASE WHEN v.turn_id IS NOT NULL THEN coalesce(v.asr_confidence_band, 'LOW') END) ORDER BY t.created_at, t.id)
                  FROM public.conversation_turns t LEFT JOIN public.conversation_turn_voice_sources v ON v.turn_id = t.id WHERE t.id = ANY (v_turns)),
      'units', cognition_private.reflection_units_v1(v_row.user_id, v_all),
      -- What was said just before, already learned: so that "he" and "that" have their meaning. Two exchanges, whole.
      'before', (SELECT cognition_private.reflection_units_v1(v_row.user_id, coalesce(array_agg(b.id), '{}')) FROM (
                   SELECT x.id FROM public.conversation_turns x WHERE x.session_id = v_row.session_id AND x.status <> 'CANCELLED' AND x.content <> '' AND x.created_at < v_first
                      AND x.role IN ('USER', 'ASSISTANT') AND NOT x.id = ANY (v_all) ORDER BY x.created_at DESC, x.id DESC LIMIT 4) b));
  END LOOP;
  RETURN NULL;
END$$;

-- The committed units of these turns in the order they were said, as the person may still have them seen (withheld words as their mark).
CREATE FUNCTION cognition_private.reflection_units_v1(p_user_id uuid, p_turn_ids uuid[]) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object('cuId', e ->> 'cuId', 'turnId', e ->> 'turnId', 'speaker', e ->> 'speaker', 'threadId', e ->> 'threadId',
             'hearingDoubtful', (e ->> 'hearingDoubtful')::boolean,
             'withheld', cognition_private.unit_withheld_v1(p_user_id, (e ->> 'cuId')::uuid),
             'text', cognition_private.shown_unit_v1(p_user_id, (e ->> 'cuId')::uuid, e ->> 'text'))
           ORDER BY t.created_at, t.id, (e ->> 'sp')::integer, u.ordinal_within_turn), '[]')
    FROM jsonb_array_elements(cognition_private.consolidation_units_v1(p_user_id,
           ARRAY(SELECT x.id FROM public.conversation_units x WHERE x.source_turn_id = ANY (p_turn_ids) AND x.user_id = p_user_id))) e
    JOIN public.conversation_units u ON u.id = (e ->> 'cuId')::uuid
    JOIN public.conversation_turns t ON t.id = (e ->> 'turnId')::uuid
$$;

-- The person's topics: those of p_first first, then the newest; every one by name, descriptions while the budget lasts.
CREATE FUNCTION cognition_private.reflection_topics_v1(p_user_id uuid, p_first uuid[], p_token_budget integer) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object('threadId', t.thread_id, 'name', t.name_text, 'gist', CASE WHEN t.running <= p_token_budget THEN t.gist END,
             'headRevisionId', t.head_revision_id) ORDER BY t.o), '[]')
    FROM (SELECT x.*, sum(cognition_private.estimated_item_tokens_v1(coalesce(x.gist, ''))) OVER (ORDER BY x.o) AS running FROM (
           SELECT c.thread_id, CASE WHEN w.withheld THEN NULL ELSE c.name_text END AS name_text, CASE WHEN w.withheld THEN NULL ELSE c.gist END AS gist, c.head_revision_id,
                  row_number() OVER (ORDER BY (c.thread_id = ANY (p_first)) DESC, h.created_at DESC, c.thread_id) AS o
             FROM cognition_private.consolidation_topics_v1(p_user_id) c JOIN public.conversation_threads h ON h.id = c.thread_id
             CROSS JOIN LATERAL (SELECT cognition_private.topic_name_withheld_v1(p_user_id, c.thread_id) AS withheld) w) x WHERE x.o <= 200) t
$$;

-- A context as it may be shown: open, with only the links that still stand. Its description is withheld while something it rests on
-- has changed since it was written; its name while it has none.
CREATE FUNCTION cognition_private.living_contexts_v1(p_user_id uuid)
RETURNS TABLE (id uuid, name text, description text, updated_at timestamptz, memory_ids uuid[], reading_ids uuid[], thread_ids uuid[])
LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH l AS MATERIALIZED (SELECT k.* FROM cognition_private.living_context_links k JOIN cognition_private.living_contexts c ON c.id = k.context_id WHERE k.user_id = p_user_id AND c.state = 'OPEN'),
  m AS MATERIALIZED (SELECT v.v AS id, p.ended_at FROM cognition_private.servable_memory_ids_v1(p_user_id, ARRAY(SELECT l.item_id FROM l WHERE l.kind = 'MEMORY')) v(v)
                       LEFT JOIN public.memory_retrieval_profiles p ON p.memory_id = v.v AND p.user_id = p_user_id),
  bar AS MATERIALIZED (SELECT b.kind, b.id FROM cognition_private.barred_set_v1(p_user_id) b WHERE b.kind IN ('READING', 'THREAD')),
  r AS MATERIALIZED (SELECT h.id FROM public.hypotheses h WHERE h.user_id = p_user_id AND h.id IN (SELECT l.item_id FROM l WHERE l.kind = 'READING')
                        AND h.status IN ('ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK') AND NOT EXISTS (SELECT 1 FROM bar WHERE bar.kind = 'READING' AND bar.id = h.id))
  SELECT c.id, c.name,
         CASE WHEN NOT EXISTS (SELECT 1 FROM l LEFT JOIN m ON m.id = l.item_id
                                WHERE l.context_id = c.id AND l.kind = 'MEMORY' AND (m.id IS NULL OR m.ended_at > c.updated_at)) THEN c.description END,
         c.updated_at,
         ARRAY(SELECT l.item_id FROM l JOIN m ON m.id = l.item_id WHERE l.context_id = c.id AND l.kind = 'MEMORY' ORDER BY l.added_at DESC, l.item_id),
         ARRAY(SELECT l.item_id FROM l JOIN r ON r.id = l.item_id WHERE l.context_id = c.id AND l.kind = 'READING' ORDER BY l.added_at DESC, l.item_id),
         ARRAY(SELECT l.item_id FROM l WHERE l.context_id = c.id AND l.kind = 'THREAD' AND NOT EXISTS (SELECT 1 FROM bar WHERE bar.kind = 'THREAD' AND bar.id = l.item_id) ORDER BY l.added_at DESC, l.item_id)
    FROM cognition_private.living_contexts c WHERE c.user_id = p_user_id AND c.state = 'OPEN'
$$;

-- The note as it may be given: every sentence whose every basis still stands.
CREATE FUNCTION cognition_private.opening_note_v1(p_user_id uuid) RETURNS SETOF cognition_private.opening_notes
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT s.* FROM cognition_private.opening_notes s
   WHERE s.user_id = p_user_id
     AND (SELECT count(*) FROM cognition_private.servable_memory_ids_v1(p_user_id, s.memory_ids) v
           WHERE NOT EXISTS (SELECT 1 FROM public.memory_retrieval_profiles p WHERE p.memory_id = v AND p.user_id = p_user_id AND p.ended_at > s.formed_at)) = pg_catalog.cardinality(s.memory_ids)
     AND (SELECT count(*) FROM public.hypotheses h WHERE h.user_id = p_user_id AND h.id = ANY (s.reading_ids) AND h.status IN ('ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK')
             AND NOT EXISTS (SELECT 1 FROM cognition_private.barred_set_v1(p_user_id) b WHERE b.kind = 'READING' AND b.id = h.id)) = pg_catalog.cardinality(s.reading_ids)
   ORDER BY s.position
$$;

-- What ANDEEL already knows that the stretch touches: whole items within a budget of each part, never the whole store. What is found
-- by: what awaits a second look, what the replies of the stretch were given, the contexts of the topics the reading recorded, the
-- words the stretch shares with it (p_terms), what is open, what was last said.
CREATE FUNCTION public.server_reflection_material_v1(p_reflection_id uuid, p_attempt integer, p_terms text[], p_token_budget integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_row cognition_private.reflections;
  v_threads uuid[];
  v_contexts uuid[];
  v_review uuid[];
  v_given uuid[];
  v_known uuid[] := '{}';
  v_servable uuid[];
  v_used integer := 0;
  v_item record;
BEGIN
  IF p_reflection_id IS NULL OR p_attempt IS NULL OR p_token_budget IS NULL OR p_token_budget NOT BETWEEN 256 AND 262144 OR coalesce(cardinality(p_terms), 0) > 65536 THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_row FROM cognition_private.reflections r WHERE r.id = p_reflection_id AND r.state = 'CLAIMED' AND r.attempt = p_attempt;
  IF NOT FOUND OR NOT cognition_private.knowledge_usable_for_v1(v_row.user_id) THEN RETURN NULL; END IF;
  v_threads := ARRAY(SELECT DISTINCT x.thread_id FROM cognition_private.projected_unit_results_v1(NULL, NULL) x JOIN public.conversation_units u ON u.id = x.cu_id
                      WHERE x.user_id = v_row.user_id AND x.thread_id IS NOT NULL
                        AND u.source_turn_id IN (SELECT t.id FROM public.conversation_turns t WHERE t.id = ANY (v_row.turn_ids) OR t.source_turn_id = ANY (v_row.turn_ids)));
  v_review := ARRAY(SELECT r FROM cognition_private.memories_pending_review_v1(v_row.user_id) r);
  v_servable := ARRAY(SELECT s FROM cognition_private.servable_memory_ids_v1(v_row.user_id, ARRAY(SELECT m.id FROM public.memories m WHERE m.user_id = v_row.user_id AND m.status = 'ACTIVE')) s);
  v_given := ARRAY(SELECT DISTINCT g FROM unnest(v_row.turn_ids) t(id) CROSS JOIN LATERAL unnest(public.server_turn_supply_v1(v_row.user_id, t.id)) g);
  v_contexts := ARRAY(SELECT c.id FROM cognition_private.living_contexts_v1(v_row.user_id) c WHERE c.thread_ids && v_threads OR c.memory_ids && v_given);
  FOR v_item IN
    SELECT m.id, cognition_private.estimated_item_tokens_v1(m.content) AS cost
      FROM public.memories m
      LEFT JOIN public.memory_retrieval_profiles p ON p.memory_id = m.id AND p.user_id = m.user_id
      LEFT JOIN LATERAL (SELECT count(*) AS n FROM public.memory_retrieval_terms t WHERE t.memory_id = m.id AND t.user_id = m.user_id AND t.term = ANY (coalesce(p_terms, '{}'))) w ON true
     WHERE m.user_id = v_row.user_id AND m.status = 'ACTIVE' AND (m.expires_at IS NULL OR m.expires_at > CURRENT_TIMESTAMP)
       AND m.type NOT IN ('INTERACTION_PREFERENCE', 'DERIVED_INSIGHT')
       AND (m.id = ANY (v_review) OR m.id = ANY (v_servable))
     ORDER BY (m.id = ANY (v_review)) DESC, (m.id = ANY (v_given)) DESC,
              (w.n + CASE WHEN EXISTS (SELECT 1 FROM cognition_private.living_context_links l WHERE l.context_id = ANY (v_contexts) AND l.kind = 'MEMORY' AND l.item_id = m.id) THEN 2 ELSE 0 END) DESC,
              (p.pending_state IS NOT DISTINCT FROM 'OPEN') DESC, coalesce(p.last_stated_at, m.created_at) DESC, m.id DESC
  LOOP
    EXIT WHEN v_used + 40 > p_token_budget;
    CONTINUE WHEN v_used + v_item.cost > p_token_budget;
    v_known := v_known || v_item.id;
    v_used := v_used + v_item.cost;
  END LOOP;
  -- Memories no reflection labelled yet (one the person asked ANDEEL to remember): four at a time, as the capture took them.
  v_known := v_known || ARRAY(SELECT m.id FROM public.memories m
     WHERE m.user_id = v_row.user_id AND m.status = 'ACTIVE' AND m.type NOT IN ('INTERACTION_PREFERENCE', 'DERIVED_INSIGHT') AND NOT m.id = ANY (v_known)
       AND NOT EXISTS (SELECT 1 FROM public.memory_retrieval_profiles p WHERE p.memory_id = m.id AND p.semantic_indexed)
       AND m.id = ANY (v_servable) ORDER BY m.created_at, m.id LIMIT 4);
  RETURN jsonb_build_object(
    'known', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'type', m.type, 'content', m.content, 'subject', coalesce(a.subject, 'UNATTRIBUTED'),
                 'personName', l.person_name, 'personRelation', l.person_relation, 'temporal', p.temporal, 'ended', p.ended_at IS NOT NULL, 'pending', p.pending_state,
                 'said', to_char(coalesce(p.last_stated_at, m.created_at) AT TIME ZONE 'UTC', 'YYYY-MM-DD'), 'source', m.source,
                 'confirmedByTyping', EXISTS (SELECT 1 FROM public.memory_typed_confirmations c WHERE c.memory_id = m.id AND c.user_id = m.user_id),
                 'originTurnId', (SELECT o.origin_turn_id FROM public.memory_source_origin_v1(v_row.user_id, m.id) o),
                 'restsOn', ARRAY(SELECT s.source_memory_id FROM cognition_private.memory_evidence_sources s WHERE s.memory_id = m.id AND s.user_id = v_row.user_id AND s.source_memory_id IS NOT NULL ORDER BY 1),
                 'review', m.id = ANY (v_review), 'unlabelled', NOT coalesce(p.semantic_indexed, false)) ORDER BY u.o), '[]')
               FROM unnest(v_known) WITH ORDINALITY u(id, o) JOIN public.memories m ON m.id = u.id
               LEFT JOIN public.memory_subject_attributions a ON a.memory_id = m.id AND a.user_id = m.user_id
               LEFT JOIN public.memory_retrieval_profiles p ON p.memory_id = m.id AND p.user_id = m.user_id
               LEFT JOIN public.memory_person_labels l ON l.memory_id = m.id AND l.user_id = m.user_id),
    'readings', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'version', h.version, 'status', h.status, 'statement', h.statement,
                    'evidence', to_jsonb(h.supporting_evidence_ids || h.contradicting_evidence_ids)) ORDER BY h.o), '[]')
                   FROM (SELECT h1.*, sum(cognition_private.estimated_item_tokens_v1(h1.statement)) OVER (ORDER BY h1.o) AS running FROM (
                           SELECT h0.*, row_number() OVER (ORDER BY (EXISTS (SELECT 1 FROM unnest(h0.supporting_evidence_ids || h0.contradicting_evidence_ids) e(e)
                                                                              WHERE replace(e.e, 'memory:', '') = ANY (v_known::text[]))) DESC, h0.updated_at DESC, h0.id) AS o
                             FROM public.hypotheses h0
                            WHERE h0.user_id = v_row.user_id AND h0.origin = 'SYSTEM_GENERATED' AND h0.status IN ('ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK')
                              AND NOT cognition_private.reading_barred_v1(v_row.user_id, h0.id)) h1) h
                  WHERE h.running <= p_token_budget / 2),
    -- every open context by name, so that none is made twice; its description with it while the budget lasts, the touched ones first
    'contexts', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'description', CASE WHEN c.running <= p_token_budget / 2 THEN c.description END,
                    'described', c.description IS NOT NULL, 'touched', c.id = ANY (v_contexts),
                    'memoryIds', c.memory_ids, 'readingIds', c.reading_ids, 'threadIds', c.thread_ids) ORDER BY c.o), '[]')
                   FROM (SELECT x.*, sum(cognition_private.estimated_item_tokens_v1(coalesce(x.description, ''))) OVER (ORDER BY x.o) AS running FROM (
                          SELECT y.*, row_number() OVER (ORDER BY (y.id = ANY (v_contexts) OR y.memory_ids && v_known[1:20]) DESC, y.updated_at DESC, y.id) AS o
                            FROM cognition_private.living_contexts_v1(v_row.user_id) y) x) c),
    'note', (SELECT coalesce(jsonb_agg(n.sentence ORDER BY n.position), '[]') FROM cognition_private.opening_note_v1(v_row.user_id) n),
    -- the topics: those the stretch is about first; every one by name (a unit may belong to any), descriptions while the budget lasts
    'topics', cognition_private.reflection_topics_v1(v_row.user_id, v_threads, p_token_budget / 2),
    'relations', (SELECT coalesce(jsonb_agg(DISTINCT jsonb_build_object('threadId', r.thread_id, 'relatedThreadId', r.related_thread_id, 'relation', r.relation)), '[]')
                    FROM public.server_read_thread_relations_v1(v_row.user_id, v_threads, NULL, NULL) r WHERE r.thread_id = ANY (v_threads)));
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. THE WRITE
-- ---------------------------------------------------------------------------------------------------------------------
-- p_contexts: [{ id, created, name, description, closed, add: [{kind, id}], remove: [{kind, id}], joins: [id] }], ids already verified
-- by the server; here only what is the person's and stands is linked.
CREATE FUNCTION cognition_private.apply_living_contexts_v1(p_user_id uuid, p_contexts jsonb) RETURNS void
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  e jsonb;
  v_id uuid;
  v_from uuid;
BEGIN
  FOR e IN SELECT x FROM jsonb_array_elements(p_contexts) x LOOP
    v_id := (e ->> 'id')::uuid;
    IF (e ->> 'created')::boolean THEN
      CONTINUE WHEN (e ->> 'name') IS NULL;
      INSERT INTO cognition_private.living_contexts (id, user_id, name, description) VALUES (v_id, p_user_id, e ->> 'name', e ->> 'description');
    ELSE
      PERFORM 1 FROM cognition_private.living_contexts c WHERE c.id = v_id AND c.user_id = p_user_id AND c.state = 'OPEN' FOR UPDATE;
      CONTINUE WHEN NOT FOUND;
      INSERT INTO cognition_private.living_context_versions (context_id, user_id, version, name, description, state)
        SELECT c.id, c.user_id, c.version, c.name, c.description, c.state FROM cognition_private.living_contexts c WHERE c.id = v_id;
      UPDATE cognition_private.living_contexts c SET name = coalesce(e ->> 'name', c.name), description = coalesce(e ->> 'description', c.description), version = c.version + 1,
             state = CASE WHEN (e ->> 'closed')::boolean THEN 'CLOSED' ELSE 'OPEN' END,
             -- a new description is written over what it rests on now; without one the old one keeps its date (and stays withheld if it was)
             updated_at = CASE WHEN (e ->> 'description') IS NOT NULL THEN pg_catalog.clock_timestamp() ELSE c.updated_at END
       WHERE c.id = v_id;
    END IF;
    DELETE FROM cognition_private.living_context_links l USING jsonb_array_elements(e -> 'remove') r
     WHERE l.context_id = v_id AND l.kind = r ->> 'kind' AND l.item_id = (r ->> 'id')::uuid;
    -- Joined: what the other held together is held here from now on.
    FOR v_from IN SELECT (j #>> '{}')::uuid FROM jsonb_array_elements(e -> 'joins') j LOOP
      CONTINUE WHEN v_from = v_id OR NOT EXISTS (SELECT 1 FROM cognition_private.living_contexts c WHERE c.id = v_from AND c.user_id = p_user_id AND c.state = 'OPEN');
      INSERT INTO cognition_private.living_context_links (context_id, user_id, kind, item_id, added_at)
        SELECT v_id, l.user_id, l.kind, l.item_id, l.added_at FROM cognition_private.living_context_links l WHERE l.context_id = v_from ON CONFLICT DO NOTHING;
      DELETE FROM cognition_private.living_context_links l WHERE l.context_id = v_from;
      UPDATE cognition_private.living_contexts c SET state = 'CLOSED', version = c.version + 1 WHERE c.id = v_from;
    END LOOP;
    INSERT INTO cognition_private.living_context_links (context_id, user_id, kind, item_id)
    SELECT DISTINCT v_id, p_user_id, a ->> 'kind', (a ->> 'id')::uuid FROM jsonb_array_elements(e -> 'add') a
     WHERE CASE a ->> 'kind'
             WHEN 'MEMORY' THEN EXISTS (SELECT 1 FROM cognition_private.servable_memory_ids_v1(p_user_id, ARRAY[(a ->> 'id')::uuid]))
             WHEN 'READING' THEN EXISTS (SELECT 1 FROM public.hypotheses h WHERE h.id = (a ->> 'id')::uuid AND h.user_id = p_user_id)
             WHEN 'THREAD' THEN EXISTS (SELECT 1 FROM public.conversation_threads t WHERE t.id = (a ->> 'id')::uuid AND t.user_id = p_user_id) ELSE false END
    ON CONFLICT DO NOTHING;
    -- A context rests on something, or it is not one.
    IF (e ->> 'created')::boolean AND NOT EXISTS (SELECT 1 FROM cognition_private.living_context_links l WHERE l.context_id = v_id) THEN
      DELETE FROM cognition_private.living_contexts c WHERE c.id = v_id;
    END IF;
  END LOOP;
END$$;

-- COMPLETED; NO_OP (another worker holds the stretch, or finished it); DISCARDED (a consent, deletion or forgetting since it was
-- begun: nothing is written, the stretch is unlearned and may be taken at once). Any other refusal raises: nothing commits.
--   p_learned: [{ turnId, command }] in the order said (0298's command); p_formation: 0288's shape; p_note: null (unchanged) or
--   [{ sentence, memoryIds, readingIds }]; p_topics: null or what the topic writers are to be offered.
CREATE FUNCTION public.server_complete_reflection_v1(p_reflection_id uuid, p_attempt integer, p_learned jsonb, p_formation jsonb, p_contexts jsonb, p_note jsonb, p_topics jsonb)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_row cognition_private.reflections;
  v_all uuid[];
  e jsonb;
  v_open uuid[];
  v_eligible uuid[];
  v_formation jsonb;
  v_exec public.post_response_intelligence_executions;
BEGIN
  IF p_reflection_id IS NULL OR p_attempt IS NULL OR jsonb_typeof(p_learned) IS DISTINCT FROM 'array' OR jsonb_typeof(p_contexts) IS DISTINCT FROM 'array'
     OR (p_note IS NOT NULL AND jsonb_typeof(p_note) NOT IN ('array', 'null')) OR NOT coalesce(cognition_private.knowledge_formation_shape_valid_v2(p_formation), false) THEN
    RAISE EXCEPTION 'INVALID_REFLECTION' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_row FROM cognition_private.reflections r WHERE r.id = p_reflection_id FOR UPDATE;
  IF NOT FOUND OR v_row.state <> 'CLAIMED' OR v_row.attempt <> p_attempt THEN RETURN 'NO_OP'; END IF;
  v_all := v_row.turn_ids || ARRAY(SELECT a.id FROM public.conversation_turns a WHERE a.source_turn_id = ANY (v_row.turn_ids) AND a.role = 'ASSISTANT');
  IF NOT cognition_private.unified_v1(v_row.user_id) OR NOT cognition_private.formation_active_v1(v_row.user_id)
     OR cognition_private.evidence_fence_v1(v_row.user_id, v_all, '{}', jsonb_build_array(jsonb_build_object('kind', 'SESSION', 'id', v_row.session_id)), true) <> 'PROCEED'
     OR (SELECT coalesce((SELECT h.epoch FROM cognition_private.consent_heads h WHERE h.user_id = v_row.user_id), 1)) <> v_row.epoch
     OR EXISTS (SELECT 1 FROM cognition_private.forget_scopes f WHERE f.user_id = v_row.user_id AND f.state = 'CONFIRMED' AND (f.named_at IS NULL OR f.confirmed_at > v_row.claimed_at))
     OR EXISTS (SELECT 1 FROM cognition_private.forgetting_awaited_v1(v_row.user_id) f WHERE NOT f.named OR f.created_at > v_row.claimed_at) THEN
    DELETE FROM cognition_private.reflections r WHERE r.id = v_row.id;
    RETURN 'DISCARDED';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(p_learned) x WHERE NOT (x ->> 'turnId')::uuid = ANY (v_row.turn_ids)) THEN
    RAISE EXCEPTION 'INVALID_REFLECTION' USING ERRCODE = '22023';
  END IF;

  FOR e IN SELECT x FROM jsonb_array_elements(p_learned) x LOOP
    PERFORM cognition_private.learn_turn_v1(v_row.user_id, (e ->> 'turnId')::uuid, e -> 'command');
  END LOOP;

  -- Readings and matters over what is now stored: a Reading rests only on what the canonical evidence rule (0036) lets it.
  SELECT * INTO v_exec FROM public.post_response_intelligence_executions x WHERE x.source_turn_id = v_row.turn_ids[cardinality(v_row.turn_ids)] AND x.user_id = v_row.user_id;
  IF FOUND THEN
    v_eligible := ARRAY(SELECT i.memory_id FROM cognition_private.formation_evidence_ids_v1(v_row.user_id, CURRENT_TIMESTAMP) i);
    v_formation := p_formation || jsonb_build_object(
      'readings', (SELECT coalesce(jsonb_agg(r.v || jsonb_build_object('supporting', r.s, 'contradicting', r.c) ORDER BY r.o), '[]') FROM (
         SELECT x.v, x.o, cognition_private.only_ids_v1(x.v -> 'supporting', v_eligible) AS s, cognition_private.only_ids_v1(x.v -> 'contradicting', v_eligible) AS c
           FROM jsonb_array_elements(p_formation -> 'readings') WITH ORDINALITY x(v, o)) r WHERE jsonb_array_length(r.s) > 0),
      'moves', (SELECT coalesce(jsonb_agg(x.v || jsonb_build_object('supporting', cognition_private.only_ids_v1(x.v -> 'supporting', v_eligible),
                  'contradicting', cognition_private.only_ids_v1(x.v -> 'contradicting', v_eligible)) ORDER BY x.o), '[]') FROM jsonb_array_elements(p_formation -> 'moves') WITH ORDINALITY x(v, o)));
    v_open := ARRAY(SELECT m.id FROM public.memories m LEFT JOIN public.memory_retrieval_profiles p ON p.memory_id = m.id AND p.user_id = m.user_id
       WHERE m.user_id = v_row.user_id AND m.type NOT IN ('INTERACTION_PREFERENCE', 'DERIVED_INSIGHT') AND p.ended_at IS NULL
         AND m.id IN (SELECT s FROM cognition_private.servable_memory_ids_v1(v_row.user_id, ARRAY(SELECT (o.v #>> '{}')::uuid FROM jsonb_array_elements(p_formation -> 'pendingOpen') o(v))) s));
    INSERT INTO public.memory_retrieval_profiles (memory_id, user_id, semantic_indexed, slot, temporal)
      SELECT o, v_row.user_id, false, NULL, NULL FROM unnest(v_open) o ON CONFLICT (memory_id) DO NOTHING;
    PERFORM public.post_response_owner_enter_v1(v_exec.id, v_exec.attempt_count);
    PERFORM cognition_private.apply_knowledge_formation_v1(v_row.user_id, v_row.session_id, v_formation, v_open);
    PERFORM public.post_response_owner_leave_v1();
  END IF;

  PERFORM cognition_private.apply_living_contexts_v1(v_row.user_id, p_contexts);
  IF jsonb_typeof(p_note) = 'array' THEN
    DELETE FROM cognition_private.opening_notes n WHERE n.user_id = v_row.user_id;
    INSERT INTO cognition_private.opening_notes (user_id, position, sentence, memory_ids, reading_ids)
    SELECT v_row.user_id, x.o, x.e ->> 'sentence', ARRAY(SELECT (i #>> '{}')::uuid FROM jsonb_array_elements(x.e -> 'memoryIds') i), ARRAY(SELECT (i #>> '{}')::uuid FROM jsonb_array_elements(x.e -> 'readingIds') i)
      FROM jsonb_array_elements(p_note) WITH ORDINALITY x(e, o);
    -- A sentence that would never be given (it rests on something that was not stored after all) is not kept.
    DELETE FROM cognition_private.opening_notes n WHERE n.user_id = v_row.user_id AND n.position NOT IN (SELECT v.position FROM cognition_private.opening_note_v1(v_row.user_id) v);
  END IF;
  INSERT INTO cognition_private.learned_turns (turn_id, user_id, session_id) SELECT t, v_row.user_id, v_row.session_id FROM unnest(v_row.turn_ids) t ON CONFLICT DO NOTHING;
  UPDATE cognition_private.reflections r SET state = 'DONE', completed_at = pg_catalog.clock_timestamp(), attempt = 1, lease_until = pg_catalog.clock_timestamp(),
         topics = CASE WHEN jsonb_typeof(p_topics) = 'object' THEN p_topics END
   WHERE r.id = v_row.id;
  RETURN 'COMPLETED';
END$$;

CREATE FUNCTION cognition_private.only_ids_v1(p_ids jsonb, p_allowed uuid[]) RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT coalesce(jsonb_agg(i ORDER BY o), '[]') FROM jsonb_array_elements(p_ids) WITH ORDINALITY x(i, o) WHERE (i #>> '{}')::uuid = ANY (p_allowed)
$$;

-- The topic writers were offered these changes (a refused one cost only itself). p_later: what can only be judged once the
-- conversation has paused (joining or splitting topics), offered again after p_later_ms; null when nothing is left.
CREATE FUNCTION public.server_reflection_topics_done_v1(p_reflection_id uuid, p_attempt integer, p_later jsonb, p_later_ms integer) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  UPDATE cognition_private.reflections r SET topics = CASE WHEN jsonb_typeof(p_later) = 'object' AND r.topics IS NOT NULL THEN p_later END,
         lease_until = pg_catalog.clock_timestamp() + pg_catalog.make_interval(secs => LEAST(GREATEST(p_later_ms, 0), 86400000) / 1000.0)
   WHERE r.id = p_reflection_id AND r.state = 'DONE' AND r.attempt = p_attempt
$$;

-- Nothing was asked (no permit, consent not usable now): the stretch is free again at once.
CREATE FUNCTION public.server_release_reflection_v1(p_reflection_id uuid, p_attempt integer) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$ DELETE FROM cognition_private.reflections r WHERE r.id = p_reflection_id AND r.state = 'CLAIMED' AND r.attempt = p_attempt $$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. A FORGETTING REMOVES ANDEEL'S OWN WORDS AT ONCE
-- ---------------------------------------------------------------------------------------------------------------------
-- The note and the descriptions are derived and will be written again; which of their sentences carried the matter in other words is
-- not guessed: all of them go, in the same transaction. The name of a context that held the deleted fact goes with them; so do the
-- topic changes still waiting. What a context holds together stands.
CREATE FUNCTION cognition_private.erase_derived_words_v1(p_user_id uuid, p_memory_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  DELETE FROM cognition_private.opening_notes n WHERE n.user_id = p_user_id;
  DELETE FROM cognition_private.living_context_versions v WHERE v.user_id = p_user_id;
  UPDATE cognition_private.living_contexts c
     SET description = NULL,
         name = CASE WHEN EXISTS (SELECT 1 FROM cognition_private.living_context_links l WHERE l.context_id = c.id AND l.kind = 'MEMORY' AND l.item_id = p_memory_id) THEN NULL ELSE c.name END
   WHERE c.user_id = p_user_id;
  DELETE FROM cognition_private.living_context_links l WHERE l.user_id = p_user_id AND l.kind = 'MEMORY' AND l.item_id = p_memory_id;
  UPDATE cognition_private.reflections r SET topics = NULL WHERE r.user_id = p_user_id AND r.topics IS NOT NULL;
END$$;
CREATE FUNCTION cognition_private.erase_derived_words_trigger_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM cognition_private.erase_derived_words_v1(NEW.user_id, (to_jsonb(NEW) ->> 'subject_id')::uuid);
  RETURN NULL;
END$$;
CREATE TRIGGER suppression_marks_erase_derived_words AFTER INSERT ON cognition_private.suppression_marks
  FOR EACH ROW EXECUTE FUNCTION cognition_private.erase_derived_words_trigger_v1();
CREATE TRIGGER forget_scopes_erase_derived_words AFTER INSERT OR UPDATE OF state ON cognition_private.forget_scopes
  FOR EACH ROW WHEN (NEW.state = 'CONFIRMED') EXECUTE FUNCTION cognition_private.erase_derived_words_trigger_v1();

-- A withdrawal's erasure removes the contexts themselves (0289's step, which already removes the picture).
SELECT pg_temp.isr01_0299_edit('cognition_private.erase_knowledge_organization_v1(cognition_private.erasure_runs)', jsonb_build_array(jsonb_build_object(
  'from', $e$  RETURN v_n + v_m;
END$e$, 'to', $e$  v_n := v_n + v_m;
  -- ISR-01 (0299): the opening note; the contexts when consent was withdrawn.
  DELETE FROM cognition_private.opening_notes o WHERE o.user_id = p_run.user_id AND o.formed_at <= p_run.requested_at;
  GET DIAGNOSTICS v_m = ROW_COUNT;
  v_n := v_n + v_m;
  DELETE FROM cognition_private.living_contexts c WHERE c.user_id = p_run.user_id AND p_run.origin = 'CONSENT_ERASURE';
  GET DIAGNOSTICS v_m = ROW_COUNT;
  RETURN v_n + v_m;
END$e$)));
SELECT pg_temp.isr01_0299_edit('cognition_private.erasure_remaining_v1(cognition_private.erasure_runs)', jsonb_build_array(jsonb_build_object(
  'from', $e$      OR EXISTS (SELECT 1 FROM cognition_private.personal_picture x WHERE x.user_id = p_run.user_id AND x.formed_at <= p_run.requested_at)$e$,
  'to', $e$      OR EXISTS (SELECT 1 FROM cognition_private.personal_picture x WHERE x.user_id = p_run.user_id AND x.formed_at <= p_run.requested_at)
      OR EXISTS (SELECT 1 FROM cognition_private.opening_notes x WHERE x.user_id = p_run.user_id AND x.formed_at <= p_run.requested_at)
      OR (p_run.origin = 'CONSENT_ERASURE' AND EXISTS (SELECT 1 FROM cognition_private.living_contexts x WHERE x.user_id = p_run.user_id))$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. ONE PATH AT A TIME
-- ---------------------------------------------------------------------------------------------------------------------
-- The separate formation and consolidation passes offer nothing of a person on the unified path. A disagreement a live call left
-- (RECONCILIATION) keeps its own judge. Switching a person back gives them the previous passes again.
DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['public.server_claim_formation_episode_v3(integer,integer,integer,integer)'] LOOP
    PERFORM pg_temp.isr01_0299_edit(f::regprocedure, jsonb_build_array(jsonb_build_object('from', 'AND cognition_private.formation_active_v1(e.user_id)',
      'to', 'AND cognition_private.formation_active_v1(e.user_id) AND NOT cognition_private.unified_v1(e.user_id)')));
  END LOOP;
END$$;
SELECT pg_temp.isr01_0299_edit('public.server_claim_consolidation_work_v1(uuid)', jsonb_build_array(jsonb_build_object(
  'from', $e$     WHERE w.state = 'PENDING' OR (w.state = 'CLAIMED' AND w.lease_until < clock_timestamp())$e$,
  'to', $e$     WHERE (w.state = 'PENDING' OR (w.state = 'CLAIMED' AND w.lease_until < clock_timestamp()))
       AND (w.scope_kind = 'RECONCILIATION' OR NOT cognition_private.unified_v1(w.user_id))$e$)));

DO $$
DECLARE f regprocedure;
BEGIN
  FOR f IN SELECT p.oid::regprocedure FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
            WHERE n.nspname IN ('public', 'cognition_private') AND p.proname IN ('server_claim_reflection_v1', 'server_reflection_material_v1', 'server_complete_reflection_v1',
              'server_reflection_topics_done_v1', 'server_release_reflection_v1', 'reflection_topics_v1', 'forgetting_awaited_v1', 'unlearned_turns_v1', 'reflection_units_v1', 'living_contexts_v1', 'opening_note_v1', 'apply_living_contexts_v1',
              'only_ids_v1', 'erase_derived_words_v1', 'erase_derived_words_trigger_v1') LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role', f);
    IF f::text LIKE 'server_%' OR f::text LIKE 'public.server_%' THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f); END IF;
  END LOOP;
END$$;
DROP FUNCTION pg_temp.isr01_0299_edit(regprocedure, jsonb);
