-- =====================================================================================================================
-- 0282 — INTEL-SEMANTIC-REVIEW-01 (ISR-01), ARC 1 Stage 3, WP3.2 (lane B): THE PERSON'S CORRECTIONS - the quiet note, the
--        pending correction, and the server-channel functions the knowledge-corrections API and the natural correction use.
--
-- Authority: the Stage 3 frozen contract v1 §2.5 (the quiet note, the pending correction, the API behind
-- ANDEEL_KNOWLEDGE_CORRECTIONS), §2.6 (natural correction: CALL_IT -> the alias route; a materially consequential or
-- tentative correction is held until the person's next unit confirms, declines or ignores it), §2.2 (the act writer,
-- public.server_record_understanding_act_v1, written by 0281 - called here, never redefined), §2.3 (an applied PERSON act
-- outranks stewardship), amendment 1 (no new revision kind: a DETACH act writes 0272's detached re-attribution); the
-- authorization decisions D-S3-5 (inactive on hosted: STEWARDSHIP stays LEGACY for every hosted person, so every function
-- here answers NOT_ACTIVE there) and amendment B.
--
-- WHAT IS STORED (content-free: ids, codes and instants only; no topic name, no statement, no conversation text):
--   cognition_private.understanding_notes        one quiet note per STEWARDSHIP or OPERATOR MERGE, SPLIT, RETIREMENT or
--                                                REINSTATEMENT act (none for renames, re-attributions, detachments or
--                                                PERSON acts): the act id, the act's principal revision, its kind, author,
--                                                the topic(s), created / seen. Written ONLY by
--                                                cognition_private.record_understanding_note_v1, which the act writer
--                                                (0281) calls inside the act's transaction - THE INTEGRATION OWNER WIRES
--                                                THAT CALL INTO 0281; this migration does not edit 0281. Seen is set once.
--   cognition_private.pending_corrections        a correction understood from conversation and held until the person
--                                                confirms it: the act as proposed (validated content-free: kinds and ids
--                                                only), the Session, the unit that proposed it, when it was asked, and its
--                                                one terminal state. ONE bounded content column (Stage 3 amendment 4,
--                                                GAP-B1 natural separation): a SPLIT's `proposed_name` (<= 60 characters)
--                                                and its `name_source` (PERSON | ANDEEL), held only while it is open and set
--                                                to NULL in the very statement that closes it, whatever the outcome.
--
-- THE MODE (§2.2, D-S3-5). Every function here reads the person's STEWARDSHIP mode (public.server_activation_mode_v1;
-- PERSON acts are STEWARDSHIP's): LEGACY - NOT_ACTIVE, nothing read or written; SHADOW - a proposal is judged and nothing is
-- written (SHADOW_ONLY); HELD - the person's correction is applied as under ACTIVE (0258 B-6.4: HELD never stops a PERSON act).
--
-- LIFE OF A PENDING CORRECTION (§2.6 item 4). Proposed after the item's commit (interpretation runs after the reply), so the
-- confirmation is asked by the NEXT reply (reply intent CONFIRM_CORRECTION), which marks it asked; the person's first unit
-- of a LATER turn confirms it (the act writer is called with author PERSON, anchored at that unit in the Session), declines
-- it, or ignores it (expired). It also expires at the end of its episode: when the conversation has been silent for the
-- episode policy's silence (0240 / 0245, cognition_private.episode_policy) since it was proposed or asked. A newer proposal
-- in the same conversation supersedes an open one. One terminal state, set once; the row is never otherwise edited.
--
-- ERASURE (§2.5). A note leaves with its act's principal revision (FOREIGN KEY, ON DELETE CASCADE: every 0242 / 0237 rule
-- that erases the revision erases the note) and with its topics; a pending correction leaves with its conversation (at the
-- deletion command, by a trigger on the SESSION suppression mark, as 0258's owed work; and in the governed erasure, step 9),
-- with any topic it names (step 3), at a consent withdrawal (OD-1: nothing that rests on the withdrawn consent continues),
-- and with the account (ON DELETE CASCADE, registered ACCOUNT_CASCADE). Two declared, counted edits of erasure_step_v1 and
-- one of erasure_remaining_v1, as 0240 / 0242 made theirs; every earlier edit is kept (deploy guard).
--
-- THE ACT WRITER'S JSON (contract §2.2 and §7 item 2, as 0281 settles it): the act object carries `actId`, `kind`,
-- `author`, `reasonCode`, `basis` (an object: topic id -> that topic's ledger head, null = none; every topic the kind names),
-- `sessionId`, `sourceCuId` (a PERSON act inside a conversation), and per kind `threadId`, `intoThreadId`, `fromThreadId`,
-- `toThreadId`, `subjects` ([{"cuId": uuid} | {"focusId": uuid}]), `moves` ([{"cuId" | "focusId", "toThreadId": uuid | null}]),
-- `name`; its answer is (outcome, reason_code, revision_ids, established_thread_id). A PERSON act needs no evidence (and so
-- carries no statement: a statement rides only on an evidence item).
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE QUIET NOTE
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE cognition_private.understanding_notes (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL,
    act_id uuid NOT NULL,
    revision_id uuid NOT NULL,
    note_kind text NOT NULL,
    author text NOT NULL,
    thread_id uuid NOT NULL,
    related_thread_id uuid,
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    seen_at timestamptz,
    CONSTRAINT cognition_understanding_notes_pk PRIMARY KEY (id),
    CONSTRAINT cognition_understanding_notes_act_key UNIQUE (act_id),
    CONSTRAINT cognition_understanding_notes_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE,
    CONSTRAINT cognition_understanding_notes_revision_fk FOREIGN KEY (revision_id)
        REFERENCES cognition_private.understanding_revisions (id) ON DELETE CASCADE,
    CONSTRAINT cognition_understanding_notes_thread_fk FOREIGN KEY (thread_id) REFERENCES public.conversation_threads (id) ON DELETE CASCADE,
    CONSTRAINT cognition_understanding_notes_related_fk FOREIGN KEY (related_thread_id) REFERENCES public.conversation_threads (id) ON DELETE CASCADE,
    CONSTRAINT cognition_understanding_notes_kind_check CHECK (note_kind IN ('MERGE', 'SPLIT', 'RETIREMENT', 'REINSTATEMENT')),
    CONSTRAINT cognition_understanding_notes_author_check CHECK (author IN ('STEWARDSHIP', 'OPERATOR')),
    CONSTRAINT cognition_understanding_notes_related_check CHECK (
        (note_kind IN ('MERGE', 'SPLIT')) = (related_thread_id IS NOT NULL) AND related_thread_id IS DISTINCT FROM thread_id),
    CONSTRAINT cognition_understanding_notes_seen_check CHECK (seen_at IS NULL OR seen_at >= created_at)
);
CREATE INDEX cognition_understanding_notes_user_idx ON cognition_private.understanding_notes (user_id, created_at);
CREATE INDEX cognition_understanding_notes_revision_idx ON cognition_private.understanding_notes (revision_id);
CREATE INDEX cognition_understanding_notes_thread_idx ON cognition_private.understanding_notes (thread_id);
CREATE INDEX cognition_understanding_notes_related_idx ON cognition_private.understanding_notes (related_thread_id) WHERE related_thread_id IS NOT NULL;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. THE PENDING CORRECTION
-- ---------------------------------------------------------------------------------------------------------------------
-- The act as proposed, content-free: kinds and ids only. A pending act names units only (natural correction speaks of the
-- person's units); its basis, actId, author and anchor are added at confirmation, never stored. Stage 3 amendment 4
-- (GAP-B1): a SPLIT whose units are not yet clear is held without `subjects` (the answer's completion supplies them, or it
-- is declined - nothing is guessed); the new topic's name never rides in the act (it is the bounded `proposed_name`).
CREATE FUNCTION cognition_private.pending_act_shape_v1(p_act jsonb) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  WITH uuid_re AS (SELECT '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'::text AS re)
  SELECT coalesce((
    jsonb_typeof(p_act) = 'object'
    AND NOT EXISTS (SELECT 1 FROM jsonb_object_keys(p_act) k WHERE k NOT IN ('kind', 'threadId', 'intoThreadId', 'fromThreadId', 'toThreadId', 'subjects'))
    AND p_act ->> 'kind' IN ('MERGE', 'RETIRE', 'SPLIT', 'MOVE', 'DETACH', 'REINSTATE')
    AND NOT EXISTS (SELECT 1 FROM jsonb_each(p_act) e, uuid_re
                     WHERE e.key IN ('threadId', 'intoThreadId', 'fromThreadId', 'toThreadId')
                       AND (jsonb_typeof(e.value) <> 'string' OR NOT (e.value #>> '{}') ~ uuid_re.re))
    AND (NOT (p_act ? 'subjects') OR (jsonb_typeof(p_act -> 'subjects') = 'array' AND jsonb_array_length(p_act -> 'subjects') BETWEEN 1 AND 64
         AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(p_act -> 'subjects') s, uuid_re
                          WHERE jsonb_typeof(s) <> 'object' OR (SELECT count(*) FROM jsonb_object_keys(s)) <> 1
                             OR jsonb_typeof(s -> 'cuId') IS DISTINCT FROM 'string' OR NOT (s ->> 'cuId') ~ uuid_re.re)))
    AND CASE p_act ->> 'kind'
      WHEN 'MERGE' THEN (SELECT array_agg(k ORDER BY k) FROM jsonb_object_keys(p_act) k) = ARRAY['intoThreadId', 'kind', 'threadId']
                        AND p_act ->> 'threadId' <> p_act ->> 'intoThreadId'
      WHEN 'RETIRE' THEN (SELECT array_agg(k ORDER BY k) FROM jsonb_object_keys(p_act) k) = ARRAY['kind', 'threadId']
      WHEN 'REINSTATE' THEN (SELECT array_agg(k ORDER BY k) FROM jsonb_object_keys(p_act) k) = ARRAY['kind', 'threadId']
      WHEN 'SPLIT' THEN (SELECT array_agg(k ORDER BY k) FROM jsonb_object_keys(p_act) k) IN (ARRAY['fromThreadId', 'kind', 'subjects'], ARRAY['fromThreadId', 'kind'])
      WHEN 'MOVE' THEN (SELECT array_agg(k ORDER BY k) FROM jsonb_object_keys(p_act) k) = ARRAY['kind', 'subjects', 'toThreadId']
      WHEN 'DETACH' THEN (SELECT array_agg(k ORDER BY k) FROM jsonb_object_keys(p_act) k) = ARRAY['kind', 'subjects']
      ELSE false END), false)
$$;

CREATE TABLE cognition_private.pending_corrections (
    id uuid NOT NULL,
    user_id uuid NOT NULL,
    session_id uuid NOT NULL,
    source_cu_id uuid NOT NULL,
    correction_kind text NOT NULL,
    certainty text NOT NULL,
    act jsonb NOT NULL,
    act_kind text NOT NULL,
    thread_ids uuid[] NOT NULL,
    subject_cu_ids uuid[] NOT NULL,
    state text NOT NULL DEFAULT 'PENDING',
    outcome_code text,
    asked_turn_id uuid,
    asked_at timestamptz,
    last_activity_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    resolved_cu_id uuid,
    resolved_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    -- Stage 3 amendment 4 (GAP-B1): the one bounded content column - a SPLIT's proposed name for the new topic, and who
    -- gave it (PERSON: the person's own explicit name; ANDEEL: proposed from the person's own words). Open rows only.
    proposed_name text,
    name_source text,
    CONSTRAINT cognition_pending_corrections_pk PRIMARY KEY (id),
    CONSTRAINT cognition_pending_corrections_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE,
    CONSTRAINT cognition_pending_corrections_session_fk FOREIGN KEY (session_id, user_id)
        REFERENCES public.conversation_sessions (id, user_id) ON DELETE CASCADE,
    CONSTRAINT cognition_pending_corrections_source_fk FOREIGN KEY (source_cu_id) REFERENCES public.conversation_units (id) ON DELETE CASCADE,
    CONSTRAINT cognition_pending_corrections_asked_fk FOREIGN KEY (asked_turn_id) REFERENCES public.conversation_turns (id) ON DELETE CASCADE,
    CONSTRAINT cognition_pending_corrections_resolved_fk FOREIGN KEY (resolved_cu_id) REFERENCES public.conversation_units (id) ON DELETE CASCADE,
    CONSTRAINT cognition_pending_corrections_kind_check CHECK (correction_kind IN ('SAME_AS', 'NOT_A_TOPIC', 'NOT_PART_OF', 'BELONGS_TO', 'SEPARATE')),
    CONSTRAINT cognition_pending_corrections_certainty_check CHECK (certainty IN ('EXPLICIT', 'TENTATIVE')),
    CONSTRAINT cognition_pending_corrections_act_check CHECK (cognition_private.pending_act_shape_v1(act) AND act_kind = act ->> 'kind'),
    CONSTRAINT cognition_pending_corrections_ids_check CHECK (
        cardinality(thread_ids) BETWEEN 1 AND 2 AND cardinality(subject_cu_ids) <= 64 AND array_position(thread_ids, NULL) IS NULL
        AND array_position(subject_cu_ids, NULL) IS NULL),
    CONSTRAINT cognition_pending_corrections_state_check CHECK (state IN ('PENDING', 'CONFIRMED', 'DECLINED', 'EXPIRED', 'REFUSED')
        AND (state = 'PENDING') = (resolved_at IS NULL)
        AND (outcome_code IS NULL OR outcome_code ~ '^[A-Z][A-Z0-9_]{2,63}$')
        AND (state <> 'CONFIRMED' OR resolved_cu_id IS NOT NULL)),
    CONSTRAINT cognition_pending_corrections_asked_check CHECK ((asked_turn_id IS NULL) = (asked_at IS NULL)),
    -- Stage 3 amendment 4: SPLIT only, 1..60 characters of one line, with its source; NULL whenever the row is closed.
    CONSTRAINT cognition_pending_corrections_name_check CHECK (
        (proposed_name IS NULL) = (name_source IS NULL)
        AND (proposed_name IS NULL OR (act_kind = 'SPLIT' AND char_length(proposed_name) BETWEEN 1 AND 60
             AND proposed_name = btrim(proposed_name) AND proposed_name !~ '[[:cntrl:]]'))
        AND (name_source IS NULL OR name_source IN ('PERSON', 'ANDEEL'))
        AND (state = 'PENDING' OR proposed_name IS NULL))
);
CREATE UNIQUE INDEX cognition_pending_corrections_open_key ON cognition_private.pending_corrections (session_id) WHERE state = 'PENDING';
CREATE INDEX cognition_pending_corrections_user_idx ON cognition_private.pending_corrections (user_id, created_at);
CREATE INDEX cognition_pending_corrections_source_idx ON cognition_private.pending_corrections (source_cu_id);
CREATE INDEX cognition_pending_corrections_asked_idx ON cognition_private.pending_corrections (asked_turn_id) WHERE asked_turn_id IS NOT NULL;
CREATE INDEX cognition_pending_corrections_resolved_idx ON cognition_private.pending_corrections (resolved_cu_id) WHERE resolved_cu_id IS NOT NULL;
CREATE INDEX cognition_pending_corrections_threads_idx ON cognition_private.pending_corrections USING gin (thread_ids);

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. NEVER EDITED (except the note's one `seen` and the pending correction's one resolution); removed only with a parent,
--    the account, the governed erasure, or this migration's own erasure (conversation deletion, withdrawal)
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION cognition_private.guard_person_correction_record_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF cognition_private.account_erasure_v1()
       OR pg_catalog.current_setting('cognition.person_correction_erasure', true) = pg_catalog.txid_current()::text
       OR NOT EXISTS (SELECT 1 FROM public.users u WHERE u.id = OLD.user_id) THEN
      RETURN OLD;
    END IF;
    IF TG_TABLE_NAME = 'understanding_notes' THEN
      IF NOT EXISTS (SELECT 1 FROM cognition_private.understanding_revisions r WHERE r.id = OLD.revision_id)
         OR NOT EXISTS (SELECT 1 FROM public.conversation_threads t WHERE t.id = OLD.thread_id)
         OR (OLD.related_thread_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.conversation_threads t WHERE t.id = OLD.related_thread_id)) THEN
        RETURN OLD;
      END IF;
    ELSIF NOT EXISTS (SELECT 1 FROM public.conversation_sessions s WHERE s.id = OLD.session_id)
       OR NOT EXISTS (SELECT 1 FROM public.conversation_units u WHERE u.id = OLD.source_cu_id)
       OR (OLD.asked_turn_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.conversation_turns t WHERE t.id = OLD.asked_turn_id))
       OR (OLD.resolved_cu_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.conversation_units u WHERE u.id = OLD.resolved_cu_id)) THEN
      RETURN OLD;
    END IF;
  ELSIF pg_catalog.current_setting('cognition.person_correction_definer', true) = pg_catalog.txid_current()::text THEN
    IF TG_TABLE_NAME = 'understanding_notes' THEN
      -- `seen` is set once; nothing else changes.
      IF OLD.seen_at IS NULL AND NEW.seen_at IS NOT NULL
         AND (NEW.id, NEW.user_id, NEW.act_id, NEW.revision_id, NEW.note_kind, NEW.author, NEW.thread_id, NEW.related_thread_id, NEW.created_at)
             IS NOT DISTINCT FROM (OLD.id, OLD.user_id, OLD.act_id, OLD.revision_id, OLD.note_kind, OLD.author, OLD.thread_id, OLD.related_thread_id, OLD.created_at) THEN
        RETURN NEW;
      END IF;
    ELSIF OLD.state = 'PENDING'
       AND (NEW.id, NEW.user_id, NEW.session_id, NEW.source_cu_id, NEW.correction_kind, NEW.certainty, NEW.act, NEW.act_kind, NEW.thread_ids,
            NEW.subject_cu_ids, NEW.created_at)
           IS NOT DISTINCT FROM (OLD.id, OLD.user_id, OLD.session_id, OLD.source_cu_id, OLD.correction_kind, OLD.certainty, OLD.act, OLD.act_kind,
            OLD.thread_ids, OLD.subject_cu_ids, OLD.created_at)
       AND (OLD.asked_at IS NULL OR (NEW.asked_turn_id, NEW.asked_at) IS NOT DISTINCT FROM (OLD.asked_turn_id, OLD.asked_at))
       -- Stage 3 amendment 4: the proposed name is never edited while open; closing nulls it (the name check).
       AND (NEW.state <> 'PENDING' OR (NEW.proposed_name, NEW.name_source) IS NOT DISTINCT FROM (OLD.proposed_name, OLD.name_source)) THEN
      -- An open correction is asked once and resolved once.
      RETURN NEW;
    END IF;
  END IF;
  RAISE EXCEPTION 'COGNITION_PERSON_CORRECTION_RECORD_IS_APPEND_ONLY' USING ERRCODE = '55000',
    DETAIL = 'A note is seen once and a pending correction resolved once, only by their own functions; nothing else is edited.';
END$$;
CREATE TRIGGER cognition_understanding_notes_append_only BEFORE UPDATE OR DELETE ON cognition_private.understanding_notes
    FOR EACH ROW EXECUTE FUNCTION cognition_private.guard_person_correction_record_v1();
CREATE TRIGGER cognition_pending_corrections_append_only BEFORE UPDATE OR DELETE ON cognition_private.pending_corrections
    FOR EACH ROW EXECUTE FUNCTION cognition_private.guard_person_correction_record_v1();

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. SMALL INTERNALS
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION cognition_private.stewardship_mode_v1(p_user_id uuid) RETURNS text
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT m.mode FROM public.server_activation_mode_v1(p_user_id, 'STEWARDSHIP') m
$$;

-- The episode's silence (0240 / 0245): a pending correction outlives no silence longer than it.
CREATE FUNCTION cognition_private.pending_correction_silence_v1() RETURNS interval
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT make_interval(secs => coalesce((SELECT p.silence_ms FROM cognition_private.episode_policy p LIMIT 1), 300000) / 1000.0)
$$;

-- Resolve one open correction (state, code, unit); the only UPDATE path besides the ask. Stage 3 amendment 4: the proposed
-- name and its source go to NULL in this same statement, whatever the outcome (confirmed, declined, expired, refused).
CREATE FUNCTION cognition_private.close_pending_correction_v1(p_id uuid, p_state text, p_code text, p_cu_id uuid) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM pg_catalog.set_config('cognition.person_correction_definer', pg_catalog.txid_current()::text, true);
  UPDATE cognition_private.pending_corrections p
     SET state = p_state, outcome_code = p_code, resolved_cu_id = p_cu_id, resolved_at = clock_timestamp(),
         proposed_name = NULL, name_source = NULL
   WHERE p.id = p_id AND p.state = 'PENDING';
  PERFORM pg_catalog.set_config('cognition.person_correction_definer', '', true);
END$$;

-- Expire the person's open corrections whose episode has ended (silence since proposed / asked), or of one conversation.
CREATE FUNCTION cognition_private.expire_elapsed_corrections_v1(p_user_id uuid, p_session_id uuid) RETURNS integer
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_n integer := 0;
  r record;
BEGIN
  FOR r IN SELECT p.id FROM cognition_private.pending_corrections p
            WHERE p.user_id = p_user_id AND p.state = 'PENDING' AND (p_session_id IS NULL OR p.session_id = p_session_id)
              AND (p.last_activity_at < clock_timestamp() - cognition_private.pending_correction_silence_v1()
                   OR EXISTS (SELECT 1 FROM public.conversation_sessions s WHERE s.id = p.session_id AND s.closed_at IS NOT NULL)) LOOP
    PERFORM cognition_private.close_pending_correction_v1(r.id, 'EXPIRED', 'EPISODE_ENDED', NULL);
    v_n := v_n + 1;
  END LOOP;
  RETURN v_n;
END$$;

-- Erase the person's pending corrections: all of them (p_session_id NULL) or one conversation's. Answers how many.
CREATE FUNCTION cognition_private.erase_pending_corrections_v1(p_user_id uuid, p_session_id uuid) RETURNS integer
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_n integer;
BEGIN
  PERFORM pg_catalog.set_config('cognition.person_correction_erasure', pg_catalog.txid_current()::text, true);
  DELETE FROM cognition_private.pending_corrections p
   WHERE p.user_id = p_user_id
     AND (p_session_id IS NULL OR p.session_id = p_session_id
          OR EXISTS (SELECT 1 FROM public.conversation_units u WHERE u.id = ANY (p.subject_cu_ids) AND u.session_id = p_session_id));
  GET DIAGNOSTICS v_n = ROW_COUNT;
  PERFORM pg_catalog.set_config('cognition.person_correction_erasure', '', true);
  RETURN v_n;
END$$;

-- The conversation's deletion command (its SESSION mark, under the person's lock): its pending corrections go at once.
CREATE FUNCTION cognition_private.erase_pending_corrections_of_deleted_conversation_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM cognition_private.erase_pending_corrections_v1(NEW.user_id, NEW.subject_id);
  RETURN NULL;
END$$;
CREATE TRIGGER suppression_marks_erase_pending_corrections AFTER INSERT ON cognition_private.suppression_marks
    FOR EACH ROW WHEN (NEW.subject_kind = 'SESSION') EXECUTE FUNCTION cognition_private.erase_pending_corrections_of_deleted_conversation_v1();

-- The withdrawal (the head entering WITHDRAWN): every pending correction goes (OD-1).
CREATE FUNCTION cognition_private.erase_pending_corrections_at_withdrawal_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM cognition_private.erase_pending_corrections_v1(NEW.user_id, NULL);
  RETURN NULL;
END$$;
CREATE TRIGGER consent_heads_erase_pending_corrections_at_withdrawal AFTER UPDATE ON cognition_private.consent_heads
    FOR EACH ROW WHEN (NEW.consent_state = 'WITHDRAWN' AND OLD.consent_state IS DISTINCT FROM 'WITHDRAWN')
    EXECUTE FUNCTION cognition_private.erase_pending_corrections_at_withdrawal_v1();

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. THE NOTE WRITER (called by the act writer, 0281, inside the act's transaction; no application role executes it)
-- ---------------------------------------------------------------------------------------------------------------------
-- One note per STEWARDSHIP / OPERATOR MERGE, SPLIT, RETIREMENT or REINSTATEMENT act; anything else answers NULL and writes
-- nothing. p_revision_id: the act's principal revision (the MERGE, SPLIT, RETIREMENT or REINSTATEMENT row), whose erasure
-- erases the note. p_related_thread_id: MERGE - the survivor; SPLIT - the source topic. Idempotent by act id.
CREATE FUNCTION cognition_private.record_understanding_note_v1(p_user_id uuid, p_act_id uuid, p_revision_id uuid, p_kind text, p_author text,
    p_thread_id uuid, p_related_thread_id uuid) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_id uuid;
BEGIN
  IF p_user_id IS NULL OR p_act_id IS NULL OR p_revision_id IS NULL OR p_thread_id IS NULL THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  IF p_author NOT IN ('STEWARDSHIP', 'OPERATOR') OR p_kind NOT IN ('MERGE', 'SPLIT', 'RETIREMENT', 'REINSTATEMENT')
     OR cognition_private.stewardship_mode_v1(p_user_id) = 'LEGACY' THEN
    RETURN NULL;
  END IF;
  SELECT n.id INTO v_id FROM cognition_private.understanding_notes n WHERE n.act_id = p_act_id AND n.user_id = p_user_id;
  IF FOUND THEN RETURN v_id; END IF;
  -- The revision is this person's, of this topic and of this kind (a note never describes another act).
  IF NOT EXISTS (SELECT 1 FROM cognition_private.understanding_revisions r
                  WHERE r.id = p_revision_id AND r.user_id = p_user_id AND r.thread_id = p_thread_id AND r.revision_kind = p_kind
                    AND r.author = p_author AND r.related_thread_id IS NOT DISTINCT FROM p_related_thread_id) THEN
    RAISE EXCEPTION 'COGNITION_NOTE_NOT_OF_THE_ACT' USING ERRCODE = '23514';
  END IF;
  INSERT INTO cognition_private.understanding_notes (user_id, act_id, revision_id, note_kind, author, thread_id, related_thread_id)
  VALUES (p_user_id, p_act_id, p_revision_id, p_kind, p_author, p_thread_id, p_related_thread_id)
  RETURNING id INTO v_id;
  RETURN v_id;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. THE PERSON'S NOTES (service_role): read and acknowledge
-- ---------------------------------------------------------------------------------------------------------------------
-- The person's notes, newest first: content-free (the API names the topics through the current projection). READ FILTER:
-- nothing while knowledge is not usable; never a note naming a barred topic. LEGACY: nothing.
CREATE FUNCTION public.server_read_understanding_notes_v1(p_user_id uuid, p_limit integer)
RETURNS TABLE (note_id uuid, act_id uuid, note_kind text, author text, thread_id uuid, related_thread_id uuid, created_at timestamptz, seen_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF p_user_id IS NULL THEN RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  IF cognition_private.stewardship_mode_v1(p_user_id) = 'LEGACY' OR NOT cognition_private.knowledge_usable_for_v1(p_user_id) THEN RETURN; END IF;
  RETURN QUERY
    SELECT n.id, n.act_id, n.note_kind, n.author, n.thread_id, n.related_thread_id, n.created_at, n.seen_at
      FROM cognition_private.understanding_notes n
     WHERE n.user_id = p_user_id
       AND NOT cognition_private.subject_barred_v1(p_user_id, 'THREAD', n.thread_id)
       AND (n.related_thread_id IS NULL OR NOT cognition_private.subject_barred_v1(p_user_id, 'THREAD', n.related_thread_id))
     ORDER BY n.created_at DESC, n.id
     LIMIT GREATEST(1, LEAST(coalesce(p_limit, 50), 200));
END$$;

-- SEEN | ALREADY_SEEN | NOT_FOUND (unknown, another person's, or naming a barred topic: one answer) | NOT_ACTIVE.
CREATE FUNCTION public.server_acknowledge_understanding_note_v1(p_user_id uuid, p_note_id uuid)
RETURNS TABLE (outcome text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_note cognition_private.understanding_notes;
BEGIN
  IF p_user_id IS NULL OR p_note_id IS NULL THEN RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  IF cognition_private.stewardship_mode_v1(p_user_id) = 'LEGACY' THEN RETURN QUERY SELECT 'NOT_ACTIVE'::text; RETURN; END IF;
  SELECT * INTO v_note FROM cognition_private.understanding_notes n WHERE n.id = p_note_id AND n.user_id = p_user_id FOR UPDATE;
  IF NOT FOUND OR NOT cognition_private.knowledge_usable_for_v1(p_user_id)
     OR cognition_private.subject_barred_v1(p_user_id, 'THREAD', v_note.thread_id)
     OR (v_note.related_thread_id IS NOT NULL AND cognition_private.subject_barred_v1(p_user_id, 'THREAD', v_note.related_thread_id)) THEN
    RETURN QUERY SELECT 'NOT_FOUND'::text; RETURN;
  END IF;
  IF v_note.seen_at IS NOT NULL THEN RETURN QUERY SELECT 'ALREADY_SEEN'::text; RETURN; END IF;
  PERFORM pg_catalog.set_config('cognition.person_correction_definer', pg_catalog.txid_current()::text, true);
  UPDATE cognition_private.understanding_notes n SET seen_at = clock_timestamp() WHERE n.id = v_note.id;
  PERFORM pg_catalog.set_config('cognition.person_correction_definer', '', true);
  RETURN QUERY SELECT 'SEEN'::text;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 7. THE PERSON'S TOPICS' LEDGER HEADS (service_role): the basis an API act is computed against (§2.2 "basis")
-- ---------------------------------------------------------------------------------------------------------------------
-- Only the person's own topics, never a barred one; nothing while knowledge is not usable. LEGACY: nothing. status is the
-- current projection's (ACTIVE | MERGED | RETIRED).
CREATE FUNCTION public.server_read_understanding_heads_v1(p_user_id uuid, p_thread_ids uuid[])
RETURNS TABLE (thread_id uuid, head_revision_id uuid, status text, merged_into_thread_id uuid)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF p_user_id IS NULL OR p_thread_ids IS NULL OR cardinality(p_thread_ids) > 64 THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  IF cognition_private.stewardship_mode_v1(p_user_id) = 'LEGACY' OR NOT cognition_private.knowledge_usable_for_v1(p_user_id) THEN RETURN; END IF;
  RETURN QUERY
    SELECT t.id, cognition_private.revision_head_v1(t.id), s.status, s.merged_into_thread_id
      FROM public.conversation_threads t
      CROSS JOIN LATERAL cognition_private.understanding_status_at_v1(p_user_id, t.id, NULL, NULL) s
     WHERE t.user_id = p_user_id AND t.id = ANY (p_thread_ids)
       AND NOT cognition_private.subject_barred_v1(p_user_id, 'THREAD', t.id)
     ORDER BY t.id;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 8. THE PENDING CORRECTION'S LIFE (service_role)
-- ---------------------------------------------------------------------------------------------------------------------
-- p_proposal: {"pendingId", "sessionId", "sourceCuId" (the person's unit that proposed it), "correctionKind", "certainty",
-- "act" (content-free, cognition_private.pending_act_shape_v1), and - a SPLIT only, Stage 3 amendment 4 - optional
-- "proposedName" (1..60 characters, one line) with its "nameSource" (PERSON | ANDEEL), both or neither}. Outcomes:
-- PROPOSED | ALREADY_RECORDED | NOT_ACTIVE | SHADOW_ONLY | NOT_FOUND (an id that is not the person's) | NOT_PERMITTED
-- (knowledge not usable, the conversation barred) | REFUSED (reason_code: PENDING_ACT_MALFORMED | PENDING_NAME_MALFORMED |
-- PENDING_TOPIC_NOT_IN_FORCE | PENDING_SOURCE_NOT_THE_PERSONS_UNIT) | REQUEST_CONFLICT (the id is another proposal's). A
-- newer proposal supersedes the conversation's open one (EXPIRED, SUPERSEDED).
CREATE FUNCTION public.server_propose_pending_correction_v1(p_user_id uuid, p_proposal jsonb)
RETURNS TABLE (outcome text, reason_code text, pending_id uuid)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' SET lock_timeout = '2s' AS $$
DECLARE
  v_id uuid;
  v_session uuid;
  v_source uuid;
  v_act jsonb;
  v_mode text;
  v_threads uuid[];
  v_units uuid[];
  v_existing cognition_private.pending_corrections;
  v_open uuid;
  v_name text;
  v_name_source text;
BEGIN
  IF p_user_id IS NULL OR p_proposal IS NULL OR jsonb_typeof(p_proposal) <> 'object'
     OR EXISTS (SELECT 1 FROM jsonb_object_keys(p_proposal) k WHERE k NOT IN ('pendingId', 'sessionId', 'sourceCuId', 'correctionKind', 'certainty', 'act',
                                                                              'proposedName', 'nameSource')) THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  BEGIN
    v_id := (p_proposal ->> 'pendingId')::uuid;
    v_session := (p_proposal ->> 'sessionId')::uuid;
    v_source := (p_proposal ->> 'sourceCuId')::uuid;
  EXCEPTION WHEN invalid_text_representation THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END;
  v_act := p_proposal -> 'act';
  IF v_id IS NULL OR v_session IS NULL OR v_source IS NULL OR v_act IS NULL
     OR p_proposal ->> 'correctionKind' NOT IN ('SAME_AS', 'NOT_A_TOPIC', 'NOT_PART_OF', 'BELONGS_TO', 'SEPARATE')
     OR p_proposal ->> 'certainty' NOT IN ('EXPLICIT', 'TENTATIVE') THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  v_mode := cognition_private.stewardship_mode_v1(p_user_id);
  IF v_mode = 'LEGACY' THEN RETURN QUERY SELECT 'NOT_ACTIVE'::text, NULL::text, NULL::uuid; RETURN; END IF;
  SELECT * INTO v_existing FROM cognition_private.pending_corrections p WHERE p.id = v_id;
  IF FOUND THEN
    RETURN QUERY SELECT CASE WHEN v_existing.user_id = p_user_id THEN 'ALREADY_RECORDED' ELSE 'REQUEST_CONFLICT' END, NULL::text,
                        CASE WHEN v_existing.user_id = p_user_id THEN v_id END;
    RETURN;
  END IF;
  IF NOT cognition_private.pending_act_shape_v1(v_act) THEN
    RETURN QUERY SELECT 'REFUSED'::text, 'PENDING_ACT_MALFORMED'::text, NULL::uuid; RETURN;
  END IF;
  -- Stage 3 amendment 4: a SPLIT's proposed name, bounded (the table's check is the last word), with its source.
  IF p_proposal ? 'proposedName' OR p_proposal ? 'nameSource' THEN
    v_name := CASE WHEN jsonb_typeof(p_proposal -> 'proposedName') = 'string' THEN btrim(regexp_replace(p_proposal ->> 'proposedName', '\s+', ' ', 'g')) END;
    v_name_source := CASE WHEN jsonb_typeof(p_proposal -> 'nameSource') = 'string' THEN p_proposal ->> 'nameSource' END;
    IF v_act ->> 'kind' <> 'SPLIT' OR v_name IS NULL OR char_length(v_name) NOT BETWEEN 1 AND 60 OR v_name ~ '[[:cntrl:]]'
       OR v_name_source IS NULL OR v_name_source NOT IN ('PERSON', 'ANDEEL') THEN
      RETURN QUERY SELECT 'REFUSED'::text, 'PENDING_NAME_MALFORMED'::text, NULL::uuid; RETURN;
    END IF;
  END IF;
  -- 0236's lock order: the person's lock (shared) first, then the rows; a conversation deletion holds it exclusive.
  PERFORM cognition_private.lock_person_v1(p_user_id, false);
  IF NOT cognition_private.knowledge_usable_for_v1(p_user_id) OR cognition_private.subject_barred_v1(p_user_id, 'SESSION', v_session) THEN
    RETURN QUERY SELECT 'NOT_PERMITTED'::text, NULL::text, NULL::uuid; RETURN;
  END IF;
  v_threads := ARRAY(SELECT DISTINCT (v_act ->> k)::uuid FROM unnest(ARRAY['threadId', 'intoThreadId', 'fromThreadId', 'toThreadId']) k
                      WHERE v_act ? k ORDER BY 1);
  v_units := ARRAY(SELECT DISTINCT (s ->> 'cuId')::uuid FROM jsonb_array_elements(coalesce(v_act -> 'subjects', '[]'::jsonb)) s ORDER BY 1);
  -- Default-deny: every id is the person's (one answer for unknown and another person's), never barred.
  IF NOT EXISTS (SELECT 1 FROM public.conversation_sessions s WHERE s.id = v_session AND s.user_id = p_user_id)
     OR EXISTS (SELECT 1 FROM unnest(v_threads) t WHERE NOT EXISTS (SELECT 1 FROM public.conversation_threads x WHERE x.id = t AND x.user_id = p_user_id)
                                                       OR cognition_private.subject_barred_v1(p_user_id, 'THREAD', t))
     OR EXISTS (SELECT 1 FROM unnest(v_units) c WHERE NOT EXISTS (SELECT 1 FROM public.conversation_units x WHERE x.id = c AND x.user_id = p_user_id)
                                                     OR cognition_private.subject_barred_v1(p_user_id, 'UNIT', c)) THEN
    RETURN QUERY SELECT 'NOT_FOUND'::text, NULL::text, NULL::uuid; RETURN;
  END IF;
  -- The proposing unit is the PERSON's own unit of this conversation (§2.6 item 1).
  IF NOT EXISTS (SELECT 1 FROM public.conversation_units u WHERE u.id = v_source AND u.user_id = p_user_id AND u.session_id = v_session
                    AND u.source_role = 'USER') THEN
    RETURN QUERY SELECT 'REFUSED'::text, 'PENDING_SOURCE_NOT_THE_PERSONS_UNIT'::text, NULL::uuid; RETURN;
  END IF;
  -- The topics it names are in the person's current world (a REINSTATE names the merged / retired one).
  IF EXISTS (SELECT 1 FROM unnest(v_threads) t
              CROSS JOIN LATERAL cognition_private.understanding_status_at_v1(p_user_id, t, NULL, NULL) s
              WHERE (v_act ->> 'kind' = 'REINSTATE') = (s.status = 'ACTIVE')) THEN
    RETURN QUERY SELECT 'REFUSED'::text, 'PENDING_TOPIC_NOT_IN_FORCE'::text, NULL::uuid; RETURN;
  END IF;
  IF v_mode = 'SHADOW' THEN RETURN QUERY SELECT 'SHADOW_ONLY'::text, NULL::text, NULL::uuid; RETURN; END IF;
  -- One open question per conversation: a newer correction supersedes the open one.
  SELECT p.id INTO v_open FROM cognition_private.pending_corrections p WHERE p.session_id = v_session AND p.state = 'PENDING' FOR UPDATE;
  IF FOUND THEN PERFORM cognition_private.close_pending_correction_v1(v_open, 'EXPIRED', 'SUPERSEDED', NULL); END IF;
  INSERT INTO cognition_private.pending_corrections (id, user_id, session_id, source_cu_id, correction_kind, certainty, act, act_kind, thread_ids,
      subject_cu_ids, proposed_name, name_source)
  VALUES (v_id, p_user_id, v_session, v_source, p_proposal ->> 'correctionKind', p_proposal ->> 'certainty', v_act, v_act ->> 'kind', v_threads, v_units,
      v_name, v_name_source);
  RETURN QUERY SELECT 'PROPOSED'::text, NULL::text, v_id;
END$$;

-- The conversation's open correction (at most one), content-free but for a SPLIT's proposed name and its source (Stage 3
-- amendment 4: the reply names both matters in its question); elapsed ones are expired first. LEGACY / not usable: none.
CREATE FUNCTION public.server_read_pending_correction_v1(p_user_id uuid, p_session_id uuid)
RETURNS TABLE (pending_id uuid, correction_kind text, certainty text, act_kind text, act jsonb, thread_ids uuid[], subject_cu_ids uuid[],
    source_cu_id uuid, asked boolean, created_at timestamptz, proposed_name text, name_source text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF p_user_id IS NULL OR p_session_id IS NULL THEN RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  IF cognition_private.stewardship_mode_v1(p_user_id) = 'LEGACY' OR NOT cognition_private.knowledge_usable_for_v1(p_user_id)
     OR cognition_private.subject_barred_v1(p_user_id, 'SESSION', p_session_id) THEN
    RETURN;
  END IF;
  PERFORM cognition_private.expire_elapsed_corrections_v1(p_user_id, p_session_id);
  RETURN QUERY
    SELECT p.id, p.correction_kind, p.certainty, p.act_kind, p.act, p.thread_ids, p.subject_cu_ids, p.source_cu_id, p.asked_at IS NOT NULL, p.created_at,
           p.proposed_name, p.name_source
      FROM cognition_private.pending_corrections p
     WHERE p.user_id = p_user_id AND p.session_id = p_session_id AND p.state = 'PENDING'
       AND NOT EXISTS (SELECT 1 FROM unnest(p.thread_ids) t WHERE cognition_private.subject_barred_v1(p_user_id, 'THREAD', t));
END$$;

-- The reply that asked the one confirmation (reply intent CONFIRM_CORRECTION) marks it: p_turn_id is the person's turn
-- that reply answered. ASKED | ALREADY_ASKED | NOT_FOUND | EXPIRED | NOT_ACTIVE.
CREATE FUNCTION public.server_mark_pending_correction_asked_v1(p_user_id uuid, p_pending_id uuid, p_turn_id uuid)
RETURNS TABLE (outcome text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' SET lock_timeout = '2s' AS $$
DECLARE
  v_row cognition_private.pending_corrections;
BEGIN
  IF p_user_id IS NULL OR p_pending_id IS NULL OR p_turn_id IS NULL THEN RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  IF cognition_private.stewardship_mode_v1(p_user_id) = 'LEGACY' THEN RETURN QUERY SELECT 'NOT_ACTIVE'::text; RETURN; END IF;
  PERFORM cognition_private.lock_person_v1(p_user_id, false);
  PERFORM cognition_private.expire_elapsed_corrections_v1(p_user_id, NULL);
  SELECT * INTO v_row FROM cognition_private.pending_corrections p WHERE p.id = p_pending_id AND p.user_id = p_user_id FOR UPDATE;
  IF NOT FOUND OR NOT EXISTS (SELECT 1 FROM public.conversation_turns t WHERE t.id = p_turn_id AND t.user_id = p_user_id AND t.session_id = v_row.session_id) THEN
    RETURN QUERY SELECT 'NOT_FOUND'::text; RETURN;
  END IF;
  IF v_row.state <> 'PENDING' THEN RETURN QUERY SELECT 'EXPIRED'::text; RETURN; END IF;
  IF v_row.asked_at IS NOT NULL THEN RETURN QUERY SELECT 'ALREADY_ASKED'::text; RETURN; END IF;
  PERFORM pg_catalog.set_config('cognition.person_correction_definer', pg_catalog.txid_current()::text, true);
  UPDATE cognition_private.pending_corrections p
     SET asked_turn_id = p_turn_id, asked_at = clock_timestamp(), last_activity_at = clock_timestamp()
   WHERE p.id = v_row.id;
  PERFORM pg_catalog.set_config('cognition.person_correction_definer', '', true);
  RETURN QUERY SELECT 'ASKED'::text;
END$$;

-- THE PERSON'S ANSWER (§2.6 item 4): p_resolution CONFIRM | DECLINE | IGNORE, p_resolving_cu_id the person's unit of a turn
-- LATER than the one whose reply asked (an earlier unit is no answer: NOT_ASKED, nothing changes). A unit after the episode's
-- silence finds it EXPIRED. CONFIRM calls the act writer (0281) with author PERSON, anchored in the Session at that unit,
-- the basis read now. The act id is the pending id, so a repeat answers as the act writer recorded it.
-- A SPLIT (Stage 3 amendment 4, natural separation - naming the new topic is ANDEEL's job; the person is never asked for a
-- name only so that a split can be confirmed). p_completion may carry `name` (the person's own name, given in the answer)
-- and `subjects` (the person's units that form the other matter, as the answer made them clear); nothing else:
--   - the units: the completion's, else the held ones; none at all -> DECLINED, PENDING_SPLIT_UNCLEAR (nothing guessed);
--   - the name: the completion's (nameSource PERSON: it replaces ANDEEL's), else the held proposed name with its source,
--     else none - the topic is established unnamed (nameSource ANDEEL, no NAME revision; stewardship names it later from
--     the person's own words, and the person's own later name always outranks it).
-- Outcomes: CONFIRMED (act APPLIED) | REFUSED (reason_code = the writer's) | NOT_NOW (a fence refused it, e.g. a SPLIT while
-- INTERPRETATION is HELD: DISCARD_LEGACY_WRITER_STOPPED - never a silent success; the question is closed EXPIRED with that
-- code) | DECLINED | EXPIRED | NOT_ASKED | NOT_FOUND (also: a completion unit that is not the person's) | ALREADY_RESOLVED |
-- NOT_ACTIVE | UNAVAILABLE (the act writer is not installed: nothing changes).
CREATE FUNCTION public.server_resolve_pending_correction_v1(p_user_id uuid, p_pending_id uuid, p_resolution text, p_resolving_cu_id uuid,
    p_completion jsonb)
RETURNS TABLE (outcome text, state text, reason_code text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' SET lock_timeout = '2s' AS $$
DECLARE
  v_row cognition_private.pending_corrections;
  v_unit public.conversation_units;
  v_turn_at timestamptz;
  v_asked_at timestamptz;
  v_act jsonb;
  v_basis jsonb;
  v_outcome text;
  v_reason text;
  v_subjects jsonb;
  v_name text;
  v_name_source text;
BEGIN
  IF p_user_id IS NULL OR p_pending_id IS NULL OR p_resolution NOT IN ('CONFIRM', 'DECLINE', 'IGNORE')
     OR (p_resolution <> 'IGNORE' AND p_resolving_cu_id IS NULL)
     OR (p_completion IS NOT NULL AND (jsonb_typeof(p_completion) <> 'object'
         OR EXISTS (SELECT 1 FROM jsonb_object_keys(p_completion) k WHERE k NOT IN ('name', 'subjects'))
         -- Stage 3 amendment 4: a name of one line, 1..60 characters; units as the pending act names them.
         OR (p_completion ? 'name' AND (jsonb_typeof(p_completion -> 'name') <> 'string'
             OR char_length(btrim(regexp_replace(p_completion ->> 'name', '\s+', ' ', 'g'))) NOT BETWEEN 1 AND 60 OR (p_completion ->> 'name') ~ '[[:cntrl:]]'))
         OR (p_completion ? 'subjects' AND NOT cognition_private.pending_act_shape_v1(
             jsonb_build_object('kind', 'SPLIT', 'fromThreadId', '00000000-0000-0000-0000-000000000000', 'subjects', p_completion -> 'subjects'))))) THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  IF cognition_private.stewardship_mode_v1(p_user_id) = 'LEGACY' THEN
    RETURN QUERY SELECT 'NOT_ACTIVE'::text, NULL::text, NULL::text; RETURN;
  END IF;
  PERFORM cognition_private.lock_person_v1(p_user_id, false);
  SELECT * INTO v_row FROM cognition_private.pending_corrections p WHERE p.id = p_pending_id AND p.user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RETURN QUERY SELECT 'NOT_FOUND'::text, NULL::text, NULL::text; RETURN; END IF;
  IF v_row.state <> 'PENDING' THEN RETURN QUERY SELECT 'ALREADY_RESOLVED'::text, v_row.state, v_row.outcome_code; RETURN; END IF;
  IF p_resolving_cu_id IS NOT NULL THEN
    SELECT * INTO v_unit FROM public.conversation_units u
     WHERE u.id = p_resolving_cu_id AND u.user_id = p_user_id AND u.session_id = v_row.session_id AND u.source_role = 'USER';
    IF NOT FOUND THEN RETURN QUERY SELECT 'NOT_FOUND'::text, NULL::text, NULL::text; RETURN; END IF;
    SELECT t.created_at INTO v_turn_at FROM public.conversation_turns t WHERE t.id = v_unit.source_turn_id;
    SELECT t.created_at INTO v_asked_at FROM public.conversation_turns t WHERE t.id = v_row.asked_turn_id;
    -- Only a unit of a turn after the asking reply answers the question.
    IF v_row.asked_at IS NULL OR v_turn_at IS NULL OR v_asked_at IS NULL OR v_turn_at <= v_asked_at THEN
      RETURN QUERY SELECT 'NOT_ASKED'::text, 'PENDING'::text, NULL::text; RETURN;
    END IF;
    -- The episode ended before the answer: the question is gone.
    IF v_turn_at > v_row.last_activity_at + cognition_private.pending_correction_silence_v1() THEN
      PERFORM cognition_private.close_pending_correction_v1(v_row.id, 'EXPIRED', 'EPISODE_ENDED', NULL);
      RETURN QUERY SELECT 'EXPIRED'::text, 'EXPIRED'::text, 'EPISODE_ENDED'::text; RETURN;
    END IF;
  ELSIF v_row.asked_at IS NULL THEN
    RETURN QUERY SELECT 'NOT_ASKED'::text, 'PENDING'::text, NULL::text; RETURN;
  END IF;
  IF NOT cognition_private.knowledge_usable_for_v1(p_user_id) OR cognition_private.subject_barred_v1(p_user_id, 'SESSION', v_row.session_id)
     OR EXISTS (SELECT 1 FROM unnest(v_row.thread_ids) t WHERE cognition_private.subject_barred_v1(p_user_id, 'THREAD', t)) THEN
    PERFORM cognition_private.close_pending_correction_v1(v_row.id, 'EXPIRED', 'NOT_PERMITTED', NULL);
    RETURN QUERY SELECT 'EXPIRED'::text, 'EXPIRED'::text, 'NOT_PERMITTED'::text; RETURN;
  END IF;
  IF p_resolution = 'DECLINE' THEN
    PERFORM cognition_private.close_pending_correction_v1(v_row.id, 'DECLINED', 'PERSON_DECLINED', p_resolving_cu_id);
    RETURN QUERY SELECT 'DECLINED'::text, 'DECLINED'::text, 'PERSON_DECLINED'::text; RETURN;
  END IF;
  IF p_resolution = 'IGNORE' THEN
    PERFORM cognition_private.close_pending_correction_v1(v_row.id, 'EXPIRED', 'PERSON_MOVED_ON', p_resolving_cu_id);
    RETURN QUERY SELECT 'EXPIRED'::text, 'EXPIRED'::text, 'PERSON_MOVED_ON'::text; RETURN;
  END IF;
  -- CONFIRM: the person's act, through the one act writer.
  SELECT coalesce(jsonb_object_agg(t::text, cognition_private.revision_head_v1(t)), '{}'::jsonb) INTO v_basis FROM unnest(v_row.thread_ids) t;
  v_act := v_row.act || jsonb_build_object('actId', v_row.id, 'author', 'PERSON', 'reasonCode', 'PERSON_CONFIRMED_CORRECTION',
             'basis', v_basis, 'sessionId', v_row.session_id, 'sourceCuId', p_resolving_cu_id);
  IF v_row.act_kind = 'SPLIT' THEN
    -- Stage 3 amendment 4 (natural separation). The units: the answer's, else the held ones; still none -> declined.
    v_subjects := coalesce(p_completion -> 'subjects', v_row.act -> 'subjects');
    IF v_subjects IS NULL THEN
      PERFORM cognition_private.close_pending_correction_v1(v_row.id, 'DECLINED', 'PENDING_SPLIT_UNCLEAR', p_resolving_cu_id);
      RETURN QUERY SELECT 'DECLINED'::text, 'DECLINED'::text, 'PENDING_SPLIT_UNCLEAR'::text; RETURN;
    END IF;
    -- Default-deny: a unit the answer names is the person's own and not barred (one answer: NOT_FOUND, nothing changes).
    IF p_completion ? 'subjects' AND EXISTS (SELECT 1 FROM jsonb_array_elements(v_subjects) s
         WHERE NOT EXISTS (SELECT 1 FROM public.conversation_units u WHERE u.id = (s ->> 'cuId')::uuid AND u.user_id = p_user_id)
            OR cognition_private.subject_barred_v1(p_user_id, 'UNIT', (s ->> 'cuId')::uuid)) THEN
      RETURN QUERY SELECT 'NOT_FOUND'::text, NULL::text, NULL::text; RETURN;
    END IF;
    -- The name: the person's own in the answer (PERSON) replaces ANDEEL's; else the held one with its source; else none.
    IF p_completion ? 'name' THEN
      v_name := btrim(regexp_replace(p_completion ->> 'name', '\s+', ' ', 'g'));
      v_name_source := 'PERSON';
    ELSIF v_row.proposed_name IS NOT NULL THEN
      v_name := v_row.proposed_name;
      v_name_source := v_row.name_source;
    ELSE
      v_name := NULL;
      v_name_source := 'ANDEEL';
    END IF;
    v_act := (v_act - 'subjects') || jsonb_build_object('subjects', v_subjects, 'nameSource', v_name_source)
             || CASE WHEN v_name IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('name', v_name) END;
  END IF;
  BEGIN
    SELECT a.outcome, a.reason_code INTO v_outcome, v_reason FROM public.server_record_understanding_act_v1(p_user_id, v_act) a;
  EXCEPTION
    WHEN undefined_function THEN
      RETURN QUERY SELECT 'UNAVAILABLE'::text, 'PENDING'::text, 'ACT_WRITER_NOT_INSTALLED'::text; RETURN;
    WHEN invalid_parameter_value THEN
      -- The writer refused the act's shape: nothing was written; the question is closed, never left to be asked again.
      v_outcome := 'REJECTED'; v_reason := 'ACT_MALFORMED';
  END;
  IF v_outcome IN ('APPLIED', 'HELD_OWED') THEN
    -- HELD_OWED never answers a PERSON act (0258 B-6.4); recorded as confirmed all the same, the writer owns it.
    PERFORM cognition_private.close_pending_correction_v1(v_row.id, 'CONFIRMED', v_outcome, p_resolving_cu_id);
    RETURN QUERY SELECT 'CONFIRMED'::text, 'CONFIRMED'::text, v_outcome; RETURN;
  END IF;
  IF v_outcome IN ('NOT_ACTIVE', 'SHADOW_ONLY') THEN
    PERFORM cognition_private.close_pending_correction_v1(v_row.id, 'EXPIRED', 'NOT_ACTIVE', NULL);
    RETURN QUERY SELECT 'EXPIRED'::text, 'EXPIRED'::text, 'NOT_ACTIVE'::text; RETURN;
  END IF;
  IF v_outcome IN ('SKIPPED_NOT_PERMITTED', 'DISCARDED_CONSENT_CHANGED', 'DISCARDED_SUPPRESSED') THEN
    v_reason := CASE WHEN coalesce(v_reason, v_outcome) ~ '^[A-Z][A-Z0-9_]{2,63}$' THEN coalesce(v_reason, v_outcome) ELSE 'NOT_PERMITTED' END;
    PERFORM cognition_private.close_pending_correction_v1(v_row.id, 'EXPIRED', v_reason, p_resolving_cu_id);
    RETURN QUERY SELECT 'NOT_NOW'::text, 'EXPIRED'::text, v_reason; RETURN;
  END IF;
  v_reason := CASE WHEN coalesce(v_reason, v_outcome) ~ '^[A-Z][A-Z0-9_]{2,63}$' THEN coalesce(v_reason, v_outcome) ELSE 'ACT_NOT_APPLIED' END;
  PERFORM cognition_private.close_pending_correction_v1(v_row.id, 'REFUSED', v_reason, p_resolving_cu_id);
  RETURN QUERY SELECT 'REFUSED'::text, 'REFUSED'::text, v_reason;
END$$;

-- The sweep: the person's (or every person's, p_user_id NULL) open corrections whose episode ended. Answers how many.
CREATE FUNCTION public.server_expire_pending_corrections_v1(p_user_id uuid)
RETURNS TABLE (expired integer)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_n integer := 0;
  u uuid;
BEGIN
  FOR u IN SELECT DISTINCT p.user_id FROM cognition_private.pending_corrections p
            WHERE p.state = 'PENDING' AND (p_user_id IS NULL OR p.user_id = p_user_id) ORDER BY 1 LIMIT 500 LOOP
    v_n := v_n + cognition_private.expire_elapsed_corrections_v1(u, NULL);
  END LOOP;
  RETURN QUERY SELECT v_n;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 9. CALL_IT (§2.6 item 2): the person's rename understood from conversation goes to THE alias route, unchanged
-- ---------------------------------------------------------------------------------------------------------------------
-- The analysis runs on the server channel, without the person's token: this calls 0198 / 0208 / 0213's
-- set_conversation_thread_alias_v1 exactly as the person's own request would (the person as auth.uid() for this one call,
-- 0164's pattern), and restores the claims. Mode-gated like every Stage 3 surface: LEGACY - NOT_ACTIVE; SHADOW - SHADOW_ONLY
-- (nothing written). APPLIED | NOT_FOUND (unknown, another person's, or barred: one answer) | INVALID_ALIAS.
CREATE FUNCTION public.server_set_person_thread_alias_v1(p_user_id uuid, p_thread_id uuid, p_alias text)
RETURNS TABLE (outcome text, thread_id uuid)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_mode text;
  v_claims text;
  v_claim_sub text;
  v_thread uuid;
BEGIN
  IF p_user_id IS NULL OR p_thread_id IS NULL OR p_alias IS NULL THEN RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  v_mode := cognition_private.stewardship_mode_v1(p_user_id);
  IF v_mode = 'LEGACY' THEN RETURN QUERY SELECT 'NOT_ACTIVE'::text, NULL::uuid; RETURN; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.conversation_threads t WHERE t.id = p_thread_id AND t.user_id = p_user_id)
     OR cognition_private.subject_barred_v1(p_user_id, 'THREAD', p_thread_id) OR NOT cognition_private.knowledge_usable_for_v1(p_user_id) THEN
    RETURN QUERY SELECT 'NOT_FOUND'::text, NULL::uuid; RETURN;
  END IF;
  IF char_length(btrim(regexp_replace(p_alias, '\s+', ' ', 'g'))) NOT BETWEEN 1 AND 60 THEN
    RETURN QUERY SELECT 'INVALID_ALIAS'::text, NULL::uuid; RETURN;
  END IF;
  IF v_mode = 'SHADOW' THEN RETURN QUERY SELECT 'SHADOW_ONLY'::text, NULL::uuid; RETURN; END IF;
  v_claims := pg_catalog.current_setting('request.jwt.claims', true);
  v_claim_sub := pg_catalog.current_setting('request.jwt.claim.sub', true);
  PERFORM pg_catalog.set_config('request.jwt.claims', pg_catalog.json_build_object('sub', p_user_id, 'role', 'authenticated')::text, true);
  PERFORM pg_catalog.set_config('request.jwt.claim.sub', p_user_id::text, true);
  SELECT a.thread_id INTO v_thread FROM public.set_conversation_thread_alias_v1(p_thread_id, p_alias) a;
  PERFORM pg_catalog.set_config('request.jwt.claims', coalesce(v_claims, ''), true);
  PERFORM pg_catalog.set_config('request.jwt.claim.sub', coalesce(v_claim_sub, ''), true);
  RETURN QUERY SELECT 'APPLIED'::text, v_thread;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 10. COEXISTENCE WITH 0237 (a run erases the pending corrections naming what it erases)
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION pg_temp.isr01_0282_edit(p_function regprocedure, p_edits jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.pg_get_functiondef(p_function);
  v_edit jsonb;
  v_found integer;
BEGIN
  FOR v_edit IN SELECT e FROM jsonb_array_elements(p_edits) e LOOP
    v_found := (length(v_def) - length(replace(v_def, v_edit ->> 'from', ''))) / length(v_edit ->> 'from');
    IF v_found <> (v_edit ->> 'count')::integer THEN
      RAISE EXCEPTION 'ISR-01 0282: % carries % occurrence(s) of a declared edit, expected %', p_function, v_found, v_edit ->> 'count';
    END IF;
    v_def := replace(v_def, v_edit ->> 'from', v_edit ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

-- 10-1. erasure_step_v1, step 3 (rows naming an erased topic outside a foreign key): the pending corrections naming one.
--       Step 9 (the conversation's derived layers): the pending corrections of the conversation, or naming a unit of it.
SELECT pg_temp.isr01_0282_edit('cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$    GET DIAGNOSTICS k = ROW_COUNT; n := n + k;
  WHEN 4 THEN$e$,
    'to', $e$    GET DIAGNOSTICS k = ROW_COUNT; n := n + k;
    -- ISR-01 (0282): a pending correction naming an erased topic.
    n := n + cognition_private.erase_where_v1('cognition_private.pending_corrections', format('thread_ids && ARRAY%s', v_th));
  WHEN 4 THEN$e$),
  jsonb_build_object('count', 1,
    'from', $e$    -- ISR-01 (0240): a deleted conversation's episodes.$e$,
    'to', $e$    -- ISR-01 (0282): a deleted conversation's pending corrections (of it, or naming a unit of it).
    n := n + cognition_private.erase_where_v1('cognition_private.pending_corrections',
               format('session_id IN %1$s OR subject_cu_ids && ARRAY(SELECT u.id FROM public.conversation_units u WHERE u.session_id IN %1$s)', v_sl));
    -- ISR-01 (0240): a deleted conversation's episodes.$e$)));

-- 10-2. erasure_remaining_v1: a pending correction of the closure still standing is residue.
SELECT pg_temp.isr01_0282_edit('cognition_private.erasure_remaining_v1(cognition_private.erasure_runs)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$      OR EXISTS (SELECT 1 FROM cognition_private.erasure_evidence_items_v1(p_run.id))$e$,
    'to', $e$      OR EXISTS (SELECT 1 FROM cognition_private.erasure_evidence_items_v1(p_run.id))
      OR EXISTS (SELECT 1 FROM cognition_private.pending_corrections x JOIN s ON (s.kind = 'THREAD' AND s.id = ANY (x.thread_ids))
                    OR (s.kind = 'SESSION_LAYERS' AND s.id = x.session_id))$e$)));

-- 10-3. THE ACT WRITER WRITES THE QUIET NOTE (integration owner, 2026-12-20; contract §2.5, verify-0282 X2). A STEWARDSHIP or
--       OPERATOR MERGE, SPLIT, RETIREMENT or REINSTATEMENT act that is APPLIED records exactly one note, inside the act's
--       transaction, from its principal revision (the first of the act's rows of that kind). A SHADOW verdict has already
--       been rolled back above this point; a PERSON act, a rename, move, detachment, gist or relation writes none.
SELECT pg_temp.isr01_0282_edit('public.server_record_understanding_act_v1(uuid,jsonb)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$        RAISE EXCEPTION 'ACT_SHADOW_VERDICT_ONLY' USING ERRCODE = 'P0001';
      END IF;
      v_outcome := 'APPLIED';$e$,
    'to', $e$        RAISE EXCEPTION 'ACT_SHADOW_VERDICT_ONLY' USING ERRCODE = 'P0001';
      END IF;
      -- ISR-01 (0282): the quiet note of a STEWARDSHIP / OPERATOR merge, split, retirement or reinstatement.
      IF v_author IN ('STEWARDSHIP', 'OPERATOR') AND v_kind IN ('MERGE', 'SPLIT', 'RETIRE', 'REINSTATE') THEN
        PERFORM cognition_private.record_understanding_note_v1(p_user_id, v_act, r.id, r.revision_kind, r.author, r.thread_id, r.related_thread_id)
           FROM (SELECT lr.id, lr.revision_kind, lr.author, lr.thread_id, lr.related_thread_id
                   FROM cognition_private.understanding_act_revisions ar
                   JOIN cognition_private.understanding_revisions lr ON lr.id = ar.revision_id
                  WHERE ar.act_id = v_act AND ar.user_id = p_user_id AND lr.revision_kind IN ('MERGE', 'SPLIT', 'RETIREMENT', 'REINSTATEMENT')
                  ORDER BY ar.revision_ordinal LIMIT 1) r;
      END IF;
      v_outcome := 'APPLIED';$e$)));

DROP FUNCTION pg_temp.isr01_0282_edit(regprocedure, jsonb);

-- ---------------------------------------------------------------------------------------------------------------------
-- 11. PRIVILEGES AND ERASURE COVERAGE
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  rel text;
  fn text;
BEGIN
  FOREACH rel IN ARRAY ARRAY['understanding_notes', 'pending_corrections'] LOOP
    EXECUTE format('ALTER TABLE cognition_private.%I OWNER TO postgres', rel);
    EXECUTE format('ALTER TABLE cognition_private.%I ENABLE ROW LEVEL SECURITY', rel);
    EXECUTE format('REVOKE ALL ON cognition_private.%I FROM PUBLIC', rel);
  END LOOP;
  FOR fn IN SELECT p.oid::regprocedure::text FROM pg_proc p WHERE p.pronamespace = 'cognition_private'::regnamespace LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
  END LOOP;
  FOREACH fn IN ARRAY ARRAY['public.server_read_understanding_notes_v1(uuid,integer)', 'public.server_acknowledge_understanding_note_v1(uuid,uuid)',
      'public.server_read_understanding_heads_v1(uuid,uuid[])', 'public.server_propose_pending_correction_v1(uuid,jsonb)',
      'public.server_read_pending_correction_v1(uuid,uuid)', 'public.server_mark_pending_correction_asked_v1(uuid,uuid,uuid)',
      'public.server_resolve_pending_correction_v1(uuid,uuid,text,uuid,jsonb)', 'public.server_expire_pending_corrections_v1(uuid)',
      'public.server_set_person_thread_alias_v1(uuid,uuid,text)'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN EXECUTE format('REVOKE ALL ON FUNCTION %s FROM anon', fn); END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN EXECUTE format('REVOKE ALL ON FUNCTION %s FROM authenticated', fn); END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', fn); END IF;
  END LOOP;
END$$;

INSERT INTO account_erasure_private.coverage_registry (relation, coverage) VALUES
    ('cognition_private.understanding_notes', 'ACCOUNT_CASCADE'),
    ('cognition_private.pending_corrections', 'ACCOUNT_CASCADE');

-- ---------------------------------------------------------------------------------------------------------------------
-- 12. DEPLOY GUARD
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  v_src text;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class c WHERE c.relnamespace = 'cognition_private'::regnamespace AND c.relkind = 'r'
              AND (NOT c.relrowsecurity OR pg_get_userbyid(c.relowner) <> 'postgres')) THEN
    RAISE EXCEPTION 'ISR-01 0282: a cognition table is not default-deny';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_class c
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND c.relnamespace = 'cognition_private'::regnamespace
                AND c.relkind = 'r' AND has_table_privilege(r.rolname, c.oid, 'SELECT,INSERT,UPDATE,DELETE')) THEN
    RAISE EXCEPTION 'ISR-01 0282: an application role holds a direct privilege on a cognition table';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_proc p
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND p.pronamespace = 'cognition_private'::regnamespace
                AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR-01 0282: an application role executes a cognition_private internal';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_proc p
              WHERE r.rolname IN ('anon', 'authenticated') AND p.pronamespace = 'public'::regnamespace
                AND p.proname IN ('server_read_understanding_notes_v1', 'server_acknowledge_understanding_note_v1', 'server_read_understanding_heads_v1',
                  'server_propose_pending_correction_v1', 'server_read_pending_correction_v1', 'server_mark_pending_correction_asked_v1',
                  'server_resolve_pending_correction_v1', 'server_expire_pending_corrections_v1', 'server_set_person_thread_alias_v1')
                AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR-01 0282: anon or a signed-in person executes a server-channel function';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_constraint c WHERE c.contype = 'f' AND c.confrelid = 'public.users'::regclass
               AND c.conrelid::regclass::text NOT IN (SELECT g.relation FROM account_erasure_private.coverage_registry g)) THEN
    RAISE EXCEPTION 'ISR-01 0282: a relation referencing the account is unregistered';
  END IF;
  IF (SELECT count(*) FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgenabled = 'O'
        AND t.tgfoid = 'cognition_private.guard_person_correction_record_v1()'::regprocedure) <> 2
     OR (SELECT count(*) FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgenabled = 'O' AND (
          (t.tgrelid = 'cognition_private.suppression_marks'::regclass
           AND t.tgfoid = 'cognition_private.erase_pending_corrections_of_deleted_conversation_v1()'::regprocedure)
       OR (t.tgrelid = 'cognition_private.consent_heads'::regclass
           AND t.tgfoid = 'cognition_private.erase_pending_corrections_at_withdrawal_v1()'::regprocedure))) <> 2 THEN
    RAISE EXCEPTION 'ISR-01 0282: the append-only guard or an erasure trigger of this migration is not installed';
  END IF;
  -- The counted edits are in place, and every earlier counted edit of the two functions is kept.
  v_src := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)'::regprocedure);
  IF v_src NOT LIKE '%ISR-01 (0282): a pending correction naming an erased topic.%'
     OR v_src NOT LIKE '%ISR-01 (0282): a deleted conversation''s pending corrections%'
     OR v_src NOT LIKE '%cognition_private.erasure_understanding_revisions_v1(%'
     OR v_src NOT LIKE '%cognition_private.erasure_episode_sessions_v1(%'
     OR v_src NOT LIKE '%cognition_private.erasure_hearing_sessions_v1(%'
     OR v_src NOT LIKE '%cognition_private.erasure_evidence_items_v1(%' THEN
    RAISE EXCEPTION 'ISR-01 0282: erasure_step_v1 lacks this migration''s edits or lost an earlier one';
  END IF;
  v_src := (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.erasure_remaining_v1(cognition_private.erasure_runs)'::regprocedure);
  IF v_src NOT LIKE '%cognition_private.pending_corrections x%'
     OR v_src NOT LIKE '%cognition_private.erasure_understanding_revisions_v1(%'
     OR v_src NOT LIKE '%cognition_private.erasure_episode_sessions_v1(%'
     OR v_src NOT LIKE '%cognition_private.erasure_evidence_items_v1(%' THEN
    RAISE EXCEPTION 'ISR-01 0282: erasure_remaining_v1 lacks this migration''s edit or lost an earlier one';
  END IF;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 13. WORLD CORRECTION CONTROLS (lane D, amendment 4)
-- ---------------------------------------------------------------------------------------------------------------------
-- Stage 3 contract §7 amendment 4, "World correction controls": the minimum functional UI that lets the person choose the
-- parts of one of their topics to split off or to move, from the topic's sheet in the World. This is its one read: a topic's
-- own selectable parts, for the knowledge-corrections API (service_role; behind ANDEEL_KNOWLEDGE_CORRECTIONS).
--
-- WHAT IT RELEASES. The person's OWN units (source_role USER) attributed to the topic NOW (the current projection, 0253 /
-- 0272: exactly what the act writer's ACT_SUBJECT_NOT_OF_TOPIC judges), each as its id and its existing displayed text:
-- the unit's committed text (the Moment's `committedText`, which the person already sees in that conversation and in its
-- Replay), excerpted to 120 characters (0197's excerpt bound) with `clipped` saying so. Nothing new is derived: no name,
-- gist, Reading, focus surface or evidence. Focuses (strands) are not offered: they have no displayed text of their own.
-- BOUNDED: the newest 64 units (the pending correction's subject bound), returned oldest first.
-- GATED like the other Stage 3 reads (0281 section 5): nothing unless STEWARDSHIP is SHADOW or ACTIVE and knowledge is
-- usable; nothing for a topic that is not the person's, is barred, or is not in force (merged or retired); a unit of a barred
-- conversation, or a barred unit, is left out. One answer (no rows) for every refusal: no existence oracle.
CREATE FUNCTION public.server_read_topic_parts_v1(p_user_id uuid, p_thread_id uuid)
RETURNS TABLE (cu_id uuid, part_text text, clipped boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_mode text;
BEGIN
  IF p_user_id IS NULL OR p_thread_id IS NULL THEN RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  v_mode := cognition_private.stewardship_mode_v1(p_user_id);
  IF v_mode IS NULL OR v_mode NOT IN ('SHADOW', 'ACTIVE') OR NOT cognition_private.knowledge_usable_for_v1(p_user_id) THEN RETURN; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.conversation_threads t WHERE t.id = p_thread_id AND t.user_id = p_user_id)
     OR cognition_private.subject_barred_v1(p_user_id, 'THREAD', p_thread_id)
     OR (SELECT s.status FROM cognition_private.understanding_status_at_v1(p_user_id, p_thread_id, NULL, NULL) s) IS DISTINCT FROM 'ACTIVE' THEN
    RETURN;
  END IF;
  RETURN QUERY
    SELECT z.id, z.part_text, z.clipped FROM (
      SELECT u.id, left(u.committed_text, 120) AS part_text, char_length(u.committed_text) > 120 AS clipped, u.created_at, u.session_position
        FROM cognition_private.projected_unit_results_v1(NULL, NULL) x
        JOIN public.conversation_units u ON u.id = x.cu_id AND u.user_id = p_user_id AND u.source_role = 'USER'
       WHERE x.user_id = p_user_id AND x.thread_id = p_thread_id
         AND NOT cognition_private.subject_barred_v1(p_user_id, 'SESSION', u.session_id)
         AND NOT cognition_private.subject_barred_v1(p_user_id, 'UNIT', u.id)
       ORDER BY u.created_at DESC, u.session_position DESC, u.id DESC
       LIMIT 64) z
    ORDER BY z.created_at, z.session_position, z.id;
END$$;

ALTER FUNCTION public.server_read_topic_parts_v1(uuid, uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.server_read_topic_parts_v1(uuid, uuid) FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.server_read_topic_parts_v1(uuid, uuid) FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.server_read_topic_parts_v1(uuid, uuid) FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.server_read_topic_parts_v1(uuid, uuid) TO service_role';
  END IF;
END$$;

-- Its own deploy guard (section 12's checks still hold: it is a public server-channel function, not an internal).
DO $$
BEGIN
  IF (SELECT pg_get_userbyid(p.proowner) <> 'postgres' OR NOT p.prosecdef OR p.provolatile <> 's'
             OR NOT coalesce(p.proconfig @> ARRAY['search_path=""'], false)
        FROM pg_proc p WHERE p.oid = 'public.server_read_topic_parts_v1(uuid,uuid)'::regprocedure) THEN
    RAISE EXCEPTION 'ISR-01 0282: the topic parts read is not a STABLE SECURITY DEFINER of postgres with an empty search_path';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r WHERE r.rolname IN ('anon', 'authenticated')
               AND has_function_privilege(r.rolname, 'public.server_read_topic_parts_v1(uuid,uuid)'::regprocedure, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR-01 0282: anon or a signed-in person executes the topic parts read';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role')
     AND NOT has_function_privilege('service_role', 'public.server_read_topic_parts_v1(uuid,uuid)'::regprocedure, 'EXECUTE') THEN
    RAISE EXCEPTION 'ISR-01 0282: the server channel cannot execute the topic parts read';
  END IF;
END$$;
