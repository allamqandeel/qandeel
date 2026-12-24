-- 0302 - ISR-01 ARC 2 / Stage 5: what was heard uncertainly is told to Luna, word by word, and is hers to weigh (PO, 2026-12-24).
--
-- Until now one word below the hearing threshold took the whole contribution out of what could be learned, put right or ended, and
-- the voice band of a whole message decided which operations it allowed (0186, written for the capture of one message). On the
-- unified path (cognition_private.learn_*_v1 serve nobody else) this migration replaces both by information:
-- 1. THE WORDS. A unit, a text about to be read and the message being answered carry the words the transcription was unsure of.
-- 2. NO BAND DECIDES. What a voice message teaches, corrects, ends or names is written as Luna understood it. It keeps its
--    provenance (MACHINE_ASR, its band's score), and a voice message still never forgets by itself and is never a typed confirmation.
-- 3. WHAT CAME BACK. A fact that ended and is true again is a new current fact; its wording equal to the ended one no longer swallows it.
-- The previous path, the bands, the hearing maps, consent, forgetting and Replay are unchanged.

CREATE FUNCTION pg_temp.isr01_0302_edit(p_function regprocedure, p_edits jsonb) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.replace(pg_catalog.pg_get_functiondef(p_function), E'\r', '');
  v_n integer;
  e jsonb;
BEGIN
  FOR e IN SELECT x FROM pg_catalog.jsonb_array_elements(p_edits) x LOOP
    v_n := (length(v_def) - length(replace(v_def, e ->> 'from', ''))) / length(e ->> 'from');
    IF v_n <> coalesce((e ->> 'count')::integer, 1) THEN RAISE EXCEPTION 'ISR01_0302 % anchor found % times: %', p_function, v_n, e ->> 'from'; END IF;
    v_def := replace(v_def, e ->> 'from', e ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE WORDS
-- ---------------------------------------------------------------------------------------------------------------------
-- The words of a text at the doubtful positions of its hearing (0239: code points, half-open), each once, in order.
CREATE FUNCTION cognition_private.heard_unsurely_v1(p_text text, p_starts integer[], p_ends integer[]) RETURNS text[]
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT coalesce(pg_catalog.array_agg(w.word ORDER BY w.at), '{}') FROM (
    SELECT pg_catalog.btrim(pg_catalog.substr(p_text, x.s + 1, x.e - x.s)) AS word, min(x.o) AS at
      FROM ROWS FROM (pg_catalog.unnest(p_starts), pg_catalog.unnest(p_ends)) WITH ORDINALITY x(s, e, o)
     WHERE x.e > x.s GROUP BY 1) w WHERE w.word <> ''
$$;
REVOKE ALL ON FUNCTION cognition_private.heard_unsurely_v1(text, integer[], integer[]) FROM PUBLIC, anon, authenticated, service_role;

-- The units of a reflection: `hearingDoubtful` is still 0275's own fenced answer; the words are given instead of it, never of a
-- unit whose words are withheld.
SELECT pg_temp.isr01_0302_edit('cognition_private.reflection_units_v1(uuid,uuid[])', jsonb_build_array(jsonb_build_object(
  'from', $q$'hearingDoubtful', (e ->> 'hearingDoubtful')::boolean,$q$,
  'to', $q$'heardUnsurely', CASE WHEN (e ->> 'hearingDoubtful')::boolean AND NOT cognition_private.unit_withheld_v1(p_user_id, u.id)
               THEN (SELECT to_jsonb(cognition_private.heard_unsurely_v1(u.committed_text, h.doubtful_starts, h.doubtful_ends))
                       FROM cognition_private.unit_hearing_confidences h WHERE h.unit_id = u.id AND h.user_id = p_user_id) ELSE '[]' END,$q$)));

-- What is about to be read: 0272's preview decides, behind its own fences, which texts have a hearing; this adds their words.
CREATE FUNCTION public.server_preview_heard_unsurely_v1(p_user_id uuid, p_units jsonb) RETURNS TABLE (ref text, words text[])
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT p.ref, cognition_private.heard_unsurely_v1(pg_catalog.substr(t.content, x.s + 1, x.e - x.s), h.doubtful_starts, h.doubtful_ends)
    FROM public.server_preview_unit_hearing_v1(p_user_id, p_units) p
    JOIN LATERAL (SELECT (u ->> 'turnId')::uuid AS turn_id, (u ->> 'spanStart')::integer AS s, (u ->> 'spanEnd')::integer AS e
                    FROM pg_catalog.jsonb_array_elements(p_units) u WHERE u ->> 'ref' = p.ref) x ON true
    JOIN public.conversation_turns t ON t.id = x.turn_id AND t.user_id = p_user_id
   CROSS JOIN LATERAL cognition_private.hearing_span_summary_v1(cognition_private.heard_map_for_turn_v1(t.id), x.s, x.e) h
   WHERE p.doubtful
$$;
REVOKE ALL ON FUNCTION public.server_preview_heard_unsurely_v1(uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.server_preview_heard_unsurely_v1(uuid, jsonb) TO service_role;

-- The message a reply is about to answer, in the read the reply already makes (no further request): the person's own words, their
-- hearing while the recording is held.
SELECT pg_temp.isr01_0302_edit('public.server_reply_continuity_v1(uuid,uuid,text)', jsonb_build_array(
  jsonb_build_object('from', $q$  v_forgotten jsonb;
$q$, 'to', $q$  v_forgotten jsonb;
  v_heard jsonb;
$q$),
  jsonb_build_object('from', $q$  RETURN v_history || pg_catalog.jsonb_build_object('outcomes',$q$, 'to', $q$  SELECT to_jsonb(cognition_private.heard_unsurely_v1(t.content, h.doubtful_starts, h.doubtful_ends)) INTO v_heard
    FROM (SELECT x.id, x.content FROM public.conversation_turns x WHERE x.session_id = p_session_id AND x.user_id = p_user_id AND x.role = 'USER'
           ORDER BY x.created_at DESC, x.id DESC LIMIT 1) t
    JOIN public.conversation_turn_voice_sources vs ON vs.turn_id = t.id AND vs.user_id = p_user_id AND vs.source_role = 'USER'
   CROSS JOIN LATERAL cognition_private.heard_map_for_turn_v1(t.id) m
   CROSS JOIN LATERAL cognition_private.hearing_span_summary_v1(m, 0, char_length(t.content)) h
   WHERE m.user_id = p_user_id AND m.text_sha256 = pg_catalog.sha256(pg_catalog.convert_to(t.content, 'UTF8')) AND h.doubtful_count > 0;
  RETURN v_history || CASE WHEN v_heard IS NULL THEN '{}'::jsonb ELSE pg_catalog.jsonb_build_object('heardUnsurely', v_heard) END || pg_catalog.jsonb_build_object('outcomes',$q$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. NO BAND DECIDES
-- ---------------------------------------------------------------------------------------------------------------------
DO $do$
DECLARE
  v_write regprocedure := (SELECT p.oid::regprocedure FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'cognition_private' AND p.proname = 'learn_write_v1');
  v_core regprocedure := (SELECT p.oid::regprocedure FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'cognition_private' AND p.proname = 'learn_core_v1');
  v_def text := pg_catalog.replace(pg_catalog.pg_get_functiondef(v_write), E'\r', '');
  v_from integer;
  v_to integer;
BEGIN
  -- The voice block of the write, whole, between its own first and last lines.
  v_from := strpos(v_def, '    v_confidence := voice_private.machine_asr_memory_confidence_v1(v_band);');
  v_to := strpos(v_def, $q$FROM unnest(v_uncertain) u(token)))
    THEN
$q$);
  IF v_from = 0 OR v_to <= v_from THEN RAISE EXCEPTION 'ISR01_0302 the voice block of % was not found', v_write; END IF;
  v_def := pg_catalog.substr(v_def, 1, v_from - 1) || $q$    -- ISR-01 0302: which words were doubtful was told to Luna, and what they allow is hers to say. The score is provenance
    -- (0186's own; the lowest band, which had none because it could write nothing, has the next step down).
    v_confidence := coalesce(voice_private.machine_asr_memory_confidence_v1(v_band), 0.60);
    IF forget_count > 0 OR confirmed_count > 0
    THEN
$q$ || pg_catalog.substr(v_def, v_to + length($q$FROM unnest(v_uncertain) u(token)))
    THEN
$q$));
  EXECUTE v_def;
  -- 3. WHAT CAME BACK: only a Memory that still holds is "already known" (the person's own, and someone else's).
  PERFORM pg_temp.isr01_0302_edit(v_write, jsonb_build_array(
    jsonb_build_object('from', $q$         AND public.memory_equivalence_key_v1(m.content) = new_key
         AND coalesce(public.memory_subject_v1(execution_row.user_id, m.id), 'SELF') = 'SELF'$q$,
      'to', $q$         AND public.memory_equivalence_key_v1(m.content) = new_key
         AND NOT EXISTS (SELECT 1 FROM public.memory_retrieval_profiles e WHERE e.memory_id = m.id AND e.ended_at IS NOT NULL)
         AND coalesce(public.memory_subject_v1(execution_row.user_id, m.id), 'SELF') = 'SELF'$q$),
    jsonb_build_object('from', $q$           AND public.memory_equivalence_key_v1(m.content) = new_key);
    END IF;$q$,
      'to', $q$           AND public.memory_equivalence_key_v1(m.content) = new_key
           AND NOT EXISTS (SELECT 1 FROM public.memory_retrieval_profiles e WHERE e.memory_id = m.id AND e.ended_at IS NOT NULL));
    END IF;$q$)));
  -- The person a correction names, by voice as in writing.
  PERFORM pg_temp.isr01_0302_edit(v_core, jsonb_build_array(jsonb_build_object('from', $q$
        labels_given := false;$q$, 'to', $q$
        NULL; -- ISR-01 0302: heard uncertainly is not refused; Luna was told which words$q$)));
END$do$;
SELECT pg_temp.isr01_0302_edit('cognition_private.apply_capture_person_labels_v1(uuid,uuid[],uuid[],uuid[],text[],text[])', jsonb_build_array(jsonb_build_object(
  'from', $q$  IF EXISTS (SELECT 1 FROM public.conversation_turn_voice_sources vs$q$,
  'to', $q$  IF NOT cognition_private.unified_v1(x.user_id) /* ISR-01 0302 */ AND EXISTS (SELECT 1 FROM public.conversation_turn_voice_sources vs$q$)));

-- What a voice message put right is right from that message on, whatever its band.
SELECT pg_temp.isr01_0302_edit('public.server_apply_read_updates_v1(uuid,uuid,jsonb)', jsonb_build_array(jsonb_build_object(
  'from', $q$  IF EXISTS (SELECT 1 FROM public.conversation_turn_voice_sources v WHERE v.turn_id = p_turn_id AND v.asr_confidence_band IS DISTINCT FROM 'HIGH') THEN RETURN 'NO_OP'; END IF;
$q$, 'to', '')));
