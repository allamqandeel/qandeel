-- Protection & Memory Control Completion, part 7 (QAN-BL-INTEL-22): what was formed before a person agreed is checked, once, before their consent is recorded.
--   * The check asks whether a sensitive matter an understanding names was said by the person. It is the one formation asks, and formation also hears what they
--     said that weighs against the understanding; the reader of the check now gives it too, so an understanding is not set aside over words they did say.
-- Nothing is deleted, no engine or timer is added. Forward only.
DO $$
DECLARE
  v_function regprocedure := 'public.server_read_sensitive_inference_review_v1(uuid,text,uuid,integer)'::regprocedure;
  v_definition text := replace(pg_get_functiondef(v_function), E'\r', '');
  v_from text := '= ANY (h.supporting_evidence_ids) AND NOT m.id';
BEGIN
  IF (length(v_definition) - length(replace(v_definition, v_from, ''))) / length(v_from) <> 1 THEN
    RAISE EXCEPTION '0322: the reader is not the text this migration edits';
  END IF;
  EXECUTE replace(v_definition, v_from, '= ANY (h.supporting_evidence_ids || h.contradicting_evidence_ids) AND NOT m.id');
END$$;
