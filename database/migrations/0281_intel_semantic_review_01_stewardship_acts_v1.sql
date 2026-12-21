-- =====================================================================================================================
-- 0281 - INTEL-SEMANTIC-REVIEW-01 / ARC 1 / Stage 3 (Knowledge Stewardship) - THE ACT WRITER
--
-- Authority: the frozen Stage 3 contract (docs/e2e/intel-semantic-review-01/QANDEEL_INTEL_SEMANTIC_REVIEW_01_STAGE3_
-- CONTRACT_v1.md) §2.1 - §2.3, amendments 1 - 2; the Phase C contract's CA-01 (revisable understanding: merge, split,
-- retirement, reinstatement, re-attribution; every merge and retirement reversible exactly; the re-attributions recorded
-- by a merge superseded in turn on reinstatement) and CA-02 (every establishment cites a unit spoken by the person);
-- PO-10 (a duplicate or false topic leaves the CURRENT display; a real topic is never hidden).
--
-- WHAT IT ADDS
--   1. cognition_private.understanding_act_revisions - which revisions one act wrote (act id, ordinal, revision). The
--      ledger itself (0242) is not altered: a revision written outside an act has no row here. Content-free.
--   2. A MERGE BY THE PERSON rests on the person's own act (CA-01 item 4: "the same subject on the person's own words" -
--      the person's command is those words). Every other author's merge still needs an IDENTITY evidence item (0242).
--      One constraint re-created with that single exception and one counted edit of 0242's validator.
--   3. public.server_record_understanding_act_v1(person, act) (service_role) - ONE act, all or none, expanded by the
--      server: MERGE, REINSTATE, RETIRE (with moves), SPLIT, MOVE, DETACH, RENAME, REDESCRIBE, RELATE (contract §2.2).
--      It writes ledger revisions only through the ledger's own triggers (0236's fence, 0242's validation and per-Session
--      bounds, 0253's readers unchanged). A unit moved to NO topic is 0272's detached REATTRIBUTION (amendment 1); no
--      revision kind is added. A SPLIT establishes its topic by the rules 0278 gave a topic established after the fact
--      (origin-detached, its own Home from the one placement engine at the act's instant, an identity dossier from the
--      person's own references) - no Home is borrowed backward and no establishment appears in any conversation's past.
--   4. PRECEDENCE (contract §2.3): a STEWARDSHIP act (and an OPERATOR act without OPERATOR_PERSON_ORDER) never supersedes
--      what the person decided: refused ACT_OVERRULES_PERSON.
--
-- MODES (STEWARDSHIP's mode for the person; PERSON and OPERATOR acts are STEWARDSHIP's, 0242 / 0258):
--   LEGACY  NOT_ACTIVE, nothing read or written - every hosted person (D-S3-5)
--   HELD    HELD_OWED (one content-free decision record) for STEWARDSHIP / OPERATOR; a PERSON act is applied (0258 B-6.4)
--   SHADOW  the full verdict inside a subtransaction that is always rolled back; the decision record only
--   ACTIVE  APPLIED, or a refusal with nothing written
-- One decision record per act (decision_kind UNDERSTANDING_ACT). Replaying an applied act id answers APPLIED.
--
-- READERS: an act is read through 0253's projections as every revision is. RULE M (section 4, contract §2.4): the current
-- readers keyed by a topic's id read the topics merged into it with it (the topic sheet's Readings, the reply's reading
-- context, the retrieval's anchor structure); with nothing merged they answer as before, byte for byte.
-- NOT CHANGED: every as-of reader (Replay); every person LEGACY.
-- =====================================================================================================================

CREATE FUNCTION pg_temp.isr01_0281_edit(p_function regprocedure, p_edits jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.pg_get_functiondef(p_function);
  v_edit jsonb;
  v_found integer;
BEGIN
  FOR v_edit IN SELECT e FROM jsonb_array_elements(p_edits) e LOOP
    v_found := (length(v_def) - length(replace(v_def, v_edit ->> 'from', ''))) / length(v_edit ->> 'from');
    IF v_found <> (v_edit ->> 'count')::integer THEN
      RAISE EXCEPTION 'ISR-01 0281: % carries % occurrence(s) of a declared edit, expected % (%)', p_function, v_found, v_edit ->> 'count',
        left(v_edit ->> 'from', 60);
    END IF;
    v_def := replace(v_def, v_edit ->> 'from', v_edit ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. WHICH REVISIONS ONE ACT WROTE
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE cognition_private.understanding_act_revisions (
    act_id uuid NOT NULL,
    revision_ordinal integer NOT NULL,
    revision_id uuid NOT NULL,
    user_id uuid NOT NULL,
    act_kind text NOT NULL,
    author text NOT NULL,
    CONSTRAINT cognition_understanding_act_revisions_pk PRIMARY KEY (act_id, revision_ordinal),
    CONSTRAINT cognition_understanding_act_revisions_revision_key UNIQUE (revision_id),
    CONSTRAINT cognition_understanding_act_revisions_revision_fk FOREIGN KEY (revision_id)
        REFERENCES cognition_private.understanding_revisions (id) ON DELETE CASCADE,
    CONSTRAINT cognition_understanding_act_revisions_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE,
    CONSTRAINT cognition_understanding_act_revisions_ordinal_check CHECK (revision_ordinal BETWEEN 0 AND 4095),
    CONSTRAINT cognition_understanding_act_revisions_kind_check CHECK (act_kind IN (
        'MERGE', 'REINSTATE', 'RETIRE', 'SPLIT', 'MOVE', 'DETACH', 'RENAME', 'REDESCRIBE', 'RELATE')),
    CONSTRAINT cognition_understanding_act_revisions_author_check CHECK (author IN ('STEWARDSHIP', 'PERSON', 'OPERATOR'))
);
CREATE INDEX cognition_understanding_act_revisions_user_idx ON cognition_private.understanding_act_revisions (user_id, act_id);
ALTER TABLE cognition_private.understanding_act_revisions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON cognition_private.understanding_act_revisions FROM PUBLIC;
INSERT INTO account_erasure_private.coverage_registry (relation, coverage) VALUES
    ('cognition_private.understanding_act_revisions', 'ACCOUNT_CASCADE');

-- The act a revision belongs to, or NULL.
CREATE FUNCTION cognition_private.revision_act_v1(p_revision_id uuid) RETURNS uuid
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT a.act_id FROM cognition_private.understanding_act_revisions a WHERE a.revision_id = p_revision_id
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. A MERGE BY THE PERSON RESTS ON THE PERSON'S ACT
-- ---------------------------------------------------------------------------------------------------------------------
ALTER TABLE cognition_private.understanding_revisions DROP CONSTRAINT cognition_understanding_revisions_shape_check;
ALTER TABLE cognition_private.understanding_revisions ADD CONSTRAINT cognition_understanding_revisions_shape_check CHECK (
        (revision_kind = 'REATTRIBUTION') = ((subject_cu_id IS NULL) <> (subject_focus_id IS NULL))
        AND (revision_kind = 'NAME') = (name_text IS NOT NULL)
        AND (revision_kind = 'RELATION') = (relation IS NOT NULL)
        AND (revision_kind IN ('RELATION', 'MERGE', 'SPLIT')) = (related_thread_id IS NOT NULL)
        AND (revision_kind = 'REINSTATEMENT') = (reinstates_revision_id IS NOT NULL)
        AND (revision_kind = 'READING_VERSION') = (reading_id IS NOT NULL)
        -- ISR-01 (0281): a MERGE by the PERSON may rest on the act itself; every other merge on an evidence item.
        AND (revision_kind NOT IN ('GIST', 'MERGE') OR evidence_item_id IS NOT NULL OR (revision_kind = 'MERGE' AND author = 'PERSON'))
        AND (author IN ('PERSON', 'OPERATOR') OR evidence_item_id IS NOT NULL)
        AND (related_thread_id IS NULL OR related_thread_id <> thread_id));

SELECT pg_temp.isr01_0281_edit('cognition_private.validate_understanding_revision_v1()', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$  IF NEW.revision_kind = 'MERGE' AND NOT EXISTS (SELECT 1 FROM cognition_private.evidence_items i$e$,
    'to', $e$  IF NEW.revision_kind = 'MERGE' AND NOT (NEW.author = 'PERSON' AND NEW.evidence_item_id IS NULL) -- ISR-01 (0281): the person's own act
     AND NOT EXISTS (SELECT 1 FROM cognition_private.evidence_items i$e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. THE ACT WRITER
-- ---------------------------------------------------------------------------------------------------------------------
-- A refusal inside an act: raised, caught by the writer, nothing of the act remains.
CREATE FUNCTION cognition_private.act_refuse_v1(p_code text) RETURNS void
LANGUAGE plpgsql VOLATILE SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'UNDERSTANDING_ACT_REFUSED' USING ERRCODE = 'P0001', DETAIL = 'REJECTED', HINT = p_code;
END$$;

-- The topic a unit is attributed to now (0253 / 0272's current projection), or NULL.
CREATE FUNCTION cognition_private.act_unit_topic_v1(p_user_id uuid, p_cu_id uuid) RETURNS uuid
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT x.thread_id FROM cognition_private.projected_unit_results_v1(NULL, NULL) x
   WHERE x.user_id = p_user_id AND x.cu_id = p_cu_id LIMIT 1
$$;

-- The topic an emerging focus is bound to now, or NULL.
CREATE FUNCTION cognition_private.act_focus_topic_v1(p_user_id uuid, p_focus_id uuid) RETURNS uuid
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT b.thread_id FROM cognition_private.projected_focus_bindings_v1(NULL, NULL) b
   WHERE b.user_id = p_user_id AND b.emerging_focus_id = p_focus_id LIMIT 1
$$;

-- The revision in force for a unit's attribution (its own, or its focus's while attributed), or NULL.
CREATE FUNCTION cognition_private.act_unit_revision_v1(p_user_id uuid, p_cu_id uuid) RETURNS uuid
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT cognition_private.unit_revision_at_v1(p_user_id, u.cu_id, u.emerging_focus_id, u.thread_id IS NOT NULL, NULL, NULL)
    FROM public.conversation_thread_semantic_unit_results u WHERE u.user_id = p_user_id AND u.cu_id = p_cu_id LIMIT 1
$$;

-- Whether the person decided a subject's attribution (the revision in force is the person's).
CREATE FUNCTION cognition_private.act_person_decided_v1(p_revision_id uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT coalesce((SELECT r.author = 'PERSON' FROM cognition_private.understanding_revisions r WHERE r.id = p_revision_id), false)
$$;

-- One revision of an act: its basis is the topic's head at commit (0242 checks it again under the topic's lock).
CREATE FUNCTION cognition_private.act_revision_v1(p_user_id uuid, p_act_id uuid, p_act_kind text, p_author text, p_reason text,
    p_kind text, p_thread uuid, p_related uuid, p_relation text, p_cu uuid, p_focus uuid, p_name text, p_reinstates uuid,
    p_evidence uuid, p_session uuid, p_source uuid, p_prompt text, p_model text, p_effort text, p_detached boolean)
RETURNS uuid
LANGUAGE plpgsql VOLATILE SET search_path = '' AS $$
DECLARE
  v_id uuid := pg_catalog.gen_random_uuid();
  v_ord integer;
BEGIN
  INSERT INTO cognition_private.understanding_revisions (id, user_id, revision_kind, author, reason_code, thread_id, related_thread_id,
      relation, subject_cu_id, subject_focus_id, name_text, reinstates_revision_id, supersedes_revision_id, evidence_item_id,
      anchor_session_id, anchor_sp, source_cu_id, prompt_version, model, reasoning_effort, detached)
  VALUES (v_id, p_user_id, p_kind, p_author, p_reason, p_thread, p_related, p_relation, p_cu, p_focus, p_name, p_reinstates,
      cognition_private.revision_head_v1(p_thread), p_evidence, p_session, CASE WHEN p_session IS NOT NULL THEN 1 END, p_source,
      p_prompt, p_model, p_effort, coalesce(p_detached, false));
  v_ord := (SELECT count(*)::integer FROM cognition_private.understanding_act_revisions a WHERE a.act_id = p_act_id);
  INSERT INTO cognition_private.understanding_act_revisions (act_id, revision_ordinal, revision_id, user_id, act_kind, author)
  VALUES (p_act_id, v_ord, v_id, p_user_id, p_act_kind, p_author);
  RETURN v_id;
END$$;

-- A SPLIT's topic, established at the act's instant (0278's rules for a topic established after the fact).
CREATE FUNCTION cognition_private.act_establish_split_topic_v1(p_user_id uuid, p_act_id uuid, p_units uuid[]) RETURNS uuid
LANGUAGE plpgsql VOLATILE SET search_path = '' AS $$
DECLARE
  v_thread uuid;
  v_home uuid;
  v_told integer;
  v_person integer;
  v_authority public.conversation_world_spatial_authorities;
  v_ids text[];
  v_x numeric[];
  v_y numeric[];
  v_place record;
  v_mark text;
BEGIN
  SELECT c.thread_id, c.home_anchor_id INTO v_thread, v_home FROM public.canonical_thread_identities_v1(p_user_id, p_act_id) c;
  -- 0278's lock order: the identity clock, the world spatial authority, then the naming lock.
  INSERT INTO public.conversation_world_thread_identity_clocks (user_id) VALUES (p_user_id) ON CONFLICT (user_id) DO NOTHING;
  PERFORM 1 FROM public.conversation_world_thread_identity_clocks c WHERE c.user_id = p_user_id FOR UPDATE;
  INSERT INTO public.conversation_world_spatial_authorities (user_id, address_scheme) VALUES (p_user_id, 'QANDEEL_OSDAP_V1')
  ON CONFLICT (user_id) DO NOTHING;
  SELECT * INTO v_authority FROM public.conversation_world_spatial_authorities w WHERE w.user_id = p_user_id FOR UPDATE;
  IF NOT FOUND OR v_authority.address_scheme <> 'QANDEEL_OSDAP_V1' THEN
    RAISE EXCEPTION 'CANONICAL_WORLD_AUTHORITY_MISSING' USING ERRCODE = '55000';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(public.conversation_naming_lock_key_v1(p_user_id));
  IF EXISTS (SELECT 1 FROM public.conversation_threads t WHERE t.id = v_thread) THEN
    PERFORM cognition_private.act_refuse_v1('ACT_SPLIT_ALREADY_ESTABLISHED');
  END IF;
  -- CA-02: at least one unit spoken by the person.
  SELECT count(*) FILTER (WHERE cu.source_role = 'USER') INTO v_told
    FROM public.conversation_units cu WHERE cu.id = ANY (p_units) AND cu.user_id = p_user_id;
  IF v_told = 0 THEN PERFORM cognition_private.act_refuse_v1('ACT_SPLIT_WITHOUT_PERSON_EVIDENCE'); END IF;

  SELECT COALESCE(array_agg(h.thread_id::text ORDER BY h.thread_id), ARRAY[]::text[]),
         COALESCE(array_agg(h.placement_x ORDER BY h.thread_id), ARRAY[]::numeric[]),
         COALESCE(array_agg(h.placement_y ORDER BY h.thread_id), ARRAY[]::numeric[])
    INTO v_ids, v_x, v_y
    FROM public.conversation_thread_homes h WHERE h.user_id = p_user_id AND h.address_scheme = v_authority.address_scheme;
  SELECT p.placement_x, p.placement_y, p.placement_attempt, p.base_x, p.base_y, p.world_fingerprint, p.origin_fingerprint INTO v_place
    FROM public.compute_canonical_home_placement_v1(p_user_id::text, v_thread::text, 'NONE', ARRAY[]::text[], v_ids, v_x, v_y) p;

  -- Origin-detached (0256 / 0278): no founding conversation, no establishment event in any conversation's history.
  -- The topic tables are INTERPRETATION's (0252 / 0270 / 0271): for a person whose INTERPRETATION is ACTIVE only the marked
  -- writer writes them, so the marker is set around these inserts; for a LEGACY person the present writer still writes them
  -- and a marked write would be refused (0271), so it is not set; under HELD 0236's fence refuses either way.
  v_mark := pg_catalog.current_setting('qandeel.cognition_writer', true);
  IF cognition_private.interpretation_active_v1(p_user_id) THEN
    PERFORM pg_catalog.set_config('qandeel.cognition_writer', 'INTERPRETATION', true);
  END IF;
  INSERT INTO public.conversation_threads (id, user_id, grounding_emerging_focus_id, established_session_id, established_cu_id,
      established_sp, established_event_sequence, establishment_path)
  VALUES (v_thread, p_user_id, NULL, NULL, NULL, NULL, 2, CASE WHEN v_told >= 2 THEN 'TE-02' ELSE 'TE-01' END);
  INSERT INTO public.conversation_thread_homes (thread_id, home_anchor_id, user_id, address_scheme,
      placement_x, placement_y, placement_attempt, placement_base_x, placement_base_y,
      world_fingerprint, origin_fingerprint, placement_engine_version,
      established_session_id, established_cu_id, established_sp, established_event_sequence)
  VALUES (v_thread, v_home, p_user_id, 'QANDEEL_OSDAP_V1',
      v_place.placement_x, v_place.placement_y, v_place.placement_attempt, v_place.base_x, v_place.base_y,
      v_place.world_fingerprint, v_place.origin_fingerprint, 'canonical-home-placement-engine-v1', NULL, NULL, NULL, 2);
  -- 0070: every topic carries an identity dossier - the person's own references in the units that tell it, not already
  -- another topic's (a dossier row is immutable and belongs to one topic).
  INSERT INTO public.conversation_thread_identity_evidence (thread_id, evidence_ordinal, user_id, session_id, cu_id, reference_index, exact_surface, source_kind)
  SELECT v_thread, (row_number() OVER (ORDER BY cu.created_at, cu.session_position, cu.id, r.reference_index) - 1)::integer,
         p_user_id, cu.session_id, r.cu_id, r.reference_index, r.anchor_text, 'ESTABLISHMENT'
    FROM public.conversation_reference_resolutions r
    JOIN public.conversation_units cu ON cu.id = r.cu_id AND cu.user_id = p_user_id AND cu.source_role = 'USER'
   WHERE r.cu_id = ANY (p_units) AND length(r.anchor_text) > 0
     AND NOT EXISTS (SELECT 1 FROM public.conversation_thread_identity_evidence ie
                      WHERE ie.session_id = cu.session_id AND ie.cu_id = r.cu_id AND ie.reference_index = r.reference_index);
  GET DIAGNOSTICS v_person = ROW_COUNT;
  PERFORM pg_catalog.set_config('qandeel.cognition_writer', COALESCE(v_mark, ''), true);
  IF v_person = 0 THEN PERFORM cognition_private.act_refuse_v1('ACT_SPLIT_WITHOUT_IDENTITY_SURFACE'); END IF;
  -- The person's topics changed: analyses in flight read again (0070's version).
  UPDATE public.conversation_world_thread_identity_clocks c SET current_version = c.current_version + 1 WHERE c.user_id = p_user_id;
  RETURN v_thread;
END$$;

-- p_act (contract §2.2):
--   {"actId", "kind", "author": STEWARDSHIP | PERSON | OPERATOR, "reasonCode", "basis": {"<threadId>": "<head revision id>" | null},
--    "threadId"?, "intoThreadId"?, "fromThreadId"?, "toThreadId"?, "relatedThreadId"?, "relation"?, "name"?,
--    "subjects"?: [{"cuId"} | {"focusId"}], "moves"?: [{"cuId" | "focusId", "toThreadId": uuid | null}],
--    "evidence"?: {"item": <0238 item, responsibility STEWARDSHIP>, "statement"?: text},
--    "sessionId"?, "sourceCuId"? (a PERSON act inside a conversation), "promptVersion"?, "model"?, "reasoningEffort"?, "episodeId"? (the episode whose end began a stewardship run: counted per episode)}
-- Outcomes: NOT_ACTIVE | HELD_OWED | APPLIED | SHADOW_ONLY | REJECTED | DISCARDED_CONSENT_CHANGED | DISCARDED_SUPPRESSED
--           | SKIPPED_NOT_PERMITTED | ACT_CONFLICT (the act id is another person's).
CREATE FUNCTION public.server_record_understanding_act_v1(p_user_id uuid, p_act jsonb)
RETURNS TABLE (outcome text, reason_code text, revision_ids uuid[], established_thread_id uuid)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
DECLARE
  v_act uuid;
  v_kind text;
  v_author text;
  v_reason text;
  v_mode text;
  v_outcome text;
  v_code text;
  v_message text;
  v_detail text;
  v_hint text;
  v_owner uuid;
  v_thread uuid;
  v_into uuid;
  v_from uuid;
  v_to uuid;
  v_related uuid;
  v_session uuid;
  v_source uuid;
  v_prompt text;
  v_model text;
  v_effort text;
  v_item uuid;
  v_new uuid;
  v_status record;
  v_rev uuid;
  v_ids uuid[] := ARRAY[]::uuid[];
  v_units uuid[];
  v_focuses uuid[];
  v_x record;
  v_k text;
  v_answer record;
  v_overrule boolean;
  v_count integer;
  v_episode uuid;
BEGIN
  -- The request (a malformed one is a programming error, 22023).
  IF p_user_id IS NULL OR p_act IS NULL OR jsonb_typeof(p_act) <> 'object'
     OR EXISTS (SELECT 1 FROM jsonb_object_keys(p_act) k WHERE k NOT IN ('actId', 'kind', 'author', 'reasonCode', 'basis', 'threadId',
          'intoThreadId', 'fromThreadId', 'toThreadId', 'relatedThreadId', 'relation', 'name', 'subjects', 'moves', 'evidence',
          'sessionId', 'sourceCuId', 'promptVersion', 'model', 'reasoningEffort', 'episodeId', 'nameSource', 'episodeActBound'))
     OR p_act ->> 'actId' IS NULL
     OR p_act ->> 'kind' IS NULL OR p_act ->> 'kind' NOT IN ('MERGE', 'REINSTATE', 'RETIRE', 'SPLIT', 'MOVE', 'DETACH', 'RENAME', 'REDESCRIBE', 'RELATE')
     OR p_act ->> 'author' IS NULL OR p_act ->> 'author' NOT IN ('STEWARDSHIP', 'PERSON', 'OPERATOR')
     OR coalesce(p_act ->> 'reasonCode', '') !~ '^[A-Z][A-Z0-9_]{2,63}$'
     OR jsonb_typeof(p_act -> 'basis') IS DISTINCT FROM 'object'
     OR (p_act ? 'subjects' AND (jsonb_typeof(p_act -> 'subjects') <> 'array' OR jsonb_array_length(p_act -> 'subjects') > 256))
     OR (p_act ? 'moves' AND (jsonb_typeof(p_act -> 'moves') <> 'array' OR jsonb_array_length(p_act -> 'moves') > 256))
     OR (p_act ? 'evidence' AND (jsonb_typeof(p_act -> 'evidence') <> 'object' OR jsonb_typeof(p_act -> 'evidence' -> 'item') IS DISTINCT FROM 'object'
         OR p_act -> 'evidence' -> 'item' ->> 'responsibility' IS DISTINCT FROM 'STEWARDSHIP'))
     OR (p_act ->> 'author' <> 'PERSON' AND NOT (p_act ? 'evidence'))
     OR ((p_act ? 'sessionId' OR p_act ? 'sourceCuId') AND p_act ->> 'author' <> 'PERSON') THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  v_act := (p_act ->> 'actId')::uuid;
  v_kind := p_act ->> 'kind';
  v_author := p_act ->> 'author';
  v_reason := p_act ->> 'reasonCode';
  v_thread := (p_act ->> 'threadId')::uuid;
  v_into := (p_act ->> 'intoThreadId')::uuid;
  v_from := (p_act ->> 'fromThreadId')::uuid;
  v_to := (p_act ->> 'toThreadId')::uuid;
  v_related := (p_act ->> 'relatedThreadId')::uuid;
  v_episode := (p_act ->> 'episodeId')::uuid;
  v_session := (p_act ->> 'sessionId')::uuid;
  v_source := (p_act ->> 'sourceCuId')::uuid;
  v_prompt := CASE WHEN p_act ->> 'promptVersion' ~ '^[A-Za-z0-9_.:-]{1,64}$' THEN p_act ->> 'promptVersion' END;
  v_model := CASE WHEN p_act ->> 'model' ~ '^[A-Za-z0-9_.:-]{1,64}$' THEN p_act ->> 'model' END;
  v_effort := CASE WHEN p_act ->> 'reasoningEffort' IN ('none', 'minimal', 'low', 'medium', 'high', 'xhigh') THEN p_act ->> 'reasoningEffort' END;
  -- Each kind's own fields (and the topics its basis must name).
  IF (v_kind = 'MERGE' AND (v_thread IS NULL OR v_into IS NULL OR v_thread = v_into OR NOT (p_act -> 'basis' ? v_thread::text) OR NOT (p_act -> 'basis' ? v_into::text)))
     OR (v_kind IN ('REINSTATE', 'RETIRE', 'RENAME', 'REDESCRIBE') AND (v_thread IS NULL OR NOT (p_act -> 'basis' ? v_thread::text)))
     OR (v_kind = 'RELATE' AND (v_thread IS NULL OR v_related IS NULL OR v_thread = v_related OR NOT (p_act -> 'basis' ? v_thread::text)
                                OR coalesce(p_act ->> 'relation', '') NOT IN ('PART_OF', 'CONTAINS', 'RELATED', 'NOT_RELATED')))
     OR (v_kind = 'SPLIT' AND (v_from IS NULL OR NOT (p_act -> 'basis' ? v_from::text)
                               OR (p_act ->> 'name' IS NULL AND NOT (v_author = 'PERSON' AND coalesce(p_act ->> 'nameSource', '') = 'ANDEEL'))
                               OR jsonb_typeof(p_act -> 'subjects') IS DISTINCT FROM 'array'))
     OR (v_kind = 'MOVE' AND (v_to IS NULL OR NOT (p_act -> 'basis' ? v_to::text) OR jsonb_typeof(p_act -> 'subjects') IS DISTINCT FROM 'array'))
     OR (v_kind = 'DETACH' AND jsonb_typeof(p_act -> 'subjects') IS DISTINCT FROM 'array')
     -- PO proof B: the episode's act bound travels with a stewardship act of an episode (the worker's configured bound, 1..3)
     OR (p_act ? 'episodeActBound' AND (v_author <> 'STEWARDSHIP' OR v_episode IS NULL OR jsonb_typeof(p_act -> 'episodeActBound') <> 'number'
                                        OR (p_act ->> 'episodeActBound') NOT IN ('1', '2', '3')))
     -- amendment 4: who named a split's new topic (a name ANDEEL proposed and the person confirmed stays refinable)
     OR (p_act ? 'nameSource' AND (v_kind <> 'SPLIT' OR coalesce(p_act ->> 'nameSource', '') NOT IN ('PERSON', 'ANDEEL')
                                   OR (v_author <> 'PERSON' AND coalesce(p_act ->> 'nameSource', '') <> 'ANDEEL')))
     OR (v_kind = 'RENAME' AND p_act ->> 'name' IS NULL)
     OR (v_kind = 'REDESCRIBE' AND (NOT (p_act ? 'evidence') OR coalesce(p_act -> 'evidence' ->> 'statement', '') = ''))
     OR (v_kind <> 'RETIRE' AND p_act ? 'moves')
     OR EXISTS (SELECT 1 FROM jsonb_array_elements(coalesce(p_act -> 'subjects', '[]'::jsonb)) s
                 WHERE jsonb_typeof(s) <> 'object' OR ((s ? 'cuId') = (s ? 'focusId'))
                    OR EXISTS (SELECT 1 FROM jsonb_object_keys(s) k WHERE k NOT IN ('cuId', 'focusId')))
     OR EXISTS (SELECT 1 FROM jsonb_array_elements(coalesce(p_act -> 'moves', '[]'::jsonb)) s
                 WHERE jsonb_typeof(s) <> 'object' OR ((s ? 'cuId') = (s ? 'focusId')) OR NOT (s ? 'toThreadId')
                    OR EXISTS (SELECT 1 FROM jsonb_object_keys(s) k WHERE k NOT IN ('cuId', 'focusId', 'toThreadId'))) THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;

  v_mode := (SELECT m.mode FROM public.server_activation_mode_v1(p_user_id, 'STEWARDSHIP') m);
  IF v_mode IS NOT DISTINCT FROM 'LEGACY' THEN
    RETURN QUERY SELECT 'NOT_ACTIVE'::text, NULL::text, NULL::uuid[], NULL::uuid;
    RETURN;
  END IF;
  -- PO proof B. One act id executes once at a time: a second execution waits, then answers as the first was applied (the
  -- replay below). A stewardship act of an episode is serialised with the episode's other acts, so its bound is exact
  -- across processes. Both locks are this writer's own and are taken before every other lock it takes.
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('understanding-act:' || v_act::text, 0));
  IF v_author = 'STEWARDSHIP' AND v_episode IS NOT NULL THEN
    PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('stewardship-episode:' || v_episode::text, 0));
  END IF;
  -- A replayed act answers as it was applied; another person's act id is refused.
  SELECT a.user_id INTO v_owner FROM cognition_private.understanding_act_revisions a WHERE a.act_id = v_act LIMIT 1;
  IF FOUND THEN
    RETURN QUERY SELECT CASE WHEN v_owner = p_user_id THEN 'APPLIED' ELSE 'ACT_CONFLICT' END, NULL::text,
                        CASE WHEN v_owner = p_user_id THEN ARRAY(SELECT a.revision_id FROM cognition_private.understanding_act_revisions a
                                                                  WHERE a.act_id = v_act ORDER BY a.revision_ordinal) END,
                        NULL::uuid;
    RETURN;
  END IF;

  IF v_mode = 'HELD' AND v_author <> 'PERSON' THEN
    v_outcome := 'HELD_OWED';
  ELSE
    PERFORM cognition_private.lock_person_v1(p_user_id, false);
    -- PO proof B, lock order: every topic this act can write a revision on (a superset), locked in one ascending order
    -- before its first revision. 0242 takes a topic's lock and then the person's naming lock with each revision, so an act
    -- of several topics otherwise took the later ones under the naming lock, in its own writing order (a deadlock between
    -- two acts). A split's new topic is not locked here: no other transaction can know it.
    FOR v_k IN SELECT DISTINCT z.t::text FROM (
        SELECT (p_act ->> k)::uuid AS t FROM unnest(ARRAY['threadId', 'intoThreadId', 'fromThreadId', 'toThreadId', 'relatedThreadId']) k
        UNION SELECT k::uuid FROM jsonb_object_keys(coalesce(p_act -> 'basis', '{}'::jsonb)) k
        UNION SELECT (m ->> 'toThreadId')::uuid FROM jsonb_array_elements(coalesce(p_act -> 'moves', '[]'::jsonb)) m
        UNION SELECT u.thread_id FROM cognition_private.projected_unit_results_v1(NULL, NULL) u
               WHERE u.user_id = p_user_id
                 AND (u.cu_id IN (SELECT (x ->> 'cuId')::uuid FROM jsonb_array_elements(coalesce(p_act -> 'subjects', '[]'::jsonb) || coalesce(p_act -> 'moves', '[]'::jsonb)) x)
                      OR u.emerging_focus_id IN (SELECT (x ->> 'focusId')::uuid FROM jsonb_array_elements(coalesce(p_act -> 'subjects', '[]'::jsonb) || coalesce(p_act -> 'moves', '[]'::jsonb)) x)
                      OR (v_kind = 'REINSTATE' AND (u.cu_id, u.emerging_focus_id) IN (
                            SELECT coalesce(rr.subject_cu_id, u.cu_id), coalesce(rr.subject_focus_id, u.emerging_focus_id)
                              FROM cognition_private.understanding_act_revisions ra
                              JOIN cognition_private.understanding_revisions rr ON rr.id = ra.revision_id
                             WHERE ra.act_id = cognition_private.revision_act_v1((SELECT st.status_revision_id
                                     FROM cognition_private.understanding_status_at_v1(p_user_id, v_thread, NULL, NULL) st))
                               AND rr.revision_kind = 'REATTRIBUTION')))) z
      WHERE z.t IS NOT NULL ORDER BY 1 LOOP
      PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('understanding-thread:' || v_k, 0));
    END LOOP;
    v_overrule := v_author = 'STEWARDSHIP' OR (v_author = 'OPERATOR' AND v_reason <> 'OPERATOR_PERSON_ORDER');
    BEGIN
      -- PO proof B: the episode's act bound, counted under the episode's lock (what the world read counts as actsThisEpisode).
      IF v_author = 'STEWARDSHIP' AND v_episode IS NOT NULL
         AND (SELECT count(*) FROM cognition_private.decision_records d
               WHERE d.user_id = p_user_id AND d.responsibility = 'STEWARDSHIP' AND d.decision_kind = 'UNDERSTANDING_ACT'
                 AND d.outcome IN ('APPLIED', 'SHADOW_ONLY') AND v_episode = ANY (d.subject_ids))
             >= coalesce((p_act ->> 'episodeActBound')::integer, 3) THEN
        PERFORM cognition_private.act_refuse_v1('STEWARDSHIP_EPISODE_ACT_BOUND');
      END IF;
      -- The basis: every named topic's head is the one the act was computed against (CA-01 item 8).
      FOR v_k IN SELECT k FROM jsonb_object_keys(p_act -> 'basis') k LOOP
        IF cognition_private.revision_head_v1(v_k::uuid) IS DISTINCT FROM (p_act -> 'basis' ->> v_k)::uuid THEN
          PERFORM cognition_private.act_refuse_v1('REVISION_BASIS_STALE');
        END IF;
      END LOOP;

      -- The evidence (STEWARDSHIP / OPERATOR; optional for the person). A SPLIT records it once its topic exists.
      IF p_act ? 'evidence' AND v_kind <> 'SPLIT' THEN
        SELECT e.outcome AS o, e.reason_code AS r INTO v_answer FROM public.server_record_evidence_item_v1(p_user_id, p_act -> 'evidence' -> 'item') e;
        IF v_answer.o IS DISTINCT FROM 'APPLIED' THEN
          RAISE EXCEPTION 'UNDERSTANDING_ACT_REFUSED' USING ERRCODE = 'P0001', DETAIL = coalesce(v_answer.o, 'REJECTED'), HINT = coalesce(v_answer.r, 'ACT_EVIDENCE_REFUSED');
        END IF;
        v_item := (p_act -> 'evidence' -> 'item' ->> 'itemId')::uuid;
        IF coalesce(p_act -> 'evidence' ->> 'statement', '') <> ''
           AND public.server_record_evidence_statement_v1(p_user_id, v_item, p_act -> 'evidence' ->> 'statement') IS DISTINCT FROM 'RECORDED' THEN
          PERFORM cognition_private.act_refuse_v1('ACT_STATEMENT_NOT_RECORDED');
        END IF;
      END IF;

      IF v_kind = 'MERGE' THEN
        IF NOT cognition_private.thread_in_force_v1(p_user_id, v_thread, NULL, NULL) THEN PERFORM cognition_private.act_refuse_v1('ACT_TOPIC_NOT_IN_FORCE'); END IF;
        IF NOT cognition_private.thread_in_force_v1(p_user_id, v_into, NULL, NULL) THEN PERFORM cognition_private.act_refuse_v1('ACT_MERGE_INTO_NOT_IN_FORCE'); END IF;
        IF v_overrule AND (cognition_private.act_person_decided_v1((SELECT s.status_revision_id FROM cognition_private.understanding_status_at_v1(p_user_id, v_thread, NULL, NULL) s))
                           OR EXISTS (SELECT 1 FROM cognition_private.understanding_revisions r
                                       WHERE r.user_id = p_user_id AND r.author = 'PERSON' AND r.revision_kind IN ('SPLIT', 'RELATION')
                                         AND ((r.thread_id = v_thread AND r.related_thread_id = v_into) OR (r.thread_id = v_into AND r.related_thread_id = v_thread))
                                         AND (r.revision_kind = 'SPLIT' OR r.relation = 'NOT_RELATED')
                                         AND cognition_private.revision_readable_v1(r.id))
                           -- PO proof A: a member the person placed is the person's decision; a bulk member move never carries it.
                           OR EXISTS (SELECT 1 FROM cognition_private.projected_unit_results_v1(NULL, NULL) pu
                                       WHERE pu.user_id = p_user_id
                                         AND (pu.thread_id = v_thread
                                              OR pu.emerging_focus_id IN (SELECT mb.emerging_focus_id FROM cognition_private.projected_focus_bindings_v1(NULL, NULL) mb
                                                                           WHERE mb.user_id = p_user_id AND mb.thread_id = v_thread))
                                         AND cognition_private.act_person_decided_v1(cognition_private.act_unit_revision_v1(p_user_id, pu.cu_id)))
                           OR EXISTS (SELECT 1 FROM cognition_private.projected_focus_bindings_v1(NULL, NULL) pb
                                       WHERE pb.user_id = p_user_id AND pb.thread_id = v_thread
                                         AND cognition_private.act_person_decided_v1(cognition_private.focus_revision_at_v1(p_user_id, pb.emerging_focus_id, NULL, NULL)))) THEN
          PERFORM cognition_private.act_refuse_v1('ACT_OVERRULES_PERSON');
        END IF;
        v_ids := v_ids || cognition_private.act_revision_v1(p_user_id, v_act, v_kind, v_author, v_reason, 'MERGE', v_thread, v_into, NULL, NULL, NULL,
                   NULL, NULL, v_item, v_session, v_source, v_prompt, v_model, v_effort, false);
        -- The members follow the survivor: every strand, then every unit still attributed to the absorbed topic.
        FOR v_x IN SELECT DISTINCT b.emerging_focus_id AS f FROM cognition_private.projected_focus_bindings_v1(NULL, NULL) b
                    WHERE b.user_id = p_user_id AND b.thread_id = v_thread ORDER BY 1 LOOP
          v_ids := v_ids || cognition_private.act_revision_v1(p_user_id, v_act, v_kind, v_author, 'MERGE_MEMBER', 'REATTRIBUTION', v_into, NULL, NULL, NULL,
                     v_x.f, NULL, NULL, v_item, v_session, v_source, v_prompt, v_model, v_effort, false);
        END LOOP;
        FOR v_x IN SELECT DISTINCT u.cu_id AS c FROM cognition_private.projected_unit_results_v1(NULL, NULL) u
                    WHERE u.user_id = p_user_id AND u.thread_id = v_thread ORDER BY 1 LOOP
          v_ids := v_ids || cognition_private.act_revision_v1(p_user_id, v_act, v_kind, v_author, 'MERGE_MEMBER', 'REATTRIBUTION', v_into, NULL, NULL, v_x.c,
                     NULL, NULL, NULL, v_item, v_session, v_source, v_prompt, v_model, v_effort, false);
        END LOOP;

      ELSIF v_kind = 'REINSTATE' THEN
        SELECT * INTO v_status FROM cognition_private.understanding_status_at_v1(p_user_id, v_thread, NULL, NULL);
        IF v_status.status IS NULL OR v_status.status = 'ACTIVE' THEN PERFORM cognition_private.act_refuse_v1('REVISION_REINSTATEMENT_NOT_IN_FORCE'); END IF;
        IF v_overrule AND cognition_private.act_person_decided_v1(v_status.status_revision_id) THEN
          PERFORM cognition_private.act_refuse_v1('ACT_OVERRULES_PERSON');
        END IF;
        -- PO proof A: a strand the reinstatement brings back carries its units, and the newer revision wins (0253). A unit of
        -- it whose attribution in force is a later decision of the person's keeps that decision: a stewardship reinstatement
        -- is refused whole; the person's own is followed by that unit's placement, re-stated inside the same act.
        v_units := ARRAY(SELECT DISTINCT cognition_private.act_unit_revision_v1(p_user_id, fu.cu_id)
                           FROM cognition_private.understanding_act_revisions ka
                           JOIN cognition_private.understanding_revisions kr ON kr.id = ka.revision_id
                           JOIN cognition_private.projected_unit_results_v1(NULL, NULL) fu
                             ON fu.user_id = p_user_id AND fu.emerging_focus_id = kr.subject_focus_id
                          WHERE ka.act_id = cognition_private.revision_act_v1(v_status.status_revision_id)
                            AND kr.revision_kind = 'REATTRIBUTION' AND kr.subject_focus_id IS NOT NULL
                            AND cognition_private.focus_revision_at_v1(p_user_id, kr.subject_focus_id, NULL, NULL) = kr.id
                            AND cognition_private.act_person_decided_v1(cognition_private.act_unit_revision_v1(p_user_id, fu.cu_id)));
        IF v_overrule AND cardinality(v_units) > 0 THEN
          PERFORM cognition_private.act_refuse_v1('ACT_OVERRULES_PERSON');
        END IF;
        v_ids := v_ids || cognition_private.act_revision_v1(p_user_id, v_act, v_kind, v_author, v_reason, 'REINSTATEMENT', v_thread, NULL, NULL, NULL, NULL,
                   NULL, v_status.status_revision_id, v_item, v_session, v_source, v_prompt, v_model, v_effort, false);
        -- The members the merge (or the retirement's moves) took, whose attribution in force is still that act's, come back.
        FOR v_x IN SELECT r.id, r.subject_cu_id AS c, r.subject_focus_id AS f
                     FROM cognition_private.understanding_act_revisions a
                     JOIN cognition_private.understanding_revisions r ON r.id = a.revision_id
                    WHERE a.act_id = cognition_private.revision_act_v1(v_status.status_revision_id)
                      AND r.revision_kind = 'REATTRIBUTION' AND r.id <> v_status.status_revision_id
                    ORDER BY a.revision_ordinal LOOP
          IF (v_x.f IS NOT NULL AND cognition_private.focus_revision_at_v1(p_user_id, v_x.f, NULL, NULL) = v_x.id)
             OR (v_x.c IS NOT NULL AND cognition_private.act_unit_revision_v1(p_user_id, v_x.c) = v_x.id) THEN
            v_ids := v_ids || cognition_private.act_revision_v1(p_user_id, v_act, v_kind, v_author, 'REINSTATED_MEMBER', 'REATTRIBUTION', v_thread, NULL, NULL,
                       v_x.c, v_x.f, NULL, NULL, v_item, v_session, v_source, v_prompt, v_model, v_effort, false);
          END IF;
        END LOOP;
        FOR v_x IN SELECT k.subject_cu_id AS c, k.thread_id AS t, k.detached AS d FROM cognition_private.understanding_revisions k
                    WHERE k.id = ANY (v_units) AND k.subject_cu_id IS NOT NULL ORDER BY k.seq LOOP
          v_ids := v_ids || cognition_private.act_revision_v1(p_user_id, v_act, v_kind, v_author, 'REINSTATE_KEPT_PERSON', 'REATTRIBUTION', v_x.t, NULL, NULL,
                     v_x.c, NULL, NULL, NULL, v_item, v_session, v_source, v_prompt, v_model, v_effort, v_x.d);
        END LOOP;

      ELSIF v_kind = 'RETIRE' THEN
        IF NOT cognition_private.thread_in_force_v1(p_user_id, v_thread, NULL, NULL) THEN PERFORM cognition_private.act_refuse_v1('ACT_TOPIC_NOT_IN_FORCE'); END IF;
        IF v_overrule AND (cognition_private.act_person_decided_v1((SELECT s.status_revision_id FROM cognition_private.understanding_status_at_v1(p_user_id, v_thread, NULL, NULL) s))
                           -- PO proof A: a member the person placed is the person's decision; a bulk member move never carries it.
                           OR EXISTS (SELECT 1 FROM cognition_private.projected_unit_results_v1(NULL, NULL) pu
                                       WHERE pu.user_id = p_user_id AND pu.thread_id = v_thread
                                         AND cognition_private.act_person_decided_v1(cognition_private.act_unit_revision_v1(p_user_id, pu.cu_id)))
                           OR EXISTS (SELECT 1 FROM cognition_private.projected_focus_bindings_v1(NULL, NULL) pb
                                       WHERE pb.user_id = p_user_id AND pb.thread_id = v_thread
                                         AND cognition_private.act_person_decided_v1(cognition_private.focus_revision_at_v1(p_user_id, pb.emerging_focus_id, NULL, NULL)))) THEN
          PERFORM cognition_private.act_refuse_v1('ACT_OVERRULES_PERSON');
        END IF;
        v_ids := v_ids || cognition_private.act_revision_v1(p_user_id, v_act, v_kind, v_author, v_reason, 'RETIREMENT', v_thread, NULL, NULL, NULL, NULL,
                   NULL, NULL, v_item, v_session, v_source, v_prompt, v_model, v_effort, false);
        FOR v_x IN SELECT (m ->> 'cuId')::uuid AS c, (m ->> 'focusId')::uuid AS f, (m ->> 'toThreadId')::uuid AS t
                     FROM jsonb_array_elements(p_act -> 'moves') WITH ORDINALITY AS z(m, n) ORDER BY n LOOP
          IF (v_x.c IS NOT NULL AND cognition_private.act_unit_topic_v1(p_user_id, v_x.c) IS DISTINCT FROM v_thread)
             OR (v_x.f IS NOT NULL AND cognition_private.act_focus_topic_v1(p_user_id, v_x.f) IS DISTINCT FROM v_thread) THEN
            PERFORM cognition_private.act_refuse_v1('ACT_SUBJECT_NOT_OF_TOPIC');
          END IF;
          IF v_x.t IS NOT NULL AND NOT cognition_private.thread_in_force_v1(p_user_id, v_x.t, NULL, NULL) THEN
            PERFORM cognition_private.act_refuse_v1('ACT_TOPIC_NOT_IN_FORCE');
          END IF;
          IF v_overrule AND cognition_private.act_person_decided_v1(CASE WHEN v_x.c IS NOT NULL THEN cognition_private.act_unit_revision_v1(p_user_id, v_x.c)
                                                                         ELSE cognition_private.focus_revision_at_v1(p_user_id, v_x.f, NULL, NULL) END) THEN
            PERFORM cognition_private.act_refuse_v1('ACT_OVERRULES_PERSON');
          END IF;
          -- PO proof A: a strand carries its units; one the person placed is the person's decision, wherever it now is.
          IF v_overrule AND v_x.f IS NOT NULL
             AND EXISTS (SELECT 1 FROM cognition_private.projected_unit_results_v1(NULL, NULL) fu
                          WHERE fu.user_id = p_user_id AND fu.emerging_focus_id = v_x.f
                            AND cognition_private.act_person_decided_v1(cognition_private.act_unit_revision_v1(p_user_id, fu.cu_id))) THEN
            PERFORM cognition_private.act_refuse_v1('ACT_OVERRULES_PERSON');
          END IF;
          IF v_x.t IS NOT NULL THEN
            v_ids := v_ids || cognition_private.act_revision_v1(p_user_id, v_act, v_kind, v_author, 'RETIREMENT_MOVE', 'REATTRIBUTION', v_x.t, NULL, NULL,
                       v_x.c, v_x.f, NULL, NULL, v_item, v_session, v_source, v_prompt, v_model, v_effort, false);
          ELSE
            -- To no topic: 0272's detached form, one unit at a time (a strand: each of its units of this topic).
            FOR v_rev IN SELECT DISTINCT u.cu_id FROM cognition_private.projected_unit_results_v1(NULL, NULL) u
                          WHERE u.user_id = p_user_id AND u.thread_id = v_thread
                            AND (u.cu_id = v_x.c OR (v_x.f IS NOT NULL AND u.emerging_focus_id = v_x.f)) ORDER BY 1 LOOP
              v_ids := v_ids || cognition_private.act_revision_v1(p_user_id, v_act, v_kind, v_author, 'RETIREMENT_MOVE', 'REATTRIBUTION', v_thread, NULL, NULL,
                         v_rev, NULL, NULL, NULL, v_item, v_session, v_source, v_prompt, v_model, v_effort, true);
            END LOOP;
          END IF;
        END LOOP;

      ELSIF v_kind IN ('MOVE', 'DETACH', 'SPLIT') THEN
        v_units := ARRAY[]::uuid[];
        v_focuses := ARRAY[]::uuid[];
        FOR v_x IN SELECT (s ->> 'cuId')::uuid AS c, (s ->> 'focusId')::uuid AS f
                     FROM jsonb_array_elements(p_act -> 'subjects') WITH ORDINALITY AS z(s, n) ORDER BY n LOOP
          v_code := NULL;
          v_rev := CASE WHEN v_x.c IS NOT NULL THEN cognition_private.act_unit_topic_v1(p_user_id, v_x.c) ELSE cognition_private.act_focus_topic_v1(p_user_id, v_x.f) END;
          -- A MOVE may also give a topic to a unit that has none ("this belongs to X"), when the unit was analysed (it has a
          -- result row the projection re-points); a strand with no topic has no binding to re-point.
          IF (v_rev IS NULL AND NOT (v_kind = 'MOVE' AND v_x.c IS NOT NULL
                                     AND EXISTS (SELECT 1 FROM public.conversation_thread_semantic_unit_results u WHERE u.user_id = p_user_id AND u.cu_id = v_x.c)))
             OR (v_kind = 'SPLIT' AND v_rev IS DISTINCT FROM v_from) OR (v_kind = 'MOVE' AND v_rev = v_to) THEN
            PERFORM cognition_private.act_refuse_v1('ACT_SUBJECT_NOT_OF_TOPIC');
          END IF;
          IF v_overrule AND cognition_private.act_person_decided_v1(CASE WHEN v_x.c IS NOT NULL THEN cognition_private.act_unit_revision_v1(p_user_id, v_x.c)
                                                                         ELSE cognition_private.focus_revision_at_v1(p_user_id, v_x.f, NULL, NULL) END) THEN
            PERFORM cognition_private.act_refuse_v1('ACT_OVERRULES_PERSON');
          END IF;
          -- PO proof A: a strand carries its units; one the person placed is the person's decision, wherever it now is.
          IF v_overrule AND v_x.f IS NOT NULL
             AND EXISTS (SELECT 1 FROM cognition_private.projected_unit_results_v1(NULL, NULL) fu
                          WHERE fu.user_id = p_user_id AND fu.emerging_focus_id = v_x.f
                            AND cognition_private.act_person_decided_v1(cognition_private.act_unit_revision_v1(p_user_id, fu.cu_id))) THEN
            PERFORM cognition_private.act_refuse_v1('ACT_OVERRULES_PERSON');
          END IF;
          IF v_x.c IS NOT NULL THEN v_units := v_units || v_x.c; ELSE v_focuses := v_focuses || v_x.f; END IF;
        END LOOP;
        IF cardinality(v_units) + cardinality(v_focuses) = 0 THEN
          PERFORM cognition_private.act_refuse_v1(CASE WHEN v_kind = 'SPLIT' THEN 'ACT_SPLIT_EMPTY' ELSE 'ACT_SUBJECT_NOT_OF_TOPIC' END);
        END IF;

        IF v_kind = 'MOVE' THEN
          IF NOT cognition_private.thread_in_force_v1(p_user_id, v_to, NULL, NULL) THEN PERFORM cognition_private.act_refuse_v1('ACT_TOPIC_NOT_IN_FORCE'); END IF;
          FOR v_x IN SELECT f FROM unnest(v_focuses) f LOOP
            v_ids := v_ids || cognition_private.act_revision_v1(p_user_id, v_act, v_kind, v_author, v_reason, 'REATTRIBUTION', v_to, NULL, NULL, NULL, v_x.f,
                       NULL, NULL, v_item, v_session, v_source, v_prompt, v_model, v_effort, false);
          END LOOP;
          FOR v_x IN SELECT c FROM unnest(v_units) c LOOP
            v_ids := v_ids || cognition_private.act_revision_v1(p_user_id, v_act, v_kind, v_author, v_reason, 'REATTRIBUTION', v_to, NULL, NULL, v_x.c, NULL,
                       NULL, NULL, v_item, v_session, v_source, v_prompt, v_model, v_effort, false);
          END LOOP;

        ELSIF v_kind = 'DETACH' THEN
          -- 0272's detached form: one unit at a time, in the ledger of the topic it leaves; a strand = its attributed units.
          FOR v_x IN SELECT DISTINCT u.cu_id AS c, u.thread_id AS t FROM cognition_private.projected_unit_results_v1(NULL, NULL) u
                      WHERE u.user_id = p_user_id AND u.thread_id IS NOT NULL
                        AND (u.cu_id = ANY (v_units) OR u.emerging_focus_id = ANY (v_focuses)) ORDER BY 1 LOOP
            v_ids := v_ids || cognition_private.act_revision_v1(p_user_id, v_act, v_kind, v_author, v_reason, 'REATTRIBUTION', v_x.t, NULL, NULL, v_x.c, NULL,
                       NULL, NULL, v_item, v_session, v_source, v_prompt, v_model, v_effort, true);
          END LOOP;

        ELSE -- SPLIT
          IF NOT cognition_private.thread_in_force_v1(p_user_id, v_from, NULL, NULL) THEN PERFORM cognition_private.act_refuse_v1('ACT_TOPIC_NOT_IN_FORCE'); END IF;
          -- The units that leave: the subjects' own, and every unit of a subject strand attributed to the source topic.
          v_units := ARRAY(SELECT DISTINCT u.cu_id FROM cognition_private.projected_unit_results_v1(NULL, NULL) u
                            WHERE u.user_id = p_user_id AND u.thread_id = v_from
                              AND (u.cu_id = ANY (v_units) OR u.emerging_focus_id = ANY (v_focuses)));
          -- Both topics keep a subject: the source must keep at least one unit.
          IF NOT EXISTS (SELECT 1 FROM cognition_private.projected_unit_results_v1(NULL, NULL) u
                          WHERE u.user_id = p_user_id AND u.thread_id = v_from AND NOT (u.cu_id = ANY (v_units))) THEN
            PERFORM cognition_private.act_refuse_v1('ACT_SPLIT_WHOLE');
          END IF;
          v_new := cognition_private.act_establish_split_topic_v1(p_user_id, v_act, v_units);
          IF p_act ? 'evidence' THEN
            SELECT e.outcome AS o, e.reason_code AS r INTO v_answer
              FROM public.server_record_evidence_item_v1(p_user_id, (p_act -> 'evidence' -> 'item') || jsonb_build_object('subjectId', v_new)) e;
            IF v_answer.o IS DISTINCT FROM 'APPLIED' THEN
              RAISE EXCEPTION 'UNDERSTANDING_ACT_REFUSED' USING ERRCODE = 'P0001', DETAIL = coalesce(v_answer.o, 'REJECTED'), HINT = coalesce(v_answer.r, 'ACT_EVIDENCE_REFUSED');
            END IF;
            v_item := (p_act -> 'evidence' -> 'item' ->> 'itemId')::uuid;
            IF coalesce(p_act -> 'evidence' ->> 'statement', '') <> ''
               AND public.server_record_evidence_statement_v1(p_user_id, v_item, p_act -> 'evidence' ->> 'statement') IS DISTINCT FROM 'RECORDED' THEN
              PERFORM cognition_private.act_refuse_v1('ACT_STATEMENT_NOT_RECORDED');
            END IF;
          END IF;
          v_ids := v_ids || cognition_private.act_revision_v1(p_user_id, v_act, v_kind, v_author, v_reason, 'SPLIT', v_new, v_from, NULL, NULL, NULL,
                     NULL, NULL, v_item, v_session, v_source, v_prompt, v_model, v_effort, false);
          -- amendment 4: with no name (the person kept the matter apart; ANDEEL names it later through stewardship) no NAME is written.
          IF p_act ->> 'name' IS NOT NULL THEN
          v_ids := v_ids || cognition_private.act_revision_v1(p_user_id, v_act, v_kind, v_author,
                     CASE WHEN v_author = 'PERSON' AND p_act ->> 'nameSource' = 'ANDEEL' THEN 'SPLIT_NAME_PROPOSED' ELSE 'SPLIT_NAME' END, 'NAME', v_new, NULL, NULL, NULL, NULL,
                     p_act ->> 'name', NULL, v_item, v_session, v_source, v_prompt, v_model, v_effort, false);
          END IF;
          FOR v_x IN SELECT f FROM unnest(v_focuses) f LOOP
            v_ids := v_ids || cognition_private.act_revision_v1(p_user_id, v_act, v_kind, v_author, 'SPLIT_MEMBER', 'REATTRIBUTION', v_new, NULL, NULL, NULL, v_x.f,
                       NULL, NULL, v_item, v_session, v_source, v_prompt, v_model, v_effort, false);
          END LOOP;
          FOR v_x IN SELECT u.cu_id AS c FROM cognition_private.projected_unit_results_v1(NULL, NULL) u
                      WHERE u.user_id = p_user_id AND u.thread_id = v_from AND u.cu_id = ANY (v_units) ORDER BY 1 LOOP
            v_ids := v_ids || cognition_private.act_revision_v1(p_user_id, v_act, v_kind, v_author, 'SPLIT_MEMBER', 'REATTRIBUTION', v_new, NULL, NULL, v_x.c, NULL,
                       NULL, NULL, v_item, v_session, v_source, v_prompt, v_model, v_effort, false);
          END LOOP;
        END IF;

      ELSIF v_kind = 'RENAME' THEN
        IF NOT cognition_private.thread_in_force_v1(p_user_id, v_thread, NULL, NULL) THEN PERFORM cognition_private.act_refuse_v1('ACT_TOPIC_NOT_IN_FORCE'); END IF;
        -- The person's own name (0198's alias) is the person's decision: stewardship does not rename over it.
        IF v_overrule AND (EXISTS (SELECT 1 FROM public.conversation_thread_aliases a WHERE a.thread_id = v_thread AND a.user_id = p_user_id)
                           -- ... and so is the name in force when the person gave it (amendment 4; a proposed name stays refinable)
                           OR coalesce((SELECT nr.author = 'PERSON' AND nr.reason_code IS DISTINCT FROM 'SPLIT_NAME_PROPOSED'
                                          FROM cognition_private.understanding_revisions nr
                                         WHERE nr.user_id = p_user_id AND nr.thread_id = v_thread AND nr.revision_kind = 'NAME'
                                           AND cognition_private.revision_readable_v1(nr.id) ORDER BY nr.seq DESC LIMIT 1), false)) THEN
          PERFORM cognition_private.act_refuse_v1('ACT_OVERRULES_PERSON');
        END IF;
        v_ids := v_ids || cognition_private.act_revision_v1(p_user_id, v_act, v_kind, v_author, v_reason, 'NAME', v_thread, NULL, NULL, NULL, NULL,
                   p_act ->> 'name', NULL, v_item, v_session, v_source, v_prompt, v_model, v_effort, false);

      ELSIF v_kind = 'REDESCRIBE' THEN
        IF NOT cognition_private.thread_in_force_v1(p_user_id, v_thread, NULL, NULL) THEN PERFORM cognition_private.act_refuse_v1('ACT_TOPIC_NOT_IN_FORCE'); END IF;
        v_ids := v_ids || cognition_private.act_revision_v1(p_user_id, v_act, v_kind, v_author, v_reason, 'GIST', v_thread, NULL, NULL, NULL, NULL,
                   NULL, NULL, v_item, v_session, v_source, v_prompt, v_model, v_effort, false);

      ELSE -- RELATE
        IF v_overrule AND EXISTS (SELECT 1 FROM cognition_private.understanding_revisions r
                                   WHERE r.user_id = p_user_id AND r.author = 'PERSON' AND r.revision_kind = 'RELATION'
                                     AND ((r.thread_id = v_thread AND r.related_thread_id = v_related) OR (r.thread_id = v_related AND r.related_thread_id = v_thread))
                                     AND cognition_private.revision_readable_v1(r.id)) THEN
          PERFORM cognition_private.act_refuse_v1('ACT_OVERRULES_PERSON');
        END IF;
        v_ids := v_ids || cognition_private.act_revision_v1(p_user_id, v_act, v_kind, v_author, v_reason, 'RELATION', v_thread, v_related, p_act ->> 'relation',
                   NULL, NULL, NULL, NULL, v_item, v_session, v_source, v_prompt, v_model, v_effort, false);
      END IF;

      IF cardinality(v_ids) = 0 THEN PERFORM cognition_private.act_refuse_v1('ACT_NOTHING_TO_DO'); END IF;
      IF v_mode = 'SHADOW' THEN
        RAISE EXCEPTION 'ACT_SHADOW_VERDICT_ONLY' USING ERRCODE = 'P0001';
      END IF;
      v_outcome := 'APPLIED';
    EXCEPTION
      WHEN raise_exception THEN
        GET STACKED DIAGNOSTICS v_message = MESSAGE_TEXT, v_detail = PG_EXCEPTION_DETAIL, v_hint = PG_EXCEPTION_HINT;
        IF v_message = 'ACT_SHADOW_VERDICT_ONLY' THEN
          v_outcome := 'SHADOW_ONLY'; v_code := NULL;
        ELSIF v_message = 'UNDERSTANDING_ACT_REFUSED' THEN
          v_outcome := CASE WHEN v_detail IN ('REJECTED', 'HELD_OWED', 'SHADOW_ONLY', 'DISCARDED_CONSENT_CHANGED', 'DISCARDED_SUPPRESSED', 'SKIPPED_NOT_PERMITTED')
                            THEN v_detail ELSE 'REJECTED' END;
          v_code := CASE WHEN v_hint ~ '^[A-Z][A-Z0-9_]{2,63}$' THEN v_hint END;
        ELSE
          RAISE;
        END IF;
        v_ids := ARRAY[]::uuid[]; v_new := NULL;
      WHEN check_violation OR not_null_violation OR foreign_key_violation OR unique_violation THEN
        GET STACKED DIAGNOSTICS v_message = MESSAGE_TEXT;
        v_outcome := 'REJECTED';
        v_code := CASE WHEN v_message ~ '^(REVISION|EVIDENCE)_[A-Z_]{3,55}$' THEN v_message ELSE 'ACT_MALFORMED' END;
        v_ids := ARRAY[]::uuid[]; v_new := NULL;
      WHEN object_not_in_prerequisite_state THEN
        GET STACKED DIAGNOSTICS v_message = MESSAGE_TEXT;
        IF v_message <> 'COGNITION_ERASED_SUBJECT_CANNOT_RETURN' THEN RAISE; END IF;
        v_outcome := 'DISCARDED_SUPPRESSED'; v_code := NULL;
        v_ids := ARRAY[]::uuid[]; v_new := NULL;
      WHEN SQLSTATE 'PT409' THEN
        GET STACKED DIAGNOSTICS v_message = MESSAGE_TEXT, v_detail = PG_EXCEPTION_DETAIL;
        IF v_message <> 'COGNITION_KNOWLEDGE_DISCARDED' THEN RAISE; END IF;
        v_outcome := CASE v_detail WHEN 'DISCARD_CONSENT_CHANGED' THEN 'DISCARDED_CONSENT_CHANGED'
                                   WHEN 'DISCARD_SUPPRESSED' THEN 'DISCARDED_SUPPRESSED' ELSE 'SKIPPED_NOT_PERMITTED' END;
        -- The fence's own reason (e.g. DISCARD_LEGACY_WRITER_STOPPED: a SPLIT while INTERPRETATION is HELD).
        v_code := CASE WHEN v_outcome = 'SKIPPED_NOT_PERMITTED' AND v_detail ~ '^[A-Z][A-Z0-9_]{2,63}$' THEN v_detail END;
        v_ids := ARRAY[]::uuid[]; v_new := NULL;
    END;
  END IF;

  INSERT INTO cognition_private.decision_records (user_id, responsibility, mode, decision_kind, outcome, reason_code, subject_ids, session_id,
      prompt_version, model, reasoning_effort)
  VALUES (p_user_id, 'STEWARDSHIP', v_mode, 'UNDERSTANDING_ACT', v_outcome, v_code,
      ARRAY(SELECT x FROM unnest(ARRAY[v_act, v_thread, v_into, v_from, v_to, v_related, v_new, v_episode]) x WHERE x IS NOT NULL),
      CASE WHEN EXISTS (SELECT 1 FROM public.conversation_sessions s WHERE s.id = v_session AND s.user_id = p_user_id) THEN v_session END,
      v_prompt, v_model, v_effort);
  RETURN QUERY SELECT v_outcome, v_code, CASE WHEN v_outcome = 'APPLIED' THEN v_ids END, CASE WHEN v_outcome = 'APPLIED' THEN v_new END;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. RULE M - MERGE CLOSURE OF THE CURRENT KNOWLEDGE READERS (contract §2.4)
-- A merge moves the absorbed topic's strands and units to the survivor in the current projection (its member
-- re-attributions, section 3), so every reader through 0253's projections already reads them there. What is keyed by a
-- topic's id directly - the Readings bound to a topic - is read for the survivor together with every topic merged into it
-- (transitively); a Reading's topic is reported as the topic it now lives in. Nothing is copied; a reinstatement ends it
-- exactly. As-of reads (Replay) are not touched. With no MERGE in force both helpers return their input unchanged.
-- ---------------------------------------------------------------------------------------------------------------------
-- The topics given, then every topic currently MERGED into one of them, transitively (bounded), without repetition.
CREATE FUNCTION cognition_private.merge_closure_v1(p_user_id uuid, p_threads uuid[]) RETURNS uuid[]
LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE
  v_out uuid[] := coalesce(p_threads, ARRAY[]::uuid[]);
  v_frontier uuid[] := coalesce(p_threads, ARRAY[]::uuid[]);
  v_next uuid[];
  v_depth integer := 0;
BEGIN
  WHILE cardinality(v_frontier) > 0 AND v_depth < 32 LOOP
    v_next := ARRAY(SELECT DISTINCT r.thread_id FROM cognition_private.understanding_revisions r
                     WHERE r.user_id = p_user_id AND r.revision_kind = 'MERGE' AND r.related_thread_id = ANY (v_frontier)
                       AND NOT (r.thread_id = ANY (v_out))
                       AND EXISTS (SELECT 1 FROM cognition_private.understanding_status_at_v1(p_user_id, r.thread_id, NULL, NULL) s
                                    WHERE s.status = 'MERGED' AND s.merged_into_thread_id = r.related_thread_id)
                     ORDER BY 1);
    v_out := v_out || v_next;
    v_frontier := v_next;
    v_depth := v_depth + 1;
  END LOOP;
  RETURN v_out;
END$$;

-- The topic a topic now lives in: itself, or (while MERGED) the topic it was merged into, followed (bounded).
CREATE FUNCTION cognition_private.merge_survivor_v1(p_user_id uuid, p_thread_id uuid) RETURNS uuid
LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE
  v_thread uuid := p_thread_id;
  v_status record;
  v_depth integer := 0;
BEGIN
  WHILE v_thread IS NOT NULL AND v_depth < 32
        AND EXISTS (SELECT 1 FROM cognition_private.understanding_revisions r WHERE r.thread_id = v_thread AND r.revision_kind = 'MERGE') LOOP
    SELECT s.status, s.merged_into_thread_id INTO v_status FROM cognition_private.understanding_status_at_v1(p_user_id, v_thread, NULL, NULL) s;
    EXIT WHEN v_status.status IS DISTINCT FROM 'MERGED' OR v_status.merged_into_thread_id IS NULL;
    v_thread := v_status.merged_into_thread_id;
    v_depth := v_depth + 1;
  END LOOP;
  RETURN v_thread;
END$$;

-- The topic sheet's Readings (0251 / 0259's get_my_thread_knowledge_v2): the survivor and every topic merged into it.
SELECT pg_temp.isr01_0281_edit('public.get_my_thread_knowledge_v2(uuid,integer,integer,text)', jsonb_build_array(
  jsonb_build_object('count', 2,
    'from', $e$WHERE b.thread_id = v_thread.id AND b.user_id = caller$e$,
    'to', $e$WHERE b.thread_id = ANY (cognition_private.merge_closure_v1(caller, ARRAY[v_thread.id])) AND b.user_id = caller /* ISR-01 (0281): rule M */$e$)));
-- ISR-01 (0281) correction, 2026-12-21: a block comment, never a line comment - the original line continues with
-- "AND b.unbound_sp IS NULL" (an unbound Reading leaves the topic sheet), which a trailing "--" would have silenced.

-- The reply's reading context: the conversation's topics with every topic merged into them; a Reading's topic is the
-- topic it now lives in.
SELECT pg_temp.isr01_0281_edit('public.get_my_reading_context_v5(uuid,text[],real[],text,integer,integer)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$INTO thread_ids FROM public.session_thread_ids_v1(caller, p_session_id) s WHERE NOT (s.thread_id = ANY (isr_barred_threads));$e$,
    'to', $e$INTO thread_ids FROM public.session_thread_ids_v1(caller, p_session_id) s WHERE NOT (s.thread_id = ANY (isr_barred_threads));
  -- ISR-01 (0281): rule M - the topics merged into the conversation's topics are read with them.
  thread_ids := ARRAY(SELECT x FROM unnest(cognition_private.merge_closure_v1(caller, thread_ids)) x WHERE NOT (x = ANY (isr_barred_threads)));$e$),
  jsonb_build_object('count', 1,
    'from', $e$JOIN public.conversation_threads t ON t.id = b.thread_id AND t.user_id = caller AND NOT (t.id = ANY (isr_barred_threads))$e$,
    'to', $e$JOIN public.conversation_threads t ON t.id = cognition_private.merge_survivor_v1(caller, b.thread_id) AND t.user_id = caller AND NOT (t.id = ANY (isr_barred_threads)) -- ISR-01 (0281): rule M$e$)));
SELECT pg_temp.isr01_0281_edit('public.get_my_unified_reading_context_v1(uuid,text[],real[],text,integer,integer)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$INTO thread_ids FROM public.session_thread_ids_v1(caller, p_session_id) s;$e$,
    'to', $e$INTO thread_ids FROM public.session_thread_ids_v1(caller, p_session_id) s;
  thread_ids := cognition_private.merge_closure_v1(caller, thread_ids); -- ISR-01 (0281): rule M$e$),
  jsonb_build_object('count', 1,
    'from', $e$JOIN public.conversation_threads t ON t.id = b.thread_id AND t.user_id = caller$e$,
    'to', $e$JOIN public.conversation_threads t ON t.id = cognition_private.merge_survivor_v1(caller, b.thread_id) AND t.user_id = caller -- ISR-01 (0281): rule M$e$)));

-- The unified retrieval's structure: the Readings bound to the anchor topic or to a topic merged into it.
SELECT pg_temp.isr01_0281_edit('public.server_unified_retrieval_v1(uuid,text,text[],real[],text,integer,text[],uuid,uuid,timestamp with time zone,integer)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$b.user_id = p_user_id AND b.thread_id = p_anchor_thread_id$e$,
    'to', $e$b.user_id = p_user_id AND b.thread_id = ANY (cognition_private.merge_closure_v1(p_user_id, ARRAY[p_anchor_thread_id])) -- ISR-01 (0281): rule M
                    $e$)));

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. THE STEWARDSHIP WORLD READ (contract §4; lane A's proposed read 1)
-- What one stewardship run may judge, released only while STEWARDSHIP is SHADOW or ACTIVE, knowledge is usable, the
-- conversation is not barred and the triggering episode has ended (LEGACY and HELD: NULL, nothing read). Topics in force,
-- their current name and gist, their newest units (text: the only content released, for the STEWARDSHIP role), each
-- unit's attribution in force and evidence, the relations among them, the acts recorded and the acts of this episode.
-- Bounded: 200 topics, 40 units a topic, 8 evidence items a unit, 50 acts.
-- ---------------------------------------------------------------------------------------------------------------------
-- Whether the episode a change was made in is still open: an episode of the anchor conversation (or, unanchored, any
-- episode of the person) that started by then and has no boundary yet.
CREATE FUNCTION cognition_private.stewardship_episode_open_v1(p_user_id uuid, p_session_id uuid, p_at timestamptz) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM cognition_private.conversation_episodes e
                  WHERE e.user_id = p_user_id AND (p_session_id IS NULL OR e.session_id = p_session_id)
                    AND e.boundary_at IS NULL AND e.started_at <= coalesce(p_at, now()))
$$;

CREATE FUNCTION public.server_read_stewardship_world_v1(p_user_id uuid, p_session_id uuid, p_episode_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_mode text;
  v_episode cognition_private.conversation_episodes;
  v_world jsonb;
BEGIN
  IF p_user_id IS NULL OR p_session_id IS NULL OR p_episode_id IS NULL THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT m.mode INTO v_mode FROM public.server_activation_mode_v1(p_user_id, 'STEWARDSHIP') m;
  IF v_mode IS NULL OR v_mode NOT IN ('SHADOW', 'ACTIVE') THEN RETURN NULL; END IF;
  IF NOT cognition_private.knowledge_usable_for_v1(p_user_id) THEN RETURN NULL; END IF;
  IF cognition_private.subject_barred_v1(p_user_id, 'SESSION', p_session_id) THEN RETURN NULL; END IF;
  SELECT * INTO v_episode FROM cognition_private.conversation_episodes e
   WHERE e.id = p_episode_id AND e.user_id = p_user_id AND e.session_id = p_session_id;
  IF NOT FOUND OR v_episode.boundary_at IS NULL THEN RETURN NULL; END IF;

  WITH bar AS MATERIALIZED (SELECT b.kind, b.id FROM cognition_private.barred_set_v1(p_user_id) b),
  topic AS MATERIALIZED (
    SELECT t.id, t.created_at, t.established_session_id, s.status_revision_id,
           CASE WHEN n.name_source <> 'USER_ALIAS' AND cognition_private.sensitive_inference_excluded_v1(p_user_id, 'THREAD_NAME', t.id)
                THEN NULL ELSE n.name_text END AS name,
           n.name_text IS NULL AS unnamed,
           (SELECT r.id FROM cognition_private.understanding_revisions r
             WHERE r.user_id = p_user_id AND (r.thread_id = t.id OR r.related_thread_id = t.id) AND cognition_private.revision_readable_v1(r.id)
             ORDER BY r.seq DESC LIMIT 1) AS newest_revision
      FROM public.conversation_threads t
      CROSS JOIN LATERAL cognition_private.understanding_status_at_v1(p_user_id, t.id, NULL, NULL) s
      LEFT JOIN LATERAL cognition_private.understanding_name_at_v1(p_user_id, t.id, NULL, NULL) n ON true
     WHERE t.user_id = p_user_id AND s.status = 'ACTIVE'
       AND NOT EXISTS (SELECT 1 FROM bar WHERE bar.kind = 'THREAD' AND bar.id = t.id)
       AND NOT EXISTS (SELECT 1 FROM bar WHERE bar.kind = 'SESSION' AND bar.id = t.established_session_id)),
  ranked AS MATERIALIZED (
    SELECT tp.*, nr.committed_at AS revised_at, nr.anchor_session_id AS revised_session
      FROM topic tp LEFT JOIN cognition_private.understanding_revisions nr ON nr.id = tp.newest_revision
     ORDER BY greatest(tp.created_at, nr.committed_at) DESC, tp.id
     LIMIT 200),
  unit AS MATERIALIZED (
    SELECT x.thread_id, u.id AS cu_id, u.source_role, u.committed_text, u.session_id, u.session_position, u.created_at,
           row_number() OVER (PARTITION BY x.thread_id ORDER BY u.created_at DESC, u.session_position DESC, u.id) AS k
      FROM cognition_private.projected_unit_results_v1(NULL, NULL) x
      JOIN ranked ON ranked.id = x.thread_id
      JOIN public.conversation_units u ON u.id = x.cu_id AND u.user_id = p_user_id
     WHERE x.user_id = p_user_id
       AND NOT EXISTS (SELECT 1 FROM bar WHERE bar.kind = 'SESSION' AND bar.id = u.session_id))
  SELECT jsonb_build_object(
    'now', now(),
    'episode', jsonb_build_object('episodeId', v_episode.id, 'sessionId', v_episode.session_id, 'endedAt', v_episode.boundary_at),
    'topics', coalesce((SELECT jsonb_agg(jsonb_build_object(
        'threadId', r.id, 'name', r.name, 'unnamed', r.unnamed,
        'gist', (SELECT es.statement FROM cognition_private.understanding_facets_at_v1(p_user_id, r.id, NULL, NULL) f
                   JOIN cognition_private.evidence_statements es ON es.item_id = f.gist_evidence_item_id AND es.user_id = p_user_id
                  WHERE cognition_private.evidence_statement_readable_v1(p_user_id, es.item_id)),
        'headRevisionId', cognition_private.revision_head_v1(r.id),
        'establishedAt', r.created_at,
        'revisedAt', r.revised_at,
        'revisingEpisodeOpen', CASE WHEN r.revised_at IS NULL
                                    THEN cognition_private.stewardship_episode_open_v1(p_user_id, r.established_session_id, r.created_at)
                                    ELSE cognition_private.stewardship_episode_open_v1(p_user_id, r.revised_session, r.revised_at) END,
        'personNamed', EXISTS (SELECT 1 FROM public.conversation_thread_aliases a WHERE a.thread_id = r.id AND a.user_id = p_user_id)
                       OR coalesce((SELECT nr.author = 'PERSON' AND nr.reason_code IS DISTINCT FROM 'SPLIT_NAME_PROPOSED' FROM cognition_private.understanding_revisions nr
                                     WHERE nr.user_id = p_user_id AND nr.thread_id = r.id AND nr.revision_kind = 'NAME'
                                       AND cognition_private.revision_readable_v1(nr.id) ORDER BY nr.seq DESC LIMIT 1), false),
        'personReinstated', coalesce((SELECT sr.author = 'PERSON' AND sr.revision_kind = 'REINSTATEMENT'
                                        FROM cognition_private.understanding_revisions sr WHERE sr.id = r.status_revision_id), false),
        'personEvidenceItems', (SELECT count(DISTINCT i.id) FROM cognition_private.evidence_items i
                                  JOIN cognition_private.evidence_references er ON er.item_id = i.id AND er.user_id = p_user_id
                                 WHERE i.user_id = p_user_id AND i.subject_id = r.id AND er.speaker = 'USER'
                                   AND er.owner IN ('STATED', 'IMPLIED', 'CONFIRMED')),
        'embedding', NULL,
        'units', coalesce((SELECT jsonb_agg(jsonb_build_object(
            'cuId', un.cu_id, 'speaker', un.source_role, 'text', un.committed_text, 'sessionId', un.session_id,
            'ordinal', un.session_position, 'committedAt', un.created_at,
            'hearingDoubtful', un.source_role = 'USER' AND coalesce((SELECT h.doubtful_count > 0 FROM cognition_private.unit_hearing_confidences h
                                                                    WHERE h.unit_id = un.cu_id AND h.user_id = p_user_id), false),
            'attributionAuthor', ar.author,
            'attributionRevisedAt', ar.committed_at,
            'attributionEpisodeOpen', ar.id IS NOT NULL AND cognition_private.stewardship_episode_open_v1(p_user_id, ar.anchor_session_id, ar.committed_at),
            'evidence', coalesce((SELECT jsonb_agg(jsonb_build_object('itemId', ev.id, 'itemKind', ev.item_kind, 'subjectThreadId', ev.subject_id, 'owner', ev.owner)
                                                   ORDER BY ev.recorded_at, ev.id)
                                    FROM (SELECT i.id, i.item_kind, i.subject_id, er.owner, i.recorded_at
                                            FROM cognition_private.evidence_references er
                                            JOIN cognition_private.evidence_items i ON i.id = er.item_id AND i.user_id = p_user_id
                                           WHERE er.cu_id = un.cu_id AND er.user_id = p_user_id
                                           ORDER BY i.recorded_at DESC, i.id LIMIT 8) ev), '[]'::jsonb))
            ORDER BY un.created_at, un.session_position, un.cu_id)
          FROM unit un
          LEFT JOIN cognition_private.understanding_revisions ar ON ar.id = cognition_private.act_unit_revision_v1(p_user_id, un.cu_id)
         WHERE un.thread_id = r.id AND un.k <= 40), '[]'::jsonb))
      ORDER BY r.id) FROM ranked r), '[]'::jsonb),
    -- Every relation among the topics: the interpretation's newest per pair (NOT_RELATED included: it keeps two topics
    -- apart) and the ledger's newest per pair, each with its author.
    'relations', coalesce((SELECT jsonb_agg(jsonb_build_object('threadId', z.thread_id, 'relatedThreadId', z.related_thread_id,
                                                               'relation', z.relation, 'author', z.author) ORDER BY z.thread_id, z.related_thread_id, z.author)
        FROM ((SELECT DISTINCT ON (sr.thread_id, sr.related_thread_id) sr.thread_id, sr.related_thread_id, sr.relation, 'INTERPRETATION'::text AS author
                 FROM public.conversation_thread_semantic_relations sr
                WHERE sr.user_id = p_user_id AND sr.thread_id IN (SELECT id FROM ranked) AND sr.related_thread_id IN (SELECT id FROM ranked)
                ORDER BY sr.thread_id, sr.related_thread_id, sr.anchor_world_version DESC NULLS LAST, sr.id DESC)
              UNION ALL
              (SELECT DISTINCT ON (lr.thread_id, lr.related_thread_id) lr.thread_id, lr.related_thread_id, lr.relation, lr.author
                 FROM cognition_private.understanding_revisions lr
                WHERE lr.user_id = p_user_id AND lr.revision_kind = 'RELATION' AND cognition_private.revision_readable_v1(lr.id)
                  AND lr.thread_id IN (SELECT id FROM ranked) AND lr.related_thread_id IN (SELECT id FROM ranked)
                ORDER BY lr.thread_id, lr.related_thread_id, lr.seq DESC)) z), '[]'::jsonb),
    'acts', coalesce((SELECT jsonb_agg(jsonb_build_object('actId', ac.act_id, 'author', ac.author, 'kind', ac.act_kind, 'committedAt', ac.committed_at,
                                                          'threadIds', ac.thread_ids, 'cuIds', ac.cu_ids) ORDER BY ac.committed_at DESC, ac.act_id)
        FROM (SELECT a.act_id, min(a.author) AS author, min(a.act_kind) AS act_kind, min(lr.committed_at) AS committed_at,
                     to_jsonb(ARRAY(SELECT DISTINCT x FROM unnest(array_agg(lr.thread_id) || array_agg(lr.related_thread_id)) x WHERE x IS NOT NULL ORDER BY 1)) AS thread_ids,
                     to_jsonb(ARRAY(SELECT DISTINCT x FROM unnest(array_agg(lr.subject_cu_id)) x WHERE x IS NOT NULL ORDER BY 1)) AS cu_ids
                FROM cognition_private.understanding_act_revisions a
                JOIN cognition_private.understanding_revisions lr ON lr.id = a.revision_id
               WHERE a.user_id = p_user_id AND cognition_private.revision_readable_v1(lr.id)
               GROUP BY a.act_id
               ORDER BY min(lr.committed_at) DESC, a.act_id LIMIT 50) ac), '[]'::jsonb),
    'actsThisEpisode', (SELECT count(*) FROM cognition_private.decision_records d
                         WHERE d.user_id = p_user_id AND d.responsibility = 'STEWARDSHIP' AND d.decision_kind = 'UNDERSTANDING_ACT'
                           AND d.outcome IN ('APPLIED', 'SHADOW_ONLY') AND p_episode_id = ANY (d.subject_ids)))
    INTO v_world;
  RETURN v_world;
END$$;

-- The person's ended episodes a stewardship run may be triggered by, oldest first (the newest p_limit of them, at most 200):
-- what a scan uses to recover a trigger the in-process queue lost, and an evaluation run to replay the episodes' triggers.
-- Gated like the world read: nothing unless STEWARDSHIP is SHADOW / ACTIVE and knowledge is usable; barred conversations
-- are left out. Ids and times only.
CREATE FUNCTION public.server_stewardship_episodes_v1(p_user_id uuid, p_limit integer)
RETURNS TABLE(episode_id uuid, session_id uuid, ended_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_mode text;
BEGIN
  IF p_user_id IS NULL OR p_limit IS NULL OR p_limit < 1 OR p_limit > 200 THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT m.mode INTO v_mode FROM public.server_activation_mode_v1(p_user_id, 'STEWARDSHIP') m;
  IF v_mode IS NULL OR v_mode NOT IN ('SHADOW', 'ACTIVE') OR NOT cognition_private.knowledge_usable_for_v1(p_user_id) THEN RETURN; END IF;
  RETURN QUERY
    SELECT z.id, z.session_id, z.boundary_at FROM (
      SELECT e.id, e.session_id, e.boundary_at FROM cognition_private.conversation_episodes e
       WHERE e.user_id = p_user_id AND e.boundary_at IS NOT NULL
         AND NOT cognition_private.subject_barred_v1(p_user_id, 'SESSION', e.session_id)
       ORDER BY e.boundary_at DESC, e.id DESC LIMIT p_limit) z
    ORDER BY z.boundary_at, z.id;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. PRIVILEGES
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  fn text;
BEGIN
  FOR fn IN SELECT p.oid::regprocedure::text FROM pg_proc p
             WHERE p.pronamespace = 'cognition_private'::regnamespace
               AND p.proname IN ('revision_act_v1', 'act_refuse_v1', 'act_unit_topic_v1', 'act_focus_topic_v1', 'act_unit_revision_v1',
                                 'act_person_decided_v1', 'act_revision_v1', 'act_establish_split_topic_v1', 'merge_closure_v1', 'merge_survivor_v1', 'stewardship_episode_open_v1') LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
  END LOOP;
END$$;
ALTER FUNCTION public.server_record_understanding_act_v1(uuid, jsonb) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.server_record_understanding_act_v1(uuid, jsonb) FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.server_record_understanding_act_v1(uuid, jsonb) FROM anon, authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.server_record_understanding_act_v1(uuid, jsonb) TO service_role';
  END IF;
END$$;

ALTER FUNCTION public.server_stewardship_episodes_v1(uuid, integer) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.server_stewardship_episodes_v1(uuid, integer) FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.server_stewardship_episodes_v1(uuid, integer) FROM anon, authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.server_stewardship_episodes_v1(uuid, integer) TO service_role';
  END IF;
END$$;
ALTER FUNCTION public.server_read_stewardship_world_v1(uuid, uuid, uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.server_read_stewardship_world_v1(uuid, uuid, uuid) FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.server_read_stewardship_world_v1(uuid, uuid, uuid) FROM anon, authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.server_read_stewardship_world_v1(uuid, uuid, uuid) TO service_role';
  END IF;
END$$;

DROP FUNCTION pg_temp.isr01_0281_edit(regprocedure, jsonb);
