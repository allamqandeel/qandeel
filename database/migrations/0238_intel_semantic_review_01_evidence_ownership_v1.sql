-- =====================================================================================================================
-- 0238 — INTEL-SEMANTIC-REVIEW-01 (ISR-01), ARC 1 stage 1, WP1.3: EVIDENCE & OWNERSHIP.
--
-- Authority: the ISR-01 Phase C implementation contract v1 §6.2 WP1.3 ("Units committed as evidence independently of
-- interpretation; owner on every reference; DB-level refusal of items resting only on PROPOSED / HYPOTHETICAL /
-- INFERRED"), controlled amendment CA-06 (evidence-supported grounding and evidence ownership), FIX-02 / CA-04 (silence
-- is not confirmation: CONFIRMED only by an explicit route), CA-09 (QANDEEL's own turn is PROPOSED as evidence), §9.3
-- (activation modes), §10.4 A1-G2 / A1-G3 / A2-M3, and the approval annex v1 §3.2 (rule G-0: no critical instance is
-- licensed by any average; A1-G5 circular evidence) and §4 (the immediate-exclusion fences cover every knowledge writer).
--
-- WHAT THIS MIGRATION INSTALLS. Nothing in it reads or writes conversation text; no existing row, function or trigger is
-- changed; the present writers write exactly what they wrote before.
--
--   1. cognition_private.evidence_items        a durable item of understanding as the NEW writers record it: what kind of
--                                              item it is (IDENTITY decision or other KNOWLEDGE), which responsibility
--                                              wrote it, under which prompt version. Content-free: the item's statement
--                                              lives in its own store (a topic, a Memory, a revision); this is the item's
--                                              citation record.
--   2. cognition_private.evidence_references   every reference the item cites: a COMMITTED UNIT of the person (0064),
--                                              whole or a span of it the database proves is inside the unit, and its
--                                              OWNER - one of CA-06's eight. The SPEAKER is derived by the database from
--                                              the unit (the server-forced role of 0064); no writer can claim it.
--   3. THE REFUSALS (DB level; any writer, the table owner included; contract clause beside each):
--        per reference (BEFORE INSERT):
--          EVIDENCE_UNIT_NOT_THE_PERSONS            the cited unit exists and is the person's (CA-06: committed evidence at a
--                                                   location the database proves)
--          EVIDENCE_SPEAKER_UNRESOLVED              a unit without a resolved speaker has no owner (CA-06 "required owner")
--          EVIDENCE_SPAN_OUTSIDE_UNIT               a span lies inside the unit's committed text; no span = the whole unit
--                                                   ("a reference may be a whole unit when the support is its meaning")
--          EVIDENCE_OWNER_NOT_THE_SPEAKERS          QANDEEL's words carry only PROPOSED or INFERRED; STATED, IMPLIED,
--                                                   CONFIRMED, DENIED, HYPOTHETICAL, REPORTED are the person's acts and
--                                                   stand only on the person's words (CA-06, CA-09, FIX-02, A2-M3:
--                                                   QANDEEL's suggestion is never stored as the person's fact)
--          EVIDENCE_CONFIRMATION_WITHOUT_ROUTE      CONFIRMED names its CA-04 route (EXPLICIT_ACCEPTANCE, RESTATEMENT,
--          EVIDENCE_ROUTE_WITHOUT_CONFIRMATION      INDEPENDENT_EVIDENCE) and the earlier reference it confirms; nothing
--          EVIDENCE_CONFIRMATION_WITHOUT_CONFIRMED_REFERENCE  else carries a route (FIX-02)
--          EVIDENCE_CONFIRMATION_NOT_LATER          the confirming words are a LATER turn of the person than what they
--                                                   confirm: silence, reuse or the same words never promote (FIX-02, CA-06
--                                                   "reuse does not promote")
--          EVIDENCE_ITEM_IS_SEALED                  an item's references are written in the item's own transaction only:
--                                                   the set the refusal below judges is the set that is kept
--        per item (DEFERRED CONSTRAINT TRIGGER, at commit, on the stored references):
--          EVIDENCE_ITEM_WITHOUT_REFERENCE          an item whose required owner is absent is not recorded (CA-06)
--          EVIDENCE_IDENTITY_ON_QANDEEL_UNITS_ONLY  QANDEEL's units never take an identity decision alone (CA-06; A1-G3)
--          EVIDENCE_ITEM_RESTS_ONLY_ON_PROPOSED_HYPOTHETICAL_INFERRED
--                                                   nothing rests only on PROPOSED, HYPOTHETICAL or INFERRED (CA-06; A1-G2;
--                                                   with the owner/speaker rule also A1-G5: an item whose only support is
--                                                   QANDEEL's own earlier output - its units - has no person-owned support,
--                                                   and an item can cite only committed units, never another item)
--        Appending is the only write: a reference's owner is never updated ("reuse does not promote").
--   4. THE WRITER public.server_record_evidence_item_v1 (service_role), by the person's ACTIVATION MODE for the item's
--      responsibility (0235, §9.3):
--        LEGACY  NOT_ACTIVE - nothing is written, no record; the present writers are untouched
--        HELD    HELD_OWED  - nothing is written; the work is recorded as owed (a content-free decision record)
--        SHADOW  the full verdict is computed against the real tables inside a subtransaction that is always rolled back;
--                only the decision record remains (SHADOW_ONLY / REJECTED + reason / DISCARDED_* / SKIPPED_NOT_PERMITTED)
--        ACTIVE  the item and its references are recorded (APPLIED) or nothing is (REJECTED + reason, DISCARDED_*,
--                SKIPPED_NOT_PERMITTED); every decision writes its record (§5.4 rule 4, CA-11)
--   5. THE 0236 WRITE FENCE on both new tables (BEFORE INSERT, cognition_private.knowledge_write_fence_v1): an item rests
--      on the unit whose analysis began it (its turn's epoch) and cites earlier units (lineage, not barred); a pause, a
--      withdrawal or a deletion since then discards it (annex §4, A1-P8).
--   6. THE SHADOW COMPARISON OF THE PRESENT IDENTITY DECISIONS. When a person's INTERPRETATION is in SHADOW, every
--      identity decision the present path records (its identity evidence, 0070: ESTABLISHMENT or SESSION_BINDING) is
--      compared, at its commit, with A1-G3 and one content-free decision record is written: SHADOW_ONLY when it rests on
--      at least one of the person's units, REJECTED IDENTITY_ON_QANDEEL_UNITS_ONLY when only QANDEEL's. The present row is
--      written exactly as before (an AFTER trigger that returns nothing and never raises). Under LEGACY, ACTIVE and HELD it
--      reads one key and writes nothing.
--   7. THE 0237 ERASURE COVERS THE NEW TABLES (section 6b): a topic, Reading, Memory or conversation erasure and the
--      30-day consent erasure erase every evidence item derived from what they erase, whole, inside 0237's gate (where
--      guard_append_only_v1 yields as for the account and the Personal erasure) - two declared, counted edits of 0237's
--      erasure_step_v1 (step 1) and erasure_remaining_v1 (the residue check).
--
-- EVIDENCE vs INTERPRETATION. Units are committed by the present chain (0064 / 0066, and 0236's provider-free completion
-- when interpretation is fenced) and NOTHING here is on that path: a reference cites a committed unit whatever its
-- interpretation was (interpreted, or kept whole and uncertain), and a refusal of an item never touches the units it cites.
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE OWNER VOCABULARY (CA-06): the eight owners, the five that support an item, the owners each speaker may carry
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION cognition_private.evidence_owner_supports_v1(p_owner text) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$ SELECT p_owner IN ('STATED', 'IMPLIED', 'CONFIRMED', 'DENIED', 'REPORTED') $$;

CREATE FUNCTION cognition_private.evidence_owner_fits_speaker_v1(p_owner text, p_speaker text) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT CASE p_speaker
           WHEN 'USER' THEN p_owner IN ('STATED', 'IMPLIED', 'CONFIRMED', 'DENIED', 'HYPOTHETICAL', 'REPORTED', 'INFERRED')
           WHEN 'ASSISTANT' THEN p_owner IN ('PROPOSED', 'INFERRED')
           ELSE false END
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. THE TABLES
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE cognition_private.evidence_items (
    id uuid NOT NULL,
    user_id uuid NOT NULL,
    responsibility text NOT NULL,
    item_class text NOT NULL,
    item_kind text NOT NULL,
    subject_id uuid,
    session_id uuid,
    source_cu_id uuid,
    prompt_version text,
    schema_version integer NOT NULL DEFAULT 1,
    recorded_xact bigint NOT NULL DEFAULT pg_catalog.txid_current(),
    recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    CONSTRAINT cognition_evidence_items_pk PRIMARY KEY (id),
    CONSTRAINT cognition_evidence_items_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE,
    CONSTRAINT cognition_evidence_items_session_fk FOREIGN KEY (session_id, user_id)
        REFERENCES public.conversation_sessions (id, user_id) ON DELETE CASCADE,
    CONSTRAINT cognition_evidence_items_source_fk FOREIGN KEY (source_cu_id) REFERENCES public.conversation_units (id) ON DELETE CASCADE,
    CONSTRAINT cognition_evidence_items_responsibility_check CHECK (responsibility IN (
        'INTERPRETATION', 'RECONCILIATION', 'CONSOLIDATION', 'STEWARDSHIP', 'READING_FORMATION', 'PICTURE', 'INITIATIVE')),
    CONSTRAINT cognition_evidence_items_class_check CHECK (item_class IN ('IDENTITY', 'KNOWLEDGE')),
    CONSTRAINT cognition_evidence_items_kind_check CHECK (item_kind ~ '^[A-Z][A-Z0-9_]{2,63}$'),
    CONSTRAINT cognition_evidence_items_prompt_check CHECK (prompt_version IS NULL OR prompt_version ~ '^[A-Za-z0-9_.:-]{1,64}$'),
    CONSTRAINT cognition_evidence_items_schema_check CHECK (schema_version >= 1)
);
CREATE INDEX cognition_evidence_items_user_idx ON cognition_private.evidence_items (user_id, recorded_at);
CREATE INDEX cognition_evidence_items_source_idx ON cognition_private.evidence_items (source_cu_id);
CREATE INDEX cognition_evidence_items_session_idx ON cognition_private.evidence_items (session_id, user_id);

CREATE TABLE cognition_private.evidence_references (
    item_id uuid NOT NULL,
    reference_ordinal integer NOT NULL,
    user_id uuid NOT NULL,
    cu_id uuid NOT NULL,
    span_start integer,
    span_end integer,
    speaker text NOT NULL,
    owner text NOT NULL,
    confirmation_route text,
    confirms_ordinal integer,
    recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    CONSTRAINT cognition_evidence_references_pk PRIMARY KEY (item_id, reference_ordinal),
    CONSTRAINT cognition_evidence_references_item_fk FOREIGN KEY (item_id) REFERENCES cognition_private.evidence_items (id) ON DELETE CASCADE,
    CONSTRAINT cognition_evidence_references_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE,
    CONSTRAINT cognition_evidence_references_unit_fk FOREIGN KEY (cu_id) REFERENCES public.conversation_units (id) ON DELETE CASCADE,
    CONSTRAINT cognition_evidence_references_ordinal_check CHECK (reference_ordinal BETWEEN 0 AND 63),
    CONSTRAINT cognition_evidence_references_span_check CHECK (
        (span_start IS NULL AND span_end IS NULL) OR (span_start >= 0 AND span_end > span_start)),
    CONSTRAINT cognition_evidence_references_speaker_check CHECK (speaker IN ('USER', 'ASSISTANT')),
    CONSTRAINT cognition_evidence_references_owner_check CHECK (owner IN (
        'STATED', 'IMPLIED', 'CONFIRMED', 'DENIED', 'PROPOSED', 'HYPOTHETICAL', 'REPORTED', 'INFERRED')),
    CONSTRAINT cognition_evidence_references_owner_speaker_check CHECK (cognition_private.evidence_owner_fits_speaker_v1(owner, speaker)),
    CONSTRAINT cognition_evidence_references_route_check CHECK (
        confirmation_route IS NULL OR confirmation_route IN ('EXPLICIT_ACCEPTANCE', 'RESTATEMENT', 'INDEPENDENT_EVIDENCE')),
    CONSTRAINT cognition_evidence_references_confirmation_check CHECK (
        (owner = 'CONFIRMED') = (confirmation_route IS NOT NULL) AND (owner = 'CONFIRMED') = (confirms_ordinal IS NOT NULL)
        AND (confirms_ordinal IS NULL OR (confirms_ordinal >= 0 AND confirms_ordinal < reference_ordinal)))
);
CREATE INDEX cognition_evidence_references_user_idx ON cognition_private.evidence_references (user_id);
CREATE INDEX cognition_evidence_references_unit_idx ON cognition_private.evidence_references (cu_id);

-- Appending is the only write (deletion only with the account or the person's erasure, as every cognition record).
CREATE TRIGGER cognition_evidence_items_append_only BEFORE UPDATE OR DELETE ON cognition_private.evidence_items
    FOR EACH ROW EXECUTE FUNCTION cognition_private.guard_append_only_v1();
CREATE TRIGGER cognition_evidence_references_append_only BEFORE UPDATE OR DELETE ON cognition_private.evidence_references
    FOR EACH ROW EXECUTE FUNCTION cognition_private.guard_append_only_v1();

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. THE REFUSALS
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION cognition_private.evidence_refuse_v1(p_code text) RETURNS void
LANGUAGE plpgsql VOLATILE SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION '%', p_code USING ERRCODE = '23514', DETAIL = 'ISR-01 WP1.3 (0238): evidence ownership refusal.';
END$$;

-- 3a. One reference, against its item and its unit (BEFORE INSERT). The speaker is the unit's; the writer cannot claim it.
CREATE FUNCTION cognition_private.validate_evidence_reference_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_item cognition_private.evidence_items;
  v_unit record;
  v_target cognition_private.evidence_references;
  v_target_unit record;
  v_later boolean;
BEGIN
  SELECT * INTO v_item FROM cognition_private.evidence_items i WHERE i.id = NEW.item_id;
  IF NOT FOUND OR v_item.user_id <> NEW.user_id THEN PERFORM cognition_private.evidence_refuse_v1('EVIDENCE_ITEM_NOT_THE_PERSONS'); END IF;
  IF v_item.recorded_xact <> pg_catalog.txid_current() THEN PERFORM cognition_private.evidence_refuse_v1('EVIDENCE_ITEM_IS_SEALED'); END IF;
  SELECT u.user_id, u.session_id, u.session_position, u.source_turn_id, u.source_role, u.speaker_state,
         pg_catalog.length(u.committed_text) AS len, t.created_at AS said_at
    INTO v_unit
    FROM public.conversation_units u JOIN public.conversation_turns t ON t.id = u.source_turn_id
   WHERE u.id = NEW.cu_id;
  IF NOT FOUND OR v_unit.user_id <> NEW.user_id THEN PERFORM cognition_private.evidence_refuse_v1('EVIDENCE_UNIT_NOT_THE_PERSONS'); END IF;
  IF v_unit.speaker_state <> 'RESOLVED' THEN PERFORM cognition_private.evidence_refuse_v1('EVIDENCE_SPEAKER_UNRESOLVED'); END IF;
  NEW.speaker := v_unit.source_role;
  IF (NEW.span_start IS NULL) <> (NEW.span_end IS NULL)
     OR (NEW.span_start IS NOT NULL AND (NEW.span_start < 0 OR NEW.span_end <= NEW.span_start OR NEW.span_end > v_unit.len)) THEN
    PERFORM cognition_private.evidence_refuse_v1('EVIDENCE_SPAN_OUTSIDE_UNIT');
  END IF;
  IF NEW.owner IS NULL OR NEW.owner NOT IN ('STATED', 'IMPLIED', 'CONFIRMED', 'DENIED', 'PROPOSED', 'HYPOTHETICAL', 'REPORTED', 'INFERRED') THEN
    PERFORM cognition_private.evidence_refuse_v1('EVIDENCE_OWNER_ABSENT');
  END IF;
  IF NOT cognition_private.evidence_owner_fits_speaker_v1(NEW.owner, NEW.speaker) THEN
    PERFORM cognition_private.evidence_refuse_v1('EVIDENCE_OWNER_NOT_THE_SPEAKERS');
  END IF;
  IF NEW.owner <> 'CONFIRMED' THEN
    IF NEW.confirmation_route IS NOT NULL OR NEW.confirms_ordinal IS NOT NULL THEN
      PERFORM cognition_private.evidence_refuse_v1('EVIDENCE_ROUTE_WITHOUT_CONFIRMATION');
    END IF;
    RETURN NEW;
  END IF;
  -- CONFIRMED (FIX-02 / CA-04): an explicit route, and the earlier reference it confirms, in a LATER turn of the person.
  IF NEW.confirmation_route IS NULL OR NEW.confirmation_route NOT IN ('EXPLICIT_ACCEPTANCE', 'RESTATEMENT', 'INDEPENDENT_EVIDENCE') THEN
    PERFORM cognition_private.evidence_refuse_v1('EVIDENCE_CONFIRMATION_WITHOUT_ROUTE');
  END IF;
  SELECT * INTO v_target FROM cognition_private.evidence_references r
   WHERE r.item_id = NEW.item_id AND r.reference_ordinal = NEW.confirms_ordinal AND r.reference_ordinal < NEW.reference_ordinal;
  IF NOT FOUND OR v_target.owner IN ('CONFIRMED', 'DENIED') THEN
    PERFORM cognition_private.evidence_refuse_v1('EVIDENCE_CONFIRMATION_WITHOUT_CONFIRMED_REFERENCE');
  END IF;
  SELECT u.session_id, u.session_position, u.source_turn_id, t.created_at AS said_at INTO v_target_unit
    FROM public.conversation_units u JOIN public.conversation_turns t ON t.id = u.source_turn_id WHERE u.id = v_target.cu_id;
  v_later := v_target_unit.source_turn_id <> v_unit.source_turn_id
             AND CASE WHEN v_target_unit.session_id = v_unit.session_id THEN v_unit.session_position > v_target_unit.session_position
                      ELSE v_unit.said_at > v_target_unit.said_at END;
  IF NOT coalesce(v_later, false) THEN PERFORM cognition_private.evidence_refuse_v1('EVIDENCE_CONFIRMATION_NOT_LATER'); END IF;
  RETURN NEW;
END$$;
CREATE TRIGGER evidence_references_validate BEFORE INSERT ON cognition_private.evidence_references
    FOR EACH ROW EXECUTE FUNCTION cognition_private.validate_evidence_reference_v1();

-- 3b. One item, on its stored references: NULL (supported) or the refusal code. Order: no reference; an identity on
--     QANDEEL's units only (A1-G3); nothing person-owned (A1-G2); an identity whose person-owned support is not on the
--     person's own units (A1-G3, unreachable while the owner/speaker rule holds - kept so that A1-G3 never depends on it).
CREATE FUNCTION cognition_private.evidence_item_refusal_v1(p_item_id uuid) RETURNS text
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT CASE
    WHEN NOT EXISTS (SELECT 1 FROM cognition_private.evidence_references r WHERE r.item_id = i.id)
      THEN 'EVIDENCE_ITEM_WITHOUT_REFERENCE'
    WHEN i.item_class = 'IDENTITY' AND NOT EXISTS (SELECT 1 FROM cognition_private.evidence_references r
                                                     WHERE r.item_id = i.id AND r.speaker = 'USER')
      THEN 'EVIDENCE_IDENTITY_ON_QANDEEL_UNITS_ONLY'
    WHEN NOT EXISTS (SELECT 1 FROM cognition_private.evidence_references r
                      WHERE r.item_id = i.id AND cognition_private.evidence_owner_supports_v1(r.owner))
      THEN 'EVIDENCE_ITEM_RESTS_ONLY_ON_PROPOSED_HYPOTHETICAL_INFERRED'
    WHEN i.item_class = 'IDENTITY' AND NOT EXISTS (SELECT 1 FROM cognition_private.evidence_references r
                                                     WHERE r.item_id = i.id AND r.speaker = 'USER'
                                                       AND cognition_private.evidence_owner_supports_v1(r.owner))
      THEN 'EVIDENCE_IDENTITY_ON_QANDEEL_UNITS_ONLY'
  END
  FROM cognition_private.evidence_items i WHERE i.id = p_item_id
$$;

-- 3c. The DB-level refusal at commit, whatever wrote the item (the writer below asks the same function first).
CREATE FUNCTION cognition_private.assert_evidence_item_supported_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_refusal text := cognition_private.evidence_item_refusal_v1(NEW.id);
BEGIN
  IF v_refusal IS NOT NULL THEN PERFORM cognition_private.evidence_refuse_v1(v_refusal); END IF;
  RETURN NULL;
END$$;
CREATE CONSTRAINT TRIGGER evidence_items_supported AFTER INSERT ON cognition_private.evidence_items
    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION cognition_private.assert_evidence_item_supported_v1();

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. THE 0236 WRITE FENCE ON THE NEW KNOWLEDGE TABLES (annex §4: every knowledge writer)
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TRIGGER evidence_items_cognition_fence BEFORE INSERT ON cognition_private.evidence_items
    FOR EACH ROW EXECUTE FUNCTION cognition_private.knowledge_write_fence_v1('CU:source_cu_id', 'SESSION:session_id');
CREATE TRIGGER evidence_references_cognition_fence BEFORE INSERT ON cognition_private.evidence_references
    FOR EACH ROW EXECUTE FUNCTION cognition_private.knowledge_write_fence_v1('LINEAGE_CU:cu_id');

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. THE WRITER (service_role), by the activation mode of the item's responsibility
-- ---------------------------------------------------------------------------------------------------------------------
-- p_item: {"itemId", "responsibility", "itemClass", "itemKind", "subjectId"?, "sessionId"?, "sourceCuId"?, "promptVersion"?,
--          "references": [{"cuId", "spanStart"?, "spanEnd"?, "owner", "confirmationRoute"?, "confirms"?}, ...] (1..64)}
-- Ids, codes, positions and a version only: no field can carry text. A malformed request is 22023 (a programming error,
-- never a verdict); an absent or unknown owner is a verdict (EVIDENCE_OWNER_ABSENT).
-- Outcomes: NOT_ACTIVE | HELD_OWED | APPLIED | SHADOW_ONLY | REJECTED | DISCARDED_CONSENT_CHANGED | DISCARDED_SUPPRESSED
--           | SKIPPED_NOT_PERMITTED | ITEM_CONFLICT (the item id is another person's).
CREATE FUNCTION public.server_record_evidence_item_v1(p_user_id uuid, p_item jsonb)
RETURNS TABLE (outcome text, reason_code text, item_id uuid)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_id uuid;
  v_resp text;
  v_class text;
  v_kind text;
  v_subject uuid;
  v_session uuid;
  v_source uuid;
  v_prompt text;
  v_refs jsonb;
  v_ref jsonb;
  v_i integer;
  v_mode text;
  v_owner_of uuid;
  v_outcome text;
  v_reason text;
  v_message text;
  v_detail text;
BEGIN
  IF p_user_id IS NULL OR p_item IS NULL OR jsonb_typeof(p_item) <> 'object' THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_object_keys(p_item) k WHERE k NOT IN ('itemId', 'responsibility', 'itemClass', 'itemKind', 'subjectId',
       'sessionId', 'sourceCuId', 'promptVersion', 'references')) THEN
    RAISE EXCEPTION 'COGNITION_EVIDENCE_FIELD_NOT_ALLOWED' USING ERRCODE = '22023';
  END IF;
  v_refs := p_item -> 'references';
  IF jsonb_typeof(v_refs) IS DISTINCT FROM 'array' OR jsonb_array_length(v_refs) > 64
     OR EXISTS (SELECT 1 FROM jsonb_array_elements(v_refs) e WHERE jsonb_typeof(e) <> 'object'
                   OR EXISTS (SELECT 1 FROM jsonb_object_keys(e) k WHERE k NOT IN ('cuId', 'spanStart', 'spanEnd', 'owner', 'confirmationRoute', 'confirms'))) THEN
    RAISE EXCEPTION 'COGNITION_EVIDENCE_FIELD_NOT_ALLOWED' USING ERRCODE = '22023';
  END IF;
  v_id := (p_item ->> 'itemId')::uuid;
  v_resp := p_item ->> 'responsibility';
  v_class := p_item ->> 'itemClass';
  v_kind := p_item ->> 'itemKind';
  v_subject := (p_item ->> 'subjectId')::uuid;
  v_session := (p_item ->> 'sessionId')::uuid;
  v_source := (p_item ->> 'sourceCuId')::uuid;
  v_prompt := p_item ->> 'promptVersion';
  IF v_id IS NULL OR v_resp IS NULL OR v_resp NOT IN ('INTERPRETATION', 'RECONCILIATION', 'CONSOLIDATION', 'STEWARDSHIP', 'READING_FORMATION',
       'PICTURE', 'INITIATIVE') OR v_class IS NULL OR v_class NOT IN ('IDENTITY', 'KNOWLEDGE') OR v_kind IS NULL OR v_kind !~ '^[A-Z][A-Z0-9_]{2,63}$'
     OR (v_prompt IS NOT NULL AND v_prompt !~ '^[A-Za-z0-9_.:-]{1,64}$') THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;

  v_mode := (SELECT m.mode FROM public.server_activation_mode_v1(p_user_id, v_resp) m);
  IF v_mode = 'LEGACY' THEN
    RETURN QUERY SELECT 'NOT_ACTIVE'::text, NULL::text, NULL::uuid;
    RETURN;
  END IF;
  IF v_mode = 'HELD' THEN
    v_outcome := 'HELD_OWED';
  ELSE
    SELECT i.user_id INTO v_owner_of FROM cognition_private.evidence_items i WHERE i.id = v_id;
    IF FOUND THEN
      -- A replay of a recorded item answers as it was recorded; another person's id is refused.
      RETURN QUERY SELECT CASE WHEN v_owner_of = p_user_id THEN 'APPLIED' ELSE 'ITEM_CONFLICT' END, NULL::text,
                          CASE WHEN v_owner_of = p_user_id THEN v_id END;
      RETURN;
    END IF;
    BEGIN
      INSERT INTO cognition_private.evidence_items (id, user_id, responsibility, item_class, item_kind, subject_id, session_id, source_cu_id, prompt_version)
      VALUES (v_id, p_user_id, v_resp, v_class, v_kind, v_subject, v_session, v_source, v_prompt);
      v_i := 0;
      FOR v_ref IN SELECT e FROM jsonb_array_elements(v_refs) e LOOP
        INSERT INTO cognition_private.evidence_references (item_id, reference_ordinal, user_id, cu_id, span_start, span_end, speaker, owner,
            confirmation_route, confirms_ordinal)
        VALUES (v_id, v_i, p_user_id, (v_ref ->> 'cuId')::uuid, (v_ref ->> 'spanStart')::integer, (v_ref ->> 'spanEnd')::integer,
            'USER' /* replaced by the unit's own speaker in the BEFORE trigger */, v_ref ->> 'owner', v_ref ->> 'confirmationRoute',
            (v_ref ->> 'confirms')::integer);
        v_i := v_i + 1;
      END LOOP;
      v_reason := cognition_private.evidence_item_refusal_v1(v_id);
      IF v_reason IS NOT NULL THEN PERFORM cognition_private.evidence_refuse_v1(v_reason); END IF;
      IF v_mode = 'SHADOW' THEN
        -- The verdict is known; nothing of the item may remain: leave the subtransaction by its rollback.
        RAISE EXCEPTION 'EVIDENCE_SHADOW_VERDICT_ONLY' USING ERRCODE = 'P0001';
      END IF;
      v_outcome := 'APPLIED';
    EXCEPTION
      WHEN check_violation OR not_null_violation OR foreign_key_violation THEN
        GET STACKED DIAGNOSTICS v_message = MESSAGE_TEXT;
        v_outcome := 'REJECTED';
        v_reason := CASE WHEN v_message ~ '^EVIDENCE_[A-Z_]{3,55}$' THEN v_message ELSE 'EVIDENCE_ITEM_MALFORMED' END;
      WHEN raise_exception THEN
        GET STACKED DIAGNOSTICS v_message = MESSAGE_TEXT;
        IF v_message <> 'EVIDENCE_SHADOW_VERDICT_ONLY' THEN RAISE; END IF;
        v_outcome := 'SHADOW_ONLY';
        v_reason := NULL;
      WHEN object_not_in_prerequisite_state THEN
        GET STACKED DIAGNOSTICS v_message = MESSAGE_TEXT, v_detail = PG_EXCEPTION_DETAIL;
        IF v_message <> 'COGNITION_KNOWLEDGE_DISCARDED' THEN RAISE; END IF;
        v_outcome := CASE v_detail WHEN 'DISCARD_CONSENT_CHANGED' THEN 'DISCARDED_CONSENT_CHANGED'
                                   WHEN 'DISCARD_SUPPRESSED' THEN 'DISCARDED_SUPPRESSED' ELSE 'SKIPPED_NOT_PERMITTED' END;
        v_reason := NULL;
    END;
  END IF;
  INSERT INTO cognition_private.decision_records (user_id, responsibility, mode, decision_kind, outcome, reason_code, subject_ids, session_id,
      prompt_version)
  VALUES (p_user_id, v_resp, v_mode, 'EVIDENCE_ITEM', v_outcome,
      CASE WHEN v_reason IS NULL THEN NULL WHEN length(v_reason) <= 64 THEN v_reason ELSE 'EVIDENCE_ITEM_MALFORMED' END,
      CASE WHEN v_subject IS NULL THEN ARRAY[v_id] ELSE ARRAY[v_id, v_subject] END, v_session, v_prompt);
  RETURN QUERY SELECT v_outcome, v_reason, CASE WHEN v_outcome = 'APPLIED' THEN v_id END;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. THE SHADOW COMPARISON OF THE PRESENT IDENTITY DECISIONS (A1-G3 on real use; INTERPRETATION in SHADOW only)
-- ---------------------------------------------------------------------------------------------------------------------
-- One identity decision of the present path = the identity evidence rows of one thread, one Session and one source kind
-- written by one transaction (their created_at is that transaction's start). Deferred to the commit, so the whole set is
-- seen; one record per decision; it never raises (a comparison never affects the present path).
CREATE FUNCTION cognition_private.shadow_legacy_identity_ownership_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_mode text;
  v_kind text;
  v_on_person boolean;
BEGIN
  SELECT m.mode INTO v_mode FROM cognition_private.activation_modes m
   WHERE m.user_id = NEW.user_id AND m.responsibility = 'INTERPRETATION';
  IF v_mode IS DISTINCT FROM 'SHADOW' THEN RETURN NULL; END IF;
  v_kind := CASE NEW.source_kind WHEN 'ESTABLISHMENT' THEN 'LEGACY_IDENTITY_ESTABLISHMENT' ELSE 'LEGACY_IDENTITY_SESSION_BINDING' END;
  BEGIN
    IF EXISTS (SELECT 1 FROM cognition_private.decision_records d
                WHERE d.user_id = NEW.user_id AND d.decision_kind = v_kind AND d.session_id = NEW.session_id
                  AND d.subject_ids = ARRAY[NEW.thread_id] AND d.recorded_at >= now()) THEN
      RETURN NULL;
    END IF;
    SELECT EXISTS (SELECT 1 FROM public.conversation_thread_identity_evidence ie JOIN public.conversation_units u ON u.id = ie.cu_id
                    WHERE ie.thread_id = NEW.thread_id AND ie.session_id = NEW.session_id AND ie.source_kind = NEW.source_kind
                      AND ie.created_at = NEW.created_at AND u.source_role = 'USER')
      INTO v_on_person;
    INSERT INTO cognition_private.decision_records (user_id, responsibility, mode, decision_kind, outcome, reason_code, subject_ids, session_id)
    VALUES (NEW.user_id, 'INTERPRETATION', 'SHADOW', v_kind, CASE WHEN v_on_person THEN 'SHADOW_ONLY' ELSE 'REJECTED' END,
            CASE WHEN v_on_person THEN NULL ELSE 'IDENTITY_ON_QANDEEL_UNITS_ONLY' END, ARRAY[NEW.thread_id], NEW.session_id);
  EXCEPTION WHEN OTHERS THEN
    NULL; -- a shadow comparison never affects the present path's commit
  END;
  RETURN NULL;
END$$;
CREATE CONSTRAINT TRIGGER conversation_thread_identity_evidence_shadow_ownership AFTER INSERT ON public.conversation_thread_identity_evidence
    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION cognition_private.shadow_legacy_identity_ownership_v1();

-- ---------------------------------------------------------------------------------------------------------------------
-- 6b. THE 0237 ERASURE COVERS THE EVIDENCE ITEMS (contract §4.4 / §4.6; annex OD-1). An evidence item is part of what
--     QANDEEL understood, derived from the subjects it names and the units it cites. 0237's rule, applied to it:
--       an item is ERASED by a run when its subject is in the run's closure (a topic, Reading, Memory, information gap,
--       emerging focus or conversation), or it was begun in - or cites a unit of - a conversation whose interpretation
--       the run erases (a conversation deletion; the 30-day consent erasure, whose closure is every conversation of the
--       person: every item goes), or nothing of it is left to cite (its units already erased).
--     The item goes WHOLE: its references are append-only and judged together (A1-G2 / A1-G3), so dropping only the
--     references to an erased subject could leave an item resting on PROPOSED / INFERRED alone - where the contract is
--     silent the rule is 0237's conservative one, ERASE. Kept, as 0237 keeps them: the units (the evidence), the decision
--     records, and an item whose only tie to the run is a cited unit the run SUPPRESSES (§4.6 step 4 keeps the units and
--     bars them; the 0236 read fence then keeps such an item out of use).
--     The deletion runs inside 0237's gate (erase_run_v1 opens 0130's governed Personal erasure boundary for its own
--     transaction): cognition_private.account_erasure_v1() is true there, so guard_append_only_v1 yields exactly as it does
--     for the account and the Personal erasure; nothing is disabled. Two declared, counted edits of 0237's live
--     definitions: step 1 (the link rows, before anything they name is erased) erases the items, and the residue check
--     counts an item still standing as residue (another pass over the same closure).
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION cognition_private.erasure_evidence_items_v1(p_run uuid) RETURNS SETOF uuid
LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH s AS (SELECT x.kind, x.id FROM cognition_private.erasure_run_subjects x WHERE x.run_id = p_run),
       sl AS (SELECT s.id FROM s WHERE s.kind = 'SESSION_LAYERS')
  SELECT i.id FROM cognition_private.evidence_items i
    JOIN cognition_private.erasure_runs r ON r.id = p_run AND r.user_id = i.user_id
   WHERE i.subject_id IN (SELECT s.id FROM s WHERE s.kind IN ('THREAD', 'READING', 'MEMORY', 'INFORMATION_GAP', 'EMERGING_FOCUS', 'SESSION_LAYERS'))
      OR i.session_id IN (SELECT sl.id FROM sl)
      OR EXISTS (SELECT 1 FROM public.conversation_units cu WHERE cu.id = i.source_cu_id AND cu.session_id IN (SELECT sl.id FROM sl))
      OR EXISTS (SELECT 1 FROM cognition_private.evidence_references e JOIN public.conversation_units cu ON cu.id = e.cu_id
                  WHERE e.item_id = i.id AND cu.session_id IN (SELECT sl.id FROM sl))
      OR NOT EXISTS (SELECT 1 FROM cognition_private.evidence_references e WHERE e.item_id = i.id)
$$;
REVOKE ALL ON FUNCTION cognition_private.erasure_evidence_items_v1(uuid) FROM PUBLIC;

CREATE FUNCTION pg_temp.isr01_0238_edit(p_function regprocedure, p_edits jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.pg_get_functiondef(p_function);
  v_edit jsonb;
  v_found integer;
BEGIN
  FOR v_edit IN SELECT e FROM jsonb_array_elements(p_edits) e LOOP
    v_found := (length(v_def) - length(replace(v_def, v_edit ->> 'from', ''))) / length(v_edit ->> 'from');
    IF v_found <> (v_edit ->> 'count')::integer THEN
      RAISE EXCEPTION 'ISR-01 0238: % carries % occurrence(s) of a declared edit, expected %', p_function, v_found, v_edit ->> 'count';
    END IF;
    v_def := replace(v_def, v_edit ->> 'from', v_edit ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

-- 6b-1. erasure_step_v1, step 1: the evidence items first (the set is taken once, before their references go).
SELECT pg_temp.isr01_0238_edit('cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$    n := cognition_private.erase_where_v1('public.hypothesis_updates', 'evidence_id IN ' || v_mem_ids)$e$,
    'to', $e$    -- ISR-01 (0238): the evidence items derived from the erased subjects, whole, with their references.
    n := cognition_private.erase_where_v1('cognition_private.evidence_items',
           format('id = ANY (%L::uuid[])', ARRAY(SELECT cognition_private.erasure_evidence_items_v1(r))))
       + cognition_private.erase_where_v1('public.hypothesis_updates', 'evidence_id IN ' || v_mem_ids)$e$)));

-- 6b-2. erasure_remaining_v1: an evidence item of the closure still standing is residue.
SELECT pg_temp.isr01_0238_edit('cognition_private.erasure_remaining_v1(cognition_private.erasure_runs)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$AND EXISTS (SELECT 1 FROM public.conversation_sessions x JOIN s ON s.kind = 'SESSION_EVIDENCE' AND s.id = x.id))$e$,
    'to', $e$AND EXISTS (SELECT 1 FROM public.conversation_sessions x JOIN s ON s.kind = 'SESSION_EVIDENCE' AND s.id = x.id))
      OR EXISTS (SELECT 1 FROM cognition_private.erasure_evidence_items_v1(p_run.id))$e$)));
DROP FUNCTION pg_temp.isr01_0238_edit(regprocedure, jsonb);

-- ---------------------------------------------------------------------------------------------------------------------
-- 7. PRIVILEGES AND ERASURE COVERAGE (contract §5.4 rule 1: a foreign key to the account, registered)
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  rel text;
  fn text;
BEGIN
  FOREACH rel IN ARRAY ARRAY['evidence_items', 'evidence_references'] LOOP
    EXECUTE format('ALTER TABLE cognition_private.%I ENABLE ROW LEVEL SECURITY', rel);
    EXECUTE format('REVOKE ALL ON cognition_private.%I FROM PUBLIC', rel);
  END LOOP;
  FOR fn IN SELECT p.oid::regprocedure::text FROM pg_proc p WHERE p.pronamespace = 'cognition_private'::regnamespace LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
  END LOOP;
  REVOKE ALL ON FUNCTION public.server_record_evidence_item_v1(uuid, jsonb) FROM PUBLIC;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION public.server_record_evidence_item_v1(uuid, jsonb) TO service_role;
  END IF;
END$$;

INSERT INTO account_erasure_private.coverage_registry (relation, coverage) VALUES
    ('cognition_private.evidence_items', 'ACCOUNT_CASCADE'),
    ('cognition_private.evidence_references', 'ACCOUNT_CASCADE');

-- ---------------------------------------------------------------------------------------------------------------------
-- 8. DEPLOY GUARD
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class c WHERE c.relnamespace = 'cognition_private'::regnamespace AND c.relkind = 'r'
              AND (NOT c.relrowsecurity OR pg_get_userbyid(c.relowner) <> 'postgres')) THEN
    RAISE EXCEPTION 'ISR-01 0238: a cognition table is not default-deny';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_class c
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND c.relnamespace = 'cognition_private'::regnamespace
                AND c.relkind = 'r' AND has_table_privilege(r.rolname, c.oid, 'SELECT,INSERT,UPDATE,DELETE')) THEN
    RAISE EXCEPTION 'ISR-01 0238: an application role holds a direct privilege on a cognition table';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_proc p
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND p.pronamespace = 'cognition_private'::regnamespace
                AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR-01 0238: an application role executes a cognition_private internal';
  END IF;
  IF (SELECT count(*) FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgfoid = 'cognition_private.knowledge_write_fence_v1()'::regprocedure
         AND t.tgrelid IN ('cognition_private.evidence_items'::regclass, 'cognition_private.evidence_references'::regclass)) <> 2 THEN
    RAISE EXCEPTION 'ISR-01 0238: the write fence is not installed on the evidence tables';
  END IF;
  IF (SELECT count(*) FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgdeferrable AND t.tginitdeferred
         AND t.tgfoid IN ('cognition_private.assert_evidence_item_supported_v1()'::regprocedure,
                          'cognition_private.shadow_legacy_identity_ownership_v1()'::regprocedure)) <> 2 THEN
    RAISE EXCEPTION 'ISR-01 0238: the item refusal or the shadow comparison is not a deferred constraint trigger';
  END IF;
  IF NOT (SELECT bool_and(p.prosrc LIKE '%cognition_private.erasure_evidence_items_v1(%') FROM pg_proc p
           WHERE p.oid IN ('cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)'::regprocedure,
                           'cognition_private.erasure_remaining_v1(cognition_private.erasure_runs)'::regprocedure)) THEN
    RAISE EXCEPTION 'ISR-01 0238: the 0237 erasure does not cover the evidence items';
  END IF;
END$$;
