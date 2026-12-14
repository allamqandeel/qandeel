-- RECOVERY-01 Task 11 — permanent voice messages (the Product Owner's option A, approved 2026-12-12): a voice message and
-- the audio of QANDEEL's spoken reply to it stay in the conversation, with no automatic deletion, until the person deletes
-- the message or the account is erased.
--
-- Product authority: the Product Owner's decisions in RECOVERY-01 Task 11 (2026-12-12): "cancel the 15-minute AND the
-- 30-day automatic deletion; a persistent play bar; historical playback; no autoplay; update the contracts, the consent
-- and privacy". The implementation record is docs/e2e/QANDEEL_RECOVERY_01_TASK_11_IOS_REAL_EXPERIENCE_IMPLEMENTATION_RECORD_v1.md.
-- This migration was never merged or applied anywhere but the Task 11 local evaluation stack.
--
-- ## What changes
--
--   A. VOICE_RECORDING_V4 (K-01 ... K-15): V3 with exactly K-03 (a voice message has no automatic expiry; a call keeps its
--      30 days) and K-08 (the reply audio is kept with the conversation instead of 15 minutes) replaced. It becomes the
--      one current text, so a person who agreed to V3 is asked again before the next voice message.
--   B. A voice note accepted from now on (necessarily under V4: acceptance requires the current consent) is stored with
--      retention_expires_at = 'infinity'. A note accepted before keeps the 30 days its owner agreed to; nothing already
--      stored is extended without that person's agreement. A call recording keeps its 30 days.
--   C. The audio of QANDEEL's reply to a PERMANENT voice note leaves PostgreSQL for the private object store, the one
--      place voice audio lives (voice_private.live_reply_archives, key prefix voice-reply/, one WAV object per reply).
--      The API's archive worker claims a finished reply, writes the WAV, and the accept makes the reply's stream
--      permanent and removes its PCM rows. A reply that cannot be archived inside its 15-minute window ends as before.
--   D. The reply audio lives with its message: it is readable only while its voice note is readable, and when the note
--      is deleted (or, for a legacy note, expires) the reply's stream stops being readable and its archived object is
--      queued for erasure at once (an AFTER UPDATE trigger on voice_private.recordings).
--   E. Erasure: an archive row's delete queues its key (BEFORE DELETE trigger); the governed account erasure queues and
--      tracks every archived key in media_pending (erase_voice_v1, forward-replaced); the store's reconcile knows the new
--      prefix (server_enqueue_unknown_voice_media_v1, forward-replaced); both erasure-queue key checks admit voice-reply/.
--   F. History: server_read_session_voice_replies_v1 names, per USER voice-note turn of a session, its reply's id, length
--      and whether it can be played now, so the conversation shows the reply's play bar after a restart or on another
--      device. Playback of an archived reply: server_read_live_reply_archive_v1 (the key reaches the API only).
--
-- ## What does not change
--
--   The Fast Voice Path's live production, its 24 segments, its paid-call ledger and its 15-minute window for a reply
--   that is not archived; Listen (0187); calls; the personal export (a permanent note's availableUntil is exported as
--   'infinity', its true value); every capability gate.
--
-- Forward replacements (database/recovery-01-task-11-0234-substitutions.mjs declares every edit; verify-migration-0234
-- re-derives each statement): public.server_accept_voice_note_v1 (0183), public.server_enqueue_unknown_voice_media_v1
-- (0185), account_erasure_private.erase_voice_v1 (0186).

BEGIN;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. A VOICE NOTE'S RETENTION: 30 days (accepted before 0234) or none (accepted under V4). A call: 30 days, unchanged.
-- ---------------------------------------------------------------------------------------------------------------------
ALTER TABLE voice_private.recordings DROP CONSTRAINT recordings_retention_check;
ALTER TABLE voice_private.recordings ADD CONSTRAINT recordings_retention_check CHECK (CASE recording_kind
    WHEN 'VOICE_NOTE' THEN started_at IS NULL
        AND ((accepted_at IS NULL AND retention_expires_at IS NULL)
          OR (accepted_at IS NOT NULL AND retention_expires_at IS NOT NULL
              AND (retention_expires_at = accepted_at + interval '30 days'
                   OR retention_expires_at = 'infinity'::timestamptz)))
    WHEN 'LIVE_CALL' THEN accepted_at IS NULL AND started_at IS NOT NULL AND retention_expires_at IS NOT NULL
        AND retention_expires_at = started_at + interval '30 days'
    ELSE false END);

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. THE ERASURE QUEUE ADMITS THE NEW PREFIX.
-- ---------------------------------------------------------------------------------------------------------------------
ALTER TABLE introduction_sharing_private.media_erasure_queue DROP CONSTRAINT media_erasure_queue_key_check;
ALTER TABLE introduction_sharing_private.media_erasure_queue ADD CONSTRAINT media_erasure_queue_key_check
    CHECK (storage_key ~ '^(intro-media|voice-note|voice-call|voice-reply)/[0-9a-f-]{36}$');
ALTER TABLE account_erasure_private.media_pending DROP CONSTRAINT media_pending_key_check;
ALTER TABLE account_erasure_private.media_pending ADD CONSTRAINT media_pending_key_check
    CHECK (storage_key ~ '^(intro-media|voice-note|voice-call|voice-reply)/[0-9a-f-]{36}$');

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. THE ARCHIVED AUDIO OF A REPLY.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE voice_private.live_reply_archives (
  reply_id uuid NOT NULL,
  user_id uuid NOT NULL,
  storage_key text NOT NULL,
  archive_state text NOT NULL,
  audio_ms bigint NOT NULL,
  byte_size bigint,
  upload_deadline timestamptz,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  stored_at timestamptz,
  CONSTRAINT live_reply_archives_pk PRIMARY KEY (reply_id),
  CONSTRAINT live_reply_archives_stream_fk FOREIGN KEY (reply_id) REFERENCES voice_private.live_reply_streams (reply_id) ON DELETE CASCADE,
  CONSTRAINT live_reply_archives_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE,
  CONSTRAINT live_reply_archives_key_key UNIQUE (storage_key),
  CONSTRAINT live_reply_archives_key_check CHECK (storage_key ~ '^voice-reply/[0-9a-f-]{36}$'),
  CONSTRAINT live_reply_archives_state_check CHECK (archive_state IN ('PENDING_UPLOAD', 'STORED')),
  CONSTRAINT live_reply_archives_audio_check CHECK (audio_ms > 0),
  -- A WAV of 24 kHz mono 16-bit PCM: its 44-byte header and at least one sample, at most the store's object ceiling.
  CONSTRAINT live_reply_archives_size_check CHECK (byte_size IS NULL OR byte_size BETWEEN 46 AND 26214400),
  CONSTRAINT live_reply_archives_shape_check CHECK (
    (archive_state = 'PENDING_UPLOAD' AND upload_deadline IS NOT NULL AND byte_size IS NULL AND stored_at IS NULL)
 OR (archive_state = 'STORED' AND upload_deadline IS NULL AND byte_size IS NOT NULL AND stored_at IS NOT NULL))
);
CREATE INDEX live_reply_archives_user_idx ON voice_private.live_reply_archives (user_id);

-- Whatever removes an archive row (a lapsed upload re-claimed, the note deleted, a stream swept, the account erased)
-- queues its object: a stored one now, a pending one after its upload can no longer land.
CREATE FUNCTION voice_private.queue_reply_archive_key_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  INSERT INTO introduction_sharing_private.media_erasure_queue (storage_key, not_before)
  VALUES (OLD.storage_key,
          CASE WHEN OLD.archive_state = 'PENDING_UPLOAD'
               THEN greatest(clock_timestamp(), OLD.upload_deadline + voice_private.late_upload_grace_v1())
               ELSE clock_timestamp() END)
  ON CONFLICT ON CONSTRAINT media_erasure_queue_pk DO NOTHING;
  RETURN OLD;
END$$;
CREATE TRIGGER live_reply_archives_queue_key BEFORE DELETE ON voice_private.live_reply_archives
  FOR EACH ROW EXECUTE FUNCTION voice_private.queue_reply_archive_key_v1();

-- Whether the voice note a reply answers (its USER turn's voice source) is permanent and readable now: the reply audio is
-- kept, and played, only with its message.
CREATE FUNCTION voice_private.live_reply_note_permanent_v1(p_user_id uuid, p_source_turn_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.conversation_turn_voice_sources vs
      JOIN voice_private.recordings r ON r.id = vs.recording_id
     WHERE vs.turn_id = p_source_turn_id AND vs.user_id = p_user_id
       AND vs.source_role = 'USER' AND vs.source_modality = 'VOICE_NOTE'
       AND r.retention_expires_at = 'infinity'::timestamptz
       AND voice_private.recording_readable_v1(p_user_id, r.id));
$$;

-- A voice note deleted by its owner (or, for a note accepted before 0234, expired): the reply to it stops being readable
-- at once and its archived audio is queued for erasure.
CREATE FUNCTION voice_private.forget_note_replies_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.recording_kind = 'VOICE_NOTE' AND NEW.recording_state IN ('DELETED', 'EXPIRED')
     AND OLD.recording_state IS DISTINCT FROM NEW.recording_state THEN
    DELETE FROM voice_private.live_reply_archives a
     USING voice_private.live_reply_streams s, public.conversation_turn_voice_sources vs
     WHERE a.reply_id = s.reply_id AND s.user_id = NEW.user_id AND s.source_turn_id = vs.turn_id
       AND vs.recording_id = NEW.id AND vs.source_role = 'USER';
    UPDATE voice_private.live_reply_streams s SET expires_at = greatest(clock_timestamp(), s.created_at + interval '1 microsecond')
      FROM public.conversation_turn_voice_sources vs
     WHERE s.user_id = NEW.user_id AND s.source_turn_id = vs.turn_id AND vs.recording_id = NEW.id AND vs.source_role = 'USER'
       AND s.expires_at > clock_timestamp();
  END IF;
  RETURN NULL;
END$$;
CREATE TRIGGER recordings_forget_note_replies AFTER UPDATE OF recording_state ON voice_private.recordings
  FOR EACH ROW EXECUTE FUNCTION voice_private.forget_note_replies_v1();

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. THE ARCHIVE (service_role: the API's archive worker).
-- ---------------------------------------------------------------------------------------------------------------------

-- Claims up to p_limit finished replies to permanent notes that are not archived (or whose earlier upload lapsed): each
-- gets a fresh key and two minutes to land. A reply still inside its first 20 seconds is left to its live readers.
CREATE FUNCTION public.server_claim_live_reply_archives_v1(p_limit integer)
RETURNS TABLE (reply_id uuid, user_id uuid, storage_key text, segment_count integer, audio_ms bigint)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
DECLARE
  r record;
  v_key text;
BEGIN
  IF p_limit IS NULL OR p_limit < 1 OR p_limit > 50 THEN RAISE EXCEPTION 'VOICE_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  FOR r IN SELECT s.reply_id AS id, s.user_id AS owner, s.segment_count AS segments, s.audio_ms AS ms
             FROM voice_private.live_reply_streams s
            WHERE s.state IN ('COMPLETE', 'WITHHELD_TAIL') AND s.segment_count > 0 AND s.audio_ms > 0
              AND s.finished_at <= clock_timestamp() - interval '20 seconds'
              AND s.expires_at > clock_timestamp() + interval '30 seconds' AND s.expires_at <> 'infinity'::timestamptz
              AND voice_private.live_reply_note_permanent_v1(s.user_id, s.source_turn_id)
              AND NOT EXISTS (SELECT 1 FROM voice_private.live_reply_archives a
                               WHERE a.reply_id = s.reply_id
                                 AND (a.archive_state = 'STORED' OR a.upload_deadline > clock_timestamp()))
            ORDER BY s.finished_at LIMIT p_limit FOR UPDATE OF s SKIP LOCKED LOOP
    DELETE FROM voice_private.live_reply_archives a WHERE a.reply_id = r.id;
    v_key := 'voice-reply/' || gen_random_uuid()::text;
    INSERT INTO voice_private.live_reply_archives (reply_id, user_id, storage_key, archive_state, audio_ms, upload_deadline)
    VALUES (r.id, r.owner, v_key, 'PENDING_UPLOAD', r.ms, clock_timestamp() + interval '2 minutes');
    RETURN QUERY SELECT r.id, r.owner, v_key, r.segments, r.ms;
  END LOOP;
END$$;

-- One READY segment's PCM, for the archive being written under p_storage_key only.
CREATE FUNCTION public.server_read_live_reply_archive_source_v1(p_reply_id uuid, p_storage_key text, p_segment_index integer)
RETURNS TABLE (pcm bytea)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT g.pcm FROM voice_private.live_reply_archives a
    JOIN voice_private.live_reply_segments g ON g.reply_id = a.reply_id AND g.user_id = a.user_id
   WHERE a.reply_id = p_reply_id AND a.storage_key = p_storage_key AND a.archive_state = 'PENDING_UPLOAD'
     AND a.upload_deadline > clock_timestamp() AND g.segment_index = p_segment_index AND g.state = 'READY';
$$;

-- The object landed: exactly the WAV of the reply's READY segments (a 44-byte header and their PCM). The reply becomes
-- permanent with its note and its PCM rows leave PostgreSQL. STORED, UNAVAILABLE (lapsed, re-claimed or the note gone:
-- the key is queued) or SIZE_MISMATCH.
CREATE FUNCTION public.server_accept_live_reply_archive_v1(p_reply_id uuid, p_storage_key text, p_byte_size bigint)
RETURNS TABLE (outcome text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_archive voice_private.live_reply_archives;
  v_stream voice_private.live_reply_streams;
  v_pcm bigint;
BEGIN
  IF p_reply_id IS NULL OR p_storage_key IS NULL OR p_byte_size IS NULL THEN
    RAISE EXCEPTION 'VOICE_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_stream FROM voice_private.live_reply_streams s WHERE s.reply_id = p_reply_id FOR UPDATE;
  SELECT * INTO v_archive FROM voice_private.live_reply_archives a
   WHERE a.reply_id = p_reply_id AND a.storage_key = p_storage_key FOR UPDATE;
  IF v_stream.reply_id IS NULL OR v_archive.reply_id IS NULL THEN RETURN QUERY SELECT 'UNAVAILABLE'::text; RETURN; END IF;
  IF v_archive.archive_state = 'STORED' THEN RETURN QUERY SELECT 'STORED'::text; RETURN; END IF;
  IF v_archive.upload_deadline <= clock_timestamp() THEN RETURN QUERY SELECT 'UNAVAILABLE'::text; RETURN; END IF;
  IF NOT voice_private.live_reply_note_permanent_v1(v_stream.user_id, v_stream.source_turn_id) THEN
    DELETE FROM voice_private.live_reply_archives a WHERE a.reply_id = p_reply_id;
    RETURN QUERY SELECT 'UNAVAILABLE'::text; RETURN;
  END IF;
  SELECT coalesce(sum(octet_length(g.pcm)), 0) INTO v_pcm FROM voice_private.live_reply_segments g
   WHERE g.reply_id = p_reply_id AND g.user_id = v_stream.user_id AND g.state = 'READY'
     AND g.segment_index < v_stream.segment_count;
  IF v_pcm = 0 OR p_byte_size <> 44 + v_pcm THEN RETURN QUERY SELECT 'SIZE_MISMATCH'::text; RETURN; END IF;
  UPDATE voice_private.live_reply_archives a
     SET archive_state = 'STORED', byte_size = p_byte_size, stored_at = clock_timestamp(), upload_deadline = NULL
   WHERE a.reply_id = p_reply_id;
  UPDATE voice_private.live_reply_streams s SET expires_at = 'infinity'::timestamptz WHERE s.reply_id = p_reply_id;
  DELETE FROM voice_private.live_reply_segments g
   WHERE g.reply_id = p_reply_id AND g.user_id = v_stream.user_id AND g.state = 'READY';
  RETURN QUERY SELECT 'STORED'::text;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. READS (service_role: the API, for the verified owner).
-- ---------------------------------------------------------------------------------------------------------------------

-- The archived reply's object, while its voice note is readable (the key reaches the API only, never a client).
CREATE FUNCTION public.server_read_live_reply_archive_v1(p_user_id uuid, p_reply_id uuid)
RETURNS TABLE (storage_key text, byte_size bigint, audio_ms bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF p_user_id IS NULL OR p_reply_id IS NULL THEN RAISE EXCEPTION 'VOICE_REQUEST_INVALID' USING ERRCODE = '22023'; END IF;
  RETURN QUERY
    SELECT a.storage_key, a.byte_size, a.audio_ms
      FROM voice_private.live_reply_archives a
      JOIN voice_private.live_reply_streams s ON s.reply_id = a.reply_id AND s.user_id = a.user_id
     WHERE a.reply_id = p_reply_id AND a.user_id = p_user_id AND a.archive_state = 'STORED'
       AND voice_private.live_reply_note_permanent_v1(p_user_id, s.source_turn_id);
END$$;

-- Per USER voice-note turn of a session: its reply, the reply's length, and whether it can be played now (archived with
-- a readable note, or still inside its live window). Another person's session names nothing.
CREATE FUNCTION public.server_read_session_voice_replies_v1(p_user_id uuid, p_session_id uuid, p_turn_ids uuid[])
RETURNS TABLE (turn_id uuid, reply_id uuid, audio_ms bigint, playable boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF p_user_id IS NULL OR p_session_id IS NULL OR p_turn_ids IS NULL OR cardinality(p_turn_ids) > 100 THEN
    RAISE EXCEPTION 'VOICE_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  RETURN QUERY
    SELECT s.source_turn_id, s.reply_id, s.audio_ms,
           s.audio_ms > 0 AND s.expires_at > clock_timestamp()
             AND (NOT EXISTS (SELECT 1 FROM voice_private.live_reply_archives a
                               WHERE a.reply_id = s.reply_id AND a.archive_state = 'STORED')
                  OR voice_private.live_reply_note_permanent_v1(p_user_id, s.source_turn_id))
      FROM voice_private.live_reply_streams s
     WHERE s.user_id = p_user_id AND s.session_id = p_session_id AND s.source_turn_id = ANY (p_turn_ids)
       AND s.state IN ('COMPLETE', 'WITHHELD_TAIL')
     ORDER BY s.source_turn_id;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. FORWARD REPLACEMENTS (database/recovery-01-task-11-0234-substitutions.mjs).
-- ---------------------------------------------------------------------------------------------------------------------

-- Forward-replaced from 0183_s8b_02_voice_foundation_v1.sql (substitution "accept-permanent-note" in database/recovery-01-task-11-0234-substitutions.mjs).
CREATE OR REPLACE FUNCTION public.server_accept_voice_note_v1(p_user_id uuid, p_recording_id uuid, p_byte_size bigint)
RETURNS TABLE (outcome text, accepted_at timestamptz, retention_expires_at timestamptz)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_recording voice_private.recordings;
  v_now timestamptz;
BEGIN
  IF p_user_id IS NULL OR p_recording_id IS NULL OR p_byte_size IS NULL THEN
    RAISE EXCEPTION 'VOICE_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_recording FROM voice_private.recordings r
   WHERE r.id = p_recording_id AND r.user_id = p_user_id AND r.recording_kind = 'VOICE_NOTE' FOR UPDATE;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'UNAVAILABLE'::text, NULL::timestamptz, NULL::timestamptz;
    RETURN;
  END IF;
  IF v_recording.recording_state = 'STORED' THEN
    RETURN QUERY SELECT 'ACCEPTED'::text, v_recording.accepted_at, v_recording.retention_expires_at;
    RETURN;
  END IF;
  IF v_recording.recording_state <> 'PENDING_UPLOAD' OR clock_timestamp() >= v_recording.upload_deadline THEN
    RETURN QUERY SELECT 'UNAVAILABLE'::text, NULL::timestamptz, NULL::timestamptz;
    RETURN;
  END IF;
  IF voice_private.consent_state_v1(p_user_id) <> 'GRANTED_CURRENT' THEN
    RETURN QUERY SELECT 'CONSENT_REQUIRED'::text, NULL::timestamptz, NULL::timestamptz;
    RETURN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM voice_private.recording_objects o
                  WHERE o.recording_id = p_recording_id AND o.object_state = 'PENDING_UPLOAD'
                    AND o.byte_size = p_byte_size) THEN
    RETURN QUERY SELECT 'SIZE_MISMATCH'::text, NULL::timestamptz, NULL::timestamptz;
    RETURN;
  END IF;
  v_now := clock_timestamp();
  UPDATE voice_private.recording_objects o SET object_state = 'STORED', stored_at = v_now
   WHERE o.recording_id = p_recording_id;
  UPDATE voice_private.recordings r
     -- RECOVERY-01 Task 11 (0234): accepted under VOICE_RECORDING_V4, a voice note has no automatic expiry.
     SET recording_state = 'STORED', accepted_at = v_now, retention_expires_at = 'infinity'::timestamptz,
         upload_deadline = NULL
   WHERE r.id = p_recording_id;
  RETURN QUERY SELECT 'ACCEPTED'::text, v_now, 'infinity'::timestamptz;
END$$;

-- Forward-replaced from 0185_s8b_02_voice_media_lifecycle_v1.sql (substitution "reconcile-reply-archives" in database/recovery-01-task-11-0234-substitutions.mjs).
CREATE OR REPLACE FUNCTION public.server_enqueue_unknown_voice_media_v1(p_storage_keys text[])
RETURNS TABLE (enqueued integer)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_count integer;
BEGIN
  IF p_storage_keys IS NULL OR cardinality(p_storage_keys) > 1000 THEN
    RAISE EXCEPTION 'VOICE_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  INSERT INTO introduction_sharing_private.media_erasure_queue (storage_key, not_before)
  SELECT DISTINCT k, clock_timestamp() FROM unnest(p_storage_keys) AS u(k)
   WHERE k ~ '^voice-(note|call|reply)/[0-9a-f-]{36}$'
     AND NOT EXISTS (SELECT 1 FROM voice_private.recording_objects o
                       JOIN voice_private.recordings r ON r.id = o.recording_id
                      WHERE o.storage_key = k AND o.object_state <> 'DISCARDED'
                        AND r.recording_state NOT IN ('EXPIRED', 'DELETED', 'DISCARDED'))
     -- RECOVERY-01 Task 11 (0234): the archived audio of a reply is known while its archive row exists.
     AND NOT EXISTS (SELECT 1 FROM voice_private.live_reply_archives a WHERE a.storage_key = k)
  ON CONFLICT ON CONSTRAINT media_erasure_queue_pk DO NOTHING;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN QUERY SELECT v_count;
END$$;

-- Forward-replaced from 0186_s8b_03_personal_voice_notes_v1.sql (substitution "erase-reply-archives" in database/recovery-01-task-11-0234-substitutions.mjs).
CREATE OR REPLACE FUNCTION account_erasure_private.erase_voice_v1(p_deletion_id uuid, p_user uuid) RETURNS integer
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_recordings uuid[];
  v_keys integer;
BEGIN
  SELECT coalesce(array_agg(r.id ORDER BY r.id), ARRAY[]::uuid[]) INTO v_recordings
    FROM voice_private.recordings r WHERE r.user_id = p_user;
  INSERT INTO introduction_sharing_private.media_erasure_queue (storage_key, not_before)
  SELECT o.storage_key,
         CASE WHEN o.object_state = 'PENDING_UPLOAD'
              THEN greatest(clock_timestamp(), o.upload_deadline + voice_private.late_upload_grace_v1())
              ELSE clock_timestamp() END
    FROM voice_private.recording_objects o WHERE o.recording_id = ANY (v_recordings)
  ON CONFLICT ON CONSTRAINT media_erasure_queue_pk DO NOTHING;
  INSERT INTO account_erasure_private.media_pending (deletion_id, storage_key)
  SELECT p_deletion_id, o.storage_key FROM voice_private.recording_objects o WHERE o.recording_id = ANY (v_recordings)
  ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS v_keys = ROW_COUNT;
  -- RECOVERY-01 Task 11 (0234): the archived audio of QANDEEL's replies to the account's voice notes: queued, tracked, gone.
  INSERT INTO introduction_sharing_private.media_erasure_queue (storage_key, not_before)
  SELECT a.storage_key,
         CASE WHEN a.archive_state = 'PENDING_UPLOAD'
              THEN greatest(clock_timestamp(), a.upload_deadline + voice_private.late_upload_grace_v1())
              ELSE clock_timestamp() END
    FROM voice_private.live_reply_archives a WHERE a.user_id = p_user
  ON CONFLICT ON CONSTRAINT media_erasure_queue_pk DO NOTHING;
  INSERT INTO account_erasure_private.media_pending (deletion_id, storage_key)
  SELECT p_deletion_id, a.storage_key FROM voice_private.live_reply_archives a WHERE a.user_id = p_user
  ON CONFLICT DO NOTHING;
  DELETE FROM voice_private.live_reply_archives a WHERE a.user_id = p_user;
  DELETE FROM public.conversation_turn_voice_sources vs WHERE vs.user_id = p_user;
  -- S8B-03 (0186, §4.6 rule 10): the transcription state and its provider attempts leave with their recordings.
  DELETE FROM voice_private.note_transcription_attempts a WHERE a.recording_id = ANY (v_recordings);
  DELETE FROM voice_private.note_transcriptions n WHERE n.recording_id = ANY (v_recordings);
  DELETE FROM voice_private.recording_gaps g WHERE g.recording_id = ANY (v_recordings);
  DELETE FROM voice_private.recording_objects o WHERE o.recording_id = ANY (v_recordings);
  DELETE FROM voice_private.recordings r WHERE r.id = ANY (v_recordings);
  RETURN v_keys;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 7. VOICE_RECORDING_V4 — K-01 … K-15, one row per line, in order: V3 with K-03 and K-08 replaced (K-03 is the Product Owner's
--    approved wording of 2026-12-12). install_consent_text_v1 (0183) makes V3 historical and V4 current. V1, V2 and V3 are
--    untouched. The deploy guard pins the digests; apps/api/src/voice-media/voice-consent-text.ts carries the same rows.
-- ---------------------------------------------------------------------------------------------------------------------
SELECT voice_private.install_consent_text_v1(
  'VOICE_RECORDING_V4',
  $consent_ar$التسجيل الصوتي وصوت قنديل
تُحفظ كل رسالة صوتية تُرسل إلى قنديل تسجيلًا صوتيًا. وإذا استخدمت المكالمات مع قنديل عند توفرها، تُحفظ كل مكالمة تسجيلًا صوتيًا يشمل صوت قنديل كما سُمع فيها.
تُحفظ رسائلك الصوتية وردود قنديل الصوتية ضمن سجل المحادثة، وتظل متاحة للاستماع إليها ما دامت الرسائل موجودة. تُحفظ تسجيلات المكالمات الصوتية لمدة 30 يومًا من تاريخ بدء المكالمة، ثم تُحذف تلقائيًا. يمكنك حذف رسائلك وبياناتك وفق خيارات الحذف والخصوصية المتاحة في التطبيق.
يُحوَّل الكلام إلى نص يفهمه قنديل ويرد عليه، ويمكن الاستماع إلى التسجيل طوال مدة حفظه.
عندما يصبح الصوت متاحًا في إعادة عرض المحادثة، يمكن استخدام التسجيل فيها خلال مدة حفظه، وبطلب منك فقط.
يبقى النص المستخرج في المحادثة بعد حذف التسجيل أو انتهاء مدته، ويبقى ما تذكّره قنديل منه حتى يُصحَّح أو يُطلب نسيانه.
تحوّل خدمة Speechmatics الكلام إلى نص. أثناء تسجيل رسالة صوتية يُرسل صوتك إليها مباشرةً لتحويله لحظيًا، قبل الضغط على «إرسال»، ليصل الرد أسرع؛ ووفق شروطها تعالج هذا الصوت اللحظي في الذاكرة دون حفظه. وبعد الإرسال قد يُرسل إليها التسجيل المحفوظ أيضًا لتحويله، ويطلب قنديل منها حذفه بعد التحويل مباشرة. ولم يأذن لها قنديل باستخدام صوتك في تدريب نماذجها. وإذا ألغيت الرسالة قبل إرسالها، لا يُنشئ قنديل منها رسالة ولا يتذكر منها شيئًا، أما ما وصل إلى الخدمة قبل الإلغاء فيكون قد عولج بالفعل.
عندما ترسل رسالة صوتية، يرد قنديل بصوته تلقائيًا: يُرسل نص الرد إلى Google لتحويله إلى صوت أثناء كتابته. ويحدث ذلك أيضًا عند الضغط على «استمع»، وفي المكالمات عند توفرها. ولا تُرسل تسجيلاتك إلى Google. وقد يتضمن نص الرد شيئًا مما قلته. ويُحفظ صوت رد قنديل على رسالتك الصوتية ضمن سجل المحادثة، ويظل متاحًا للاستماع إليه ما دامت الرسالة موجودة.
لا تستخدم Google هذا النص لتدريب نماذجها. وقد تحتفظ بالنصوص التي ترصدها أنظمتها كإساءة استخدام محتملة مدة تصل إلى 90 يومًا، وقد يراجعها موظفون مخوّلون لديها وفق شروط خدمتها.
لا يراجع أحد في قنديل تسجيلاتك أو محتواك الصوتي.
قد يلتقط التسجيل أصواتًا قريبة.
النسخة التي تُنزَّل أو تُشارَك تخرج من قنديل ولا يمكن استرجاعها.
يمكن سحب الموافقة في أي وقت من الإعدادات. سحبها يوقف الرسائل الصوتية الجديدة والردود الصوتية والمكالمات و«استمع»، ولا يحذف التسجيلات الحالية.
أوافق وأتابع
ليس الآن$consent_ar$,
  $consent_en$Voice recording and Qandeel's voice
Each voice message sent to Qandeel is kept as an audio recording. If you use calls with Qandeel once they're available, each call is kept as an audio recording that includes Qandeel's voice as heard in it.
Your voice messages and Qandeel's voice replies are kept in the conversation history and stay available to listen to for as long as the messages exist. Voice call recordings are kept for 30 days from the start of the call, then deleted automatically. You can delete your messages and your data with the deletion and privacy options in the app.
Speech is converted to text that Qandeel understands and replies to, and the recording can be listened to while it's kept.
When audio becomes available in Conversation replay, a recording can be used in it while it's kept, and only when you ask.
The transcribed text stays in the conversation after the recording is deleted or expires, and what Qandeel remembers from it stays until it's corrected or forgotten on request.
Speechmatics converts speech to text. While you record a voice message, your voice is streamed to it for live conversion, before you press Send, so the reply comes faster; under its terms, it processes this live audio in memory without storing it. After you send, the saved recording may also be sent to it for conversion, and Qandeel asks it to delete that recording right after conversion. Qandeel hasn't allowed it to use your audio to train its models. If you cancel a message before sending it, Qandeel creates no message and remembers nothing from it, but whatever already reached the service before you cancelled has already been processed.
When you send a voice message, Qandeel replies in its voice automatically: the text of its reply is sent to Google to turn it into speech as it's written. This also happens when you press Listen, and in calls once they're available. Your recordings aren't sent to Google. The reply text may include something you said. Qandeel's voice reply to your voice message is kept in the conversation history and stays available to listen to for as long as the message exists.
Google doesn't use this text to train its models. It may keep text its systems flag as possible misuse for up to 90 days, and authorized Google staff may review it under Google's service terms.
No one at Qandeel reviews your recordings or voice content.
A recording may capture nearby voices.
A downloaded or shared copy leaves Qandeel and cannot be recalled.
Consent can be withdrawn at any time in Settings. Withdrawing it stops new voice messages, spoken replies, calls and Listen, and doesn't delete existing recordings.
Agree and continue
Not now$consent_en$);

-- ---------------------------------------------------------------------------------------------------------------------
-- 8. ACCOUNT ERASURE COVERAGE: the archive rows leave with the voice module (erase_voice_v1).
-- ---------------------------------------------------------------------------------------------------------------------
INSERT INTO account_erasure_private.coverage_registry (relation, coverage) VALUES
    ('voice_private.live_reply_archives', 'VOICE');

-- ---------------------------------------------------------------------------------------------------------------------
-- 9. OWNERSHIP, RLS AND ACL.
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  rel text;
  fn text;
  r text;
BEGIN
  FOREACH rel IN ARRAY ARRAY['voice_private.live_reply_archives'] LOOP
    EXECUTE format('ALTER TABLE %s OWNER TO postgres', rel);
    EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', rel);
    EXECUTE format('REVOKE ALL ON TABLE %s FROM PUBLIC', rel);
    FOREACH r IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN EXECUTE format('REVOKE ALL ON TABLE %s FROM %I', rel, r); END IF;
    END LOOP;
  END LOOP;
  FOREACH fn IN ARRAY ARRAY[
    'voice_private.queue_reply_archive_key_v1()',
    'voice_private.live_reply_note_permanent_v1(uuid,uuid)',
    'voice_private.forget_note_replies_v1()',
    'public.server_claim_live_reply_archives_v1(integer)',
    'public.server_read_live_reply_archive_source_v1(uuid,text,integer)',
    'public.server_accept_live_reply_archive_v1(uuid,text,bigint)',
    'public.server_read_live_reply_archive_v1(uuid,uuid)',
    'public.server_read_session_voice_replies_v1(uuid,uuid,uuid[])'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
    FOREACH r IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN EXECUTE format('REVOKE ALL ON FUNCTION %s FROM %I', fn, r); END IF;
    END LOOP;
    IF fn LIKE 'public.server\_%' AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', fn);
    END IF;
  END LOOP;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 10. DEPLOY GUARD: V4 current and exactly the approved rows; V3, V2 and V1 historical and unchanged.
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
BEGIN
  IF (SELECT count(*) FROM voice_private.consent_texts) <> 4
     OR (SELECT count(*) FROM voice_private.consent_texts t WHERE t.is_current) <> 1
     OR NOT EXISTS (SELECT 1 FROM voice_private.consent_texts t
                     WHERE t.purpose = 'VOICE_RECORDING' AND t.version = 'VOICE_RECORDING_V4' AND t.is_current
                       AND t.text_ar_sha256 = 'acb1f064ac8a53b90a0e081ad98b7b70508ac565db57a6835f3ec941ff4a64f6'
                       AND t.text_en_sha256 = '6941d721e1c53e03bfa8c7bbbac1cdb6da8d3548e5e77b63489241c85f50c731')
     OR NOT EXISTS (SELECT 1 FROM voice_private.consent_texts t
                     WHERE t.purpose = 'VOICE_RECORDING' AND t.version = 'VOICE_RECORDING_V3' AND NOT t.is_current
                       AND t.text_ar_sha256 = '2550241d69c0cf2fc510c3b09e9fa857012ad4fe0360e3febb2b0d7452e0226b'
                       AND t.text_en_sha256 = 'b593945f15f8e0858e35befeef191d89273ab3149cdee28cd5fbcda3e080bec9') THEN
    RAISE EXCEPTION 'RECOVERY-01 Task 11: VOICE_RECORDING_V4 must be the current approved text and V3 historical and unchanged';
  END IF;
END$$;

COMMIT;
