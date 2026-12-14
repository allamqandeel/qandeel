-- =====================================================================================================================
-- 0235 — INTEL-SEMANTIC-REVIEW-01 (ISR-01), ARC 1 stage 1: the cognitive-analysis CONSENT, the IMMEDIATE-EXCLUSION fences,
--        the per-account ACTIVATION MODES and the content-free DECISION RECORDS (WP1.0 / WP1.5 / WP1.6).
--
-- Authority: the ISR-01 Phase C implementation contract v1 §4 (Consent, Privacy & Erasure), §5.4, §9.3–9.4, and its
-- approval annex v1 (2026-12-14): OD-1 (immediate stop on withdrawal; automatic erasure after 30 days unless renewed),
-- OD-7 (decision records: 90-day rolling retention, no content, logged access, deleted with the account) and §4
-- (immediate knowledge exclusion: the command, the read fence, the write fence, in-flight work, restart / rollback).
--
-- What this migration installs (nothing in it reads or writes conversation content):
--   1. cognition_private.consent_texts          the COGNITIVE_ANALYSIS catalogue (voice-consent model of 0183). EMPTY:
--                                                the text is Product copy and is installed only after the Copy Gate.
--   2. cognition_private.consent_heads          one row per person: state, version, EPOCH, the 30-day erasure due time.
--      cognition_private.consent_events         the person's acts, append-only.
--   3. cognition_private.suppression_marks      content-free marks: "this item / this conversation is barred" (§4.6 s.4).
--   4. cognition_private.activation_modes       LEGACY / SHADOW / ACTIVE / HELD per person and responsibility (§9.3),
--      cognition_private.activation_mode_events append-only history.
--   5. cognition_private.decision_records       content-free cognitive decisions (CA-11), 90-day rolling retention,
--      cognition_private.decision_record_reads  every diagnostic read logged.
--
-- THE FENCES (annex §4). The consent head row is the person's lock:
--   * every COMMAND (grant, pause, resume, withdraw, suppression) takes it FOR UPDATE, records its act in the same
--     transaction and advances the EPOCH;
--   * every analysing job takes the epoch when it starts (server_cognition_begin_v1: the read fence at work start);
--   * every committing writer calls cognition_private.write_fence_v1(person, epoch, subjects) INSIDE its committing
--     transaction: it takes the same row FOR SHARE, so a command either commits first (the writer sees the new epoch and
--     records only "discarded") or waits for the writer (and then bars what was written). A late model output can never
--     reintroduce what was barred.
--   * every read that supplies knowledge filters with cognition_private.subject_barred_v1 / server_cognition_read_filter_v1.
-- The fences sit OUTSIDE the activation modes: LEGACY, SHADOW, ACTIVE and HELD paths all read them, and nothing here is
-- reset by a restart, a retry or a rollback of a mode.
--
-- TRANSITION (until the Copy-Gated text is installed). With an empty catalogue the state of every person is
-- GATE_NOT_INSTALLED and analysis is permitted, exactly as before this migration; pause, withdrawal and suppression still
-- bind from the moment they are recorded. Installing the first text (an operator act shipped with stage 1) makes consent
-- binding for every person: from then on analysis runs only under GRANTED_CURRENT.
-- =====================================================================================================================

CREATE SCHEMA IF NOT EXISTS cognition_private;
REVOKE ALL ON SCHEMA cognition_private FROM PUBLIC;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE CATALOGUE (empty; operator-installed; immutable texts; one current)
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE cognition_private.consent_texts (
    purpose text NOT NULL,
    version text NOT NULL,
    text_ar text NOT NULL,
    text_en text NOT NULL,
    text_ar_sha256 text NOT NULL,
    text_en_sha256 text NOT NULL,
    is_current boolean NOT NULL DEFAULT false,
    installed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    CONSTRAINT cognition_consent_texts_pk PRIMARY KEY (purpose, version),
    CONSTRAINT cognition_consent_texts_purpose_check CHECK (purpose = 'COGNITIVE_ANALYSIS'),
    CONSTRAINT cognition_consent_texts_version_check CHECK (version ~ '^COGNITIVE_ANALYSIS_V[1-9][0-9]{0,3}$'),
    CONSTRAINT cognition_consent_texts_text_check CHECK (length(btrim(text_ar)) > 0 AND length(btrim(text_en)) > 0),
    CONSTRAINT cognition_consent_texts_ar_digest_check CHECK (text_ar_sha256 = encode(sha256(convert_to(text_ar, 'UTF8')), 'hex')),
    CONSTRAINT cognition_consent_texts_en_digest_check CHECK (text_en_sha256 = encode(sha256(convert_to(text_en, 'UTF8')), 'hex'))
);
CREATE UNIQUE INDEX cognition_consent_texts_one_current_idx ON cognition_private.consent_texts (purpose) WHERE is_current;

CREATE FUNCTION cognition_private.guard_consent_text_v1() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  -- A consent text is never rewritten; the only change is its retirement as current when a later version is installed.
  IF TG_OP = 'UPDATE' AND NEW.purpose = OLD.purpose AND NEW.version = OLD.version AND NEW.text_ar = OLD.text_ar
     AND NEW.text_en = OLD.text_en AND NEW.installed_at = OLD.installed_at AND OLD.is_current AND NOT NEW.is_current THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'COGNITIVE_CONSENT_TEXT_IS_IMMUTABLE' USING ERRCODE = '55000';
END$$;
CREATE TRIGGER cognition_consent_texts_immutable BEFORE UPDATE OR DELETE ON cognition_private.consent_texts
    FOR EACH ROW EXECUTE FUNCTION cognition_private.guard_consent_text_v1();

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. THE PERSON'S CONSENT: a head (the lock and the epoch) and the append-only acts
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE cognition_private.consent_heads (
    user_id uuid NOT NULL,
    consent_state text NOT NULL DEFAULT 'NOT_GRANTED',
    consent_version text,
    epoch bigint NOT NULL DEFAULT 1,
    changed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    withdrawn_at timestamptz,
    erase_due_at timestamptz,
    CONSTRAINT cognition_consent_heads_pk PRIMARY KEY (user_id),
    CONSTRAINT cognition_consent_heads_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE,
    CONSTRAINT cognition_consent_heads_state_check CHECK (consent_state IN ('NOT_GRANTED', 'GRANTED', 'PAUSED', 'WITHDRAWN')),
    CONSTRAINT cognition_consent_heads_version_check CHECK ((consent_state IN ('GRANTED', 'PAUSED')) = (consent_version IS NOT NULL)),
    CONSTRAINT cognition_consent_heads_epoch_check CHECK (epoch >= 1),
    CONSTRAINT cognition_consent_heads_withdrawal_check CHECK (
        (consent_state = 'WITHDRAWN') = (withdrawn_at IS NOT NULL) AND (withdrawn_at IS NULL) = (erase_due_at IS NULL)
        AND (erase_due_at IS NULL OR erase_due_at > withdrawn_at))
);

CREATE TABLE cognition_private.consent_events (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL,
    command_id uuid NOT NULL,
    act text NOT NULL,
    consent_version text,
    epoch_after bigint NOT NULL,
    recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    CONSTRAINT cognition_consent_events_pk PRIMARY KEY (id),
    CONSTRAINT cognition_consent_events_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE,
    CONSTRAINT cognition_consent_events_command_key UNIQUE (command_id),
    CONSTRAINT cognition_consent_events_act_check CHECK (act IN ('GRANT', 'PAUSE', 'RESUME', 'WITHDRAW', 'SUPPRESS')),
    CONSTRAINT cognition_consent_events_version_check CHECK ((act = 'GRANT') = (consent_version IS NOT NULL))
);
CREATE INDEX cognition_consent_events_user_idx ON cognition_private.consent_events (user_id, recorded_at);

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. SUPPRESSION MARKS (content-free; recorded in the command's own transaction; never lifted except with the account)
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE cognition_private.suppression_marks (
    user_id uuid NOT NULL,
    subject_kind text NOT NULL,
    subject_id uuid NOT NULL,
    reason text NOT NULL,
    command_id uuid NOT NULL,
    marked_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    CONSTRAINT cognition_suppression_marks_pk PRIMARY KEY (user_id, subject_kind, subject_id),
    CONSTRAINT cognition_suppression_marks_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE,
    CONSTRAINT cognition_suppression_marks_kind_check CHECK (subject_kind IN (
        'MEMORY', 'READING', 'THREAD', 'SESSION', 'UNIT', 'EMERGING_FOCUS', 'KNOWLEDGE_ITEM')),
    CONSTRAINT cognition_suppression_marks_reason_check CHECK (reason IN ('OWNER_DELETION', 'CONSENT_ERASURE'))
);
CREATE INDEX cognition_suppression_marks_command_idx ON cognition_private.suppression_marks (command_id);

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. ACTIVATION MODES (§9.3): no row = LEGACY
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE cognition_private.activation_modes (
    user_id uuid NOT NULL,
    responsibility text NOT NULL,
    mode text NOT NULL,
    mode_version bigint NOT NULL,
    reason text NOT NULL,
    changed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    CONSTRAINT cognition_activation_modes_pk PRIMARY KEY (user_id, responsibility),
    CONSTRAINT cognition_activation_modes_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE,
    CONSTRAINT cognition_activation_modes_responsibility_check CHECK (responsibility IN (
        'INTERPRETATION', 'RECONCILIATION', 'CONSOLIDATION', 'STEWARDSHIP', 'READING_FORMATION', 'PICTURE', 'INITIATIVE')),
    CONSTRAINT cognition_activation_modes_mode_check CHECK (mode IN ('LEGACY', 'SHADOW', 'ACTIVE', 'HELD')),
    CONSTRAINT cognition_activation_modes_reason_check CHECK (reason ~ '^[A-Z][A-Z0-9_]{2,63}$'),
    CONSTRAINT cognition_activation_modes_version_check CHECK (mode_version >= 1)
);

CREATE TABLE cognition_private.activation_mode_events (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL,
    responsibility text NOT NULL,
    from_mode text NOT NULL,
    to_mode text NOT NULL,
    mode_version bigint NOT NULL,
    reason text NOT NULL,
    actor text NOT NULL,
    recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    CONSTRAINT cognition_activation_mode_events_pk PRIMARY KEY (id),
    CONSTRAINT cognition_activation_mode_events_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE,
    CONSTRAINT cognition_activation_mode_events_modes_check CHECK (
        from_mode IN ('LEGACY', 'SHADOW', 'ACTIVE', 'HELD') AND to_mode IN ('LEGACY', 'SHADOW', 'ACTIVE', 'HELD') AND from_mode <> to_mode),
    CONSTRAINT cognition_activation_mode_events_actor_check CHECK (actor IN ('OPERATOR', 'AUTOMATIC_HOLD')),
    CONSTRAINT cognition_activation_mode_events_reason_check CHECK (reason ~ '^[A-Z][A-Z0-9_]{2,63}$')
);
CREATE INDEX cognition_activation_mode_events_user_idx ON cognition_private.activation_mode_events (user_id, responsibility, recorded_at);

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. DECISION RECORDS (CA-11; OD-7): ids, codes, versions, settings, cost, outcome. No text column can hold content: every
--    free-standing text column is a bounded code. 90-day rolling retention; every diagnostic read is logged.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE cognition_private.decision_records (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL,
    responsibility text NOT NULL,
    mode text NOT NULL,
    decision_kind text NOT NULL,
    outcome text NOT NULL,
    reason_code text,
    subject_ids uuid[] NOT NULL DEFAULT '{}',
    session_id uuid,
    consent_epoch bigint,
    prompt_version text,
    model text,
    reasoning_effort text,
    provider_call_ids uuid[] NOT NULL DEFAULT '{}',
    cost_micro_usd bigint,
    duration_ms integer,
    recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    CONSTRAINT cognition_decision_records_pk PRIMARY KEY (id),
    CONSTRAINT cognition_decision_records_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE,
    CONSTRAINT cognition_decision_records_responsibility_check CHECK (responsibility IN (
        'INTERPRETATION', 'RECONCILIATION', 'CONSOLIDATION', 'STEWARDSHIP', 'READING_FORMATION', 'PICTURE', 'INITIATIVE',
        'LEGACY_SEMANTIC', 'RETRIEVAL', 'ERASURE')),
    CONSTRAINT cognition_decision_records_mode_check CHECK (mode IN ('LEGACY', 'SHADOW', 'ACTIVE', 'HELD')),
    CONSTRAINT cognition_decision_records_kind_check CHECK (decision_kind ~ '^[A-Z][A-Z0-9_]{2,63}$'),
    CONSTRAINT cognition_decision_records_outcome_check CHECK (outcome IN (
        'APPLIED', 'SHADOW_ONLY', 'NO_CHANGE', 'REJECTED', 'FAILED_OWED', 'DISCARDED_CONSENT_CHANGED', 'DISCARDED_SUPPRESSED',
        'SKIPPED_NOT_PERMITTED', 'HELD_OWED')),
    CONSTRAINT cognition_decision_records_reason_check CHECK (reason_code IS NULL OR reason_code ~ '^[A-Z][A-Z0-9_]{2,63}$'),
    CONSTRAINT cognition_decision_records_prompt_check CHECK (prompt_version IS NULL OR prompt_version ~ '^[A-Za-z0-9_.:-]{1,64}$'),
    CONSTRAINT cognition_decision_records_model_check CHECK (model IS NULL OR model ~ '^[A-Za-z0-9_.:-]{1,64}$'),
    CONSTRAINT cognition_decision_records_effort_check CHECK (reasoning_effort IS NULL OR reasoning_effort IN ('none', 'minimal', 'low', 'medium', 'high', 'xhigh')),
    CONSTRAINT cognition_decision_records_bounds_check CHECK (
        cardinality(subject_ids) <= 64 AND cardinality(provider_call_ids) <= 16
        AND (cost_micro_usd IS NULL OR cost_micro_usd >= 0) AND (duration_ms IS NULL OR duration_ms >= 0))
);
CREATE INDEX cognition_decision_records_user_idx ON cognition_private.decision_records (user_id, recorded_at);
CREATE INDEX cognition_decision_records_age_idx ON cognition_private.decision_records (recorded_at);

CREATE TABLE cognition_private.decision_record_reads (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL,
    reader text NOT NULL,
    purpose_code text NOT NULL,
    rows_read integer NOT NULL,
    read_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    CONSTRAINT cognition_decision_record_reads_pk PRIMARY KEY (id),
    CONSTRAINT cognition_decision_record_reads_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE,
    CONSTRAINT cognition_decision_record_reads_reader_check CHECK (reader ~ '^[a-z][a-z0-9_.-]{1,63}$'),
    CONSTRAINT cognition_decision_record_reads_purpose_check CHECK (purpose_code ~ '^[A-Z][A-Z0-9_]{2,63}$'),
    CONSTRAINT cognition_decision_record_reads_rows_check CHECK (rows_read >= 0)
);

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. APPEND-ONLY GUARDS (no trigger is ever disabled; deletion only with the account, or the decision-record retention)
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION cognition_private.account_erasure_v1() RETURNS boolean
LANGUAGE plpgsql STABLE SET search_path = '' AS $$
BEGIN
  RETURN (pg_catalog.current_setting('qandeel.account_erasure', true) = pg_catalog.txid_current()::text
          AND account_erasure_private.erasure_authorized_v1())
      OR (pg_catalog.current_setting('qandeel.personal_erasure', true) = pg_catalog.txid_current()::text
          AND personal_data_private.personal_erasure_authorized_v1());
END$$;

CREATE FUNCTION cognition_private.guard_append_only_v1() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'DELETE' AND cognition_private.account_erasure_v1() THEN RETURN OLD; END IF;
  -- (nested: only decision_records has recorded_at, and PL/pgSQL does not short-circuit a field reference)
  IF TG_OP = 'DELETE' AND TG_TABLE_NAME = 'decision_records'
     AND pg_catalog.current_setting('cognition.retention_prune', true) = pg_catalog.txid_current()::text THEN
    IF OLD.recorded_at < pg_catalog.clock_timestamp() - interval '90 days' THEN RETURN OLD; END IF;
  END IF;
  RAISE EXCEPTION 'COGNITION_RECORD_IS_APPEND_ONLY' USING ERRCODE = '55000',
    DETAIL = 'This cognition record is append-only for every role, including the table owner.';
END$$;
CREATE TRIGGER cognition_consent_events_append_only BEFORE UPDATE OR DELETE ON cognition_private.consent_events
    FOR EACH ROW EXECUTE FUNCTION cognition_private.guard_append_only_v1();
CREATE TRIGGER cognition_suppression_marks_append_only BEFORE UPDATE OR DELETE ON cognition_private.suppression_marks
    FOR EACH ROW EXECUTE FUNCTION cognition_private.guard_append_only_v1();
CREATE TRIGGER cognition_activation_mode_events_append_only BEFORE UPDATE OR DELETE ON cognition_private.activation_mode_events
    FOR EACH ROW EXECUTE FUNCTION cognition_private.guard_append_only_v1();
CREATE TRIGGER cognition_decision_records_append_only BEFORE UPDATE OR DELETE ON cognition_private.decision_records
    FOR EACH ROW EXECUTE FUNCTION cognition_private.guard_append_only_v1();
CREATE TRIGGER cognition_decision_record_reads_append_only BEFORE UPDATE OR DELETE ON cognition_private.decision_record_reads
    FOR EACH ROW EXECUTE FUNCTION cognition_private.guard_append_only_v1();

-- The head and the current mode change only through this migration's definers (which set a transaction-bound marker).
CREATE FUNCTION cognition_private.guard_mutable_head_v1() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'DELETE' AND cognition_private.account_erasure_v1() THEN RETURN OLD; END IF;
  IF TG_OP = 'UPDATE' AND pg_catalog.current_setting('cognition.definer', true) = pg_catalog.txid_current()::text
     AND NEW.user_id = OLD.user_id THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'COGNITION_HEAD_CHANGES_ONLY_BY_ITS_COMMANDS' USING ERRCODE = '55000';
END$$;
CREATE TRIGGER cognition_consent_heads_guarded BEFORE UPDATE OR DELETE ON cognition_private.consent_heads
    FOR EACH ROW EXECUTE FUNCTION cognition_private.guard_mutable_head_v1();
CREATE TRIGGER cognition_activation_modes_guarded BEFORE UPDATE OR DELETE ON cognition_private.activation_modes
    FOR EACH ROW EXECUTE FUNCTION cognition_private.guard_mutable_head_v1();

-- ---------------------------------------------------------------------------------------------------------------------
-- 7. THE CONSENT STATE AND THE FENCES
-- ---------------------------------------------------------------------------------------------------------------------
-- The person's head, created on first need; locked FOR UPDATE (a command) or FOR SHARE (a committing writer).
CREATE FUNCTION cognition_private.lock_person_v1(p_user_id uuid, p_exclusive boolean)
RETURNS cognition_private.consent_heads
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_head cognition_private.consent_heads;
BEGIN
  INSERT INTO cognition_private.consent_heads (user_id) SELECT u.id FROM public.users u WHERE u.id = p_user_id
  ON CONFLICT (user_id) DO NOTHING;
  IF p_exclusive THEN
    SELECT * INTO v_head FROM cognition_private.consent_heads h WHERE h.user_id = p_user_id FOR UPDATE;
  ELSE
    SELECT * INTO v_head FROM cognition_private.consent_heads h WHERE h.user_id = p_user_id FOR SHARE;
  END IF;
  RETURN v_head;
END$$;

-- GATE_NOT_INSTALLED | NOT_GRANTED | GRANTED_CURRENT | VERSION_NOT_CURRENT | PAUSED | WITHDRAWN
CREATE FUNCTION cognition_private.state_of_v1(p_head cognition_private.consent_heads) RETURNS text
LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE
  v_installed boolean := EXISTS (SELECT 1 FROM cognition_private.consent_texts t WHERE t.purpose = 'COGNITIVE_ANALYSIS');
BEGIN
  IF p_head.consent_state = 'WITHDRAWN' THEN RETURN 'WITHDRAWN'; END IF;
  IF p_head.consent_state = 'PAUSED' THEN RETURN 'PAUSED'; END IF;
  IF NOT v_installed THEN RETURN 'GATE_NOT_INSTALLED'; END IF;
  IF p_head.consent_state = 'GRANTED' THEN
    RETURN CASE WHEN EXISTS (SELECT 1 FROM cognition_private.consent_texts t
                              WHERE t.purpose = 'COGNITIVE_ANALYSIS' AND t.version = p_head.consent_version AND t.is_current)
                THEN 'GRANTED_CURRENT' ELSE 'VERSION_NOT_CURRENT' END;
  END IF;
  RETURN 'NOT_GRANTED';
END$$;

CREATE FUNCTION cognition_private.analysis_permitted_v1(p_state text) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$ SELECT p_state IN ('GRANTED_CURRENT', 'GATE_NOT_INSTALLED') $$;

-- Existing knowledge may be USED (in a reply, retrieval, the world) under these states: a pause keeps it in use (§4.3).
CREATE FUNCTION cognition_private.knowledge_usable_v1(p_state text) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$ SELECT p_state IN ('GRANTED_CURRENT', 'GATE_NOT_INSTALLED', 'PAUSED', 'VERSION_NOT_CURRENT') $$;

CREATE FUNCTION cognition_private.subject_barred_v1(p_user_id uuid, p_kind text, p_subject_id uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM cognition_private.suppression_marks m
                  WHERE m.user_id = p_user_id AND m.subject_kind = p_kind AND m.subject_id = p_subject_id)
$$;

-- THE WRITE FENCE: called by a committing writer inside its own transaction, before it records knowledge.
--   p_subjects: [{"kind": "SESSION" | "UNIT" | ..., "id": "<uuid>"}, ...] — the work's inputs and lineage.
--   PROCEED | DISCARD_CONSENT_CHANGED | DISCARD_NOT_PERMITTED | DISCARD_SUPPRESSED
CREATE FUNCTION cognition_private.write_fence_v1(p_user_id uuid, p_epoch bigint, p_subjects jsonb)
RETURNS text
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_head cognition_private.consent_heads := cognition_private.lock_person_v1(p_user_id, false);
BEGIN
  IF v_head.user_id IS NULL THEN RETURN 'DISCARD_NOT_PERMITTED'; END IF;
  IF p_epoch IS NULL OR v_head.epoch <> p_epoch THEN RETURN 'DISCARD_CONSENT_CHANGED'; END IF;
  IF NOT cognition_private.analysis_permitted_v1(cognition_private.state_of_v1(v_head)) THEN RETURN 'DISCARD_NOT_PERMITTED'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(COALESCE(p_subjects, '[]'::jsonb)) s
              WHERE cognition_private.subject_barred_v1(p_user_id, s ->> 'kind', (s ->> 'id')::uuid)) THEN
    RETURN 'DISCARD_SUPPRESSED';
  END IF;
  RETURN 'PROCEED';
END$$;

-- The commands' common step: lock the head, advance the epoch, record the act (same transaction as the command).
CREATE FUNCTION cognition_private.advance_v1(p_user_id uuid, p_command_id uuid, p_act text, p_state text, p_version text)
RETURNS cognition_private.consent_heads
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_head cognition_private.consent_heads;
  v_now timestamptz := clock_timestamp();
BEGIN
  PERFORM pg_catalog.set_config('cognition.definer', pg_catalog.txid_current()::text, true);
  UPDATE cognition_private.consent_heads h
     SET consent_state = p_state, consent_version = p_version, epoch = h.epoch + 1, changed_at = v_now,
         withdrawn_at = CASE WHEN p_state = 'WITHDRAWN' THEN COALESCE(h.withdrawn_at, v_now) END,
         erase_due_at = CASE WHEN p_state = 'WITHDRAWN' THEN COALESCE(h.erase_due_at, v_now + interval '30 days') END
   WHERE h.user_id = p_user_id
  RETURNING * INTO v_head;
  PERFORM pg_catalog.set_config('cognition.definer', '', true);
  INSERT INTO cognition_private.consent_events (user_id, command_id, act, consent_version, epoch_after)
  VALUES (p_user_id, p_command_id, p_act, CASE WHEN p_act = 'GRANT' THEN p_version END, v_head.epoch);
  RETURN v_head;
END$$;

CREATE FUNCTION cognition_private.replayed_command_v1(p_user_id uuid, p_command_id uuid, p_act text) RETURNS text
LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE
  v_event cognition_private.consent_events;
BEGIN
  SELECT * INTO v_event FROM cognition_private.consent_events e WHERE e.command_id = p_command_id;
  IF NOT FOUND THEN RETURN NULL; END IF;
  RETURN CASE WHEN v_event.user_id = p_user_id AND v_event.act = p_act THEN 'REPLAYED' ELSE 'COMMAND_CONFLICT' END;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 8. SERVER FUNCTIONS (service_role): the state, the person's four acts, suppression, the gate, the read filter
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.server_cognitive_consent_state_v1(p_user_id uuid)
RETURNS TABLE (consent_state text, consent_version text, current_version text, epoch bigint, analysis_permitted boolean,
               knowledge_usable boolean, withdrawn_at timestamptz, erase_due_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_head cognition_private.consent_heads;
  v_state text;
BEGIN
  IF p_user_id IS NULL THEN RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  SELECT * INTO v_head FROM cognition_private.consent_heads h WHERE h.user_id = p_user_id;
  IF NOT FOUND THEN v_head.user_id := p_user_id; v_head.consent_state := 'NOT_GRANTED'; v_head.epoch := 1; END IF;
  v_state := cognition_private.state_of_v1(v_head);
  RETURN QUERY SELECT v_state, v_head.consent_version,
    (SELECT t.version FROM cognition_private.consent_texts t WHERE t.purpose = 'COGNITIVE_ANALYSIS' AND t.is_current),
    v_head.epoch, cognition_private.analysis_permitted_v1(v_state), cognition_private.knowledge_usable_v1(v_state),
    v_head.withdrawn_at, v_head.erase_due_at;
END$$;

-- GRANTED | VERSION_NOT_CURRENT | UNAVAILABLE | COMMAND_CONFLICT. A grant renews a withdrawal (the 30-day erasure is
-- cancelled) and replaces an earlier version; a grant of the version already granted changes nothing (no epoch advance).
CREATE FUNCTION public.server_grant_cognitive_consent_v1(p_user_id uuid, p_command_id uuid, p_consent_version text)
RETURNS TABLE (outcome text, epoch bigint)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_head cognition_private.consent_heads;
  v_replayed text;
BEGIN
  IF p_user_id IS NULL OR p_command_id IS NULL OR p_consent_version IS NULL THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  v_head := cognition_private.lock_person_v1(p_user_id, true);
  IF v_head.user_id IS NULL THEN RETURN QUERY SELECT 'UNAVAILABLE'::text, NULL::bigint; RETURN; END IF;
  v_replayed := cognition_private.replayed_command_v1(p_user_id, p_command_id, 'GRANT');
  IF v_replayed IS NOT NULL THEN
    RETURN QUERY SELECT CASE WHEN v_replayed = 'REPLAYED' THEN 'GRANTED' ELSE v_replayed END, v_head.epoch; RETURN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM cognition_private.consent_texts t
                  WHERE t.purpose = 'COGNITIVE_ANALYSIS' AND t.version = p_consent_version AND t.is_current) THEN
    RETURN QUERY SELECT 'VERSION_NOT_CURRENT'::text, v_head.epoch; RETURN;
  END IF;
  IF v_head.consent_state = 'GRANTED' AND v_head.consent_version = p_consent_version THEN
    RETURN QUERY SELECT 'GRANTED'::text, v_head.epoch; RETURN;
  END IF;
  v_head := cognition_private.advance_v1(p_user_id, p_command_id, 'GRANT', 'GRANTED', p_consent_version);
  RETURN QUERY SELECT 'GRANTED'::text, v_head.epoch;
END$$;

-- PAUSED | NOT_GRANTED | COMMAND_CONFLICT. A pause stops formation at once; existing knowledge stays in use.
CREATE FUNCTION public.server_pause_cognitive_analysis_v1(p_user_id uuid, p_command_id uuid)
RETURNS TABLE (outcome text, epoch bigint)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_head cognition_private.consent_heads;
  v_replayed text;
BEGIN
  IF p_user_id IS NULL OR p_command_id IS NULL THEN RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  v_head := cognition_private.lock_person_v1(p_user_id, true);
  IF v_head.user_id IS NULL THEN RETURN QUERY SELECT 'UNAVAILABLE'::text, NULL::bigint; RETURN; END IF;
  v_replayed := cognition_private.replayed_command_v1(p_user_id, p_command_id, 'PAUSE');
  IF v_replayed IS NOT NULL THEN
    RETURN QUERY SELECT CASE WHEN v_replayed = 'REPLAYED' THEN 'PAUSED' ELSE v_replayed END, v_head.epoch; RETURN;
  END IF;
  IF v_head.consent_state = 'PAUSED' THEN RETURN QUERY SELECT 'PAUSED'::text, v_head.epoch; RETURN; END IF;
  IF v_head.consent_state <> 'GRANTED' THEN RETURN QUERY SELECT 'NOT_GRANTED'::text, v_head.epoch; RETURN; END IF;
  v_head := cognition_private.advance_v1(p_user_id, p_command_id, 'PAUSE', 'PAUSED', v_head.consent_version);
  RETURN QUERY SELECT 'PAUSED'::text, v_head.epoch;
END$$;

-- RESUMED | NOT_PAUSED | COMMAND_CONFLICT. What was said during the pause is never analysed later (§4.3).
CREATE FUNCTION public.server_resume_cognitive_analysis_v1(p_user_id uuid, p_command_id uuid)
RETURNS TABLE (outcome text, epoch bigint)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_head cognition_private.consent_heads;
  v_replayed text;
BEGIN
  IF p_user_id IS NULL OR p_command_id IS NULL THEN RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  v_head := cognition_private.lock_person_v1(p_user_id, true);
  IF v_head.user_id IS NULL THEN RETURN QUERY SELECT 'UNAVAILABLE'::text, NULL::bigint; RETURN; END IF;
  v_replayed := cognition_private.replayed_command_v1(p_user_id, p_command_id, 'RESUME');
  IF v_replayed IS NOT NULL THEN
    RETURN QUERY SELECT CASE WHEN v_replayed = 'REPLAYED' THEN 'RESUMED' ELSE v_replayed END, v_head.epoch; RETURN;
  END IF;
  IF v_head.consent_state <> 'PAUSED' THEN RETURN QUERY SELECT 'NOT_PAUSED'::text, v_head.epoch; RETURN; END IF;
  v_head := cognition_private.advance_v1(p_user_id, p_command_id, 'RESUME', 'GRANTED', v_head.consent_version);
  RETURN QUERY SELECT 'RESUMED'::text, v_head.epoch;
END$$;

-- WITHDRAWN | NOT_GRANTED | COMMAND_CONFLICT. Use stops at once (the epoch advances in this transaction); the knowledge
-- is erased automatically 30 days later unless consent is granted again (OD-1); deletion on request is immediate (§4.4).
CREATE FUNCTION public.server_withdraw_cognitive_consent_v1(p_user_id uuid, p_command_id uuid)
RETURNS TABLE (outcome text, epoch bigint, erase_due_at timestamptz)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_head cognition_private.consent_heads;
  v_replayed text;
BEGIN
  IF p_user_id IS NULL OR p_command_id IS NULL THEN RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  v_head := cognition_private.lock_person_v1(p_user_id, true);
  IF v_head.user_id IS NULL THEN RETURN QUERY SELECT 'UNAVAILABLE'::text, NULL::bigint, NULL::timestamptz; RETURN; END IF;
  v_replayed := cognition_private.replayed_command_v1(p_user_id, p_command_id, 'WITHDRAW');
  IF v_replayed IS NOT NULL THEN
    RETURN QUERY SELECT CASE WHEN v_replayed = 'REPLAYED' THEN 'WITHDRAWN' ELSE v_replayed END, v_head.epoch, v_head.erase_due_at; RETURN;
  END IF;
  IF v_head.consent_state = 'WITHDRAWN' THEN RETURN QUERY SELECT 'WITHDRAWN'::text, v_head.epoch, v_head.erase_due_at; RETURN; END IF;
  IF v_head.consent_state NOT IN ('GRANTED', 'PAUSED') THEN
    RETURN QUERY SELECT 'NOT_GRANTED'::text, v_head.epoch, NULL::timestamptz; RETURN;
  END IF;
  v_head := cognition_private.advance_v1(p_user_id, p_command_id, 'WITHDRAW', 'WITHDRAWN', NULL);
  RETURN QUERY SELECT 'WITHDRAWN'::text, v_head.epoch, v_head.erase_due_at;
END$$;

-- SUPPRESSED | NOTHING_TO_SUPPRESS | UNAVAILABLE | COMMAND_CONFLICT. The person's deletion of knowledge items or a
-- conversation: the marks are recorded under the person's lock and the epoch advances, so any work begun before this
-- command and committing after it is discarded by the write fence (A1-P8). Physical erasure follows (§4.6).
CREATE FUNCTION public.server_suppress_cognitive_subjects_v1(p_user_id uuid, p_command_id uuid, p_subject_kind text, p_subject_ids uuid[])
RETURNS TABLE (outcome text, epoch bigint, marked integer)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_head cognition_private.consent_heads;
  v_replayed text;
  v_marked integer;
BEGIN
  IF p_user_id IS NULL OR p_command_id IS NULL OR p_subject_kind IS NULL OR p_subject_ids IS NULL
     OR cardinality(p_subject_ids) NOT BETWEEN 1 AND 500 OR array_position(p_subject_ids, NULL) IS NOT NULL THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  v_head := cognition_private.lock_person_v1(p_user_id, true);
  IF v_head.user_id IS NULL THEN RETURN QUERY SELECT 'UNAVAILABLE'::text, NULL::bigint, 0; RETURN; END IF;
  v_replayed := cognition_private.replayed_command_v1(p_user_id, p_command_id, 'SUPPRESS');
  IF v_replayed IS NOT NULL THEN
    RETURN QUERY SELECT CASE WHEN v_replayed = 'REPLAYED' THEN 'SUPPRESSED' ELSE v_replayed END, v_head.epoch,
      (SELECT count(*)::int FROM cognition_private.suppression_marks m WHERE m.command_id = p_command_id); RETURN;
  END IF;
  INSERT INTO cognition_private.suppression_marks (user_id, subject_kind, subject_id, reason, command_id)
  SELECT p_user_id, p_subject_kind, s, 'OWNER_DELETION', p_command_id FROM (SELECT DISTINCT unnest(p_subject_ids) AS s) x
  ON CONFLICT (user_id, subject_kind, subject_id) DO NOTHING;
  GET DIAGNOSTICS v_marked = ROW_COUNT;
  IF v_marked = 0 THEN RETURN QUERY SELECT 'NOTHING_TO_SUPPRESS'::text, v_head.epoch, 0; RETURN; END IF;
  v_head := cognition_private.advance_v1(p_user_id, p_command_id, 'SUPPRESS', v_head.consent_state, v_head.consent_version);
  RETURN QUERY SELECT 'SUPPRESSED'::text, v_head.epoch, v_marked;
END$$;

-- THE GATE AT WORK START (read fence): whether an analysing responsibility may begin for this person now, and the epoch
-- its committing transaction must still find. No lock: the write fence decides.
CREATE FUNCTION public.server_cognition_begin_v1(p_user_id uuid)
RETURNS TABLE (permitted boolean, consent_state text, epoch bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_head cognition_private.consent_heads;
  v_state text;
BEGIN
  IF p_user_id IS NULL THEN RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  SELECT * INTO v_head FROM cognition_private.consent_heads h WHERE h.user_id = p_user_id;
  IF NOT FOUND THEN v_head.user_id := p_user_id; v_head.consent_state := 'NOT_GRANTED'; v_head.epoch := 1; END IF;
  v_state := cognition_private.state_of_v1(v_head);
  RETURN QUERY SELECT cognition_private.analysis_permitted_v1(v_state), v_state, v_head.epoch;
END$$;

-- THE READ FILTER: of the given subjects, those that may be used now (knowledge usable and not barred).
CREATE FUNCTION public.server_cognition_read_filter_v1(p_user_id uuid, p_subject_kind text, p_subject_ids uuid[])
RETURNS TABLE (subject_id uuid)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_head cognition_private.consent_heads;
BEGIN
  IF p_user_id IS NULL OR p_subject_kind IS NULL OR p_subject_ids IS NULL OR cardinality(p_subject_ids) > 2000 THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_head FROM cognition_private.consent_heads h WHERE h.user_id = p_user_id;
  IF FOUND AND NOT cognition_private.knowledge_usable_v1(cognition_private.state_of_v1(v_head)) THEN RETURN; END IF;
  RETURN QUERY SELECT DISTINCT s FROM unnest(p_subject_ids) AS s
    WHERE s IS NOT NULL AND NOT cognition_private.subject_barred_v1(p_user_id, p_subject_kind, s);
END$$;

-- The 30-day automatic erasure's work list (OD-1): withdrawn, not renewed, due. The erasure itself is the erasure job's.
CREATE FUNCTION public.server_due_withdrawn_cognition_v1(p_limit integer)
RETURNS TABLE (user_id uuid, withdrawn_at timestamptz, erase_due_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT h.user_id, h.withdrawn_at, h.erase_due_at FROM cognition_private.consent_heads h
   WHERE h.consent_state = 'WITHDRAWN' AND h.erase_due_at <= clock_timestamp()
   ORDER BY h.erase_due_at LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 50), 500))
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 9. ACTIVATION MODES: read (service_role), automatic HELD (service_role), operator change (no application role)
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.server_activation_mode_v1(p_user_id uuid, p_responsibility text)
RETURNS TABLE (mode text, mode_version bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT COALESCE(m.mode, 'LEGACY'), COALESCE(m.mode_version, 0)
    FROM (SELECT 1) one
    LEFT JOIN cognition_private.activation_modes m ON m.user_id = p_user_id AND m.responsibility = p_responsibility
$$;

CREATE FUNCTION cognition_private.change_mode_v1(p_user_id uuid, p_responsibility text, p_mode text, p_reason text, p_actor text)
RETURNS TABLE (outcome text, mode_version bigint)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_from text;
  v_version bigint;
BEGIN
  IF p_user_id IS NULL OR p_responsibility IS NULL OR p_mode IS NULL OR p_reason IS NULL THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  PERFORM cognition_private.lock_person_v1(p_user_id, true);
  SELECT m.mode, m.mode_version INTO v_from, v_version FROM cognition_private.activation_modes m
   WHERE m.user_id = p_user_id AND m.responsibility = p_responsibility FOR UPDATE;
  v_from := COALESCE(v_from, 'LEGACY');
  IF v_from = p_mode THEN RETURN QUERY SELECT 'UNCHANGED'::text, COALESCE(v_version, 0); RETURN; END IF;
  v_version := COALESCE(v_version, 0) + 1;
  PERFORM pg_catalog.set_config('cognition.definer', pg_catalog.txid_current()::text, true);
  INSERT INTO cognition_private.activation_modes (user_id, responsibility, mode, mode_version, reason)
  VALUES (p_user_id, p_responsibility, p_mode, v_version, p_reason)
  ON CONFLICT (user_id, responsibility) DO UPDATE SET mode = EXCLUDED.mode, mode_version = EXCLUDED.mode_version,
     reason = EXCLUDED.reason, changed_at = clock_timestamp();
  PERFORM pg_catalog.set_config('cognition.definer', '', true);
  INSERT INTO cognition_private.activation_mode_events (user_id, responsibility, from_mode, to_mode, mode_version, reason, actor)
  VALUES (p_user_id, p_responsibility, v_from, p_mode, v_version, p_reason, p_actor);
  RETURN QUERY SELECT 'CHANGED'::text, v_version;
END$$;

-- Operator act (psql as the owner): set a person's mode for one responsibility.
CREATE FUNCTION cognition_private.operator_set_activation_mode_v1(p_user_id uuid, p_responsibility text, p_mode text, p_reason text)
RETURNS TABLE (outcome text, mode_version bigint)
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
  SELECT * FROM cognition_private.change_mode_v1(p_user_id, p_responsibility, p_mode, p_reason, 'OPERATOR')
$$;

-- A responsibility failing repeatedly is put in HELD automatically (§5.4 rule 6). Only ACTIVE or SHADOW can be held here.
CREATE FUNCTION public.server_hold_cognitive_responsibility_v1(p_user_id uuid, p_responsibility text, p_reason text)
RETURNS TABLE (outcome text, mode_version bigint)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF (SELECT m.mode FROM public.server_activation_mode_v1(p_user_id, p_responsibility) m) NOT IN ('ACTIVE', 'SHADOW') THEN
    RETURN QUERY SELECT 'NOT_HELD'::text, (SELECT m.mode_version FROM public.server_activation_mode_v1(p_user_id, p_responsibility) m);
    RETURN;
  END IF;
  RETURN QUERY SELECT * FROM cognition_private.change_mode_v1(p_user_id, p_responsibility, 'HELD', p_reason, 'AUTOMATIC_HOLD');
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 10. DECISION RECORDS: write (service_role), logged diagnostic read (service_role), retention prune (service_role)
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.server_record_cognitive_decision_v1(p_user_id uuid, p_record jsonb)
RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_id uuid;
BEGIN
  IF p_user_id IS NULL OR p_record IS NULL OR jsonb_typeof(p_record) <> 'object' THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_object_keys(p_record) k WHERE k NOT IN ('responsibility', 'mode', 'decisionKind', 'outcome',
       'reasonCode', 'subjectIds', 'sessionId', 'consentEpoch', 'promptVersion', 'model', 'reasoningEffort', 'providerCallIds',
       'costMicroUsd', 'durationMs')) THEN
    RAISE EXCEPTION 'COGNITION_DECISION_FIELD_NOT_ALLOWED' USING ERRCODE = '22023';
  END IF;
  INSERT INTO cognition_private.decision_records (user_id, responsibility, mode, decision_kind, outcome, reason_code, subject_ids,
      session_id, consent_epoch, prompt_version, model, reasoning_effort, provider_call_ids, cost_micro_usd, duration_ms)
  VALUES (p_user_id, p_record ->> 'responsibility', p_record ->> 'mode', p_record ->> 'decisionKind', p_record ->> 'outcome',
      p_record ->> 'reasonCode',
      COALESCE((SELECT array_agg(x::uuid) FROM jsonb_array_elements_text(p_record -> 'subjectIds') x), '{}'),
      (p_record ->> 'sessionId')::uuid, (p_record ->> 'consentEpoch')::bigint, p_record ->> 'promptVersion', p_record ->> 'model',
      p_record ->> 'reasoningEffort',
      COALESCE((SELECT array_agg(x::uuid) FROM jsonb_array_elements_text(p_record -> 'providerCallIds') x), '{}'),
      (p_record ->> 'costMicroUsd')::bigint, (p_record ->> 'durationMs')::integer)
  RETURNING id INTO v_id;
  RETURN v_id;
END$$;

CREATE FUNCTION public.server_read_cognitive_decisions_v1(p_user_id uuid, p_reader text, p_purpose_code text, p_since timestamptz, p_limit integer)
RETURNS SETOF cognition_private.decision_records
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_rows cognition_private.decision_records[];
BEGIN
  IF p_user_id IS NULL OR p_reader IS NULL OR p_purpose_code IS NULL THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT COALESCE(array_agg(d ORDER BY d.recorded_at), '{}') INTO v_rows FROM (
    SELECT * FROM cognition_private.decision_records r
     WHERE r.user_id = p_user_id AND r.recorded_at >= COALESCE(p_since, '-infinity')
     ORDER BY r.recorded_at LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 200), 2000))) d;
  INSERT INTO cognition_private.decision_record_reads (user_id, reader, purpose_code, rows_read)
  VALUES (p_user_id, p_reader, p_purpose_code, cardinality(v_rows));
  RETURN QUERY SELECT * FROM unnest(v_rows);
END$$;

CREATE FUNCTION public.server_prune_cognitive_decisions_v1(p_limit integer)
RETURNS integer
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_n integer;
BEGIN
  PERFORM pg_catalog.set_config('cognition.retention_prune', pg_catalog.txid_current()::text, true);
  DELETE FROM cognition_private.decision_records r WHERE r.id IN (
    SELECT x.id FROM cognition_private.decision_records x WHERE x.recorded_at < clock_timestamp() - interval '90 days'
     ORDER BY x.recorded_at LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 1000), 10000)));
  GET DIAGNOSTICS v_n = ROW_COUNT;
  PERFORM pg_catalog.set_config('cognition.retention_prune', '', true);
  RETURN v_n;
END$$;

-- Operator act: install a Copy-Gated consent text (makes consent binding for every person; see TRANSITION above).
CREATE FUNCTION cognition_private.install_consent_text_v1(p_version text, p_text_ar text, p_text_en text)
RETURNS TABLE (outcome text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  UPDATE cognition_private.consent_texts t SET is_current = false WHERE t.purpose = 'COGNITIVE_ANALYSIS' AND t.is_current;
  INSERT INTO cognition_private.consent_texts (purpose, version, text_ar, text_en, text_ar_sha256, text_en_sha256, is_current)
  VALUES ('COGNITIVE_ANALYSIS', p_version, p_text_ar, p_text_en, encode(sha256(convert_to(p_text_ar, 'UTF8')), 'hex'),
          encode(sha256(convert_to(p_text_en, 'UTF8')), 'hex'), true);
  RETURN QUERY SELECT 'INSTALLED'::text;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 11. PRIVILEGES: default-deny; RLS on every table; definers postgres-owned; server functions service_role's only
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  rel text;
  fn text;
BEGIN
  FOREACH rel IN ARRAY ARRAY['consent_texts', 'consent_heads', 'consent_events', 'suppression_marks', 'activation_modes',
      'activation_mode_events', 'decision_records', 'decision_record_reads'] LOOP
    EXECUTE format('ALTER TABLE cognition_private.%I ENABLE ROW LEVEL SECURITY', rel);
    EXECUTE format('REVOKE ALL ON cognition_private.%I FROM PUBLIC', rel);
  END LOOP;
  FOR fn IN SELECT p.oid::regprocedure::text FROM pg_proc p WHERE p.pronamespace = 'cognition_private'::regnamespace LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
  END LOOP;
  FOREACH fn IN ARRAY ARRAY[
      'public.server_cognitive_consent_state_v1(uuid)', 'public.server_grant_cognitive_consent_v1(uuid,uuid,text)',
      'public.server_pause_cognitive_analysis_v1(uuid,uuid)', 'public.server_resume_cognitive_analysis_v1(uuid,uuid)',
      'public.server_withdraw_cognitive_consent_v1(uuid,uuid)', 'public.server_suppress_cognitive_subjects_v1(uuid,uuid,text,uuid[])',
      'public.server_cognition_begin_v1(uuid)', 'public.server_cognition_read_filter_v1(uuid,text,uuid[])',
      'public.server_due_withdrawn_cognition_v1(integer)', 'public.server_activation_mode_v1(uuid,text)',
      'public.server_hold_cognitive_responsibility_v1(uuid,text,text)', 'public.server_record_cognitive_decision_v1(uuid,jsonb)',
      'public.server_read_cognitive_decisions_v1(uuid,text,text,timestamptz,integer)', 'public.server_prune_cognitive_decisions_v1(integer)'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', fn);
    END IF;
  END LOOP;
END$$;

-- Every new account-linked table carries a foreign key to the account and is registered (contract §5.4 rule 1).
INSERT INTO account_erasure_private.coverage_registry (relation, coverage) VALUES
    ('cognition_private.consent_heads', 'ACCOUNT_CASCADE'),
    ('cognition_private.consent_events', 'ACCOUNT_CASCADE'),
    ('cognition_private.suppression_marks', 'ACCOUNT_CASCADE'),
    ('cognition_private.activation_modes', 'ACCOUNT_CASCADE'),
    ('cognition_private.activation_mode_events', 'ACCOUNT_CASCADE'),
    ('cognition_private.decision_records', 'ACCOUNT_CASCADE'),
    ('cognition_private.decision_record_reads', 'ACCOUNT_CASCADE');

-- ---------------------------------------------------------------------------------------------------------------------
-- 12. DEPLOY GUARD
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cognition_private.consent_texts) THEN
    RAISE EXCEPTION 'ISR-01 0235: the cognitive consent catalogue must be installed empty (the text is Copy-Gated)';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_class c WHERE c.relnamespace = 'cognition_private'::regnamespace AND c.relkind = 'r'
              AND (NOT c.relrowsecurity OR pg_get_userbyid(c.relowner) <> 'postgres')) THEN
    RAISE EXCEPTION 'ISR-01 0235: a cognition table is not default-deny';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_class c
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND c.relnamespace = 'cognition_private'::regnamespace
                AND c.relkind = 'r' AND has_table_privilege(r.rolname, c.oid, 'SELECT,INSERT,UPDATE,DELETE')) THEN
    RAISE EXCEPTION 'ISR-01 0235: an application role holds a direct privilege on a cognition table';
  END IF;
END$$;
