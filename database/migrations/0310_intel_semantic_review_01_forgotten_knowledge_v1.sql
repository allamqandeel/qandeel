-- 0310 - ISR-01 ARC 2, QAN-BL-INTEL-49 (PO, 2026-12-25; option A+, 2026-12-26): A CONFIRMED FORGETTING REACHES WHAT IS STORED.
--
-- What went wrong. A question to confirm may be opened with no Memory behind it: what was named is an understanding, or nothing stored was
-- matched. 0297 took that for "nothing of it is stored yet". The reading that finds the forgotten words by meaning never saw the older message,
-- nor the stored fact. The yes was recorded, the person was told that it was forgotten, and the fact stayed ACTIVE and was given again.
--
-- 1. The same one reading is also given what ANDEEL keeps about the person - facts, its own understanding, the names it gave, what it meant to come
--    back to - and their conversations. Luna says, by meaning, what is the matter; the server never compares words to decide it.
-- 2. It is read in parts, each within the budget, what is kept before what was said, and every item once. What she read is written down item by
--    item (forget_examined): a part that did not come does not undo the ones that did, and what was not read is never taken for "not it".
-- 3. After the yes, an item is held back until she has read it: then it is given again, or it is forgotten, at once. Nothing else ends the hold -
--    no time, no number of tries.
-- 4. The tries are bounded: after five in a row that failed the scope rests (paused_at). It is tried again when the person writes (at most hourly,
--    twelve times), at once when they ask for a forgetting again, or when the server is told to. It stays on record and unfinished until it is done.
-- 5. FORGOTTEN is reported when it is finished and something was found; before that, and when nothing was, the person is told so.
-- 6. Only what is held waits: new messages are learned, and what rests on nothing held is given, understood and brought up as ever.
--
-- Additive. Local only: not run anywhere hosted.

CREATE FUNCTION pg_temp.isr01_0310_edit(p_function regprocedure, p_edits jsonb) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_definition text := replace(pg_get_functiondef(p_function), E'\r', '');
  v_edit jsonb;
  v_from text;
BEGIN
  FOR v_edit IN SELECT x FROM jsonb_array_elements(p_edits) x LOOP
    v_from := v_edit ->> 'from';
    IF (length(v_definition) - length(replace(v_definition, v_from, ''))) / length(v_from) <> 1 THEN
      RAISE EXCEPTION '0310: % is not the text this migration edits: %', p_function, left(v_from, 80);
    END IF;
    v_definition := replace(v_definition, v_from, v_edit ->> 'to');
  END LOOP;
  EXECUTE v_definition;
END$$;

ALTER TABLE cognition_private.forget_scopes
  -- Confirmed with no stored fact behind the question.
  ADD COLUMN nothing_pointed_at boolean NOT NULL DEFAULT false,
  -- When it was finished: whether the matter was found anywhere but in the request itself. (NULL: finished before 0310.)
  ADD COLUMN found boolean,
  -- How many parts were read.
  ADD COLUMN parts integer NOT NULL DEFAULT 0,
  -- Tries in a row that brought nothing; since when it rests; how often it was tried again because the person wrote.
  ADD COLUMN failures integer NOT NULL DEFAULT 0,
  ADD COLUMN paused_at timestamptz,
  ADD COLUMN resumes integer NOT NULL DEFAULT 0,
  -- Older conversations with messages that were not read: they stay withheld, and are read when the person comes back to one of them.
  ADD COLUMN unread_session_ids uuid[] NOT NULL DEFAULT '{}';
ALTER TABLE cognition_private.withheld_words
  -- Withheld because it was not read, not because it is the matter.
  ADD COLUMN unread boolean NOT NULL DEFAULT false,
  ADD CONSTRAINT cognition_withheld_words_unread CHECK (NOT unread OR span_start IS NULL);

-- What Luna has read of what a forgetting may reach: an identity, never a word.
CREATE TABLE cognition_private.forget_examined (
  scope_id uuid NOT NULL REFERENCES cognition_private.forget_scopes(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('TURN', 'MEMORY', 'READING', 'TOPIC', 'CONTEXT', 'INITIATIVE')),
  item_id uuid NOT NULL,
  -- NULL: given to the reading that runs now.
  read_at timestamptz,
  -- It is the matter.
  named boolean NOT NULL DEFAULT false,
  -- Longer than one whole reading: it could not be read, and stays withheld whole.
  whole boolean NOT NULL DEFAULT false,
  PRIMARY KEY (scope_id, kind, item_id)
);
CREATE INDEX cognition_forget_examined_user ON cognition_private.forget_examined (user_id);
CREATE INDEX cognition_forget_scopes_unfinished ON cognition_private.forget_scopes (retry_at) WHERE named_at IS NULL AND state <> 'DECLINED';
CREATE INDEX cognition_forget_scopes_unread ON cognition_private.forget_scopes (retry_at) WHERE unread_session_ids <> '{}';
INSERT INTO account_erasure_private.coverage_registry (relation, coverage) VALUES ('cognition_private.forget_examined', 'ACCOUNT_CASCADE');

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. WHAT IS HELD BACK UNTIL IT IS READ
-- ---------------------------------------------------------------------------------------------------------------------
-- Every act of the person about forgetting also takes up again what rests unfinished.
SELECT pg_temp.isr01_0310_edit('cognition_private.record_forget_scope_v1()'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', E'v_scope := cognition_private.forget_scope_of_v1(NEW.user_id, NEW.id);',
    'to', E'v_scope := cognition_private.forget_scope_of_v1(NEW.user_id, NEW.id);\n  PERFORM cognition_private.resume_forgetting_v1(NEW.user_id); /* ISR-01 (0310) */'),
  jsonb_build_object('from', E'SET state = ''CONFIRMED'', confirm_turn_id = NEW.source_turn_id,',
    'to', E'SET state = ''CONFIRMED'', confirm_turn_id = NEW.source_turn_id, nothing_pointed_at = NEW.target_memory_id IS NULL, /* ISR-01 (0310) */')));
CREATE FUNCTION cognition_private.resume_forgetting_v1(p_user_id uuid) RETURNS integer
LANGUAGE sql SET search_path = '' AS $$
  WITH x AS (UPDATE cognition_private.forget_scopes f SET failures = 0, paused_at = NULL, resumes = 0, retry_at = '-infinity'
              WHERE f.user_id = p_user_id AND f.paused_at IS NOT NULL AND f.state <> 'DECLINED' RETURNING 1) SELECT count(*)::integer FROM x
$$;

-- One of the items a confirmed forgetting may reach, not read yet (or read, and it is the matter). Given again once she read it and did not name it.
CREATE FUNCTION cognition_private.forget_held_v1(p_user_id uuid, p_kind text, p_item_id uuid, p_since timestamptz) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM cognition_private.forget_scopes f
                  WHERE f.user_id = p_user_id AND f.state = 'CONFIRMED' AND f.named_at IS NULL AND f.nothing_pointed_at AND p_since <= f.confirmed_at
                    AND NOT EXISTS (SELECT 1 FROM cognition_private.forget_examined x WHERE x.scope_id = f.id AND x.kind = p_kind AND x.item_id = p_item_id AND x.read_at IS NOT NULL AND NOT x.named))
$$;

-- With p_but (another forgetting reads): only what was found to be forgotten, never what is only held.
SELECT pg_temp.isr01_0310_edit('cognition_private.withheld_spans_but_v1(uuid,uuid)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', '(p_but IS NULL OR (f.id <> p_but AND f.named_at IS NOT NULL))', 'to', '(p_but IS NULL OR f.id <> p_but)'),
  jsonb_build_object('from', 'WHERE w.turn_id = p_turn_id', 'to', 'WHERE w.turn_id = p_turn_id AND (p_but IS NULL OR NOT w.unread)'),
  jsonb_build_object('from', 'OR (s.named_at IS NULL AND t.created_at <= s.confirmed_at', 'to', 'OR (p_but IS NULL AND s.named_at IS NULL AND t.created_at <= s.confirmed_at
          AND NOT EXISTS (SELECT 1 FROM cognition_private.forget_examined x WHERE x.scope_id = s.id AND x.kind = ''TURN'' AND x.item_id = t.id AND x.read_at IS NOT NULL) /* ISR-01 (0310) */'),
  jsonb_build_object('from', 'AND (t.session_id = s.session_id OR t.id = ANY (s.origin_turn_ids)',
    'to', 'AND (s.nothing_pointed_at OR t.session_id = s.session_id OR t.id = ANY (s.origin_turn_ids)')));

-- What the found words withhold (0301, 0307), under its own name; and what may be supplied: also not what is held.
DO $$
DECLARE v_definition text := replace(pg_get_functiondef('cognition_private.withheld_memories_v1(uuid)'::regprocedure), E'\r', '');
BEGIN
  IF strpos(v_definition, 'FUNCTION cognition_private.withheld_memories_v1(') = 0 THEN RAISE EXCEPTION '0310: withheld_memories_v1 is not the known one'; END IF;
  EXECUTE replace(v_definition, 'FUNCTION cognition_private.withheld_memories_v1(', 'FUNCTION cognition_private.memories_of_found_words_v1(');
END$$;
CREATE OR REPLACE FUNCTION cognition_private.withheld_memories_v1(p_user_id uuid) RETURNS uuid[]
LANGUAGE plpgsql STABLE SET search_path = '' AS $$
BEGIN
  IF NOT cognition_private.forgetting_confirmed_v1(p_user_id) THEN RETURN '{}'; END IF;
  IF NOT EXISTS (SELECT 1 FROM cognition_private.forget_scopes f WHERE f.user_id = p_user_id AND f.state = 'CONFIRMED' AND f.named_at IS NULL AND f.nothing_pointed_at) THEN
    RETURN cognition_private.memories_of_found_words_v1(p_user_id);
  END IF;
  RETURN cognition_private.memories_of_found_words_v1(p_user_id) || ARRAY(
    SELECT m.id FROM public.memories m WHERE m.user_id = p_user_id AND cognition_private.forget_held_v1(p_user_id, 'MEMORY', m.id, m.created_at));
END$$;
SELECT pg_temp.isr01_0310_edit('cognition_private.reading_withheld_v1(uuid,uuid)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', 'SELECT EXISTS (SELECT 1 FROM rests JOIN public.memories m', 'to', 'SELECT EXISTS (SELECT 1 FROM public.hypotheses h WHERE h.id = p_reading_id AND h.user_id = p_user_id AND cognition_private.forget_held_v1(p_user_id, ''READING'', h.id, h.created_at)) /* ISR-01 (0310) */
      OR EXISTS (SELECT 1 FROM rests JOIN public.memories m')));
SELECT pg_temp.isr01_0310_edit('cognition_private.living_contexts_v1(uuid)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', 'SELECT c.id, c.name,', 'to', 'SELECT c.id, CASE WHEN NOT cognition_private.forget_held_v1(p_user_id, ''CONTEXT'', c.id, c.created_at) THEN c.name END, /* ISR-01 (0310) */')));

-- A name ANDEEL gave a topic: withheld where the matter was found in the topic, where the name itself is the matter, and until it was read.
DO $$ BEGIN
  IF strpos(pg_get_functiondef('cognition_private.topic_name_withheld_v1(uuid,uuid)'::regprocedure), 'cognition_private.unit_withheld_v1(p_user_id, x.cu_id))') = 0 THEN
    RAISE EXCEPTION '0310: topic_name_withheld_v1 is not the known one'; END IF;
END$$;
CREATE OR REPLACE FUNCTION cognition_private.topic_name_withheld_v1(p_user_id uuid, p_thread_id uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT cognition_private.forgetting_confirmed_v1(p_user_id) AND (
    EXISTS (SELECT 1 FROM cognition_private.projected_unit_results_v1(NULL, NULL) x JOIN public.conversation_units u ON u.id = x.cu_id AND u.user_id = p_user_id
             CROSS JOIN LATERAL cognition_private.withheld_spans_but_v1(u.source_turn_id, '00000000-0000-0000-0000-000000000000') w
             WHERE x.thread_id = p_thread_id AND x.user_id = p_user_id AND (w.span_start IS NULL OR (w.span_start < u.source_span_end AND w.span_end > u.source_span_start)))
    OR EXISTS (SELECT 1 FROM cognition_private.forget_examined e JOIN cognition_private.forget_scopes f ON f.id = e.scope_id
                WHERE f.user_id = p_user_id AND f.state = 'CONFIRMED' AND e.kind = 'TOPIC' AND e.item_id = p_thread_id AND e.named)
    OR EXISTS (SELECT 1 FROM cognition_private.forget_scopes f
                WHERE f.user_id = p_user_id AND f.state = 'CONFIRMED' AND f.named_at IS NULL
                  AND NOT EXISTS (SELECT 1 FROM cognition_private.forget_examined e WHERE e.scope_id = f.id AND e.kind = 'TOPIC' AND e.item_id = p_thread_id AND e.read_at IS NOT NULL)
                  AND EXISTS (SELECT 1 FROM cognition_private.projected_unit_results_v1(NULL, NULL) x
                               WHERE x.thread_id = p_thread_id AND x.user_id = p_user_id AND cognition_private.unit_withheld_v1(p_user_id, x.cu_id))))
    AND NOT EXISTS (
    SELECT 1 FROM cognition_private.understanding_revisions r
     WHERE r.thread_id = p_thread_id AND r.user_id = p_user_id AND r.revision_kind = 'NAME'
       AND r.committed_at > (SELECT max(f.confirmed_at) FROM cognition_private.forget_scopes f WHERE f.user_id = p_user_id AND f.state = 'CONFIRMED'))
    AND NOT EXISTS (
    SELECT 1 FROM public.conversation_thread_aliases a
     WHERE a.thread_id = p_thread_id AND a.user_id = p_user_id
       AND a.created_at > (SELECT max(f.confirmed_at) FROM cognition_private.forget_scopes f WHERE f.user_id = p_user_id AND f.state = 'CONFIRMED'))
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. WHAT GOES ON MEANWHILE
-- ---------------------------------------------------------------------------------------------------------------------
-- Learning: a message that is held waits, the others do not. The whole person waits only while the finding is being tried and the hold is not by
-- item (the question is still open, or it pointed at one stored fact): some fifteen minutes at the most, since a scope that rests does not count.
CREATE FUNCTION cognition_private.forgetting_being_found_v1(p_user_id uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM cognition_private.forget_scopes f WHERE f.user_id = p_user_id AND f.named_at IS NULL AND f.paused_at IS NULL
                   AND CASE f.state WHEN 'CONFIRMED' THEN NOT f.nothing_pointed_at WHEN 'REQUESTED' THEN f.id IN (SELECT a.scope_id FROM cognition_private.forgetting_awaited_v1(p_user_id) a) ELSE false END)
$$;
SELECT pg_temp.isr01_0310_edit('cognition_private.unlearned_turns_v1(uuid,uuid)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', 'WHERE w.turn_id = t.id OR w.turn_id = ANY (r.ids)),', 'to', 'WHERE w.turn_id = t.id OR w.turn_id = ANY (r.ids))
           /* ISR-01 (0310): not read yet by a finding that is not finished */
           OR EXISTS (SELECT 1 FROM cognition_private.forget_scopes f CROSS JOIN LATERAL unnest(t.id || r.ids) i(id)
                       WHERE f.user_id = p_user_id AND f.named_at IS NULL AND (f.state = ''CONFIRMED'' OR f.id IN (SELECT a.scope_id FROM awaited a)) AND t.created_at <= coalesce(f.confirmed_at, ''infinity'')
                         AND NOT EXISTS (SELECT 1 FROM cognition_private.forget_examined x WHERE x.scope_id = f.id AND x.kind = ''TURN'' AND x.item_id = i.id AND x.read_at IS NOT NULL)),')));
SELECT pg_temp.isr01_0310_edit('public.server_claim_reflection_v1(integer,integer,integer,integer,integer)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$AND NOT EXISTS (SELECT 1 FROM cognition_private.forget_scopes f WHERE f.user_id = p.user_id AND f.state = 'CONFIRMED' AND f.named_at IS NULL)
         AND NOT EXISTS (SELECT 1 FROM cognition_private.forgetting_awaited_v1(p.user_id) f WHERE NOT f.named)$e$,
    'to', $e$AND NOT cognition_private.forgetting_being_found_v1(p.user_id) /* ISR-01 (0310) */$e$)));
SELECT pg_temp.isr01_0310_edit('public.server_complete_reflection_v1(uuid,integer,jsonb,jsonb,jsonb,jsonb,jsonb,jsonb)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$AND f.state = 'CONFIRMED' AND (f.named_at IS NULL OR f.confirmed_at > v_row.claimed_at))$e$, 'to', $e$AND f.state = 'CONFIRMED' AND f.confirmed_at > v_row.claimed_at) /* ISR-01 (0310) */
     OR cognition_private.forgetting_being_found_v1(v_row.user_id)$e$),
  jsonb_build_object('from', $e$WHERE NOT f.named OR f.created_at > v_row.claimed_at)$e$, 'to', $e$WHERE f.created_at > v_row.claimed_at)$e$)));

-- A yes whose forgetting ended, or came to rest, after the reply that answered it: told once, by the next reply, in whatever conversation.
CREATE FUNCTION cognition_private.forgetting_news_v1(p_user_id uuid) RETURNS TABLE (confirm_turn_id uuid, outcome text, at timestamptz)
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT f.confirm_turn_id, CASE WHEN f.named_at IS NOT NULL AND f.found IS NOT FALSE THEN 'FORGOTTEN' ELSE 'NOT_FORGOTTEN' END, e.at
    FROM cognition_private.forget_scopes f CROSS JOIN LATERAL (SELECT CASE WHEN f.named_at IS NOT NULL THEN f.named_at ELSE f.paused_at END AS at) e
   WHERE f.user_id = p_user_id AND f.state = 'CONFIRMED' AND f.confirm_turn_id IS NOT NULL AND f.nothing_pointed_at AND e.at > f.confirmed_at
     -- (a try because the person wrote is no news: it was told when it first came to rest)
     AND (f.named_at IS NOT NULL OR f.resumes = 0)
     AND NOT EXISTS (SELECT 1 FROM public.conversation_turns a WHERE a.user_id = p_user_id AND a.role = 'ASSISTANT' AND a.status = 'COMPLETED' AND a.source_turn_id IS NOT NULL AND a.created_at > e.at
                      AND NOT EXISTS (SELECT 1 FROM public.memory_control_commands c WHERE c.source_turn_id = a.source_turn_id AND c.outcome NOT IN ('CLARIFICATION_REQUIRED', 'NOT_HEARD_CLEARLY')))
$$;

-- What she meant to come back to: held only while something it rests on, or the intention itself, is.
CREATE FUNCTION cognition_private.initiative_held_v1(p_initiative cognition_private.initiatives) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM cognition_private.forget_scopes f WHERE f.user_id = p_initiative.user_id AND f.state = 'CONFIRMED' AND f.named_at IS NULL)
     AND ((p_initiative.about IS NOT NULL AND cognition_private.forget_held_v1(p_initiative.user_id, 'INITIATIVE', p_initiative.id, p_initiative.formed_at))
          OR (p_initiative.memory_ids || cognition_private.memory_chains_v1(p_initiative.user_id, p_initiative.memory_ids)) && cognition_private.withheld_memories_v1(p_initiative.user_id)
          OR EXISTS (SELECT 1 FROM unnest(p_initiative.reading_ids) i(id) WHERE cognition_private.reading_withheld_v1(p_initiative.user_id, i.id))
          OR EXISTS (SELECT 1 FROM unnest(p_initiative.unit_ids) i(id) WHERE cognition_private.unit_withheld_v1(p_initiative.user_id, i.id)))
$$;
SELECT pg_temp.isr01_0310_edit('cognition_private.initiative_hold_v1(cognition_private.initiatives,boolean)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$WHERE EXISTS (SELECT 1 FROM cognition_private.forget_scopes f WHERE f.user_id = now.person AND f.state = 'CONFIRMED' AND f.named_at IS NULL) OR EXISTS$e$,
    'to', $e$WHERE cognition_private.forgetting_being_found_v1(now.person) OR cognition_private.initiative_held_v1(p_initiative)
        -- nothing was found, and they have not been told: she does not begin a conversation before that
        OR EXISTS (SELECT 1 FROM cognition_private.forgetting_news_v1(now.person) n JOIN cognition_private.forget_scopes f ON f.confirm_turn_id = n.confirm_turn_id AND f.user_id = now.person WHERE f.found IS FALSE)
        OR EXISTS$e$)));
-- An intention is not ended by what is only held: which of its sources are gone is asked once they are found (0308's own rule for messages).
SELECT pg_temp.isr01_0310_edit('cognition_private.initiative_sources_stand_v1(uuid,uuid[],uuid[],uuid[])'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', 'unnest(cognition_private.withheld_memories_v1(p_user_id)) w', 'to', 'unnest(cognition_private.memories_of_found_words_v1(p_user_id)) w'),
  jsonb_build_object('from', 'OR cognition_private.reading_withheld_v1(p_user_id, i.id))',
    'to', $e$OR (cognition_private.reading_withheld_v1(p_user_id, i.id)
                             AND NOT EXISTS (SELECT 1 FROM cognition_private.forget_scopes f WHERE f.user_id = p_user_id AND f.state = 'CONFIRMED' AND f.named_at IS NULL AND f.nothing_pointed_at)))$e$),
  jsonb_build_object('from', 'OR (cognition_private.unit_withheld_v1(p_user_id, u.id)',
    'to', 'OR (cognition_private.unit_withheld_v1(p_user_id, u.id) AND NOT EXISTS (SELECT 1 FROM cognition_private.withheld_words w WHERE w.turn_id = u.source_turn_id AND w.unread)')));

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. WHAT THE READING IS GIVEN
-- ---------------------------------------------------------------------------------------------------------------------
-- Everything a forgetting may reach, once. must: it is finished only when this was read. allowed: it may be given to be read at all.
--   1 the facts the asking reply was given; 2 what else is kept; 3 the conversations it must read (0297); 4 their other conversations, newest first,
--   which must be read too, up to four parts, when no stored fact stood behind the question.
-- Never: a deleted conversation or fact, what an earlier forgetting took, or what was said while analysis was not permitted.
CREATE FUNCTION cognition_private.forget_items_v1(p_scope cognition_private.forget_scopes, p_origins uuid[])
RETURNS TABLE (kind text, id uuid, role text, content text, at timestamptz, rank integer, must boolean, allowed boolean, tokens integer)
LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH bar AS MATERIALIZED (SELECT b.kind, b.id FROM cognition_private.barred_set_v1(p_scope.user_id) b),
  p AS MATERIALIZED (SELECT coalesce(p_scope.confirmed_at, pg_catalog.clock_timestamp()) AS until,
         coalesce((SELECT cognition_private.analysis_permitted_v1(cognition_private.state_of_v1(h)) FROM cognition_private.consent_heads h WHERE h.user_id = p_scope.user_id), false) AS permitted,
         CASE p_scope.state WHEN 'CONFIRMED' THEN p_scope.nothing_pointed_at ELSE coalesce((SELECT cardinality(c.candidate_memory_ids) = 0 FROM public.memory_control_commands c WHERE c.id = p_scope.id), false) END AS unpointed),
  said AS (
    SELECT t.id, t.role, t.content, t.created_at, t.session_id, t.source_turn_id,
           (t.session_id = p_scope.session_id
            OR t.session_id IN (SELECT o.session_id FROM public.conversation_turns o WHERE o.id = ANY (p_origins) AND o.user_id = p_scope.user_id)
            OR (t.created_at >= (SELECT u.since FROM cognition_private.unified_people u WHERE u.user_id = p_scope.user_id)
                AND NOT EXISTS (SELECT 1 FROM cognition_private.learned_turns l WHERE l.turn_id = coalesce(t.source_turn_id, t.id)))) IS TRUE AS must
      FROM public.conversation_turns t, p
     WHERE t.user_id = p_scope.user_id AND t.role IN ('USER', 'ASSISTANT') AND t.content <> '' AND t.status <> 'CANCELLED' AND t.created_at <= p.until
  ), gone AS MATERIALIZED (SELECT x AS id FROM unnest(cognition_private.memories_of_found_words_v1(p_scope.user_id)) x),
  items AS (
    SELECT 'TURN'::text AS kind, s.id, s.role, s.content, s.created_at AS at, CASE WHEN s.must THEN 3 ELSE 4 END AS rank,
           -- (after the request there are only the question, the yes and its answer: withheld whole as they are, and no reason for another part)
           CASE WHEN s.must THEN NOT (s.session_id = p_scope.session_id AND s.created_at > (SELECT r.created_at FROM public.conversation_turns r WHERE r.id = p_scope.request_turn_id)) ELSE p.unpointed AND p_scope.parts < 4 END AS must, s.must OR p.permitted AS allowed
      FROM said s, p
     WHERE s.must OR (NOT EXISTS (SELECT 1 FROM bar WHERE bar.kind = 'SESSION' AND bar.id = s.session_id)
                      AND NOT EXISTS (SELECT 1 FROM cognition_private.evidence_epochs e WHERE e.evidence_id = coalesce(s.source_turn_id, s.id) AND NOT e.analysis_permitted))
    UNION ALL
    SELECT 'MEMORY', m.id, NULL, m.content, m.updated_at,
           CASE WHEN EXISTS (SELECT 1 FROM cognition_private.turn_memory_supplies g WHERE g.source_turn_id = p_scope.request_turn_id AND m.id = ANY (g.memory_ids)) THEN 1 ELSE 2 END, true, p.permitted
      FROM public.memories m, p
     WHERE m.user_id = p_scope.user_id AND m.status IN ('ACTIVE', 'DISABLED') AND m.created_at <= p.until AND btrim(m.content) <> ''
       AND NOT EXISTS (SELECT 1 FROM bar WHERE bar.kind = 'MEMORY' AND bar.id = m.id) AND NOT EXISTS (SELECT 1 FROM gone WHERE gone.id = m.id)
    UNION ALL
    SELECT 'READING', h.id, NULL, h.statement, h.created_at, 2, true, p.permitted FROM public.hypotheses h, p
     WHERE h.user_id = p_scope.user_id AND h.status IN ('CANDIDATE', 'ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK', 'REOPENED') AND h.created_at <= p.until AND btrim(h.statement) <> ''
       AND NOT EXISTS (SELECT 1 FROM bar WHERE bar.kind = 'READING' AND bar.id = h.id)
       AND NOT EXISTS (SELECT 1 FROM unnest(h.supporting_evidence_ids || h.contradicting_evidence_ids) l(link) JOIN gone ON gone.id = public.personal_evidence_memory_id_v1(l.link))
    UNION ALL
    SELECT 'TOPIC', t.id, NULL, n.name_text, t.created_at, 2, true, p.permitted FROM public.conversation_threads t JOIN public.conversation_thread_semantic_names n ON n.thread_id = t.id, p
     WHERE t.user_id = p_scope.user_id AND t.created_at <= p.until AND btrim(n.name_text) <> '' AND NOT EXISTS (SELECT 1 FROM bar WHERE bar.kind = 'THREAD' AND bar.id = t.id)
       -- (a name an earlier forgetting withholds)
       AND NOT (cognition_private.topic_name_withheld_v1(p_scope.user_id, t.id) AND NOT EXISTS (SELECT 1 FROM cognition_private.forget_scopes f WHERE f.user_id = p_scope.user_id AND f.state = 'CONFIRMED' AND f.named_at IS NULL))
    UNION ALL
    SELECT 'CONTEXT', c.id, NULL, c.name, c.created_at, 2, true, p.permitted FROM cognition_private.living_contexts c, p
     WHERE c.user_id = p_scope.user_id AND c.state = 'OPEN' AND btrim(c.name) <> '' AND c.created_at <= p.until
    UNION ALL
    SELECT 'INITIATIVE', i.id, NULL, i.about, i.formed_at, 2, true, p.permitted FROM cognition_private.initiatives i, p
     WHERE i.user_id = p_scope.user_id AND i.state IN ('WAITING', 'CLAIMED', 'LAPSED') AND i.about IS NOT NULL AND i.formed_at <= p.until
  )
  SELECT i.kind, i.id, i.role, i.content, i.at, i.rank, i.must, i.allowed, cognition_private.estimated_item_tokens_v1(i.content) FROM items i
$$;

-- One part of one forgetting. Every part has the request, what was said just before it and the messages the facts came from (so that "that" has its
-- meaning), then what was not read yet, as far as the budget goes. After a try that failed the next one is given less.
CREATE OR REPLACE FUNCTION public.server_claim_forget_scope_v1(p_scope_id uuid, p_user_id uuid, p_token_budget integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_scope cognition_private.forget_scopes;
  v_before cognition_private.forget_scopes;
  v_origins uuid[];
  v_context uuid[];
  v_budget integer;
  v_room integer;
BEGIN
  IF p_token_budget IS NULL OR p_token_budget NOT BETWEEN 1024 AND 262144 THEN RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  SELECT * INTO v_scope FROM cognition_private.forget_scopes f
   WHERE f.retry_at <= pg_catalog.clock_timestamp() AND f.state IN ('REQUESTED', 'CONFIRMED') AND (p_scope_id IS NULL OR f.id = p_scope_id) AND (p_user_id IS NULL OR f.user_id = p_user_id)
     AND (f.named_at IS NULL
          -- finished, and the person came back to an older conversation that was not read
          OR (f.state = 'CONFIRMED' AND f.unread_session_ids <> '{}' AND EXISTS (
               SELECT 1 FROM public.conversation_turns t WHERE t.session_id = ANY (f.unread_session_ids) AND t.role = 'USER' AND t.created_at > f.named_at)))
     -- It rests: a limit on work, never on what is held. The person writing is a reason to try once more.
     AND (f.paused_at IS NULL OR (f.resumes < 12 AND EXISTS (SELECT 1 FROM public.conversation_turns t WHERE t.user_id = f.user_id AND t.role = 'USER' AND t.created_at > f.paused_at)))
     -- In the order they were asked, so that what an earlier one finds is not shown to the next; one that rests is not waited for.
     AND NOT EXISTS (SELECT 1 FROM cognition_private.forget_scopes g WHERE g.user_id = f.user_id AND g.named_at IS NULL AND g.paused_at IS NULL AND g.state = 'CONFIRMED' AND g.created_at < f.created_at)
     AND (p_user_id IS NOT NULL OR p_scope_id IS NOT NULL OR f.state = 'CONFIRMED' OR f.created_at > CURRENT_TIMESTAMP - interval '1 day')
   ORDER BY f.named_at IS NOT NULL, f.state, f.failures, f.created_at LIMIT 1 FOR UPDATE SKIP LOCKED;
  IF NOT FOUND THEN RETURN NULL; END IF;
  v_before := v_scope;
  UPDATE cognition_private.forget_scopes f SET attempts = f.attempts + 1, failures = f.failures + 1, resumes = f.resumes + (f.paused_at IS NOT NULL)::integer,
         paused_at = CASE WHEN f.failures >= 4 THEN pg_catalog.clock_timestamp() END,
         retry_at = pg_catalog.clock_timestamp() + CASE WHEN f.failures >= 4 THEN interval '1 hour' ELSE interval '1 minute' * pg_catalog.power(2, f.failures) END
   WHERE f.id = v_scope.id RETURNING f.* INTO v_scope;
  -- Before the confirmation: the facts the question named.
  v_origins := CASE WHEN v_scope.state = 'CONFIRMED' THEN v_scope.origin_turn_ids ELSE cognition_private.memory_origin_turns_v1(v_scope.user_id,
    (SELECT c.candidate_memory_ids FROM public.memory_control_commands c WHERE c.id = v_scope.id)) END;
  v_budget := GREATEST(1024, p_token_budget / pg_catalog.power(2, LEAST(v_before.failures, 3))::integer);
  SELECT coalesce(array_agg(c.id), '{}'), v_budget - coalesce(sum(c.tokens), 0) INTO v_context, v_room FROM (
    SELECT x.id, x.tokens, x.first, sum(x.tokens) OVER (ORDER BY x.first DESC, x.origin DESC, x.created_at DESC, x.id) AS running FROM (
      SELECT t.id, t.created_at, t.id = v_scope.request_turn_id AS first, t.id = ANY (v_origins) AS origin, cognition_private.estimated_item_tokens_v1(t.content) AS tokens
        FROM public.conversation_turns t WHERE t.user_id = v_scope.user_id AND t.content <> '' AND (t.id = v_scope.request_turn_id OR t.id = ANY (v_origins) OR t.id IN (
          SELECT b.id FROM public.conversation_turns b JOIN public.conversation_turns r ON r.id = v_scope.request_turn_id
           WHERE b.session_id = r.session_id AND b.created_at < r.created_at AND b.role IN ('USER', 'ASSISTANT') AND b.status <> 'CANCELLED' ORDER BY b.created_at DESC, b.id DESC LIMIT 6))) x) c
   WHERE c.first OR c.running <= v_budget / 2;

  DELETE FROM cognition_private.forget_examined e WHERE e.scope_id = v_scope.id AND e.read_at IS NULL;
  WITH left_over AS (
    SELECT i.*, i.tokens > p_token_budget - (SELECT cognition_private.estimated_item_tokens_v1(r.content) FROM public.conversation_turns r WHERE r.id = v_scope.request_turn_id) AS whole
      FROM cognition_private.forget_items_v1(v_scope, v_origins) i
     WHERE i.allowed AND NOT EXISTS (SELECT 1 FROM cognition_private.forget_examined e WHERE e.scope_id = v_scope.id AND e.kind = i.kind AND e.item_id = i.id)
       AND (v_scope.named_at IS NULL OR (i.kind = 'TURN' AND i.id IN (
              SELECT w.turn_id FROM cognition_private.withheld_words w JOIN public.conversation_turns t ON t.id = w.turn_id WHERE w.scope_id = v_scope.id AND w.unread AND t.session_id IN (
                SELECT n.session_id FROM public.conversation_turns n WHERE n.session_id = ANY (v_scope.unread_session_ids) AND n.role = 'USER' AND n.created_at > v_scope.named_at))))
  ), sized AS (
    SELECT l.*, sum(CASE WHEN l.kind = 'TURN' AND l.id = ANY (v_context) THEN 0 ELSE l.tokens END) OVER o AS running, row_number() OVER o AS n
      FROM left_over l WHERE NOT l.whole WINDOW o AS (ORDER BY l.rank, l.at DESC, l.id))
  INSERT INTO cognition_private.forget_examined (scope_id, user_id, kind, item_id, whole)
  SELECT v_scope.id, v_scope.user_id, s.kind, s.id, false FROM sized s WHERE s.running <= v_room OR s.n = 1 OR (s.kind = 'TURN' AND s.id = ANY (v_context))
  UNION ALL SELECT v_scope.id, v_scope.user_id, l.kind, l.id, true FROM left_over l WHERE l.whole AND l.must;

  IF NOT EXISTS (SELECT 1 FROM cognition_private.forget_examined e WHERE e.scope_id = v_scope.id AND e.read_at IS NULL)
     AND (v_scope.named_at IS NOT NULL OR EXISTS (SELECT 1 FROM cognition_private.forget_items_v1(v_scope, v_origins) i WHERE i.must AND NOT i.allowed
            AND NOT EXISTS (SELECT 1 FROM cognition_private.forget_examined e WHERE e.scope_id = v_scope.id AND e.kind = i.kind AND e.item_id = i.id))) THEN
    -- Nothing that may be given is left, and it is not finished (analysis is not permitted now): no try, and nothing is released.
    UPDATE cognition_private.forget_scopes f SET failures = v_before.failures, paused_at = v_before.paused_at, resumes = v_before.resumes, retry_at = pg_catalog.clock_timestamp() + interval '1 hour' WHERE f.id = v_scope.id;
    RETURN NULL;
  END IF;

  RETURN jsonb_build_object('scopeId', v_scope.id, 'attempt', v_scope.attempts, 'userId', v_scope.user_id, 'sessionId', v_scope.session_id, 'requestTurnId', v_scope.request_turn_id,
    'confirmed', v_scope.state = 'CONFIRMED', 'originTurnIds', to_jsonb(v_origins),
    'turns', (SELECT coalesce(jsonb_agg(jsonb_build_object('turnId', t.id, 'role', t.role, 'content', t.content)
                       || CASE WHEN w.shown = t.content THEN '{}'::jsonb ELSE jsonb_build_object('shown', w.shown) END ORDER BY t.created_at, t.id), '[]'::jsonb)
                FROM public.conversation_turns t
                CROSS JOIN LATERAL (SELECT cognition_private.shown_words_but_v1(v_scope.user_id, t.id, t.content, v_scope.id) AS shown) w
               WHERE t.user_id = v_scope.user_id AND (t.id = ANY (v_context)
                  OR t.id IN (SELECT e.item_id FROM cognition_private.forget_examined e WHERE e.scope_id = v_scope.id AND e.kind = 'TURN' AND e.read_at IS NULL AND NOT e.whole))),
    -- asked: the understanding the reply took the request to mean (it goes with the yes; it says what the matter is).
    'kept', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'kind', i.kind, 'content', i.content) || CASE WHEN e.named THEN '{"asked": true}'::jsonb ELSE '{}'::jsonb END ORDER BY i.rank, i.at DESC, i.id), '[]'::jsonb)
                FROM cognition_private.forget_items_v1(v_scope, v_origins) i JOIN cognition_private.forget_examined e ON e.scope_id = v_scope.id AND e.kind = i.kind AND e.item_id = i.id
               WHERE i.kind <> 'TURN' AND NOT e.whole AND (e.read_at IS NULL OR e.named)),
    'unread', (SELECT coalesce(jsonb_agg(e.item_id), '[]'::jsonb) FROM cognition_private.forget_examined e WHERE e.scope_id = v_scope.id AND e.kind = 'TURN' AND e.read_at IS NULL AND e.whole));
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. NAMED, AND FORGOTTEN
-- ---------------------------------------------------------------------------------------------------------------------
-- One part was read: the matter's words (0297) and what is kept that is it. MORE: there is something she has not read. NAMED: finished.
DROP FUNCTION public.server_name_forgotten_words_v1(uuid, uuid, uuid[], jsonb);
CREATE FUNCTION public.server_name_forgotten_words_v1(p_scope_id uuid, p_user_id uuid, p_origin_turn_ids uuid[], p_words jsonb, p_kept_ids uuid[] DEFAULT '{}', p_attempt integer DEFAULT NULL) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_scope cognition_private.forget_scopes;
  v_left boolean;
BEGIN
  IF p_words IS NULL OR jsonb_typeof(p_words) <> 'array' OR p_origin_turn_ids IS NULL OR p_kept_ids IS NULL THEN RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  -- The person's lock before any row, as every deletion takes it (0249).
  IF cardinality(p_kept_ids) > 0 THEN PERFORM cognition_private.begin_person_deletion_v1(p_user_id); END IF;
  SELECT * INTO v_scope FROM cognition_private.forget_scopes f WHERE f.id = p_scope_id AND f.user_id = p_user_id FOR UPDATE;
  IF NOT FOUND OR v_scope.state = 'DECLINED' OR (p_attempt IS NOT NULL AND p_attempt <> v_scope.attempts)
     OR (v_scope.named_at IS NOT NULL AND NOT EXISTS (SELECT 1 FROM cognition_private.forget_examined e WHERE e.scope_id = p_scope_id AND e.read_at IS NULL)) THEN RETURN 'NO_OP'; END IF;
  -- Confirmed meanwhile, of a fact whose messages this naming did not read: it is read again.
  IF NOT (v_scope.origin_turn_ids <@ p_origin_turn_ids) THEN
    UPDATE cognition_private.forget_scopes f SET retry_at = '-infinity', failures = 0, paused_at = NULL WHERE f.id = p_scope_id;
    RETURN 'READ_AGAIN';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(p_words) w LEFT JOIN public.conversation_turns t ON t.id = (w ->> 'turnId')::uuid AND t.user_id = p_user_id
              WHERE t.id IS NULL OR ((w ->> 'start') IS NOT NULL AND ((w ->> 'start')::integer < 0 OR (w ->> 'end')::integer <= (w ->> 'start')::integer OR (w ->> 'end')::integer > char_length(t.content)))) THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  DELETE FROM cognition_private.withheld_words w USING cognition_private.forget_examined e WHERE w.scope_id = p_scope_id AND w.unread AND e.scope_id = p_scope_id AND e.kind = 'TURN' AND e.item_id = w.turn_id AND e.read_at IS NULL;
  -- (the request is in every part: a place is written down once)
  INSERT INTO cognition_private.withheld_words (scope_id, user_id, turn_id, span_start, span_end)
  SELECT p_scope_id, p_user_id, x.* FROM (SELECT DISTINCT (w ->> 'turnId')::uuid, (w ->> 'start')::integer, (w ->> 'end')::integer FROM jsonb_array_elements(p_words) w
    EXCEPT SELECT w.turn_id, w.span_start, w.span_end FROM cognition_private.withheld_words w WHERE w.scope_id = p_scope_id) x;
  -- (an identity she was not given is none of theirs)
  UPDATE cognition_private.forget_examined e SET read_at = pg_catalog.clock_timestamp(), named = e.kind <> 'TURN' AND e.item_id = ANY (p_kept_ids) WHERE e.scope_id = p_scope_id AND e.read_at IS NULL;
  UPDATE cognition_private.forget_scopes f SET parts = f.parts + 1, failures = 0, paused_at = NULL, resumes = 0, retry_at = '-infinity' WHERE f.id = p_scope_id RETURNING f.* INTO v_scope;

  IF v_scope.named_at IS NOT NULL THEN
    UPDATE cognition_private.forget_scopes f SET unread_session_ids = ARRAY(SELECT DISTINCT t.session_id FROM cognition_private.withheld_words w JOIN public.conversation_turns t ON t.id = w.turn_id WHERE w.scope_id = p_scope_id AND w.unread) WHERE f.id = p_scope_id;
    DELETE FROM cognition_private.forget_examined e WHERE e.scope_id = p_scope_id AND e.kind = 'TURN';
    RETURN 'NAMED';
  END IF;
  SELECT EXISTS (SELECT 1 FROM cognition_private.forget_items_v1(v_scope, p_origin_turn_ids) i WHERE i.must
                    AND NOT EXISTS (SELECT 1 FROM cognition_private.forget_examined e WHERE e.scope_id = p_scope_id AND e.kind = i.kind AND e.item_id = i.id AND e.read_at IS NOT NULL)) INTO v_left;
  IF v_left THEN RETURN 'MORE'; END IF;
  -- Older conversations beyond what one forgetting reads at once: not read is not "not there", so they stay withheld.
  IF (CASE v_scope.state WHEN 'CONFIRMED' THEN v_scope.nothing_pointed_at ELSE coalesce((SELECT cardinality(c.candidate_memory_ids) = 0 FROM public.memory_control_commands c WHERE c.id = p_scope_id), false) END) THEN
    INSERT INTO cognition_private.withheld_words (scope_id, user_id, turn_id, unread)
    SELECT p_scope_id, p_user_id, i.id, true FROM cognition_private.forget_items_v1(v_scope, p_origin_turn_ids) i
     WHERE i.kind = 'TURN' AND i.rank = 4 AND NOT EXISTS (SELECT 1 FROM cognition_private.forget_examined e WHERE e.scope_id = p_scope_id AND e.kind = 'TURN' AND e.item_id = i.id);
  END IF;
  UPDATE cognition_private.forget_scopes f SET named_at = pg_catalog.clock_timestamp(),
         origin_turn_ids = CASE WHEN f.state = 'CONFIRMED' THEN f.origin_turn_ids ELSE p_origin_turn_ids END,
         unread_session_ids = ARRAY(SELECT DISTINCT t.session_id FROM cognition_private.withheld_words w JOIN public.conversation_turns t ON t.id = w.turn_id WHERE w.scope_id = p_scope_id AND w.unread),
         found = EXISTS (SELECT 1 FROM cognition_private.forget_examined e WHERE e.scope_id = p_scope_id AND e.named)
              OR EXISTS (SELECT 1 FROM cognition_private.withheld_words w JOIN public.conversation_turns t ON t.id = w.turn_id JOIN public.conversation_turns r ON r.id = f.request_turn_id
                          WHERE w.scope_id = p_scope_id AND NOT w.unread AND t.created_at < r.created_at
                            AND NOT EXISTS (SELECT 1 FROM cognition_private.forget_examined e WHERE e.scope_id = p_scope_id AND e.kind = 'TURN' AND e.item_id = w.turn_id AND e.whole))
   WHERE f.id = p_scope_id;
  DELETE FROM cognition_private.forget_examined e WHERE e.scope_id = p_scope_id AND e.kind = 'TURN';
  RETURN 'NAMED';
END$$;

-- Confirmed and named, whichever came last, part by part: what she named is deleted as any forgotten item is. The messages a fact came from are the
-- scope's own from here on, so what is withheld of them is what was found in them (whole only where nothing was: 0297). Once: what is deleted is not
-- there to delete.
CREATE FUNCTION cognition_private.forget_named_items_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_named uuid[];
  v_ids uuid[];
  v_kind text;
  v_id uuid;
  v_outcome text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM cognition_private.forget_examined e JOIN cognition_private.forget_scopes f ON f.id = e.scope_id WHERE e.scope_id = NEW.id AND e.named AND f.state = 'CONFIRMED') THEN RETURN NULL; END IF;
  PERFORM cognition_private.begin_person_deletion_v1(NEW.user_id);
  UPDATE cognition_private.living_contexts c SET name = NULL, description = NULL
   WHERE c.user_id = NEW.user_id AND c.name IS NOT NULL AND c.updated_at <= NEW.confirmed_at AND c.id IN (SELECT e.item_id FROM cognition_private.forget_examined e WHERE e.scope_id = NEW.id AND e.kind = 'CONTEXT' AND e.named);
  PERFORM cognition_private.end_initiative_v1(i.id, 'WITHDRAWN', 'SOURCE_LOST') FROM cognition_private.initiatives i
   WHERE i.user_id = NEW.user_id AND i.state IN ('WAITING', 'CLAIMED', 'LAPSED') AND i.id IN (SELECT e.item_id FROM cognition_private.forget_examined e WHERE e.scope_id = NEW.id AND e.kind = 'INITIATIVE' AND e.named);
  FOREACH v_kind IN ARRAY ARRAY['MEMORY', 'READING'] LOOP
    v_named := ARRAY(SELECT e.item_id FROM cognition_private.forget_examined e WHERE e.scope_id = NEW.id AND e.kind = v_kind AND e.named);
    CONTINUE WHEN cardinality(v_named) = 0;
    IF v_kind = 'MEMORY' THEN
      v_ids := ARRAY(SELECT m.id FROM public.memories m
                      WHERE m.user_id = NEW.user_id AND m.status IN ('ACTIVE', 'DISABLED')
                        -- a fact reworded since it was named is the same fact
                        AND m.id = ANY (cognition_private.memory_chains_v1(NEW.user_id, v_named)) ORDER BY m.id FOR UPDATE);
      CONTINUE WHEN cardinality(v_ids) = 0;
      UPDATE cognition_private.forget_scopes f
         SET origin_turn_ids = ARRAY(SELECT DISTINCT x FROM unnest(f.origin_turn_ids || cognition_private.memory_origin_turns_v1(NEW.user_id, v_ids)) x) WHERE f.id = NEW.id;
      FOREACH v_id IN ARRAY v_ids LOOP
        PERFORM public.server_mark_memory_deleted_v1(NEW.user_id, v_id);
      END LOOP;
    ELSE
      v_ids := ARRAY(SELECT h.id FROM public.hypotheses h WHERE h.user_id = NEW.user_id AND h.id = ANY (v_named) AND NOT cognition_private.subject_barred_v1(NEW.user_id, 'READING', h.id) ORDER BY h.id);
      CONTINUE WHEN cardinality(v_ids) = 0;
    END IF;
    FOR v_at IN 1 .. cardinality(v_ids) BY 500 LOOP
      SELECT s.outcome INTO v_outcome FROM public.server_suppress_cognitive_subjects_v1(NEW.user_id, pg_catalog.gen_random_uuid(), v_kind, v_ids[v_at : v_at + 499]) s;
      -- As every forgetting (0249): never a deletion without its bar.
      IF v_outcome IS NULL OR v_outcome NOT IN ('SUPPRESSED', 'NOTHING_TO_SUPPRESS') THEN
        RAISE EXCEPTION 'COGNITION_PERSON_DELETION_NOT_BOUND' USING ERRCODE = '55000', DETAIL = coalesce(v_outcome, 'NO_OUTCOME');
      END IF;
    END LOOP;
  END LOOP;
  RETURN NULL;
END$$;
CREATE CONSTRAINT TRIGGER forget_scopes_forget_named_items AFTER UPDATE OF state, parts ON cognition_private.forget_scopes DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW WHEN (NEW.state = 'CONFIRMED') EXECUTE FUNCTION cognition_private.forget_named_items_v1();

-- The yes to a question no stored fact stood behind now deletes too: the person's lock first, as for every other forgetting (0249).
SELECT pg_temp.isr01_0310_edit(p.oid::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$IF p_outcome = 'FORGOTTEN' THEN PERFORM cognition_private.begin_person_deletion_v1(p_user_id); END IF;$e$,
    'to', $e$IF p_outcome = 'FORGOTTEN' OR (p_outcome = 'TARGET_NOT_FOUND' AND p_answers_command_id IS NOT NULL) THEN PERFORM cognition_private.begin_person_deletion_v1(p_user_id); END IF;$e$)))
  FROM pg_catalog.pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = 'server_finalize_memory_control_turn_core_v2';

-- The request was about an understanding (the reply pointed at it): like the fact a question names, it goes with the yes. What it rests on is for her
-- to read. Called right after the question was opened.
CREATE FUNCTION public.server_point_forgetting_v1(p_user_id uuid, p_source_turn_id uuid, p_reading_id uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF p_user_id IS NULL OR p_source_turn_id IS NULL OR p_reading_id IS NULL THEN RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  INSERT INTO cognition_private.forget_examined (scope_id, user_id, kind, item_id, read_at, named)
  SELECT f.id, f.user_id, 'READING', h.id, pg_catalog.clock_timestamp(), true FROM cognition_private.forget_scopes f JOIN public.hypotheses h ON h.id = p_reading_id AND h.user_id = f.user_id
   WHERE f.user_id = p_user_id AND f.request_turn_id = p_source_turn_id AND f.state = 'REQUESTED' AND f.named_at IS NULL
  ON CONFLICT (scope_id, kind, item_id) DO UPDATE SET read_at = EXCLUDED.read_at, named = true;
  RETURN FOUND;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. WHAT THE PERSON IS TOLD
-- ---------------------------------------------------------------------------------------------------------------------
-- How the forgetting this question asked about stands: FOUND, NOT_FOUND (everything was read), or UNFINISHED.
CREATE FUNCTION public.server_forgetting_state_v1(p_user_id uuid, p_command_id uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT coalesce((SELECT CASE WHEN f.named_at IS NULL THEN 'UNFINISHED' WHEN f.found IS FALSE THEN 'NOT_FOUND' ELSE 'FOUND' END
                     FROM cognition_private.forget_scopes f WHERE f.id = cognition_private.forget_scope_of_v1(p_user_id, p_command_id) AND f.user_id = p_user_id AND f.state <> 'DECLINED'), 'UNFINISHED')
$$;
-- For the server alone: what rests unfinished is taken up again now.
CREATE FUNCTION public.server_resume_forgetting_v1(p_user_id uuid) RETURNS integer
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$ SELECT cognition_private.resume_forgetting_v1(p_user_id) $$;

SELECT pg_temp.isr01_0310_edit('public.server_reply_continuity_v1(uuid,uuid,text)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', 'IF v_since IS NOT NULL AND cognition_private.knowledge_usable_for_v1(p_user_id) THEN',
    'to', 'IF (v_since IS NOT NULL OR EXISTS (SELECT 1 FROM cognition_private.forgetting_news_v1(p_user_id))) AND cognition_private.knowledge_usable_for_v1(p_user_id) THEN /* ISR-01 (0310) */'),
  jsonb_build_object('from', $e$CASE WHEN c.outcome = 'FORGOTTEN' OR EXISTS (SELECT 1 FROM cognition_private.forget_scopes g WHERE g.confirm_turn_id = c.source_turn_id AND g.state = 'CONFIRMED') THEN 'FORGOTTEN' ELSE 'NOT_DONE' END$e$,
    'to', $e$CASE WHEN c.outcome = 'FORGOTTEN' THEN 'FORGOTTEN' ELSE coalesce((SELECT CASE WHEN g.named_at IS NOT NULL AND g.found IS NOT FALSE THEN 'FORGOTTEN' WHEN g.named_at IS NOT NULL OR g.paused_at IS NOT NULL THEN 'NOT_FORGOTTEN' ELSE 'NOT_DONE' END
                 FROM cognition_private.forget_scopes g WHERE g.confirm_turn_id = c.source_turn_id AND g.state = 'CONFIRMED' LIMIT 1), 'NOT_DONE') END$e$),
  jsonb_build_object('from', $e$SELECT 'FORGOTTEN', NULL, b.created_at FROM public.background_memory_commands b$e$,
    'to', $e$SELECT n.outcome, NULL, n.at FROM cognition_private.forgetting_news_v1(p_user_id) n
       WHERE NOT EXISTS (SELECT 1 FROM public.memory_control_commands c WHERE c.source_turn_id = n.confirm_turn_id AND c.session_id = p_session_id AND c.created_at > v_since)
      UNION ALL
      SELECT 'FORGOTTEN', NULL, b.created_at FROM public.background_memory_commands b$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. WHO MAY CALL
-- ---------------------------------------------------------------------------------------------------------------------
ALTER TABLE cognition_private.forget_examined OWNER TO postgres;
ALTER TABLE cognition_private.forget_examined ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON cognition_private.forget_examined FROM PUBLIC, anon, authenticated, service_role;
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT p.oid::regprocedure::text AS f, n.nspname AS s FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
            WHERE (n.nspname = 'cognition_private' AND p.proname IN ('memories_of_found_words_v1', 'forget_named_items_v1', 'resume_forgetting_v1', 'forget_held_v1', 'forgetting_being_found_v1',
                     'initiative_held_v1', 'forget_items_v1', 'forgetting_news_v1'))
               OR (n.nspname = 'public' AND p.proname IN ('server_name_forgotten_words_v1', 'server_point_forgetting_v1', 'server_forgetting_state_v1', 'server_resume_forgetting_v1')) LOOP
    EXECUTE pg_catalog.format('ALTER FUNCTION %s OWNER TO postgres', r.f);
    EXECUTE pg_catalog.format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role', r.f);
    IF r.s = 'public' THEN EXECUTE pg_catalog.format('GRANT EXECUTE ON FUNCTION %s TO service_role', r.f); END IF;
  END LOOP;
END$$;

NOTIFY pgrst, 'reload schema';
