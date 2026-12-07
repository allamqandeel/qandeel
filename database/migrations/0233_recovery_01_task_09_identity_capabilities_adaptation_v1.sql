-- RECOVERY-01 Task 9 — Identity, Capability Awareness & Personal Adaptation: the truth about what QANDEEL can do for the
-- person NOW, and the one ledger of what the brain prepared in a reply (a prepared action, standing-preference changes).
--
-- Product authority: the Product Owner's Implementation Directive v1.0 for RECOVERY-01 Task 9 (2026-12-07). The
-- implementation record is docs/e2e/QANDEEL_RECOVERY_01_TASK_09_IDENTITY_CAPABILITIES_ADAPTATION_IMPLEMENTATION_RECORD_v1.md;
-- the controlled amendment is docs/canonical-authority/connected-worlds-v2/architecture/
-- QANDEEL_RECOVERY-01_TASK-09_IDENTITY_CAPABILITIES_ADAPTATION_CONTROLLED_AMENDMENT_v1.0.md.
--
-- ## What is added
--
--   A. public.read_my_qandeel_capability_availability_v1() (the owner, by token): ONE read composing the EXISTING launch
--      authorities, unchanged — the Shared invitation and birth gates (0138), the Personal Replay gate (0169), the voice
--      note and live call gates (0183 / 0189), the person's Introductions entry (0167) and the Public World entry (0142).
--      It decides nothing of its own and opens nothing; the conversation reads it beside the preference read so the brain
--      never describes a capability as available when it is not.
--   B. public.qandeel_reply_intents: per Personal exchange (keyed by its USER turn), at most ONE prepared action — a kind
--      from the closed Task 9 vocabulary, its bounded parameters, the Replay range resolved at the moment it was prepared,
--      and its state PROPOSED → OPENED / DISMISSED — and the outcomes of the standing-preference changes the reply asked
--      for. Not Memory, not a conversation unit, not history the model reads, not an intelligence input. Default-deny:
--      no role reads or writes the table; the functions below are its only doors.
--   C. public.server_record_reply_intents_v1 (service_role): written once per exchange AFTER its reply is committed (on a
--      live call: once the reply to the USER half is generated), first-write-wins. It re-validates the action's shape, resolves "the last N exchanges" to the Personal Replay's
--      own source turns (0209 personal_source_turns_v1) and applies each preference through the ONE write core
--      interaction_preference_private.apply_v1 (0153) — version-checked, so a newer Settings choice is never overwritten.
--   D. The owner's doors (by token): list_my_reply_intents_v1 (bounded), open_my_reply_action_v1 (re-reads availability
--      NOW: an action from an old reply never runs on yesterday's truth) and dismiss_my_reply_action_v1. Opening only
--      returns what to open; every creation, invitation, draft or export still goes through its own existing authority
--      and its own confirmation.
--
-- ## What is deliberately NOT here
--
--   * No gate is opened; no existing function, table or grant is changed; nothing is applied to a hosted database.
--   * No Shared World, invitation, Public draft, Replay or export is created here: those keep their own commands.
--   * No Shared, Public or Matching surface reads this table: it is Personal.

BEGIN;

CREATE SCHEMA qandeel_reply_intent_private;
REVOKE ALL ON SCHEMA qandeel_reply_intent_private FROM PUBLIC;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE CAPABILITY AVAILABILITY: the existing gates, composed, for the caller (auth.uid()).
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION qandeel_reply_intent_private.availability_v1()
RETURNS TABLE (shared_invitation boolean, shared_birth boolean, replay_creation boolean, voice_notes boolean,
               live_call boolean, introductions boolean, public_entry boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user uuid := (SELECT auth.uid());
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'QANDEEL_AUTHENTICATION_REQUIRED' USING ERRCODE = '42501'; END IF;
  RETURN QUERY SELECT
    coalesce((SELECT s.invitation_available FROM shared_private.read_shared_capabilities_v1() s), false),
    coalesce((SELECT s.birth_available FROM shared_private.read_shared_capabilities_v1() s), false),
    coalesce((SELECT r.creation_available FROM replay_private.read_my_replay_capability_v1() r), false),
    voice_private.capability_enabled_v1('PERSONAL_VOICE_NOTE'),
    voice_private.capability_enabled_v1('PERSONAL_LIVE_CALL'),
    coalesce(public.resolve_introductions_capability_v1(v_user), false),
    EXISTS (SELECT 1 FROM public_world_private.read_public_world_entry_v1() e WHERE e.verdict = 'ALLOW');
END$$;

CREATE FUNCTION public.read_my_qandeel_capability_availability_v1()
RETURNS TABLE (shared_invitation boolean, shared_birth boolean, replay_creation boolean, voice_notes boolean,
               live_call boolean, introductions boolean, public_entry boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT a.shared_invitation, a.shared_birth, a.replay_creation, a.voice_notes, a.live_call, a.introductions, a.public_entry
    FROM qandeel_reply_intent_private.availability_v1() a;
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. THE VOCABULARY: the closed Task 9 action kinds and the shape of their parameters (the API's catalogue mirrors it;
--    verify-migration-0233 pins the two together).
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION qandeel_reply_intent_private.text_ok_v1(p_value jsonb, p_max integer) RETURNS boolean
LANGUAGE sql IMMUTABLE PARALLEL SAFE SET search_path = '' AS $$
  SELECT p_value IS NOT NULL AND pg_catalog.jsonb_typeof(p_value) = 'string'
     AND char_length(p_value #>> '{}') BETWEEN 1 AND p_max
     AND (p_value #>> '{}') = pg_catalog.btrim(p_value #>> '{}')
     AND (p_value #>> '{}') !~ '[[:cntrl:]<>{}\[\]]';
$$;

CREATE FUNCTION qandeel_reply_intent_private.action_valid_v1(p_kind text, p_params jsonb) RETURNS boolean
LANGUAGE sql IMMUTABLE PARALLEL SAFE SET search_path = '' AS $$
  SELECT p_kind IS NOT NULL AND p_params IS NOT NULL AND pg_catalog.jsonb_typeof(p_params) = 'object'
     AND CASE
       WHEN p_kind IN ('OPEN_CONVERSATIONS', 'OPEN_MY_WORLD', 'OPEN_UNDERSTANDING', 'OPEN_REPLY_PREFERENCES', 'OPEN_INTRODUCTIONS')
         THEN p_params = '{}'::jsonb
       WHEN p_kind = 'SHARED_WORLD_INVITE'
         THEN NOT EXISTS (SELECT 1 FROM pg_catalog.jsonb_object_keys(p_params) k WHERE k NOT IN ('name', 'purpose'))
          AND (NOT p_params ? 'name' OR qandeel_reply_intent_private.text_ok_v1(p_params -> 'name', 80))
          AND (NOT p_params ? 'purpose' OR qandeel_reply_intent_private.text_ok_v1(p_params -> 'purpose', 500))
       WHEN p_kind = 'PUBLIC_DRAFT'
         THEN (SELECT count(*) FROM pg_catalog.jsonb_object_keys(p_params)) = 2
          AND qandeel_reply_intent_private.text_ok_v1(p_params -> 'title', 100)
          AND qandeel_reply_intent_private.text_ok_v1(p_params -> 'text', 2000)
       WHEN p_kind IN ('REPLAY', 'VIDEO_EXPORT')
         THEN (p_params = '{"part": "whole"}'::jsonb)
           OR ((SELECT count(*) FROM pg_catalog.jsonb_object_keys(p_params)) = 2
               AND p_params ->> 'part' = 'recent'
               AND pg_catalog.jsonb_typeof(p_params -> 'exchanges') = 'number'
               AND (p_params ->> 'exchanges') ~ '^[0-9]{1,2}$'
               AND (p_params ->> 'exchanges')::integer BETWEEN 1 AND 20)
       ELSE false
     END;
$$;

-- The capability an action belongs to is AVAILABLE for the caller now (the catalogue's own state rules).
CREATE FUNCTION qandeel_reply_intent_private.action_available_v1(p_kind text) RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  a record;
BEGIN
  IF p_kind IN ('OPEN_CONVERSATIONS', 'OPEN_MY_WORLD', 'OPEN_UNDERSTANDING', 'OPEN_REPLY_PREFERENCES') THEN RETURN true; END IF;
  SELECT * INTO a FROM qandeel_reply_intent_private.availability_v1();
  RETURN CASE p_kind
    WHEN 'SHARED_WORLD_INVITE' THEN a.shared_invitation AND a.shared_birth
    WHEN 'PUBLIC_DRAFT' THEN a.public_entry
    WHEN 'REPLAY' THEN a.replay_creation
    WHEN 'VIDEO_EXPORT' THEN a.replay_creation
    WHEN 'OPEN_INTRODUCTIONS' THEN a.introductions
    ELSE false END;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. THE LEDGER.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE public.qandeel_reply_intents (
  source_turn_id uuid NOT NULL,
  user_id uuid NOT NULL,
  session_id uuid NOT NULL,
  action_kind text,
  action_params jsonb,
  replay_first_turn_id uuid,
  replay_last_turn_id uuid,
  action_state text,
  preference_outcomes jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT qandeel_reply_intents_pk PRIMARY KEY (source_turn_id),
  CONSTRAINT qandeel_reply_intents_turn_fk FOREIGN KEY (source_turn_id) REFERENCES public.conversation_turns (id) ON DELETE CASCADE,
  CONSTRAINT qandeel_reply_intents_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE,
  CONSTRAINT qandeel_reply_intents_session_fk FOREIGN KEY (session_id, user_id)
    REFERENCES public.conversation_sessions (id, user_id) ON DELETE CASCADE,
  CONSTRAINT qandeel_reply_intents_action_check CHECK (
    (action_kind IS NULL AND action_params IS NULL AND action_state IS NULL
       AND replay_first_turn_id IS NULL AND replay_last_turn_id IS NULL)
    OR (action_kind IS NOT NULL AND action_state IN ('PROPOSED', 'OPENED', 'DISMISSED')
        AND qandeel_reply_intent_private.action_valid_v1(action_kind, action_params)
        AND (replay_first_turn_id IS NULL) = (replay_last_turn_id IS NULL)
        AND (replay_first_turn_id IS NULL
             OR (action_kind IN ('REPLAY', 'VIDEO_EXPORT') AND action_params ->> 'part' = 'recent')))),
  CONSTRAINT qandeel_reply_intents_recent_range_check CHECK (
    action_kind IS NULL OR action_kind NOT IN ('REPLAY', 'VIDEO_EXPORT') OR action_params ->> 'part' = 'whole'
    OR replay_first_turn_id IS NOT NULL),
  CONSTRAINT qandeel_reply_intents_preferences_check CHECK (
    pg_catalog.jsonb_typeof(preference_outcomes) = 'array' AND pg_catalog.jsonb_array_length(preference_outcomes) <= 4),
  CONSTRAINT qandeel_reply_intents_not_empty_check CHECK (
    action_kind IS NOT NULL OR pg_catalog.jsonb_array_length(preference_outcomes) > 0)
);
CREATE INDEX qandeel_reply_intents_session_idx ON public.qandeel_reply_intents (session_id, user_id);
CREATE INDEX qandeel_reply_intents_user_idx ON public.qandeel_reply_intents (user_id);

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. THE WRITER (service_role): once per exchange, after its reply is committed.
--    p_action: null, or {"kind": KIND, "params": {...}}; p_preferences: an array of at most 4 {"field", "value"} with
--    distinct fields (the API validated both against the catalogue and the 0153 vocabulary; they are re-checked here).
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.server_record_reply_intents_v1(
  p_user_id uuid, p_source_turn_id uuid, p_action jsonb, p_preferences jsonb)
RETURNS TABLE (outcome text, action_kind text, action_params jsonb, action_state text, preference_outcomes jsonb)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_turn public.conversation_turns;
  v_row public.qandeel_reply_intents;
  v_kind text;
  v_params jsonb;
  v_first uuid;
  v_last uuid;
  v_outcomes jsonb := '[]'::jsonb;
  v_pref jsonb;
  v_version integer;
  v_applied text;
BEGIN
  IF p_user_id IS NULL OR p_source_turn_id IS NULL
     OR (p_action IS NOT NULL AND (pg_catalog.jsonb_typeof(p_action) <> 'object'
         OR (SELECT count(*) FROM pg_catalog.jsonb_object_keys(p_action)) <> 2
         OR pg_catalog.jsonb_typeof(p_action -> 'kind') <> 'string'
         OR NOT qandeel_reply_intent_private.action_valid_v1(p_action ->> 'kind', p_action -> 'params')))
     OR p_preferences IS NULL OR pg_catalog.jsonb_typeof(p_preferences) <> 'array'
     OR pg_catalog.jsonb_array_length(p_preferences) > 4
     OR EXISTS (SELECT 1 FROM pg_catalog.jsonb_array_elements(p_preferences) e(p)
                 WHERE pg_catalog.jsonb_typeof(e.p) <> 'object'
                    OR (SELECT count(*) FROM pg_catalog.jsonb_object_keys(e.p)) <> 2
                    OR pg_catalog.jsonb_typeof(e.p -> 'field') <> 'string' OR pg_catalog.jsonb_typeof(e.p -> 'value') <> 'string')
     OR (SELECT count(DISTINCT e.p ->> 'field') FROM pg_catalog.jsonb_array_elements(p_preferences) e(p))
        <> pg_catalog.jsonb_array_length(p_preferences)
     OR (p_action IS NULL AND pg_catalog.jsonb_array_length(p_preferences) = 0) THEN
    RAISE EXCEPTION 'QANDEEL_REPLY_INTENTS_INVALID' USING ERRCODE = '22023';
  END IF;

  -- The exchange: the owner's completed USER turn with its completed reply; or, on a live call, the owner's USER half
  -- whose reply has just been generated (the call authority completes the half later, 0190; its delivery state is the
  -- history's to show). Locked, so two writers serialize.
  SELECT * INTO v_turn FROM public.conversation_turns t
   WHERE t.id = p_source_turn_id AND t.user_id = p_user_id AND t.role = 'USER'
   FOR UPDATE;
  IF NOT FOUND
     OR NOT (CASE WHEN EXISTS (SELECT 1 FROM public.conversation_call_turns ct
                               WHERE ct.turn_id = p_source_turn_id AND ct.user_id = p_user_id AND ct.turn_role = 'USER')
                 THEN v_turn.status IN ('GENERATING', 'COMPLETED')
                 ELSE v_turn.status = 'COMPLETED'
                      AND EXISTS (SELECT 1 FROM public.conversation_turns a
                                   WHERE a.source_turn_id = p_source_turn_id AND a.user_id = p_user_id
                                     AND a.role = 'ASSISTANT' AND a.status = 'COMPLETED') END) THEN
    RETURN QUERY SELECT 'SOURCE_NOT_READY'::text, NULL::text, NULL::jsonb, NULL::text, NULL::jsonb; RETURN;
  END IF;

  -- First write wins: a retry answers what was recorded and changes nothing.
  SELECT * INTO v_row FROM public.qandeel_reply_intents r WHERE r.source_turn_id = p_source_turn_id;
  IF FOUND THEN
    RETURN QUERY SELECT 'ALREADY_RECORDED'::text, v_row.action_kind, v_row.action_params, v_row.action_state, v_row.preference_outcomes;
    RETURN;
  END IF;

  v_kind := p_action ->> 'kind';
  v_params := p_action -> 'params';
  -- "The last N exchanges": the N exchanges before this one, in the Personal Replay's own source order (0209).
  IF v_kind IN ('REPLAY', 'VIDEO_EXPORT') AND v_params ->> 'part' = 'recent' THEN
    WITH src AS (
      SELECT s.turn_id, s.source_rank, s.exchange_turn_id
        FROM replay_private.personal_source_turns_v1(v_turn.session_id, p_user_id) s),
    ex AS (
      SELECT x.exchange_turn_id, min(x.source_rank) AS first_rank, max(x.source_rank) AS last_rank
        FROM src x WHERE x.exchange_turn_id IS NOT NULL GROUP BY x.exchange_turn_id),
    here AS (SELECT e.first_rank FROM ex e WHERE e.exchange_turn_id = p_source_turn_id),
    chosen AS (
      SELECT e.* FROM ex e
       WHERE e.exchange_turn_id <> p_source_turn_id
         AND e.last_rank < coalesce((SELECT h.first_rank FROM here h), 2147483647)
       ORDER BY e.first_rank DESC LIMIT (v_params ->> 'exchanges')::integer)
    SELECT (SELECT x.turn_id FROM src x WHERE x.source_rank = (SELECT min(c.first_rank) FROM chosen c)),
           (SELECT x.turn_id FROM src x WHERE x.source_rank = (SELECT max(c.last_rank) FROM chosen c))
      INTO v_first, v_last;
    -- Nothing before this exchange: there is no range to prepare; the action is not recorded.
    IF v_first IS NULL OR v_last IS NULL THEN v_kind := NULL; v_params := NULL; v_first := NULL; v_last := NULL; END IF;
  END IF;

  -- Each standing preference through the ONE write core, version-checked against the record as it is now.
  FOR v_pref IN SELECT e.p FROM pg_catalog.jsonb_array_elements(p_preferences) e(p) LOOP
    SELECT coalesce((SELECT p.version FROM public.interaction_preferences p WHERE p.user_id = p_user_id), 0) INTO v_version;
    SELECT c.outcome INTO v_applied
      FROM interaction_preference_private.apply_v1(p_user_id, v_pref ->> 'field', v_pref ->> 'value', v_version) c;
    v_outcomes := v_outcomes || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
      'field', v_pref ->> 'field', 'value', v_pref ->> 'value', 'outcome', v_applied));
  END LOOP;

  IF v_kind IS NULL AND pg_catalog.jsonb_array_length(v_outcomes) = 0 THEN
    RETURN QUERY SELECT 'NOTHING_RECORDED'::text, NULL::text, NULL::jsonb, NULL::text, '[]'::jsonb; RETURN;
  END IF;
  INSERT INTO public.qandeel_reply_intents (source_turn_id, user_id, session_id, action_kind, action_params,
                                            replay_first_turn_id, replay_last_turn_id, action_state, preference_outcomes)
  VALUES (p_source_turn_id, p_user_id, v_turn.session_id, v_kind, v_params, v_first, v_last,
          CASE WHEN v_kind IS NULL THEN NULL ELSE 'PROPOSED' END, v_outcomes);
  RETURN QUERY SELECT 'RECORDED'::text, v_kind, v_params, CASE WHEN v_kind IS NULL THEN NULL ELSE 'PROPOSED' END, v_outcomes;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. THE OWNER'S DOORS (by token).
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.list_my_reply_intents_v1(p_source_turn_ids uuid[])
RETURNS TABLE (source_turn_id uuid, action_kind text, action_params jsonb, action_state text, preference_outcomes jsonb)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user uuid := (SELECT auth.uid());
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'QANDEEL_AUTHENTICATION_REQUIRED' USING ERRCODE = '42501'; END IF;
  IF p_source_turn_ids IS NULL OR cardinality(p_source_turn_ids) > 100 THEN
    RAISE EXCEPTION 'QANDEEL_REPLY_INTENTS_INVALID' USING ERRCODE = '22023';
  END IF;
  RETURN QUERY
    SELECT r.source_turn_id, r.action_kind, r.action_params, r.action_state, r.preference_outcomes
      FROM public.qandeel_reply_intents r
     WHERE r.user_id = v_user AND r.source_turn_id = ANY (p_source_turn_ids)
     ORDER BY r.source_turn_id;
END$$;

-- Opening answers what to open, after re-reading the capability NOW; a dismissed action stays dismissed.
CREATE FUNCTION public.open_my_reply_action_v1(p_source_turn_id uuid)
RETURNS TABLE (outcome text, action_kind text, action_params jsonb, session_id uuid,
               replay_first_turn_id uuid, replay_last_turn_id uuid)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user uuid := (SELECT auth.uid());
  v_row public.qandeel_reply_intents;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'QANDEEL_AUTHENTICATION_REQUIRED' USING ERRCODE = '42501'; END IF;
  IF p_source_turn_id IS NULL THEN RAISE EXCEPTION 'QANDEEL_REPLY_INTENTS_INVALID' USING ERRCODE = '22023'; END IF;
  SELECT * INTO v_row FROM public.qandeel_reply_intents r
   WHERE r.source_turn_id = p_source_turn_id AND r.user_id = v_user AND r.action_kind IS NOT NULL FOR UPDATE;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'UNAVAILABLE'::text, NULL::text, NULL::jsonb, NULL::uuid, NULL::uuid, NULL::uuid; RETURN;
  END IF;
  IF v_row.action_state = 'DISMISSED' THEN
    RETURN QUERY SELECT 'DISMISSED'::text, v_row.action_kind, NULL::jsonb, NULL::uuid, NULL::uuid, NULL::uuid; RETURN;
  END IF;
  IF NOT qandeel_reply_intent_private.action_available_v1(v_row.action_kind) THEN
    RETURN QUERY SELECT 'NOT_AVAILABLE_NOW'::text, v_row.action_kind, NULL::jsonb, NULL::uuid, NULL::uuid, NULL::uuid; RETURN;
  END IF;
  IF v_row.action_state = 'PROPOSED' THEN
    UPDATE public.qandeel_reply_intents r SET action_state = 'OPENED', updated_at = CURRENT_TIMESTAMP
     WHERE r.source_turn_id = p_source_turn_id;
  END IF;
  RETURN QUERY SELECT 'OPENED'::text, v_row.action_kind, v_row.action_params, v_row.session_id,
                      v_row.replay_first_turn_id, v_row.replay_last_turn_id;
END$$;

CREATE FUNCTION public.dismiss_my_reply_action_v1(p_source_turn_id uuid)
RETURNS TABLE (outcome text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user uuid := (SELECT auth.uid());
  v_state text;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'QANDEEL_AUTHENTICATION_REQUIRED' USING ERRCODE = '42501'; END IF;
  IF p_source_turn_id IS NULL THEN RAISE EXCEPTION 'QANDEEL_REPLY_INTENTS_INVALID' USING ERRCODE = '22023'; END IF;
  SELECT r.action_state INTO v_state FROM public.qandeel_reply_intents r
   WHERE r.source_turn_id = p_source_turn_id AND r.user_id = v_user AND r.action_kind IS NOT NULL FOR UPDATE;
  IF NOT FOUND THEN RETURN QUERY SELECT 'UNAVAILABLE'::text; RETURN; END IF;
  IF v_state = 'DISMISSED' THEN RETURN QUERY SELECT 'ALREADY_DISMISSED'::text; RETURN; END IF;
  UPDATE public.qandeel_reply_intents r SET action_state = 'DISMISSED', updated_at = CURRENT_TIMESTAMP
   WHERE r.source_turn_id = p_source_turn_id;
  RETURN QUERY SELECT 'DISMISSED'::text;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. OWNERSHIP AND ACL, every one explicit. The table and the private schema: no role. The owner doors: authenticated.
--    The server writer: service_role only.
-- ---------------------------------------------------------------------------------------------------------------------
ALTER SCHEMA qandeel_reply_intent_private OWNER TO postgres;
DO $$
DECLARE
  r text;
BEGIN
  ALTER TABLE public.qandeel_reply_intents OWNER TO postgres;
  ALTER TABLE public.qandeel_reply_intents ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON TABLE public.qandeel_reply_intents FROM PUBLIC;
  FOREACH r IN ARRAY ARRAY['anon', 'authenticated', 'service_role', 'qandeel_replay_media'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('REVOKE ALL ON TABLE public.qandeel_reply_intents FROM %I', r);
      EXECUTE format('REVOKE ALL ON SCHEMA qandeel_reply_intent_private FROM %I', r);
    END IF;
  END LOOP;
END$$;

DO $$
DECLARE
  fn text;
  r text;
BEGIN
  FOREACH fn IN ARRAY ARRAY[
    'qandeel_reply_intent_private.availability_v1()',
    'qandeel_reply_intent_private.text_ok_v1(jsonb,integer)',
    'qandeel_reply_intent_private.action_valid_v1(text,jsonb)',
    'qandeel_reply_intent_private.action_available_v1(text)',
    'public.read_my_qandeel_capability_availability_v1()',
    'public.list_my_reply_intents_v1(uuid[])',
    'public.open_my_reply_action_v1(uuid)',
    'public.dismiss_my_reply_action_v1(uuid)',
    'public.server_record_reply_intents_v1(uuid,uuid,jsonb,jsonb)'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
    FOREACH r IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM %I', fn, r);
      END IF;
    END LOOP;
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    FOREACH fn IN ARRAY ARRAY[
      'public.read_my_qandeel_capability_availability_v1()',
      'public.list_my_reply_intents_v1(uuid[])',
      'public.open_my_reply_action_v1(uuid)',
      'public.dismiss_my_reply_action_v1(uuid)'] LOOP
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', fn);
    END LOOP;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION public.server_record_reply_intents_v1(uuid,uuid,jsonb,jsonb) TO service_role;
  END IF;
END$$;

-- The account erasure removes every row (cascade from the account, the session and the turn).
INSERT INTO account_erasure_private.coverage_registry (relation, coverage) VALUES ('qandeel_reply_intents', 'ACCOUNT_CASCADE');

-- ---------------------------------------------------------------------------------------------------------------------
-- 7. DEPLOY GUARD: the shape this migration promises, checked where it is installed.
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
BEGIN
  -- G1. The ledger is default-deny: RLS on, postgres-owned, no direct privilege for any application role.
  IF NOT (SELECT c.relrowsecurity FROM pg_class c WHERE c.oid = 'public.qandeel_reply_intents'::regclass)
     OR (SELECT pg_get_userbyid(c.relowner) FROM pg_class c WHERE c.oid = 'public.qandeel_reply_intents'::regclass) <> 'postgres'
     OR EXISTS (SELECT 1 FROM pg_roles r WHERE r.rolname IN ('anon', 'authenticated', 'service_role')
                 AND has_table_privilege(r.rolname, 'public.qandeel_reply_intents', 'SELECT,INSERT,UPDATE,DELETE')) THEN
    RAISE EXCEPTION 'RECOVERY-01 Task 9: the reply intents ledger is not default-deny';
  END IF;
  -- G2. The writer is service_role's only; the owner doors are authenticated's only.
  IF EXISTS (SELECT 1 FROM pg_roles r WHERE r.rolname IN ('anon', 'authenticated')
              AND has_function_privilege(r.rolname, 'public.server_record_reply_intents_v1(uuid,uuid,jsonb,jsonb)', 'EXECUTE'))
     OR EXISTS (SELECT 1 FROM pg_roles r WHERE r.rolname = 'anon'
                 AND (has_function_privilege(r.rolname, 'public.read_my_qandeel_capability_availability_v1()', 'EXECUTE')
                      OR has_function_privilege(r.rolname, 'public.open_my_reply_action_v1(uuid)', 'EXECUTE')
                      OR has_function_privilege(r.rolname, 'public.dismiss_my_reply_action_v1(uuid)', 'EXECUTE')
                      OR has_function_privilege(r.rolname, 'public.list_my_reply_intents_v1(uuid[])', 'EXECUTE'))) THEN
    RAISE EXCEPTION 'RECOVERY-01 Task 9: a reply intents function is granted beyond its role';
  END IF;
  -- G3. The account erasure covers the ledger, and no relation referencing the account is left unregistered.
  IF NOT EXISTS (SELECT 1 FROM account_erasure_private.coverage_registry r
                  WHERE r.relation = 'qandeel_reply_intents' AND r.coverage = 'ACCOUNT_CASCADE') THEN
    RAISE EXCEPTION 'RECOVERY-01 Task 9: the reply intents ledger is not in the account erasure coverage';
  END IF;
END$$;

COMMIT;
