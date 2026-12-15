-- =====================================================================================================================
-- 0239 — INTEL-SEMANTIC-REVIEW-01 (ISR-01), ARC 1 stage 1, WP1.4: HEARING CONFIDENCE PER CONVERSATION UNIT (data only).
--
-- Authority: the ISR-01 Phase C implementation contract v1 — PO-8 (confidence at the level of the item of information,
-- not rejection of the whole spoken turn; uncertainty kept without becoming confirmed fact; FIX-02 silence is not
-- confirmation), §5.3 / CA-04 ("hearing confidence is kept per conversation unit: a summary of the provider's per-word
-- confidences and the positions of doubtful words; no new content"), §6 WP1.4 ("used for attribution now, for formation
-- in ARC 2"), §9.2 (turn-level confidence for old speech, per-unit confidence for new speech), §9.3 (activation modes),
-- and its approval annex v1 §4 (immediate exclusion: the write fence and the read fence).
--
-- WHAT IS STORED (numbers and offsets only; never a word, never a transcript, never audio):
--   1. cognition_private.heard_word_maps      the HEARING MAP of one heard transcript, recorded by the transcription path
--      (the Voice Note worker, the live voice note's adoption, the live call's committed spoken turn): for each recognized
--      word, its code-point span [start, end) in the EXACT text that became the turn's content, the provider's
--      confidence (NULL when the provider gave none) and whether it is of the S8B-03 CLOSED high-impact classes
--      (negation, change / time, Memory verbs, numbers / dates, the other language: voice/asr-confidence/high-impact-words).
--      The map is bound to its text by the SHA-256 of that text. It is the bridge between the moment speech is heard and
--      the moment units are cut from the committed text (later, after the reply).
--   2. cognition_private.unit_hearing_confidences   ONE SUMMARY PER COMMITTED USER VOICE UNIT, computed in the unit's own
--      committing transaction (or, when the map arrives after the unit, in the map's): the T_HIGH it was judged against,
--      the counts of words / scored words / doubtful words / doubtful high-impact words / words cut by the unit's
--      boundary, the minimum confidence, and the DOUBTFUL POSITIONS as code-point offsets into the unit's own
--      committed_text, each with its confidence and its high-impact flag. A word is DOUBTFUL when its confidence is absent
--      or below T_HIGH (the S8B-03 E11 rule of the uncertain tokens). The existing whole-message band and uncertain
--      tokens are NOT touched (contract: "does not amend ... the band constants").
--
-- THE WORD → UNIT RULE (deterministic; the TS twin is voice/asr-confidence/heard-word-map.ts, conformance fixtures in
-- voice/asr-confidence/unit-hearing.fixtures.json are asserted by both the Jest spec and verify-migration-0239):
--   * a word belongs to every unit whose span it OVERLAPS (word.start < unit.end AND word.end > unit.start). A word cut
--     by a unit boundary counts in each unit it touches and is counted there as a boundary word; its position is clipped
--     to the unit. A doubtful word is never lost by a cut;
--   * a unit spanning two ASR results (two FINAL segments of a call, joined by one space) is covered naturally: offsets
--     are in the coordinates of the whole committed turn text;
--   * the summary is written only when the map's text digest equals the unit's source_content_sha256 (the producer's own
--     digest of the turn content): a map of any other text is never applied;
--   * punctuation and spacing are part of the text, never words (the batch path keeps no punctuation; the call's FINAL
--     text keeps the provider's): only recognized words carry a confidence.
--
-- ORDER INDEPENDENCE. The summary is computed by whichever arrives second: the unit's commit (AFTER INSERT trigger on
-- conversation_units) when the map already exists, or the map's record when units already exist. Both take the person's
-- lock shared and then the turn's transaction-scoped advisory lock (key 'unit-hearing-turn:<turn>'), so neither can miss
-- the other and no wait cycle forms. The Voice Note
-- map writer also reads the note FOR SHARE, which the turn commit (server_commit_voice_note_turn_v1) locks FOR UPDATE.
-- The unit trigger never fails the unit's commit: units are EVIDENCE (0236), so any failure of this bookkeeping is
-- swallowed in its own subtransaction and the unit commits without a summary (readers then have none).
--
-- THE FENCES (annex §4). Hearing confidence is T-1 EVIDENCE (contract §1.1) - like the units themselves it is NOT refused
-- by a pause or a withdrawal (0236: "a paused person's turns still commit"). But it must never reintroduce what the
-- person deleted: a BEFORE INSERT trigger on both tables takes the person's lock SHARED and the consent head FOR SHARE
-- (0236's lock order: the person's advisory lock, then the head; a command takes them exclusively), and a row whose
-- conversation (SESSION) or unit (UNIT) is barred by a suppression mark is NOT RECORDED (the trigger answers NULL; the
-- evidence commit that carries it is never aborted). The READ fence: server_read_unit_hearing_v1 supplies nothing when
-- the person's knowledge is not usable (withdrawn; a pause stops new analysis only, as in 0236) and never a barred unit or conversation, at read time.
--
-- ACTIVATION MODES (§9.3). Recording is evidence and does not depend on a mode. USE does: the one reader answers only
-- when the person's INTERPRETATION responsibility (the attribution of talk, WP2.1) is SHADOW or ACTIVE. Under LEGACY (the
-- default) and HELD it answers nothing, so today's behaviour is unchanged byte for byte. No prompt, provider, reply, queue
-- order, permit or latency rule changes here.
--
-- DELETION. A summary is removed with its unit (ON DELETE CASCADE from conversation_units), a map with its turn or its
-- recording, and both with the account (ON DELETE CASCADE from users; registered ACCOUNT_CASCADE). Otherwise both are
-- append-only for every role: a delete is admitted only once the parent row is gone (the cascade) or inside the governed
-- account / personal erasure - which is also 0237's gate: cognition_private.erase_run_v1 opens 0130's Personal erasure
-- boundary for its own transaction, where cognition_private.account_erasure_v1() is true.
--   * A DELETED CONVERSATION (0237, OWNER_DELETION of kind SESSION). Hearing confidence exists only for voice units, and a
--     voice unit's turn always carries a voice source, so 0237 never erases such a conversation's evidence (the run ends
--     BLOCKED with the VOICE residue class; the units and turns stay, barred by the conversation's mark): nothing would
--     cascade. 0237's step 9 (the conversation's derived layers) therefore erases the conversation's summaries AND its
--     hearing maps explicitly, and its residue check counts one still standing (section 7b: two declared, counted edits of
--     the live erasure_step_v1 / erasure_remaining_v1, as 0238 made its own; 0237's and 0238's files are not touched). A
--     late map or summary is refused by the write fence (the conversation's mark stays). The 30-day CONSENT erasure keeps
--     them: like the units, turns and recordings it keeps (OD-1), hearing confidence is evidence of what was heard, not
--     something QANDEEL understood - and nothing reads it while the person's knowledge is not usable.
--   * A DELETED VOICE NOTE (§4.4; the owner's delete, server_delete_voice_recording_v1, is a state change and the recording
--     row persists until the account erasure): from the delete on, its words-free map is NO LONGER USABLE - the reader
--     never answers a unit whose turn came from a Voice Note recording that is DELETED / EXPIRED / DISCARDED (0234's
--     "stops being readable" set), no new summary is computed from its map, and a map is not recorded for it (NOT_FOUND).
--     The rows themselves (numbers and offsets only) stay until the account erasure or a conversation erasure.
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE HEARING MAP OF ONE HEARD TRANSCRIPT
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE cognition_private.heard_word_maps (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL,
    session_id uuid NOT NULL,
    source_kind text NOT NULL,
    recording_id uuid,
    turn_id uuid,
    text_sha256 bytea NOT NULL,
    text_length integer NOT NULL,
    threshold_high double precision NOT NULL,
    word_starts integer[] NOT NULL,
    word_ends integer[] NOT NULL,
    word_confidences double precision[] NOT NULL,
    word_high_impact boolean[] NOT NULL,
    recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    CONSTRAINT cognition_heard_word_maps_pk PRIMARY KEY (id),
    CONSTRAINT cognition_heard_word_maps_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE,
    CONSTRAINT cognition_heard_word_maps_recording_fk FOREIGN KEY (recording_id) REFERENCES voice_private.recordings (id) ON DELETE CASCADE,
    CONSTRAINT cognition_heard_word_maps_turn_fk FOREIGN KEY (turn_id) REFERENCES public.conversation_turns (id) ON DELETE CASCADE,
    CONSTRAINT cognition_heard_word_maps_recording_key UNIQUE (recording_id),
    CONSTRAINT cognition_heard_word_maps_turn_key UNIQUE (turn_id),
    CONSTRAINT cognition_heard_word_maps_kind_check CHECK (CASE source_kind
        WHEN 'VOICE_NOTE' THEN recording_id IS NOT NULL AND turn_id IS NULL
        WHEN 'LIVE_CALL_TURN' THEN turn_id IS NOT NULL AND recording_id IS NULL
        ELSE false END),
    CONSTRAINT cognition_heard_word_maps_digest_check CHECK (length(text_sha256) = 32),
    CONSTRAINT cognition_heard_word_maps_length_check CHECK (text_length BETWEEN 1 AND 20000),
    CONSTRAINT cognition_heard_word_maps_threshold_check CHECK (threshold_high >= 0.70 AND threshold_high <= 0.99),
    CONSTRAINT cognition_heard_word_maps_shape_check CHECK (
        cardinality(word_starts) BETWEEN 1 AND 10000
        AND cardinality(word_ends) = cardinality(word_starts)
        AND cardinality(word_confidences) = cardinality(word_starts)
        AND cardinality(word_high_impact) = cardinality(word_starts)
        AND array_position(word_starts, NULL) IS NULL AND array_position(word_ends, NULL) IS NULL
        AND array_position(word_high_impact, NULL) IS NULL)
);
CREATE INDEX cognition_heard_word_maps_user_idx ON cognition_private.heard_word_maps (user_id);

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. THE PER-UNIT SUMMARY
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE cognition_private.unit_hearing_confidences (
    unit_id uuid NOT NULL,
    user_id uuid NOT NULL,
    session_id uuid NOT NULL,
    source_turn_id uuid NOT NULL,
    source_modality text NOT NULL,
    rule_version text NOT NULL,
    threshold_high double precision NOT NULL,
    word_count integer NOT NULL,
    scored_word_count integer NOT NULL,
    min_confidence double precision,
    doubtful_count integer NOT NULL,
    high_impact_doubtful_count integer NOT NULL,
    boundary_word_count integer NOT NULL,
    doubtful_starts integer[] NOT NULL,
    doubtful_ends integer[] NOT NULL,
    doubtful_confidences double precision[] NOT NULL,
    doubtful_high_impact boolean[] NOT NULL,
    recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    CONSTRAINT cognition_unit_hearing_confidences_pk PRIMARY KEY (unit_id),
    CONSTRAINT cognition_unit_hearing_confidences_unit_fk FOREIGN KEY (unit_id) REFERENCES public.conversation_units (id) ON DELETE CASCADE,
    CONSTRAINT cognition_unit_hearing_confidences_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE,
    CONSTRAINT cognition_unit_hearing_confidences_modality_check CHECK (source_modality IN ('VOICE_NOTE', 'LIVE_CALL_SPEECH')),
    CONSTRAINT cognition_unit_hearing_confidences_rule_check CHECK (rule_version = 'UNIT_HEARING_V1'),
    CONSTRAINT cognition_unit_hearing_confidences_threshold_check CHECK (threshold_high >= 0.70 AND threshold_high <= 0.99),
    CONSTRAINT cognition_unit_hearing_confidences_counts_check CHECK (
        word_count >= 0 AND scored_word_count BETWEEN 0 AND word_count AND doubtful_count BETWEEN 0 AND word_count
        AND high_impact_doubtful_count BETWEEN 0 AND doubtful_count AND boundary_word_count BETWEEN 0 AND word_count
        AND (min_confidence IS NULL) = (scored_word_count = 0)
        AND (min_confidence IS NULL OR (min_confidence >= 0 AND min_confidence <= 1))),
    CONSTRAINT cognition_unit_hearing_confidences_positions_check CHECK (
        cardinality(doubtful_starts) = doubtful_count AND cardinality(doubtful_ends) = doubtful_count
        AND cardinality(doubtful_confidences) = doubtful_count AND cardinality(doubtful_high_impact) = doubtful_count
        AND array_position(doubtful_starts, NULL) IS NULL AND array_position(doubtful_ends, NULL) IS NULL
        AND array_position(doubtful_high_impact, NULL) IS NULL)
);
CREATE INDEX cognition_unit_hearing_confidences_user_idx ON cognition_private.unit_hearing_confidences (user_id);
CREATE INDEX cognition_unit_hearing_confidences_turn_idx ON cognition_private.unit_hearing_confidences (source_turn_id);

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. APPEND-ONLY: removed only with the parent (unit; turn or recording), the account, or by the governed erasure
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION cognition_private.guard_hearing_record_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_old jsonb;
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF cognition_private.account_erasure_v1() THEN RETURN OLD; END IF;
    v_old := to_jsonb(OLD);
    IF NOT EXISTS (SELECT 1 FROM public.users u WHERE u.id = (v_old ->> 'user_id')::uuid) THEN RETURN OLD; END IF;
    IF TG_TABLE_NAME = 'unit_hearing_confidences' THEN
      IF NOT EXISTS (SELECT 1 FROM public.conversation_units u WHERE u.id = (v_old ->> 'unit_id')::uuid) THEN RETURN OLD; END IF;
    ELSIF v_old ->> 'turn_id' IS NOT NULL THEN
      IF NOT EXISTS (SELECT 1 FROM public.conversation_turns t WHERE t.id = (v_old ->> 'turn_id')::uuid) THEN RETURN OLD; END IF;
    ELSIF NOT EXISTS (SELECT 1 FROM voice_private.recordings r WHERE r.id = (v_old ->> 'recording_id')::uuid) THEN
      RETURN OLD;
    END IF;
  END IF;
  RAISE EXCEPTION 'COGNITION_RECORD_IS_APPEND_ONLY' USING ERRCODE = '55000',
    DETAIL = 'Hearing confidence is evidence: it leaves only with its unit, its turn or recording, or the account.';
END$$;
CREATE TRIGGER cognition_heard_word_maps_append_only BEFORE UPDATE OR DELETE ON cognition_private.heard_word_maps
    FOR EACH ROW EXECUTE FUNCTION cognition_private.guard_hearing_record_v1();
CREATE TRIGGER cognition_unit_hearing_confidences_append_only BEFORE UPDATE OR DELETE ON cognition_private.unit_hearing_confidences
    FOR EACH ROW EXECUTE FUNCTION cognition_private.guard_hearing_record_v1();

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. THE WRITE FENCE (evidence form): the person's lock shared, then the head; a barred conversation / unit is not recorded
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION cognition_private.hearing_write_fence_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_row jsonb := to_jsonb(NEW);
BEGIN
  PERFORM pg_catalog.pg_advisory_xact_lock_shared(cognition_private.person_lock_key_v1(NEW.user_id));
  PERFORM 1 FROM cognition_private.consent_heads h WHERE h.user_id = NEW.user_id FOR SHARE;
  IF cognition_private.subject_barred_v1(NEW.user_id, 'SESSION', NEW.session_id) THEN RETURN NULL; END IF;
  IF v_row ? 'unit_id' AND cognition_private.subject_barred_v1(NEW.user_id, 'UNIT', (v_row ->> 'unit_id')::uuid) THEN RETURN NULL; END IF;
  RETURN NEW;
END$$;
CREATE TRIGGER cognition_heard_word_maps_hearing_fence BEFORE INSERT ON cognition_private.heard_word_maps
    FOR EACH ROW EXECUTE FUNCTION cognition_private.hearing_write_fence_v1();
CREATE TRIGGER cognition_unit_hearing_confidences_hearing_fence BEFORE INSERT ON cognition_private.unit_hearing_confidences
    FOR EACH ROW EXECUTE FUNCTION cognition_private.hearing_write_fence_v1();

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. THE SUMMARY, ITS TURN LOCK AND ITS MAP
-- ---------------------------------------------------------------------------------------------------------------------
-- The person's lock SHARED first, then the turn's: 0236's order (the person's lock before anything a command waits on), so
-- whoever holds a turn's lock already holds the person's, and no wait cycle can form with a command or another writer.
CREATE FUNCTION cognition_private.hearing_turn_lock_v1(p_user_id uuid, p_turn_id uuid) RETURNS void
LANGUAGE plpgsql VOLATILE SET search_path = '' AS $$
BEGIN
  PERFORM pg_catalog.pg_advisory_xact_lock_shared(cognition_private.person_lock_key_v1(p_user_id));
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('unit-hearing-turn:' || p_turn_id::text, 0));
END$$;

-- A Voice Note recording its owner deleted (or that expired / was discarded): 0234's "stops being readable" set. Its map is
-- no longer usable (§4.4), though the row stays until the account erasure.
CREATE FUNCTION cognition_private.heard_recording_gone_v1(p_recording_id uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM voice_private.recordings r
                  WHERE r.id = p_recording_id AND r.recording_state IN ('EXPIRED', 'DELETED', 'DISCARDED'))
$$;

-- The map of a USER voice turn: a call turn's own, or the map of the Voice Note recording the turn was committed from
-- (not once that recording is deleted).
CREATE FUNCTION cognition_private.heard_map_for_turn_v1(p_turn_id uuid) RETURNS cognition_private.heard_word_maps
LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE
  v_map cognition_private.heard_word_maps;
BEGIN
  SELECT * INTO v_map FROM cognition_private.heard_word_maps m WHERE m.turn_id = p_turn_id;
  IF FOUND THEN RETURN v_map; END IF;
  SELECT m.* INTO v_map FROM public.conversation_turn_voice_sources vs
    JOIN cognition_private.heard_word_maps m ON m.recording_id = vs.recording_id AND m.source_kind = 'VOICE_NOTE'
   WHERE vs.turn_id = p_turn_id AND vs.source_role = 'USER' AND vs.source_modality = 'VOICE_NOTE'
     AND NOT cognition_private.heard_recording_gone_v1(vs.recording_id);
  RETURN v_map;
END$$;

-- UNIT_HEARING_V1: one unit's summary from one map (the word → unit rule in the header). Returns the rows recorded (0/1).
CREATE FUNCTION cognition_private.summarise_unit_hearing_v1(p_unit public.conversation_units, p_map cognition_private.heard_word_maps)
RETURNS integer
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_n integer;
BEGIN
  IF p_unit.id IS NULL OR p_map.id IS NULL OR p_unit.source_role <> 'USER'
     OR p_unit.source_modality NOT IN ('VOICE_NOTE', 'LIVE_CALL_SPEECH')
     OR p_map.user_id <> p_unit.user_id OR p_map.text_sha256 <> p_unit.source_content_sha256 THEN
    RETURN 0;
  END IF;
  INSERT INTO cognition_private.unit_hearing_confidences (unit_id, user_id, session_id, source_turn_id, source_modality, rule_version,
      threshold_high, word_count, scored_word_count, min_confidence, doubtful_count, high_impact_doubtful_count, boundary_word_count,
      doubtful_starts, doubtful_ends, doubtful_confidences, doubtful_high_impact)
  SELECT p_unit.id, p_unit.user_id, p_unit.session_id, p_unit.source_turn_id, p_unit.source_modality, 'UNIT_HEARING_V1',
         p_map.threshold_high,
         count(*)::integer,
         count(w.c)::integer,
         min(w.c),
         count(*) FILTER (WHERE w.c IS NULL OR w.c < p_map.threshold_high)::integer,
         count(*) FILTER (WHERE (w.c IS NULL OR w.c < p_map.threshold_high) AND w.hi)::integer,
         count(*) FILTER (WHERE w.s < p_unit.source_span_start OR w.e > p_unit.source_span_end)::integer,
         coalesce(array_agg(greatest(w.s, p_unit.source_span_start) - p_unit.source_span_start ORDER BY w.i)
                  FILTER (WHERE w.c IS NULL OR w.c < p_map.threshold_high), '{}'::integer[]),
         coalesce(array_agg(least(w.e, p_unit.source_span_end) - p_unit.source_span_start ORDER BY w.i)
                  FILTER (WHERE w.c IS NULL OR w.c < p_map.threshold_high), '{}'::integer[]),
         coalesce(array_agg(w.c ORDER BY w.i) FILTER (WHERE w.c IS NULL OR w.c < p_map.threshold_high), '{}'::double precision[]),
         coalesce(array_agg(w.hi ORDER BY w.i) FILTER (WHERE w.c IS NULL OR w.c < p_map.threshold_high), '{}'::boolean[])
    FROM unnest(p_map.word_starts, p_map.word_ends, p_map.word_confidences, p_map.word_high_impact) WITH ORDINALITY AS w(s, e, c, hi, i)
   WHERE w.s < p_unit.source_span_end AND w.e > p_unit.source_span_start
  ON CONFLICT (unit_id) DO NOTHING;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN v_n;
END$$;

-- At the unit's commit (every producer: the exchange coordinators, the call halves, the owner fixtures): the summary when
-- the map is already there. Never fails the commit - units are evidence.
CREATE FUNCTION cognition_private.unit_hearing_on_commit_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  BEGIN
    PERFORM cognition_private.hearing_turn_lock_v1(NEW.user_id, NEW.source_turn_id);
    PERFORM cognition_private.summarise_unit_hearing_v1(NEW, cognition_private.heard_map_for_turn_v1(NEW.source_turn_id));
  EXCEPTION WHEN OTHERS THEN
    -- Bookkeeping only: the unit commits without a summary (its readers then have none).
    NULL;
  END;
  RETURN NULL;
END$$;
CREATE TRIGGER conversation_units_unit_hearing_confidence AFTER INSERT ON public.conversation_units
    FOR EACH ROW WHEN (NEW.source_role = 'USER' AND NEW.source_modality IN ('VOICE_NOTE', 'LIVE_CALL_SPEECH'))
    EXECUTE FUNCTION cognition_private.unit_hearing_on_commit_v1();

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. THE MAP'S RECORD (service_role): validated, bound to its text, idempotent; then the units already committed
-- ---------------------------------------------------------------------------------------------------------------------
-- p_source_kind VOICE_NOTE: p_source_id is the recording; the note must hold this transcript (its digest) — a note whose
--   consent was withdrawn, or that kept no text, has none and nothing is recorded.
-- p_source_kind LIVE_CALL_TURN: p_source_id is the committed USER call turn (a LIVE_CALL_SPEECH voice source); its content
--   must be this text.
-- p_map: {"textSha256": hex, "textLength": n, "thresholdHigh": x, "starts": [...], "ends": [...], "confidences": [x|null],
--         "highImpact": [bool]} — code points, half-open, ascending and non-overlapping, inside the text.
-- RECORDED | ALREADY_RECORDED | CONFLICT (another map holds that source; the first stands) | NOT_FOUND | TEXT_MISMATCH |
-- DISCARDED_SUPPRESSED (the conversation is barred).
CREATE FUNCTION public.server_record_heard_word_map_v1(p_user_id uuid, p_source_kind text, p_source_id uuid, p_map jsonb)
RETURNS TABLE (outcome text, units_summarised integer)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_digest bytea;
  v_length integer;
  v_threshold double precision;
  v_starts integer[];
  v_ends integer[];
  v_conf double precision[];
  v_hi boolean[];
  v_n integer;
  v_session uuid;
  v_turn uuid;
  v_text_digest text;
  v_text_length integer;
  v_existing cognition_private.heard_word_maps;
  v_map cognition_private.heard_word_maps;
  v_unit public.conversation_units;
  v_done integer := 0;
BEGIN
  IF p_user_id IS NULL OR p_source_id IS NULL OR p_source_kind IS NULL OR p_source_kind NOT IN ('VOICE_NOTE', 'LIVE_CALL_TURN')
     OR p_map IS NULL OR jsonb_typeof(p_map) <> 'object'
     OR EXISTS (SELECT 1 FROM jsonb_object_keys(p_map) k WHERE k NOT IN ('textSha256', 'textLength', 'thresholdHigh', 'starts', 'ends',
                                                                         'confidences', 'highImpact'))
     OR coalesce(p_map ->> 'textSha256', '') !~ '^[0-9a-f]{64}$'
     OR jsonb_typeof(p_map -> 'textLength') IS DISTINCT FROM 'number' OR jsonb_typeof(p_map -> 'thresholdHigh') IS DISTINCT FROM 'number'
     OR jsonb_typeof(p_map -> 'starts') IS DISTINCT FROM 'array' OR jsonb_typeof(p_map -> 'ends') IS DISTINCT FROM 'array'
     OR jsonb_typeof(p_map -> 'confidences') IS DISTINCT FROM 'array' OR jsonb_typeof(p_map -> 'highImpact') IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  v_n := jsonb_array_length(p_map -> 'starts');
  IF v_n < 1 OR v_n > 10000 OR jsonb_array_length(p_map -> 'ends') <> v_n OR jsonb_array_length(p_map -> 'confidences') <> v_n
     OR jsonb_array_length(p_map -> 'highImpact') <> v_n
     OR EXISTS (SELECT 1 FROM jsonb_array_elements(p_map -> 'starts') x WHERE jsonb_typeof(x) <> 'number' OR (x #>> '{}')::numeric <> trunc((x #>> '{}')::numeric))
     OR EXISTS (SELECT 1 FROM jsonb_array_elements(p_map -> 'ends') x WHERE jsonb_typeof(x) <> 'number' OR (x #>> '{}')::numeric <> trunc((x #>> '{}')::numeric))
     OR EXISTS (SELECT 1 FROM jsonb_array_elements(p_map -> 'confidences') x WHERE jsonb_typeof(x) NOT IN ('number', 'null')
                   OR (jsonb_typeof(x) = 'number' AND ((x #>> '{}')::numeric < 0 OR (x #>> '{}')::numeric > 1)))
     OR EXISTS (SELECT 1 FROM jsonb_array_elements(p_map -> 'highImpact') x WHERE jsonb_typeof(x) <> 'boolean')
     OR (p_map ->> 'textLength')::numeric <> trunc((p_map ->> 'textLength')::numeric) THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  v_digest := decode(p_map ->> 'textSha256', 'hex');
  v_length := (p_map ->> 'textLength')::integer;
  v_threshold := (p_map ->> 'thresholdHigh')::double precision;
  SELECT array_agg((x #>> '{}')::integer ORDER BY o) INTO v_starts FROM jsonb_array_elements(p_map -> 'starts') WITH ORDINALITY AS t(x, o);
  SELECT array_agg((x #>> '{}')::integer ORDER BY o) INTO v_ends FROM jsonb_array_elements(p_map -> 'ends') WITH ORDINALITY AS t(x, o);
  SELECT array_agg(CASE WHEN jsonb_typeof(x) = 'null' THEN NULL ELSE (x #>> '{}')::double precision END ORDER BY o) INTO v_conf
    FROM jsonb_array_elements(p_map -> 'confidences') WITH ORDINALITY AS t(x, o);
  SELECT array_agg((x #>> '{}')::boolean ORDER BY o) INTO v_hi FROM jsonb_array_elements(p_map -> 'highImpact') WITH ORDINALITY AS t(x, o);
  IF v_length < 1 OR v_length > 20000 OR v_threshold < 0.70 OR v_threshold > 0.99
     OR EXISTS (SELECT 1 FROM generate_subscripts(v_starts, 1) i
                 WHERE v_starts[i] < 0 OR v_ends[i] <= v_starts[i] OR v_ends[i] > v_length
                    OR (i > 1 AND v_starts[i] < v_ends[i - 1])) THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;

  IF p_source_kind = 'VOICE_NOTE' THEN
    -- FOR SHARE: the turn commit locks the note FOR UPDATE, so a turn is committed either before (seen here) or after.
    SELECT n.session_id, n.committed_turn_id, n.transcript_sha256, length(coalesce(n.transcript_text, t.content))
      INTO v_session, v_turn, v_text_digest, v_text_length
      FROM voice_private.note_transcriptions n
      LEFT JOIN public.conversation_turns t ON t.id = n.committed_turn_id
     WHERE n.recording_id = p_source_id AND n.user_id = p_user_id
       AND n.state IN ('DELETION_PENDING', 'READY', 'COMMITTED')
       AND NOT cognition_private.heard_recording_gone_v1(n.recording_id)
       FOR SHARE OF n;
    IF NOT FOUND THEN RETURN QUERY SELECT 'NOT_FOUND'::text, 0; RETURN; END IF;
    IF v_text_digest IS DISTINCT FROM (p_map ->> 'textSha256') OR v_text_length IS DISTINCT FROM v_length THEN
      RETURN QUERY SELECT 'TEXT_MISMATCH'::text, 0; RETURN;
    END IF;
  ELSE
    SELECT t.session_id, t.id, encode(sha256(convert_to(t.content, 'UTF8')), 'hex'), length(t.content)
      INTO v_session, v_turn, v_text_digest, v_text_length
      FROM public.conversation_turns t
      JOIN public.conversation_turn_voice_sources vs ON vs.turn_id = t.id AND vs.source_role = 'USER' AND vs.source_modality = 'LIVE_CALL_SPEECH'
     WHERE t.id = p_source_id AND t.user_id = p_user_id AND t.role = 'USER';
    IF NOT FOUND THEN RETURN QUERY SELECT 'NOT_FOUND'::text, 0; RETURN; END IF;
    IF v_text_digest IS DISTINCT FROM (p_map ->> 'textSha256') OR v_text_length IS DISTINCT FROM v_length THEN
      RETURN QUERY SELECT 'TEXT_MISMATCH'::text, 0; RETURN;
    END IF;
  END IF;

  -- The turn's lock BEFORE the map exists for any reader: a unit committing now either finished (its units are read below)
  -- or waits for this transaction (and then finds the map).
  IF v_turn IS NOT NULL THEN PERFORM cognition_private.hearing_turn_lock_v1(p_user_id, v_turn); END IF;

  SELECT * INTO v_existing FROM cognition_private.heard_word_maps m
   WHERE (p_source_kind = 'VOICE_NOTE' AND m.recording_id = p_source_id) OR (p_source_kind = 'LIVE_CALL_TURN' AND m.turn_id = p_source_id);
  IF FOUND THEN
    IF v_existing.user_id = p_user_id AND v_existing.text_sha256 = v_digest AND v_existing.threshold_high = v_threshold
       AND v_existing.word_starts = v_starts AND v_existing.word_ends = v_ends
       AND v_existing.word_confidences IS NOT DISTINCT FROM v_conf AND v_existing.word_high_impact = v_hi THEN
      RETURN QUERY SELECT 'ALREADY_RECORDED'::text, 0; RETURN;
    END IF;
    RETURN QUERY SELECT 'CONFLICT'::text, 0; RETURN;
  END IF;

  INSERT INTO cognition_private.heard_word_maps (user_id, session_id, source_kind, recording_id, turn_id, text_sha256, text_length, threshold_high,
      word_starts, word_ends, word_confidences, word_high_impact)
  VALUES (p_user_id, v_session, p_source_kind, CASE WHEN p_source_kind = 'VOICE_NOTE' THEN p_source_id END,
          CASE WHEN p_source_kind = 'LIVE_CALL_TURN' THEN p_source_id END, v_digest, v_length, v_threshold, v_starts, v_ends, v_conf, v_hi)
  ON CONFLICT DO NOTHING
  RETURNING * INTO v_map;
  IF v_map.id IS NULL THEN
    -- The fence did not record it (a barred conversation), or a concurrent identical record won the race.
    IF EXISTS (SELECT 1 FROM cognition_private.heard_word_maps m WHERE m.recording_id = p_source_id OR m.turn_id = p_source_id) THEN
      RETURN QUERY SELECT 'CONFLICT'::text, 0; RETURN;
    END IF;
    RETURN QUERY SELECT 'DISCARDED_SUPPRESSED'::text, 0; RETURN;
  END IF;

  IF v_turn IS NOT NULL THEN
    FOR v_unit IN SELECT u.* FROM public.conversation_units u
                   WHERE u.source_turn_id = v_turn AND u.source_role = 'USER' AND u.source_modality IN ('VOICE_NOTE', 'LIVE_CALL_SPEECH')
                     AND NOT EXISTS (SELECT 1 FROM cognition_private.unit_hearing_confidences h WHERE h.unit_id = u.id)
                   ORDER BY u.ordinal_within_turn LOOP
      v_done := v_done + cognition_private.summarise_unit_hearing_v1(v_unit, v_map);
    END LOOP;
  END IF;
  RETURN QUERY SELECT 'RECORDED'::text, v_done;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 7. THE ONE READER (service_role): use under SHADOW / ACTIVE attribution only; the read fence at read time
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.server_read_unit_hearing_v1(p_user_id uuid, p_unit_ids uuid[])
RETURNS TABLE (unit_id uuid, session_id uuid, source_turn_id uuid, source_modality text, rule_version text, threshold_high double precision,
               word_count integer, scored_word_count integer, min_confidence double precision, doubtful_count integer,
               high_impact_doubtful_count integer, boundary_word_count integer, doubtful_starts integer[], doubtful_ends integer[],
               doubtful_confidences double precision[], doubtful_high_impact boolean[], interpretation_mode text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_mode text;
BEGIN
  IF p_user_id IS NULL OR p_unit_ids IS NULL OR cardinality(p_unit_ids) > 2000 THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT m.mode INTO v_mode FROM public.server_activation_mode_v1(p_user_id, 'INTERPRETATION') m;
  -- LEGACY (the default) and HELD: no reader of the present architecture uses hearing confidence (today's behaviour).
  IF v_mode NOT IN ('SHADOW', 'ACTIVE') THEN RETURN; END IF;
  IF NOT cognition_private.knowledge_usable_for_v1(p_user_id) THEN RETURN; END IF;
  RETURN QUERY
    SELECT h.unit_id, h.session_id, h.source_turn_id, h.source_modality, h.rule_version, h.threshold_high, h.word_count, h.scored_word_count,
           h.min_confidence, h.doubtful_count, h.high_impact_doubtful_count, h.boundary_word_count, h.doubtful_starts, h.doubtful_ends,
           h.doubtful_confidences, h.doubtful_high_impact, v_mode
      FROM cognition_private.unit_hearing_confidences h
     WHERE h.user_id = p_user_id AND h.unit_id = ANY (p_unit_ids)
       AND NOT cognition_private.subject_barred_v1(p_user_id, 'UNIT', h.unit_id)
       AND NOT cognition_private.subject_barred_v1(p_user_id, 'SESSION', h.session_id)
       -- §4.4: a Voice Note its owner deleted keeps no usable hearing confidence (the row may persist until account erasure).
       AND NOT EXISTS (SELECT 1 FROM public.conversation_turn_voice_sources vs
                        WHERE vs.turn_id = h.source_turn_id AND vs.source_modality = 'VOICE_NOTE'
                          AND cognition_private.heard_recording_gone_v1(vs.recording_id))
     ORDER BY h.unit_id;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 7b. COEXISTENCE WITH 0237 (a deleted conversation's hearing confidence is erased with its derived layers)
-- ---------------------------------------------------------------------------------------------------------------------
-- The conversations whose hearing confidence a run erases: the deleted conversation of an OWNER_DELETION of kind SESSION
-- (never the 30-day consent erasure, which keeps evidence; see DELETION in the header).
CREATE FUNCTION cognition_private.erasure_hearing_sessions_v1(p_run uuid) RETURNS uuid[]
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT coalesce(array_agg(s.id ORDER BY s.id), '{}'::uuid[])
    FROM cognition_private.erasure_run_subjects s JOIN cognition_private.erasure_runs r ON r.id = s.run_id
   WHERE s.run_id = p_run AND s.kind = 'SESSION_LAYERS' AND r.origin = 'OWNER_DELETION' AND r.subject_kind = 'SESSION'
$$;

CREATE FUNCTION pg_temp.isr01_0239_edit(p_function regprocedure, p_edits jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.pg_get_functiondef(p_function);
  v_edit jsonb;
  v_found integer;
BEGIN
  FOR v_edit IN SELECT e FROM jsonb_array_elements(p_edits) e LOOP
    v_found := (length(v_def) - length(replace(v_def, v_edit ->> 'from', ''))) / length(v_edit ->> 'from');
    IF v_found <> (v_edit ->> 'count')::integer THEN
      RAISE EXCEPTION 'ISR-01 0239: % carries % occurrence(s) of a declared edit, expected %', p_function, v_found, v_edit ->> 'count';
    END IF;
    v_def := replace(v_def, v_edit ->> 'from', v_edit ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

-- 7b-1. erasure_step_v1, step 9 (the conversation's derived layers): its summaries and its hearing maps, inside the gate.
SELECT pg_temp.isr01_0239_edit('cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$    -- The live call's provisional attention (the voice module's derived layer; the recording is the voice module's).$e$,
    'to', $e$    -- ISR-01 (0239): a deleted conversation's hearing confidence - its per-unit summaries and its hearing maps.
    n := n + cognition_private.erase_where_v1('cognition_private.unit_hearing_confidences',
               format('session_id = ANY (%L::uuid[])', cognition_private.erasure_hearing_sessions_v1(r)))
           + cognition_private.erase_where_v1('cognition_private.heard_word_maps',
               format('session_id = ANY (%L::uuid[])', cognition_private.erasure_hearing_sessions_v1(r)));
    -- The live call's provisional attention (the voice module's derived layer; the recording is the voice module's).$e$)));

-- 7b-2. erasure_remaining_v1: a summary or a map of the deleted conversation still standing is residue.
SELECT pg_temp.isr01_0239_edit('cognition_private.erasure_remaining_v1(cognition_private.erasure_runs)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$      OR EXISTS (SELECT 1 FROM cognition_private.erasure_evidence_items_v1(p_run.id))$e$,
    'to', $e$      OR EXISTS (SELECT 1 FROM cognition_private.erasure_evidence_items_v1(p_run.id))
      OR EXISTS (SELECT 1 FROM cognition_private.unit_hearing_confidences x
                  WHERE x.session_id = ANY (cognition_private.erasure_hearing_sessions_v1(p_run.id)))
      OR EXISTS (SELECT 1 FROM cognition_private.heard_word_maps x
                  WHERE x.session_id = ANY (cognition_private.erasure_hearing_sessions_v1(p_run.id)))$e$)));
DROP FUNCTION pg_temp.isr01_0239_edit(regprocedure, jsonb);

-- ---------------------------------------------------------------------------------------------------------------------
-- 8. PRIVILEGES AND ERASURE COVERAGE
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  rel text;
  fn text;
BEGIN
  FOREACH rel IN ARRAY ARRAY['heard_word_maps', 'unit_hearing_confidences'] LOOP
    EXECUTE format('ALTER TABLE cognition_private.%I ENABLE ROW LEVEL SECURITY', rel);
    EXECUTE format('REVOKE ALL ON cognition_private.%I FROM PUBLIC', rel);
  END LOOP;
  FOR fn IN SELECT p.oid::regprocedure::text FROM pg_proc p WHERE p.pronamespace = 'cognition_private'::regnamespace LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
  END LOOP;
  FOREACH fn IN ARRAY ARRAY['public.server_record_heard_word_map_v1(uuid,text,uuid,jsonb)', 'public.server_read_unit_hearing_v1(uuid,uuid[])'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', fn);
    END IF;
  END LOOP;
END$$;

INSERT INTO account_erasure_private.coverage_registry (relation, coverage) VALUES
    ('cognition_private.heard_word_maps', 'ACCOUNT_CASCADE'),
    ('cognition_private.unit_hearing_confidences', 'ACCOUNT_CASCADE');

-- ---------------------------------------------------------------------------------------------------------------------
-- 9. DEPLOY GUARD
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class c WHERE c.relnamespace = 'cognition_private'::regnamespace AND c.relkind = 'r'
              AND (NOT c.relrowsecurity OR pg_get_userbyid(c.relowner) <> 'postgres')) THEN
    RAISE EXCEPTION 'ISR-01 0239: a cognition table is not default-deny';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_class c
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND c.relnamespace = 'cognition_private'::regnamespace
                AND c.relkind = 'r' AND has_table_privilege(r.rolname, c.oid, 'SELECT,INSERT,UPDATE,DELETE')) THEN
    RAISE EXCEPTION 'ISR-01 0239: an application role holds a direct privilege on a cognition table';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_proc p
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND p.pronamespace = 'cognition_private'::regnamespace
                AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR-01 0239: an application role executes a cognition_private internal';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_constraint c WHERE c.contype = 'f' AND c.confrelid = 'public.users'::regclass
               AND c.conrelid::regclass::text NOT IN (SELECT g.relation FROM account_erasure_private.coverage_registry g)) THEN
    RAISE EXCEPTION 'ISR-01 0239: a relation referencing the account is unregistered';
  END IF;
  IF (SELECT count(*) FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgenabled = 'O'
        AND t.tgfoid = 'cognition_private.hearing_write_fence_v1()'::regprocedure) <> 2
     OR (SELECT count(*) FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgenabled = 'O'
           AND t.tgrelid = 'public.conversation_units'::regclass
           AND t.tgfoid = 'cognition_private.unit_hearing_on_commit_v1()'::regprocedure) <> 1 THEN
    RAISE EXCEPTION 'ISR-01 0239: the hearing fence or the unit commit trigger is not installed';
  END IF;
  IF NOT (SELECT bool_and(p.prosrc LIKE '%cognition_private.erasure_hearing_sessions_v1(%'
                      AND p.prosrc LIKE '%cognition_private.erasure_evidence_items_v1(%') FROM pg_proc p
           WHERE p.oid IN ('cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)'::regprocedure,
                           'cognition_private.erasure_remaining_v1(cognition_private.erasure_runs)'::regprocedure)) THEN
    RAISE EXCEPTION 'ISR-01 0239: the 0237 erasure does not cover hearing confidence (or lost 0238''s edits)';
  END IF;
END$$;
