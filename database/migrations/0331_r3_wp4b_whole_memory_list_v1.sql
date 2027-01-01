-- R3 WP4-B, QAN-BL-INTEL-52 (k): the whole list of what ANDEEL remembers, a page at a time. 0321 showed the newest 500 and no way to the older ones.
-- The same facts by the same rule, newest first; nothing the person asked to forget. Forward only; no row is changed.

CREATE FUNCTION public.server_owner_facts_v2(p_user_id uuid, p_before timestamptz, p_limit integer)
  RETURNS TABLE (memory_id uuid, type text, content text, importance double precision, expires_at timestamptz, updated_at timestamptz)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  -- Facts of one moment are never parted: a page ends with all of them, so the next begins before that moment and misses none.
  SELECT x.* FROM (
    SELECT m.id, m.type, m.content, m.importance, m.expires_at, m.updated_at FROM public.memories m
     WHERE m.user_id = p_user_id AND m.status = 'ACTIVE' AND btrim(m.content) <> '' AND (p_before IS NULL OR m.updated_at < p_before)
       AND NOT m.id = ANY ((SELECT cognition_private.owner_facts_hidden_v1(p_user_id))::uuid[])
       AND NOT EXISTS (SELECT 1 FROM public.memory_compound_coverages c WHERE c.compound_memory_id = m.id AND c.user_id = p_user_id AND cardinality(c.covering_memory_ids) > 0
                          AND NOT EXISTS (SELECT 1 FROM unnest(c.covering_memory_ids) k(id) WHERE NOT EXISTS (SELECT 1 FROM public.memories s WHERE s.id = k.id AND s.user_id = p_user_id AND s.status = 'ACTIVE')))
     ORDER BY m.updated_at DESC FETCH FIRST least(greatest(p_limit, 1), 500) ROWS WITH TIES) x
   ORDER BY x.updated_at DESC, x.id
$$;
ALTER FUNCTION public.server_owner_facts_v2(uuid, timestamptz, integer) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.server_owner_facts_v2(uuid, timestamptz, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.server_owner_facts_v2(uuid, timestamptz, integer) TO service_role;

-- One rule: what an API of before this change asks is the first page of it.
CREATE OR REPLACE FUNCTION public.server_owner_facts_v1(p_user_id uuid) RETURNS TABLE (memory_id uuid, type text, content text, importance double precision, expires_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT f.memory_id, f.type, f.content, f.importance, f.expires_at FROM public.server_owner_facts_v2(p_user_id, NULL, 500) f LIMIT 500
$$;

NOTIFY pgrst, 'reload schema';
