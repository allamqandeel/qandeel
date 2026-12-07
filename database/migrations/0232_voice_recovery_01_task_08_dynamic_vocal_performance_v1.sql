-- RECOVERY-01 Task 8 — Dynamic Vocal Performance: the speech channel of a voice-note reply keeps the brain's PERFORMANCE
-- (the reply's language, its short performance directions at offsets in the reply, and the turn's Safety constraint)
-- instead of one of six fixed expressions.
--
-- Product authority: the Product Owner's Authorized Implementation Directive for Task 8 Phase B (2026-12-07): QANDEEL speaks
-- in Gemini TTS's en-us-cruz voice with the approved compact identity, and the six-expression selection is replaced by
-- concise natural-language performance direction written by the existing main brain in the same generation. The
-- implementation record is docs/e2e/QANDEEL_RECOVERY_01_TASK_08_DYNAMIC_VOCAL_PERFORMANCE_IMPLEMENTATION_RECORD_v1.md; the
-- controlled amendment is docs/canonical-authority/connected-worlds-v2/architecture/
-- QANDEEL_RECOVERY-01_TASK-08_DYNAMIC_VOCAL_PERFORMANCE_CONTROLLED_AMENDMENT_v1.0.md.
--
-- ## What is changed
--
--   A. voice_private.reply_speech_hints gains `performance jsonb` (validated by reply_speech_performance_valid_v1: exactly
--      {language, sensitive, directions}; language null or a BCP 47 tag; at most 4 directions, each {at, text} with
--      strictly increasing offsets and 1-120 characters of plain text). `expression` is no longer required; its CHECK
--      (the six values) stays, so an existing value stays readable as history. A row carries a performance or an
--      expression. Speech-only, exactly like the hints: never part of a conversation unit, Memory, history, Replay or any
--      intelligence read; no spoken text.
--   B. Every existing row is converted ONCE: its expression becomes a performance whose one direction, at the start of the
--      reply, is that expression's approved S-01 ... S-06 style sentence verbatim (language unstated, not sensitive). The
--      expression value itself is kept unchanged.
--   C. public.server_record_reply_speech_channel_v2 (service_role): the v1 checks (owner, completed voice-note reply,
--      hints inside the reply, idempotent first-write-wins), with a valid performance whose every direction lies inside
--      the reply.
--   D. public.server_read_reply_speech_performance_v1 (service_role): the owner's reply's performance, or null. Costless;
--      Listen reads it after its own eligibility read and after each admission.
--   E. public.server_record_reply_speech_channel_v1 (the six expressions) is RETIRED: revoked from every role. Its body is
--      unchanged; nothing in the API calls it.
--
-- ## What is deliberately NOT here
--
--   * No gate is opened; nothing is applied to a hosted database by this change; no earlier statement is replaced.
--   * No audio is touched: recordings, Replay audio, exports and the temporary Listen store are unchanged. Old replies are
--     never re-synthesized by this migration.
--   * The v1 reads (server_read_reply_for_listen_v1, server_admit_reply_speech_synthesis_v1) keep returning their
--     `expression` column (CALM where none); the API no longer uses it.

BEGIN;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE PERFORMANCE SHAPE.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION voice_private.reply_speech_performance_valid_v1(p_performance jsonb) RETURNS boolean
LANGUAGE sql IMMUTABLE PARALLEL SAFE SET search_path = '' AS $$
  SELECT p_performance IS NOT NULL AND pg_catalog.jsonb_typeof(p_performance) = 'object'
     AND (SELECT count(*) FROM pg_catalog.jsonb_object_keys(p_performance)) = 3
     AND pg_catalog.jsonb_typeof(p_performance -> 'language') IN ('null', 'string')
     AND (pg_catalog.jsonb_typeof(p_performance -> 'language') = 'null'
          OR (char_length(p_performance ->> 'language') <= 16
              AND (p_performance ->> 'language') ~ '^[a-z]{2,3}(-[A-Za-z0-9]{2,8}){0,2}$'))
     AND pg_catalog.jsonb_typeof(p_performance -> 'sensitive') = 'boolean'
     AND pg_catalog.jsonb_typeof(p_performance -> 'directions') = 'array'
     AND pg_catalog.jsonb_array_length(p_performance -> 'directions') <= 4
     AND NOT EXISTS (
       SELECT 1 FROM pg_catalog.jsonb_array_elements(p_performance -> 'directions') e(d)
        WHERE pg_catalog.jsonb_typeof(e.d) <> 'object'
           OR (SELECT count(*) FROM pg_catalog.jsonb_object_keys(e.d)) <> 2
           OR pg_catalog.jsonb_typeof(e.d -> 'at') <> 'number' OR (e.d ->> 'at') !~ '^[0-9]{1,6}$'
           OR pg_catalog.jsonb_typeof(e.d -> 'text') <> 'string'
           OR char_length(e.d ->> 'text') NOT BETWEEN 1 AND 120
           OR (e.d ->> 'text') <> pg_catalog.btrim(e.d ->> 'text')
           OR (e.d ->> 'text') ~ '[][|<>\x01-\x1f\x7f-\x9f]')
     AND NOT EXISTS (
       SELECT 1 FROM pg_catalog.jsonb_array_elements(p_performance -> 'directions') WITH ORDINALITY a(d, i)
         JOIN pg_catalog.jsonb_array_elements(p_performance -> 'directions') WITH ORDINALITY b(d, i) ON b.i = a.i + 1
        WHERE (b.d ->> 'at') ~ '^[0-9]{1,6}$' AND (a.d ->> 'at') ~ '^[0-9]{1,6}$'
          AND (b.d ->> 'at')::integer <= (a.d ->> 'at')::integer)
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. THE COLUMN, AND THE ONE CONVERSION OF EXISTING ROWS.
-- ---------------------------------------------------------------------------------------------------------------------
ALTER TABLE voice_private.reply_speech_hints
  ALTER COLUMN expression DROP NOT NULL,
  ADD COLUMN performance jsonb,
  ADD CONSTRAINT reply_speech_hints_performance_check
    CHECK (performance IS NULL OR voice_private.reply_speech_performance_valid_v1(performance)),
  ADD CONSTRAINT reply_speech_hints_channel_check CHECK (performance IS NOT NULL OR expression IS NOT NULL);

-- The approved S-01 ... S-06 style sentences (S8B-04 record, APPROVED 2026-11-01), verbatim, as the one direction.
UPDATE voice_private.reply_speech_hints h
   SET performance = pg_catalog.jsonb_build_object(
         'language', NULL, 'sensitive', false,
         'directions', pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object('at', 0, 'text', CASE h.expression
           WHEN 'CALM' THEN 'warm, friendly and natural, like a close friend talking casually; relaxed pace'
           WHEN 'JOY' THEN 'warm and genuinely happy for a friend, natural, never over the top'
           WHEN 'PLAYFUL' THEN 'teasing gently, joking, smiling'
           WHEN 'SURPRISE' THEN 'amazed, light and friendly'
           WHEN 'EMPATHY' THEN 'gentle and caring, at a natural pace, not dramatic'
           WHEN 'SERIOUS' THEN 'calm, clear and steady, serious without being cold' END)))
 WHERE h.performance IS NULL AND h.expression IS NOT NULL;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. THE CHANNEL WRITE v2 (service_role, after the reply is committed). Idempotent; a reply that is not the owner's
--    voice-note reply records nothing. The gate and consent are not read here: the channel is part of the reply.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.server_record_reply_speech_channel_v2(p_user_id uuid, p_assistant_turn_id uuid, p_performance jsonb,
  p_hints jsonb) RETURNS TABLE (outcome text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_reply public.conversation_turns;
BEGIN
  IF p_user_id IS NULL OR p_assistant_turn_id IS NULL
     OR NOT voice_private.reply_speech_performance_valid_v1(p_performance)
     OR NOT voice_private.reply_speech_hints_valid_v1(p_hints) THEN
    RAISE EXCEPTION 'VOICE_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_reply FROM public.conversation_turns t
   WHERE t.id = p_assistant_turn_id AND t.user_id = p_user_id AND t.role = 'ASSISTANT' AND t.status = 'COMPLETED';
  IF NOT FOUND OR v_reply.source_turn_id IS NULL OR NOT EXISTS (
       SELECT 1 FROM public.conversation_turn_voice_sources vs
        WHERE vs.turn_id = v_reply.source_turn_id AND vs.user_id = p_user_id
          AND vs.source_role = 'USER' AND vs.source_modality = 'VOICE_NOTE') THEN
    RETURN QUERY SELECT 'NOT_VOICE_REPLY'::text; RETURN;
  END IF;
  -- Every hint and every direction must name an offset inside the reply.
  IF EXISTS (SELECT 1 FROM pg_catalog.jsonb_array_elements(p_hints) e(h)
              WHERE (e.h ->> 'offset')::integer >= char_length(v_reply.content))
     OR EXISTS (SELECT 1 FROM pg_catalog.jsonb_array_elements(p_performance -> 'directions') e(d)
                 WHERE (e.d ->> 'at')::integer >= char_length(v_reply.content)) THEN
    RAISE EXCEPTION 'VOICE_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  INSERT INTO voice_private.reply_speech_hints (assistant_turn_id, user_id, expression, performance, hints)
  VALUES (p_assistant_turn_id, p_user_id, NULL, p_performance, p_hints)
  ON CONFLICT ON CONSTRAINT reply_speech_hints_pk DO NOTHING;
  IF FOUND THEN RETURN QUERY SELECT 'RECORDED'::text; RETURN; END IF;
  RETURN QUERY SELECT 'ALREADY_RECORDED'::text;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. THE PERFORMANCE READ (service_role): the owner's reply's performance, or null. Reads no audio, costs nothing.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.server_read_reply_speech_performance_v1(p_user_id uuid, p_assistant_turn_id uuid)
RETURNS TABLE (performance jsonb)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF p_user_id IS NULL OR p_assistant_turn_id IS NULL THEN RAISE EXCEPTION 'VOICE_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  RETURN QUERY
    SELECT h.performance
      FROM (SELECT 1) one
      LEFT JOIN voice_private.reply_speech_hints h ON h.assistant_turn_id = p_assistant_turn_id AND h.user_id = p_user_id;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. OWNERSHIP AND ACL: the new functions postgres-owned and revoked from every role; the server_* definers granted to
--    service_role only. The retired v1 writer is revoked from every role (its body unchanged).
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  fn text;
  r text;
BEGIN
  FOREACH fn IN ARRAY ARRAY[
    'voice_private.reply_speech_performance_valid_v1(jsonb)',
    'public.server_record_reply_speech_channel_v2(uuid,uuid,jsonb,jsonb)',
    'public.server_read_reply_speech_performance_v1(uuid,uuid)',
    'public.server_record_reply_speech_channel_v1(uuid,uuid,text,jsonb)'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
    FOREACH r IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM %I', fn, r);
      END IF;
    END LOOP;
    IF fn LIKE 'public.server\_%' AND fn NOT LIKE '%\_channel\_v1(%'
       AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', fn);
    END IF;
  END LOOP;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. DEPLOY GUARD: the shape this migration promises, checked where it is installed.
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
BEGIN
  -- G1. All four capability scopes are still closed: this migration opens nothing.
  IF (SELECT count(*) FROM voice_private.voice_launch_capability_states s
       WHERE s.feature_flag_state = 'DISABLED' AND s.launch_requirements_state = 'UNSATISFIED') <> 4
     OR (SELECT count(*) FROM voice_private.voice_launch_capability_states) <> 4 THEN
    RAISE EXCEPTION 'RECOVERY-01 Task 8: every voice capability scope must remain DISABLED / UNSATISFIED';
  END IF;
  -- G2. Every row carries a valid performance (the conversion left none behind).
  IF EXISTS (SELECT 1 FROM voice_private.reply_speech_hints h WHERE h.performance IS NULL) THEN
    RAISE EXCEPTION 'RECOVERY-01 Task 8: a speech channel row was left without a performance';
  END IF;
  -- G3. The v1 writer is no role's; v2 and the read are service_role's only.
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') AND (
       has_function_privilege('service_role', 'public.server_record_reply_speech_channel_v1(uuid,uuid,text,jsonb)', 'EXECUTE')
       OR NOT has_function_privilege('service_role', 'public.server_record_reply_speech_channel_v2(uuid,uuid,jsonb,jsonb)', 'EXECUTE')
       OR NOT has_function_privilege('service_role', 'public.server_read_reply_speech_performance_v1(uuid,uuid)', 'EXECUTE')) THEN
    RAISE EXCEPTION 'RECOVERY-01 Task 8: the speech channel definers are not granted as promised';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r WHERE r.rolname IN ('anon', 'authenticated')
              AND (has_function_privilege(r.rolname, 'public.server_record_reply_speech_channel_v2(uuid,uuid,jsonb,jsonb)', 'EXECUTE')
                   OR has_function_privilege(r.rolname, 'public.server_read_reply_speech_performance_v1(uuid,uuid)', 'EXECUTE')
                   OR has_function_privilege(r.rolname, 'public.server_record_reply_speech_channel_v1(uuid,uuid,text,jsonb)', 'EXECUTE'))) THEN
    RAISE EXCEPTION 'RECOVERY-01 Task 8: a client role can execute a speech channel definer';
  END IF;
END$$;

COMMIT;
