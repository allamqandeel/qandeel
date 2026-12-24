-- 0296 - ISR-01 ARC 2 / Stage 5, Step 1 "Lean Reply" (Product Owner decision, 2026-12-23): three facts the Personal reply's
--        one read (0292) did not answer. No table, no row and no fence changes.
--
--   nearest       the person's servable Memories in the order of nearness to this message: how near the meaning is and which
--                 of its words they share, a word that few of the person's Memories carry counting for more, both measured
--                 against the person's own Memories. It is an ORDER, not a cut: what 0243's search finds is still found.
--                 Only where the person's retrieval is ACTIVE, exactly as that search; empty otherwise.
--   saidIn        for a Memory whose every source is a turn of a conversation: the digests of those turns' own words. The
--                 server compares them with the conversation the request already carries; they are never sent to a model.
--                 NULL whenever anything else went into it - a correction, a merge, another Memory, a restatement, a source
--                 that is not known - because then the turn alone does not say what the Memory says.
--   basisChanged  for a Reading: something it rests on has ended since it was formed or last weighed again. It is told, never acted on: the
--                 Reading keeps its standing, and what to make of the change is Luna's.

CREATE FUNCTION pg_temp.isr01_0296_edit(p_function regprocedure, p_edits jsonb) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.replace(pg_catalog.pg_get_functiondef(p_function), E'\r', '');
  v_n integer;
  e jsonb;
BEGIN
  FOR e IN SELECT x FROM pg_catalog.jsonb_array_elements(p_edits) x LOOP
    v_n := (length(v_def) - length(replace(v_def, e ->> 'from', ''))) / length(e ->> 'from');
    IF v_n <> 1 THEN RAISE EXCEPTION 'ISR01_0296 % anchor found % times', p_function, v_n; END IF;
    v_def := replace(v_def, e ->> 'from', e ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

-- `p_memories` are already judged servable by the caller (0292, reply_memory_ids_v1).
CREATE FUNCTION cognition_private.reply_nearest_memories_v1(p_user_id uuid, p_memories uuid[], p_terms text[], p_query_embedding real[], p_embedding_model text, p_dimensions integer)
RETURNS uuid[]
LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH mine AS MATERIALIZED (
    SELECT m AS id FROM pg_catalog.unnest(p_memories) m
  ), shared AS MATERIALIZED (
    SELECT DISTINCT t.memory_id AS id, t.term FROM public.memory_retrieval_terms t
     WHERE t.user_id = p_user_id AND t.term = ANY (p_terms) AND t.memory_id = ANY (p_memories)
  ), weight AS (
    SELECT s.term, pg_catalog.ln((pg_catalog.cardinality(p_memories) + 1)::double precision / (count(*) + 0.5)) AS w FROM shared s GROUP BY s.term
  ), words AS (
    SELECT s.id, sum(w.w) AS w FROM shared s JOIN weight w ON w.term = s.term GROUP BY s.id
  ), meaning AS (
    SELECT i.item_id AS id, max(1 - (e.embedding OPERATOR(extensions.<=>) p_query_embedding::extensions.vector)) AS sim
      FROM cognition_private.knowledge_items_v1(p_user_id, NULL, NULL) i
     CROSS JOIN LATERAL cognition_private.knowledge_text_parts_v1(i.embedding_text, i.content_sha256) q
      JOIN cognition_private.knowledge_embeddings e
        ON e.user_id = p_user_id AND e.item_kind = i.item_kind AND e.item_id = i.item_id AND e.embedding_model = p_embedding_model
       AND e.dimensions = p_dimensions AND e.text_format = 1 AND e.content_sha256 = q.part_sha256
     WHERE p_query_embedding IS NOT NULL AND i.item_kind = 'MEMORY_ITEM' AND i.item_id = ANY (p_memories)
     GROUP BY i.item_id
  ), measured AS (
    SELECT o.id, coalesce(w.w, 0) AS w, n.sim FROM mine o LEFT JOIN words w ON w.id = o.id LEFT JOIN meaning n ON n.id = o.id
  ), scored AS (
    SELECT d.id, coalesce((d.w - avg(d.w) OVER ()) / nullif(stddev_pop(d.w) OVER (), 0), 0)
               + coalesce((d.sim - avg(d.sim) OVER ()) / nullif(stddev_pop(d.sim) OVER (), 0), 0) AS score FROM measured d
  )
  SELECT coalesce(pg_catalog.array_agg(z.id ORDER BY z.score DESC, z.id), '{}'::uuid[])
    FROM (SELECT s.id, s.score FROM scored s WHERE s.score > 0 ORDER BY s.score DESC, s.id LIMIT 64) z
$$;

-- Read once for the whole answer, not once an item. A Memory a command wrote (a correction, a merge, "remember this") is not in it.
CREATE FUNCTION cognition_private.reply_memories_said_in_v1(p_user_id uuid, p_memories uuid[]) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH plain AS MATERIALIZED (
    SELECT m.id, x.source_turn_id
      FROM public.memories m
      JOIN public.memory_subject_attributions a ON a.memory_id = m.id AND a.user_id = p_user_id AND a.command_id IS NULL
      JOIN public.post_response_intelligence_executions x ON x.id = a.execution_id AND x.user_id = p_user_id
      LEFT JOIN public.memory_retrieval_profiles p ON p.memory_id = m.id AND p.user_id = p_user_id
     WHERE m.user_id = p_user_id AND m.id = ANY (p_memories) AND m.source = 'USER_STATED' AND m.supersedes_memory_id IS NULL AND coalesce(p.restated_count, 0) = 0
       AND NOT EXISTS (SELECT 1 FROM public.background_memory_commands b WHERE b.user_id = p_user_id AND b.new_memory_id = m.id)
       AND NOT EXISTS (SELECT 1 FROM public.memory_equivalence_dispositions d WHERE d.user_id = p_user_id AND d.primary_memory_id = m.id)
       AND NOT EXISTS (SELECT 1 FROM cognition_private.memory_evidence_sources e WHERE e.user_id = p_user_id AND e.memory_id = m.id AND e.source_memory_id IS NOT NULL)
  ), sources AS (
    SELECT p.id, p.source_turn_id AS turn FROM plain p
    UNION SELECT e.memory_id, e.source_turn_id FROM plain p JOIN cognition_private.memory_evidence_sources e ON e.user_id = p_user_id AND e.memory_id = p.id
  ), digests AS (
    SELECT s.id, pg_catalog.jsonb_agg(DISTINCT pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(t.content, 'UTF8')), 'hex')) AS said
      FROM sources s LEFT JOIN public.conversation_turns t ON t.id = s.turn AND t.user_id = p_user_id AND t.content IS NOT NULL
     GROUP BY s.id HAVING bool_and(t.id IS NOT NULL)
  )
  SELECT coalesce(pg_catalog.jsonb_object_agg(d.id::text, d.said), '{}'::jsonb) FROM digests d
$$;

SELECT pg_temp.isr01_0296_edit('public.server_personal_reply_knowledge_v1(uuid,boolean,text[],real[],text,integer,uuid[],uuid[],text[],text[],text)'::regprocedure, pg_catalog.jsonb_build_array(
  pg_catalog.jsonb_build_object('from', E'  v_meant uuid[] := ''{}'';\n', 'to', E'  v_meant uuid[] := ''{}'';\n  v_nearest uuid[] := ''{}'';\n  v_said_in jsonb;\n'),
  pg_catalog.jsonb_build_object('from', E'     WHERE r.item_id = ANY (v_memories);\n',
    'to', E'     WHERE r.item_id = ANY (v_memories);\n'
       || E'    -- ISR-01 0296: the order of nearness by meaning and words together.\n'
       || E'    v_nearest := cognition_private.reply_nearest_memories_v1(p_user_id, v_memories, p_terms, p_query_embedding, p_embedding_model, p_dimensions);\n'),
  pg_catalog.jsonb_build_object('from', E'           ''rests'', (SELECT coalesce(pg_catalog.jsonb_agg(e.id ORDER BY e.o), ''[]''::jsonb)\n',
    'to', E'           ''basisChanged'', EXISTS (SELECT 1 FROM pg_catalog.unnest(h.supporting_evidence_ids) g(link)\n'
       || E'                             JOIN public.memory_retrieval_profiles b ON b.memory_id = public.personal_evidence_memory_id_v1(g.link) AND b.user_id = p_user_id\n'
       || E'                            WHERE b.ended_at > greatest(h.created_at, (SELECT max(z.created_at) FROM public.hypothesis_updates z WHERE z.hypothesis_id = h.id AND z.user_id = p_user_id))),\n'
       || E'           ''rests'', (SELECT coalesce(pg_catalog.jsonb_agg(e.id ORDER BY e.o), ''[]''::jsonb)\n'),
  pg_catalog.jsonb_build_object('from', E'pg_catalog.unnest(v_core || v_unjudged || v_found || v_retained\n', 'to', E'pg_catalog.unnest(v_core || v_unjudged || v_found || v_nearest || v_retained\n'),
  pg_catalog.jsonb_build_object('from', E'  RETURN pg_catalog.jsonb_build_object(''state'', ''ANSWERED'',',
    'to', E'  v_said_in := cognition_private.reply_memories_said_in_v1(p_user_id, v_memories);\n  RETURN pg_catalog.jsonb_build_object(''state'', ''ANSWERED'','),
  pg_catalog.jsonb_build_object('from', E'''found'', pg_catalog.to_jsonb(v_found),\n', 'to', E'''found'', pg_catalog.to_jsonb(v_found), ''nearest'', pg_catalog.to_jsonb(v_nearest),\n'),
  pg_catalog.jsonb_build_object('from', E'               ''personName'', l.person_name,',
    'to', E'               ''saidIn'', v_said_in -> k.id::text,\n               ''personName'', l.person_name,')));
DROP FUNCTION pg_temp.isr01_0296_edit(regprocedure, jsonb);

DO $$
DECLARE
  fn text;
BEGIN
  FOREACH fn IN ARRAY ARRAY['cognition_private.reply_nearest_memories_v1(uuid,uuid[],text[],real[],text,integer)', 'cognition_private.reply_memories_said_in_v1(uuid,uuid[])'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
    IF EXISTS (SELECT 1 FROM pg_roles r WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND has_function_privilege(r.rolname, fn::regprocedure, 'EXECUTE')) THEN
      RAISE EXCEPTION 'ISR01_0296_GUARD an application role executes %', fn;
    END IF;
  END LOOP;
  IF NOT EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid = 'public.server_personal_reply_knowledge_v1(uuid,boolean,text[],real[],text,integer,uuid[],uuid[],text[],text[],text)'::regprocedure
                  AND p.provolatile = 's' AND p.prosecdef AND pg_get_userbyid(p.proowner) = 'postgres' AND p.proconfig = ARRAY['search_path=""']) THEN
    RAISE EXCEPTION 'ISR01_0296_GUARD the reply''s read must stay a STABLE definer';
  END IF;
END$$;
