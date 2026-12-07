-- RECOVERY-01 Task 9 — Identity, Capability Awareness & Personal Adaptation: the truth about what QANDEEL can do for the
-- person NOW, and the one ledger of what the brain prepared in a reply (a prepared action, standing-preference changes).
--
-- Product authority: the Product Owner's Implementation Directive v1.0 for RECOVERY-01 Task 9 (2026-12-07) and the Product
-- Owner Approved Corrective & Completion Directive v1.1 (2026-12-07). The implementation record is
-- docs/e2e/QANDEEL_RECOVERY_01_TASK_09_IDENTITY_CAPABILITIES_ADAPTATION_IMPLEMENTATION_RECORD_v1.md; the controlled amendment
-- is docs/canonical-authority/connected-worlds-v2/architecture/
-- QANDEEL_RECOVERY-01_TASK-09_IDENTITY_CAPABILITIES_ADAPTATION_CONTROLLED_AMENDMENT_v1.0.md. This migration was never merged
-- or applied anywhere; the v1.1 corrective round revised it in place (record §16), and so did the v1.2 Final Targeted
-- Correction (the Product Owner's directive v1.2, 2026-12-07; record §17):
--   * FIX-1: a standing preference a reply proposes is never applied by the writer: it is PROPOSED, offered beneath the
--     reply, and applied only by the person's confirmation (confirm_my_reply_preferences_v1, the one 0153 core, against
--     the version the TURN read), or set aside (dismiss_my_reply_preferences_v1). The exact IP-IMP-01 phrases stay direct.
--   * FIX-2: the Public draft's text is 1..2000 characters again, with paragraphs (line breaks only).
--   * FIX-3: a Replay / video part may be `choose` (the reference did not say which: the person chooses); a resolved
--     topic is kept under the person's own name for it.
--   * Closure (R3a): a recent or topic part is grounded in the person's own message — the words the reply cites (`said`,
--     contextual references allowed) or the topic's name — and a range never holds more exchanges than were had;
--     otherwise it becomes `choose` (never a part the reply picked).
--   * FIX-5: an action the reply tried to prepare but that could not be prepared is recorded as NOT PREPARED, so the
--     person is told so instead of being left with the reply's claim.
--
-- ## What is added
--
--   A. public.read_my_qandeel_capability_availability_v1(session) (the owner, by token): ONE read composing the EXISTING
--      launch authorities, unchanged — the Shared invitation and birth gates (0138), the Personal Replay gate (0169), the
--      voice note and live call gates (0183 / 0189), the person's Introductions entry (0167) and the Public World entry
--      (0142) — plus the names of THIS conversation's topics (at most 8, the person's own rename first), the grounding the
--      brain may cite to prepare a Replay of a part or to open a topic. It decides nothing of its own and opens nothing.
--   B. public.qandeel_reply_intents: per Personal exchange (keyed by its USER turn), at most ONE prepared action — a kind
--      from the closed Task 9 vocabulary, its bounded parameters and what the server RESOLVED for it when it was prepared
--      (a Replay range, the conversation / moment / topic a target names, or that a named part could not be resolved) —
--      its state PROPOSED → OPENED / DISMISSED, and the outcomes of the standing-preference changes the reply asked for.
--      For a Shared World preparation it also keeps the person's own edited name and purpose and the invitation commands
--      they sent with it, so the preparation follows the invitation until the World exists (v1.1 D-T9-1).
--      Not Memory, not a conversation unit, not history the model reads, not an intelligence input. Default-deny.
--   C. public.server_record_reply_intents_v1 (service_role): written once per exchange AFTER its reply is committed (on a
--      live call: once the reply to the USER half is generated), first-write-wins. It re-validates the action's shape and
--      resolves it against the person's own data only:
--        * "the last N exchanges" → the Personal Replay's own source turns (0209 personal_source_turns_v1);
--        * a named topic → that topic (the person's rename, else QANDEEL's name; one exact or contained match, this
--          conversation's topics first; never a guess: none or several is UNRESOLVED) → its units' turns in the
--          conversation it was discussed in → the Replay range of those exchanges, or that conversation and moment;
--      and records each preference as PROPOSED only when the words the reply cites ("said") are the person's own words in
--      THIS message (v1.2: applied only on the person's confirmation, through the ONE write core
--      interaction_preference_private.apply_v1 (0153), version-checked against the version the TURN read — the same
--      compare-and-set the IP-IMP-01 command path uses, so a Settings choice made since is never overwritten).
--   D. The owner's doors (by token): list_my_reply_intents_v1 (bounded), open_my_reply_action_v1 (re-reads availability
--      NOW, and on a live call refuses an action whose reply was not delivered completely), dismiss_my_reply_action_v1,
--      and the Shared preparation's doors: bind (after the invitation was sent), list (WAITING, or the World id once it
--      exists and the person is a member — never anything about the invitation) and settle (USED / DISMISSED).
--      Opening only returns what to open; every creation, invitation, draft, proposal or export still goes through its
--      own existing authority and its own confirmation.
--
-- ## What is deliberately NOT here
--
--   * No gate is opened; no existing function, table or grant is changed; nothing is applied to a hosted database.
--   * No Shared World, invitation, settings proposal, Public draft, Replay or export is created here.
--   * Nothing reveals an invitation's id, target or state to the inviter: a preparation is WAITING until the World exists
--     and the inviter is its member (the 0138 non-enumeration rule; a decline still tells the inviter nothing).
--   * No Shared, Public or Matching surface reads this table: it is Personal.

BEGIN;

CREATE SCHEMA qandeel_reply_intent_private;
REVOKE ALL ON SCHEMA qandeel_reply_intent_private FROM PUBLIC;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. GROUNDING HELPERS: text comparison and the person's topics.
-- ---------------------------------------------------------------------------------------------------------------------
-- Words compared as the person would read them: no diacritics or tatweel, one alef / ya / ta marbuta form, punctuation
-- as space, one space, lower case. Used only to compare the person's own words with what the reply cites.
CREATE FUNCTION qandeel_reply_intent_private.norm_v1(p_text text) RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE SET search_path = '' AS $$
  SELECT lower(btrim(regexp_replace(regexp_replace(
           translate(regexp_replace(coalesce(p_text, ''), '[ً-ْٰـ]', '', 'g'), 'أإآٱىة', 'ااااايه'),
           '[!-/:-@[-`{-~«»،؛؟“”…]', ' ', 'g'), '\s+', ' ', 'g')));
$$;

-- The person's name for each of their topics: their latest rename, else QANDEEL's name (0198 / 0210).
CREATE FUNCTION qandeel_reply_intent_private.topic_names_v1(p_user_id uuid)
RETURNS TABLE (thread_id uuid, name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT th.id,
         coalesce((SELECT a.alias FROM public.conversation_thread_aliases a
                    WHERE a.thread_id = th.id AND a.user_id = p_user_id ORDER BY a.id DESC LIMIT 1), sn.name_text)
    FROM public.conversation_threads th
    LEFT JOIN public.conversation_thread_semantic_names sn ON sn.thread_id = th.id AND sn.user_id = p_user_id
   WHERE th.user_id = p_user_id;
$$;

-- Where a topic was discussed: (session, position), as get_my_thread_conversations_v1 (0212) counts it.
CREATE FUNCTION qandeel_reply_intent_private.topic_positions_v1(p_user_id uuid, p_thread_id uuid)
RETURNS TABLE (session_id uuid, sp integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT b.session_id, b.bound_sp FROM public.conversation_thread_focus_bindings b
   WHERE b.thread_id = p_thread_id AND b.user_id = p_user_id
  UNION
  SELECT r.session_id, r.session_position FROM public.conversation_thread_semantic_unit_results r
   WHERE r.thread_id = p_thread_id AND r.user_id = p_user_id
  UNION
  SELECT t.established_session_id, t.established_sp FROM public.conversation_threads t
   WHERE t.id = p_thread_id AND t.user_id = p_user_id;
$$;

-- The ONE topic a cited name means, or nothing: an exact match beats a contained one, a topic of this conversation beats
-- one of another, and anything but exactly one best candidate is UNRESOLVED (no guess). Then the conversation it was
-- discussed in (this one when it was discussed here, else the latest) and its last position there.
CREATE FUNCTION qandeel_reply_intent_private.resolve_topic_v1(p_user_id uuid, p_session_id uuid, p_topic text)
RETURNS TABLE (thread_id uuid, session_id uuid, latest_sp integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_topic text := qandeel_reply_intent_private.norm_v1(p_topic);
  v_thread uuid;
  v_count integer;
  v_session uuid;
BEGIN
  IF char_length(v_topic) < 2 THEN RETURN; END IF;
  -- A topic answers to the person's name for it and to QANDEEL's (both are names the person has seen).
  WITH named AS (
    SELECT x.thread_id, qandeel_reply_intent_private.norm_v1(x.name) AS name,
           EXISTS (SELECT 1 FROM public.session_thread_ids_v1(p_user_id, p_session_id) s WHERE s.thread_id = x.thread_id) AS here
      FROM (SELECT n.thread_id, n.name FROM qandeel_reply_intent_private.topic_names_v1(p_user_id) n
            UNION
            SELECT sn.thread_id, sn.name_text FROM public.conversation_thread_semantic_names sn
              JOIN public.conversation_threads th ON th.id = sn.thread_id AND th.user_id = p_user_id
             WHERE sn.user_id = p_user_id) x
     WHERE x.name IS NOT NULL),
  scored AS (
    SELECT n.thread_id, bool_or(n.here) AS here,
           max(CASE WHEN n.name = v_topic THEN 2
                    WHEN char_length(v_topic) >= 3 AND char_length(n.name) >= 3
                         AND (strpos(n.name, v_topic) > 0 OR strpos(v_topic, n.name) > 0) THEN 1
                    ELSE 0 END) AS score
      FROM named n GROUP BY n.thread_id),
  best AS (
    SELECT s.* FROM scored s WHERE s.score > 0
     ORDER BY s.score DESC, s.here DESC LIMIT 1),
  tier AS (
    SELECT s.thread_id FROM scored s, best b WHERE s.score = b.score AND s.here = b.here)
  SELECT min(t.thread_id::text)::uuid, count(*) INTO v_thread, v_count FROM tier t;
  IF v_count IS DISTINCT FROM 1 THEN RETURN; END IF;
  IF EXISTS (SELECT 1 FROM qandeel_reply_intent_private.topic_positions_v1(p_user_id, v_thread) p WHERE p.session_id = p_session_id) THEN
    v_session := p_session_id;
  ELSE
    SELECT p.session_id INTO v_session
      FROM qandeel_reply_intent_private.topic_positions_v1(p_user_id, v_thread) p
      JOIN public.conversation_units u ON u.session_id = p.session_id AND u.session_position = p.sp AND u.user_id = p_user_id
     ORDER BY u.created_at DESC, p.session_id DESC LIMIT 1;
  END IF;
  IF v_session IS NULL THEN RETURN; END IF;
  RETURN QUERY SELECT v_thread, v_session,
    (SELECT max(p.sp) FROM qandeel_reply_intent_private.topic_positions_v1(p_user_id, v_thread) p WHERE p.session_id = v_session);
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. THE CAPABILITY AVAILABILITY: the existing gates, composed, for the caller (auth.uid()), and this conversation's topics.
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

CREATE FUNCTION public.read_my_qandeel_capability_availability_v1(p_session_id uuid)
RETURNS TABLE (shared_invitation boolean, shared_birth boolean, replay_creation boolean, voice_notes boolean,
               live_call boolean, introductions boolean, public_entry boolean, topics text[])
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user uuid := (SELECT auth.uid());
  v_topics text[] := ARRAY[]::text[];
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'QANDEEL_AUTHENTICATION_REQUIRED' USING ERRCODE = '42501'; END IF;
  IF p_session_id IS NOT NULL AND EXISTS (
       SELECT 1 FROM public.conversation_sessions s WHERE s.id = p_session_id AND s.user_id = v_user) THEN
    SELECT coalesce(array_agg(x.name ORDER BY x.latest DESC, x.name), ARRAY[]::text[]) INTO v_topics FROM (
      SELECT n.name, (SELECT max(p.sp) FROM qandeel_reply_intent_private.topic_positions_v1(v_user, n.thread_id) p
                       WHERE p.session_id = p_session_id) AS latest
        FROM qandeel_reply_intent_private.topic_names_v1(v_user) n
       WHERE n.name IS NOT NULL
         AND n.thread_id IN (SELECT s.thread_id FROM public.session_thread_ids_v1(v_user, p_session_id) s)
       ORDER BY 2 DESC NULLS LAST, n.name LIMIT 8) x;
  END IF;
  RETURN QUERY SELECT a.shared_invitation, a.shared_birth, a.replay_creation, a.voice_notes, a.live_call, a.introductions,
                      a.public_entry, v_topics
    FROM qandeel_reply_intent_private.availability_v1() a;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. THE VOCABULARY: the closed Task 9 action kinds and the shape of their parameters (the API's catalogue mirrors it;
--    verify-migration-0233 pins the two together).
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION qandeel_reply_intent_private.text_ok_v1(p_value jsonb, p_max integer) RETURNS boolean
LANGUAGE sql IMMUTABLE PARALLEL SAFE SET search_path = '' AS $$
  SELECT p_value IS NOT NULL AND pg_catalog.jsonb_typeof(p_value) = 'string'
     AND char_length(p_value #>> '{}') BETWEEN 1 AND p_max
     AND (p_value #>> '{}') = pg_catalog.btrim(p_value #>> '{}')
     AND (p_value #>> '{}') !~ '[[:cntrl:]<>{}\[\]]';
$$;

-- v1.2 (FIX-2): a text that may hold paragraphs — line breaks (LF) and no other control character or bracket.
CREATE FUNCTION qandeel_reply_intent_private.multiline_text_ok_v1(p_value jsonb, p_max integer) RETURNS boolean
LANGUAGE sql IMMUTABLE PARALLEL SAFE SET search_path = '' AS $$
  SELECT p_value IS NOT NULL AND pg_catalog.jsonb_typeof(p_value) = 'string'
     AND char_length(p_value #>> '{}') BETWEEN 1 AND p_max
     AND (p_value #>> '{}') = pg_catalog.btrim(p_value #>> '{}', E' \n')
     AND pg_catalog.translate(p_value #>> '{}', E'\n', ' ') !~ '[[:cntrl:]<>{}\[\]]';
$$;

CREATE FUNCTION qandeel_reply_intent_private.keys_v1(p_params jsonb) RETURNS integer
LANGUAGE sql IMMUTABLE PARALLEL SAFE SET search_path = '' AS $$
  SELECT count(*)::integer FROM pg_catalog.jsonb_object_keys(p_params);
$$;

-- v1.2 (FIX-1): the writer no longer applies a preference (the person's confirmation does, through 0153), so it refuses
-- an unknown value itself: 0153 apply_v1's closed set, word for word (the verifier holds the two equal).
CREATE FUNCTION qandeel_reply_intent_private.preference_value_ok_v1(p_field text, p_value text) RETURNS boolean
LANGUAGE sql IMMUTABLE PARALLEL SAFE SET search_path = '' AS $$
  SELECT coalesce(((p_field = 'REPLY_LENGTH' AND p_value IN ('DEFAULT', 'ALWAYS_BRIEF'))
       OR (p_field = 'REPLY_LANGUAGE' AND p_value IN ('DEFAULT', 'EGYPTIAN_ARABIC', 'MODERN_STANDARD_ARABIC',
             'LEVANTINE_ARABIC', 'GULF_ARABIC', 'MAGHREBI_ARABIC', 'ENGLISH'))
       OR (p_field = 'HUMOUR' AND p_value IN ('DEFAULT', 'WELCOME', 'DECLINED'))
       OR (p_field = 'EXPLANATION_STYLE' AND p_value IN ('DEFAULT', 'SIMPLER', 'DIRECT', 'SIMPLER_AND_DIRECT'))), false);
$$;

CREATE FUNCTION qandeel_reply_intent_private.action_valid_v1(p_kind text, p_params jsonb) RETURNS boolean
LANGUAGE sql IMMUTABLE PARALLEL SAFE SET search_path = '' AS $$
  SELECT p_kind IS NOT NULL AND p_params IS NOT NULL AND pg_catalog.jsonb_typeof(p_params) = 'object'
     AND CASE
       WHEN p_kind IN ('OPEN_CONVERSATIONS', 'OPEN_MY_WORLD', 'OPEN_UNDERSTANDING', 'OPEN_REPLY_PREFERENCES', 'OPEN_INTRODUCTIONS')
         THEN p_params = '{}'::jsonb
       WHEN p_kind IN ('OPEN_CONVERSATION', 'OPEN_TOPIC')
         THEN qandeel_reply_intent_private.keys_v1(p_params) = 1
          AND qandeel_reply_intent_private.text_ok_v1(p_params -> 'topic', 60)
       WHEN p_kind = 'SHARED_WORLD_INVITE'
         THEN NOT EXISTS (SELECT 1 FROM pg_catalog.jsonb_object_keys(p_params) k WHERE k NOT IN ('name', 'purpose'))
          AND (NOT p_params ? 'name' OR qandeel_reply_intent_private.text_ok_v1(p_params -> 'name', 80))
          AND (NOT p_params ? 'purpose' OR qandeel_reply_intent_private.text_ok_v1(p_params -> 'purpose', 500))
       WHEN p_kind = 'PUBLIC_DRAFT'
         THEN qandeel_reply_intent_private.keys_v1(p_params) = 2
          AND qandeel_reply_intent_private.text_ok_v1(p_params -> 'title', 100)
          AND qandeel_reply_intent_private.multiline_text_ok_v1(p_params -> 'text', 2000)
       WHEN p_kind IN ('REPLAY', 'VIDEO_EXPORT')
         THEN (p_params = '{"part": "whole"}'::jsonb)
           -- v1.2 (FIX-3): the person's reference does not say which part: they choose it themselves.
           OR (p_params = '{"part": "choose"}'::jsonb)
           -- Closure (R3a): a recent or topic part may cite `said`, the person's own words that point to it.
           OR (qandeel_reply_intent_private.keys_v1(p_params) = 2 + (CASE WHEN p_params ? 'said' THEN 1 ELSE 0 END)
               AND (NOT p_params ? 'said' OR qandeel_reply_intent_private.text_ok_v1(p_params -> 'said', 200))
               AND p_params ->> 'part' = 'recent'
               AND pg_catalog.jsonb_typeof(p_params -> 'exchanges') = 'number'
               AND (p_params ->> 'exchanges') ~ '^[0-9]{1,2}$'
               AND (p_params ->> 'exchanges')::integer BETWEEN 1 AND 20)
           OR (qandeel_reply_intent_private.keys_v1(p_params) = 2 + (CASE WHEN p_params ? 'said' THEN 1 ELSE 0 END)
               AND (NOT p_params ? 'said' OR qandeel_reply_intent_private.text_ok_v1(p_params -> 'said', 200))
               AND p_params ->> 'part' = 'topic'
               AND qandeel_reply_intent_private.text_ok_v1(p_params -> 'topic', 60))
       ELSE false
     END;
$$;

-- The capability an action belongs to is AVAILABLE for the caller now (the catalogue's own state rules).
CREATE FUNCTION qandeel_reply_intent_private.action_available_v1(p_kind text) RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  a record;
BEGIN
  IF p_kind IN ('OPEN_CONVERSATIONS', 'OPEN_CONVERSATION', 'OPEN_MY_WORLD', 'OPEN_TOPIC', 'OPEN_UNDERSTANDING',
                'OPEN_REPLY_PREFERENCES') THEN RETURN true; END IF;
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
-- 4. THE LEDGER.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE public.qandeel_reply_intents (
  source_turn_id uuid NOT NULL,
  user_id uuid NOT NULL,
  session_id uuid NOT NULL,
  action_kind text,
  action_params jsonb,
  -- What the server resolved when the action was prepared (never the model's): a target conversation (and moment /
  -- topic), a Replay range inside it, or that a named part was UNRESOLVED (the person then chooses it themselves).
  target_session_id uuid,
  target_sp integer,
  target_thread_id uuid,
  replay_first_turn_id uuid,
  replay_last_turn_id uuid,
  resolution text,
  action_state text,
  -- The Shared World preparation (SHARED_WORLD_INVITE only): the person's own edited name / purpose and the invitation
  -- commands they sent with it (at most 5, newest last), BOUND → USED / DISMISSED.
  shared_name text,
  shared_purpose text,
  shared_command_ids uuid[] NOT NULL DEFAULT ARRAY[]::uuid[],
  shared_state text,
  -- v1.2 (FIX-1): a preference the reply proposed is PROPOSED until the person confirms it (then SAVED / UNCHANGED /
  -- STALE through the 0153 core) or sets it aside (DISMISSED); UNGROUNDED is never offered. `preference_version`: the
  -- Interaction Preferences version the TURN read, against which a confirmation is compared (a newer change wins).
  preference_outcomes jsonb NOT NULL DEFAULT '[]'::jsonb,
  preference_version integer,
  -- v1.2 (FIX-5): the reply tried to prepare an action that could not be prepared (an unusable marker, a target that
  -- names nothing certain): the person is told nothing was prepared, rather than left with the reply's claim.
  action_not_prepared boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT qandeel_reply_intents_pk PRIMARY KEY (source_turn_id),
  CONSTRAINT qandeel_reply_intents_turn_fk FOREIGN KEY (source_turn_id) REFERENCES public.conversation_turns (id) ON DELETE CASCADE,
  CONSTRAINT qandeel_reply_intents_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE,
  CONSTRAINT qandeel_reply_intents_session_fk FOREIGN KEY (session_id, user_id)
    REFERENCES public.conversation_sessions (id, user_id) ON DELETE CASCADE,
  CONSTRAINT qandeel_reply_intents_target_session_fk FOREIGN KEY (target_session_id, user_id)
    REFERENCES public.conversation_sessions (id, user_id) ON DELETE CASCADE,
  CONSTRAINT qandeel_reply_intents_action_check CHECK (
    (action_kind IS NULL AND action_params IS NULL AND action_state IS NULL AND resolution IS NULL
       AND target_session_id IS NULL AND target_sp IS NULL AND target_thread_id IS NULL
       AND replay_first_turn_id IS NULL AND replay_last_turn_id IS NULL)
    OR (action_kind IS NOT NULL AND action_state IN ('PROPOSED', 'OPENED', 'DISMISSED')
        AND qandeel_reply_intent_private.action_valid_v1(action_kind, action_params)
        AND (replay_first_turn_id IS NULL) = (replay_last_turn_id IS NULL))),
  -- Each kind carries exactly what was resolved for it.
  CONSTRAINT qandeel_reply_intents_resolution_check CHECK (
    action_kind IS NULL
    OR CASE
      WHEN action_kind IN ('OPEN_CONVERSATION', 'OPEN_TOPIC')
        THEN resolution = 'RESOLVED' AND target_session_id IS NOT NULL AND target_sp IS NOT NULL
         AND target_thread_id IS NOT NULL AND replay_first_turn_id IS NULL
      WHEN action_kind IN ('REPLAY', 'VIDEO_EXPORT') AND action_params ->> 'part' = 'whole'
        THEN resolution IS NULL AND target_session_id IS NULL AND replay_first_turn_id IS NULL
      WHEN action_kind IN ('REPLAY', 'VIDEO_EXPORT') AND action_params ->> 'part' = 'choose'
        THEN resolution = 'UNRESOLVED' AND target_session_id IS NULL AND target_thread_id IS NULL AND replay_first_turn_id IS NULL
      WHEN action_kind IN ('REPLAY', 'VIDEO_EXPORT') AND action_params ->> 'part' = 'recent'
        THEN resolution = 'RESOLVED' AND target_session_id = session_id AND replay_first_turn_id IS NOT NULL
         AND target_thread_id IS NULL
      WHEN action_kind IN ('REPLAY', 'VIDEO_EXPORT') AND action_params ->> 'part' = 'topic'
        THEN (resolution = 'RESOLVED' AND target_session_id IS NOT NULL AND target_thread_id IS NOT NULL
              AND replay_first_turn_id IS NOT NULL)
          OR (resolution = 'UNRESOLVED' AND target_session_id IS NULL AND target_thread_id IS NULL
              AND replay_first_turn_id IS NULL)
      ELSE resolution IS NULL AND target_session_id IS NULL AND target_sp IS NULL AND target_thread_id IS NULL
       AND replay_first_turn_id IS NULL
    END),
  CONSTRAINT qandeel_reply_intents_shared_check CHECK (
    CASE WHEN action_kind = 'SHARED_WORLD_INVITE'
      THEN (shared_state IS NULL AND shared_name IS NULL AND shared_purpose IS NULL AND cardinality(shared_command_ids) = 0)
        OR (shared_state IN ('BOUND', 'USED', 'DISMISSED') AND cardinality(shared_command_ids) BETWEEN 1 AND 5
            AND (shared_name IS NOT NULL OR shared_purpose IS NOT NULL)
            AND (shared_name IS NULL OR char_length(shared_name) BETWEEN 1 AND 80)
            AND (shared_purpose IS NULL OR char_length(shared_purpose) BETWEEN 1 AND 500))
      ELSE shared_state IS NULL AND shared_name IS NULL AND shared_purpose IS NULL AND cardinality(shared_command_ids) = 0
    END),
  CONSTRAINT qandeel_reply_intents_preferences_check CHECK (
    pg_catalog.jsonb_typeof(preference_outcomes) = 'array' AND pg_catalog.jsonb_array_length(preference_outcomes) <= 4
    AND (pg_catalog.jsonb_array_length(preference_outcomes) = 0) = (preference_version IS NULL)
    AND (preference_version IS NULL OR preference_version >= 0)),
  CONSTRAINT qandeel_reply_intents_not_prepared_check CHECK (NOT action_not_prepared OR action_kind IS NULL),
  CONSTRAINT qandeel_reply_intents_not_empty_check CHECK (
    action_kind IS NOT NULL OR action_not_prepared OR pg_catalog.jsonb_array_length(preference_outcomes) > 0)
);
CREATE INDEX qandeel_reply_intents_session_idx ON public.qandeel_reply_intents (session_id, user_id);
CREATE INDEX qandeel_reply_intents_user_idx ON public.qandeel_reply_intents (user_id);
CREATE INDEX qandeel_reply_intents_target_session_idx ON public.qandeel_reply_intents (target_session_id, user_id)
  WHERE target_session_id IS NOT NULL;
CREATE INDEX qandeel_reply_intents_shared_idx ON public.qandeel_reply_intents (user_id) WHERE shared_state = 'BOUND';

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. THE WRITER (service_role): once per exchange, after its reply is committed.
--    p_action: null, or {"kind": KIND, "params": {...}}; p_preferences: an array of at most 4 {"field", "value", "said"}
--    with distinct fields; p_expected_version: the Interaction Preferences version the TURN read (0 for no record). The
--    API validated both against the catalogue and the 0153 vocabulary; they are re-checked here.
--    v1.2: p_action_attempted — the reply wrote an action marker the API could not use (FIX-5). A preference is never
--    applied here: a grounded one is PROPOSED, for the person to confirm (FIX-1).
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.server_record_reply_intents_v1(
  p_user_id uuid, p_source_turn_id uuid, p_action jsonb, p_preferences jsonb, p_expected_version integer,
  p_action_attempted boolean DEFAULT false)
RETURNS TABLE (outcome text, action_kind text, action_params jsonb, action_state text, resolution text, preference_outcomes jsonb,
               action_not_prepared boolean)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_turn public.conversation_turns;
  v_row public.qandeel_reply_intents;
  v_kind text;
  v_params jsonb;
  v_target_session uuid;
  v_target_sp integer;
  v_target_thread uuid;
  v_first uuid;
  v_last uuid;
  v_resolution text;
  v_turns uuid[];
  v_said text;
  v_words text;
  v_outcomes jsonb := '[]'::jsonb;
  v_pref jsonb;
  v_not_prepared boolean := p_action IS NULL AND coalesce(p_action_attempted, false);
  v_name text;
  v_available integer;
BEGIN
  IF p_user_id IS NULL OR p_source_turn_id IS NULL OR p_expected_version IS NULL OR p_expected_version < 0
     OR p_action_attempted IS NULL
     OR (p_action IS NOT NULL AND (pg_catalog.jsonb_typeof(p_action) <> 'object'
         OR qandeel_reply_intent_private.keys_v1(p_action) <> 2
         OR pg_catalog.jsonb_typeof(p_action -> 'kind') <> 'string'
         OR NOT qandeel_reply_intent_private.action_valid_v1(p_action ->> 'kind', p_action -> 'params')))
     OR p_preferences IS NULL OR pg_catalog.jsonb_typeof(p_preferences) <> 'array'
     OR pg_catalog.jsonb_array_length(p_preferences) > 4
     OR EXISTS (SELECT 1 FROM pg_catalog.jsonb_array_elements(p_preferences) e(p)
                 WHERE pg_catalog.jsonb_typeof(e.p) <> 'object'
                    OR qandeel_reply_intent_private.keys_v1(e.p) <> 3
                    OR pg_catalog.jsonb_typeof(e.p -> 'field') <> 'string' OR pg_catalog.jsonb_typeof(e.p -> 'value') <> 'string'
                    OR NOT qandeel_reply_intent_private.preference_value_ok_v1(e.p ->> 'field', e.p ->> 'value')
                    OR NOT qandeel_reply_intent_private.text_ok_v1(e.p -> 'said', 200))
     OR (SELECT count(DISTINCT e.p ->> 'field') FROM pg_catalog.jsonb_array_elements(p_preferences) e(p))
        <> pg_catalog.jsonb_array_length(p_preferences)
     OR (p_action IS NULL AND pg_catalog.jsonb_array_length(p_preferences) = 0 AND NOT p_action_attempted) THEN
    RAISE EXCEPTION 'QANDEEL_REPLY_INTENTS_INVALID' USING ERRCODE = '22023';
  END IF;

  -- The exchange: the owner's completed USER turn with its completed reply; or, on a live call, the owner's USER half
  -- whose reply has just been generated (the call authority completes the half later, 0190; whether that reply was
  -- delivered is decided when the action is shown and opened). Locked, so two writers serialize.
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
    RETURN QUERY SELECT 'SOURCE_NOT_READY'::text, NULL::text, NULL::jsonb, NULL::text, NULL::text, NULL::jsonb, NULL::boolean; RETURN;
  END IF;

  -- First write wins: a retry answers what was recorded and changes nothing.
  SELECT * INTO v_row FROM public.qandeel_reply_intents r WHERE r.source_turn_id = p_source_turn_id;
  IF FOUND THEN
    RETURN QUERY SELECT 'ALREADY_RECORDED'::text, v_row.action_kind, v_row.action_params, v_row.action_state,
                        v_row.resolution, v_row.preference_outcomes, v_row.action_not_prepared;
    RETURN;
  END IF;

  v_kind := p_action ->> 'kind';
  v_params := p_action -> 'params';

  -- v1.2 (FIX-3) and closure (R3a): a Replay / video part is a range or a topic only when the person's own message points
  -- to it — the words the reply cites (`said`, which may be a contextual reference such as "what we just said"), or, for
  -- a topic, its name — compared as norm_v1 reads them, the same grounding the preferences use. Otherwise it is the
  -- person's choice: a part the reply picked for a reference it cannot ground is never presented as resolved. The cited
  -- words are evidence only and are not kept.
  IF v_kind IN ('REPLAY', 'VIDEO_EXPORT') AND v_params ->> 'part' IN ('recent', 'topic') THEN
    IF (char_length(qandeel_reply_intent_private.norm_v1(v_params ->> 'said')) >= 2
        AND strpos(qandeel_reply_intent_private.norm_v1(v_turn.content), qandeel_reply_intent_private.norm_v1(v_params ->> 'said')) > 0)
       OR (v_params ->> 'part' = 'topic'
           AND char_length(qandeel_reply_intent_private.norm_v1(v_params ->> 'topic')) >= 2
           AND strpos(qandeel_reply_intent_private.norm_v1(v_turn.content), qandeel_reply_intent_private.norm_v1(v_params ->> 'topic')) > 0) THEN
      v_params := v_params - 'said';
    ELSE
      v_params := '{"part": "choose"}'::jsonb;
    END IF;
  END IF;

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
           (SELECT x.turn_id FROM src x WHERE x.source_rank = (SELECT max(c.last_rank) FROM chosen c)),
           (SELECT count(*)::integer FROM ex e
             WHERE e.exchange_turn_id <> p_source_turn_id
               AND e.last_rank < coalesce((SELECT h.first_rank FROM here h), 2147483647))
      INTO v_first, v_last, v_available;
    -- Nothing before this exchange: there is no range to prepare; the action is not recorded.
    IF v_first IS NULL OR v_last IS NULL THEN
      v_kind := NULL; v_params := NULL; v_first := NULL; v_last := NULL; v_not_prepared := true;
    -- Closure (R3a): more exchanges than this conversation holds is a count nobody said: the person chooses the part.
    ELSIF (v_params ->> 'exchanges')::integer > v_available THEN
      v_params := '{"part": "choose"}'::jsonb; v_first := NULL; v_last := NULL;
    ELSE
      v_target_session := v_turn.session_id; v_resolution := 'RESOLVED';
    END IF;
  END IF;

  -- A named topic (OPEN_CONVERSATION / OPEN_TOPIC, or the part of a Replay): the ONE topic it means, in the person's data.
  IF v_kind IN ('OPEN_CONVERSATION', 'OPEN_TOPIC') OR (v_kind IN ('REPLAY', 'VIDEO_EXPORT') AND v_params ->> 'part' = 'topic') THEN
    SELECT r.thread_id, r.session_id, r.latest_sp INTO v_target_thread, v_target_session, v_target_sp
      FROM qandeel_reply_intent_private.resolve_topic_v1(p_user_id, v_turn.session_id, v_params ->> 'topic') r;
    IF v_kind IN ('REPLAY', 'VIDEO_EXPORT') AND v_target_thread IS NOT NULL THEN
      -- The exchanges in which the topic was discussed in that conversation (this request's own exchange excluded),
      -- from the first to the last, in the Personal Replay's own source order.
      SELECT array_agg(DISTINCT u.source_turn_id) INTO v_turns
        FROM qandeel_reply_intent_private.topic_positions_v1(p_user_id, v_target_thread) p
        JOIN public.conversation_units u ON u.session_id = p.session_id AND u.session_position = p.sp AND u.user_id = p_user_id
       WHERE p.session_id = v_target_session;
      WITH src AS (
        SELECT s.turn_id, s.source_rank, s.exchange_turn_id
          FROM replay_private.personal_source_turns_v1(v_target_session, p_user_id) s),
      chosen AS (
        SELECT x.exchange_turn_id FROM src x
         WHERE x.turn_id = ANY (coalesce(v_turns, ARRAY[]::uuid[])) AND x.exchange_turn_id IS NOT NULL
           AND x.exchange_turn_id <> p_source_turn_id),
      span AS (
        SELECT min(x.source_rank) AS first_rank, max(x.source_rank) AS last_rank FROM src x
         WHERE x.exchange_turn_id IN (SELECT c.exchange_turn_id FROM chosen c))
      SELECT (SELECT x.turn_id FROM src x, span s WHERE x.source_rank = s.first_rank),
             (SELECT x.turn_id FROM src x, span s WHERE x.source_rank = s.last_rank)
        INTO v_first, v_last;
    END IF;
    IF v_kind IN ('OPEN_CONVERSATION', 'OPEN_TOPIC') THEN
      -- A target that names nothing certain is not prepared at all (the brain was told to ask instead).
      IF v_target_thread IS NULL OR v_target_sp IS NULL THEN
        v_kind := NULL; v_params := NULL; v_target_session := NULL; v_target_sp := NULL; v_target_thread := NULL;
        v_not_prepared := true;
      ELSE
        v_resolution := 'RESOLVED';
      END IF;
    ELSIF v_first IS NULL OR v_last IS NULL THEN
      -- A Replay part that names nothing certain: the person chooses the part themselves (the existing selection).
      v_resolution := 'UNRESOLVED'; v_target_session := NULL; v_target_sp := NULL; v_target_thread := NULL;
      v_first := NULL; v_last := NULL;
    ELSE
      v_resolution := 'RESOLVED';
    END IF;
    -- v1.2 (FIX-3): a resolved topic is shown by the person's own name for it (their rename, else QANDEEL's), never by
    -- the words the reply used: what the person sees beneath the reply is what the server resolved.
    IF v_kind IS NOT NULL AND v_resolution = 'RESOLVED' AND v_target_thread IS NOT NULL THEN
      SELECT pg_catalog.btrim(pg_catalog.left(n.name, 60)) INTO v_name
        FROM qandeel_reply_intent_private.topic_names_v1(p_user_id) n WHERE n.thread_id = v_target_thread;
      IF qandeel_reply_intent_private.text_ok_v1(pg_catalog.to_jsonb(v_name), 60) THEN
        v_params := pg_catalog.jsonb_set(v_params, '{topic}', pg_catalog.to_jsonb(v_name));
      END IF;
    END IF;
  END IF;
  -- v1.2 (FIX-3): the person said a part without saying which: no range, the person chooses it.
  IF v_kind IN ('REPLAY', 'VIDEO_EXPORT') AND v_params ->> 'part' = 'choose' THEN
    v_resolution := 'UNRESOLVED';
  END IF;

  -- v1.2 (FIX-1): a standing preference the reply proposed is never applied here. It is PROPOSED — offered to the person
  -- beneath the reply, applied only by their confirmation (confirm_my_reply_preferences_v1, the 0153 core, against the
  -- version this TURN read) — and only when the words the reply cites are the person's own words in this message.
  v_words := qandeel_reply_intent_private.norm_v1(v_turn.content);
  FOR v_pref IN SELECT e.p FROM pg_catalog.jsonb_array_elements(p_preferences) e(p) LOOP
    v_said := qandeel_reply_intent_private.norm_v1(v_pref ->> 'said');
    v_outcomes := v_outcomes || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
      'field', v_pref ->> 'field', 'value', v_pref ->> 'value',
      'outcome', CASE WHEN char_length(v_said) < 2 OR strpos(v_words, v_said) = 0 THEN 'UNGROUNDED' ELSE 'PROPOSED' END));
  END LOOP;

  IF v_kind IS NULL AND NOT v_not_prepared AND pg_catalog.jsonb_array_length(v_outcomes) = 0 THEN
    RETURN QUERY SELECT 'NOTHING_RECORDED'::text, NULL::text, NULL::jsonb, NULL::text, NULL::text, '[]'::jsonb, false; RETURN;
  END IF;
  INSERT INTO public.qandeel_reply_intents (source_turn_id, user_id, session_id, action_kind, action_params,
                                            target_session_id, target_sp, target_thread_id,
                                            replay_first_turn_id, replay_last_turn_id, resolution, action_state,
                                            preference_outcomes, preference_version, action_not_prepared)
  VALUES (p_source_turn_id, p_user_id, v_turn.session_id, v_kind, v_params,
          CASE WHEN v_kind IS NULL THEN NULL ELSE v_target_session END,
          CASE WHEN v_kind IN ('OPEN_CONVERSATION', 'OPEN_TOPIC') THEN v_target_sp END,
          CASE WHEN v_kind IS NULL THEN NULL ELSE v_target_thread END,
          v_first, v_last, CASE WHEN v_kind IS NULL THEN NULL ELSE v_resolution END,
          CASE WHEN v_kind IS NULL THEN NULL ELSE 'PROPOSED' END, v_outcomes,
          CASE WHEN pg_catalog.jsonb_array_length(v_outcomes) > 0 THEN p_expected_version END,
          v_kind IS NULL AND v_not_prepared);
  RETURN QUERY SELECT 'RECORDED'::text, v_kind, v_params, CASE WHEN v_kind IS NULL THEN NULL ELSE 'PROPOSED' END,
                      CASE WHEN v_kind IS NULL THEN NULL ELSE v_resolution END, v_outcomes, v_kind IS NULL AND v_not_prepared;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. THE OWNER'S DOORS (by token).
-- ---------------------------------------------------------------------------------------------------------------------
-- Whether the reply that prepared an action was delivered: always for a written exchange; on a live call only when the
-- reply was heard completely (an interrupted or withheld reply never offers what its unheard end prepared).
CREATE FUNCTION qandeel_reply_intent_private.reply_delivered_v1(p_user_id uuid, p_source_turn_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.conversation_turns a
     WHERE a.source_turn_id = p_source_turn_id AND a.user_id = p_user_id AND a.role = 'ASSISTANT' AND a.status = 'COMPLETED'
       AND coalesce((SELECT v.delivery_state FROM public.conversation_turn_voice_sources v
                      WHERE v.turn_id = a.id AND v.user_id = p_user_id AND v.source_role = 'ASSISTANT'), 'COMPLETE') = 'COMPLETE');
$$;

CREATE FUNCTION public.list_my_reply_intents_v1(p_source_turn_ids uuid[])
RETURNS TABLE (source_turn_id uuid, action_kind text, action_params jsonb, action_state text, resolution text,
               preference_outcomes jsonb, action_not_prepared boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user uuid := (SELECT auth.uid());
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'QANDEEL_AUTHENTICATION_REQUIRED' USING ERRCODE = '42501'; END IF;
  IF p_source_turn_ids IS NULL OR cardinality(p_source_turn_ids) > 100 THEN
    RAISE EXCEPTION 'QANDEEL_REPLY_INTENTS_INVALID' USING ERRCODE = '22023';
  END IF;
  RETURN QUERY
    SELECT r.source_turn_id, r.action_kind, r.action_params, r.action_state, r.resolution, r.preference_outcomes,
           r.action_not_prepared
      FROM public.qandeel_reply_intents r
     WHERE r.user_id = v_user AND r.source_turn_id = ANY (p_source_turn_ids)
     ORDER BY r.source_turn_id;
END$$;

-- Opening answers what to open, after re-reading the capability NOW; a dismissed action stays dismissed; an action of
-- a live-call reply that was not delivered completely is never opened.
CREATE FUNCTION public.open_my_reply_action_v1(p_source_turn_id uuid)
RETURNS TABLE (outcome text, action_kind text, action_params jsonb, session_id uuid, target_session_id uuid,
               target_sp integer, target_thread_id uuid, replay_first_turn_id uuid, replay_last_turn_id uuid,
               resolution text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user uuid := (SELECT auth.uid());
  v_row public.qandeel_reply_intents;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'QANDEEL_AUTHENTICATION_REQUIRED' USING ERRCODE = '42501'; END IF;
  IF p_source_turn_id IS NULL THEN RAISE EXCEPTION 'QANDEEL_REPLY_INTENTS_INVALID' USING ERRCODE = '22023'; END IF;
  SELECT * INTO v_row FROM public.qandeel_reply_intents r
   WHERE r.source_turn_id = p_source_turn_id AND r.user_id = v_user AND r.action_kind IS NOT NULL FOR UPDATE;
  IF NOT FOUND OR NOT qandeel_reply_intent_private.reply_delivered_v1(v_user, p_source_turn_id) THEN
    RETURN QUERY SELECT 'UNAVAILABLE'::text, NULL::text, NULL::jsonb, NULL::uuid, NULL::uuid, NULL::integer, NULL::uuid,
                        NULL::uuid, NULL::uuid, NULL::text;
    RETURN;
  END IF;
  IF v_row.action_state = 'DISMISSED' THEN
    RETURN QUERY SELECT 'DISMISSED'::text, v_row.action_kind, NULL::jsonb, NULL::uuid, NULL::uuid, NULL::integer, NULL::uuid,
                        NULL::uuid, NULL::uuid, NULL::text;
    RETURN;
  END IF;
  IF NOT qandeel_reply_intent_private.action_available_v1(v_row.action_kind) THEN
    RETURN QUERY SELECT 'NOT_AVAILABLE_NOW'::text, v_row.action_kind, NULL::jsonb, NULL::uuid, NULL::uuid, NULL::integer,
                        NULL::uuid, NULL::uuid, NULL::uuid, NULL::text;
    RETURN;
  END IF;
  IF v_row.action_state = 'PROPOSED' THEN
    UPDATE public.qandeel_reply_intents r SET action_state = 'OPENED', updated_at = CURRENT_TIMESTAMP
     WHERE r.source_turn_id = p_source_turn_id;
  END IF;
  RETURN QUERY SELECT 'OPENED'::text, v_row.action_kind, v_row.action_params, v_row.session_id, v_row.target_session_id,
                      v_row.target_sp, v_row.target_thread_id, v_row.replay_first_turn_id, v_row.replay_last_turn_id,
                      v_row.resolution;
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

-- v1.2 (FIX-1): the person confirms the standing preferences one reply proposed, or sets them aside. Confirming applies
-- each PROPOSED one, once, through the ONE 0153 write core, compared with the version the TURN read: a change the person
-- made since (in Settings or by the exact phrases) is never overwritten — that preference is STALE. A call reply's
-- proposal is confirmable only once that reply was heard to the end. A second confirmation changes nothing.
CREATE FUNCTION public.confirm_my_reply_preferences_v1(p_source_turn_id uuid)
RETURNS TABLE (outcome text, preference_outcomes jsonb)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user uuid := (SELECT auth.uid());
  v_row public.qandeel_reply_intents;
  v_item jsonb;
  v_out jsonb := '[]'::jsonb;
  v_expected integer;
  v_applied text;
  v_version integer;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'QANDEEL_AUTHENTICATION_REQUIRED' USING ERRCODE = '42501'; END IF;
  IF p_source_turn_id IS NULL THEN RAISE EXCEPTION 'QANDEEL_REPLY_INTENTS_INVALID' USING ERRCODE = '22023'; END IF;
  SELECT * INTO v_row FROM public.qandeel_reply_intents r
   WHERE r.source_turn_id = p_source_turn_id AND r.user_id = v_user FOR UPDATE;
  IF NOT FOUND OR NOT EXISTS (SELECT 1 FROM pg_catalog.jsonb_array_elements(v_row.preference_outcomes) e(i)
                               WHERE e.i ->> 'outcome' IN ('PROPOSED', 'SAVED', 'UNCHANGED', 'STALE', 'DISMISSED'))
     OR NOT qandeel_reply_intent_private.reply_delivered_v1(v_user, p_source_turn_id) THEN
    RETURN QUERY SELECT 'UNAVAILABLE'::text, NULL::jsonb; RETURN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.jsonb_array_elements(v_row.preference_outcomes) e(i) WHERE e.i ->> 'outcome' = 'PROPOSED') THEN
    RETURN QUERY SELECT 'ALREADY_SETTLED'::text, v_row.preference_outcomes; RETURN;
  END IF;
  v_expected := v_row.preference_version;
  FOR v_item IN SELECT e.i FROM pg_catalog.jsonb_array_elements(v_row.preference_outcomes) WITH ORDINALITY e(i, n) ORDER BY e.n LOOP
    IF v_item ->> 'outcome' = 'PROPOSED' THEN
      SELECT c.outcome, c.version INTO v_applied, v_version
        FROM interaction_preference_private.apply_v1(v_user, v_item ->> 'field', v_item ->> 'value', v_expected) c;
      -- One confirmation applies all of this reply's proposals: each SAVED one moves the expected version on.
      IF v_applied = 'SAVED' THEN v_expected := v_version; END IF;
      v_item := pg_catalog.jsonb_set(v_item, '{outcome}', pg_catalog.to_jsonb(v_applied));
    END IF;
    v_out := v_out || pg_catalog.jsonb_build_array(v_item);
  END LOOP;
  UPDATE public.qandeel_reply_intents r SET preference_outcomes = v_out, updated_at = CURRENT_TIMESTAMP
   WHERE r.source_turn_id = p_source_turn_id;
  RETURN QUERY SELECT 'CONFIRMED'::text, v_out;
END$$;

CREATE FUNCTION public.dismiss_my_reply_preferences_v1(p_source_turn_id uuid)
RETURNS TABLE (outcome text, preference_outcomes jsonb)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user uuid := (SELECT auth.uid());
  v_row public.qandeel_reply_intents;
  v_out jsonb;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'QANDEEL_AUTHENTICATION_REQUIRED' USING ERRCODE = '42501'; END IF;
  IF p_source_turn_id IS NULL THEN RAISE EXCEPTION 'QANDEEL_REPLY_INTENTS_INVALID' USING ERRCODE = '22023'; END IF;
  SELECT * INTO v_row FROM public.qandeel_reply_intents r
   WHERE r.source_turn_id = p_source_turn_id AND r.user_id = v_user FOR UPDATE;
  IF NOT FOUND OR NOT EXISTS (SELECT 1 FROM pg_catalog.jsonb_array_elements(v_row.preference_outcomes) e(i)
                               WHERE e.i ->> 'outcome' <> 'UNGROUNDED') THEN
    RETURN QUERY SELECT 'UNAVAILABLE'::text, NULL::jsonb; RETURN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.jsonb_array_elements(v_row.preference_outcomes) e(i) WHERE e.i ->> 'outcome' = 'PROPOSED') THEN
    RETURN QUERY SELECT 'ALREADY_SETTLED'::text, v_row.preference_outcomes; RETURN;
  END IF;
  SELECT pg_catalog.jsonb_agg(CASE WHEN e.i ->> 'outcome' = 'PROPOSED'
                                   THEN pg_catalog.jsonb_set(e.i, '{outcome}', '"DISMISSED"'::jsonb) ELSE e.i END ORDER BY e.n)
    INTO v_out FROM pg_catalog.jsonb_array_elements(v_row.preference_outcomes) WITH ORDINALITY e(i, n);
  UPDATE public.qandeel_reply_intents r SET preference_outcomes = v_out, updated_at = CURRENT_TIMESTAMP
   WHERE r.source_turn_id = p_source_turn_id;
  RETURN QUERY SELECT 'DISMISSED'::text, v_out;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 7. THE SHARED WORLD PREPARATION (v1.1 D-T9-1): the suggestion follows the invitation until the World exists.
--    Bound by the invitation COMMAND the person's app sent (0081 shared_world_invitation_commands), never by an
--    invitation id (the inviter has none). Read as WAITING until a World born from one of those invitations exists AND
--    the person is its current member; then its id. Nothing else about the invitation is ever answered.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.bind_my_prepared_world_suggestion_v1(
  p_source_turn_id uuid, p_command_id uuid, p_name text, p_purpose text)
RETURNS TABLE (outcome text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user uuid := (SELECT auth.uid());
  v_row public.qandeel_reply_intents;
  v_name text := nullif(btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')), '');
  v_purpose text := nullif(btrim(coalesce(p_purpose, '')), '');
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'QANDEEL_AUTHENTICATION_REQUIRED' USING ERRCODE = '42501'; END IF;
  IF p_source_turn_id IS NULL OR p_command_id IS NULL OR (v_name IS NULL AND v_purpose IS NULL)
     OR char_length(coalesce(v_name, '')) > 80 OR char_length(coalesce(v_purpose, '')) > 500
     OR coalesce(v_name, '') ~ '[[:cntrl:]]' OR coalesce(v_purpose, '') ~ '[\x01-\x09\x0b-\x1f\x7f]' THEN
    RAISE EXCEPTION 'QANDEEL_REPLY_INTENTS_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_row FROM public.qandeel_reply_intents r
   WHERE r.source_turn_id = p_source_turn_id AND r.user_id = v_user AND r.action_kind = 'SHARED_WORLD_INVITE' FOR UPDATE;
  IF NOT FOUND OR v_row.action_state = 'DISMISSED' OR v_row.shared_state IN ('USED', 'DISMISSED') THEN
    RETURN QUERY SELECT 'UNAVAILABLE'::text; RETURN;
  END IF;
  UPDATE public.qandeel_reply_intents r
     SET shared_name = v_name, shared_purpose = v_purpose, shared_state = 'BOUND',
         shared_command_ids = (SELECT coalesce(array_agg(c ORDER BY n), ARRAY[]::uuid[]) FROM (
           SELECT c, n FROM unnest(array_remove(r.shared_command_ids, p_command_id) || p_command_id) WITH ORDINALITY u(c, n)
            ORDER BY n DESC LIMIT 5) last5),
         updated_at = CURRENT_TIMESTAMP
   WHERE r.source_turn_id = p_source_turn_id;
  RETURN QUERY SELECT 'BOUND'::text;
END$$;

CREATE FUNCTION public.list_my_prepared_world_suggestions_v1()
RETURNS TABLE (source_turn_id uuid, name text, purpose text, world_id uuid)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user uuid := (SELECT auth.uid());
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'QANDEEL_AUTHENTICATION_REQUIRED' USING ERRCODE = '42501'; END IF;
  RETURN QUERY
    SELECT r.source_turn_id, r.shared_name, r.shared_purpose,
           (SELECT b.world_id
              FROM public.shared_world_invitation_commands c
              JOIN public.shared_world_direct_birth_events b ON b.invitation_id = c.invitation_id
             WHERE c.id = ANY (r.shared_command_ids) AND c.actor_user_id = v_user
               AND c.command_type = 'DIRECT_INVITATION_SUBMISSION'
               AND b.world_id IN (SELECT w.world_id FROM shared_private.list_own_shared_worlds_v1() w)
             ORDER BY b.occurred_at DESC LIMIT 1)
      FROM public.qandeel_reply_intents r
     WHERE r.user_id = v_user AND r.shared_state = 'BOUND'
     ORDER BY r.updated_at DESC, r.source_turn_id
     LIMIT 20;
END$$;

CREATE FUNCTION public.settle_my_prepared_world_suggestion_v1(p_source_turn_id uuid, p_outcome text)
RETURNS TABLE (outcome text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user uuid := (SELECT auth.uid());
  v_state text;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'QANDEEL_AUTHENTICATION_REQUIRED' USING ERRCODE = '42501'; END IF;
  IF p_source_turn_id IS NULL OR p_outcome IS NULL OR p_outcome NOT IN ('USED', 'DISMISSED') THEN
    RAISE EXCEPTION 'QANDEEL_REPLY_INTENTS_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT r.shared_state INTO v_state FROM public.qandeel_reply_intents r
   WHERE r.source_turn_id = p_source_turn_id AND r.user_id = v_user AND r.action_kind = 'SHARED_WORLD_INVITE' FOR UPDATE;
  IF NOT FOUND OR v_state IS NULL THEN RETURN QUERY SELECT 'UNAVAILABLE'::text; RETURN; END IF;
  IF v_state <> 'BOUND' THEN RETURN QUERY SELECT 'ALREADY_SETTLED'::text; RETURN; END IF;
  UPDATE public.qandeel_reply_intents r SET shared_state = p_outcome, updated_at = CURRENT_TIMESTAMP
   WHERE r.source_turn_id = p_source_turn_id;
  RETURN QUERY SELECT 'SETTLED'::text;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 8. OWNERSHIP AND ACL, every one explicit. The table and the private schema: no role. The owner doors: authenticated.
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
    'qandeel_reply_intent_private.norm_v1(text)',
    'qandeel_reply_intent_private.topic_names_v1(uuid)',
    'qandeel_reply_intent_private.topic_positions_v1(uuid,uuid)',
    'qandeel_reply_intent_private.resolve_topic_v1(uuid,uuid,text)',
    'qandeel_reply_intent_private.availability_v1()',
    'qandeel_reply_intent_private.text_ok_v1(jsonb,integer)',
    'qandeel_reply_intent_private.multiline_text_ok_v1(jsonb,integer)',
    'qandeel_reply_intent_private.keys_v1(jsonb)',
    'qandeel_reply_intent_private.preference_value_ok_v1(text,text)',
    'qandeel_reply_intent_private.action_valid_v1(text,jsonb)',
    'qandeel_reply_intent_private.action_available_v1(text)',
    'qandeel_reply_intent_private.reply_delivered_v1(uuid,uuid)',
    'public.read_my_qandeel_capability_availability_v1(uuid)',
    'public.list_my_reply_intents_v1(uuid[])',
    'public.open_my_reply_action_v1(uuid)',
    'public.dismiss_my_reply_action_v1(uuid)',
    'public.bind_my_prepared_world_suggestion_v1(uuid,uuid,text,text)',
    'public.list_my_prepared_world_suggestions_v1()',
    'public.settle_my_prepared_world_suggestion_v1(uuid,text)',
    'public.confirm_my_reply_preferences_v1(uuid)',
    'public.dismiss_my_reply_preferences_v1(uuid)',
    'public.server_record_reply_intents_v1(uuid,uuid,jsonb,jsonb,integer,boolean)'] LOOP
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
      'public.read_my_qandeel_capability_availability_v1(uuid)',
      'public.list_my_reply_intents_v1(uuid[])',
      'public.open_my_reply_action_v1(uuid)',
      'public.dismiss_my_reply_action_v1(uuid)',
      'public.bind_my_prepared_world_suggestion_v1(uuid,uuid,text,text)',
      'public.list_my_prepared_world_suggestions_v1()',
      'public.settle_my_prepared_world_suggestion_v1(uuid,text)',
      'public.confirm_my_reply_preferences_v1(uuid)',
      'public.dismiss_my_reply_preferences_v1(uuid)'] LOOP
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', fn);
    END LOOP;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION public.server_record_reply_intents_v1(uuid,uuid,jsonb,jsonb,integer,boolean) TO service_role;
  END IF;
END$$;

-- The account erasure removes every row (cascade from the account, the session and the turn).
INSERT INTO account_erasure_private.coverage_registry (relation, coverage) VALUES ('qandeel_reply_intents', 'ACCOUNT_CASCADE');

-- ---------------------------------------------------------------------------------------------------------------------
-- 9. DEPLOY GUARD: the shape this migration promises, checked where it is installed.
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
              AND has_function_privilege(r.rolname, 'public.server_record_reply_intents_v1(uuid,uuid,jsonb,jsonb,integer,boolean)', 'EXECUTE'))
     OR EXISTS (SELECT 1 FROM pg_roles r WHERE r.rolname = 'anon'
                 AND (has_function_privilege(r.rolname, 'public.read_my_qandeel_capability_availability_v1(uuid)', 'EXECUTE')
                      OR has_function_privilege(r.rolname, 'public.open_my_reply_action_v1(uuid)', 'EXECUTE')
                      OR has_function_privilege(r.rolname, 'public.dismiss_my_reply_action_v1(uuid)', 'EXECUTE')
                      OR has_function_privilege(r.rolname, 'public.list_my_reply_intents_v1(uuid[])', 'EXECUTE')
                      OR has_function_privilege(r.rolname, 'public.bind_my_prepared_world_suggestion_v1(uuid,uuid,text,text)', 'EXECUTE')
                      OR has_function_privilege(r.rolname, 'public.list_my_prepared_world_suggestions_v1()', 'EXECUTE')
                      OR has_function_privilege(r.rolname, 'public.settle_my_prepared_world_suggestion_v1(uuid,text)', 'EXECUTE')
                      OR has_function_privilege(r.rolname, 'public.confirm_my_reply_preferences_v1(uuid)', 'EXECUTE')
                      OR has_function_privilege(r.rolname, 'public.dismiss_my_reply_preferences_v1(uuid)', 'EXECUTE'))) THEN
    RAISE EXCEPTION 'RECOVERY-01 Task 9: a reply intents function is granted beyond its role';
  END IF;
  -- G3. The account erasure covers the ledger.
  IF NOT EXISTS (SELECT 1 FROM account_erasure_private.coverage_registry r
                  WHERE r.relation = 'qandeel_reply_intents' AND r.coverage = 'ACCOUNT_CASCADE') THEN
    RAISE EXCEPTION 'RECOVERY-01 Task 9: the reply intents ledger is not in the account erasure coverage';
  END IF;
  -- G4. The comparison of words keeps Arabic letters (a host whose collation would drop them must not install this).
  IF qandeel_reply_intent_private.norm_v1('مِن دلوقتي، اتكلم بالمصريّ!') <> 'من دلوقتي اتكلم بالمصري' THEN
    RAISE EXCEPTION 'RECOVERY-01 Task 9: the word comparison does not keep Arabic letters';
  END IF;
END$$;

COMMIT;
