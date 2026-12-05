-- =====================================================================================================================
-- 0217 — CROSS-TOPIC-KNOWLEDGE-LINKS-01 (RECOVERY-01 Task 6): HOW A PROVIDER ATTEMPT ENDED (F-5; the Product Owner's
-- "Final Corrective Execution & CP-2 Completion" directive, 2026-12-05, §7).
--
-- The demonstrated defect (record §17, F-5): an OpenAI stream that ended without its terminal event, an `incomplete`
-- response and even a `failed` one were settled SUCCEEDED, because the accounting boundary settled every value the
-- transport returned as a success. The API now settles from the provider's own terminal signal (a response is SUCCEEDED
-- only when the provider said it completed); this migration lets the ledger record WHICH end it was, content-free:
--
--   termination       COMPLETED         the provider completed the answer
--                     REFUSED           the provider completed, and the answer was the model's own refusal
--                     INCOMPLETE        the provider declared the answer incomplete (its output bound, its filter)
--                     PROVIDER_FAILED   the provider declared the response failed (a failed response, an error event,
--                                       an abnormal finish)
--                     UNTERMINATED      the stream ended without any terminal event
--                     CANCELLED         the caller stopped the attempt after it started (the person interrupted, the
--                                       turn was cancelled)
--                     TIMED_OUT         the attempt's own deadline stopped it
--                     TRANSPORT_FAILED  the request failed (an HTTP error status, the network)
--   output_received   whether any answer text reached the caller before the end - a FAILED attempt with output
--                     received is a PARTIALLY delivered answer (what was released stands; nothing is replayed).
--
-- The settlement's money law is unchanged: COMPLETED and REFUSED settle SUCCEEDED, every other end FAILED, and usage the
-- provider reported is kept and rated whatever the end (0135 rates every settled state but CANCELLED_BEFORE_PROVIDER), so
-- consumed usage is never discarded and a failure is never recorded as a success. CANCELLED_BEFORE_PROVIDER (nothing was
-- sent) carries no termination.
--
--   1. Two nullable columns on ai_provider_calls, each with its CHECK; a call settled before 0217 (or through settle v1 /
--      v2, which the historical verifiers and the voice gateway path still use) keeps NULL - "not recorded", never a guess.
--   2. settle_ai_provider_call_v3: v2's settlement (the v2 partition, the usage source, idempotent replay, the conflict
--      PT409, the rating), recording both facts in the ONE permitted settlement UPDATE (0135's mutation guard admits
--      exactly one PENDING -> settled update). Its digest extends v2's with the two facts, so a replay that disagrees about
--      the end is a conflict. service_role only.
--
-- Forward-only. Migrations 0001-0216 are byte-unchanged.
-- =====================================================================================================================

BEGIN;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE TWO FACTS.
-- ---------------------------------------------------------------------------------------------------------------------
ALTER TABLE public.ai_provider_calls
  ADD COLUMN termination text NULL,
  ADD COLUMN output_received boolean NULL;

ALTER TABLE public.ai_provider_calls
  ADD CONSTRAINT ai_provider_calls_termination_check CHECK (termination IS NULL OR termination IN (
    'COMPLETED', 'REFUSED', 'INCOMPLETE', 'PROVIDER_FAILED', 'UNTERMINATED', 'CANCELLED', 'TIMED_OUT', 'TRANSPORT_FAILED')),
  ADD CONSTRAINT ai_provider_calls_termination_shape_check CHECK (
    (termination IS NULL) = (output_received IS NULL)
    AND (termination IS NULL OR call_state NOT IN ('PENDING', 'CANCELLED_BEFORE_PROVIDER'))
    AND (termination IS NULL OR (termination IN ('COMPLETED', 'REFUSED')) = (call_state LIKE 'SUCCEEDED%')));

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. THE SETTLEMENT v3.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.settle_ai_provider_call_v3(
  p_call_id uuid, p_user_id uuid, p_outcome text, p_usage_completeness text, p_usage jsonb, p_usage_source text,
  p_termination text, p_output_received boolean
) RETURNS TABLE (settle_outcome text, call_state text, rating_state text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  c public.ai_provider_calls;
  v_kinds text[];
  v_required text[];
  v_state text;
  v_digest text;
  v_rating text;
BEGIN
  IF p_call_id IS NULL OR p_user_id IS NULL OR p_outcome IS NULL OR p_usage_completeness IS NULL
     OR p_outcome NOT IN ('SUCCEEDED', 'FAILED', 'CANCELLED_BEFORE_PROVIDER')
     OR p_usage_completeness NOT IN ('COMPLETE', 'INCOMPLETE', 'ABSENT')
     OR p_usage IS NULL OR pg_catalog.jsonb_typeof(p_usage) <> 'object'
     OR p_usage_source IS NULL OR p_usage_source NOT IN ('PROVIDER_REPORTED', 'GATEWAY_MEASURED')
     OR (p_usage_source = 'GATEWAY_MEASURED' AND p_usage_completeness = 'ABSENT')
     -- The end is recorded for every attempt that reached the provider, and only for those; it decides the outcome.
     OR (p_outcome = 'CANCELLED_BEFORE_PROVIDER') <> (p_termination IS NULL)
     OR (p_termination IS NULL) <> (p_output_received IS NULL)
     OR (p_termination IS NOT NULL AND p_termination NOT IN (
           'COMPLETED', 'REFUSED', 'INCOMPLETE', 'PROVIDER_FAILED', 'UNTERMINATED', 'CANCELLED', 'TIMED_OUT', 'TRANSPORT_FAILED'))
     OR (p_termination IS NOT NULL AND (p_termination IN ('COMPLETED', 'REFUSED')) <> (p_outcome = 'SUCCEEDED')) THEN
    RAISE EXCEPTION 'INVALID_PROVIDER_CALL_SETTLEMENT' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_catalog.jsonb_each(p_usage) e
              WHERE e.key NOT IN ('INPUT_TOKEN', 'OUTPUT_TOKEN', 'CACHE_READ_INPUT_TOKEN', 'CACHE_WRITE_INPUT_TOKEN',
                                  'AUDIO_INPUT_MS', 'AUDIO_OUTPUT_TOKEN')
                 OR pg_catalog.jsonb_typeof(e.value) <> 'number' OR e.value::text !~ '^[0-9]{1,16}$') THEN
    RAISE EXCEPTION 'INVALID_PROVIDER_CALL_SETTLEMENT' USING ERRCODE = '22023';
  END IF;
  SELECT COALESCE(array_agg(e.key ORDER BY e.key COLLATE "C"), ARRAY[]::text[]) INTO v_kinds FROM pg_catalog.jsonb_object_keys(p_usage) e(key);

  SELECT * INTO c FROM public.ai_provider_calls x WHERE x.id = p_call_id AND x.user_id = p_user_id FOR UPDATE;
  IF c.id IS NULL THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE = '42501'; END IF;

  v_required := public.ai_complete_usage_kinds_v2(c.provider, c.operation);
  IF (p_usage_completeness = 'ABSENT') <> (cardinality(v_kinds) = 0)
     OR (p_usage_completeness = 'COMPLETE' AND v_kinds <> v_required)
     OR (p_usage_completeness = 'INCOMPLETE' AND (NOT v_kinds <@ v_required OR v_kinds = v_required))
     OR (p_outcome = 'CANCELLED_BEFORE_PROVIDER' AND p_usage_completeness <> 'ABSENT')
     OR (p_usage_source = 'GATEWAY_MEASURED'
         AND NOT (c.provider = 'SPEECHMATICS'
                  AND c.operation IN ('SPEECHMATICS_REALTIME_TRANSCRIPTION', 'SPEECHMATICS_BATCH_TRANSCRIPTION'))) THEN
    RAISE EXCEPTION 'INVALID_PROVIDER_CALL_SETTLEMENT' USING ERRCODE = '22023';
  END IF;

  -- v2's digest, then the two facts (absent for a cancellation before the provider, as in v2).
  v_digest := pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(
    p_outcome || '|' || p_usage_completeness || '|' ||
    COALESCE((SELECT string_agg(e.key || '=' || (e.value #>> '{}'), ',' ORDER BY e.key) FROM pg_catalog.jsonb_each(p_usage) e), '')
    || CASE WHEN p_usage_source = 'GATEWAY_MEASURED' THEN '|GATEWAY_MEASURED' ELSE '' END
    || CASE WHEN p_termination IS NULL THEN '' ELSE '|END=' || p_termination || '|OUTPUT=' || p_output_received::text END,
    'UTF8')), 'hex');
  IF c.call_state <> 'PENDING' THEN
    IF c.settlement_digest = v_digest THEN
      SELECT r.rating_state INTO v_rating FROM public.ai_cost_ratings r WHERE r.provider_call_id = c.id AND r.is_canonical;
      RETURN QUERY SELECT 'ALREADY_SETTLED'::text, c.call_state, v_rating; RETURN;
    END IF;
    RAISE EXCEPTION 'AI_PROVIDER_CALL_SETTLEMENT_CONFLICT' USING ERRCODE = 'PT409';
  END IF;

  v_state := CASE
    WHEN p_outcome = 'CANCELLED_BEFORE_PROVIDER' THEN 'CANCELLED_BEFORE_PROVIDER'
    WHEN p_usage_completeness = 'ABSENT' THEN p_outcome || '_USAGE_UNKNOWN'
    ELSE p_outcome || '_USAGE_REPORTED' END;
  UPDATE public.ai_provider_calls x
     SET call_state = v_state, usage_completeness = p_usage_completeness, settled_at = clock_timestamp(),
         settlement_digest = v_digest, usage_source = p_usage_source,
         termination = p_termination, output_received = p_output_received
   WHERE x.id = c.id;
  INSERT INTO public.ai_provider_call_usage (provider_call_id, usage_kind, quantity)
  SELECT c.id, e.key, (e.value #>> '{}')::bigint FROM pg_catalog.jsonb_each(p_usage) e;
  IF v_state <> 'CANCELLED_BEFORE_PROVIDER' THEN
    v_rating := public.ai_rate_provider_call_v1(c.id, 'INITIAL_SETTLEMENT');
  END IF;
  RETURN QUERY SELECT 'SETTLED'::text, v_state, v_rating;
END $$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. OWNERSHIP AND LEAST PRIVILEGE: the server channel only.
-- ---------------------------------------------------------------------------------------------------------------------
ALTER FUNCTION public.settle_ai_provider_call_v3(uuid, uuid, text, text, jsonb, text, text, boolean) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.settle_ai_provider_call_v3(uuid, uuid, text, text, jsonb, text, text, boolean)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.settle_ai_provider_call_v3(uuid, uuid, text, text, jsonb, text, text, boolean) TO service_role;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. DEPLOY GUARD.
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.ai_provider_calls WHERE termination IS NOT NULL OR output_received IS NOT NULL) THEN
    RAISE EXCEPTION '0217: no call settled before 0217 may carry a recorded end';
  END IF;
  IF NOT has_function_privilege('service_role', 'public.settle_ai_provider_call_v3(uuid, uuid, text, text, jsonb, text, text, boolean)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.settle_ai_provider_call_v3(uuid, uuid, text, text, jsonb, text, text, boolean)', 'EXECUTE')
     OR has_function_privilege('anon', 'public.settle_ai_provider_call_v3(uuid, uuid, text, text, jsonb, text, text, boolean)', 'EXECUTE') THEN
    RAISE EXCEPTION '0217: settle v3 reaches the server channel only';
  END IF;
END$$;

COMMIT;
