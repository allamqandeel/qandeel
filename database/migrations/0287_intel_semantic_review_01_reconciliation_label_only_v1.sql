-- =====================================================================================================================
-- 0287 - INTEL-SEMANTIC-REVIEW-01 (ISR-01), ARC 1 Stage 3, lane C: A RECONCILIATION MAY ESTABLISH THE TOPIC A LIVE READING
--        NAMED WITHOUT A REFERENCE ("Modified Option B")
--
-- Authority: the Stage 3 contract (docs/e2e/intel-semantic-review-01/QANDEEL_INTEL_SEMANTIC_REVIEW_01_STAGE3_CONTRACT_v1.md)
-- §7 amendment 11; the Product Owner's decision "Modified Option B" (2026-12-21): the reconciliation model owns the semantic
-- judgement - it may retain the durable understanding, adopt the live one, associate the evidence with an existing topic,
-- establish a genuinely new topic, or remain uncertain - while the system keeps privacy, consent, evidence integrity, the
-- person's corrections, history and atomicity. "Use the EXISTING canonical topic-establishment path."
--
-- THE DEFECT. A live reading names a subject (0204: a label is always present) and refers to one of the person's topics
-- only when the evaluator was offered that topic (the session's named topics). In the paid lane E calls the live side of
-- 50 / 54 and 63 / 68 disagreements carried a label and no topic reference. 0271's decision could only re-attribute units
-- to topics that already exist, so adopting such a reading was impossible: the model answered DURABLE_STANDS and the item
-- ended with nothing learned.
--
-- WHAT THIS MIGRATION MAKES TRUE (one function, three counted and anchored edits of its live definition; nothing else):
--   public.server_decide_reconciliation_v1 accepts an optional `establish` element: 1 - 4 entries, each exactly what
--   0278's public.server_establish_consolidated_topic_v1 takes ({item, statement, writes}). They are applied by THAT
--   function - the one canonical establishment (canonical identity, the one placement engine, the identity dossier from
--   the person's own references, its writers' consent / epoch / bar fences) - INSIDE the decision's all-or-none
--   subtransaction, AFTER the decision's own revisions (a unit the decision detaches from a topic may found the new one).
--   A refused establishment leaves nothing of the decision behind: the item is STILL_OPEN with the refusal's code, as a
--   refused revision already leaves it. A revising verdict (LIVE_ADOPTED / BOTH_REFINED) needs a revision OR an
--   establishment; DURABLE_STANDS / STILL_OPEN carry neither. The founding revisions' ids are the item's revision_ids.
--   The A1-L4 stale rule also reads the units an establishment attributes (a newer assertion about them stands).
--   Lock order: when the decision establishes, the person's identity clock and world authority are locked before any
--   revision takes the naming lock - the order every establishment takes them (0278's serialisation).
--
-- WHAT IS DELIBERATELY NOT CHANGED: the detection (0271 cognition_private.reconcile_settled_subject_v1). A settled live
-- subject always names something (a label of one to forty characters); "no topic" on the live side is an evaluation that
-- opens no subject, and such a turn is never compared. A live subject without a topic reference is therefore never an
-- agreement that no topic exists - it is a missing reference or an unresolved reading, and it stays a disagreement for
-- the model to judge. Agreement stays exactly what it was: the live reference is one of the turn's durable topics.
-- No table, no column, no grant, no new function. No person is activated.
-- =====================================================================================================================

CREATE FUNCTION pg_temp.isr01_0287_edit(p_function regprocedure, p_edits jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.pg_get_functiondef(p_function);
  v_edit jsonb;
  v_found integer;
BEGIN
  FOR v_edit IN SELECT e FROM jsonb_array_elements(p_edits) e LOOP
    v_found := (length(v_def) - length(replace(v_def, v_edit ->> 'from', ''))) / length(v_edit ->> 'from');
    IF v_found <> (v_edit ->> 'count')::integer THEN
      RAISE EXCEPTION 'ISR-01 0287: % carries % occurrence(s) of a declared edit, expected % (%)', p_function, v_found, v_edit ->> 'count',
        left(v_edit ->> 'from', 60);
    END IF;
    v_def := replace(v_def, v_edit ->> 'from', v_edit ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

SELECT pg_temp.isr01_0287_edit('public.server_decide_reconciliation_v1(uuid,uuid,uuid,jsonb)', jsonb_build_array(
  -- 1. The request: an optional `establish` list, each entry 0278's triple; a revising verdict needs a revision or one.
  jsonb_build_object('count', 1,
    'from', $e$  v_version bigint;  -- ISR-01 (0272): the person's world thread identity version now
$e$,
    'to', $e$  v_version bigint;  -- ISR-01 (0272): the person's world thread identity version now
  v_establish jsonb; -- ISR-01 (0287): the topics this decision establishes through 0278's canonical establishment
$e$),
  jsonb_build_object('count', 1,
    'from', $e$     OR EXISTS (SELECT 1 FROM jsonb_object_keys(p_decision) k WHERE k NOT IN ('verdict', 'reasonCode', 'revisions')) THEN
$e$,
    'to', $e$     OR EXISTS (SELECT 1 FROM jsonb_object_keys(p_decision) k WHERE k NOT IN ('verdict', 'reasonCode', 'revisions', 'establish'))
     -- ISR-01 (0287): `establish` is 1 - 4 entries of exactly {item, statement, writes} (0278 checks each in full).
     OR (p_decision ? 'establish' AND (jsonb_typeof(p_decision -> 'establish') IS DISTINCT FROM 'array'
         OR jsonb_array_length(p_decision -> 'establish') NOT BETWEEN 1 AND 4
         OR EXISTS (SELECT 1 FROM jsonb_array_elements(p_decision -> 'establish') e
                     WHERE jsonb_typeof(e) <> 'object' OR jsonb_typeof(e -> 'item') IS DISTINCT FROM 'object'
                        OR jsonb_typeof(e -> 'statement') IS DISTINCT FROM 'string' OR jsonb_typeof(e -> 'writes') IS DISTINCT FROM 'array'
                        OR EXISTS (SELECT 1 FROM jsonb_object_keys(e) k WHERE k NOT IN ('item', 'statement', 'writes'))))) THEN
$e$),
  jsonb_build_object('count', 1,
    'from', $e$  v_revisions := CASE WHEN jsonb_typeof(p_decision -> 'revisions') = 'array' THEN p_decision -> 'revisions' ELSE '[]'::jsonb END;
$e$,
    'to', $e$  v_revisions := CASE WHEN jsonb_typeof(p_decision -> 'revisions') = 'array' THEN p_decision -> 'revisions' ELSE '[]'::jsonb END;
  v_establish := CASE WHEN jsonb_typeof(p_decision -> 'establish') = 'array' THEN p_decision -> 'establish' ELSE '[]'::jsonb END;
$e$),
  jsonb_build_object('count', 1,
    'from', $e$     OR (v_verdict IN ('DURABLE_STANDS', 'STILL_OPEN')) <> (jsonb_array_length(v_revisions) = 0)
$e$,
    'to', $e$     OR (v_verdict IN ('DURABLE_STANDS', 'STILL_OPEN')) <> (jsonb_array_length(v_revisions) + jsonb_array_length(v_establish) = 0)
$e$),
  -- 2. The stale rule also reads the units an establishment attributes.
  jsonb_build_object('count', 1,
    'from', $e$                         FROM jsonb_array_elements(v_revisions) WITH ORDINALITY x(r, n)), '[]'::jsonb);
$e$,
    'to', $e$                         FROM jsonb_array_elements(v_revisions) WITH ORDINALITY x(r, n)), '[]'::jsonb);
  -- ISR-01 (0287): an establishment's founding revisions are read by the A1-L4 rule below like the decision's own.
  v_plain := v_plain || COALESCE((SELECT jsonb_agg(w -> 'revision') FROM jsonb_array_elements(v_establish) e, jsonb_array_elements(e -> 'writes') w
                                   WHERE jsonb_typeof(w -> 'revision') = 'object'), '[]'::jsonb);
$e$),
  -- 3. Inside the all-or-none: the establishment's locks first, the revisions, then each establishment by 0278.
  jsonb_build_object('count', 1,
    'from', $e$  IF jsonb_array_length(v_revisions) > 0 THEN
    BEGIN
      FOR v_rev IN SELECT r FROM jsonb_array_elements(v_revisions) r LOOP
$e$,
    'to', $e$  IF jsonb_array_length(v_revisions) + jsonb_array_length(v_establish) > 0 THEN
    BEGIN
      IF jsonb_array_length(v_establish) > 0 THEN
        -- ISR-01 (0287): 0278's order - the identity clock, then the world authority - before any naming lock below.
        INSERT INTO public.conversation_world_thread_identity_clocks (user_id) VALUES (p_user_id) ON CONFLICT (user_id) DO NOTHING;
        PERFORM 1 FROM public.conversation_world_thread_identity_clocks c WHERE c.user_id = p_user_id FOR UPDATE;
        PERFORM 1 FROM public.conversation_world_spatial_authorities w WHERE w.user_id = p_user_id FOR UPDATE;
      END IF;
      FOR v_rev IN SELECT r FROM jsonb_array_elements(v_revisions) r LOOP
$e$),
  jsonb_build_object('count', 1,
    'from', $e$        v_ids := v_ids || v_answer.id;
      END LOOP;
    EXCEPTION WHEN raise_exception THEN
$e$,
    'to', $e$        v_ids := v_ids || v_answer.id;
      END LOOP;
      -- ISR-01 (0287): the topic the live reading named and no topic was, established by the ONE canonical establishment.
      FOR v_rev IN SELECT e FROM jsonb_array_elements(v_establish) e LOOP
        SELECT a.outcome AS o, a.reason_code AS r INTO v_answer
          FROM public.server_establish_consolidated_topic_v1(p_user_id, v_rev -> 'item', v_rev ->> 'statement', v_rev -> 'writes') a;
        IF v_answer.o IS DISTINCT FROM 'APPLIED' THEN
          RAISE EXCEPTION 'RECONCILIATION_REVISION_NOT_APPLIED' USING ERRCODE = 'P0001', DETAIL = COALESCE(v_answer.r, v_answer.o, 'TOPIC_NOT_ESTABLISHED');
        END IF;
        v_ids := v_ids || ARRAY(SELECT (w -> 'revision' ->> 'revisionId')::uuid FROM jsonb_array_elements(v_rev -> 'writes') w);
      END LOOP;
    EXCEPTION WHEN raise_exception THEN
$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- Deploy guard (content-free): the edit is in place, the earlier ones kept, the identity and grants unchanged
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  v_src text := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'public.server_decide_reconciliation_v1(uuid,uuid,uuid,jsonb)'::regprocedure);
BEGIN
  IF v_src NOT LIKE '%''revisions'', ''establish''%v_establish := CASE%jsonb_array_length(v_revisions) + jsonb_array_length(v_establish) = 0%v_plain := v_plain ||%IF jsonb_array_length(v_revisions) + jsonb_array_length(v_establish) > 0 THEN%conversation_world_thread_identity_clocks c WHERE c.user_id = p_user_id FOR UPDATE%conversation_world_spatial_authorities w WHERE w.user_id = p_user_id FOR UPDATE%record_grounded_revision_v1(%server_record_understanding_revision_v1(p_user_id, v_rev)%server_establish_consolidated_topic_v1(p_user_id, v_rev -> ''item''%EXCEPTION WHEN raise_exception THEN%' THEN
    RAISE EXCEPTION 'ISR-01 0287: the reconciliation decision does not establish as declared';
  END IF;
  -- 0272 / 0275's edits are kept (their own guards' anchors).
  IF (length(v_src) - length(replace(v_src, '> COALESCE(v_item.rebased_at, v_item.detected_at)', ''))) / length('> COALESCE(v_item.rebased_at, v_item.detected_at)') <> 4
     OR v_src NOT LIKE '%v_version <> v_item.basis_identity_version%SET state = ''STILL_OPEN'', reason_code = ''STALE''%' THEN
    RAISE EXCEPTION 'ISR-01 0287: an earlier edit of the reconciliation decision was lost';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid = 'public.server_decide_reconciliation_v1(uuid,uuid,uuid,jsonb)'::regprocedure
                  AND p.prosecdef AND p.proowner = 'postgres'::regrole AND p.proconfig = ARRAY['search_path=""']
                  AND has_function_privilege('service_role', p.oid, 'EXECUTE')
                  AND NOT has_function_privilege('anon', p.oid, 'EXECUTE') AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR-01 0287: the reconciliation decision lost its definer identity or its grants';
  END IF;
  -- The detection is unchanged: agreement only on a live topic reference that is one of the turn's durable topics.
  IF (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.reconcile_settled_subject_v1(voice_private.call_analysis_queue,voice_private.call_attention_events,boolean)'::regprocedure)
       NOT LIKE '%v_agree := p_open.thread_ref IS NOT NULL AND p_open.thread_ref IN (SELECT voice_private.call_attention_turn_threads_v1(p_q.turn_id));%' THEN
    RAISE EXCEPTION 'ISR-01 0287: the detection is not the one this migration relies on';
  END IF;
END$$;

