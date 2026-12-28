-- 0312 - ISR-01 ARC 2, QAN-BL-INTEL-52 (PO, 2026-12-26): WHAT A REPLY MAY CARRY FOLLOWS THE PERMISSION IN FORCE.
--
-- What went wrong. When a person withdraws their cognitive-analysis consent, what is stored about them is no longer given to a model (0236,
-- 0292). But the conversation is, and in it stand replies that the APP wrote about that same knowledge: "I now remember A instead of B", the list
-- of everything remembered, "which of these do you mean?", and the question a reply asked before a correction or a forgetting. They went on
-- telling the model what it may no longer use.
--
-- 1. While the consent is withdrawn, those replies reach a model as the mark that already stands for removed words (0297). They are known by
--    their record - the Memory command their message has - never by their words. The person's own messages, every other reply, the conversation
--    the person sees, Replay and the records themselves are as they were; when the consent is given again, so are these replies.
-- 2. A reply asks for the permission once: whether what analysis learned may reach its provider (0257's answer), where the consent stands, and
--    whether it was withdrawn just now. It takes the place of the 0257 call; nothing is read more often.
--
-- 0311 belongs to a local candidate that is not accepted (Stage 7). Additive. Local only: not run anywhere hosted.

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE APP'S REPLIES ABOUT WHAT IS STORED
-- ---------------------------------------------------------------------------------------------------------------------
-- True for the reply to a message that has a Memory command, while the person's consent bars the use of what is stored. The one that is still given is
-- a question ANDEEL asked after the withdrawal: it was written without that knowledge, and its record is opened after the reply is kept
-- (0293), where the app's own reply and its record are one act. Any doubt withholds. The permission is looked up only for a reply that has such a
-- record: a conversation is mostly other messages.
CREATE FUNCTION cognition_private.memory_exchange_withheld_v1(p_user_id uuid, p_turn_id uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT CASE WHEN EXISTS (
    SELECT 1 FROM public.conversation_turns a
      JOIN public.memory_control_commands c ON c.source_turn_id = a.source_turn_id AND c.user_id = a.user_id
     WHERE a.id = p_turn_id AND a.user_id = p_user_id AND a.role = 'ASSISTANT'
       AND NOT coalesce(c.outcome = 'CLARIFICATION_REQUIRED' AND c.answers_command_id IS NULL AND c.created_at > a.created_at
             AND (SELECT u.created_at FROM public.conversation_turns u WHERE u.id = a.source_turn_id)
               > (SELECT h.withdrawn_at FROM cognition_private.consent_heads h WHERE h.user_id = p_user_id), false))
  THEN NOT cognition_private.knowledge_usable_for_v1(p_user_id) ELSE false END
$$;

-- Every reader of the conversation for a model takes its words from here: a typed turn and a voice note (server_withheld_words_v1), a live call
-- (public.shown_words_v1), what was said elsewhere, and what follows an opening message.
CREATE OR REPLACE FUNCTION cognition_private.shown_words_v1(p_user_id uuid, p_turn_id uuid, p_content text) RETURNS text
LANGUAGE plpgsql STABLE SET search_path = '' AS $$
BEGIN -- plpgsql keeps its plan: it is asked once for every message of a conversation
  IF p_content IS NOT NULL AND cognition_private.memory_exchange_withheld_v1(p_user_id, p_turn_id) THEN RETURN cognition_private.withheld_mark_v1(); END IF;
  RETURN cognition_private.shown_words_but_v1(p_user_id, p_turn_id, p_content, NULL);
END
$$;

CREATE FUNCTION pg_temp.isr01_0312_edit(p_function regprocedure, p_from text, p_to text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_definition text := replace(pg_get_functiondef(p_function), E'\r', '');
BEGIN
  IF (length(v_definition) - length(replace(v_definition, p_from, ''))) / length(p_from) <> 1 THEN
    RAISE EXCEPTION '0312: % is not the text this migration edits', p_function;
  END IF;
  EXECUTE replace(v_definition, p_from, p_to);
END$$;
SELECT pg_temp.isr01_0312_edit('public.server_withheld_words_v1(uuid,uuid)'::regprocedure,
  'IF NOT cognition_private.forgetting_confirmed_v1(p_user_id) THEN RETURN; END IF;',
  'IF NOT cognition_private.forgetting_confirmed_v1(p_user_id) AND cognition_private.knowledge_usable_for_v1(p_user_id) THEN RETURN; END IF; /* ISR-01 (0312) */');
DROP FUNCTION pg_temp.isr01_0312_edit(regprocedure, text, text);

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. THE PERMISSION A REPLY IS WRITTEN UNDER
-- ---------------------------------------------------------------------------------------------------------------------
-- `justWithdrawn`: something that was read for the reply being prepared may be from before the withdrawal. Five minutes is longer than any reply
-- is prepared; past it, no reply can hold an older reading.
CREATE FUNCTION public.server_reply_permission_v1(p_user_id uuid, p_provider text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_head cognition_private.consent_heads;
  v_state text;
BEGIN
  IF p_user_id IS NULL OR p_provider IS NULL THEN RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  SELECT * INTO v_head FROM cognition_private.consent_heads h WHERE h.user_id = p_user_id;
  -- no head yet: a person who never acted, as 0235's defaults state them (the same reading as 0257's)
  IF NOT FOUND THEN v_head.user_id := p_user_id; v_head.consent_state := 'NOT_GRANTED'; v_head.epoch := 1; END IF;
  v_state := cognition_private.state_of_v1(v_head);
  RETURN pg_catalog.jsonb_build_object('covered', public.server_cognitive_provider_covered_v1(p_user_id, p_provider), 'state', v_state,
    'justWithdrawn', v_state = 'WITHDRAWN' AND coalesce(v_head.withdrawn_at > pg_catalog.clock_timestamp() - interval '5 minutes', true));
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. WHO MAY CALL
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT p.oid::regprocedure::text AS f, n.nspname AS s FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
            WHERE (n.nspname = 'cognition_private' AND p.proname = 'memory_exchange_withheld_v1') OR (n.nspname = 'public' AND p.proname = 'server_reply_permission_v1') LOOP
    EXECUTE pg_catalog.format('ALTER FUNCTION %s OWNER TO postgres', r.f);
    EXECUTE pg_catalog.format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role', r.f);
    IF r.s = 'public' THEN EXECUTE pg_catalog.format('GRANT EXECUTE ON FUNCTION %s TO service_role', r.f); END IF;
  END LOOP;
END$$;

NOTIFY pgrst, 'reload schema';
