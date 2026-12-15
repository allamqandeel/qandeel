-- =====================================================================================================================
-- 0240 — INTEL-SEMANTIC-REVIEW-01 (ISR-01), ARC 1 stage 1, WP1.2: CONVERSATION EPISODES (derived records, no content).
--
-- Authority: the ISR-01 Phase C implementation contract v1 — PO-14 ("A call is a natural episode. Successive written
-- messages and voice messages use a dynamic, tunable and verifiable definition. The end of an episode is never a condition
-- for forming or showing knowledge"), CA-12 (the binding text: "a derived record on the knowledge side. A call is one
-- episode. A run of written and voice messages is one episode until a silence after which a person would say the
-- conversation was resumed rather than continued; the silence is a configured, tunable value (initial value set from the
-- reference set and verified), not a contract number ... Sessions, their states and New Chat are unchanged"), §1.1 T-1
-- (episodes are listed with the EVIDENCE: "Never altered. Removed only by a governed deletion"), §4.4 row 2 (deleting a
-- conversation deletes "its episodes"), §6 WP1.2 ("Derived episode records; calls = episodes; written / voice runs by
-- tunable silence; past episodes derived deterministically"), §9.2 ("Sessions: unchanged; past episodes derived
-- deterministically from call boundaries and gaps"), §9.3 (activation modes); and the approval annex v1 §4 (the fences).
--
-- WHAT IS STORED (ids, counts, instants and the rule's settings only; never a word of the conversation):
--   cognition_private.conversation_episodes   one row per episode of one conversation (Session): its kind, its anchor
--     (the call, or the turn that opened the run), its ordinal in the conversation, its first / last turn ids, its turn
--     counts, its start, its last activity, its BOUNDARY (the instant it ends absent further evidence, and why), the
--     silence it was derived with and the rule version.
--   cognition_private.episode_policy           the ONE tunable setting: the silence (CA-12: configuration, not a contract
--     number), held in the database so that it changes without a deployment (§9.3's configuration model).
--
-- THE RULE EPISODE_V1 (cognition_private.derive_episodes_v1: a pure function of the conversation's evidence and the
-- silence; nothing else is read - no clock, no consent state, no mode):
--   1. A CALL IS ONE EPISODE (PO-14, CA-12): every call of the conversation that connected (started_at) or carries a turn
--      is exactly one episode holding all of its turns (public.conversation_call_turns). It starts at the earlier of its
--      start and its first turn and ends at its end (or its last turn, if later); while the call is not ENDED it has no
--      boundary (open). A call that never connected and carries no turn was not a conversation and is no episode.
--   2. WRITTEN AND VOICE MESSAGES FORM RUNS (CA-12): the conversation's other turns - written messages, Voice Notes, the
--      replies - ordered by their commit instant (created_at, then id) form runs. A turn OPENS a new run when
--        a. it is the conversation's first, or the first after a call (§9.2: episodes are derived "from call boundaries
--           and gaps": a call always ends the run before it and the next message begins a new one); or
--        b. the silence since the previous turn is AT LEAST the configured silence (gap >= silence; a gap shorter by any
--           amount continues the run) - unless the turn is a REPLY (source_turn_id set): a reply belongs with what it
--           answers, however long it took.
--      Written messages and Voice Notes are treated alike: an interleaving of the two is one run (counted separately).
--   3. A run's BOUNDARY is its last activity + the silence (SILENCE), or the start of a call that begins before that
--      instant (CALL_STARTED). Every boundary is a function of the evidence and the silence: re-derivation on the same
--      evidence yields the same episodes (ids, ordinals, counts, instants), and a closed episode never changes again.
--   4. Episodes are per conversation (Session): §4.4 deletes a conversation's episodes with it, and CA-12 leaves Sessions,
--      their states and New Chat unchanged - a New Chat is a new conversation and so a new episode.
--   THE END OF AN EPISODE IS NEVER A CONDITION FOR FORMING OR SHOWING KNOWLEDGE (PO-14, CA-12, FIX-01). Nothing in the
--   present architecture reads this table; no trigger is installed on any evidence or knowledge table; no turn, unit, call
--   or knowledge writer waits on an episode, its derivation or its boundary. An open episode is readable like a closed
--   one (is_open). Episodes only BOUND the episode consolidation, the digest and "last time" (ARC 1 stage 2, WP2.2).
--
-- THE SILENCE. The contract gives no number (CA-12: "initial value set from the reference set and verified"). The
--   initial value is a CONSERVATIVE 30 MINUTES (1 800 000 ms) - the length after which a written exchange is commonly
--   taken to have been resumed rather than continued, and the same window the product already uses for "recent
--   discussion" (hypothesis DISCUSSION_FOCUS_WINDOW_MS) - pending its setting from the reference set (FLAGGED FOR THE
--   PRODUCT OWNER). Tunable between 1 minute and 24 hours by the operator act
--   cognition_private.operator_set_episode_silence_v1(ms, reason); every episode records the silence it was derived with,
--   and the next derivation of a conversation replaces rows derived with another silence (verifiable).
--
-- OFF THE HOT PATH. No trigger derives episodes: the turn commit, the call, the reply, the units and the live call's
--   queue, permits and latency are untouched. Episodes are derived on demand - by server_derive_conversation_episodes_v1
--   (any conversation, past ones included: §9.2 "past episodes derived deterministically") and by the reader before it
--   answers - always in the caller's own background transaction.
--
-- THE FENCES (annex §4) — EVIDENCE FORM, as 0239's hearing confidence: contract §1.1 lists episodes with the T-1
--   EVIDENCE (turns, units, hearing confidence, commit instants, episodes), and CA-12 makes them a derived record that adds
--   no content. Like the units (0236: "a paused person's turns still commit") they are NOT refused by a pause or a
--   withdrawal, and the 30-day CONSENT erasure keeps them as it keeps the conversations' evidence (0237, OD-1). But they
--   never outlive or reintroduce a DELETED conversation: a BEFORE INSERT trigger takes the person's lock SHARED and the
--   consent head FOR SHARE (0236's lock order) and an episode of a conversation barred by a suppression mark (SESSION) is
--   NOT RECORDED; the derivation answers DISCARDED_SUPPRESSED. The READ fence (server_read_conversation_episodes_v1): at
--   read time nothing while the person's knowledge is not usable (withdrawn; a pause stops new analysis only, 0236) and
--   never a barred conversation's.
--
-- ACTIVATION MODES (§9.3). Episodes bound the EPISODE CONSOLIDATION (CA-12; WP2.2), so the one reader answers only when
--   the person's CONSOLIDATION responsibility is SHADOW or ACTIVE; under LEGACY (the default) and HELD it answers nothing
--   and derives nothing, so today's behaviour is unchanged. No prompt, provider, reply, queue order, permit or latency
--   rule changes here.
--
-- DELETION. Episodes are derived and REPLACED by derivation only: an UPDATE is refused to every role; a DELETE is admitted
--   only to the derivation's own transaction, once the parent row is gone (the conversation, the call, a turn, the
--   account: ON DELETE CASCADE), or inside the governed account / personal erasure (cognition_private.account_erasure_v1(),
--   which 0237's gate opens). With 0237: a DELETED CONVERSATION (OWNER_DELETION of kind SESSION) loses its episodes in
--   0237's step 9 inside its gate, and its residue check counts one still standing (section 7: two declared, counted
--   edits of the live erasure_step_v1 / erasure_remaining_v1, as 0238 and 0239 made theirs; 0237's, 0238's and 0239's
--   files are not touched). This matters for a voice conversation, whose evidence 0237 leaves to the voice module (BLOCKED,
--   nothing cascades); a written one's would also leave by cascade with its session row (step 10). A late derivation is
--   refused by the write fence (the conversation's mark stays). The account erasure removes every episode (ON DELETE
--   CASCADE from users and from the conversation; registered ACCOUNT_CASCADE).
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE TUNABLE SILENCE (one row)
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE cognition_private.episode_policy (
    singleton boolean NOT NULL DEFAULT true,
    rule_version text NOT NULL,
    silence_ms integer NOT NULL,
    reason text NOT NULL,
    changed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    CONSTRAINT cognition_episode_policy_pk PRIMARY KEY (singleton),
    CONSTRAINT cognition_episode_policy_singleton_check CHECK (singleton),
    CONSTRAINT cognition_episode_policy_rule_check CHECK (rule_version = 'EPISODE_V1'),
    CONSTRAINT cognition_episode_policy_silence_check CHECK (silence_ms BETWEEN 60000 AND 86400000),
    CONSTRAINT cognition_episode_policy_reason_check CHECK (reason ~ '^[A-Z][A-Z0-9_]{2,63}$')
);
-- The initial, conservative value (header: THE SILENCE) - to be set from the reference set and verified (CA-12).
INSERT INTO cognition_private.episode_policy (singleton, rule_version, silence_ms, reason)
VALUES (true, 'EPISODE_V1', 1800000, 'INITIAL_CONSERVATIVE_DEFAULT');

CREATE FUNCTION cognition_private.guard_episode_policy_v1() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'COGNITION_EPISODE_POLICY_IS_ONE_ROW' USING ERRCODE = '55000',
    DETAIL = 'The episode silence is changed by cognition_private.operator_set_episode_silence_v1, never removed or added.';
END$$;
CREATE TRIGGER cognition_episode_policy_one_row BEFORE INSERT OR DELETE ON cognition_private.episode_policy
    FOR EACH ROW EXECUTE FUNCTION cognition_private.guard_episode_policy_v1();

-- Operator act (psql as the owner): tune the silence. Episodes already derived keep the silence they record until their
-- conversation is derived again.
CREATE FUNCTION cognition_private.operator_set_episode_silence_v1(p_silence_ms integer, p_reason text)
RETURNS TABLE (outcome text, silence_ms integer)
LANGUAGE plpgsql VOLATILE SET search_path = '' AS $$
BEGIN
  IF p_silence_ms IS NULL OR p_silence_ms NOT BETWEEN 60000 AND 86400000 OR p_reason IS NULL OR p_reason !~ '^[A-Z][A-Z0-9_]{2,63}$' THEN
    RAISE EXCEPTION 'COGNITION_EPISODE_SILENCE_INVALID' USING ERRCODE = '22023',
      DETAIL = 'The silence is between 60000 and 86400000 ms; the reason is an upper-case code.';
  END IF;
  UPDATE cognition_private.episode_policy p SET silence_ms = p_silence_ms, reason = p_reason, changed_at = clock_timestamp()
   WHERE p.singleton;
  RETURN QUERY SELECT 'CHANGED'::text, p_silence_ms;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. THE EPISODES
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE cognition_private.conversation_episodes (
    id uuid NOT NULL,
    user_id uuid NOT NULL,
    session_id uuid NOT NULL,
    episode_kind text NOT NULL,
    call_id uuid,
    ordinal integer NOT NULL,
    first_turn_id uuid,
    last_turn_id uuid,
    turn_count integer NOT NULL,
    user_turn_count integer NOT NULL,
    written_count integer NOT NULL,
    voice_note_count integer NOT NULL,
    started_at timestamptz NOT NULL,
    last_activity_at timestamptz NOT NULL,
    boundary_at timestamptz,
    boundary_kind text,
    silence_ms integer NOT NULL,
    rule_version text NOT NULL,
    derived_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    CONSTRAINT cognition_conversation_episodes_pk PRIMARY KEY (id),
    CONSTRAINT cognition_conversation_episodes_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE,
    CONSTRAINT cognition_conversation_episodes_session_fk FOREIGN KEY (session_id, user_id)
        REFERENCES public.conversation_sessions (id, user_id) ON DELETE CASCADE,
    CONSTRAINT cognition_conversation_episodes_call_fk FOREIGN KEY (call_id) REFERENCES voice_private.calls (id) ON DELETE CASCADE,
    CONSTRAINT cognition_conversation_episodes_first_turn_fk FOREIGN KEY (first_turn_id) REFERENCES public.conversation_turns (id) ON DELETE CASCADE,
    CONSTRAINT cognition_conversation_episodes_last_turn_fk FOREIGN KEY (last_turn_id) REFERENCES public.conversation_turns (id) ON DELETE CASCADE,
    CONSTRAINT cognition_conversation_episodes_ordinal_key UNIQUE (session_id, ordinal),
    CONSTRAINT cognition_conversation_episodes_kind_check CHECK (CASE episode_kind
        WHEN 'CALL' THEN call_id = id AND written_count = 0 AND voice_note_count = 0
            AND (first_turn_id IS NULL) = (turn_count = 0) AND (last_turn_id IS NULL) = (turn_count = 0)
            AND (boundary_kind IS NULL OR boundary_kind = 'CALL_ENDED')
        WHEN 'MESSAGE_RUN' THEN call_id IS NULL AND first_turn_id = id AND last_turn_id IS NOT NULL AND turn_count >= 1
            AND written_count + voice_note_count = user_turn_count AND boundary_kind IN ('SILENCE', 'CALL_STARTED')
        ELSE false END),
    CONSTRAINT cognition_conversation_episodes_counts_check CHECK (
        ordinal >= 1 AND turn_count >= 0 AND user_turn_count BETWEEN 0 AND turn_count AND written_count >= 0 AND voice_note_count >= 0),
    CONSTRAINT cognition_conversation_episodes_time_check CHECK (
        last_activity_at >= started_at AND (boundary_at IS NULL) = (boundary_kind IS NULL)
        AND (boundary_at IS NULL OR boundary_at >= last_activity_at)),
    CONSTRAINT cognition_conversation_episodes_rule_check CHECK (rule_version = 'EPISODE_V1' AND silence_ms BETWEEN 60000 AND 86400000)
);
CREATE INDEX cognition_conversation_episodes_user_idx ON cognition_private.conversation_episodes (user_id, started_at);
CREATE INDEX cognition_conversation_episodes_call_idx ON cognition_private.conversation_episodes (call_id) WHERE call_id IS NOT NULL;
CREATE INDEX cognition_conversation_episodes_first_turn_idx ON cognition_private.conversation_episodes (first_turn_id);
CREATE INDEX cognition_conversation_episodes_last_turn_idx ON cognition_private.conversation_episodes (last_turn_id);

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. DERIVED, NEVER EDITED: replaced only by derivation; removed with a parent, the account, or by the governed erasure
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION cognition_private.guard_episode_record_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF cognition_private.account_erasure_v1() THEN RETURN OLD; END IF;
    IF pg_catalog.current_setting('cognition.episode_derivation', true) = pg_catalog.txid_current()::text THEN RETURN OLD; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.users u WHERE u.id = OLD.user_id)
       OR NOT EXISTS (SELECT 1 FROM public.conversation_sessions s WHERE s.id = OLD.session_id)
       OR (OLD.call_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM voice_private.calls c WHERE c.id = OLD.call_id))
       OR (OLD.first_turn_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.conversation_turns t WHERE t.id = OLD.first_turn_id))
       OR (OLD.last_turn_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.conversation_turns t WHERE t.id = OLD.last_turn_id)) THEN
      RETURN OLD;
    END IF;
  END IF;
  RAISE EXCEPTION 'COGNITION_EPISODE_IS_DERIVED' USING ERRCODE = '55000',
    DETAIL = 'An episode is replaced only by its derivation; it leaves with its conversation, call or turn, or the account.';
END$$;
CREATE TRIGGER cognition_conversation_episodes_derived_only BEFORE UPDATE OR DELETE ON cognition_private.conversation_episodes
    FOR EACH ROW EXECUTE FUNCTION cognition_private.guard_episode_record_v1();

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. THE WRITE FENCE (evidence form): the person's lock shared, then the head; a barred conversation is not recorded
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION cognition_private.episode_write_fence_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM pg_catalog.pg_advisory_xact_lock_shared(cognition_private.person_lock_key_v1(NEW.user_id));
  PERFORM 1 FROM cognition_private.consent_heads h WHERE h.user_id = NEW.user_id FOR SHARE;
  IF cognition_private.subject_barred_v1(NEW.user_id, 'SESSION', NEW.session_id) THEN RETURN NULL; END IF;
  RETURN NEW;
END$$;
CREATE TRIGGER cognition_conversation_episodes_episode_fence BEFORE INSERT ON cognition_private.conversation_episodes
    FOR EACH ROW EXECUTE FUNCTION cognition_private.episode_write_fence_v1();

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. THE RULE EPISODE_V1 (pure: the conversation's evidence and the silence; see the header)
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION cognition_private.derive_episodes_v1(p_user_id uuid, p_session_id uuid, p_silence_ms integer)
RETURNS TABLE (episode_id uuid, episode_kind text, call_id uuid, ordinal integer, first_turn_id uuid, last_turn_id uuid,
               turn_count integer, user_turn_count integer, written_count integer, voice_note_count integer,
               started_at timestamptz, last_activity_at timestamptz, boundary_at timestamptz, boundary_kind text)
LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH params AS (SELECT p_silence_ms * interval '1 millisecond' AS silence),
  call_turns AS (
    SELECT ct.call_id AS cid, t.id AS tid, t.role AS trole, t.created_at AS tat
      FROM public.conversation_call_turns ct JOIN public.conversation_turns t ON t.id = ct.turn_id
     WHERE ct.session_id = p_session_id AND ct.user_id = p_user_id AND t.session_id = p_session_id),
  -- Rule 1: a call that connected or carries a turn is one episode.
  calls AS (
    SELECT c.id AS cid, c.state, c.ended_at,
           least(coalesce(c.started_at, c.created_at), min(x.tat)) AS at,
           greatest(coalesce(c.started_at, c.created_at), max(x.tat)) AS last_at,
           count(x.tid)::integer AS n,
           (count(x.tid) FILTER (WHERE x.trole = 'USER'))::integer AS n_user,
           (array_agg(x.tid ORDER BY x.tat, x.tid) FILTER (WHERE x.tid IS NOT NULL))[1] AS first_tid,
           (array_agg(x.tid ORDER BY x.tat DESC, x.tid DESC) FILTER (WHERE x.tid IS NOT NULL))[1] AS last_tid
      FROM voice_private.calls c LEFT JOIN call_turns x ON x.cid = c.id
     WHERE c.session_id = p_session_id AND c.user_id = p_user_id
     GROUP BY c.id, c.state, c.ended_at, c.started_at, c.created_at
    HAVING c.started_at IS NOT NULL OR count(x.tid) > 0),
  -- Rule 2: every other turn of the conversation (written messages, Voice Notes, replies).
  turns AS (
    SELECT t.id AS tid, t.role AS trole, t.created_at AS tat, (t.source_turn_id IS NOT NULL) AS is_reply,
           EXISTS (SELECT 1 FROM public.conversation_turn_voice_sources vs
                    WHERE vs.turn_id = t.id AND vs.source_role = 'USER' AND vs.source_modality = 'VOICE_NOTE') AS voice_note
      FROM public.conversation_turns t
     WHERE t.session_id = p_session_id AND t.user_id = p_user_id
       AND NOT EXISTS (SELECT 1 FROM public.conversation_call_turns ct WHERE ct.turn_id = t.id)),
  events AS (
    SELECT 'CALL'::text AS kind, 0 AS rank, c.cid AS eid, c.at, NULL::text AS erole, false AS is_reply, false AS voice_note FROM calls c
    UNION ALL
    SELECT 'TURN'::text, 1, t.tid, t.tat, t.trole, t.is_reply, t.voice_note FROM turns t),
  opened AS (
    SELECT e.*,
           CASE WHEN e.kind = 'CALL' THEN 1                                                  -- rule 1
                WHEN lag(e.kind) OVER w IS NULL OR lag(e.kind) OVER w = 'CALL' THEN 1         -- rule 2a
                WHEN NOT e.is_reply AND e.at - lag(e.at) OVER w >= (SELECT p.silence FROM params p) THEN 1   -- rule 2b
                ELSE 0 END AS opens
      FROM events e
    WINDOW w AS (ORDER BY e.at, e.rank, e.eid)),
  numbered AS (
    SELECT o.*, (sum(o.opens) OVER (ORDER BY o.at, o.rank, o.eid ROWS UNBOUNDED PRECEDING))::integer AS ord FROM opened o),
  grouped AS (
    SELECT n.ord, min(n.kind) AS kind,
           (array_agg(n.eid ORDER BY n.at, n.rank, n.eid))[1] AS anchor,
           (array_agg(n.eid ORDER BY n.at DESC, n.rank DESC, n.eid DESC))[1] AS last_eid,
           count(*)::integer AS n,
           (count(*) FILTER (WHERE n.erole = 'USER'))::integer AS n_user,
           (count(*) FILTER (WHERE n.erole = 'USER' AND NOT n.voice_note))::integer AS n_written,
           (count(*) FILTER (WHERE n.erole = 'USER' AND n.voice_note))::integer AS n_voice,
           min(n.at) AS first_at, max(n.at) AS last_at
      FROM numbered n GROUP BY n.ord),
  sequenced AS (
    SELECT g.*, lead(g.kind) OVER (ORDER BY g.ord) AS next_kind, lead(g.first_at) OVER (ORDER BY g.ord) AS next_at FROM grouped g)
  SELECT s.anchor,
         CASE s.kind WHEN 'CALL' THEN 'CALL' ELSE 'MESSAGE_RUN' END,
         c.cid,
         s.ord,
         CASE WHEN s.kind = 'CALL' THEN c.first_tid ELSE s.anchor END,
         CASE WHEN s.kind = 'CALL' THEN c.last_tid ELSE s.last_eid END,
         CASE WHEN s.kind = 'CALL' THEN c.n ELSE s.n END,
         CASE WHEN s.kind = 'CALL' THEN c.n_user ELSE s.n_user END,
         CASE WHEN s.kind = 'CALL' THEN 0 ELSE s.n_written END,
         CASE WHEN s.kind = 'CALL' THEN 0 ELSE s.n_voice END,
         s.first_at,
         CASE WHEN s.kind = 'CALL' THEN c.last_at ELSE s.last_at END,
         -- Rule 3: the boundary.
         CASE WHEN s.kind = 'CALL' THEN CASE WHEN c.state = 'ENDED' THEN greatest(c.ended_at, c.last_at) END
              WHEN s.next_kind = 'CALL' AND s.next_at < s.last_at + p.silence THEN s.next_at
              ELSE s.last_at + p.silence END,
         CASE WHEN s.kind = 'CALL' THEN CASE WHEN c.state = 'ENDED' THEN 'CALL_ENDED' END
              WHEN s.next_kind = 'CALL' AND s.next_at < s.last_at + p.silence THEN 'CALL_STARTED'
              ELSE 'SILENCE' END
    FROM sequenced s CROSS JOIN params p
    LEFT JOIN calls c ON s.kind = 'CALL' AND c.cid = s.anchor
   ORDER BY s.ord
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. THE DERIVATION (materialisation): the person's lock shared, then the head, then the conversation's; idempotent
-- ---------------------------------------------------------------------------------------------------------------------
-- DERIVED (kept: rows already equal to the rule's; inserted / removed: the rows that changed) | NOT_FOUND |
-- DISCARDED_SUPPRESSED (the conversation is barred; nothing is recorded).
CREATE FUNCTION cognition_private.materialise_episodes_v1(p_user_id uuid, p_session_id uuid)
RETURNS TABLE (outcome text, kept integer, inserted integer, removed integer, silence_ms integer)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_silence integer;
  v_derived cognition_private.conversation_episodes[];
  v_total integer;
  v_removed integer;
  v_inserted integer;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.conversation_sessions s WHERE s.id = p_session_id AND s.user_id = p_user_id) THEN
    RETURN QUERY SELECT 'NOT_FOUND'::text, 0, 0, 0, NULL::integer;
    RETURN;
  END IF;
  -- 0236's lock order: the person's advisory lock, then the head; then the conversation's own (derivations of one
  -- conversation are serialised; a command never waits on it).
  PERFORM pg_catalog.pg_advisory_xact_lock_shared(cognition_private.person_lock_key_v1(p_user_id));
  PERFORM 1 FROM cognition_private.consent_heads h WHERE h.user_id = p_user_id FOR SHARE;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('conversation-episodes:' || p_session_id::text, 0));
  SELECT p.silence_ms INTO v_silence FROM cognition_private.episode_policy p WHERE p.singleton;
  IF cognition_private.subject_barred_v1(p_user_id, 'SESSION', p_session_id) THEN
    RETURN QUERY SELECT 'DISCARDED_SUPPRESSED'::text, 0, 0, 0, v_silence;
    RETURN;
  END IF;
  -- The rule is evaluated ONCE (one snapshot): the rows removed and the rows inserted below come from the same answer.
  v_derived := ARRAY(
    SELECT ROW(d.episode_id, p_user_id, p_session_id, d.episode_kind, d.call_id, d.ordinal, d.first_turn_id, d.last_turn_id, d.turn_count,
               d.user_turn_count, d.written_count, d.voice_note_count, d.started_at, d.last_activity_at, d.boundary_at, d.boundary_kind,
               v_silence, 'EPISODE_V1', clock_timestamp())::cognition_private.conversation_episodes
      FROM cognition_private.derive_episodes_v1(p_user_id, p_session_id, v_silence) d
     ORDER BY d.ordinal);
  v_total := cardinality(v_derived);
  PERFORM pg_catalog.set_config('cognition.episode_derivation', pg_catalog.txid_current()::text, true);
  -- A row that is not exactly the rule's answer any more is replaced (an open run that grew, a call that ended, another
  -- silence); a row equal to it is kept as it is (its derived_at included).
  DELETE FROM cognition_private.conversation_episodes e
   WHERE e.session_id = p_session_id AND e.user_id = p_user_id
     AND NOT EXISTS (SELECT 1 FROM unnest(v_derived) d
                      WHERE (d.id, d.episode_kind, d.call_id, d.ordinal, d.first_turn_id, d.last_turn_id, d.turn_count, d.user_turn_count,
                             d.written_count, d.voice_note_count, d.started_at, d.last_activity_at, d.boundary_at, d.boundary_kind,
                             d.silence_ms, d.rule_version)
                        IS NOT DISTINCT FROM
                            (e.id, e.episode_kind, e.call_id, e.ordinal, e.first_turn_id, e.last_turn_id, e.turn_count, e.user_turn_count,
                             e.written_count, e.voice_note_count, e.started_at, e.last_activity_at, e.boundary_at, e.boundary_kind,
                             e.silence_ms, e.rule_version));
  GET DIAGNOSTICS v_removed = ROW_COUNT;
  PERFORM pg_catalog.set_config('cognition.episode_derivation', '', true);
  INSERT INTO cognition_private.conversation_episodes
  SELECT d.* FROM unnest(v_derived) d
   WHERE NOT EXISTS (SELECT 1 FROM cognition_private.conversation_episodes e WHERE e.id = d.id)
   ORDER BY d.ordinal;
  GET DIAGNOSTICS v_inserted = ROW_COUNT;
  RETURN QUERY SELECT 'DERIVED'::text, v_total - v_inserted, v_inserted, v_removed, v_silence;
END$$;

-- The derivation (service_role): any conversation of the person, a past one included (§9.2). Evidence bookkeeping: it does
-- not depend on a mode or on consent (header: THE FENCES); nothing in the present architecture calls it.
CREATE FUNCTION public.server_derive_conversation_episodes_v1(p_user_id uuid, p_session_id uuid)
RETURNS TABLE (outcome text, kept integer, inserted integer, removed integer, silence_ms integer)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF p_user_id IS NULL OR p_session_id IS NULL THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  RETURN QUERY SELECT * FROM cognition_private.materialise_episodes_v1(p_user_id, p_session_id);
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 7. THE ONE READER (service_role): under SHADOW / ACTIVE episode consolidation only; the read fence at read time
-- ---------------------------------------------------------------------------------------------------------------------
-- Derives first (so the answer is the rule's answer on the evidence now), then answers the conversation's episodes in
-- order. is_open: the episode has no boundary yet (a call in progress) or its boundary is still ahead. An open episode is
-- answered like a closed one: no consumer waits for an end (PO-14).
CREATE FUNCTION public.server_read_conversation_episodes_v1(p_user_id uuid, p_session_id uuid)
RETURNS TABLE (episode_id uuid, session_id uuid, episode_kind text, call_id uuid, ordinal integer, first_turn_id uuid, last_turn_id uuid,
               turn_count integer, user_turn_count integer, written_count integer, voice_note_count integer, started_at timestamptz,
               last_activity_at timestamptz, boundary_at timestamptz, boundary_kind text, is_open boolean, silence_ms integer,
               rule_version text, consolidation_mode text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_mode text;
BEGIN
  IF p_user_id IS NULL OR p_session_id IS NULL THEN
    RAISE EXCEPTION 'COGNITION_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT m.mode INTO v_mode FROM public.server_activation_mode_v1(p_user_id, 'CONSOLIDATION') m;
  -- LEGACY (the default) and HELD: no reader of the present architecture uses episodes; nothing is derived or answered.
  IF v_mode NOT IN ('SHADOW', 'ACTIVE') THEN RETURN; END IF;
  IF NOT cognition_private.knowledge_usable_for_v1(p_user_id) THEN RETURN; END IF;
  IF cognition_private.subject_barred_v1(p_user_id, 'SESSION', p_session_id) THEN RETURN; END IF;
  PERFORM 1 FROM cognition_private.materialise_episodes_v1(p_user_id, p_session_id);
  RETURN QUERY
    SELECT e.id, e.session_id, e.episode_kind, e.call_id, e.ordinal, e.first_turn_id, e.last_turn_id, e.turn_count, e.user_turn_count,
           e.written_count, e.voice_note_count, e.started_at, e.last_activity_at, e.boundary_at, e.boundary_kind,
           (e.boundary_at IS NULL OR e.boundary_at > clock_timestamp()), e.silence_ms, e.rule_version, v_mode
      FROM cognition_private.conversation_episodes e
     WHERE e.user_id = p_user_id AND e.session_id = p_session_id
       AND NOT cognition_private.subject_barred_v1(p_user_id, 'SESSION', e.session_id)
     ORDER BY e.ordinal;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 8. COEXISTENCE WITH 0237 (a deleted conversation's episodes are erased with its derived layers)
-- ---------------------------------------------------------------------------------------------------------------------
-- The conversations whose episodes a run erases: the deleted conversation of an OWNER_DELETION of kind SESSION (never the
-- 30-day consent erasure, which keeps the evidence; see THE FENCES in the header).
CREATE FUNCTION cognition_private.erasure_episode_sessions_v1(p_run uuid) RETURNS uuid[]
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT coalesce(array_agg(s.id ORDER BY s.id), '{}'::uuid[])
    FROM cognition_private.erasure_run_subjects s JOIN cognition_private.erasure_runs r ON r.id = s.run_id
   WHERE s.run_id = p_run AND s.kind = 'SESSION_LAYERS' AND r.origin = 'OWNER_DELETION' AND r.subject_kind = 'SESSION'
$$;

CREATE FUNCTION pg_temp.isr01_0240_edit(p_function regprocedure, p_edits jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.pg_get_functiondef(p_function);
  v_edit jsonb;
  v_found integer;
BEGIN
  FOR v_edit IN SELECT e FROM jsonb_array_elements(p_edits) e LOOP
    v_found := (length(v_def) - length(replace(v_def, v_edit ->> 'from', ''))) / length(v_edit ->> 'from');
    IF v_found <> (v_edit ->> 'count')::integer THEN
      RAISE EXCEPTION 'ISR-01 0240: % carries % occurrence(s) of a declared edit, expected %', p_function, v_found, v_edit ->> 'count';
    END IF;
    v_def := replace(v_def, v_edit ->> 'from', v_edit ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

-- 8-1. erasure_step_v1, step 9 (the conversation's derived layers): its episodes, inside the gate.
SELECT pg_temp.isr01_0240_edit('cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$    -- The live call's provisional attention (the voice module's derived layer; the recording is the voice module's).$e$,
    'to', $e$    -- ISR-01 (0240): a deleted conversation's episodes.
    n := n + cognition_private.erase_where_v1('cognition_private.conversation_episodes',
               format('session_id = ANY (%L::uuid[])', cognition_private.erasure_episode_sessions_v1(r)));
    -- The live call's provisional attention (the voice module's derived layer; the recording is the voice module's).$e$)));

-- 8-2. erasure_remaining_v1: an episode of the deleted conversation still standing is residue.
SELECT pg_temp.isr01_0240_edit('cognition_private.erasure_remaining_v1(cognition_private.erasure_runs)', jsonb_build_array(
  jsonb_build_object('count', 1,
    'from', $e$      OR EXISTS (SELECT 1 FROM cognition_private.erasure_evidence_items_v1(p_run.id))$e$,
    'to', $e$      OR EXISTS (SELECT 1 FROM cognition_private.erasure_evidence_items_v1(p_run.id))
      OR EXISTS (SELECT 1 FROM cognition_private.conversation_episodes x
                  WHERE x.session_id = ANY (cognition_private.erasure_episode_sessions_v1(p_run.id)))$e$)));
DROP FUNCTION pg_temp.isr01_0240_edit(regprocedure, jsonb);

-- ---------------------------------------------------------------------------------------------------------------------
-- 9. PRIVILEGES AND ERASURE COVERAGE
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  rel text;
  fn text;
BEGIN
  FOREACH rel IN ARRAY ARRAY['episode_policy', 'conversation_episodes'] LOOP
    EXECUTE format('ALTER TABLE cognition_private.%I ENABLE ROW LEVEL SECURITY', rel);
    EXECUTE format('REVOKE ALL ON cognition_private.%I FROM PUBLIC', rel);
  END LOOP;
  FOR fn IN SELECT p.oid::regprocedure::text FROM pg_proc p WHERE p.pronamespace = 'cognition_private'::regnamespace LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
  END LOOP;
  FOREACH fn IN ARRAY ARRAY['public.server_derive_conversation_episodes_v1(uuid,uuid)', 'public.server_read_conversation_episodes_v1(uuid,uuid)'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', fn);
    END IF;
  END LOOP;
END$$;

INSERT INTO account_erasure_private.coverage_registry (relation, coverage) VALUES
    ('cognition_private.conversation_episodes', 'ACCOUNT_CASCADE');

-- ---------------------------------------------------------------------------------------------------------------------
-- 10. DEPLOY GUARD
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class c WHERE c.relnamespace = 'cognition_private'::regnamespace AND c.relkind = 'r'
              AND (NOT c.relrowsecurity OR pg_get_userbyid(c.relowner) <> 'postgres')) THEN
    RAISE EXCEPTION 'ISR-01 0240: a cognition table is not default-deny';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_class c
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND c.relnamespace = 'cognition_private'::regnamespace
                AND c.relkind = 'r' AND has_table_privilege(r.rolname, c.oid, 'SELECT,INSERT,UPDATE,DELETE')) THEN
    RAISE EXCEPTION 'ISR-01 0240: an application role holds a direct privilege on a cognition table';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_proc p
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND p.pronamespace = 'cognition_private'::regnamespace
                AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR-01 0240: an application role executes a cognition_private internal';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_constraint c WHERE c.contype = 'f' AND c.confrelid = 'public.users'::regclass
               AND c.conrelid::regclass::text NOT IN (SELECT g.relation FROM account_erasure_private.coverage_registry g)) THEN
    RAISE EXCEPTION 'ISR-01 0240: a relation referencing the account is unregistered';
  END IF;
  IF (SELECT count(*) FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgenabled = 'O'
        AND t.tgfoid = 'cognition_private.episode_write_fence_v1()'::regprocedure) <> 1
     OR (SELECT count(*) FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgenabled = 'O'
           AND t.tgfoid = 'cognition_private.guard_episode_record_v1()'::regprocedure) <> 1 THEN
    RAISE EXCEPTION 'ISR-01 0240: the episode fence or its derived-only guard is not installed';
  END IF;
  -- Off the hot path: no trigger of 0240 sits on an evidence or knowledge table.
  IF EXISTS (SELECT 1 FROM pg_trigger t JOIN pg_proc p ON p.oid = t.tgfoid
              WHERE NOT t.tgisinternal AND t.tgrelid <> 'cognition_private.conversation_episodes'::regclass
                AND t.tgrelid <> 'cognition_private.episode_policy'::regclass
                AND p.prosrc LIKE '%conversation_episodes%') THEN
    RAISE EXCEPTION 'ISR-01 0240: a trigger outside the episode tables touches the episodes';
  END IF;
  IF NOT (SELECT bool_and(p.prosrc LIKE '%cognition_private.erasure_episode_sessions_v1(%'
                      AND p.prosrc LIKE '%cognition_private.erasure_hearing_sessions_v1(%'
                      AND p.prosrc LIKE '%cognition_private.erasure_evidence_items_v1(%') FROM pg_proc p
           WHERE p.oid IN ('cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)'::regprocedure,
                           'cognition_private.erasure_remaining_v1(cognition_private.erasure_runs)'::regprocedure)) THEN
    RAISE EXCEPTION 'ISR-01 0240: the 0237 erasure does not cover episodes (or lost 0238''s / 0239''s edits)';
  END IF;
END$$;
