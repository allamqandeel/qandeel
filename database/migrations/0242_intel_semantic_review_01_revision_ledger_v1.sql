-- =====================================================================================================================
-- 0242 — INTEL-SEMANTIC-REVIEW-01 (ISR-01), ARC 1 stage 1, WP1.1 (first, INERT slice): the UNDERSTANDING-REVISION LEDGER,
--        its `current` and `as-of` projections, and the A1-H1 precondition proof. No reader is re-pointed here.
--
-- Authority: the ISR-01 Phase C implementation contract v1 — CA-01 items 1-8 (revisable understanding; temporal position
-- of revisions), PO-4 (Replay historical integrity), §3.3 ("Rows never change; understanding is a ledger of revisions with
-- current and as-of projections"; "out-of-Session revisions bounded per Session as renames are"), §4.5 / §4.6 / §4.7
-- (deletion reaches every derived form; deletion is the only change that reaches the past), §6.2 WP1.1, §9.3 (activation
-- modes; "Readers never depend on the mode"), §9.4, §9.6 (A1-H1: "for every existing Replay, the as-of projection must
-- reproduce the digest already bound"), §10.4 A1-H1 / A1-H2; the approval annex v1 §4 (the fences).
--
-- WHAT IS STORED. cognition_private.understanding_revisions, one append-only row per revision of ONE person's understanding
-- (CA-01 item 1: "an append-only understanding-revision ledger per person"). Every column is an id, a code, a version, a
-- position or an instant, with ONE exception: a NAME revision carries the name (0210's rule for a QANDEEL name: 1..60
-- characters, whitespace-normalised) - CA-01 item 1 lists the QANDEEL name as a revision kind and the replaced 0210
-- clause makes "the first QANDEEL name ... the first revision", so the name is the revision's own content. Every other
-- kind is content-free: a GIST revision names the evidence item (0238) whose statement lives in its own store.
--   kind (CA-01 item 1)                      REATTRIBUTION (a unit or an emerging focus -> thread_id), NAME (name_text), GIST
--                                            (evidence_item_id), RELATION (related_thread_id + relation, 0210's vocabulary),
--                                            MERGE (thread_id "is the same subject as" related_thread_id), SPLIT (thread_id
--                                            established from units of related_thread_id), RETIREMENT (a misrecognition),
--                                            REINSTATEMENT (reinstates_revision_id: a MERGE or RETIREMENT undone),
--                                            READING_VERSION (reading_id: the Reading version in force for the topic)
--   author (CA-01 item 2)                    INTERPRETATION | RECONCILIATION | CONSOLIDATION | STEWARDSHIP | PERSON, and
--                                            OPERATOR (§9.4 "a bulk revert ... operation", §9.5 repair "on the Product
--                                            Owner's order") - the task's "responsibility / person correction / operator"
--   reason_code (item 2)                     a bounded code
--   evidence_item_id (item 2)                the 0238 evidence item it rests on; that item's references carry each
--                                            reference's OWNER (CA-06). Required for every responsibility author (and for
--                                            GIST, MERGE); a PERSON / OPERATOR act may rest on the act itself
--   prompt_version, model, reasoning_effort  "the prompt version and model settings that produced it" (item 2)
--   committed_at (item 2)                    the instant it was committed (clock_timestamp at insert)
--   supersedes_revision_id (item 1, item 8)  the thread's ledger head the work was computed against (NULL = the present
--                                            first rows: no revision yet). It must BE the head at commit: a result computed
--                                            against an older understanding never supersedes a newer revision (item 8) -
--                                            REVISION_BASIS_STALE; reconciliation re-bases it on the current head. An id,
--                                            not a foreign key: when a governed erasure removes an earlier revision, a later
--                                            one of the topic resting on nothing erased is KEPT with a content-free dangling
--                                            pointer (as §4.6 step 9 leaves decision records'); the head is then the newest
--                                            surviving revision. reinstates_revision_id likewise
--   anchor_session_id / anchor_sp / source_cu_id (item 6)  a revision committed INSIDE a Session's analysis: anchored at
--                                            that Session's committed semantic head (read from its clock in the committing
--                                            transaction) as a same-position event
--   schema_version (§9.4)                    every assertion carries a schema version
-- cognition_private.understanding_revision_session_bounds, the 0208 pattern ("bounded per Session as renames are"): under
-- the person's EXCLUSIVE naming lock (0208) and FOR SHARE on every clock of the person in ascending Session order, ONE row
-- per Session of the person: known_sp = that Session's committed semantic head; same_position = the revision's own anchor
-- Session (CA-01 item 6). Known at position p of Session S:
--     same_position      p >= known_sp     (an event at the head: every EARLIER position is unchanged)
--     otherwise          known_sp IS NULL (no position yet) OR p > known_sp
--     no row for S       S began after the revision committed (Session creation takes the SHARED naming lock, the writer
--                        the EXCLUSIVE one and bounds every Session that exists): known from S's start (LATER_SESSION)
-- The world (no Session) sees every revision at once (item 6).
--
-- THE PROJECTIONS (item 3: current = the latest revision in force; as-of = what was in force at that position). Ordering
-- is the ledger's own (seq, an identity); per thread and per family (name / status / relation / Reading), per subject for
-- re-attribution. With NO revision every projection answers the PRESENT sources (the documented fallback: the ledger of a
-- LEGACY person is EMPTY, no backfill is written; the first QANDEEL name of 0210 is the implicit first revision):
--   cognition_private.understanding_name_at_v1(user, thread, session, sp)  -- session NULL = current
--       precedence (item 7): the person's alias known at p (0198 / 0208, unchanged) > the newest NAME revision known at p
--       > QANDEEL's first name (0210) once the Thread is established at p > the grounding wording (0198) once established
--       > NONE. Written INDEPENDENTLY of replay_private.resolve_thread_name_at_v1 so that A1-H1 below is a real comparison.
--   cognition_private.understanding_status_at_v1(...)          ACTIVE | MERGED (into) | RETIRED; REINSTATEMENT -> ACTIVE
--   cognition_private.understanding_attribution_at_v1(...)     the newest REATTRIBUTION of a unit / focus known at p, or
--                                                              nothing (the present first binding stands)
--   public.server_read_understanding_current_v1 / server_read_understanding_as_of_v1 (service_role): the READ FILTER at
--       read time (0236's two rules): current (reply, analysis, world) - nothing while knowledge is not usable, never a
--       barred topic or conversation; as-of (the owner's Replay) - marks only. Neither reads a mode (§9.3).
--   cognition_private.as_of_name_equality_v1(user) - the A1-H1 PRECONDITION PROOF: for every Thread of the person, every
--       Session of the person and every position 1..head, the as-of name equals resolve_thread_name_at_v1's answer
--       (text, source, evidence); counts only (no name leaves the function). Run on fixtures by verify-migration-0242,
--       and runnable by the operator on a disposable copy (§9.5 A1-W).
--
-- THE WRITER public.server_record_understanding_revision_v1 (service_role), by the person's ACTIVATION MODE for the
-- author's responsibility (PERSON and OPERATOR acts are STEWARDSHIP's): LEGACY - NOT_ACTIVE, nothing; HELD - HELD_OWED,
-- a content-free decision record (owed); SHADOW - the full verdict against the real tables inside a subtransaction that
-- is always rolled back, the decision record only; ACTIVE - APPLIED (or REJECTED / DISCARDED_* / SKIPPED_NOT_PERMITTED),
-- one decision record per decision (CA-11). Nothing in the present architecture calls it: every person stays LEGACY.
--
-- THE FENCES (annex §4). 0236's knowledge_write_fence_v1 BEFORE INSERT on the ledger (a revision is interpretation): the
-- committing unit's epoch (CU:source_cu_id), the re-attributed unit as lineage, and every subject (topics, focus, Reading,
-- anchor Session) not barred. The validation trigger (after the fence: it fires second) refuses what CA-01 forbids, and
-- the RESURRECTION GUARD: no revision of a subject in any erasure closure of the person (0237) can be recorded.
--
-- DELETION (§4.5 / §4.6 / §4.7). UPDATE is refused to every role; DELETE only inside the governed account / personal
-- erasure (0237's gate) or once a parent row is gone (ON DELETE CASCADE). With 0237 (section 8: two declared, counted
-- edits of the live erasure_step_v1 / erasure_remaining_v1, as 0238 / 0239 / 0240 made theirs; no earlier file touched):
-- a run erases every revision about a topic, focus or Reading in its closure, anchored in or resting on a unit of a
-- conversation whose interpretation it erases, or resting on an evidence item it erases - so a deleted conversation's
-- revisions go, and the 30-day consent erasure (whose closure is every topic of the person) erases the whole ledger.
-- Account erasure: ON DELETE CASCADE from the account, registered ACCOUNT_CASCADE.
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE LEDGER
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE cognition_private.understanding_revisions (
    id uuid NOT NULL,
    seq bigint GENERATED ALWAYS AS IDENTITY,
    user_id uuid NOT NULL,
    revision_kind text NOT NULL,
    author text NOT NULL,
    reason_code text NOT NULL,
    thread_id uuid NOT NULL,
    related_thread_id uuid,
    relation text,
    subject_cu_id uuid,
    subject_focus_id uuid,
    reading_id uuid,
    name_text text,
    reinstates_revision_id uuid,
    supersedes_revision_id uuid,
    evidence_item_id uuid,
    anchor_session_id uuid,
    anchor_sp integer,
    source_cu_id uuid,
    prompt_version text,
    model text,
    reasoning_effort text,
    schema_version integer NOT NULL DEFAULT 1,
    committed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    CONSTRAINT cognition_understanding_revisions_pk PRIMARY KEY (id),
    CONSTRAINT cognition_understanding_revisions_seq_key UNIQUE (seq),
    CONSTRAINT cognition_understanding_revisions_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE,
    CONSTRAINT cognition_understanding_revisions_thread_fk FOREIGN KEY (thread_id) REFERENCES public.conversation_threads (id) ON DELETE CASCADE,
    CONSTRAINT cognition_understanding_revisions_related_fk FOREIGN KEY (related_thread_id) REFERENCES public.conversation_threads (id) ON DELETE CASCADE,
    CONSTRAINT cognition_understanding_revisions_unit_fk FOREIGN KEY (subject_cu_id) REFERENCES public.conversation_units (id) ON DELETE CASCADE,
    CONSTRAINT cognition_understanding_revisions_focus_fk FOREIGN KEY (subject_focus_id) REFERENCES public.conversation_emerging_focuses (id) ON DELETE CASCADE,
    CONSTRAINT cognition_understanding_revisions_reading_fk FOREIGN KEY (reading_id) REFERENCES public.hypotheses (id) ON DELETE CASCADE,
    CONSTRAINT cognition_understanding_revisions_evidence_fk FOREIGN KEY (evidence_item_id) REFERENCES cognition_private.evidence_items (id) ON DELETE CASCADE,
    CONSTRAINT cognition_understanding_revisions_session_fk FOREIGN KEY (anchor_session_id, user_id)
        REFERENCES public.conversation_sessions (id, user_id) ON DELETE CASCADE,
    CONSTRAINT cognition_understanding_revisions_source_fk FOREIGN KEY (source_cu_id) REFERENCES public.conversation_units (id) ON DELETE CASCADE,
    CONSTRAINT cognition_understanding_revisions_kind_check CHECK (revision_kind IN (
        'REATTRIBUTION', 'NAME', 'GIST', 'RELATION', 'MERGE', 'SPLIT', 'RETIREMENT', 'REINSTATEMENT', 'READING_VERSION')),
    CONSTRAINT cognition_understanding_revisions_author_check CHECK (author IN (
        'INTERPRETATION', 'RECONCILIATION', 'CONSOLIDATION', 'STEWARDSHIP', 'PERSON', 'OPERATOR')),
    CONSTRAINT cognition_understanding_revisions_reason_check CHECK (reason_code ~ '^[A-Z][A-Z0-9_]{2,63}$'),
    -- The shape of each kind: exactly its own fields, nothing else.
    CONSTRAINT cognition_understanding_revisions_shape_check CHECK (
        (revision_kind = 'REATTRIBUTION') = ((subject_cu_id IS NULL) <> (subject_focus_id IS NULL))
        AND (revision_kind = 'NAME') = (name_text IS NOT NULL)
        AND (revision_kind = 'RELATION') = (relation IS NOT NULL)
        AND (revision_kind IN ('RELATION', 'MERGE', 'SPLIT')) = (related_thread_id IS NOT NULL)
        AND (revision_kind = 'REINSTATEMENT') = (reinstates_revision_id IS NOT NULL)
        AND (revision_kind = 'READING_VERSION') = (reading_id IS NOT NULL)
        AND (revision_kind NOT IN ('GIST', 'MERGE') OR evidence_item_id IS NOT NULL)
        AND (author IN ('PERSON', 'OPERATOR') OR evidence_item_id IS NOT NULL)
        AND (related_thread_id IS NULL OR related_thread_id <> thread_id)),
    CONSTRAINT cognition_understanding_revisions_name_check CHECK (name_text IS NULL OR (
        char_length(name_text) BETWEEN 1 AND 60 AND name_text = btrim(regexp_replace(name_text, '\s+', ' ', 'g')))),
    CONSTRAINT cognition_understanding_revisions_relation_check CHECK (relation IS NULL OR relation IN ('PART_OF', 'CONTAINS', 'RELATED', 'NOT_RELATED')),
    CONSTRAINT cognition_understanding_revisions_anchor_check CHECK (
        (anchor_session_id IS NULL) = (anchor_sp IS NULL) AND (anchor_sp IS NULL OR anchor_sp >= 1)
        AND (source_cu_id IS NULL OR anchor_session_id IS NOT NULL)),
    CONSTRAINT cognition_understanding_revisions_prompt_check CHECK (prompt_version IS NULL OR prompt_version ~ '^[A-Za-z0-9_.:-]{1,64}$'),
    CONSTRAINT cognition_understanding_revisions_model_check CHECK (model IS NULL OR model ~ '^[A-Za-z0-9_.:-]{1,64}$'),
    CONSTRAINT cognition_understanding_revisions_effort_check CHECK (reasoning_effort IS NULL OR reasoning_effort IN ('none', 'minimal', 'low', 'medium', 'high', 'xhigh')),
    CONSTRAINT cognition_understanding_revisions_schema_check CHECK (schema_version >= 1)
);
CREATE INDEX cognition_understanding_revisions_thread_idx ON cognition_private.understanding_revisions (thread_id, seq);
CREATE INDEX cognition_understanding_revisions_user_idx ON cognition_private.understanding_revisions (user_id, seq);
CREATE INDEX cognition_understanding_revisions_related_idx ON cognition_private.understanding_revisions (related_thread_id) WHERE related_thread_id IS NOT NULL;
CREATE INDEX cognition_understanding_revisions_unit_idx ON cognition_private.understanding_revisions (subject_cu_id) WHERE subject_cu_id IS NOT NULL;
CREATE INDEX cognition_understanding_revisions_focus_idx ON cognition_private.understanding_revisions (subject_focus_id) WHERE subject_focus_id IS NOT NULL;
CREATE INDEX cognition_understanding_revisions_reading_idx ON cognition_private.understanding_revisions (reading_id) WHERE reading_id IS NOT NULL;
CREATE INDEX cognition_understanding_revisions_evidence_idx ON cognition_private.understanding_revisions (evidence_item_id) WHERE evidence_item_id IS NOT NULL;
CREATE INDEX cognition_understanding_revisions_session_idx ON cognition_private.understanding_revisions (anchor_session_id) WHERE anchor_session_id IS NOT NULL;
CREATE INDEX cognition_understanding_revisions_source_idx ON cognition_private.understanding_revisions (source_cu_id) WHERE source_cu_id IS NOT NULL;
CREATE INDEX cognition_understanding_revisions_reinstates_idx ON cognition_private.understanding_revisions (reinstates_revision_id) WHERE reinstates_revision_id IS NOT NULL;
CREATE INDEX cognition_understanding_revisions_supersedes_idx ON cognition_private.understanding_revisions (supersedes_revision_id) WHERE supersedes_revision_id IS NOT NULL;

CREATE TABLE cognition_private.understanding_revision_session_bounds (
    revision_id uuid NOT NULL,
    session_id uuid NOT NULL,
    user_id uuid NOT NULL,
    known_sp integer,
    same_position boolean NOT NULL,
    CONSTRAINT cognition_understanding_revision_bounds_pk PRIMARY KEY (revision_id, session_id),
    CONSTRAINT cognition_understanding_revision_bounds_revision_fk FOREIGN KEY (revision_id)
        REFERENCES cognition_private.understanding_revisions (id) ON DELETE CASCADE,
    CONSTRAINT cognition_understanding_revision_bounds_session_fk FOREIGN KEY (session_id)
        REFERENCES public.session_semantic_clocks (session_id) ON DELETE CASCADE,
    CONSTRAINT cognition_understanding_revision_bounds_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE,
    CONSTRAINT cognition_understanding_revision_bounds_sp_check CHECK (
        (known_sp IS NULL OR known_sp >= 1) AND (NOT same_position OR known_sp IS NOT NULL))
);
CREATE INDEX cognition_understanding_revision_bounds_session_idx ON cognition_private.understanding_revision_session_bounds (session_id, revision_id);
CREATE INDEX cognition_understanding_revision_bounds_user_idx ON cognition_private.understanding_revision_session_bounds (user_id);

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. APPEND-ONLY: never edited; removed only by the governed erasure, the account, or with a parent row
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION cognition_private.guard_understanding_revision_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF cognition_private.account_erasure_v1() THEN RETURN OLD; END IF;
    IF TG_TABLE_NAME = 'understanding_revisions' THEN
      IF NOT EXISTS (SELECT 1 FROM public.users u WHERE u.id = OLD.user_id)
         OR NOT EXISTS (SELECT 1 FROM public.conversation_threads t WHERE t.id = OLD.thread_id)
         OR (OLD.related_thread_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.conversation_threads t WHERE t.id = OLD.related_thread_id))
         OR (OLD.subject_cu_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.conversation_units u WHERE u.id = OLD.subject_cu_id))
         OR (OLD.source_cu_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.conversation_units u WHERE u.id = OLD.source_cu_id))
         OR (OLD.subject_focus_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.conversation_emerging_focuses f WHERE f.id = OLD.subject_focus_id))
         OR (OLD.reading_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.hypotheses h WHERE h.id = OLD.reading_id))
         OR (OLD.anchor_session_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.conversation_sessions s WHERE s.id = OLD.anchor_session_id))
         OR (OLD.evidence_item_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM cognition_private.evidence_items i WHERE i.id = OLD.evidence_item_id)) THEN
        RETURN OLD;
      END IF;
    ELSIF NOT EXISTS (SELECT 1 FROM cognition_private.understanding_revisions r WHERE r.id = OLD.revision_id)
       OR NOT EXISTS (SELECT 1 FROM public.session_semantic_clocks c WHERE c.session_id = OLD.session_id)
       OR NOT EXISTS (SELECT 1 FROM public.users u WHERE u.id = OLD.user_id) THEN
      RETURN OLD;
    END IF;
  END IF;
  RAISE EXCEPTION 'COGNITION_UNDERSTANDING_REVISION_IS_APPEND_ONLY' USING ERRCODE = '55000',
    DETAIL = 'A revision is superseded by a later revision, never edited; it leaves only with a governed erasure or the account.';
END$$;
CREATE TRIGGER cognition_understanding_revisions_append_only BEFORE UPDATE OR DELETE ON cognition_private.understanding_revisions
    FOR EACH ROW EXECUTE FUNCTION cognition_private.guard_understanding_revision_v1();
CREATE TRIGGER cognition_understanding_revision_bounds_append_only BEFORE UPDATE OR DELETE ON cognition_private.understanding_revision_session_bounds
    FOR EACH ROW EXECUTE FUNCTION cognition_private.guard_understanding_revision_v1();

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. THE 0236 WRITE FENCE (fires first: "cognition_fence" < "validate" in PostgreSQL's trigger order)
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TRIGGER understanding_revisions_cognition_fence BEFORE INSERT ON cognition_private.understanding_revisions
    FOR EACH ROW EXECUTE FUNCTION cognition_private.knowledge_write_fence_v1('CU:source_cu_id', 'LINEAGE_CU:subject_cu_id',
        'THREAD:thread_id', 'THREAD:related_thread_id', 'EMERGING_FOCUS:subject_focus_id', 'READING:reading_id', 'SESSION:anchor_session_id');

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. THE VALIDATION (DB level, any writer; under the fence's lock) and the RESURRECTION GUARD
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION cognition_private.revision_refuse_v1(p_code text) RETURNS void
LANGUAGE plpgsql VOLATILE SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION '%', p_code USING ERRCODE = '23514', DETAIL = 'ISR-01 WP1.1 (0242): understanding revision refusal.';
END$$;

-- The thread's ledger head (its newest revision), or NULL.
CREATE FUNCTION cognition_private.revision_head_v1(p_thread_id uuid) RETURNS uuid
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT r.id FROM cognition_private.understanding_revisions r WHERE r.thread_id = p_thread_id ORDER BY r.seq DESC LIMIT 1
$$;

-- A subject in any erasure closure of the person (0237's list) never returns (§4.5 step 3).
CREATE FUNCTION cognition_private.revision_subject_erased_v1(p_user_id uuid, p_kinds text[], p_id uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT p_id IS NOT NULL AND EXISTS (SELECT 1 FROM cognition_private.erasure_run_subjects s
                                       WHERE s.user_id = p_user_id AND s.id = p_id AND s.kind = ANY (p_kinds))
$$;

CREATE FUNCTION cognition_private.validate_understanding_revision_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_status record;
  v_sp integer;
BEGIN
  -- Revisions of one topic are serialised: the head read here is the head at commit (CA-01 item 8).
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('understanding-thread:' || NEW.thread_id::text, 0));
  -- The resurrection guard: nothing of an erased subject is recorded again.
  IF cognition_private.revision_subject_erased_v1(NEW.user_id, ARRAY['THREAD'], NEW.thread_id)
     OR cognition_private.revision_subject_erased_v1(NEW.user_id, ARRAY['THREAD'], NEW.related_thread_id)
     OR cognition_private.revision_subject_erased_v1(NEW.user_id, ARRAY['EMERGING_FOCUS', 'FOCUS_MARK'], NEW.subject_focus_id)
     OR cognition_private.revision_subject_erased_v1(NEW.user_id, ARRAY['READING'], NEW.reading_id)
     OR cognition_private.revision_subject_erased_v1(NEW.user_id, ARRAY['SESSION_LAYERS', 'SESSION_EVIDENCE'], NEW.anchor_session_id) THEN
    RAISE EXCEPTION 'COGNITION_ERASED_SUBJECT_CANNOT_RETURN' USING ERRCODE = '55000';
  END IF;
  -- Every id is the person's.
  IF NOT EXISTS (SELECT 1 FROM public.conversation_threads t WHERE t.id = NEW.thread_id AND t.user_id = NEW.user_id)
     OR (NEW.related_thread_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.conversation_threads t WHERE t.id = NEW.related_thread_id AND t.user_id = NEW.user_id))
     OR (NEW.subject_cu_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.conversation_units u WHERE u.id = NEW.subject_cu_id AND u.user_id = NEW.user_id))
     OR (NEW.source_cu_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.conversation_units u WHERE u.id = NEW.source_cu_id AND u.user_id = NEW.user_id
                                                         AND u.session_id = NEW.anchor_session_id))
     OR (NEW.subject_focus_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.conversation_emerging_focuses f WHERE f.id = NEW.subject_focus_id AND f.user_id = NEW.user_id))
     OR (NEW.reading_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.hypotheses h WHERE h.id = NEW.reading_id AND h.user_id = NEW.user_id))
     OR (NEW.evidence_item_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM cognition_private.evidence_items i WHERE i.id = NEW.evidence_item_id AND i.user_id = NEW.user_id)) THEN
    PERFORM cognition_private.revision_refuse_v1('REVISION_SUBJECT_NOT_THE_PERSONS');
  END IF;
  -- CA-01 item 8: computed against the current head, or it does not supersede it.
  IF NEW.supersedes_revision_id IS DISTINCT FROM cognition_private.revision_head_v1(NEW.thread_id) THEN
    PERFORM cognition_private.revision_refuse_v1('REVISION_BASIS_STALE');
  END IF;
  -- CA-01 item 4: a merge rests on an IDENTITY decision (0238 refuses one not resting on the person's own units).
  IF NEW.revision_kind = 'MERGE' AND NOT EXISTS (SELECT 1 FROM cognition_private.evidence_items i
                                                 WHERE i.id = NEW.evidence_item_id AND i.item_class = 'IDENTITY') THEN
    PERFORM cognition_private.revision_refuse_v1('REVISION_MERGE_WITHOUT_IDENTITY_EVIDENCE');
  END IF;
  -- CA-01 item 5: a reinstatement undoes exactly the merge or retirement of this topic now in force.
  IF NEW.revision_kind = 'REINSTATEMENT' THEN
    SELECT * INTO v_status FROM cognition_private.understanding_status_at_v1(NEW.user_id, NEW.thread_id, NULL, NULL);
    IF v_status.status_revision_id IS DISTINCT FROM NEW.reinstates_revision_id OR v_status.status = 'ACTIVE' THEN
      PERFORM cognition_private.revision_refuse_v1('REVISION_REINSTATEMENT_NOT_IN_FORCE');
    END IF;
  END IF;
  -- A merge or retirement applies to a topic in force (not to one already merged or retired).
  IF NEW.revision_kind IN ('MERGE', 'RETIREMENT')
     AND (SELECT s.status FROM cognition_private.understanding_status_at_v1(NEW.user_id, NEW.thread_id, NULL, NULL) s) <> 'ACTIVE' THEN
    PERFORM cognition_private.revision_refuse_v1('REVISION_TOPIC_NOT_IN_FORCE');
  END IF;
  -- CA-01 item 6: an in-Session revision is anchored at the Session's committed semantic head (the committing
  -- transaction's own view of its clock), never at a position the writer names.
  IF NEW.anchor_session_id IS NOT NULL THEN
    SELECT c.current_sp INTO v_sp FROM public.session_semantic_clocks c WHERE c.session_id = NEW.anchor_session_id AND c.user_id = NEW.user_id;
    IF v_sp IS NULL THEN PERFORM cognition_private.revision_refuse_v1('REVISION_ANCHOR_WITHOUT_POSITION'); END IF;
    NEW.anchor_sp := v_sp;
  END IF;
  NEW.committed_at := clock_timestamp();
  RETURN NEW;
END$$;
CREATE TRIGGER understanding_revisions_validate BEFORE INSERT ON cognition_private.understanding_revisions
    FOR EACH ROW EXECUTE FUNCTION cognition_private.validate_understanding_revision_v1();

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. THE TEMPORAL BOUNDS PER SESSION (0208's rule for renames, CA-01 item 6): written with every revision, by any writer
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION cognition_private.bound_understanding_revision_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  -- Each statement must see every Session committed before the lock: READ COMMITTED only (as 0208's rename).
  IF pg_catalog.current_setting('transaction_isolation') <> 'read committed' THEN
    RAISE EXCEPTION 'REVISION_ISOLATION_UNSUPPORTED' USING ERRCODE = '25000';
  END IF;
  -- 0208's lock order: the EXCLUSIVE naming lock, then FOR SHARE on every clock of the person in ascending Session order.
  PERFORM pg_catalog.pg_advisory_xact_lock(public.conversation_naming_lock_key_v1(NEW.user_id));
  PERFORM 1 FROM public.session_semantic_clocks c WHERE c.user_id = NEW.user_id ORDER BY c.session_id FOR SHARE;
  INSERT INTO cognition_private.understanding_revision_session_bounds (revision_id, session_id, user_id, known_sp, same_position)
  SELECT NEW.id, c.session_id, NEW.user_id,
         CASE WHEN c.session_id = NEW.anchor_session_id THEN NEW.anchor_sp ELSE c.current_sp END,
         c.session_id IS NOT DISTINCT FROM NEW.anchor_session_id
    FROM public.session_semantic_clocks c WHERE c.user_id = NEW.user_id;
  RETURN NULL;
END$$;
CREATE TRIGGER understanding_revisions_session_bounds AFTER INSERT ON cognition_private.understanding_revisions
    FOR EACH ROW EXECUTE FUNCTION cognition_private.bound_understanding_revision_v1();

-- Known at position p of Session s (s NULL: the world / the current projection - every revision at once).
-- BOUND | SAME_POSITION | LATER_SESSION | WORLD, or NULL when not known there.
CREATE FUNCTION cognition_private.revision_known_at_v1(p_revision_id uuid, p_session_id uuid, p_sp integer) RETURNS text
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT CASE
    WHEN p_session_id IS NULL THEN 'WORLD'
    WHEN b.revision_id IS NULL THEN 'LATER_SESSION'
    WHEN b.same_position AND p_sp >= b.known_sp THEN 'SAME_POSITION'
    WHEN NOT b.same_position AND (b.known_sp IS NULL OR p_sp > b.known_sp) THEN 'BOUND'
  END
  FROM (SELECT 1) one
  LEFT JOIN cognition_private.understanding_revision_session_bounds b ON b.revision_id = p_revision_id AND b.session_id = p_session_id
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. THE PROJECTIONS (current: session NULL; as-of: a Session and a position). No mode is read (§9.3).
-- ---------------------------------------------------------------------------------------------------------------------
-- The topic's name at (s, p). Independent of replay_private.resolve_thread_name_at_v1 (A1-H1 compares the two).
CREATE FUNCTION cognition_private.understanding_name_at_v1(p_user_id uuid, p_thread_id uuid, p_session_id uuid, p_sp integer)
RETURNS TABLE (name_text text, name_source text, evidence text)
LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH t AS (
    SELECT th.* FROM public.conversation_threads th WHERE th.id = p_thread_id AND th.user_id = p_user_id),
  established AS (
    SELECT (p_session_id IS NULL OR t.established_session_id IS DISTINCT FROM p_session_id OR t.established_sp <= p_sp) AS yes FROM t),
  alias AS (   -- 1. the person's alias known at p (0198 / 0208): precedence over every QANDEEL name (CA-01 item 7)
    SELECT a.alias AS txt,
           CASE WHEN p_session_id IS NULL THEN 'WORLD'
                WHEN EXISTS (SELECT 1 FROM public.conversation_session_alias_baselines b
                              WHERE b.session_id = p_session_id AND b.user_id = p_user_id AND b.alias_high_water >= a.id) THEN 'BASELINE'
                ELSE 'BOUND' END AS ev
      FROM public.conversation_thread_aliases a JOIN t ON t.id = a.thread_id
     WHERE a.user_id = p_user_id
       AND (p_session_id IS NULL
            OR EXISTS (SELECT 1 FROM public.conversation_session_alias_baselines b
                        WHERE b.session_id = p_session_id AND b.user_id = p_user_id AND b.alias_high_water >= a.id)
            OR EXISTS (SELECT 1 FROM public.conversation_thread_alias_session_bounds d
                        WHERE d.alias_id = a.id AND d.session_id = p_session_id AND d.user_id = p_user_id
                          AND (d.known_after_sp IS NULL OR p_sp > d.known_after_sp)))
     ORDER BY a.id DESC LIMIT 1),
  revised AS (   -- 2. the newest NAME revision known at p
    SELECT r.name_text AS txt, cognition_private.revision_known_at_v1(r.id, p_session_id, p_sp) AS ev
      FROM cognition_private.understanding_revisions r JOIN t ON t.id = r.thread_id
     WHERE r.user_id = p_user_id AND r.revision_kind = 'NAME'
       AND cognition_private.revision_known_at_v1(r.id, p_session_id, p_sp) IS NOT NULL
     ORDER BY r.seq DESC LIMIT 1),
  first_name AS (   -- 3. QANDEEL's first name (0210: the first revision), once established at p
    SELECT n.name_text AS txt FROM public.conversation_thread_semantic_names n JOIN t ON t.id = n.thread_id
     WHERE n.user_id = p_user_id AND (SELECT e.yes FROM established e)),
  wording AS (   -- 4. the grounding wording (0198), once established at p
    SELECT left(btrim(regexp_replace(r.anchor_text, '\s+', ' ', 'g')), 80) AS txt
      FROM t JOIN public.conversation_emerging_focuses f ON f.id = t.grounding_emerging_focus_id
      JOIN public.conversation_reference_resolutions r ON r.resolved_handle_id = f.grounding_handle_id AND r.session_id = f.session_id
     WHERE (SELECT e.yes FROM established e) AND r.session_position <= t.established_sp AND btrim(r.anchor_text) <> ''
     ORDER BY r.session_position, r.same_sp_event_sequence, r.reference_index LIMIT 1),
  candidates AS (
    SELECT 1 AS rank, a.txt, 'USER_ALIAS'::text AS src, a.ev FROM alias a
    UNION ALL SELECT 2, r.txt, 'QANDEEL_NAME_REVISION', r.ev FROM revised r
    UNION ALL SELECT 3, f.txt, 'QANDEEL_NAME', 'ESTABLISHMENT_JUDGEMENT' FROM first_name f WHERE f.txt IS NOT NULL
    UNION ALL SELECT 4, w.txt, 'GROUNDING_WORDING', 'GROUNDING_RESOLUTION' FROM wording w WHERE w.txt IS NOT NULL
    UNION ALL SELECT 5, NULL, 'NONE', 'NONE')
  SELECT c.txt, c.src, c.ev FROM candidates c ORDER BY c.rank LIMIT 1
$$;

-- The topic's status at (s, p): ACTIVE (no merge / retirement in force), MERGED (into), RETIRED. A REINSTATEMENT restores
-- the topic exactly (CA-01 item 5): its identity row, Home, evidence and history were never touched.
CREATE FUNCTION cognition_private.understanding_status_at_v1(p_user_id uuid, p_thread_id uuid, p_session_id uuid, p_sp integer)
RETURNS TABLE (status text, merged_into_thread_id uuid, status_revision_id uuid)
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT CASE r.revision_kind WHEN 'MERGE' THEN 'MERGED' WHEN 'RETIREMENT' THEN 'RETIRED' ELSE 'ACTIVE' END,
         CASE WHEN r.revision_kind = 'MERGE' THEN r.related_thread_id END,
         r.id
    FROM (SELECT 1) one
    LEFT JOIN LATERAL (
      SELECT x.* FROM cognition_private.understanding_revisions x
       WHERE x.user_id = p_user_id AND x.thread_id = p_thread_id AND x.revision_kind IN ('MERGE', 'RETIREMENT', 'REINSTATEMENT')
         AND cognition_private.revision_known_at_v1(x.id, p_session_id, p_sp) IS NOT NULL
       ORDER BY x.seq DESC LIMIT 1) r ON true
$$;

-- The topic a unit or an emerging focus is attributed to at (s, p) by a REATTRIBUTION; no row: the present first binding
-- stands (the documented fallback - the ledger holds only what was revised).
CREATE FUNCTION cognition_private.understanding_attribution_at_v1(p_user_id uuid, p_subject_kind text, p_subject_id uuid, p_session_id uuid, p_sp integer)
RETURNS TABLE (thread_id uuid, revision_id uuid)
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT r.thread_id, r.id FROM cognition_private.understanding_revisions r
   WHERE r.user_id = p_user_id AND r.revision_kind = 'REATTRIBUTION'
     AND CASE p_subject_kind WHEN 'UNIT' THEN r.subject_cu_id = p_subject_id WHEN 'EMERGING_FOCUS' THEN r.subject_focus_id = p_subject_id ELSE false END
     AND cognition_private.revision_known_at_v1(r.id, p_session_id, p_sp) IS NOT NULL
   ORDER BY r.seq DESC LIMIT 1
$$;

-- The current projection (service_role): the reply, analysis and the world. READ FILTER at read time (0236): nothing
-- while the person's knowledge is not usable; never a barred topic (or one merged into a barred topic).
CREATE FUNCTION public.server_read_understanding_current_v1(p_user_id uuid, p_thread_ids uuid[])
RETURNS TABLE (thread_id uuid, name_text text, name_source text, status text, merged_into_thread_id uuid, revision_count integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF p_user_id IS NULL OR p_thread_ids IS NULL OR cardinality(p_thread_ids) > 500 THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  IF NOT cognition_private.knowledge_usable_for_v1(p_user_id) THEN RETURN; END IF;
  RETURN QUERY
    SELECT t.id, n.name_text, n.name_source, s.status,
           CASE WHEN cognition_private.subject_barred_v1(p_user_id, 'THREAD', s.merged_into_thread_id) THEN NULL ELSE s.merged_into_thread_id END,
           (SELECT count(*)::integer FROM cognition_private.understanding_revisions r WHERE r.thread_id = t.id)
      FROM public.conversation_threads t
      CROSS JOIN LATERAL cognition_private.understanding_name_at_v1(p_user_id, t.id, NULL, NULL) n
      CROSS JOIN LATERAL cognition_private.understanding_status_at_v1(p_user_id, t.id, NULL, NULL) s
     WHERE t.user_id = p_user_id AND t.id = ANY (p_thread_ids)
       AND NOT cognition_private.subject_barred_v1(p_user_id, 'THREAD', t.id)
       AND NOT cognition_private.subject_barred_v1(p_user_id, 'SESSION', t.established_session_id)
     ORDER BY t.id;
END$$;

-- The as-of projection (service_role): the owner's own Replay. READ FILTER: suppression marks only (0236's owner rule).
CREATE FUNCTION public.server_read_understanding_as_of_v1(p_user_id uuid, p_thread_ids uuid[], p_session_id uuid, p_sp integer)
RETURNS TABLE (thread_id uuid, name_text text, name_source text, evidence text, status text, merged_into_thread_id uuid)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF p_user_id IS NULL OR p_thread_ids IS NULL OR cardinality(p_thread_ids) > 500 OR p_session_id IS NULL OR p_sp IS NULL OR p_sp < 1 THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  IF cognition_private.subject_barred_v1(p_user_id, 'SESSION', p_session_id) THEN RETURN; END IF;
  RETURN QUERY
    SELECT t.id, n.name_text, n.name_source, n.evidence, s.status, s.merged_into_thread_id
      FROM public.conversation_threads t
      CROSS JOIN LATERAL cognition_private.understanding_name_at_v1(p_user_id, t.id, p_session_id, p_sp) n
      CROSS JOIN LATERAL cognition_private.understanding_status_at_v1(p_user_id, t.id, p_session_id, p_sp) s
     WHERE t.user_id = p_user_id AND t.id = ANY (p_thread_ids)
       AND NOT cognition_private.subject_barred_v1(p_user_id, 'THREAD', t.id)
     ORDER BY t.id;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 7. THE A1-H1 PRECONDITION PROOF (counts only; no name leaves the function)
-- ---------------------------------------------------------------------------------------------------------------------
-- For every Thread of the person x every Session of the person x every position 1..that Session's head: the as-of name
-- (text, source, evidence) equals replay_private.resolve_thread_name_at_v1's answer. On a LEGACY person (empty ledger)
-- the two must agree everywhere; a NAME revision is the one source the resolver does not know yet (WP1.1 re-points it),
-- so positions where a revision is known are counted apart (revised) and excluded from the comparison.
CREATE FUNCTION cognition_private.as_of_name_equality_v1(p_user_id uuid)
RETURNS TABLE (checked bigint, mismatched bigint, revised bigint)
LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH grid AS (
    SELECT t.id AS tid, c.session_id AS sid, g.p
      FROM public.conversation_threads t
      JOIN public.session_semantic_clocks c ON c.user_id = t.user_id
      CROSS JOIN LATERAL generate_series(1, coalesce(c.current_sp, 0)) g(p)
     WHERE t.user_id = p_user_id),
  cmp AS (
    SELECT n.name_source = 'QANDEEL_NAME_REVISION' AS rev,
           (n.name_text, n.name_source, n.evidence) IS NOT DISTINCT FROM (o.name_text, o.name_source, o.evidence) AS same
      FROM grid
      CROSS JOIN LATERAL cognition_private.understanding_name_at_v1(p_user_id, grid.tid, grid.sid, grid.p) n
      CROSS JOIN LATERAL replay_private.resolve_thread_name_at_v1(p_user_id, grid.tid, grid.sid, grid.p) o)
  SELECT count(*) FILTER (WHERE NOT cmp.rev), count(*) FILTER (WHERE NOT cmp.rev AND NOT cmp.same), count(*) FILTER (WHERE cmp.rev) FROM cmp
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 8. THE WRITER (service_role), by the activation mode of the author's responsibility
-- ---------------------------------------------------------------------------------------------------------------------
-- p_revision: {"revisionId", "kind", "author", "reasonCode", "threadId", "relatedThreadId"?, "relation"?, "subjectCuId"?,
--   "subjectFocusId"?, "readingId"?, "nameText"?, "reinstatesRevisionId"?, "basisRevisionId" (required key; null = no
--   revision yet), "evidenceItemId"?, "sessionId"? (in-Session: the anchor), "sourceCuId"?, "promptVersion"?, "model"?,
--   "reasoningEffort"?}. Outcomes: NOT_ACTIVE | HELD_OWED | APPLIED | SHADOW_ONLY | REJECTED | DISCARDED_CONSENT_CHANGED |
--   DISCARDED_SUPPRESSED | SKIPPED_NOT_PERMITTED | REVISION_CONFLICT (the id is another person's).
CREATE FUNCTION public.server_record_understanding_revision_v1(p_user_id uuid, p_revision jsonb)
RETURNS TABLE (outcome text, reason_code text, revision_id uuid)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_id uuid;
  v_author text;
  v_resp text;
  v_mode text;
  v_owner_of uuid;
  v_outcome text;
  v_reason text;
  v_message text;
  v_detail text;
  v_thread uuid;
  v_session uuid;
BEGIN
  IF p_user_id IS NULL OR p_revision IS NULL OR jsonb_typeof(p_revision) <> 'object' OR NOT (p_revision ? 'basisRevisionId') THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_object_keys(p_revision) k WHERE k NOT IN ('revisionId', 'kind', 'author', 'reasonCode', 'threadId',
       'relatedThreadId', 'relation', 'subjectCuId', 'subjectFocusId', 'readingId', 'nameText', 'reinstatesRevisionId', 'basisRevisionId',
       'evidenceItemId', 'sessionId', 'sourceCuId', 'promptVersion', 'model', 'reasoningEffort')) THEN
    RAISE EXCEPTION 'COGNITION_REVISION_FIELD_NOT_ALLOWED' USING ERRCODE = '22023';
  END IF;
  v_id := (p_revision ->> 'revisionId')::uuid;
  v_author := p_revision ->> 'author';
  v_thread := (p_revision ->> 'threadId')::uuid;
  v_session := (p_revision ->> 'sessionId')::uuid;
  IF v_id IS NULL OR v_thread IS NULL OR v_author IS NULL
     OR v_author NOT IN ('INTERPRETATION', 'RECONCILIATION', 'CONSOLIDATION', 'STEWARDSHIP', 'PERSON', 'OPERATOR')
     OR coalesce(p_revision ->> 'reasonCode', '') !~ '^[A-Z][A-Z0-9_]{2,63}$' THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  v_resp := CASE WHEN v_author IN ('PERSON', 'OPERATOR') THEN 'STEWARDSHIP' ELSE v_author END;
  v_mode := (SELECT m.mode FROM public.server_activation_mode_v1(p_user_id, v_resp) m);
  IF v_mode = 'LEGACY' THEN
    RETURN QUERY SELECT 'NOT_ACTIVE'::text, NULL::text, NULL::uuid;
    RETURN;
  END IF;
  IF v_mode = 'HELD' THEN
    v_outcome := 'HELD_OWED';
  ELSE
    SELECT r.user_id INTO v_owner_of FROM cognition_private.understanding_revisions r WHERE r.id = v_id;
    IF FOUND THEN
      -- A replay of a recorded revision answers as it was recorded; another person's id is refused.
      RETURN QUERY SELECT CASE WHEN v_owner_of = p_user_id THEN 'APPLIED' ELSE 'REVISION_CONFLICT' END, NULL::text,
                          CASE WHEN v_owner_of = p_user_id THEN v_id END;
      RETURN;
    END IF;
    BEGIN
      INSERT INTO cognition_private.understanding_revisions (id, user_id, revision_kind, author, reason_code, thread_id, related_thread_id,
          relation, subject_cu_id, subject_focus_id, reading_id, name_text, reinstates_revision_id, supersedes_revision_id, evidence_item_id,
          anchor_session_id, anchor_sp, source_cu_id, prompt_version, model, reasoning_effort)
      VALUES (v_id, p_user_id, p_revision ->> 'kind', v_author, p_revision ->> 'reasonCode', v_thread,
          (p_revision ->> 'relatedThreadId')::uuid, p_revision ->> 'relation', (p_revision ->> 'subjectCuId')::uuid,
          (p_revision ->> 'subjectFocusId')::uuid, (p_revision ->> 'readingId')::uuid, p_revision ->> 'nameText',
          (p_revision ->> 'reinstatesRevisionId')::uuid, (p_revision ->> 'basisRevisionId')::uuid, (p_revision ->> 'evidenceItemId')::uuid,
          v_session, CASE WHEN v_session IS NOT NULL THEN 1 END /* replaced by the Session's head in the BEFORE trigger */,
          (p_revision ->> 'sourceCuId')::uuid, p_revision ->> 'promptVersion', p_revision ->> 'model', p_revision ->> 'reasoningEffort');
      IF v_mode = 'SHADOW' THEN
        -- The verdict is known; nothing of the revision may remain: leave the subtransaction by its rollback.
        RAISE EXCEPTION 'REVISION_SHADOW_VERDICT_ONLY' USING ERRCODE = 'P0001';
      END IF;
      v_outcome := 'APPLIED';
    EXCEPTION
      WHEN check_violation OR not_null_violation OR foreign_key_violation THEN
        GET STACKED DIAGNOSTICS v_message = MESSAGE_TEXT;
        v_outcome := 'REJECTED';
        v_reason := CASE WHEN v_message ~ '^REVISION_[A-Z_]{3,55}$' THEN v_message ELSE 'REVISION_MALFORMED' END;
      WHEN raise_exception THEN
        GET STACKED DIAGNOSTICS v_message = MESSAGE_TEXT;
        IF v_message <> 'REVISION_SHADOW_VERDICT_ONLY' THEN RAISE; END IF;
        v_outcome := 'SHADOW_ONLY';
        v_reason := NULL;
      WHEN object_not_in_prerequisite_state THEN
        GET STACKED DIAGNOSTICS v_message = MESSAGE_TEXT, v_detail = PG_EXCEPTION_DETAIL;
        IF v_message = 'COGNITION_ERASED_SUBJECT_CANNOT_RETURN' THEN
          v_outcome := 'DISCARDED_SUPPRESSED';
        ELSIF v_message = 'COGNITION_KNOWLEDGE_DISCARDED' THEN
          v_outcome := CASE v_detail WHEN 'DISCARD_CONSENT_CHANGED' THEN 'DISCARDED_CONSENT_CHANGED'
                                     WHEN 'DISCARD_SUPPRESSED' THEN 'DISCARDED_SUPPRESSED' ELSE 'SKIPPED_NOT_PERMITTED' END;
        ELSE
          RAISE;
        END IF;
        v_reason := NULL;
    END;
  END IF;
  INSERT INTO cognition_private.decision_records (user_id, responsibility, mode, decision_kind, outcome, reason_code, subject_ids, session_id,
      prompt_version, model, reasoning_effort)
  VALUES (p_user_id, v_resp, v_mode, 'UNDERSTANDING_REVISION', v_outcome, v_reason, ARRAY[v_id, v_thread],
      CASE WHEN EXISTS (SELECT 1 FROM public.conversation_sessions s WHERE s.id = v_session AND s.user_id = p_user_id) THEN v_session END,
      CASE WHEN p_revision ->> 'promptVersion' ~ '^[A-Za-z0-9_.:-]{1,64}$' THEN p_revision ->> 'promptVersion' END,
      CASE WHEN p_revision ->> 'model' ~ '^[A-Za-z0-9_.:-]{1,64}$' THEN p_revision ->> 'model' END,
      CASE WHEN p_revision ->> 'reasoningEffort' IN ('none', 'minimal', 'low', 'medium', 'high', 'xhigh') THEN p_revision ->> 'reasoningEffort' END);
  RETURN QUERY SELECT v_outcome, v_reason, CASE WHEN v_outcome = 'APPLIED' THEN v_id END;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 9. COEXISTENCE WITH 0237 (a run erases the revisions resting on what it erases)
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION cognition_private.erasure_understanding_revisions_v1(p_run uuid) RETURNS SETOF uuid
LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH s AS (SELECT x.kind, x.id FROM cognition_private.erasure_run_subjects x WHERE x.run_id = p_run),
       sl AS (SELECT s.id FROM s WHERE s.kind = 'SESSION_LAYERS')
  SELECT r.id FROM cognition_private.understanding_revisions r
    JOIN cognition_private.erasure_runs e ON e.id = p_run AND e.user_id = r.user_id
   WHERE r.thread_id IN (SELECT s.id FROM s WHERE s.kind = 'THREAD')
      OR r.related_thread_id IN (SELECT s.id FROM s WHERE s.kind = 'THREAD')
      OR r.subject_focus_id IN (SELECT s.id FROM s WHERE s.kind = 'EMERGING_FOCUS')
      OR r.reading_id IN (SELECT s.id FROM s WHERE s.kind = 'READING')
      OR r.anchor_session_id IN (SELECT sl.id FROM sl)
      OR EXISTS (SELECT 1 FROM public.conversation_units cu WHERE cu.id IN (r.subject_cu_id, r.source_cu_id) AND cu.session_id IN (SELECT sl.id FROM sl))
      OR r.evidence_item_id IN (SELECT cognition_private.erasure_evidence_items_v1(p_run))
$$;

CREATE FUNCTION pg_temp.isr01_0242_edit(p_function regprocedure, p_edits jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.pg_get_functiondef(p_function);
  v_edit jsonb;
  v_found integer;
BEGIN
  FOR v_edit IN SELECT e FROM jsonb_array_elements(p_edits) e LOOP
    v_found := (length(v_def) - length(replace(v_def, v_edit ->> 'from', ''))) / length(v_edit ->> 'from');
    IF v_found <> (v_edit ->> 'count')::integer THEN
      RAISE EXCEPTION 'ISR-01 0242: % carries % occurrence(s) of a declared edit, expected %', p_function, v_found, v_edit ->> 'count';
    END IF;
    v_def := replace(v_def, v_edit ->> 'from', v_edit ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

-- 9-1. erasure_step_v1, step 1 (the link rows, before anything they name is erased): after 0238's statement, the
--      revisions (a revision resting on an evidence item 0238 just erased has already left with it by its foreign key; the
--      set below is the rest). 0238's own statement is left exactly as it is.
SELECT pg_temp.isr01_0242_edit('cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$       + cognition_private.erase_where_v1('public.historical_evidence_participation_events', 'evidence_id IN ' || v_mem_ids);
  WHEN 2 THEN$e$,
    'to', $e$       + cognition_private.erase_where_v1('public.historical_evidence_participation_events', 'evidence_id IN ' || v_mem_ids);
    -- ISR-01 (0242): the understanding revisions resting on the erased subjects (with their Session bounds).
    n := n + cognition_private.erase_where_v1('cognition_private.understanding_revisions',
           format('id = ANY (%L::uuid[])', ARRAY(SELECT cognition_private.erasure_understanding_revisions_v1(r))));
  WHEN 2 THEN$e$)));

-- 9-2. erasure_remaining_v1: a revision of the closure still standing is residue.
SELECT pg_temp.isr01_0242_edit('cognition_private.erasure_remaining_v1(cognition_private.erasure_runs)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$      OR EXISTS (SELECT 1 FROM cognition_private.erasure_evidence_items_v1(p_run.id))$e$,
    'to', $e$      OR EXISTS (SELECT 1 FROM cognition_private.erasure_evidence_items_v1(p_run.id))
      OR EXISTS (SELECT 1 FROM cognition_private.erasure_understanding_revisions_v1(p_run.id))$e$)));
DROP FUNCTION pg_temp.isr01_0242_edit(regprocedure, jsonb);

-- ---------------------------------------------------------------------------------------------------------------------
-- 10. PRIVILEGES AND ERASURE COVERAGE
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  rel text;
  fn text;
BEGIN
  FOREACH rel IN ARRAY ARRAY['understanding_revisions', 'understanding_revision_session_bounds'] LOOP
    EXECUTE format('ALTER TABLE cognition_private.%I ENABLE ROW LEVEL SECURITY', rel);
    EXECUTE format('REVOKE ALL ON cognition_private.%I FROM PUBLIC', rel);
  END LOOP;
  FOR fn IN SELECT p.oid::regprocedure::text FROM pg_proc p WHERE p.pronamespace = 'cognition_private'::regnamespace LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
  END LOOP;
  FOREACH fn IN ARRAY ARRAY['public.server_record_understanding_revision_v1(uuid,jsonb)', 'public.server_read_understanding_current_v1(uuid,uuid[])',
      'public.server_read_understanding_as_of_v1(uuid,uuid[],uuid,integer)'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', fn);
    END IF;
  END LOOP;
END$$;

INSERT INTO account_erasure_private.coverage_registry (relation, coverage) VALUES
    ('cognition_private.understanding_revisions', 'ACCOUNT_CASCADE'),
    ('cognition_private.understanding_revision_session_bounds', 'ACCOUNT_CASCADE');

-- ---------------------------------------------------------------------------------------------------------------------
-- 11. DEPLOY GUARD
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class c WHERE c.relnamespace = 'cognition_private'::regnamespace AND c.relkind = 'r'
              AND (NOT c.relrowsecurity OR pg_get_userbyid(c.relowner) <> 'postgres')) THEN
    RAISE EXCEPTION 'ISR-01 0242: a cognition table is not default-deny';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_class c
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND c.relnamespace = 'cognition_private'::regnamespace
                AND c.relkind = 'r' AND has_table_privilege(r.rolname, c.oid, 'SELECT,INSERT,UPDATE,DELETE')) THEN
    RAISE EXCEPTION 'ISR-01 0242: an application role holds a direct privilege on a cognition table';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_proc p
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND p.pronamespace = 'cognition_private'::regnamespace
                AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR-01 0242: an application role executes a cognition_private internal';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_constraint c WHERE c.contype = 'f' AND c.confrelid = 'public.users'::regclass
               AND c.conrelid::regclass::text NOT IN (SELECT g.relation FROM account_erasure_private.coverage_registry g)) THEN
    RAISE EXCEPTION 'ISR-01 0242: a relation referencing the account is unregistered';
  END IF;
  IF (SELECT count(*) FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgenabled = 'O'
         AND t.tgfoid = 'cognition_private.knowledge_write_fence_v1()'::regprocedure
         AND t.tgrelid = 'cognition_private.understanding_revisions'::regclass) <> 1
     OR (SELECT count(*) FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgenabled = 'O'
           AND t.tgfoid IN ('cognition_private.validate_understanding_revision_v1()'::regprocedure,
                            'cognition_private.bound_understanding_revision_v1()'::regprocedure)) <> 2
     OR (SELECT count(*) FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgenabled = 'O'
           AND t.tgfoid = 'cognition_private.guard_understanding_revision_v1()'::regprocedure) <> 2 THEN
    RAISE EXCEPTION 'ISR-01 0242: the ledger''s fence, validation, bounds or append-only guard is not installed';
  END IF;
  IF NOT (SELECT bool_and(p.prosrc LIKE '%cognition_private.erasure_understanding_revisions_v1(%'
                      AND p.prosrc LIKE '%cognition_private.erasure_episode_sessions_v1(%'
                      AND p.prosrc LIKE '%cognition_private.erasure_hearing_sessions_v1(%'
                      AND p.prosrc LIKE '%cognition_private.erasure_evidence_items_v1(%') FROM pg_proc p
           WHERE p.oid IN ('cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)'::regprocedure,
                           'cognition_private.erasure_remaining_v1(cognition_private.erasure_runs)'::regprocedure)) THEN
    RAISE EXCEPTION 'ISR-01 0242: the 0237 erasure does not cover the revisions (or lost 0238''s / 0239''s / 0240''s edits)';
  END IF;
END$$;
