-- 0316 - Protection & Memory Control Completion, part 1 (QAN-BL-MATCH-07; PO authorization of 2026-12-28; local).
--
-- One queue holds the keys of photos and of recordings. The worker took the oldest due keys whatever their kind, so many older recordings put a removed photo
-- off, and a worker with no store for recordings spent its whole turn putting them back. Now each kind has its share of a turn, the oldest first within it, and
-- a kind whose store the worker does not have is not taken, so its attempts do not grow and it is due as soon as a store is there.
--
-- Nothing is dropped, no key's own due time changes, and what proves an object gone is unchanged (0162). The first form stays for an instance still running it.

CREATE FUNCTION public.server_claim_media_erasures_v2(p_limit integer, p_lease_seconds integer, p_kinds text[])
RETURNS TABLE(storage_key text, lease_id uuid)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_lease uuid := gen_random_uuid();
  v_now timestamptz := clock_timestamp();
  v_all constant text[] := ARRAY['intro-media', 'voice-note', 'voice-call', 'voice-reply'];
BEGIN
  IF p_limit IS NULL OR p_limit < 1 OR p_limit > 200 OR p_lease_seconds IS NULL OR p_lease_seconds < 5 OR p_lease_seconds > 900
     OR p_kinds IS NULL OR NOT p_kinds <@ v_all THEN
    RAISE EXCEPTION 'INTRODUCTION_MEDIA_ERASURE_INVALID' USING ERRCODE = '22023';
  END IF;
  RETURN QUERY
    WITH due AS (
      SELECT c.storage_key, c.not_before, row_number() OVER (PARTITION BY k.kind ORDER BY c.not_before, c.storage_key) AS place
        FROM (SELECT DISTINCT x FROM unnest(p_kinds) x) k(kind)
        CROSS JOIN LATERAL (SELECT q.storage_key, q.not_before FROM introduction_sharing_private.media_erasure_queue q
                             WHERE starts_with(q.storage_key, k.kind || '/') AND q.not_before <= v_now AND (q.lease_until IS NULL OR q.lease_until < v_now)
                             ORDER BY q.not_before, q.storage_key LIMIT p_limit FOR UPDATE SKIP LOCKED) c),
    -- one of each kind, then the next of each: what a kind does not use is there for the others
    taken AS (SELECT d.storage_key FROM due d ORDER BY d.place, d.not_before, d.storage_key LIMIT p_limit)
    UPDATE introduction_sharing_private.media_erasure_queue q
       SET lease_id = v_lease, lease_until = v_now + make_interval(secs => p_lease_seconds)
      FROM taken t WHERE q.storage_key = t.storage_key
    RETURNING q.storage_key, q.lease_id;
END$$;
ALTER FUNCTION public.server_claim_media_erasures_v2(integer, integer, text[]) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.server_claim_media_erasures_v2(integer, integer, text[]) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.server_claim_media_erasures_v2(integer, integer, text[]) TO service_role;

CREATE OR REPLACE FUNCTION public.server_claim_introduction_media_erasures_v1(p_limit integer, p_lease_seconds integer)
RETURNS TABLE(storage_key text, lease_id uuid)
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
  SELECT c.storage_key, c.lease_id FROM public.server_claim_media_erasures_v2(p_limit, p_lease_seconds, ARRAY['intro-media', 'voice-note', 'voice-call', 'voice-reply']) c
$$;
