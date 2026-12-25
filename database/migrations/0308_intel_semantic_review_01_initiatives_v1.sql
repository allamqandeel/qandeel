-- 0308 - ISR-01 ARC 2 / Stage 6B (contract v1.1, sections 3.2, 3.3, 3.7, 3.9, 3.10; CA-S6B-01, -03, -06): what ANDEEL means to come back to
--        the person about, by itself.
--
-- WHY. ANDEEL could only answer. Luna, thinking back over a conversation (Reflect), may now also keep that she wants to come to them about
-- something, and when; this migration gives that intention a place where it survives a restart, can be changed or let go by her, and is
-- withdrawn the moment anything it rests on may no longer be used.
--
-- WHAT THIS ADDS.
--   1. cognition_private.initiatives: one row per intention, in her words, with what it rests on, its first and last moment IN THE PERSON'S
--      OWN DAYS AND HOURS, and its state. No kind, no importance, no confidence, no required event: whether a reason is good enough is hers.
--   2. The person's last known time zone, beside their other operational row, and the moment they CHOSE whether ANDEEL may begin. The
--      starting value of the existing control was never a choice, and is not taken for one (3.9).
--   3. Reflect hands over what she forms, changes and lets go in its one existing answer (no request is added), and is shown a waiting
--      intention when its conversation concerns it, or once when its time went by without its being said (3.10).
--   4. Withdrawal: a forgetting, a deletion, a withheld or barred source, the end of consent, or the control turned Off takes the whole
--      intention away in the same transaction, and its words with it - also while a worker holds it, and with the notice of one already said.
-- NOT CHANGED: what is learned, how it is learned, and every reader of it. Turning the control Off changes no memory and no understanding.
-- The look at the moment and the opening message are 0309.

CREATE FUNCTION pg_temp.isr01_0308_edit(p_function regprocedure, p_edits jsonb) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.replace(pg_catalog.pg_get_functiondef(p_function), E'\r', '');
  v_n integer;
  e jsonb;
BEGIN
  FOR e IN SELECT x FROM pg_catalog.jsonb_array_elements(p_edits) x LOOP
    v_n := (length(v_def) - length(replace(v_def, e ->> 'from', ''))) / length(e ->> 'from');
    IF v_n <> 1 THEN RAISE EXCEPTION 'ISR01_0308 % anchor found % times: %', p_function, v_n, left(e ->> 'from', 80); END IF;
    v_def := replace(v_def, e ->> 'from', e ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. WHAT IS STORED
-- ---------------------------------------------------------------------------------------------------------------------
ALTER TABLE cognition_private.unified_people ADD COLUMN time_zone text CHECK (pg_catalog.char_length(time_zone) BETWEEN 1 AND 64);
ALTER TABLE public.activity_preferences ADD COLUMN proactive_chosen_at timestamptz;
COMMENT ON COLUMN public.activity_preferences.proactive_chosen_at IS 'When the person chose whether ANDEEL may begin a conversation. NULL: never asked or never answered; the value of "proactive" is then only a starting value and no permission.';

CREATE TABLE cognition_private.initiatives (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  -- Luna's own reason, for her alone. Gone when the intention ends, and gone from every one of the person's at any forgetting (as 0299 takes
  -- the descriptions of their contexts): it could tell what was forgotten without naming it. What it rests on then speaks for it.
  about text CHECK (pg_catalog.char_length(about) BETWEEN 1 AND 2000),
  memory_ids uuid[] NOT NULL DEFAULT '{}',
  reading_ids uuid[] NOT NULL DEFAULT '{}',
  unit_ids uuid[] NOT NULL DEFAULT '{}',
  context_ids uuid[] NOT NULL DEFAULT '{}',
  -- What she wrote, on the person's own clock, and the instants it means in the zone they are in now.
  from_local timestamp NOT NULL,
  until_local timestamp NOT NULL CHECK (until_local >= from_local),
  from_at timestamptz NOT NULL,
  until_at timestamptz NOT NULL,
  state text NOT NULL DEFAULT 'WAITING' CHECK (state IN ('WAITING', 'CLAIMED', 'SPOKEN', 'LET_GO', 'LAPSED', 'WITHDRAWN')),
  -- When engineering next has a reason to touch it: its first moment, or the end of what holds it back.
  next_at timestamptz NOT NULL,
  held_by text,
  held jsonb NOT NULL DEFAULT '{}'::jsonb,
  attempt integer NOT NULL DEFAULT 0,
  lease_until timestamptz,
  mark jsonb,
  looks timestamptz[] NOT NULL DEFAULT '{}',
  failures integer NOT NULL DEFAULT 0,
  -- One opening per intention, whatever happens.
  turn_id uuid UNIQUE REFERENCES public.conversation_turns(id) ON DELETE SET NULL,
  activity text CHECK (activity IN ('PUBLISHED', 'WITHDRAWN')),
  ended_why text,
  formed_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
  ended_at timestamptz,
  CONSTRAINT cognition_initiatives_ended CHECK ((state IN ('WAITING', 'CLAIMED')) = (ended_at IS NULL)),
  CONSTRAINT cognition_initiatives_words CHECK (state IN ('WAITING', 'CLAIMED', 'LAPSED') OR about IS NULL),
  CONSTRAINT cognition_initiatives_claim CHECK (state <> 'CLAIMED' OR (lease_until IS NOT NULL AND mark IS NOT NULL))
);
-- What is due is found by its moment, never by reading a person's conversations.
CREATE INDEX cognition_initiatives_due_idx ON cognition_private.initiatives (next_at) WHERE state IN ('WAITING', 'CLAIMED');
CREATE INDEX cognition_initiatives_person_idx ON cognition_private.initiatives (user_id, state);
ALTER TABLE cognition_private.initiatives OWNER TO postgres;
ALTER TABLE cognition_private.initiatives ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON cognition_private.initiatives FROM PUBLIC, anon, authenticated, service_role;
INSERT INTO account_erasure_private.coverage_registry (relation, coverage) VALUES ('cognition_private.initiatives', 'ACCOUNT_CASCADE');

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. THE PERSON'S CLOCK AND THEIR CHOICE
-- ---------------------------------------------------------------------------------------------------------------------
-- The zone of their last message; else of the device they last used; else unknown.
CREATE FUNCTION cognition_private.person_zone_v1(p_user_id uuid) RETURNS text
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT coalesce((SELECT u.time_zone FROM cognition_private.unified_people u WHERE u.user_id = p_user_id),
                  (SELECT d.time_zone FROM public.push_devices d WHERE d.user_id = p_user_id AND d.status = 'ACTIVE' ORDER BY d.last_synced_at DESC, d.id LIMIT 1))
$$;

-- 'YYYY-MM-DD' or 'YYYY-MM-DDTHH:MM' as the person's own clock shows it; a day alone means that day, from its start or to its end. NULL: not readable.
CREATE FUNCTION cognition_private.local_moment_v1(p_text text, p_end boolean) RETURNS timestamp
LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
BEGIN
  IF p_text ~ '^\d{4}-\d{2}-\d{2}$' THEN RETURN p_text::date::timestamp + CASE WHEN p_end THEN interval '23 hours 59 minutes' ELSE interval '0' END; END IF;
  IF p_text ~ '^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}$' THEN RETURN pg_catalog.replace(p_text, 'T', ' ')::timestamp; END IF;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN RETURN NULL;
END$$;

-- NULL: not chosen yet. 'ALLOW' and 'REDUCE' are both permission; "less" is told to Luna as their wish, and no number stands in for it.
CREATE FUNCTION cognition_private.initiative_choice_v1(p_user_id uuid) RETURNS text
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT p.proactive FROM public.activity_preferences p WHERE p.user_id = p_user_id AND p.proactive_chosen_at IS NOT NULL
$$;
CREATE FUNCTION cognition_private.initiative_permitted_v1(p_user_id uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT coalesce(cognition_private.initiative_choice_v1(p_user_id) IN ('ALLOW', 'REDUCE'), false) AND cognition_private.person_zone_v1(p_user_id) IS NOT NULL
$$;

-- With each message of theirs. What waits keeps the day and hour she meant, on the clock they live by now.
CREATE FUNCTION public.server_note_time_zone_v1(p_user_id uuid, p_time_zone text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF p_user_id IS NULL OR p_time_zone IS NULL OR pg_catalog.char_length(p_time_zone) NOT BETWEEN 1 AND 64 THEN RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  BEGIN
    PERFORM pg_catalog.clock_timestamp() AT TIME ZONE p_time_zone;
  EXCEPTION WHEN invalid_parameter_value THEN RETURN false;
  END;
  UPDATE cognition_private.unified_people u SET time_zone = p_time_zone WHERE u.user_id = p_user_id AND u.time_zone IS DISTINCT FROM p_time_zone;
  IF NOT FOUND THEN RETURN false; END IF;
  UPDATE cognition_private.initiatives i SET from_at = i.from_local AT TIME ZONE p_time_zone, until_at = i.until_local AT TIME ZONE p_time_zone, next_at = i.from_local AT TIME ZONE p_time_zone
   WHERE i.user_id = p_user_id AND i.state = 'WAITING';
  RETURN true;
END$$;

-- The one question's answer, and the control's: the same recorded choice. "Not now" is a choice too, and is not asked again by itself.
CREATE FUNCTION activity_private.set_own_proactive_choice_v1(p_choice text) RETURNS TABLE (outcome text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_user uuid := (SELECT auth.uid());
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'an authenticated caller is required' USING ERRCODE = '42501'; END IF;
  IF p_choice IS NULL OR p_choice NOT IN ('ALLOW', 'REDUCE', 'OFF') THEN RAISE EXCEPTION 'ACTIVITY_PREFERENCES_INVALID' USING ERRCODE = '22023'; END IF;
  INSERT INTO public.activity_preferences AS p (user_id, proactive, proactive_chosen_at) VALUES (v_user, p_choice, CURRENT_TIMESTAMP)
  ON CONFLICT (user_id) DO UPDATE SET proactive = EXCLUDED.proactive, proactive_chosen_at = EXCLUDED.proactive_chosen_at, updated_at = CURRENT_TIMESTAMP;
  RETURN QUERY SELECT 'SAVED'::text;
END$$;
CREATE FUNCTION public.set_own_proactive_choice_v1(p_choice text) RETURNS TABLE (outcome text)
LANGUAGE sql SET search_path = '' AS $$ SELECT c.outcome FROM activity_private.set_own_proactive_choice_v1(p_choice) c $$;

-- The page that saves every setting at once: only a value they CHANGED is a choice. Someone who changed another setting has not chosen.
SELECT pg_temp.isr01_0308_edit('activity_private.set_own_activity_preferences_v1(text,boolean,boolean,boolean,boolean,boolean,boolean,integer,integer,text,text,text,text,text,text,text,text)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$lock_reminders, lock_account, lock_security, updated_at)
    VALUES$e$, 'to', $e$lock_reminders, lock_account, lock_security, proactive_chosen_at, updated_at)
    VALUES$e$),
  jsonb_build_object('from', $e$      p_lock_security, CURRENT_TIMESTAMP)$e$, 'to', $e$      p_lock_security, CASE WHEN p_proactive <> 'ALLOW' THEN CURRENT_TIMESTAMP END, CURRENT_TIMESTAMP)$e$),
  jsonb_build_object('from', $e$ON CONFLICT (user_id) DO UPDATE SET proactive = EXCLUDED.proactive,$e$, 'to',
    $e$ON CONFLICT (user_id) DO UPDATE SET proactive = EXCLUDED.proactive,
      proactive_chosen_at = CASE WHEN p.proactive IS DISTINCT FROM EXCLUDED.proactive THEN CURRENT_TIMESTAMP ELSE p.proactive_chosen_at END, /* ISR-01 (0308) */$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. WHAT AN INTENTION RESTS ON, AND ITS END
-- ---------------------------------------------------------------------------------------------------------------------
-- A Memory that was corrected is the one that says it now.
CREATE FUNCTION cognition_private.memories_now_v1(p_user_id uuid, p_ids uuid[]) RETURNS uuid[]
LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH RECURSIVE says(id) AS (
    SELECT i FROM unnest(p_ids) i
    UNION
    SELECT n.id FROM says s CROSS JOIN LATERAL (
      SELECT m.id FROM public.memories m WHERE m.user_id = p_user_id AND m.supersedes_memory_id = s.id
      UNION ALL SELECT d.primary_memory_id FROM public.memory_equivalence_dispositions d WHERE d.user_id = p_user_id AND d.memory_id = s.id AND d.primary_memory_id IS NOT NULL) n)
  SELECT coalesce(array_agg(m.id ORDER BY m.id), '{}') FROM says s JOIN public.memories m ON m.id = s.id AND m.user_id = p_user_id AND m.status <> 'SUPERSEDED'
$$;

-- Everything it rests on is there and may still be used. ONE that is not - forgotten, deleted, withheld, barred, said while analysis was not
-- permitted - is enough (CA-S6B-03). A correction or an end is no such thing: whether the reason still stands is Luna's to say.
-- While the words of a forgetting are not found yet, a whole conversation counts as withheld (0297): nothing of the person is claimed or
-- reflected on in that time, and which of its words are gone is asked once they are named.
CREATE FUNCTION cognition_private.initiative_sources_stand_v1(p_user_id uuid, p_memory_ids uuid[], p_reading_ids uuid[], p_unit_ids uuid[]) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH bar AS MATERIALIZED (SELECT b.kind, b.id FROM cognition_private.barred_set_v1(p_user_id) b),
  gone AS MATERIALIZED (SELECT w AS id FROM unnest(cognition_private.withheld_memories_v1(p_user_id)) w
                        UNION SELECT c FROM unnest(cognition_private.memory_deletion_closure_v1(p_user_id, ARRAY(SELECT bar.id FROM bar WHERE bar.kind = 'MEMORY'))) c)
  SELECT NOT EXISTS (SELECT 1 FROM unnest(cognition_private.memory_chains_v1(p_user_id, p_memory_ids) || p_memory_ids) i(id) LEFT JOIN public.memories m ON m.id = i.id AND m.user_id = p_user_id
                      WHERE m.id IS NULL OR m.status = 'DELETED' OR EXISTS (SELECT 1 FROM gone WHERE gone.id = i.id))
     AND NOT EXISTS (SELECT 1 FROM unnest(p_reading_ids) i(id) LEFT JOIN public.hypotheses h ON h.id = i.id AND h.user_id = p_user_id
                      WHERE h.id IS NULL OR EXISTS (SELECT 1 FROM bar WHERE bar.kind = 'READING' AND bar.id = i.id) OR cognition_private.reading_withheld_v1(p_user_id, i.id))
     AND NOT EXISTS (SELECT 1 FROM unnest(p_unit_ids) i(id) LEFT JOIN public.conversation_units u ON u.id = i.id AND u.user_id = p_user_id
                      WHERE u.id IS NULL OR EXISTS (SELECT 1 FROM bar WHERE (bar.kind = 'UNIT' AND bar.id = u.id) OR (bar.kind = 'SESSION' AND bar.id = u.session_id))
                         OR EXISTS (SELECT 1 FROM cognition_private.evidence_epochs e WHERE e.evidence_id = u.source_turn_id AND NOT e.analysis_permitted)
                         OR (cognition_private.unit_withheld_v1(p_user_id, u.id)
                             AND NOT EXISTS (SELECT 1 FROM cognition_private.forget_scopes f WHERE f.user_id = p_user_id AND f.state = 'CONFIRMED' AND f.named_at IS NULL)))
$$;

-- The end of one, whatever the reason: its words go with it. An opening that was said keeps what it rested on, so that its notice can still
-- be taken back, and so that a second one about the same matter can be recognised.
CREATE FUNCTION cognition_private.end_initiative_v1(p_id uuid, p_state text, p_why text) RETURNS void
LANGUAGE sql SET search_path = '' AS $$
  UPDATE cognition_private.initiatives i
     SET state = p_state, ended_why = p_why, ended_at = coalesce(i.ended_at, pg_catalog.clock_timestamp()), lease_until = NULL, mark = NULL, attempt = i.attempt + 1,
         about = CASE WHEN p_state = 'LAPSED' THEN i.about END,
         memory_ids = CASE WHEN p_state IN ('SPOKEN', 'LAPSED') THEN i.memory_ids ELSE '{}' END, reading_ids = CASE WHEN p_state IN ('SPOKEN', 'LAPSED') THEN i.reading_ids ELSE '{}' END,
         unit_ids = CASE WHEN p_state IN ('SPOKEN', 'LAPSED') THEN i.unit_ids ELSE '{}' END, context_ids = CASE WHEN p_state IN ('SPOKEN', 'LAPSED') THEN i.context_ids ELSE '{}' END
   WHERE i.id = p_id
$$;

-- What a person's intentions lose when something of theirs may no longer be used. Its worker, if one holds it, finds its claim gone.
CREATE FUNCTION cognition_private.withdraw_initiatives_v1(p_user_id uuid, p_why text, p_all boolean) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  r record;
  v_n integer := 0;
BEGIN
  FOR r IN SELECT i.* FROM cognition_private.initiatives i WHERE i.user_id = p_user_id AND (i.state IN ('WAITING', 'CLAIMED', 'LAPSED') OR i.activity = 'PUBLISHED') ORDER BY i.id FOR UPDATE LOOP
    CONTINUE WHEN NOT p_all AND cognition_private.initiative_sources_stand_v1(p_user_id, r.memory_ids, r.reading_ids, r.unit_ids);
    IF r.state = 'SPOKEN' THEN
      -- What was said is part of the conversation, and is forgotten or deleted there like any message. Its notice is taken back.
      IF p_why <> 'TURNED_OFF' THEN
        UPDATE cognition_private.initiatives i SET activity = 'WITHDRAWN', memory_ids = '{}', reading_ids = '{}', unit_ids = '{}', context_ids = '{}' WHERE i.id = r.id;
        PERFORM public.server_withdraw_activity_source_v1(p_user_id, 'initiative:' || r.id::text);
        v_n := v_n + 1;
      END IF;
    ELSE
      PERFORM cognition_private.end_initiative_v1(r.id, 'WITHDRAWN', p_why);
      v_n := v_n + 1;
    END IF;
  END LOOP;
  RETURN v_n;
END$$;

-- A forgetting or a deletion (0299's own two triggers): her words about anything of theirs go, and every intention that rested on it.
SELECT pg_temp.isr01_0308_edit('cognition_private.erase_derived_words_v1(uuid,uuid)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$  UPDATE cognition_private.reflections r SET topics = NULL WHERE r.user_id = p_user_id AND r.topics IS NOT NULL;$e$,
    'to', $e$  UPDATE cognition_private.reflections r SET topics = NULL WHERE r.user_id = p_user_id AND r.topics IS NOT NULL;
  -- ISR-01 (0308)
  UPDATE cognition_private.initiatives i SET about = NULL WHERE i.user_id = p_user_id AND i.about IS NOT NULL;
  PERFORM cognition_private.withdraw_initiatives_v1(p_user_id, 'SOURCE_LOST', false);$e$)));

CREATE FUNCTION cognition_private.withdraw_initiatives_trigger_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM cognition_private.withdraw_initiatives_v1(NEW.user_id, TG_ARGV[0], TG_ARGV[1]::boolean);
  RETURN NULL;
END$$;
-- Once the forgotten words are found; at the end of that transaction, when they are all recorded.
CREATE CONSTRAINT TRIGGER forget_scopes_withdraw_initiatives AFTER UPDATE OF named_at ON cognition_private.forget_scopes DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW WHEN (NEW.named_at IS NOT NULL AND OLD.named_at IS NULL AND NEW.state = 'CONFIRMED') EXECUTE FUNCTION cognition_private.withdraw_initiatives_trigger_v1('SOURCE_LOST', 'false');
CREATE TRIGGER consent_heads_withdraw_initiatives AFTER UPDATE ON cognition_private.consent_heads
  FOR EACH ROW WHEN (NEW.consent_state = 'WITHDRAWN' AND OLD.consent_state IS DISTINCT FROM 'WITHDRAWN') EXECUTE FUNCTION cognition_private.withdraw_initiatives_trigger_v1('CONSENT_ENDED', 'true');
CREATE TRIGGER activity_preferences_withdraw_initiatives AFTER INSERT OR UPDATE OF proactive ON public.activity_preferences
  FOR EACH ROW WHEN (NEW.proactive = 'OFF') EXECUTE FUNCTION cognition_private.withdraw_initiatives_trigger_v1('TURNED_OFF', 'true');

-- Any other change of the controls may free what quiet hours or a pause held: it is looked for again at its own moment.
CREATE FUNCTION cognition_private.recall_held_initiatives_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  UPDATE cognition_private.initiatives i SET next_at = i.from_at WHERE i.user_id = NEW.user_id AND i.state = 'WAITING' AND i.next_at > i.from_at;
  RETURN NULL;
END$$;
CREATE TRIGGER activity_preferences_recall_initiatives AFTER UPDATE ON public.activity_preferences
  FOR EACH ROW WHEN (NEW.proactive <> 'OFF') EXECUTE FUNCTION cognition_private.recall_held_initiatives_v1();

-- The consent erasure takes the rows (0289's step); a deleted conversation or item was withdrawn above.
SELECT pg_temp.isr01_0308_edit('cognition_private.erase_knowledge_organization_v1(cognition_private.erasure_runs)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$  DELETE FROM cognition_private.living_contexts c WHERE c.user_id = p_run.user_id AND p_run.origin = 'CONSENT_ERASURE';$e$,
    'to', $e$  -- ISR-01 (0308): what ANDEEL meant to come back to.
  DELETE FROM cognition_private.initiatives i WHERE i.user_id = p_run.user_id AND p_run.origin = 'CONSENT_ERASURE';
  GET DIAGNOSTICS v_m = ROW_COUNT;
  v_n := v_n + v_m;
  DELETE FROM cognition_private.living_contexts c WHERE c.user_id = p_run.user_id AND p_run.origin = 'CONSENT_ERASURE';$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. FORMING, CHANGING, LETTING GO (inside the reflection's own commit)
-- ---------------------------------------------------------------------------------------------------------------------
-- p_come_back: {form: [{id, about, from, until, memoryIds, readingIds, unitIds, contextIds}], change: [{id, about?, from?, until?, memoryIds, ...}],
--               letGo: [id], seen: [id]}. An entry that is not readable, is over, or rests on nothing that stands costs only itself.
CREATE FUNCTION cognition_private.apply_come_back_v1(p_user_id uuid, p_come_back jsonb) RETURNS void
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_zone text := cognition_private.person_zone_v1(p_user_id);
  v_now timestamptz := pg_catalog.clock_timestamp();
  e jsonb;
  v_ids jsonb;
  v_from timestamp;
  v_until timestamp;
  v_held cognition_private.initiatives;
  v_memory uuid[]; v_reading uuid[]; v_unit uuid[]; v_context uuid[];
BEGIN
  IF jsonb_typeof(p_come_back) IS DISTINCT FROM 'object' OR NOT cognition_private.initiative_permitted_v1(p_user_id) THEN RETURN; END IF;
  FOR e IN SELECT x FROM jsonb_array_elements(p_come_back -> 'letGo') x LOOP
    PERFORM cognition_private.end_initiative_v1(i.id, 'LET_GO', 'IN_REFLECTION') FROM cognition_private.initiatives i
      WHERE i.id = (e #>> '{}')::uuid AND i.user_id = p_user_id AND i.state IN ('WAITING', 'CLAIMED');
  END LOOP;
  FOR e IN SELECT x || '{"new": true}' FROM jsonb_array_elements(p_come_back -> 'form') x UNION ALL SELECT x || '{"new": false}' FROM jsonb_array_elements(p_come_back -> 'change') x LOOP
    v_held := NULL;
    IF NOT (e ->> 'new')::boolean THEN
      SELECT * INTO v_held FROM cognition_private.initiatives i WHERE i.id = (e ->> 'id')::uuid AND i.user_id = p_user_id AND i.state IN ('WAITING', 'CLAIMED') FOR UPDATE;
      CONTINUE WHEN NOT FOUND;
    END IF;
    v_from := CASE WHEN (e ->> 'from') IS NULL THEN v_held.from_local ELSE cognition_private.local_moment_v1(e ->> 'from', false) END;
    v_until := CASE WHEN (e ->> 'until') IS NULL THEN v_held.until_local ELSE cognition_private.local_moment_v1(e ->> 'until', true) END;
    CONTINUE WHEN v_from IS NULL OR v_until IS NULL OR v_until < v_from OR v_until AT TIME ZONE v_zone <= v_now;
    -- What a context was written from is part of what the intention rests on: she read it there.
    v_context := ARRAY(SELECT c.id FROM cognition_private.living_contexts c WHERE c.user_id = p_user_id AND c.id IN (SELECT (i #>> '{}')::uuid FROM jsonb_array_elements(e -> 'contextIds') i));
    v_memory := ARRAY(SELECT DISTINCT m.id FROM public.memories m WHERE m.user_id = p_user_id AND (m.id IN (SELECT (i #>> '{}')::uuid FROM jsonb_array_elements(e -> 'memoryIds') i)
                        OR m.id IN (SELECT l.item_id FROM cognition_private.living_context_links l WHERE l.context_id = ANY (v_context) AND l.user_id = p_user_id AND l.kind = 'MEMORY')) ORDER BY m.id);
    v_reading := ARRAY(SELECT DISTINCT h.id FROM public.hypotheses h WHERE h.user_id = p_user_id AND (h.id IN (SELECT (i #>> '{}')::uuid FROM jsonb_array_elements(e -> 'readingIds') i)
                        OR h.id IN (SELECT l.item_id FROM cognition_private.living_context_links l WHERE l.context_id = ANY (v_context) AND l.user_id = p_user_id AND l.kind = 'READING')) ORDER BY h.id);
    v_unit := ARRAY(SELECT DISTINCT u.id FROM public.conversation_units u WHERE u.user_id = p_user_id AND u.source_role = 'USER' AND u.id IN (SELECT (i #>> '{}')::uuid FROM jsonb_array_elements(e -> 'unitIds') i) ORDER BY u.id);
    IF v_held.id IS NOT NULL THEN
      -- Her words may still carry what it came from: nothing it rested on is taken off it.
      v_memory := ARRAY(SELECT DISTINCT x FROM unnest(v_memory || v_held.memory_ids) x ORDER BY x); v_reading := ARRAY(SELECT DISTINCT x FROM unnest(v_reading || v_held.reading_ids) x ORDER BY x);
      v_unit := ARRAY(SELECT DISTINCT x FROM unnest(v_unit || v_held.unit_ids) x ORDER BY x); v_context := ARRAY(SELECT DISTINCT x FROM unnest(v_context || v_held.context_ids) x ORDER BY x);
    END IF;
    CONTINUE WHEN cardinality(v_memory) + cardinality(v_reading) + cardinality(v_unit) = 0 OR (v_held.id IS NULL AND (e ->> 'about') IS NULL)
               OR NOT cognition_private.initiative_sources_stand_v1(p_user_id, v_memory, v_reading, v_unit);
    IF v_held.id IS NULL THEN
      INSERT INTO cognition_private.initiatives (id, user_id, about, memory_ids, reading_ids, unit_ids, context_ids, from_local, until_local, from_at, until_at, next_at)
      VALUES ((e ->> 'id')::uuid, p_user_id, e ->> 'about', v_memory, v_reading, v_unit, v_context, v_from, v_until, v_from AT TIME ZONE v_zone, v_until AT TIME ZONE v_zone, v_from AT TIME ZONE v_zone);
    ELSE
      UPDATE cognition_private.initiatives i SET about = coalesce(e ->> 'about', i.about), memory_ids = v_memory, reading_ids = v_reading, unit_ids = v_unit, context_ids = v_context,
             from_local = v_from, until_local = v_until, from_at = v_from AT TIME ZONE v_zone, until_at = v_until AT TIME ZONE v_zone, next_at = v_from AT TIME ZONE v_zone,
             state = 'WAITING', lease_until = NULL, mark = NULL, attempt = i.attempt + 1, held_by = NULL
       WHERE i.id = v_held.id;
    END IF;
  END LOOP;
  -- What went by unsaid was before her once: it is over now, and its words go.
  UPDATE cognition_private.initiatives i SET about = NULL, memory_ids = '{}', reading_ids = '{}', unit_ids = '{}', context_ids = '{}', ended_why = 'SEEN'
   WHERE i.user_id = p_user_id AND i.state = 'LAPSED' AND i.id IN (SELECT (s #>> '{}')::uuid FROM jsonb_array_elements(p_come_back -> 'seen') s);
END$$;

-- Its last moment went by without its being said: kept, with what held it, until Luna has seen it once.
CREATE FUNCTION cognition_private.lapse_initiatives_v1(p_user_id uuid) RETURNS integer
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE v_n integer;
BEGIN
  SELECT count(cognition_private.end_initiative_v1(x.id, 'LAPSED', coalesce(x.held_by, 'NOT_LOOKED_AT'))) INTO v_n
    FROM (SELECT i.id, i.held_by FROM cognition_private.initiatives i WHERE (p_user_id IS NULL OR i.user_id = p_user_id) AND i.until_at <= CURRENT_TIMESTAMP AND i.next_at <= CURRENT_TIMESTAMP -- never later than its last moment: found by the same index
            AND (i.state = 'WAITING' OR (i.state = 'CLAIMED' AND i.lease_until <= CURRENT_TIMESTAMP))
           ORDER BY i.until_at LIMIT 200 FOR UPDATE SKIP LOCKED) x;
  RETURN v_n;
END$$;

-- What Reflect is given of them: whether she is asked at all, the person's wish if they asked for less, their clock, and the intentions THIS
-- conversation concerns (3.10): resting on what the request already carries, its replacement, a context it touches or this conversation; and
-- each that went by unsaid, once. No number of them is allowed or refused, and none is ranked.
CREATE FUNCTION cognition_private.reflection_come_back_v1(p_user_id uuid, p_session_id uuid, p_known uuid[], p_contexts uuid[]) RETURNS jsonb
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NOT cognition_private.initiative_permitted_v1(p_user_id) THEN RETURN NULL; END IF;
  PERFORM cognition_private.lapse_initiatives_v1(p_user_id);
  RETURN jsonb_build_object('now', to_char(pg_catalog.clock_timestamp() AT TIME ZONE cognition_private.person_zone_v1(p_user_id), 'YYYY-MM-DD"T"HH24:MI'), 'less', cognition_private.initiative_choice_v1(p_user_id) = 'REDUCE',
    'waiting', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'about', i.about, 'from', to_char(i.from_local, 'YYYY-MM-DD"T"HH24:MI'), 'until', to_char(i.until_local, 'YYYY-MM-DD"T"HH24:MI'),
                    'passed', i.state = 'LAPSED', 'memoryIds', n.ids, 'readingIds', i.reading_ids, 'contextIds', i.context_ids) ORDER BY i.from_local, i.id), '[]')
                  FROM cognition_private.initiatives i CROSS JOIN LATERAL (SELECT cognition_private.memories_now_v1(p_user_id, i.memory_ids) AS ids) n
                 WHERE i.user_id = p_user_id AND (i.state IN ('WAITING', 'CLAIMED') OR (i.state = 'LAPSED' AND i.ended_why <> 'SEEN'))
                   AND (i.state = 'LAPSED' OR n.ids && p_known OR i.context_ids && p_contexts
                        OR EXISTS (SELECT 1 FROM public.conversation_units u WHERE u.id = ANY (i.unit_ids) AND u.session_id = p_session_id)
                        OR EXISTS (SELECT 1 FROM public.hypotheses h CROSS JOIN LATERAL unnest(h.supporting_evidence_ids || h.contradicting_evidence_ids) v(e)
                                    WHERE h.id = ANY (i.reading_ids) AND h.user_id = p_user_id AND pg_catalog.replace(v.e, 'memory:', '') = ANY (p_known::text[])))
                   AND cognition_private.initiative_sources_stand_v1(p_user_id, i.memory_ids, i.reading_ids, i.unit_ids)));
END$$;

SELECT pg_temp.isr01_0308_edit('public.server_reflection_material_v1(uuid,integer,text[],integer)'::regprocedure, jsonb_build_array(
  -- 0308: what she knows and what waits stand on one clock, the person's own.
  jsonb_build_object('from', $e$'said', to_char(coalesce(p.last_stated_at, m.created_at) AT TIME ZONE 'UTC', 'YYYY-MM-DD')$e$,
    'to', $e$'said', to_char(coalesce(p.last_stated_at, m.created_at) AT TIME ZONE coalesce(cognition_private.person_zone_v1(v_row.user_id), 'UTC'), 'YYYY-MM-DD')$e$),
  jsonb_build_object('from', $e$    'note', (SELECT coalesce(jsonb_agg(n.sentence$e$,
    'to', $e$    'comeBack', cognition_private.reflection_come_back_v1(v_row.user_id, v_row.session_id, v_known, v_contexts), -- ISR-01 (0308)
    'note', (SELECT coalesce(jsonb_agg(n.sentence$e$)));
SELECT pg_temp.isr01_0308_edit('public.server_claim_reflection_v1(integer,integer,integer,integer,integer)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', $e$'said', to_char(t.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI')$e$,
    'to', $e$'said', to_char(t.created_at AT TIME ZONE coalesce(cognition_private.person_zone_v1(v_row.user_id), 'UTC'), 'YYYY-MM-DD"T"HH24:MI')$e$)));

-- The same commit, with one part more. The code before this one calls it without it, and nothing is formed.
SELECT pg_temp.isr01_0308_edit('public.server_complete_reflection_v1(uuid,integer,jsonb,jsonb,jsonb,jsonb,jsonb)'::regprocedure, jsonb_build_array(
  jsonb_build_object('from', 'p_note jsonb, p_topics jsonb)', 'to', 'p_note jsonb, p_topics jsonb, p_come_back jsonb DEFAULT NULL)'),
  jsonb_build_object('from', $e$  INSERT INTO cognition_private.learned_turns (turn_id, user_id, session_id) SELECT t, v_row.user_id$e$,
    'to', $e$  -- ISR-01 (0308): what she means to come back to, over what is now stored.
  PERFORM cognition_private.apply_come_back_v1(v_row.user_id, p_come_back);
  INSERT INTO cognition_private.learned_turns (turn_id, user_id, session_id) SELECT t, v_row.user_id$e$)));
DROP FUNCTION public.server_complete_reflection_v1(uuid, integer, jsonb, jsonb, jsonb, jsonb, jsonb);

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. WHO MAY CALL WHAT
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE f regprocedure;
BEGIN
  FOR f IN SELECT p.oid::regprocedure FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
            WHERE (n.nspname = 'cognition_private' AND p.proname IN ('person_zone_v1', 'local_moment_v1', 'initiative_choice_v1', 'initiative_permitted_v1', 'memories_now_v1', 'initiative_sources_stand_v1', 'end_initiative_v1',
                     'withdraw_initiatives_v1', 'withdraw_initiatives_trigger_v1', 'recall_held_initiatives_v1', 'apply_come_back_v1', 'lapse_initiatives_v1', 'reflection_come_back_v1'))
               OR (n.nspname = 'public' AND p.proname IN ('server_note_time_zone_v1', 'server_complete_reflection_v1', 'set_own_proactive_choice_v1'))
               OR (n.nspname = 'activity_private' AND p.proname = 'set_own_proactive_choice_v1') LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', f);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role', f);
    IF f::text LIKE '%server\_%' THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f); END IF;
    IF f::text LIKE '%set\_own\_%' THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f); END IF;
  END LOOP;
END$$;
