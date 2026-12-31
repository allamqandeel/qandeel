-- R3 WP3 (QAN-BL-CONV-02): the person's whole list of conversations, however many years it holds. Forward only.
-- list_conversation_sessions_v1 (0197, 0247) answered the newest 100 at most, so an older conversation could not be reached, and it counted and
-- quoted every conversation before keeping one page. v2 finds the page first (one indexed step per conversation) and reads only that page's rows.
-- A conversation nothing was ever said, recorded, called or named in is not listed (they were recorded when the app was merely opened); nothing is deleted.
-- Owner scope and 0247's bar are v1's. v1 is retired from every role: one read path. No table is created or changed.
CREATE FUNCTION public.list_conversation_sessions_v2(p_limit integer, p_before_at timestamptz DEFAULT NULL, p_before_id uuid DEFAULT NULL)
RETURNS TABLE (
  id uuid, status text, channel text, created_at timestamptz, updated_at timestamptz, last_activity_at timestamptz,
  closed_at timestamptz, client_request_id text, title text, title_at timestamptz, opening text,
  last_turn_at timestamptz, turn_count integer, listed_at timestamptz
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE u uuid := auth.uid();
BEGIN
  IF u IS NULL THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE = '42501'; END IF;
  IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100 OR (p_before_at IS NULL) <> (p_before_id IS NULL) THEN
    RAISE EXCEPTION 'INVALID_PAGE' USING ERRCODE = '22023'; END IF;
  RETURN QUERY
    WITH page AS MATERIALIZED (
      SELECT s.id, n.last_turn_at, coalesce(n.last_turn_at, s.created_at) AS listed_at
        FROM public.conversation_sessions s
        LEFT JOIN LATERAL (SELECT c.created_at AS last_turn_at FROM public.conversation_turns c
                            WHERE c.session_id = s.id AND c.user_id = s.user_id ORDER BY c.created_at DESC, c.id DESC LIMIT 1) n ON true
       WHERE s.user_id = u
         AND (n.last_turn_at IS NOT NULL
              OR EXISTS (SELECT 1 FROM public.conversation_session_titles l WHERE l.session_id = s.id AND l.user_id = s.user_id)
              OR EXISTS (SELECT 1 FROM voice_private.calls k WHERE k.session_id = s.id AND k.user_id = s.user_id)
              OR EXISTS (SELECT 1 FROM voice_private.recordings r WHERE r.session_id = s.id AND r.user_id = s.user_id AND r.recording_state <> 'DISCARDED'))
         AND (p_before_id IS NULL OR (coalesce(n.last_turn_at, s.created_at), s.id) < (p_before_at, p_before_id))
         AND NOT cognition_private.subject_barred_v1(u, 'SESSION', s.id)
       ORDER BY 3 DESC, 1 DESC
       LIMIT p_limit)
    SELECT s.id, s.status, s.channel, s.created_at, s.updated_at, s.last_activity_at, s.closed_at, s.client_request_id,
           t.title, t.created_at, o.opening, p.last_turn_at, a.turn_count, p.listed_at
      FROM page p
      JOIN public.conversation_sessions s ON s.id = p.id
      LEFT JOIN LATERAL (
        SELECT l.title, l.created_at FROM public.conversation_session_titles l
         WHERE l.session_id = s.id AND l.user_id = s.user_id
         ORDER BY l.id DESC LIMIT 1) t ON true
      LEFT JOIN LATERAL (
        SELECT left(btrim(regexp_replace(c.content, '\s+', ' ', 'g')), 120) AS opening FROM public.conversation_turns c
         WHERE c.session_id = s.id AND c.user_id = s.user_id AND c.role = 'USER'
         ORDER BY c.created_at ASC, c.id ASC LIMIT 1) o ON true
      CROSS JOIN LATERAL (
        SELECT count(*)::integer AS turn_count FROM public.conversation_turns c
         WHERE c.session_id = s.id AND c.user_id = s.user_id) a
     ORDER BY p.listed_at DESC, p.id DESC;
END$$;

DO $$
DECLARE r text;
BEGIN
  ALTER FUNCTION public.list_conversation_sessions_v2(integer, timestamptz, uuid) OWNER TO postgres;
  REVOKE ALL ON FUNCTION public.list_conversation_sessions_v2(integer, timestamptz, uuid) FROM PUBLIC;
  FOREACH r IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
    IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = r) THEN
      EXECUTE format('REVOKE ALL ON FUNCTION public.list_conversation_sessions_v2(integer, timestamptz, uuid) FROM %I', r);
      EXECUTE format('REVOKE ALL ON FUNCTION public.list_conversation_sessions_v1(integer) FROM %I', r);
    END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'authenticated') THEN
    GRANT EXECUTE ON FUNCTION public.list_conversation_sessions_v2(integer, timestamptz, uuid) TO authenticated;
  END IF;
END$$;
