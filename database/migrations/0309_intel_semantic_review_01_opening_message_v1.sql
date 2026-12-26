-- INTEL-SEMANTIC-REVIEW-01 ARC 2, Stage 6B (contract 3.4 to 3.6; CA-S6B-02 to -05): THE MOMENT AND THE OPENING MESSAGE.
--
-- An intention (0308) whose moment has come is claimed by one worker, once every protection lets it be asked about; Luna looks at it once more as
-- things stand now (application side), and her answer is committed only if everything it depended on is still so. Then ANDEEL's own opening is
-- stored in the Personal conversation: a completed ANDEEL message that answers none, keyed by its intention, so that there is one at most. It is
-- never evidence about the person. Its notice joins Activity in the same transaction.
--
-- Local only: not run anywhere hosted.

CREATE FUNCTION pg_temp.isr01_0309_edit(p_function regprocedure, p_edits jsonb) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_definition text := pg_get_functiondef(p_function);
  v_edit jsonb;
  v_from text;
BEGIN
  FOR v_edit IN SELECT x FROM jsonb_array_elements(p_edits) x LOOP
    v_from := v_edit ->> 'from';
    IF (length(v_definition) - length(replace(v_definition, v_from, ''))) / length(v_from) <> 1 THEN
      RAISE EXCEPTION '0309: % is not the text this migration edits: %', p_function, left(v_from, 80);
    END IF;
    v_definition := replace(v_definition, v_from, v_edit ->> 'to');
  END LOOP;
  EXECUTE v_definition;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE OPENING, AND WHO READS IT
-- ---------------------------------------------------------------------------------------------------------------------
-- An opening: ANDEEL's completed message that answers none, under its intention's key.
CREATE INDEX conversation_turns_openings_idx ON public.conversation_turns (session_id, created_at, id)
  WHERE role = 'ASSISTANT' AND source_turn_id IS NULL AND idempotency_key LIKE 'initiative:%';

-- The openings of a conversation between two instants, as they may be shown: what was forgotten is withheld from them as from any message.
CREATE FUNCTION cognition_private.openings_between_v1(p_session_id uuid, p_after timestamptz, p_before timestamptz)
RETURNS TABLE (turn_id uuid, said_at timestamptz, words text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT t.id, t.created_at, public.shown_words_v1(t.id, t.content) FROM public.conversation_turns t
   WHERE t.session_id = p_session_id AND t.role = 'ASSISTANT' AND t.source_turn_id IS NULL AND t.idempotency_key LIKE 'initiative:%' AND t.status = 'COMPLETED'
     AND t.created_at > coalesce(p_after, '-infinity') AND t.created_at < coalesce(p_before, 'infinity')
   ORDER BY t.created_at, t.id
$$;
-- The person's message right before one, and right after one, in the same conversation.
CREATE FUNCTION cognition_private.message_beside_v1(p_turn_id uuid, p_after boolean) RETURNS timestamptz
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT CASE WHEN p_after
    THEN (SELECT min(n.created_at) FROM public.conversation_turns n WHERE n.session_id = t.session_id AND n.role = 'USER' AND n.status <> 'CANCELLED' AND (n.created_at, n.id) > (t.created_at, t.id))
    ELSE (SELECT max(n.created_at) FROM public.conversation_turns n WHERE n.session_id = t.session_id AND n.role = 'USER' AND n.status <> 'CANCELLED' AND (n.created_at, n.id) < (t.created_at, t.id)) END
    FROM public.conversation_turns t WHERE t.id = p_turn_id
$$;
-- What ANDEEL opened with after a message of the person and before their next one. As whoever asks: the person themself under their own row
-- security, or the server.
CREATE FUNCTION public.opening_after_message_v1(p_turn_id uuid) RETURNS text
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT string_agg(public.shown_words_v1(o.id, o.content), E'\n\n' ORDER BY o.created_at, o.id)
    FROM public.conversation_turns t JOIN public.conversation_turns o ON o.session_id = t.session_id AND o.role = 'ASSISTANT' AND o.source_turn_id IS NULL
     AND o.idempotency_key LIKE 'initiative:%' AND o.status = 'COMPLETED' AND o.created_at > t.created_at
   WHERE t.id = p_turn_id
     AND NOT EXISTS (SELECT 1 FROM public.conversation_turns n WHERE n.session_id = t.session_id AND n.role = 'USER' AND n.status <> 'CANCELLED' AND n.created_at > t.created_at AND n.created_at <= o.created_at)
$$;

-- READ: what a message of theirs may be answering. Context for the reading, never one of its units.
CREATE FUNCTION public.server_openings_before_v1(p_user_id uuid, p_turn_id uuid) RETURNS text[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT ARRAY(SELECT o.words FROM public.conversation_turns t
                CROSS JOIN LATERAL cognition_private.openings_between_v1(t.session_id, cognition_private.message_beside_v1(t.id, false), t.created_at) o
               WHERE t.id = p_turn_id AND t.user_id = p_user_id ORDER BY o.said_at, o.turn_id)
$$;

-- REFLECT: the same, with the stretch it is given.
SELECT pg_temp.isr01_0309_edit('public.server_claim_reflection_v1(integer,integer,integer,integer,integer)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$      'units', cognition_private.reflection_units_v1(v_row.user_id, v_all),
      -- What was said$e$, 'to', $e$      'units', cognition_private.reflection_units_v1(v_row.user_id, v_all),
      -- ISR-01 (0309): what ANDEEL opened with itself, before which message of theirs. Its own words, never evidence about them.
      'openings', (SELECT coalesce(jsonb_agg(jsonb_build_object('beforeTurnId', t.id, 'text', o.words,
                                'said', to_char(o.said_at AT TIME ZONE coalesce(cognition_private.person_zone_v1(v_row.user_id), 'UTC'), 'YYYY-MM-DD"T"HH24:MI')) ORDER BY o.said_at, o.turn_id), '[]')
                     FROM public.conversation_turns t CROSS JOIN LATERAL cognition_private.openings_between_v1(t.session_id, cognition_private.message_beside_v1(t.id, false), t.created_at) o
                    WHERE t.id = ANY (v_turns)),
      -- What was said$e$)));

-- A LIVE CALL: ANDEEL's words before the call include what it opened with after its last reply there.
SELECT pg_temp.isr01_0309_edit('public.call_context_exchanges_v1(uuid,uuid,integer)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$NULL::integer, public.shown_words_v1(u.id, u.content), public.shown_words_v1(a.id, a.content)$e$,
    'to', $e$NULL::integer, public.shown_words_v1(u.id, u.content), concat_ws(E'\n\n', public.shown_words_v1(a.id, a.content), public.opening_after_message_v1(u.id))$e$)));

-- REPLY: that ANDEEL opened, and when; the words too when no reply stands before them to carry them. An opening is no reply, and no conversation
-- the person was answered in.
SELECT pg_temp.isr01_0309_edit('public.server_reply_continuity_v1(uuid,uuid,text)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$           WHERE c.user_id = p_user_id AND c.role = 'ASSISTANT' AND c.status = 'COMPLETED' GROUP BY c.session_id) t;$e$,
    'to', $e$           WHERE c.user_id = p_user_id AND c.role = 'ASSISTANT' AND c.status = 'COMPLETED' AND c.source_turn_id IS NOT NULL GROUP BY c.session_id) t;
  -- ISR-01 (0309)
  v_history := v_history || (SELECT CASE WHEN count(*) = 0 THEN '{}'::jsonb ELSE pg_catalog.jsonb_build_object('opened', pg_catalog.jsonb_agg(pg_catalog.jsonb_strip_nulls(pg_catalog.jsonb_build_object(
        'at', pg_catalog.to_char(o.said_at AT TIME ZONE v_zone, 'YYYY-MM-DD"T"HH24:MI'),
        'words', CASE WHEN NOT EXISTS (SELECT 1 FROM public.conversation_turns a WHERE a.session_id = p_session_id AND a.role = 'ASSISTANT' AND a.status = 'COMPLETED' AND a.source_turn_id IS NOT NULL
                                          AND a.created_at < o.said_at) THEN o.words END)) ORDER BY o.said_at)) END
      FROM (SELECT x.id, x.created_at FROM public.conversation_turns x WHERE x.session_id = p_session_id AND x.user_id = p_user_id AND x.role = 'USER' AND x.status <> 'CANCELLED'
             ORDER BY x.created_at DESC, x.id DESC LIMIT 1) t
     CROSS JOIN LATERAL cognition_private.openings_between_v1(p_session_id, cognition_private.message_beside_v1(t.id, false), t.created_at) o);$e$),
  jsonb_build_object('from', $e$   WHERE a.session_id = p_session_id AND a.user_id = p_user_id AND a.role = 'ASSISTANT' AND a.status = 'COMPLETED'
     AND NOT EXISTS (SELECT 1 FROM public.memory_control_commands c WHERE c.source_turn_id = a.source_turn_id$e$,
    'to', $e$   WHERE a.session_id = p_session_id AND a.user_id = p_user_id AND a.role = 'ASSISTANT' AND a.status = 'COMPLETED' AND a.source_turn_id IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM public.memory_control_commands c WHERE c.source_turn_id = a.source_turn_id$e$)));

-- Where an Activity item of the caller's leads: the conversation its opening stands in, while it is there.
CREATE FUNCTION activity_private.own_opening_session_v1(p_item_id uuid) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT t.session_id FROM public.activity_item_members m
    JOIN cognition_private.initiatives i ON i.user_id = m.user_id AND m.source_ref = 'initiative:' || i.id::text
    JOIN public.conversation_turns t ON t.id = i.turn_id
   WHERE m.item_id = p_item_id AND m.user_id = (SELECT auth.uid()) LIMIT 1
$$;
CREATE FUNCTION public.own_opening_session_v1(p_item_id uuid) RETURNS uuid
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$ SELECT activity_private.own_opening_session_v1(p_item_id) $$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. WHAT HOLDS A MOMENT BACK, AND WHAT IT DEPENDS ON
-- ---------------------------------------------------------------------------------------------------------------------
-- A call in progress, as the admission of a message sees one (0190).
CREATE FUNCTION cognition_private.in_call_v1(p_user_id uuid) RETURNS uuid
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT c.id FROM voice_private.calls c
   WHERE c.user_id = p_user_id AND c.state <> 'ENDED'
     AND CASE c.state WHEN 'CONNECTING' THEN c.seat_lease_until > pg_catalog.clock_timestamp() AND c.connect_deadline > pg_catalog.clock_timestamp()
                      WHEN 'ACTIVE' THEN c.seat_lease_until + pg_catalog.make_interval(secs => (voice_private.live_call_policy_v1()).reconnect_grace_seconds) > pg_catalog.clock_timestamp()
                      ELSE c.grace_until > pg_catalog.clock_timestamp() END
   ORDER BY c.created_at DESC LIMIT 1
$$;

-- What holds it now, and until when; no row: nothing does. The longest hold of all. None is a judgement of its worth, and none ends it.
--   NOT_USABLE, FORGETTING   protections of the person's knowledge
--   TALKING                  they are talking, or something they said is not learned yet: Luna would speak without knowing it
--   QUIET_HOURS, PAUSED      the person's own controls, on their own clock
--   OPENED_24H, OPENED_7D, UNANSWERED_48H   the approved protection from interruption (P3 14), counted on openings
--   LOOKS                    the one spending boundary (CA-S6B-04): four paid looks for one person in any 24 hours
CREATE FUNCTION cognition_private.initiative_hold_v1(p_initiative cognition_private.initiatives, p_looks boolean) RETURNS TABLE (code text, ends_at timestamptz)
LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH now AS MATERIALIZED (SELECT pg_catalog.clock_timestamp() AS at, p_initiative.user_id AS person, coalesce(cognition_private.person_zone_v1(p_initiative.user_id), 'UTC') AS zone),
  prefs AS MATERIALIZED (SELECT p.* FROM public.activity_preferences p, now WHERE p.user_id = now.person),
  opened AS MATERIALIZED (SELECT i.*, row_number() OVER (ORDER BY i.ended_at DESC) AS n FROM cognition_private.initiatives i, now WHERE i.user_id = now.person AND i.state = 'SPOKEN' AND i.ended_at > now.at - interval '7 days'),
  looked AS (SELECT l.at, row_number() OVER (ORDER BY l.at DESC) AS n FROM cognition_private.initiatives i CROSS JOIN LATERAL unnest(i.looks) l(at), now WHERE i.user_id = now.person AND l.at > now.at - interval '24 hours'),
  quiet AS (SELECT day.d + pg_catalog.make_interval(mins => p.quiet_hours_start) AS from_local,
                   day.d + pg_catalog.make_interval(mins => p.quiet_hours_end) + CASE WHEN p.quiet_hours_end <= p.quiet_hours_start THEN interval '1 day' ELSE interval '0' END AS until_local, now.zone, now.at
              FROM prefs p, now CROSS JOIN LATERAL (SELECT date_trunc('day', now.at AT TIME ZONE now.zone) - pg_catalog.make_interval(days => k) AS d FROM generate_series(0, 1) k) day
             WHERE p.quiet_hours_enabled)
  SELECT h.code, h.ends_at FROM (
    SELECT 'NOT_USABLE'::text AS code, now.at + interval '15 minutes' AS ends_at FROM now
     WHERE NOT (cognition_private.initiative_permitted_v1(now.person) AND cognition_private.unified_v1(now.person) AND cognition_private.formation_active_v1(now.person) AND cognition_private.knowledge_usable_for_v1(now.person))
    UNION ALL SELECT 'FORGETTING', now.at + interval '2 minutes' FROM now
     WHERE EXISTS (SELECT 1 FROM cognition_private.forget_scopes f WHERE f.user_id = now.person AND f.state = 'CONFIRMED' AND f.named_at IS NULL) OR EXISTS (SELECT 1 FROM cognition_private.forgetting_awaited_v1(now.person))
    UNION ALL SELECT 'TALKING', now.at + interval '2 minutes' FROM now
     WHERE cognition_private.in_call_v1(now.person) IS NOT NULL
        OR EXISTS (SELECT 1 FROM cognition_private.reflections r WHERE r.user_id = now.person AND r.state = 'CLAIMED' AND r.lease_until > now.at)
        OR EXISTS (SELECT 1 FROM public.conversation_turns t WHERE t.user_id = now.person AND t.role = 'USER' AND t.status <> 'CANCELLED' AND t.content <> '' AND t.created_at > now.at - interval '24 hours'
                      AND (t.created_at > now.at - interval '5 minutes'
                           OR (t.created_at >= (SELECT u.since FROM cognition_private.unified_people u WHERE u.user_id = now.person)
                               AND NOT EXISTS (SELECT 1 FROM cognition_private.learned_turns l WHERE l.turn_id = t.id))))
    UNION ALL SELECT 'QUIET_HOURS', q.until_local AT TIME ZONE q.zone FROM quiet q WHERE q.at >= q.from_local AT TIME ZONE q.zone AND q.at < q.until_local AT TIME ZONE q.zone
    UNION ALL SELECT 'PAUSED', p.snooze_until FROM prefs p, now WHERE p.snooze_until > now.at
    UNION ALL SELECT 'OPENED_24H', o.ended_at + interval '24 hours' FROM opened o, now WHERE o.n = 1 AND o.ended_at > now.at - interval '24 hours'
    UNION ALL SELECT 'OPENED_7D', o.ended_at + interval '7 days' FROM opened o WHERE o.n = 3
    UNION ALL SELECT 'UNANSWERED_48H', o.ended_at + interval '48 hours' FROM opened o, now
     WHERE o.ended_at > now.at - interval '48 hours'
       AND (cognition_private.memories_now_v1(now.person, o.memory_ids) && cognition_private.memories_now_v1(now.person, p_initiative.memory_ids) OR o.reading_ids && p_initiative.reading_ids OR o.unit_ids && p_initiative.unit_ids)
       AND NOT EXISTS (SELECT 1 FROM public.conversation_turns t WHERE t.user_id = now.person AND t.role = 'USER' AND t.status <> 'CANCELLED' AND t.created_at > o.ended_at)
    UNION ALL SELECT 'LOOKS', l.at + interval '24 hours' FROM looked l WHERE p_looks AND l.n = 4) h
   ORDER BY h.ends_at DESC, h.code LIMIT 1
$$;

-- Everything a verdict depends on (CA-S6B-05), part by part, so that what changed can be told without saying what it was.
CREATE FUNCTION cognition_private.initiative_mark_v1(p_initiative cognition_private.initiatives) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH p AS (SELECT p_initiative.user_id AS id)
  SELECT jsonb_build_object(
    'MESSAGE', (SELECT t.id FROM public.conversation_turns t WHERE t.user_id = p.id AND t.role = 'USER' AND t.status <> 'CANCELLED' ORDER BY t.created_at DESC, t.id DESC LIMIT 1),
    'CALL', cognition_private.in_call_v1(p.id),
    'INTENTION', md5(concat_ws('|', p_initiative.about, p_initiative.from_local, p_initiative.until_local, p_initiative.memory_ids, p_initiative.reading_ids, p_initiative.unit_ids, p_initiative.context_ids)),
    'RESTS_ON', md5(concat_ws('|',
       (SELECT string_agg(concat_ws(':', m.id, m.status, m.version, md5(m.content), f.temporal, f.ended_at, f.pending_state, f.set_aside_at), ',' ORDER BY m.id) FROM public.memories m
          LEFT JOIN public.memory_retrieval_profiles f ON f.memory_id = m.id WHERE m.user_id = p.id AND m.id = ANY (p_initiative.memory_ids || cognition_private.memories_now_v1(p.id, p_initiative.memory_ids))),
       (SELECT string_agg(concat_ws(':', h.id, h.status, h.version), ',' ORDER BY h.id) FROM public.hypotheses h WHERE h.user_id = p.id AND h.id = ANY (p_initiative.reading_ids)))),
    'KNOWLEDGE', md5(concat_ws('|',
       (SELECT concat_ws(':', count(*), max(m.created_at), count(*) FILTER (WHERE m.status = 'ACTIVE')) FROM public.memories m WHERE m.user_id = p.id),
       (SELECT concat_ws(':', count(f.ended_at), max(f.ended_at), max(f.last_stated_at), count(*) FILTER (WHERE f.pending_state = 'OPEN'), max(f.pending_closed_at), count(f.set_aside_at)) FROM public.memory_retrieval_profiles f WHERE f.user_id = p.id),
       (SELECT concat_ws(':', count(*), sum(h.version), count(*) FILTER (WHERE h.status IN ('ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK'))) FROM public.hypotheses h WHERE h.user_id = p.id),
       (SELECT concat_ws(':', count(*), sum(c.version)) FROM cognition_private.living_contexts c WHERE c.user_id = p.id AND c.state = 'OPEN'),
       (SELECT max(n.formed_at) FROM cognition_private.opening_notes n WHERE n.user_id = p.id))),
    'FORGETTING', md5(concat_ws('|', (SELECT concat_ws(':', count(*), count(f.confirmed_at), count(f.named_at)) FROM cognition_private.forget_scopes f WHERE f.user_id = p.id),
       (SELECT count(*) FROM cognition_private.suppression_marks s WHERE s.user_id = p.id))),
    'CONSENT', (SELECT concat_ws(':', h.consent_state, h.consent_version, h.epoch) FROM cognition_private.consent_heads h WHERE h.user_id = p.id),
    'CONTROLS', (SELECT concat_ws(':', a.proactive, a.proactive_chosen_at, a.quiet_hours_enabled, a.quiet_hours_start, a.quiet_hours_end, a.snooze_until) FROM public.activity_preferences a WHERE a.user_id = p.id),
    'CLOCK', cognition_private.person_zone_v1(p.id)) FROM p
$$;

-- Held: it waits for the end of what holds it, never past its own last moment. Counted once each time something new holds it.
CREATE FUNCTION cognition_private.hold_initiative_v1(p_id uuid, p_code text, p_until timestamptz) RETURNS void
LANGUAGE sql SET search_path = '' AS $$
  UPDATE cognition_private.initiatives i
     SET state = 'WAITING', lease_until = NULL, mark = NULL, attempt = i.attempt + CASE WHEN i.state = 'CLAIMED' THEN 1 ELSE 0 END, held_by = p_code,
         held = CASE WHEN i.held_by IS NOT DISTINCT FROM p_code THEN i.held ELSE jsonb_set(i.held, ARRAY[p_code], to_jsonb(coalesce((i.held ->> p_code)::integer, 0) + 1)) END,
         next_at = LEAST(GREATEST(p_until, pg_catalog.clock_timestamp()), i.until_at)
   WHERE i.id = p_id
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. THE MOMENT
-- ---------------------------------------------------------------------------------------------------------------------
-- The next intention whose moment has come and which nothing holds back, for one worker. Found by its moment alone. No row: nothing to look at.
CREATE FUNCTION public.server_claim_initiative_v1(p_lease_ms integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_row cognition_private.initiatives;
  v_id uuid;
  v_person uuid;
  v_hold record;
BEGIN
  IF p_lease_ms IS NULL OR p_lease_ms NOT BETWEEN 30000 AND 600000 THEN RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  PERFORM cognition_private.lapse_initiatives_v1(NULL);
  FOR v_id, v_person IN
    SELECT i.id, i.user_id FROM cognition_private.initiatives i
     WHERE i.state IN ('WAITING', 'CLAIMED') AND i.next_at <= CURRENT_TIMESTAMP AND (i.state = 'WAITING' OR i.lease_until <= CURRENT_TIMESTAMP) -- one moment for the whole search, so that the index finds what is due
     ORDER BY i.next_at, i.id LIMIT 50
  LOOP
    -- One person at a time, across every instance; whoever is worked on now is met at the next ask.
    PERFORM 1 FROM cognition_private.unified_people p WHERE p.user_id = v_person FOR UPDATE SKIP LOCKED;
    CONTINUE WHEN NOT FOUND;
    SELECT * INTO v_row FROM cognition_private.initiatives i WHERE i.id = v_id AND i.next_at <= pg_catalog.clock_timestamp()
       AND (i.state = 'WAITING' OR (i.state = 'CLAIMED' AND i.lease_until <= pg_catalog.clock_timestamp())) FOR UPDATE SKIP LOCKED;
    CONTINUE WHEN NOT FOUND;
    SELECT * INTO v_hold FROM cognition_private.initiative_hold_v1(v_row, true);
    IF FOUND THEN PERFORM cognition_private.hold_initiative_v1(v_row.id, v_hold.code, v_hold.ends_at); CONTINUE; END IF;
    IF NOT cognition_private.initiative_sources_stand_v1(v_person, v_row.memory_ids, v_row.reading_ids, v_row.unit_ids) THEN
      PERFORM cognition_private.end_initiative_v1(v_row.id, 'WITHDRAWN', 'SOURCE_LOST'); CONTINUE;
    END IF;
    IF EXISTS (SELECT 1 FROM cognition_private.initiatives i WHERE i.user_id = v_person AND i.state = 'CLAIMED' AND i.id <> v_row.id AND i.lease_until > pg_catalog.clock_timestamp()) THEN
      PERFORM cognition_private.hold_initiative_v1(v_row.id, 'ANOTHER', pg_catalog.clock_timestamp() + interval '2 minutes'); CONTINUE;
    END IF;
    UPDATE cognition_private.initiatives i SET state = 'CLAIMED', attempt = i.attempt + 1, lease_until = pg_catalog.clock_timestamp() + pg_catalog.make_interval(secs => p_lease_ms / 1000.0),
           mark = cognition_private.initiative_mark_v1(i), looks = ARRAY(SELECT l FROM unnest(i.looks) l WHERE l > pg_catalog.clock_timestamp() - interval '7 days') || pg_catalog.clock_timestamp()
     WHERE i.id = v_row.id RETURNING i.* INTO v_row;
    RETURN jsonb_build_object('initiativeId', v_row.id, 'attempt', v_row.attempt, 'userId', v_row.user_id, 'about', v_row.about);
  END LOOP;
  RETURN NULL;
END$$;

-- What Luna looks at: her intention; what it rests on as it is now, with what replaced it; what became known since, then what is nearest; her
-- contexts and her note; what was said last, with its days; the last opening and whether it was answered; the person's day, hour and wish.
CREATE FUNCTION public.server_initiative_material_v1(p_initiative_id uuid, p_attempt integer, p_terms text[], p_token_budget integer) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_row cognition_private.initiatives;
  v_zone text;
  v_rests uuid[];
  v_servable uuid[];
  v_vector real[];
  v_model text;
  v_near uuid[];
  v_known uuid[] := '{}';
  v_used integer := 0;
  v_item record;
BEGIN
  IF p_initiative_id IS NULL OR p_attempt IS NULL OR p_token_budget IS NULL OR p_token_budget NOT BETWEEN 256 AND 65536 OR coalesce(cardinality(p_terms), 0) > 65536 THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_row FROM cognition_private.initiatives i WHERE i.id = p_initiative_id AND i.state = 'CLAIMED' AND i.attempt = p_attempt;
  IF NOT FOUND OR NOT cognition_private.knowledge_usable_for_v1(v_row.user_id) OR NOT cognition_private.initiative_sources_stand_v1(v_row.user_id, v_row.memory_ids, v_row.reading_ids, v_row.unit_ids) THEN RETURN NULL; END IF;
  v_zone := cognition_private.person_zone_v1(v_row.user_id);
  v_rests := ARRAY(SELECT DISTINCT x FROM unnest(v_row.memory_ids || cognition_private.memories_now_v1(v_row.user_id, v_row.memory_ids)) x);
  v_servable := ARRAY(SELECT s FROM cognition_private.servable_memory_ids_v1(v_row.user_id, ARRAY(SELECT m.id FROM public.memories m WHERE m.user_id = v_row.user_id AND m.status = 'ACTIVE'
                         AND m.type NOT IN ('INTERACTION_PREFERENCE', 'DERIVED_INSIGHT') AND NOT m.id = ANY (v_rests))) s);
  -- Nearest by meaning to what it rests on, by the vectors that are already there: no request is made for it. And by its words.
  SELECT e.embedding_model, extensions.avg(e.embedding)::real[] INTO v_model, v_vector FROM cognition_private.knowledge_embeddings e
   WHERE e.user_id = v_row.user_id AND e.item_kind = 'MEMORY_ITEM' AND e.item_id = ANY (v_rests) AND e.dimensions = 768 AND e.text_format = 1 GROUP BY e.embedding_model ORDER BY count(*) DESC LIMIT 1;
  v_near := cognition_private.reply_nearest_memories_v1(v_row.user_id, v_servable, coalesce(p_terms, '{}'), v_vector, v_model, 768);
  FOR v_item IN
    SELECT m.id, cognition_private.estimated_item_tokens_v1(m.content) AS cost FROM public.memories m LEFT JOIN public.memory_retrieval_profiles f ON f.memory_id = m.id AND f.user_id = m.user_id
     WHERE m.id = ANY (v_servable) AND (m.expires_at IS NULL OR m.expires_at > CURRENT_TIMESTAMP)
       AND (m.id = ANY (v_near) OR GREATEST(m.created_at, f.last_stated_at, f.ended_at, f.pending_closed_at) > v_row.formed_at)
     ORDER BY (GREATEST(m.created_at, f.last_stated_at, f.ended_at, f.pending_closed_at) > v_row.formed_at) DESC, array_position(v_near, m.id), GREATEST(m.created_at, f.last_stated_at) DESC, m.id
  LOOP
    CONTINUE WHEN v_used + v_item.cost > p_token_budget;
    v_known := v_known || v_item.id;
    v_used := v_used + v_item.cost;
  END LOOP;
  RETURN jsonb_build_object(
    'now', to_char(pg_catalog.clock_timestamp() AT TIME ZONE v_zone, 'YYYY-MM-DD"T"HH24:MI'), 'less', cognition_private.initiative_choice_v1(v_row.user_id) = 'REDUCE',
    'intention', jsonb_build_object('about', v_row.about, 'from', to_char(v_row.from_local, 'YYYY-MM-DD"T"HH24:MI'), 'until', to_char(v_row.until_local, 'YYYY-MM-DD"T"HH24:MI'),
       'meantOn', to_char(v_row.formed_at AT TIME ZONE v_zone, 'YYYY-MM-DD"T"HH24:MI')),
    'items', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'content', m.content, 'rests', m.id = ANY (v_rests), 'replaced', m.status = 'SUPERSEDED', 'subject', coalesce(a.subject, 'UNATTRIBUTED'),
                  'personName', l.person_name, 'personRelation', l.person_relation, 'temporal', f.temporal, 'ended', f.ended_at IS NOT NULL, 'pending', f.pending_state,
                  'said', to_char(coalesce(f.last_stated_at, m.created_at) AT TIME ZONE v_zone, 'YYYY-MM-DD'), 'since', GREATEST(m.created_at, f.last_stated_at, f.ended_at, f.pending_closed_at) > v_row.formed_at)
                ORDER BY (m.id = ANY (v_rests)) DESC, coalesce(f.last_stated_at, m.created_at), m.id), '[]')
                FROM public.memories m LEFT JOIN public.memory_retrieval_profiles f ON f.memory_id = m.id AND f.user_id = m.user_id
                LEFT JOIN public.memory_subject_attributions a ON a.memory_id = m.id AND a.user_id = m.user_id LEFT JOIN public.memory_person_labels l ON l.memory_id = m.id AND l.user_id = m.user_id
               WHERE m.user_id = v_row.user_id AND m.id = ANY (v_rests || v_known)),
    'readings', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'statement', h.statement, 'status', h.status) ORDER BY h.updated_at, h.id), '[]') FROM public.hypotheses h
                  WHERE h.user_id = v_row.user_id AND (h.id = ANY (v_row.reading_ids)
                     OR (h.origin = 'SYSTEM_GENERATED' AND h.status IN ('ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK') AND EXISTS (SELECT 1 FROM unnest(h.supporting_evidence_ids || h.contradicting_evidence_ids) e(e) WHERE pg_catalog.replace(e.e, 'memory:', '') = ANY (v_rests::text[]))))
                    AND NOT cognition_private.reading_barred_v1(v_row.user_id, h.id) AND NOT cognition_private.reading_withheld_v1(v_row.user_id, h.id)),
    'words', (SELECT coalesce(jsonb_agg(jsonb_build_object('text', cognition_private.shown_unit_v1(v_row.user_id, u.id, u.committed_text), 'said', to_char(t.created_at AT TIME ZONE v_zone, 'YYYY-MM-DD"T"HH24:MI')) ORDER BY t.created_at, u.id), '[]')
                FROM public.conversation_units u JOIN public.conversation_turns t ON t.id = u.source_turn_id WHERE u.user_id = v_row.user_id AND u.id = ANY (v_row.unit_ids)),
    'contexts', (SELECT coalesce(jsonb_agg(jsonb_build_object('name', c.name, 'description', c.description) ORDER BY c.updated_at DESC, c.id), '[]') FROM cognition_private.living_contexts_v1(v_row.user_id) c
                  WHERE c.description IS NOT NULL AND (c.id = ANY (v_row.context_ids) OR c.memory_ids && (v_rests || v_known[1:20]) OR c.reading_ids && v_row.reading_ids)),
    -- How they asked to be spoken to, as every reply is given it.
    'preferences', (SELECT jsonb_build_object('reply_length', p.reply_length, 'reply_language', p.reply_language, 'humour', p.humour, 'explanation_style', p.explanation_style) FROM public.interaction_preferences p WHERE p.user_id = v_row.user_id),
    'note', (SELECT coalesce(jsonb_agg(n.sentence ORDER BY n.position), '[]') FROM cognition_private.opening_note_v1(v_row.user_id) n),
    -- The last of what was said, across their conversations, whole messages up to the same budget.
    'conversation', (SELECT coalesce(jsonb_agg(jsonb_build_object('speaker', x.role, 'said', to_char(x.created_at AT TIME ZONE v_zone, 'YYYY-MM-DD"T"HH24:MI'), 'text', x.words, 'opening', x.opening) ORDER BY x.created_at, x.id), '[]')
                       FROM (SELECT y.*, sum(cognition_private.estimated_item_tokens_v1(y.words)) OVER (ORDER BY y.created_at DESC, y.id DESC) AS running FROM (
                               SELECT t.id, t.role, t.created_at, t.role = 'ASSISTANT' AND t.source_turn_id IS NULL AS opening, public.shown_words_v1(t.id, t.content) AS words FROM public.conversation_turns t
                                WHERE t.user_id = v_row.user_id AND t.role IN ('USER', 'ASSISTANT') AND t.content <> '' AND t.status <> 'CANCELLED' AND NOT cognition_private.subject_barred_v1(v_row.user_id, 'SESSION', t.session_id)
                                  AND NOT EXISTS (SELECT 1 FROM cognition_private.initiatives o WHERE o.turn_id = t.id AND o.user_id = t.user_id AND o.activity = 'WITHDRAWN')
                                ORDER BY t.created_at DESC, t.id DESC LIMIT 40) y) x WHERE x.running <= p_token_budget),
    -- Not one whose conversation they deleted, nor one that rested on what they took back (0308 marks it): from that moment, not from the erasure.
    'lastOpening', (SELECT jsonb_build_object('said', to_char(t.created_at AT TIME ZONE v_zone, 'YYYY-MM-DD"T"HH24:MI'), 'text', public.shown_words_v1(t.id, t.content),
                       'answered', EXISTS (SELECT 1 FROM public.conversation_turns a WHERE a.user_id = v_row.user_id AND a.role = 'USER' AND a.status <> 'CANCELLED' AND a.created_at > t.created_at))
                      FROM cognition_private.initiatives o JOIN public.conversation_turns t ON t.id = o.turn_id WHERE o.user_id = v_row.user_id AND o.state = 'SPOKEN'
                       AND o.activity IS DISTINCT FROM 'WITHDRAWN' AND NOT cognition_private.subject_barred_v1(v_row.user_id, 'SESSION', t.session_id) ORDER BY o.ended_at DESC LIMIT 1));
END$$;

-- Luna's verdict: {act: 'SPEAK', text} | {act: 'WAIT', from, until} | {act: 'LET_GO'}. It counts only for the world it was given in.
--   SPOKEN, WAITING, LET_GO   done
--   CHANGED:<parts>           something it depended on is no longer so: nothing is stored, and it is looked at again with what is so now
--   HELD:<code>               something holds it now: nothing is stored
--   GONE                      the intention was withdrawn, changed or taken by another worker meanwhile
CREATE FUNCTION public.server_complete_initiative_v1(p_initiative_id uuid, p_attempt integer, p_verdict jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_row cognition_private.initiatives;
  v_person uuid;
  v_mark jsonb;
  v_changed text[];
  v_hold record;
  v_from timestamp;
  v_until timestamp;
  v_zone text;
  v_session uuid;
  v_turn uuid := pg_catalog.gen_random_uuid();
  v_now timestamptz;
  v_text text := p_verdict ->> 'text';
BEGIN
  IF p_initiative_id IS NULL OR p_attempt IS NULL OR coalesce(p_verdict ->> 'act', '') NOT IN ('SPEAK', 'WAIT', 'LET_GO')
     OR (p_verdict ->> 'act' = 'SPEAK' AND (v_text IS NULL OR pg_catalog.btrim(v_text) = '' OR pg_catalog.char_length(v_text) > 8000 OR pg_catalog.strpos(v_text, '[[') > 0)) THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT i.user_id INTO v_person FROM cognition_private.initiatives i WHERE i.id = p_initiative_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('outcome', 'GONE'); END IF;
  -- The lock a message of theirs and a call take first (0190), then the person's own: nothing changes between the look at the world and the commit.
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('qandeel.live-call.v1:' || v_person::text, 0));
  PERFORM cognition_private.lock_person_v1(v_person, false);
  SELECT * INTO v_row FROM cognition_private.initiatives i WHERE i.id = p_initiative_id FOR UPDATE;
  IF NOT FOUND OR v_row.state <> 'CLAIMED' OR v_row.attempt <> p_attempt THEN RETURN jsonb_build_object('outcome', 'GONE'); END IF;
  IF NOT cognition_private.initiative_sources_stand_v1(v_person, v_row.memory_ids, v_row.reading_ids, v_row.unit_ids) THEN
    PERFORM cognition_private.end_initiative_v1(v_row.id, 'WITHDRAWN', 'SOURCE_LOST');
    RETURN jsonb_build_object('outcome', 'GONE');
  END IF;
  v_now := pg_catalog.clock_timestamp();
  SELECT * INTO v_hold FROM cognition_private.initiative_hold_v1(v_row, false);
  IF FOUND THEN
    PERFORM cognition_private.hold_initiative_v1(v_row.id, v_hold.code, v_hold.ends_at);
    RETURN jsonb_build_object('outcome', 'HELD', 'why', v_hold.code);
  END IF;
  v_mark := cognition_private.initiative_mark_v1(v_row);
  v_changed := ARRAY(SELECT k FROM jsonb_object_keys(v_mark) k WHERE v_mark -> k IS DISTINCT FROM v_row.mark -> k ORDER BY k);
  IF cardinality(v_changed) > 0 THEN
    PERFORM cognition_private.hold_initiative_v1(v_row.id, 'CHANGED', v_now);
    RETURN jsonb_build_object('outcome', 'CHANGED', 'why', array_to_string(v_changed, ','));
  END IF;
  IF p_verdict ->> 'act' = 'LET_GO' THEN
    PERFORM cognition_private.end_initiative_v1(v_row.id, 'LET_GO', 'AT_ITS_MOMENT');
    RETURN jsonb_build_object('outcome', 'LET_GO');
  END IF;
  v_zone := cognition_private.person_zone_v1(v_person);
  IF p_verdict ->> 'act' = 'WAIT' THEN
    v_from := cognition_private.local_moment_v1(p_verdict ->> 'from', false);
    v_until := cognition_private.local_moment_v1(p_verdict ->> 'until', true);
    IF v_from IS NULL OR v_until IS NULL OR v_until < v_from OR v_until AT TIME ZONE v_zone <= v_now THEN RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
    UPDATE cognition_private.initiatives i SET state = 'WAITING', lease_until = NULL, mark = NULL, attempt = i.attempt + 1, held_by = NULL, failures = 0,
           from_local = v_from, until_local = v_until, from_at = v_from AT TIME ZONE v_zone, until_at = v_until AT TIME ZONE v_zone, next_at = v_from AT TIME ZONE v_zone WHERE i.id = v_row.id;
    RETURN jsonb_build_object('outcome', 'WAITING');
  END IF;
  -- Its last moment went by while she was asked.
  IF v_row.until_at <= v_now THEN
    PERFORM cognition_private.end_initiative_v1(v_row.id, 'LAPSED', coalesce(v_row.held_by, 'TOO_LATE'));
    RETURN jsonb_build_object('outcome', 'HELD', 'why', 'TOO_LATE');
  END IF;
  -- The conversation they already have: the one they last wrote in; if none is left, a new one.
  SELECT s.id INTO v_session FROM public.conversation_sessions s
    LEFT JOIN LATERAL (SELECT max(t.created_at) AS at FROM public.conversation_turns t WHERE t.session_id = s.id) l ON true
   WHERE s.user_id = v_person AND s.status IN ('ACTIVE', 'IDLE') AND NOT cognition_private.subject_barred_v1(v_person, 'SESSION', s.id)
   ORDER BY coalesce(l.at, s.created_at) DESC, s.id LIMIT 1;
  IF v_session IS NULL THEN
    v_session := pg_catalog.gen_random_uuid();
    INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES (v_session, v_person, 'ACTIVE', 'TEXT');
  END IF;
  INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content, idempotency_key, created_at, updated_at, completed_at)
  VALUES (v_turn, v_session, v_person, 'ASSISTANT', 'COMPLETED', pg_catalog.btrim(v_text), 'initiative:' || v_row.id::text, v_now, v_now, v_now);
  UPDATE public.conversation_sessions s SET last_activity_at = v_now, updated_at = v_now WHERE s.id = v_session;
  PERFORM cognition_private.end_initiative_v1(v_row.id, 'SPOKEN', NULL);
  UPDATE cognition_private.initiatives i SET turn_id = v_turn, activity = 'PUBLISHED' WHERE i.id = v_row.id;
  -- Its notice: that ANDEEL began, and nothing of what about. The Product's fixed sentence (Copy Gate, 2026-12-25).
  PERFORM public.server_publish_activity_candidate_v1(v_person, v_row.id::text, 'initiative:' || v_row.id::text, 'QANDEEL', 'PROACTIVE', 2, false, false, 'PERSONAL', NULL, NULL, NULL,
    'PERSONAL_CONVERSATION', NULL, 'QANDEEL', 'بدأ أنديل حديثًا معك.', 'ANDEEL started a conversation with you.', NULL, NULL, false, 'L1', v_now, v_row.until_at);
  RETURN jsonb_build_object('outcome', 'SPOKEN', 'turnId', v_turn, 'sessionId', v_session);
END$$;

-- No usable verdict came: it is asked again after a growing pause, inside its own time. A look that was never sent is not counted.
CREATE FUNCTION public.server_release_initiative_v1(p_initiative_id uuid, p_attempt integer, p_why text, p_asked boolean) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_row cognition_private.initiatives;
BEGIN
  IF p_initiative_id IS NULL OR p_attempt IS NULL OR p_asked IS NULL OR coalesce(p_why, '') !~ '^[A-Z_]{2,40}$' THEN RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  SELECT * INTO v_row FROM cognition_private.initiatives i WHERE i.id = p_initiative_id AND i.state = 'CLAIMED' AND i.attempt = p_attempt FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  UPDATE cognition_private.initiatives i SET failures = i.failures + 1, looks = CASE WHEN p_asked THEN i.looks ELSE i.looks[1:cardinality(i.looks) - 1] END WHERE i.id = v_row.id;
  PERFORM cognition_private.hold_initiative_v1(v_row.id, p_why, pg_catalog.clock_timestamp() + LEAST(interval '6 hours', interval '1 minute' * pg_catalog.power(2, LEAST(v_row.failures, 9))));
  RETURN true;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. WHO MAY CALL
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['cognition_private.openings_between_v1(uuid,timestamptz,timestamptz)', 'cognition_private.message_beside_v1(uuid,boolean)', 'cognition_private.in_call_v1(uuid)',
    'cognition_private.initiative_hold_v1(cognition_private.initiatives,boolean)', 'cognition_private.initiative_mark_v1(cognition_private.initiatives)', 'cognition_private.hold_initiative_v1(uuid,text,timestamptz)',
    'public.server_openings_before_v1(uuid,uuid)', 'public.server_claim_initiative_v1(integer)', 'public.server_initiative_material_v1(uuid,integer,text[],integer)',
    'public.server_complete_initiative_v1(uuid,integer,jsonb)', 'public.server_release_initiative_v1(uuid,integer,text,boolean)',
    'public.opening_after_message_v1(uuid)', 'activity_private.own_opening_session_v1(uuid)', 'public.own_opening_session_v1(uuid)'] LOOP
    EXECUTE pg_catalog.format('ALTER FUNCTION %s OWNER TO postgres', f);
    EXECUTE pg_catalog.format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role', f);
  END LOOP;
END$$;
GRANT EXECUTE ON FUNCTION public.server_openings_before_v1(uuid,uuid), public.server_claim_initiative_v1(integer), public.server_initiative_material_v1(uuid,integer,text[],integer),
  public.server_complete_initiative_v1(uuid,integer,jsonb), public.server_release_initiative_v1(uuid,integer,text,boolean) TO service_role;
-- The call's context is read by its owner and by the server.
GRANT EXECUTE ON FUNCTION public.opening_after_message_v1(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION activity_private.own_opening_session_v1(uuid), public.own_opening_session_v1(uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';
