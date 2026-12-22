-- 0289 - ISR-01 ARC 2 / Stage 4 (Deep Personal Understanding), Step 3: Knowledge Organization and the Active Knowledge Context.
--
-- WHAT THIS ADDS (all of it DERIVED: an index and a summary over the canonical Memories and Readings, never a source of facts)
--   1. Context keys: free-text retrieval keys a Memory carries ("the family", "the move"). An index for grouping at
--      retrieval only. A key is never a topic: nothing here reads or writes a topic table, and grouping Memories under a
--      key cannot merge, rename or re-attribute a topic.
--   2. The Personal Picture: a few sentences per person, each resting on the ids of the Memories / Readings it was formed
--      from. It is regenerable, it is not user-facing, it carries no type, score or label, and a sentence stops being
--      served the moment any item it rests on stops being usable (the validity is computed at every read, not stored).
--   3. The episode commands, second version: 0288's claim and commit, unchanged, with the organization read / written in
--      the same transaction (the watermark still advances exactly once).
--   4. The reply's one fenced read per turn (server_active_knowledge_v1): which retained Memories are still usable, the
--      person's knowledge version, the valid Picture, the open matters, and the bundles of the keys now in play.
--
-- WHAT THIS DOES NOT DO
--   * No topic table, no Live Map projection, no Memory row and no Reading row is written here.
--   * Nothing is served for a person whose PICTURE responsibility is not ACTIVE (every person defaults to LEGACY).
--   * No scheduling, polling, notification or outreach: an open matter is knowledge the reply may see, nothing more.
--
-- SWITCHES (owner-only cognition_private.operator_set_activation_mode_v1, per person)
--   READING_FORMATION = ACTIVE  -> the organization is WRITTEN (it is formed with the knowledge, by the same pass).
--   PICTURE           = ACTIVE  -> the organization is SERVED to the reply.

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. CONTEXT KEYS
-- ---------------------------------------------------------------------------------------------------------------------
-- Kept beside, not inside, public.memory_retrieval_terms: that table is read by the lexical retriever of every person, and
-- a key written there would change what LEGACY retrieval matches.
CREATE TABLE cognition_private.memory_context_keys (
  memory_id uuid NOT NULL,
  user_id uuid NOT NULL,
  context_key text NOT NULL,
  -- The key's words as the retriever normalises a message's words (written by the server with the key).
  terms text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
  CONSTRAINT cognition_memory_context_keys_pkey PRIMARY KEY (memory_id, context_key),
  CONSTRAINT cognition_memory_context_keys_memory_fk FOREIGN KEY (memory_id, user_id) REFERENCES public.memories (id, user_id) ON DELETE CASCADE,
  CONSTRAINT cognition_memory_context_keys_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE,
  CONSTRAINT cognition_memory_context_keys_key_check CHECK (pg_catalog.char_length(context_key) BETWEEN 1 AND 60
    AND context_key = pg_catalog.lower(pg_catalog.btrim(context_key))),
  CONSTRAINT cognition_memory_context_keys_terms_check CHECK (pg_catalog.cardinality(terms) <= 6)
);
CREATE INDEX cognition_memory_context_keys_user_key_idx ON cognition_private.memory_context_keys (user_id, context_key);

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. THE PERSONAL PICTURE
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE cognition_private.personal_picture (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  user_id uuid NOT NULL,
  sentence text NOT NULL,
  memory_ids uuid[] NOT NULL DEFAULT '{}',
  reading_ids uuid[] NOT NULL DEFAULT '{}',
  episode_id uuid NOT NULL,
  formed_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
  CONSTRAINT cognition_personal_picture_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE,
  CONSTRAINT cognition_personal_picture_episode_fk FOREIGN KEY (episode_id) REFERENCES cognition_private.formation_episodes (id) ON DELETE CASCADE,
  CONSTRAINT cognition_personal_picture_sentence_check CHECK (pg_catalog.char_length(pg_catalog.btrim(sentence)) BETWEEN 1 AND 400),
  -- A sentence always rests on something: a sentence with no item under it could never be withdrawn with its evidence.
  CONSTRAINT cognition_personal_picture_rests_check CHECK (pg_catalog.cardinality(memory_ids) + pg_catalog.cardinality(reading_ids) BETWEEN 1 AND 8)
);
CREATE INDEX cognition_personal_picture_user_idx ON cognition_private.personal_picture (user_id, formed_at);

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. WHAT MAY BE SERVED NOW (one definition, used by every reader below)
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION cognition_private.organization_active_v1(p_user_id uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM cognition_private.activation_modes m
                  WHERE m.user_id = p_user_id AND m.responsibility = 'PICTURE' AND m.mode = 'ACTIVE')
$$;

-- Of these Memories, those that are the person's, live, unexpired and not barred. Consent is the caller's first question.
CREATE FUNCTION cognition_private.servable_memory_ids_v1(p_user_id uuid, p_ids uuid[]) RETURNS SETOF uuid
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT m.id FROM public.memories m
   WHERE m.user_id = p_user_id AND m.id = ANY (p_ids) AND m.status = 'ACTIVE'
     AND (m.expires_at IS NULL OR m.expires_at > CURRENT_TIMESTAMP)
     AND NOT EXISTS (SELECT 1 FROM cognition_private.barred_set_v1(p_user_id) b WHERE b.kind = 'MEMORY' AND b.id = m.id)
$$;

-- The keys of the Memories that may be served now. A key is a few words derived from a Memory: where its Memory may not
-- be served (barred, forgotten, expired, not live), neither may its name - not to the reply, not to the pass.
CREATE FUNCTION cognition_private.servable_context_keys_v1(p_user_id uuid)
RETURNS SETOF cognition_private.memory_context_keys
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT k.* FROM cognition_private.memory_context_keys k
   WHERE k.user_id = p_user_id
     AND k.memory_id IN (SELECT cognition_private.servable_memory_ids_v1(p_user_id,
                           ARRAY(SELECT x.memory_id FROM cognition_private.memory_context_keys x WHERE x.user_id = p_user_id)))
$$;

-- The sentences every item of which still stands: a Memory live, unbarred and not ended; a Reading the person's, in a
-- standing that still holds, unbarred. One item gone and the sentence is not served (and is removed at the next commit).
CREATE FUNCTION cognition_private.personal_picture_valid_v1(p_user_id uuid)
RETURNS SETOF cognition_private.personal_picture
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT s.* FROM cognition_private.personal_picture s
   WHERE s.user_id = p_user_id
     AND (SELECT count(*) FROM cognition_private.servable_memory_ids_v1(p_user_id, s.memory_ids) v
           WHERE NOT EXISTS (SELECT 1 FROM public.memory_retrieval_profiles p WHERE p.memory_id = v AND p.user_id = p_user_id AND p.ended_at IS NOT NULL))
         = pg_catalog.cardinality(s.memory_ids)
     AND (SELECT count(*) FROM public.hypotheses h
           WHERE h.user_id = p_user_id AND h.id = ANY (s.reading_ids) AND h.status IN ('ACTIVE', 'SUPPORTED')
             AND NOT EXISTS (SELECT 1 FROM cognition_private.barred_set_v1(p_user_id) b WHERE b.kind = 'READING' AND b.id = h.id))
         = pg_catalog.cardinality(s.reading_ids)
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. WRITING THE ORGANIZATION (with the episode, in its transaction)
-- ---------------------------------------------------------------------------------------------------------------------
-- {"keys":[{"memoryId":uuid,"key":text,"terms":[text]}] <=48, "pictureDrop":[uuid] <=12,
--  "pictureAdd":[{"sentence":text,"memoryIds":[uuid],"readingIds":[uuid]}] <=4}; exactly these keys.
-- The ONE text rule of a key and of a sentence: any run of white space is one space, none at either end. The shape check
-- and the writer both use it, so what the check admits the writer can always store.
CREATE FUNCTION cognition_private.organization_text_v1(p_text text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT pg_catalog.btrim(pg_catalog.regexp_replace(p_text, '\s+', ' ', 'g'))
$$;

CREATE FUNCTION cognition_private.knowledge_organization_shape_valid_v1(p_organization jsonb) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
DECLARE
  v_item jsonb;
  v_uuid constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
BEGIN
  IF p_organization IS NULL OR pg_catalog.jsonb_typeof(p_organization) <> 'object'
     OR (SELECT count(*) FROM pg_catalog.jsonb_object_keys(p_organization)) <> 3
     OR pg_catalog.jsonb_typeof(p_organization -> 'keys') IS DISTINCT FROM 'array'
     OR pg_catalog.jsonb_typeof(p_organization -> 'pictureDrop') IS DISTINCT FROM 'array'
     OR pg_catalog.jsonb_typeof(p_organization -> 'pictureAdd') IS DISTINCT FROM 'array'
     OR pg_catalog.jsonb_array_length(p_organization -> 'keys') > 48
     OR pg_catalog.jsonb_array_length(p_organization -> 'pictureDrop') > 12
     OR pg_catalog.jsonb_array_length(p_organization -> 'pictureAdd') > 4 THEN
    RETURN false;
  END IF;
  FOR v_item IN SELECT e FROM pg_catalog.jsonb_array_elements(p_organization -> 'keys') e LOOP
    IF pg_catalog.jsonb_typeof(v_item) <> 'object' OR (SELECT count(*) FROM pg_catalog.jsonb_object_keys(v_item)) <> 3
       OR pg_catalog.jsonb_typeof(v_item -> 'memoryId') IS DISTINCT FROM 'string' OR (v_item ->> 'memoryId') !~ v_uuid
       OR pg_catalog.jsonb_typeof(v_item -> 'key') IS DISTINCT FROM 'string'
       OR pg_catalog.char_length(cognition_private.organization_text_v1(v_item ->> 'key')) NOT BETWEEN 1 AND 60
       OR pg_catalog.jsonb_typeof(v_item -> 'terms') IS DISTINCT FROM 'array' OR pg_catalog.jsonb_array_length(v_item -> 'terms') > 6
       OR EXISTS (SELECT 1 FROM pg_catalog.jsonb_array_elements(v_item -> 'terms') t
                   WHERE pg_catalog.jsonb_typeof(t) <> 'string' OR pg_catalog.char_length(t #>> '{}') NOT BETWEEN 1 AND 60) THEN
      RETURN false;
    END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_catalog.jsonb_array_elements(p_organization -> 'pictureDrop') d
              WHERE pg_catalog.jsonb_typeof(d) <> 'string' OR (d #>> '{}') !~ v_uuid) THEN
    RETURN false;
  END IF;
  FOR v_item IN SELECT e FROM pg_catalog.jsonb_array_elements(p_organization -> 'pictureAdd') e LOOP
    IF pg_catalog.jsonb_typeof(v_item) <> 'object' OR (SELECT count(*) FROM pg_catalog.jsonb_object_keys(v_item)) <> 3
       OR pg_catalog.jsonb_typeof(v_item -> 'sentence') IS DISTINCT FROM 'string'
       OR pg_catalog.char_length(cognition_private.organization_text_v1(v_item ->> 'sentence')) NOT BETWEEN 1 AND 400
       OR pg_catalog.jsonb_typeof(v_item -> 'memoryIds') IS DISTINCT FROM 'array'
       OR pg_catalog.jsonb_typeof(v_item -> 'readingIds') IS DISTINCT FROM 'array'
       OR pg_catalog.jsonb_array_length(v_item -> 'memoryIds') + pg_catalog.jsonb_array_length(v_item -> 'readingIds') NOT BETWEEN 1 AND 8
       OR EXISTS (SELECT 1 FROM pg_catalog.jsonb_array_elements((v_item -> 'memoryIds') || (v_item -> 'readingIds')) r
                   WHERE pg_catalog.jsonb_typeof(r) <> 'string' OR (r #>> '{}') !~ v_uuid) THEN
      RETURN false;
    END IF;
  END LOOP;
  RETURN true;
END;$$;

-- Applies one organization. Each part is skipped, never failed, when what it names is not usable: a key for a Memory
-- that is not the person's live one; a sentence one item of which does not stand. At most 4 keys a Memory and 12
-- sentences a person. Sentences that stopped standing are removed here (housekeeping: they were already not served).
CREATE FUNCTION cognition_private.apply_knowledge_organization_v1(p_user_id uuid, p_episode_id uuid, p_organization jsonb)
RETURNS void
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_item jsonb;
  v_memory uuid;
  v_key text;
  v_memories uuid[];
  v_readings uuid[];
BEGIN
  FOR v_item IN SELECT e FROM pg_catalog.jsonb_array_elements(p_organization -> 'keys') e LOOP
    v_memory := (v_item ->> 'memoryId')::uuid;
    v_key := pg_catalog.btrim(pg_catalog.lower(cognition_private.organization_text_v1(v_item ->> 'key')));
    CONTINUE WHEN NOT EXISTS (SELECT 1 FROM cognition_private.servable_memory_ids_v1(p_user_id, ARRAY[v_memory]))
               OR (SELECT count(*) FROM cognition_private.memory_context_keys k WHERE k.memory_id = v_memory) >= 4;
    INSERT INTO cognition_private.memory_context_keys (memory_id, user_id, context_key, terms)
    VALUES (v_memory, p_user_id, v_key, ARRAY(SELECT DISTINCT t #>> '{}' FROM pg_catalog.jsonb_array_elements(v_item -> 'terms') t))
    ON CONFLICT ON CONSTRAINT cognition_memory_context_keys_pkey DO NOTHING;
  END LOOP;

  DELETE FROM cognition_private.personal_picture s
   WHERE s.user_id = p_user_id
     AND (s.id IN (SELECT (d #>> '{}')::uuid FROM pg_catalog.jsonb_array_elements(p_organization -> 'pictureDrop') d)
          OR s.id NOT IN (SELECT v.id FROM cognition_private.personal_picture_valid_v1(p_user_id) v));

  FOR v_item IN SELECT e FROM pg_catalog.jsonb_array_elements(p_organization -> 'pictureAdd') e LOOP
    EXIT WHEN (SELECT count(*) FROM cognition_private.personal_picture s WHERE s.user_id = p_user_id) >= 12;
    v_memories := ARRAY(SELECT DISTINCT (r #>> '{}')::uuid FROM pg_catalog.jsonb_array_elements(v_item -> 'memoryIds') r);
    v_readings := ARRAY(SELECT DISTINCT (r #>> '{}')::uuid FROM pg_catalog.jsonb_array_elements(v_item -> 'readingIds') r);
    INSERT INTO cognition_private.personal_picture (user_id, sentence, memory_ids, reading_ids, episode_id)
    VALUES (p_user_id, cognition_private.organization_text_v1(v_item ->> 'sentence'), v_memories, v_readings, p_episode_id);
    -- Served only if every item stands; a sentence that would never be served is not kept.
    DELETE FROM cognition_private.personal_picture s
     WHERE s.user_id = p_user_id AND s.episode_id = p_episode_id
       AND s.id NOT IN (SELECT v.id FROM cognition_private.personal_picture_valid_v1(p_user_id) v);
  END LOOP;
END;$$;

-- 0288's claim, unchanged, with what the pass needs to organize: the Picture as it stands, the keys of the Memories it
-- is shown, and the keys the person's knowledge already uses (so the same thing is not keyed twice under two spellings).
CREATE FUNCTION public.server_claim_formation_episode_v2(p_quiet_ms integer, p_lease_ms integer)
RETURNS TABLE (episode_id uuid, user_id uuid, session_id uuid, attempt integer, material jsonb)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v record;
BEGIN
  FOR v IN SELECT c.episode_id AS e, c.user_id AS u, c.session_id AS s, c.attempt AS a, c.material AS m
             FROM public.server_claim_formation_episode_v1(p_quiet_ms, p_lease_ms) c LOOP
    RETURN QUERY SELECT v.e, v.u, v.s, v.a, v.m || pg_catalog.jsonb_build_object(
      'picture', (SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id', p.id, 'sentence', p.sentence) ORDER BY p.formed_at, p.id), '[]'::jsonb)
                    FROM cognition_private.personal_picture_valid_v1(v.u) p),
      'keys', (SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('memoryId', k.memory_id, 'key', k.context_key) ORDER BY k.memory_id, k.context_key), '[]'::jsonb)
                 FROM cognition_private.servable_context_keys_v1(v.u) k
                WHERE k.memory_id IN (SELECT (x ->> 'id')::uuid FROM pg_catalog.jsonb_array_elements((v.m -> 'formed') || (v.m -> 'known')) x)),
      'vocabulary', (SELECT coalesce(pg_catalog.jsonb_agg(g.context_key ORDER BY g.n DESC, g.context_key), '[]'::jsonb)
                       FROM (SELECT k.context_key, count(*) AS n FROM cognition_private.servable_context_keys_v1(v.u) k
                              GROUP BY k.context_key ORDER BY count(*) DESC, k.context_key LIMIT 30) g));
  END LOOP;
  RETURN;
END;$$;

-- 0288's commit, unchanged, then the organization, in ONE transaction: the stretch is DONE with both or with neither.
-- The organization is written only while the person's formation is ACTIVE and their consent allows knowledge to be used.
CREATE FUNCTION public.server_complete_formation_episode_v2(p_episode_id uuid, p_attempt integer, p_formation jsonb, p_organization jsonb)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_row cognition_private.formation_episodes;
  v_result text;
BEGIN
  IF NOT coalesce(cognition_private.knowledge_organization_shape_valid_v1(p_organization), false) THEN
    RAISE EXCEPTION 'INVALID_KNOWLEDGE_ORGANIZATION' USING ERRCODE = '22023';
  END IF;
  v_result := public.server_complete_formation_episode_v1(p_episode_id, p_attempt, p_formation);
  IF v_result <> 'COMPLETED' THEN RETURN v_result; END IF;
  SELECT * INTO v_row FROM cognition_private.formation_episodes d WHERE d.id = p_episode_id;
  IF cognition_private.formation_active_v1(v_row.user_id) AND cognition_private.knowledge_usable_for_v1(v_row.user_id) THEN
    PERFORM cognition_private.apply_knowledge_organization_v1(v_row.user_id, v_row.id, p_organization);
  END IF;
  RETURN 'COMPLETED';
END;$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. THE REPLY'S ONE FENCED READ PER TURN
-- ---------------------------------------------------------------------------------------------------------------------
-- One Memory as the reply is given it (the columns the legacy knowledge read supplies, plus the open matter).
CREATE FUNCTION cognition_private.active_knowledge_item_v1(p_user_id uuid, p_memory_id uuid) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT pg_catalog.jsonb_build_object('id', m.id, 'type', m.type, 'content', m.content, 'source', m.source,
           'subject', public.memory_subject_v1(m.user_id, m.id), 'temporal', p.temporal, 'ended', p.ended_at IS NOT NULL,
           'pending', p.pending_state, 'lastStatedAt', coalesce(p.last_stated_at, m.created_at),
           'personName', l.person_name, 'personRelation', l.person_relation)
    FROM public.memories m
    LEFT JOIN public.memory_retrieval_profiles p ON p.memory_id = m.id AND p.user_id = m.user_id
    LEFT JOIN public.memory_person_labels l ON l.memory_id = m.id AND l.user_id = m.user_id
   WHERE m.id = p_memory_id AND m.user_id = p_user_id
$$;

-- p_hit_memory_ids   the Memories this turn's own retrieval found (already fenced by it)
-- p_terms            this turn's words, as the retriever normalises them
-- p_retained_ids     the Memories the session still holds from earlier turns
-- p_loaded_keys      the keys whose bundles the session holds
-- p_wanted_keys      the keys still in play from the last few turns
-- p_known_version    the knowledge version the session's copy was read at (NULL: none)
--
-- Answers {"state":"INACTIVE"} (PICTURE not ACTIVE: the caller serves exactly as before), {"state":"UNUSABLE"} (consent
-- bars use: nothing retained may be sent) or {"state":"ACTIVE","version","changed","valid","picture","pending",
-- "inPlay","bundles"}. `changed` says the person's knowledge moved since p_known_version: every bundle in play is then
-- returned afresh and the caller drops the rest of its copy. STABLE: this read can write nothing.
CREATE FUNCTION public.server_active_knowledge_v1(p_user_id uuid, p_hit_memory_ids uuid[], p_terms text[], p_direct_ids uuid[], p_retained_ids uuid[],
  p_loaded_keys text[], p_wanted_keys text[], p_known_version text)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_version text;
  v_changed boolean;
  v_in_play text[];
BEGIN
  IF p_user_id IS NULL OR p_hit_memory_ids IS NULL OR p_terms IS NULL OR p_direct_ids IS NULL OR p_retained_ids IS NULL OR p_loaded_keys IS NULL
     OR p_wanted_keys IS NULL OR pg_catalog.cardinality(p_direct_ids) > 16
     OR pg_catalog.cardinality(p_hit_memory_ids) > 64 OR pg_catalog.cardinality(p_terms) > 64 OR pg_catalog.cardinality(p_retained_ids) > 600
     OR pg_catalog.cardinality(p_loaded_keys) > 64 OR pg_catalog.cardinality(p_wanted_keys) > 16 THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  IF NOT cognition_private.organization_active_v1(p_user_id) THEN RETURN pg_catalog.jsonb_build_object('state', 'INACTIVE'); END IF;
  IF NOT cognition_private.knowledge_usable_for_v1(p_user_id) THEN RETURN pg_catalog.jsonb_build_object('state', 'UNUSABLE'); END IF;

  -- The person's knowledge version: anything that can change what may be served moves it (consent, a Memory written,
  -- corrected, ended, forgotten or deleted, a matter opened or closed, a bar, a key, a sentence, a Reading's standing).
  v_version := pg_catalog.md5(pg_catalog.concat_ws('|',
    (SELECT h.epoch::text FROM cognition_private.consent_heads h WHERE h.user_id = p_user_id),
    (SELECT pg_catalog.concat(count(*), ':', max(m.updated_at)) FROM public.memories m WHERE m.user_id = p_user_id),
    (SELECT pg_catalog.concat(count(*), ':', max(greatest(p.created_at, p.last_stated_at, p.ended_at, p.pending_since, p.pending_closed_at)))
       FROM public.memory_retrieval_profiles p WHERE p.user_id = p_user_id),
    (SELECT count(*)::text FROM cognition_private.barred_set_v1(p_user_id)),
    (SELECT pg_catalog.concat(count(*), ':', max(k.created_at)) FROM cognition_private.memory_context_keys k WHERE k.user_id = p_user_id),
    (SELECT pg_catalog.concat(count(*), ':', max(s.formed_at)) FROM cognition_private.personal_picture s WHERE s.user_id = p_user_id),
    (SELECT pg_catalog.concat(count(*), ':', max(h.updated_at)) FROM public.hypotheses h WHERE h.user_id = p_user_id)));
  v_changed := p_known_version IS DISTINCT FROM v_version;

  SELECT coalesce(pg_catalog.array_agg(DISTINCT k.context_key), '{}'::text[]) INTO v_in_play
    FROM cognition_private.servable_context_keys_v1(p_user_id) k
   WHERE k.memory_id = ANY (p_hit_memory_ids) OR k.terms && p_terms OR k.context_key = ANY (p_wanted_keys);

  RETURN pg_catalog.jsonb_build_object('state', 'ACTIVE', 'version', v_version, 'changed', v_changed,
    'valid', (SELECT coalesce(pg_catalog.jsonb_agg(v), '[]'::jsonb) FROM cognition_private.servable_memory_ids_v1(p_user_id, p_retained_ids) v),
    -- `rests`: the Memories a sentence was formed from. The reply sends a standing fact as a fact only while no served
    -- sentence rests on it (the Picture replaces what it was formed from; nothing is sent twice).
    'picture', (SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id', s.id, 'sentence', s.sentence, 'rests', pg_catalog.to_jsonb(s.memory_ids))
                                                     ORDER BY s.formed_at, s.id), '[]'::jsonb)
                  FROM cognition_private.personal_picture_valid_v1(p_user_id) s),
    -- The Memories this turn's unified search found (p_direct_ids, in its rank order), each served only where it may be
    -- served NOW. Found is enough: no key and no settled episode is needed, so a Memory formed a moment ago in this
    -- conversation is reachable on the next turn that finds it.
    'direct', (SELECT coalesce(pg_catalog.jsonb_agg(cognition_private.active_knowledge_item_v1(p_user_id, d.id) ORDER BY d.ord), '[]'::jsonb)
                 FROM (SELECT x.id, min(x.ord) AS ord FROM pg_catalog.unnest(p_direct_ids) WITH ORDINALITY x(id, ord) GROUP BY x.id) d
                WHERE d.id IN (SELECT cognition_private.servable_memory_ids_v1(p_user_id, p_direct_ids))),
    'pending', (SELECT coalesce(pg_catalog.jsonb_agg(o.item ORDER BY o.since DESC, o.id), '[]'::jsonb)
                  FROM (SELECT cognition_private.active_knowledge_item_v1(p_user_id, p.memory_id) AS item, p.pending_since AS since, p.memory_id AS id
                          FROM public.memory_retrieval_profiles p
                         WHERE p.user_id = p_user_id AND p.pending_state = 'OPEN' AND p.ended_at IS NULL
                           AND p.memory_id IN (SELECT cognition_private.servable_memory_ids_v1(p_user_id, ARRAY[p.memory_id]))
                         ORDER BY p.pending_since DESC, p.memory_id LIMIT 6) o),
    'inPlay', pg_catalog.to_jsonb(v_in_play),
    'bundles', (SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('key', w.context_key, 'items', w.items) ORDER BY w.context_key), '[]'::jsonb)
                  FROM (SELECT g.context_key,
                               (SELECT coalesce(pg_catalog.jsonb_agg(b.item ORDER BY b.open_first, b.ended, b.stated DESC, b.id), '[]'::jsonb)
                                  FROM (SELECT cognition_private.active_knowledge_item_v1(p_user_id, k.memory_id) AS item,
                                               (p.pending_state IS DISTINCT FROM 'OPEN') AS open_first, (p.ended_at IS NOT NULL) AS ended,
                                               coalesce(p.last_stated_at, k.created_at) AS stated, k.memory_id AS id
                                          FROM cognition_private.servable_context_keys_v1(p_user_id) k
                                          LEFT JOIN public.memory_retrieval_profiles p ON p.memory_id = k.memory_id AND p.user_id = k.user_id
                                         WHERE k.context_key = g.context_key
                                         ORDER BY (p.pending_state IS DISTINCT FROM 'OPEN'), (p.ended_at IS NOT NULL), coalesce(p.last_stated_at, k.created_at) DESC, k.memory_id
                                         LIMIT 12) b) AS items
                          FROM pg_catalog.unnest(v_in_play) g(context_key)
                         WHERE v_changed OR NOT g.context_key = ANY (p_loaded_keys)) w));
END;$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. ERASURE: THE ORGANIZATION GOES WITH WHAT IT WAS DERIVED FROM
-- ---------------------------------------------------------------------------------------------------------------------
-- Under ANY erasure of the person's knowledge (a consent erasure, a FORGET, a deletion) every sentence formed before the
-- run was requested is removed: it is derived and regenerable, and removing all of it is cheaper and safer than proving
-- which sentence carried which erased words. Keys go when consent is withdrawn, or with a Memory that is no longer live
-- (a deleted Memory's keys go with its row, by the foreign key).
CREATE FUNCTION cognition_private.erase_knowledge_organization_v1(p_run cognition_private.erasure_runs)
RETURNS bigint
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_n bigint;
  v_m bigint;
BEGIN
  DELETE FROM cognition_private.personal_picture s WHERE s.user_id = p_run.user_id AND s.formed_at <= p_run.requested_at;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  DELETE FROM cognition_private.memory_context_keys k
   WHERE k.user_id = p_run.user_id
     AND (p_run.origin = 'CONSENT_ERASURE'
          OR NOT EXISTS (SELECT 1 FROM public.memories m WHERE m.id = k.memory_id AND m.status = 'ACTIVE'));
  GET DIAGNOSTICS v_m = ROW_COUNT;
  RETURN v_n + v_m;
END$$;

CREATE FUNCTION pg_temp.isr01_0289_edit(p_function regprocedure, p_edits jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.pg_get_functiondef(p_function);
  v_edit jsonb;
  v_found integer;
BEGIN
  FOR v_edit IN SELECT e FROM jsonb_array_elements(p_edits) e LOOP
    v_found := (length(v_def) - length(replace(v_def, v_edit ->> 'from', ''))) / length(v_edit ->> 'from');
    IF v_found <> (v_edit ->> 'count')::integer THEN
      RAISE EXCEPTION 'ISR-01 0289: % carries % occurrence(s) of a declared edit, expected %', p_function, v_found, v_edit ->> 'count';
    END IF;
    v_def := replace(v_def, v_edit ->> 'from', v_edit ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

SELECT pg_temp.isr01_0289_edit('cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$    n := n + cognition_private.erase_stewardship_considerations_v1(p_run);
  WHEN 1 THEN$e$,
    'to', $e$    n := n + cognition_private.erase_stewardship_considerations_v1(p_run);
    -- ISR-01 (0289): the Personal Picture and the context keys, derived from the knowledge this run erases.
    n := n + cognition_private.erase_knowledge_organization_v1(p_run);
  WHEN 1 THEN$e$)));

SELECT pg_temp.isr01_0289_edit('cognition_private.erasure_remaining_v1(cognition_private.erasure_runs)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$      OR EXISTS (SELECT 1 FROM cognition_private.erasure_understanding_revisions_v1(p_run.id))$e$,
    'to', $e$      OR EXISTS (SELECT 1 FROM cognition_private.erasure_understanding_revisions_v1(p_run.id))
      OR EXISTS (SELECT 1 FROM cognition_private.personal_picture x WHERE x.user_id = p_run.user_id AND x.formed_at <= p_run.requested_at)
      OR (p_run.origin = 'CONSENT_ERASURE' AND EXISTS (SELECT 1 FROM cognition_private.memory_context_keys x WHERE x.user_id = p_run.user_id))$e$)));

DROP FUNCTION pg_temp.isr01_0289_edit(regprocedure, jsonb);

-- ---------------------------------------------------------------------------------------------------------------------
-- 7. PRIVILEGES AND ERASURE COVERAGE
-- ---------------------------------------------------------------------------------------------------------------------
ALTER TABLE cognition_private.memory_context_keys OWNER TO postgres;
ALTER TABLE cognition_private.memory_context_keys ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON cognition_private.memory_context_keys FROM PUBLIC;
ALTER TABLE cognition_private.personal_picture OWNER TO postgres;
ALTER TABLE cognition_private.personal_picture ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON cognition_private.personal_picture FROM PUBLIC;
INSERT INTO account_erasure_private.coverage_registry (relation, coverage) VALUES
    ('cognition_private.memory_context_keys', 'ACCOUNT_CASCADE'),
    ('cognition_private.personal_picture', 'ACCOUNT_CASCADE');

DO $$
DECLARE
  fn text;
BEGIN
  FOREACH fn IN ARRAY ARRAY['cognition_private.organization_active_v1(uuid)', 'cognition_private.servable_memory_ids_v1(uuid,uuid[])',
      'cognition_private.personal_picture_valid_v1(uuid)', 'cognition_private.knowledge_organization_shape_valid_v1(jsonb)',
      'cognition_private.organization_text_v1(text)', 'cognition_private.servable_context_keys_v1(uuid)',
      'cognition_private.apply_knowledge_organization_v1(uuid,uuid,jsonb)', 'cognition_private.active_knowledge_item_v1(uuid,uuid)',
      'cognition_private.erase_knowledge_organization_v1(cognition_private.erasure_runs)'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
  END LOOP;
  FOR fn IN SELECT p.oid::regprocedure::text FROM pg_catalog.pg_proc p
             WHERE p.pronamespace = 'public'::regnamespace AND p.proname IN ('server_claim_formation_episode_v2',
                   'server_complete_formation_episode_v2', 'server_active_knowledge_v1') LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
      EXECUTE format('REVOKE ALL ON FUNCTION %s FROM anon, authenticated', fn);
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', fn);
    END IF;
  END LOOP;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 8. DEPLOY GUARD
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  t regclass;
BEGIN
  FOREACH t IN ARRAY ARRAY['cognition_private.memory_context_keys'::regclass, 'cognition_private.personal_picture'::regclass] LOOP
    IF EXISTS (SELECT 1 FROM pg_class c WHERE c.oid = t AND (NOT c.relrowsecurity OR pg_get_userbyid(c.relowner) <> 'postgres')) THEN
      RAISE EXCEPTION 'ISR01_0289_GUARD % is not default-deny', t;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles r WHERE r.rolname IN ('anon', 'authenticated', 'service_role')
                AND has_table_privilege(r.rolname, t, 'SELECT,INSERT,UPDATE,DELETE')) THEN
      RAISE EXCEPTION 'ISR01_0289_GUARD an application role holds a direct privilege on %', t;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint c WHERE c.conrelid = t AND c.contype = 'f'
                    AND c.confrelid = 'public.users'::regclass AND c.confdeltype = 'c') THEN
      RAISE EXCEPTION 'ISR01_0289_GUARD % does not go with the account', t;
    END IF;
  END LOOP;
  -- The reply's read can write nothing.
  IF (SELECT p.provolatile FROM pg_proc p WHERE p.proname = 'server_active_knowledge_v1' AND p.pronamespace = 'public'::regnamespace) <> 's' THEN
    RAISE EXCEPTION 'ISR01_0289_GUARD the active knowledge read must be STABLE';
  END IF;
  -- (That nothing here reads or writes a topic relation is proved by the verifier and by the migration censuses, which
  -- refuse a migration that so much as names one.)
  IF position('cognition_private.erase_knowledge_organization_v1(p_run)' IN
              (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)'::regprocedure)) = 0
     OR position('cognition_private.erase_stewardship_considerations_v1(p_run)' IN
              (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)'::regprocedure)) = 0 THEN
    RAISE EXCEPTION 'ISR01_0289_GUARD erasure_step_v1 lacks this migration''s edit or lost an earlier one';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_proc p
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND p.pronamespace = 'cognition_private'::regnamespace
                AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR01_0289_GUARD an application role executes a cognition_private internal';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_proc p
              WHERE r.rolname IN ('anon', 'authenticated') AND p.pronamespace = 'public'::regnamespace
                AND p.proname IN ('server_claim_formation_episode_v2', 'server_complete_formation_episode_v2', 'server_active_knowledge_v1')
                AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR01_0289_GUARD a client role executes an organization function';
  END IF;
END$$;
