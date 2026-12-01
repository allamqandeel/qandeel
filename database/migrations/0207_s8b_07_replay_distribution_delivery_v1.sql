-- S8B-07 CP2-B — delivering the finished Replay video: saved to the phone, shared outside QANDEEL, or published in the
-- PUBLIC WORLD, under the Product Owner's "S8B-07 CP2-B — FINAL EXECUTION AUTHORIZATION" (2026-11-30: P-1 – P-9 and the
-- binding controls A – F) and contract v0.2 FINAL with its annex. Not hosted: every voice gate stays DISABLED,
-- REPLAY_AUDIO_DISTRIBUTION with them, and both I-06C seams stay fail-closed in production, so nothing here can be reached
-- anywhere but in a disposable proof database (QAN-BL-PRIV-06 is unchanged).
--
-- ## What is added
--
--   A. The 0104 descriptor's policy pin, widened by the ONE V2 tuple of 0195 (a V2 Replay's sanitized descriptor states
--      the medium, text and timing truths its render contract is bound to). The V1 tuple and the other nine policies are
--      unchanged; nothing else of I-06C is touched.
--   B. voice_private.export_audio_fingerprints (contract §6, P-4): per part of an export's audio, written by the media
--      worker from the file it just encoded (no decode, ~200 bytes): the kept AAC units' count and chained digest, the
--      AudioSpecificConfig's digest and (part 1) the priming unit's digest, bound to the set, the export package, the
--      version and the layout. ONE deadline, moving only EARLIER (the guard, as 0196's due_at):
--        valid_until    the publish check's: least(created + 6 h, first release + 1 h); now on a failed set or a lost
--                       source. The sweep deletes a row past it. A COMMITTED publish deletes its set's fingerprints in
--                       the same transaction (contract §6): the object's sha256 is then its anchor, and no other
--                       PUBLISH package can take that set (a new publish needs a new export).
--   B′. voice_private.export_delivery_windows (the Product Owner's D2 decision (a), 2026-11-30): the working copy's
--      deadline, kept APART from the fingerprints so a publish's commit can delete them while the copy may still be saved
--      or shared. One row per export set, written with its first fingerprint and bound to the same owner, export package,
--      version and layout (a mismatch refuses the fingerprint); no content.
--        deliver_until  the working copy's (P-1): the first release + 1 h (the release is the phone's DONE); now on a
--                       failed set or a lost source. NULL before the release: there is no finished video to deliver.
--                       Moves only EARLIER and never back to NULL (its guard). The sweep deletes the row past it, or
--                       6 h after its creation if never released.
--      The 0196 completion is replaced (CREATE OR REPLACE, the same signature) so a REPLAY_EXPORT part with no
--      fingerprint never becomes READY (its set FAILS DECODE_FAILED); the 0196 release is replaced so an export set's
--      release (even after its parts' 58 minutes) stamps both deadlines.
--   C. voice_private.distribution_delivery_evidence (§4, P-2): one row per delivery command, the four bounded words
--      only — SAVED_TO_DEVICE, SHARE_COMPLETED, HANDED_TO_SHARE_SHEET from the phone; PUBLISHED from the server alone.
--      No target app, component, recipient, path, URL, file name or content exists to be written.
--   D. The public video (§7 and annex B). The phone streams the sanitized file to the Replay Media Service, which checks
--      it in the same pass (size, sha256, the MP4 and its V1 sanitization, the audio against B) and writes it ONCE, under
--      a server-only key no client can address, to the private bucket:
--        voice_private.public_media_uploads    RESERVED → VERIFYING → VERIFIED → COMMITTED; REFUSED, CANCELLED, EXPIRED.
--                                              Idempotent on (user, command); the reservation's end is
--                                              least(now + 30 min, the fingerprints' valid_until) and never moves.
--        each attempt has its own key (`replay-public/<attempt>`), entered in the ledger BEFORE its first byte and held
--        while the attempt's 60 s lease lives: a key is written by one attempt only, so no object is ever replaced
--        after VERIFIED, and an erased key can never be written again (no attempt id is ever reused, and no key is
--        claimed for erasure until 120 s after its last lease);
--        voice_private.public_media_objects    the committed video of one PUBLISH package: ATTACHED, then WITHDRAWN.
--        voice_private.public_media_erasures   the ledger: DELETE then HEAD 404 proves each key erased (0196's rule).
--      The media is attached BEFORE the I-06C publication; it is served only while the I-06C public resolver answers
--      the viewer AND the package's approvals are all effective AND the object is ATTACHED, every byte range asked
--      again (no signed URL is ever given to a viewer). The sweep withdraws and erases an object whose publication is
--      gone (approvals withdrawn, ABSENT_FROM_PUBLIC_WORLD, F05, consent) or never came within one hour of attaching;
--      the account's erasure removes every row, and each removed key is due at once. The source's later end does not
--      remove a published video (PRIV-06, §7).
--   E. The live call first (control D): no reservation, attempt, heartbeat or commit while the person has a live call;
--      an attempt's heartbeat refuses the moment one starts, so the upload stops.
--   F. The creator's own path (G-1; the Product Owner's "G-1 FINAL AUTHORIZATION", 2026-11-30; section 10b): four
--      public SECURITY INVOKER wrappers for `authenticated`, each one line into a replay_private SECURITY DEFINER that
--      calls the frozen I-06C / I-05A primitives unchanged, the human from auth.uid() alone (S7-01's pattern): the
--      availability hint; a package per destination (DOWNLOAD for «إنشاء فيديو», SHARE_EXTERNALLY for «مشاركة», PUBLISH
--      after the explicit confirmation, its Public draft through S5-02, READY through I-05A); the publication, only once the
--      video is attached; and «إلغاء النشر», never gated. No grant on a frozen primitive changes; no service role.
--
-- ## What 0196 functions are replaced (CREATE OR REPLACE, the same signatures; every other path byte for byte as it was)
--
--   public.server_complete_transient_media_job_v1   + a REPLAY_EXPORT part needs its fingerprint (B)
--   public.server_release_transient_media_v1        + an export set's release stamps its fingerprints' deadlines (B)
--
-- ## What is deliberately NOT here
--
--   No gate is opened; neither I-06C seam, no I-06C function and no Public function is changed; no trigger on any
--   public relation; no public replay* relation (the Replay census stays 36) and no public function named replay but F's four; no
--   advisory or table lock; no dynamic SQL in a function; no signed URL, multipart upload or hosted bucket; no grant
--   on any frozen I-06C or I-05A primitive (the creator reaches them only through F); no audience choice and no viewing
--   surface in Public World (G-2: QAN-BL-REPLAY-PUB-01, before S8B-07 closes).

BEGIN;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE DESCRIPTOR'S POLICY PIN (A): the V1 tuple, or the V2 tuple of 0195 exactly.
-- ---------------------------------------------------------------------------------------------------------------------
ALTER TABLE public.replay_distribution_export_descriptors DROP CONSTRAINT replay_distribution_export_descriptors_policy_check;
ALTER TABLE public.replay_distribution_export_descriptors ADD CONSTRAINT replay_distribution_export_descriptors_policy_check CHECK (
        ((source_medium_class = 'ORIGINAL_TEXT_ONLY' AND exact_text_policy = 'EXACT_SOURCE_TEXT'
            AND timing_integrity_policy = 'PRESENTATION_PACING_DECLARED')
      OR (source_medium_class = 'ORIGINAL_MEDIA_PRESERVED' AND exact_text_policy = 'EXACT_SOURCE_TEXT_AUDIO_TRANSCRIPT_DERIVED'
            AND timing_integrity_policy = 'ORIGINAL_SOURCE_CLOCK_WITH_DECLARED_TEXT_PACING'))
    AND original_medium_policy = 'PRESERVE_ORIGINAL_MEDIUM_ONLY'
    AND semantic_cut_policy = 'WHOLE_ITEM_ONLY_PROVEN_SAFE'
    AND temporal_gap_policy = 'PERCEPTIBLE_DISCONTINUITY_REQUIRED'
    AND analytical_projection_policy = 'BOUND_HISTORICAL_PROJECTION_DIGEST'
    AND camera_emphasis_policy = 'EMPHASIS_WITHOUT_MEANING_CREATION'
    AND motion_policy = 'EXPLANATORY_MOTION_ONLY'
    AND caption_policy = 'DERIVED_CAPTION_DISTINCT_FROM_SOURCE'
    AND accessibility_parity_policy = 'EQUIVALENT_TRUTH_REQUIRED'
    AND reduced_motion_parity_policy = 'EQUIVALENT_TRUTH_REQUIRED'
    AND editorial_annotation_policy = 'NO_EDITORIAL_ANNOTATION');

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. THE EXPORT'S AUDIO FINGERPRINT (B).
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE voice_private.export_audio_fingerprints (
    artifact_id uuid NOT NULL,
    user_id uuid NOT NULL,
    package_id uuid NOT NULL,
    set_id uuid NOT NULL,
    part_ordinal integer NOT NULL,
    part_count integer NOT NULL,
    replay_version_id uuid NOT NULL,
    layout_digest text NOT NULL,
    part_start_ms bigint NOT NULL,
    part_length_ms bigint NOT NULL,
    presentation_ms bigint NOT NULL,
    kept_units integer NOT NULL,
    kept_digest text NOT NULL,
    asc_digest text NOT NULL,
    preroll_units integer NOT NULL,
    preroll_digest text,
    created_at timestamptz NOT NULL,
    valid_until timestamptz NOT NULL,
    -- artifact_id names the part's artifact but is NOT a foreign key: 0196's law V-16 is that no relation references a
    -- transient file. The row is written under the part's own lease (the artifact is checked there), lives only to its
    -- own deadlines (<= 6 h, while an artifact row outlives its erasure by 24 h) and goes with the account (user_fk).
    CONSTRAINT export_audio_fingerprints_pk PRIMARY KEY (artifact_id),
    CONSTRAINT export_audio_fingerprints_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE,
    CONSTRAINT export_audio_fingerprints_set_part_key UNIQUE (set_id, part_ordinal),
    CONSTRAINT export_audio_fingerprints_digest_check CHECK (
        kept_digest ~ '^sha256:[0-9a-f]{64}$' AND asc_digest ~ '^sha256:[0-9a-f]{64}$' AND layout_digest ~ '^sha256:[0-9a-f]{64}$'
        AND (preroll_digest IS NULL OR preroll_digest ~ '^sha256:[0-9a-f]{64}$')),
    CONSTRAINT export_audio_fingerprints_part_check CHECK (
        part_ordinal BETWEEN 1 AND part_count AND part_start_ms >= 0 AND part_length_ms > 0
        AND part_start_ms + part_length_ms <= presentation_ms AND kept_units > 0
        AND ((part_ordinal = 1) = (preroll_digest IS NOT NULL)) AND preroll_units >= 0
        AND (part_ordinal = 1 OR preroll_units = 0)),
    -- EXPORT_FINGERPRINT_MAX_AGE (control A): 6 h, a pre-production review item, never a Replay length limit.
    CONSTRAINT export_audio_fingerprints_age_check CHECK (valid_until <= created_at + interval '6 hours')
);
CREATE INDEX export_audio_fingerprints_user_idx ON voice_private.export_audio_fingerprints (user_id);
CREATE INDEX export_audio_fingerprints_live_idx ON voice_private.export_audio_fingerprints (valid_until);

-- B′. The working copy's deadline, one row per export set (D2 (a)): no content, only its binding and its deadline.
CREATE TABLE voice_private.export_delivery_windows (
    set_id uuid NOT NULL,
    user_id uuid NOT NULL,
    package_id uuid NOT NULL,
    replay_version_id uuid NOT NULL,
    layout_digest text NOT NULL,
    created_at timestamptz NOT NULL,
    deliver_until timestamptz,
    -- set_id names the transient set but is NOT a foreign key (0196's V-16, as the fingerprints above).
    CONSTRAINT export_delivery_windows_pk PRIMARY KEY (set_id),
    CONSTRAINT export_delivery_windows_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE,
    CONSTRAINT export_delivery_windows_digest_check CHECK (layout_digest ~ '^sha256:[0-9a-f]{64}$'),
    CONSTRAINT export_delivery_windows_deadline_check CHECK (deliver_until IS NULL OR deliver_until > created_at)
);
CREATE INDEX export_delivery_windows_user_idx ON voice_private.export_delivery_windows (user_id);

CREATE FUNCTION voice_private.guard_export_delivery_window_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.set_id <> OLD.set_id OR NEW.user_id <> OLD.user_id OR NEW.package_id <> OLD.package_id
     OR NEW.replay_version_id <> OLD.replay_version_id OR NEW.layout_digest <> OLD.layout_digest
     OR NEW.created_at <> OLD.created_at
     OR (OLD.deliver_until IS NOT NULL AND (NEW.deliver_until IS NULL OR NEW.deliver_until > OLD.deliver_until)) THEN
    RAISE EXCEPTION 'EXPORT_DELIVERY_WINDOW_IMMUTABLE' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END$$;
CREATE TRIGGER export_delivery_windows_guard BEFORE UPDATE ON voice_private.export_delivery_windows
    FOR EACH ROW EXECUTE FUNCTION voice_private.guard_export_delivery_window_v1();

CREATE FUNCTION voice_private.guard_export_audio_fingerprint_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.artifact_id <> OLD.artifact_id OR NEW.user_id <> OLD.user_id OR NEW.package_id <> OLD.package_id
     OR NEW.set_id <> OLD.set_id OR NEW.part_ordinal <> OLD.part_ordinal OR NEW.part_count <> OLD.part_count
     OR NEW.replay_version_id <> OLD.replay_version_id OR NEW.layout_digest <> OLD.layout_digest
     OR NEW.part_start_ms <> OLD.part_start_ms OR NEW.part_length_ms <> OLD.part_length_ms
     OR NEW.presentation_ms <> OLD.presentation_ms OR NEW.kept_units <> OLD.kept_units
     OR NEW.kept_digest <> OLD.kept_digest OR NEW.asc_digest <> OLD.asc_digest OR NEW.preroll_units <> OLD.preroll_units
     OR NEW.preroll_digest IS DISTINCT FROM OLD.preroll_digest OR NEW.created_at <> OLD.created_at
     OR NEW.valid_until > OLD.valid_until THEN
    RAISE EXCEPTION 'EXPORT_FINGERPRINT_IMMUTABLE' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END$$;
CREATE TRIGGER export_audio_fingerprints_guard BEFORE UPDATE ON voice_private.export_audio_fingerprints
    FOR EACH ROW EXECUTE FUNCTION voice_private.guard_export_audio_fingerprint_v1();

-- A failed export set, or one whose source ended, delivers and publishes nothing from now on.
CREATE FUNCTION voice_private.export_fingerprint_on_set_end_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.owner_kind = 'REPLAY_EXPORT' AND NEW.job_state IS DISTINCT FROM OLD.job_state
     AND (NEW.job_state = 'FAILED'
          OR (NEW.job_state = 'EXPIRED'
              AND NOT voice_private.transient_source_readable_v1(NEW.user_id, NEW.owner_kind, NEW.subject_id))) THEN
    UPDATE voice_private.export_audio_fingerprints f
       SET valid_until = least(f.valid_until, clock_timestamp())
     WHERE f.set_id = NEW.set_id;
    UPDATE voice_private.export_delivery_windows w
       SET deliver_until = least(coalesce(w.deliver_until, clock_timestamp()), clock_timestamp())
     WHERE w.set_id = NEW.set_id;
  END IF;
  RETURN NEW;
END$$;
CREATE TRIGGER transient_media_artifacts_export_end AFTER UPDATE OF job_state ON voice_private.transient_media_artifacts
    FOR EACH ROW EXECUTE FUNCTION voice_private.export_fingerprint_on_set_end_v1();

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. THE DELIVERY EVIDENCE (C).
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE voice_private.distribution_delivery_evidence (
    user_id uuid NOT NULL,
    command_id uuid NOT NULL,
    package_id uuid NOT NULL,
    destination_action text NOT NULL,
    outcome text NOT NULL,
    recorded_at timestamptz NOT NULL,
    CONSTRAINT distribution_delivery_evidence_pk PRIMARY KEY (user_id, command_id),
    CONSTRAINT distribution_delivery_evidence_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE,
    CONSTRAINT distribution_delivery_evidence_outcome_check CHECK (
        (destination_action = 'DOWNLOAD' AND outcome = 'SAVED_TO_DEVICE')
     OR (destination_action = 'SHARE_EXTERNALLY' AND outcome IN ('SHARE_COMPLETED', 'HANDED_TO_SHARE_SHEET'))
     OR (destination_action = 'PUBLISH_TO_PUBLIC_WORLD' AND outcome = 'PUBLISHED'))
);
CREATE INDEX distribution_delivery_evidence_package_idx ON voice_private.distribution_delivery_evidence (package_id);

CREATE FUNCTION voice_private.guard_distribution_delivery_evidence_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'DELIVERY_EVIDENCE_IMMUTABLE' USING ERRCODE = '42501';
END$$;
CREATE TRIGGER distribution_delivery_evidence_guard BEFORE UPDATE ON voice_private.distribution_delivery_evidence
    FOR EACH ROW EXECUTE FUNCTION voice_private.guard_distribution_delivery_evidence_v1();

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. THE PUBLIC VIDEO (D): the upload, the object, the ledger.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE voice_private.public_media_uploads (
    id uuid NOT NULL,
    user_id uuid NOT NULL,
    command_id uuid NOT NULL,
    package_id uuid NOT NULL,
    set_id uuid NOT NULL,
    replay_version_id uuid NOT NULL,
    byte_size bigint NOT NULL,
    sha256 text NOT NULL,
    upload_state text NOT NULL,
    refusal text,
    attempt_id uuid,
    attempt_until timestamptz,
    attempts integer NOT NULL DEFAULT 0,
    storage_key text,
    created_at timestamptz NOT NULL,
    expires_at timestamptz NOT NULL,
    verified_at timestamptz,
    terminal_at timestamptz,
    media_id uuid,
    CONSTRAINT public_media_uploads_pk PRIMARY KEY (id),
    CONSTRAINT public_media_uploads_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE,
    CONSTRAINT public_media_uploads_command_key UNIQUE (user_id, command_id),
    CONSTRAINT public_media_uploads_state_check CHECK (upload_state IN
        ('RESERVED', 'VERIFYING', 'VERIFIED', 'COMMITTED', 'REFUSED', 'CANCELLED', 'EXPIRED')),
    -- PUBLIC_MEDIA_UPLOAD_MAX_BYTES (control A): 4 GiB, a pre-production review item; past it, FILE_TOO_LARGE.
    CONSTRAINT public_media_uploads_size_check CHECK (byte_size BETWEEN 1 AND 4294967296),
    CONSTRAINT public_media_uploads_digest_check CHECK (sha256 ~ '^sha256:[0-9a-f]{64}$'),
    CONSTRAINT public_media_uploads_refusal_check CHECK ((upload_state = 'REFUSED') = (refusal IS NOT NULL)
        AND (refusal IS NULL OR refusal IN ('SIZE', 'DIGEST', 'STRUCTURE', 'NOT_FASTSTART', 'MOOV_TOO_LARGE', 'SANITIZATION',
             'VIDEO_FORMAT', 'VIDEO_TIMING', 'AUDIO_FORMAT', 'AUDIO_TIMING', 'SAMPLE_LAYOUT', 'AUDIO_MISMATCH', 'ATTEMPTS'))),
    CONSTRAINT public_media_uploads_attempt_check CHECK (attempts BETWEEN 0 AND 5
        AND (upload_state <> 'VERIFYING' OR (attempt_id IS NOT NULL AND attempt_until IS NOT NULL))),
    CONSTRAINT public_media_uploads_key_check CHECK (storage_key IS NULL OR storage_key ~ '^replay-public/[0-9a-f-]{36}$'),
    CONSTRAINT public_media_uploads_verified_check CHECK (
        (upload_state IN ('VERIFIED', 'COMMITTED')) <= (storage_key IS NOT NULL AND verified_at IS NOT NULL)
        AND (upload_state = 'COMMITTED') = (media_id IS NOT NULL)),
    CONSTRAINT public_media_uploads_expiry_check CHECK (expires_at > created_at AND expires_at <= created_at + interval '30 minutes'),
    CONSTRAINT public_media_uploads_terminal_check CHECK (
        (upload_state IN ('COMMITTED', 'REFUSED', 'CANCELLED', 'EXPIRED')) = (terminal_at IS NOT NULL))
);
CREATE INDEX public_media_uploads_live_idx ON voice_private.public_media_uploads (expires_at)
    WHERE upload_state IN ('RESERVED', 'VERIFYING', 'VERIFIED');
CREATE INDEX public_media_uploads_attempt_idx ON voice_private.public_media_uploads (attempt_id);

CREATE TABLE voice_private.public_media_objects (
    id uuid NOT NULL,
    user_id uuid NOT NULL,
    package_id uuid NOT NULL,
    upload_id uuid NOT NULL,
    storage_key text NOT NULL,
    byte_size bigint NOT NULL,
    sha256 text NOT NULL,
    sanitization_contract_id text NOT NULL,
    media_state text NOT NULL,
    verified_at timestamptz NOT NULL,
    attached_at timestamptz NOT NULL,
    published_at timestamptz,
    withdrawn_at timestamptz,
    withdrawal_reason text,
    checked_at timestamptz,
    CONSTRAINT public_media_objects_pk PRIMARY KEY (id),
    CONSTRAINT public_media_objects_user_fk FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE,
    CONSTRAINT public_media_objects_package_key UNIQUE (package_id),
    CONSTRAINT public_media_objects_key_key UNIQUE (storage_key),
    CONSTRAINT public_media_objects_key_check CHECK (storage_key ~ '^replay-public/[0-9a-f-]{36}$'),
    CONSTRAINT public_media_objects_size_check CHECK (byte_size BETWEEN 1 AND 4294967296),
    CONSTRAINT public_media_objects_digest_check CHECK (sha256 ~ '^sha256:[0-9a-f]{64}$'),
    CONSTRAINT public_media_objects_sanitization_check CHECK (sanitization_contract_id = 'QANDEEL_REPLAY_EXPORT_SANITIZATION_V1'),
    CONSTRAINT public_media_objects_state_check CHECK (
        (media_state = 'ATTACHED' AND withdrawn_at IS NULL AND withdrawal_reason IS NULL)
     OR (media_state = 'WITHDRAWN' AND withdrawn_at IS NOT NULL
         AND withdrawal_reason IN ('OWNER', 'NOT_PUBLISHED', 'PUBLICATION_ENDED')))
);

CREATE TABLE voice_private.public_media_erasures (
    storage_key text NOT NULL,
    due_at timestamptz NOT NULL,
    held_until timestamptz,
    erased_at timestamptz,
    erasure_late_at timestamptz,
    attempts integer NOT NULL DEFAULT 0,
    lease_id uuid,
    lease_until timestamptz,
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    CONSTRAINT public_media_erasures_pk PRIMARY KEY (storage_key),
    CONSTRAINT public_media_erasures_key_check CHECK (storage_key ~ '^replay-public/[0-9a-f-]{36}$'),
    CONSTRAINT public_media_erasures_attempts_check CHECK (attempts >= 0)
);
CREATE INDEX public_media_erasures_due_idx ON voice_private.public_media_erasures (due_at) WHERE erased_at IS NULL;

CREATE FUNCTION voice_private.guard_public_media_object_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.id <> OLD.id OR NEW.user_id <> OLD.user_id OR NEW.package_id <> OLD.package_id OR NEW.upload_id <> OLD.upload_id
     OR NEW.storage_key <> OLD.storage_key OR NEW.byte_size <> OLD.byte_size OR NEW.sha256 <> OLD.sha256
     OR NEW.sanitization_contract_id <> OLD.sanitization_contract_id OR NEW.verified_at <> OLD.verified_at
     OR NEW.attached_at <> OLD.attached_at
     OR (OLD.published_at IS NOT NULL AND NEW.published_at IS DISTINCT FROM OLD.published_at)
     OR (OLD.media_state = 'WITHDRAWN' AND (NEW.media_state <> 'WITHDRAWN' OR NEW.withdrawn_at <> OLD.withdrawn_at
                                           OR NEW.withdrawal_reason <> OLD.withdrawal_reason)) THEN
    RAISE EXCEPTION 'PUBLIC_MEDIA_IMMUTABLE' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END$$;
CREATE TRIGGER public_media_objects_guard BEFORE UPDATE ON voice_private.public_media_objects
    FOR EACH ROW EXECUTE FUNCTION voice_private.guard_public_media_object_v1();

CREATE FUNCTION voice_private.guard_public_media_erasure_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.storage_key <> OLD.storage_key OR NEW.due_at > OLD.due_at
     OR (OLD.erased_at IS NOT NULL AND NEW.erased_at IS DISTINCT FROM OLD.erased_at)
     OR (OLD.erasure_late_at IS NOT NULL AND NEW.erasure_late_at IS DISTINCT FROM OLD.erasure_late_at) THEN
    RAISE EXCEPTION 'PUBLIC_MEDIA_IMMUTABLE' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END$$;
CREATE TRIGGER public_media_erasures_guard BEFORE UPDATE ON voice_private.public_media_erasures
    FOR EACH ROW EXECUTE FUNCTION voice_private.guard_public_media_erasure_v1();

-- A key the database no longer holds (an account's cascade, a purge) is due now; a committed key re-enters the ledger.
CREATE FUNCTION voice_private.public_media_key_released_v1(p_storage_key text) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF p_storage_key IS NULL THEN
    RETURN;
  END IF;
  INSERT INTO voice_private.public_media_erasures (storage_key, due_at) VALUES (p_storage_key, clock_timestamp())
  ON CONFLICT ON CONSTRAINT public_media_erasures_pk DO UPDATE SET due_at = least(public_media_erasures.due_at, clock_timestamp())
   WHERE public_media_erasures.erased_at IS NULL;
END$$;

CREATE FUNCTION voice_private.public_media_object_removed_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM voice_private.public_media_key_released_v1(OLD.storage_key);
  RETURN OLD;
END$$;
CREATE TRIGGER public_media_objects_removed AFTER DELETE ON voice_private.public_media_objects
    FOR EACH ROW EXECUTE FUNCTION voice_private.public_media_object_removed_v1();

-- An account's cascade removes its uploads: every attempt key still held is due now.
CREATE FUNCTION voice_private.public_media_upload_removed_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  UPDATE voice_private.public_media_erasures e SET due_at = least(e.due_at, clock_timestamp())
   WHERE e.erased_at IS NULL AND (e.storage_key = OLD.storage_key
         OR e.storage_key = 'replay-public/' || OLD.attempt_id::text);
  RETURN OLD;
END$$;
CREATE TRIGGER public_media_uploads_removed AFTER DELETE ON voice_private.public_media_uploads
    FOR EACH ROW EXECUTE FUNCTION voice_private.public_media_upload_removed_v1();

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. INTERNAL HELPERS (no role executes them).
-- ---------------------------------------------------------------------------------------------------------------------

-- The person's live call, the one rule of RT-1: nothing of a delivery starts or continues during one.
CREATE FUNCTION voice_private.public_media_live_call_v1(p_user_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM voice_private.calls c WHERE c.user_id = p_user_id AND c.state <> 'ENDED');
$$;

-- The export set's publish facts, when every part has its fingerprint and they agree with the set's window: the export
-- package, the version, the publish deadline and the presentation length. No row once a publish committed (its
-- fingerprints are gone), so nothing can publish that set again.
CREATE FUNCTION voice_private.export_set_fingerprints_v1(p_user_id uuid, p_set_id uuid)
RETURNS TABLE (package_id uuid, replay_version_id uuid, valid_until timestamptz, presentation_ms bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT min(f.package_id::text)::uuid, min(f.replay_version_id::text)::uuid, min(f.valid_until), min(f.presentation_ms)
    FROM voice_private.export_audio_fingerprints f
    JOIN voice_private.export_delivery_windows w
      ON w.set_id = f.set_id AND w.user_id = f.user_id AND w.package_id = f.package_id
     AND w.replay_version_id = f.replay_version_id AND w.layout_digest = f.layout_digest
   WHERE f.user_id = p_user_id AND f.set_id = p_set_id
  HAVING count(*) > 0 AND count(*) = min(f.part_count) AND count(DISTINCT f.package_id) = 1
     AND count(DISTINCT f.layout_digest) = 1 AND count(DISTINCT f.presentation_ms) = 1;
$$;

-- The working copy's facts (P-1): the export package, the version and the delivery deadline, from the set's window
-- alone, so saving and sharing outlive a publish's commit. NULL deadline before the release.
CREATE FUNCTION voice_private.export_delivery_window_v1(p_user_id uuid, p_set_id uuid)
RETURNS TABLE (package_id uuid, replay_version_id uuid, deliver_until timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT w.package_id, w.replay_version_id, w.deliver_until
    FROM voice_private.export_delivery_windows w
   WHERE w.user_id = p_user_id AND w.set_id = p_set_id;
$$;

-- A DOWNLOAD / SHARE_EXTERNALLY package the person may deliver to: the creator's own, AUTHORIZED_FOR_DELIVERY (I-06C),
-- on the export's very version.
CREATE FUNCTION voice_private.delivery_package_authorized_v1(p_user_id uuid, p_package_id uuid, p_replay_version_id uuid)
RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT p.destination_action
    FROM public.replay_distribution_package_versions p
    JOIN public.replays r ON r.id = p.replay_id AND r.created_by_user_id = p_user_id
    JOIN public.replay_distribution_authorizations z
      ON z.distribution_package_version_id = p.id AND z.distribution_state = 'AUTHORIZED_FOR_DELIVERY'
   WHERE p.id = p_package_id AND p.replay_version_id = p_replay_version_id
     AND p.destination_action IN ('DOWNLOAD', 'SHARE_EXTERNALLY');
$$;

-- A PUBLISH package the video may be attached to: the creator's own, on the export's very version, its Public bridge
-- prepared, every required approval currently effective, and not yet committed by I-06C (the media comes first).
CREATE FUNCTION voice_private.public_media_publishable_v1(p_user_id uuid, p_package_id uuid, p_replay_version_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.replay_distribution_package_versions p
      JOIN public.replays r ON r.id = p.replay_id AND r.created_by_user_id = p_user_id
      JOIN public.replay_public_distribution_artifacts a ON a.distribution_package_version_id = p.id
     WHERE p.id = p_package_id AND p.replay_version_id = p_replay_version_id
       AND p.destination_action = 'PUBLISH_TO_PUBLIC_WORLD'
       AND NOT EXISTS (SELECT 1 FROM public.replay_distribution_authorizations z WHERE z.distribution_package_version_id = p.id)
       AND NOT EXISTS (SELECT 1 FROM public.derive_replay_distribution_effective_approvals_v1(p.id) s
                        WHERE s.effective_state <> 'EFFECTIVE'));
$$;

-- Whether the package's publication stands: I-06C committed it, the canonical Public visibility shows exactly its
-- manifest, and every approval is still effective. The viewer's own admission is the public resolver's (section 9).
CREATE FUNCTION voice_private.public_media_publication_stands_v1(p_package_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.replay_distribution_authorizations z
      JOIN public.replay_public_distribution_artifacts a ON a.distribution_package_version_id = z.distribution_package_version_id
      CROSS JOIN LATERAL public.resolve_public_visibility_state_v1(a.public_experience_id) vs
     WHERE z.distribution_package_version_id = p_package_id AND z.distribution_state = 'PUBLIC_PUBLICATION_COMMITTED'
       AND vs.visibility_state = 'PUBLICLY_VISIBLE' AND vs.visible_manifest_version_id = a.public_manifest_version_id)
     AND NOT EXISTS (SELECT 1 FROM public.derive_replay_distribution_effective_approvals_v1(p_package_id) s
                      WHERE s.effective_state <> 'EFFECTIVE');
$$;

-- An upload that leaves the live states: its terminal state, and every key it holds due now.
CREATE FUNCTION voice_private.end_public_media_upload_v1(p_upload_id uuid, p_state text, p_refusal text) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_u voice_private.public_media_uploads;
BEGIN
  IF p_state NOT IN ('REFUSED', 'CANCELLED', 'EXPIRED') OR (p_state = 'REFUSED') <> (p_refusal IS NOT NULL) THEN
    RAISE EXCEPTION 'PUBLIC_MEDIA_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  UPDATE voice_private.public_media_uploads u
     SET upload_state = p_state, refusal = p_refusal, terminal_at = clock_timestamp()
   WHERE u.id = p_upload_id AND u.upload_state IN ('RESERVED', 'VERIFYING', 'VERIFIED')
  RETURNING u.* INTO v_u;
  IF FOUND THEN
    UPDATE voice_private.public_media_erasures e SET due_at = least(e.due_at, clock_timestamp())
     WHERE e.erased_at IS NULL AND (e.storage_key = v_u.storage_key OR e.storage_key = 'replay-public/' || v_u.attempt_id::text);
  END IF;
END$$;

-- An attached object withdrawn: never served again, its key due now.
CREATE FUNCTION voice_private.withdraw_public_media_v1(p_media_id uuid, p_reason text) RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_key text;
BEGIN
  UPDATE voice_private.public_media_objects m
     SET media_state = 'WITHDRAWN', withdrawn_at = clock_timestamp(), withdrawal_reason = p_reason
   WHERE m.id = p_media_id AND m.media_state = 'ATTACHED'
  RETURNING m.storage_key INTO v_key;
  IF NOT FOUND THEN
    RETURN false;
  END IF;
  PERFORM voice_private.public_media_key_released_v1(v_key);
  RETURN true;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 6. THE FINGERPRINT'S WRITE AND THE TWO 0196 REPLACEMENTS (B).
-- ---------------------------------------------------------------------------------------------------------------------

-- The worker, under the job's live lease, before the completion: the part's place comes from 0206's layout, and the
-- kept units must cover it exactly (a part before the last ends on the 64 ms grid; the last part is covered by its
-- final unit). A retried attempt of the same job may write it again before READY; a READY part's never changes.
CREATE FUNCTION public.server_record_export_audio_fingerprint_v1(p_job_id uuid, p_lease_id uuid, p_kept_units integer,
                                                                  p_kept_digest text, p_asc_digest text,
                                                                  p_preroll_units integer, p_preroll_digest text)
RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_job voice_private.transient_media_artifacts;
  v_layout voice_private.export_audio_layouts;
  v_count integer;
  v_start bigint;
  v_end bigint;
  v_samples bigint;
  v_now timestamptz := clock_timestamp();
BEGIN
  IF p_job_id IS NULL OR p_lease_id IS NULL OR p_kept_units IS NULL OR p_kept_units < 1 OR p_preroll_units IS NULL
     OR p_preroll_units < 0 OR p_kept_digest IS NULL OR p_kept_digest !~ '^sha256:[0-9a-f]{64}$'
     OR p_asc_digest IS NULL OR p_asc_digest !~ '^sha256:[0-9a-f]{64}$'
     OR (p_preroll_digest IS NOT NULL AND p_preroll_digest !~ '^sha256:[0-9a-f]{64}$') THEN
    RAISE EXCEPTION 'TRANSIENT_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT a.* INTO v_job FROM voice_private.transient_media_artifacts a WHERE a.id = p_job_id FOR UPDATE;
  IF NOT FOUND OR v_job.owner_kind <> 'REPLAY_EXPORT' OR v_job.job_state <> 'RUNNING'
     OR v_job.lease_id IS DISTINCT FROM p_lease_id OR v_job.lease_until <= v_now THEN
    RETURN false;
  END IF;
  SELECT l.* INTO v_layout FROM voice_private.export_audio_layouts l
   WHERE l.user_id = v_job.user_id AND l.package_id = v_job.subject_id;
  v_count := cardinality(v_layout.part_ends_ms);
  IF NOT FOUND OR v_job.run_ordinal > v_count THEN
    RETURN false;
  END IF;
  v_start := CASE WHEN v_job.run_ordinal = 1 THEN 0 ELSE v_layout.part_ends_ms[v_job.run_ordinal - 1] END;
  v_end := v_layout.part_ends_ms[v_job.run_ordinal];
  v_samples := (v_end - v_start) * 48;
  IF (v_job.run_ordinal < v_count AND p_kept_units::bigint * 1024 <> v_samples)
     OR (v_job.run_ordinal = v_count AND (p_kept_units::bigint * 1024 < v_samples OR (p_kept_units::bigint - 1) * 1024 >= v_samples))
     OR ((v_job.run_ordinal = 1) <> (p_preroll_digest IS NOT NULL)) OR (v_job.run_ordinal > 1 AND p_preroll_units <> 0) THEN
    RAISE EXCEPTION 'EXPORT_FINGERPRINT_MISMATCH' USING ERRCODE = 'P0001';
  END IF;
  -- The set's one window (B′): written with its first fingerprint; any later part must name the same owner, package,
  -- version and layout, or the fingerprint is refused.
  INSERT INTO voice_private.export_delivery_windows (set_id, user_id, package_id, replay_version_id, layout_digest,
      created_at, deliver_until)
  VALUES (v_job.set_id, v_job.user_id, v_job.subject_id, v_job.replay_version_id, v_layout.layout_digest, v_now, NULL)
  ON CONFLICT (set_id) DO NOTHING;
  IF NOT EXISTS (SELECT 1 FROM voice_private.export_delivery_windows w
                  WHERE w.set_id = v_job.set_id AND w.user_id = v_job.user_id AND w.package_id = v_job.subject_id
                    AND w.replay_version_id = v_job.replay_version_id AND w.layout_digest = v_layout.layout_digest
                    AND w.deliver_until IS NULL) THEN
    RAISE EXCEPTION 'EXPORT_FINGERPRINT_MISMATCH' USING ERRCODE = 'P0001';
  END IF;
  DELETE FROM voice_private.export_audio_fingerprints f WHERE f.artifact_id = v_job.id;
  INSERT INTO voice_private.export_audio_fingerprints (artifact_id, user_id, package_id, set_id, part_ordinal, part_count,
      replay_version_id, layout_digest, part_start_ms, part_length_ms, presentation_ms, kept_units, kept_digest, asc_digest,
      preroll_units, preroll_digest, created_at, valid_until)
  VALUES (v_job.id, v_job.user_id, v_job.subject_id, v_job.set_id, v_job.run_ordinal, v_count, v_job.replay_version_id,
          v_layout.layout_digest, v_start, v_end - v_start, v_layout.part_ends_ms[v_count], p_kept_units, p_kept_digest,
          p_asc_digest, p_preroll_units, p_preroll_digest, v_now, v_now + interval '6 hours');
  RETURN true;
END$$;

CREATE OR REPLACE FUNCTION public.server_complete_transient_media_job_v1(p_job_id uuid, p_lease_id uuid, p_byte_size bigint,
                                                              p_duration_ms bigint, p_pcm_digest text, p_wall_ms bigint,
                                                              p_cpu_ms bigint, p_bytes_read bigint, p_store_ops integer)
RETURNS text
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_job voice_private.transient_media_artifacts;
  v_prior text;
  v_outcome text;
BEGIN
  IF p_job_id IS NULL OR p_lease_id IS NULL THEN
    RAISE EXCEPTION 'TRANSIENT_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT a.* INTO v_job FROM voice_private.transient_media_artifacts a WHERE a.id = p_job_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN 'LEASE_LOST';
  END IF;
  IF v_job.owner_kind = 'LISTENING' THEN
    PERFORM 1 FROM voice_private.recordings r WHERE r.id = v_job.recording_id FOR SHARE;
  ELSE
    -- 0195 H's lock, inline: replay_lock_source_manifest_v1 is scoped to auth.uid() and the Replay pool has no human
    -- session, so the version's bound recordings are locked here the same way (ascending, FOR SHARE), and an early
    -- deletion (FOR UPDATE) and this completion serialize.
    PERFORM 1 FROM voice_private.recordings rec
      WHERE rec.id IN (SELECT vs.recording_id FROM public.replay_versions v
                         JOIN public.replay_source_manifest_items i ON i.manifest_version_id = v.source_manifest_version_id
                         JOIN public.conversation_units cu ON cu.id = i.personal_conversation_unit_id
                         JOIN public.conversation_turn_voice_sources vs ON vs.turn_id = cu.source_turn_id
                        WHERE v.id = v_job.replay_version_id AND i.original_medium = 'ORIGINAL_AUDIO')
      ORDER BY rec.id FOR SHARE;
  END IF;

  IF v_job.job_state <> 'RUNNING' OR v_job.lease_id IS DISTINCT FROM p_lease_id OR v_job.lease_until <= clock_timestamp() THEN
    v_outcome := 'LEASE_LOST';
  ELSIF NOT voice_private.transient_source_readable_v1(v_job.user_id, v_job.owner_kind, v_job.subject_id) THEN
    PERFORM voice_private.end_transient_set_v1(v_job.set_id, 'FAILED', 'SOURCE_UNAVAILABLE',
      voice_private.transient_source_end_instant_v1(v_job.owner_kind, v_job.subject_id));
    v_outcome := 'FAILED';
  ELSIF v_job.expires_at <= clock_timestamp() THEN
    PERFORM voice_private.end_transient_set_v1(v_job.set_id, 'EXPIRED', NULL, v_job.expires_at);
    v_outcome := 'EXPIRED';
  ELSIF p_byte_size IS NULL OR p_byte_size < 1 OR p_byte_size > 26214400 OR p_duration_ms IS NULL
        OR abs(p_duration_ms - v_job.expected_duration_ms) > 43
        OR p_pcm_digest IS NULL OR p_pcm_digest !~ '^sha256:[0-9a-f]{64}$' THEN
    PERFORM voice_private.end_transient_set_v1(v_job.set_id, 'FAILED', 'LENGTH_MISMATCH', NULL);
    v_outcome := 'FAILED';
  ELSIF v_job.owner_kind = 'REPLAY_EXPORT'
        AND NOT EXISTS (SELECT 1 FROM voice_private.export_audio_fingerprints f WHERE f.artifact_id = v_job.id) THEN
    -- S8B-07 CP2-B (0207 B): an export part the worker could not fingerprint is not a part the video can be checked
    -- against; it never becomes READY.
    PERFORM voice_private.end_transient_set_v1(v_job.set_id, 'FAILED', 'DECODE_FAILED', NULL);
    v_outcome := 'FAILED';
  ELSE
    SELECT p.pcm_digest INTO v_prior FROM voice_private.transient_media_artifacts p
     WHERE p.user_id = v_job.user_id AND p.owner_kind = v_job.owner_kind AND p.subject_id = v_job.subject_id
       AND p.run_ordinal = v_job.run_ordinal AND p.plan_digest = v_job.plan_digest AND p.id <> v_job.id
       AND p.pcm_digest IS NOT NULL
     ORDER BY p.generation DESC, p.created_at DESC LIMIT 1;
    IF v_prior IS NOT NULL AND v_prior <> p_pcm_digest THEN
      PERFORM voice_private.end_transient_set_v1(v_job.set_id, 'FAILED', 'GENERATION_MISMATCH', NULL);
      v_outcome := 'FAILED';
    ELSE
      UPDATE voice_private.transient_media_artifacts a
         SET job_state = 'READY', ready_at = clock_timestamp(), byte_size = p_byte_size, duration_ms = p_duration_ms,
             pcm_digest = p_pcm_digest, wall_ms = p_wall_ms, cpu_ms = p_cpu_ms, bytes_read = p_bytes_read,
             store_ops = p_store_ops, lease_id = NULL, lease_until = NULL
       WHERE a.id = p_job_id;
      RETURN 'READY';
    END IF;
  END IF;
  IF v_outcome = 'LEASE_LOST' THEN
    -- Another lease may hold the job; this worker's upload (if any) is erased by the re-opened key below only when the
    -- job is no longer live.
    IF v_job.job_state NOT IN ('PENDING', 'RUNNING', 'READY') THEN
      UPDATE voice_private.transient_media_erasures e SET erased_at = NULL, due_at = least(e.due_at, clock_timestamp())
       WHERE e.storage_key = v_job.storage_key;
    END IF;
    RETURN v_outcome;
  END IF;
  -- The worker is done with this file: its lease ends, and the key is (re-)opened for erasure now.
  UPDATE voice_private.transient_media_artifacts a
     SET wall_ms = coalesce(a.wall_ms, p_wall_ms), cpu_ms = coalesce(a.cpu_ms, p_cpu_ms),
         bytes_read = coalesce(a.bytes_read, p_bytes_read), store_ops = coalesce(a.store_ops, p_store_ops),
         lease_id = NULL, lease_until = NULL
   WHERE a.id = p_job_id;
  UPDATE voice_private.transient_media_erasures e SET erased_at = NULL, due_at = least(e.due_at, clock_timestamp())
   WHERE e.storage_key = v_job.storage_key;
  RETURN v_outcome;
END$$;

-- The phone leaving the record or the player: the set is RELEASED and its keys are due now; it is never read or
-- reused again (CA-07B-1 point 2). Another person's artifact: no row. S8B-07 CP2-B (0207 B): an export set's release is
-- the phone's DONE, so its fingerprints' deadlines are stamped (each only ever earlier), even when the parts' 58 minutes
-- already ended the set.
CREATE OR REPLACE FUNCTION public.server_release_transient_media_v1(p_user_id uuid, p_artifact_id uuid)
RETURNS TABLE (job_state text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_a voice_private.transient_media_artifacts;
BEGIN
  IF p_user_id IS NULL OR p_artifact_id IS NULL THEN
    RAISE EXCEPTION 'TRANSIENT_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT a.* INTO v_a FROM voice_private.transient_media_artifacts a
   WHERE a.id = p_artifact_id AND a.user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN;
  END IF;
  PERFORM voice_private.end_transient_set_v1(v_a.set_id, 'RELEASED', NULL, NULL);
  IF v_a.owner_kind = 'REPLAY_EXPORT' THEN
    UPDATE voice_private.export_audio_fingerprints f
       SET valid_until = least(f.valid_until, clock_timestamp() + interval '1 hour')
     WHERE f.set_id = v_a.set_id AND f.user_id = p_user_id;
    UPDATE voice_private.export_delivery_windows w
       SET deliver_until = least(coalesce(w.deliver_until, clock_timestamp() + interval '1 hour'), clock_timestamp() + interval '1 hour')
     WHERE w.set_id = v_a.set_id AND w.user_id = p_user_id;
  END IF;
  RETURN QUERY SELECT a.job_state FROM voice_private.transient_media_artifacts a WHERE a.id = p_artifact_id;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 7. THE DESTINATIONS, THE CHECK BEFORE A DELIVERY AND THE EVIDENCE AFTER IT (P-1, P-2, P-7).
-- ---------------------------------------------------------------------------------------------------------------------

-- The destinations a finished export may go to now. A closed gate, an export that is not the person's, or one whose
-- source is gone: no row (the phone shows no destination at all; production answers nothing).
CREATE FUNCTION public.server_read_export_destinations_v1(p_user_id uuid, p_set_id uuid)
RETURNS TABLE (package_id uuid, destination_action text, destination_state text, deliverable_for_ms bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_set record;
  v_valid timestamptz;
  v_for bigint;
BEGIN
  IF p_user_id IS NULL OR p_set_id IS NULL THEN
    RAISE EXCEPTION 'PUBLIC_MEDIA_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT s.* INTO v_set FROM voice_private.export_delivery_window_v1(p_user_id, p_set_id) s;
  -- A new PUBLISH is offered only while the set's fingerprints stand (none after a committed publish).
  SELECT s.valid_until INTO v_valid FROM voice_private.export_set_fingerprints_v1(p_user_id, p_set_id) s;
  IF v_set.package_id IS NULL OR v_set.deliver_until IS NULL OR v_set.deliver_until <= clock_timestamp()
     OR NOT voice_private.capability_enabled_v1('REPLAY_AUDIO_DISTRIBUTION')
     OR NOT voice_private.transient_source_readable_v1(p_user_id, 'REPLAY_EXPORT', v_set.package_id) THEN
    RETURN;
  END IF;
  v_for := floor(extract(epoch FROM (v_set.deliver_until - clock_timestamp())) * 1000)::bigint;
  RETURN QUERY
    SELECT p.id, p.destination_action,
           CASE WHEN p.destination_action <> 'PUBLISH_TO_PUBLIC_WORLD' THEN 'AUTHORIZED'
                WHEN m.media_state = 'ATTACHED' AND voice_private.public_media_publication_stands_v1(p.id) THEN 'PUBLISHED'
                WHEN m.media_state = 'ATTACHED' THEN 'ATTACHED'
                ELSE 'PUBLISHABLE' END,
           v_for
      FROM public.replay_distribution_package_versions p
      JOIN public.replays r ON r.id = p.replay_id AND r.created_by_user_id = p_user_id
      LEFT JOIN voice_private.public_media_objects m ON m.package_id = p.id AND m.user_id = p_user_id
     WHERE p.replay_version_id = v_set.replay_version_id
       AND ((p.destination_action IN ('DOWNLOAD', 'SHARE_EXTERNALLY')
             AND voice_private.delivery_package_authorized_v1(p_user_id, p.id, v_set.replay_version_id) IS NOT NULL)
         OR (p.destination_action = 'PUBLISH_TO_PUBLIC_WORLD'
             AND ((m.media_state = 'ATTACHED')
                  OR (m.id IS NULL AND v_valid IS NOT NULL AND v_valid > clock_timestamp()
                      AND voice_private.public_media_publishable_v1(p_user_id, p.id, v_set.replay_version_id)))))
     ORDER BY p.destination_action, p.package_revision DESC;
END$$;

-- Before every delivery from the working copy (P-1): the owner, the export's source still CURRENT and its gate open, the
-- destination package authorized on the export's very version, and the server-known deadline. `reason` is
-- SOURCE_UNAVAILABLE only when the source is proven gone (the phone then deletes its copy), otherwise NOT_AUTHORIZED.
CREATE FUNCTION public.server_check_export_delivery_v1(p_user_id uuid, p_set_id uuid, p_package_id uuid)
RETURNS TABLE (allowed boolean, reason text, deliverable_for_ms bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_set record;
  v_valid timestamptz;
  v_now timestamptz := clock_timestamp();
BEGIN
  IF p_user_id IS NULL OR p_set_id IS NULL OR p_package_id IS NULL THEN
    RAISE EXCEPTION 'PUBLIC_MEDIA_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT s.* INTO v_set FROM voice_private.export_delivery_window_v1(p_user_id, p_set_id) s;
  IF NOT FOUND OR v_set.package_id IS NULL THEN
    RETURN QUERY SELECT false, 'NOT_AUTHORIZED'::text, 0::bigint;
    RETURN;
  END IF;
  SELECT s.valid_until INTO v_valid FROM voice_private.export_set_fingerprints_v1(p_user_id, p_set_id) s;
  IF v_set.deliver_until IS NULL OR v_set.deliver_until <= v_now
     OR NOT voice_private.transient_source_readable_v1(p_user_id, 'REPLAY_EXPORT', v_set.package_id) THEN
    RETURN QUERY SELECT false,
      CASE WHEN (v_set.deliver_until IS NOT NULL AND v_set.deliver_until <= v_now)
                OR voice_private.transient_unavailable_reason_v1(p_user_id, 'REPLAY_EXPORT', v_set.package_id) IS NOT NULL
           THEN 'SOURCE_UNAVAILABLE' ELSE 'NOT_AUTHORIZED' END, 0::bigint;
    RETURN;
  END IF;
  IF voice_private.delivery_package_authorized_v1(p_user_id, p_package_id, v_set.replay_version_id) IS NULL
     AND NOT (v_valid IS NOT NULL AND v_valid > v_now
              AND voice_private.public_media_publishable_v1(p_user_id, p_package_id, v_set.replay_version_id)) THEN
    RETURN QUERY SELECT false, 'NOT_AUTHORIZED'::text, 0::bigint;
    RETURN;
  END IF;
  RETURN QUERY SELECT true, NULL::text, floor(extract(epoch FROM (v_set.deliver_until - v_now)) * 1000)::bigint;
END$$;

-- After a delivery the phone saw succeed (P-2): one bounded word. It records a fact that already happened after its
-- check, so it requires the owner and the package, not a standing authorization. PUBLISHED is the server's alone.
CREATE FUNCTION public.server_record_export_delivery_v1(p_user_id uuid, p_command_id uuid, p_package_id uuid, p_outcome text)
RETURNS text
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_destination text;
  v_known voice_private.distribution_delivery_evidence;
BEGIN
  IF p_user_id IS NULL OR p_command_id IS NULL OR p_package_id IS NULL OR p_outcome IS NULL
     OR p_outcome NOT IN ('SAVED_TO_DEVICE', 'SHARE_COMPLETED', 'HANDED_TO_SHARE_SHEET') THEN
    RAISE EXCEPTION 'PUBLIC_MEDIA_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT k.* INTO v_known FROM voice_private.distribution_delivery_evidence k
   WHERE k.user_id = p_user_id AND k.command_id = p_command_id;
  IF FOUND THEN
    IF v_known.package_id <> p_package_id OR v_known.outcome <> p_outcome THEN
      RAISE EXCEPTION 'COMMAND_REUSED' USING ERRCODE = '23505';
    END IF;
    RETURN 'ALREADY_RECORDED';
  END IF;
  SELECT p.destination_action INTO v_destination FROM public.replay_distribution_package_versions p
    JOIN public.replays r ON r.id = p.replay_id AND r.created_by_user_id = p_user_id
   WHERE p.id = p_package_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'PUBLIC_MEDIA_NOT_AVAILABLE' USING ERRCODE = 'P0002';
  END IF;
  INSERT INTO voice_private.distribution_delivery_evidence (user_id, command_id, package_id, destination_action, outcome, recorded_at)
  VALUES (p_user_id, p_command_id, p_package_id, v_destination, p_outcome, clock_timestamp());
  RETURN 'RECORDED';
EXCEPTION WHEN check_violation THEN
  RAISE EXCEPTION 'DELIVERY_OUTCOME_MISMATCH' USING ERRCODE = '22023';
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 8. THE UPLOAD (D): reserve, attempt, heartbeat, finish, commit, cancel, status, withdraw.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.server_begin_public_media_upload_v1(p_user_id uuid, p_command_id uuid, p_package_id uuid, p_set_id uuid,
                                                           p_byte_size bigint, p_sha256 text)
RETURNS TABLE (upload_id uuid, upload_state text, refusal text, expires_in_ms bigint)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_known voice_private.public_media_uploads;
  v_set record;
  v_now timestamptz := clock_timestamp();
  v_id uuid;
BEGIN
  IF p_user_id IS NULL OR p_command_id IS NULL OR p_package_id IS NULL OR p_set_id IS NULL OR p_byte_size IS NULL
     OR p_byte_size < 1 OR p_sha256 IS NULL OR p_sha256 !~ '^sha256:[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'PUBLIC_MEDIA_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  -- The same command answers its own reservation, whatever happened since; different inputs are a reused command.
  SELECT u.* INTO v_known FROM voice_private.public_media_uploads u WHERE u.user_id = p_user_id AND u.command_id = p_command_id;
  IF FOUND THEN
    IF v_known.package_id <> p_package_id OR v_known.set_id <> p_set_id OR v_known.byte_size <> p_byte_size
       OR v_known.sha256 <> p_sha256 THEN
      RAISE EXCEPTION 'COMMAND_REUSED' USING ERRCODE = '23505';
    END IF;
    RETURN QUERY SELECT v_known.id, v_known.upload_state, v_known.refusal,
      greatest(0, floor(extract(epoch FROM (v_known.expires_at - v_now)) * 1000))::bigint;
    RETURN;
  END IF;
  IF p_byte_size > 4294967296 THEN
    RAISE EXCEPTION 'FILE_TOO_LARGE' USING ERRCODE = '54000';
  END IF;
  IF voice_private.public_media_live_call_v1(p_user_id) THEN
    RAISE EXCEPTION 'LIVE_CALL_ACTIVE' USING ERRCODE = 'P0001';
  END IF;
  SELECT s.* INTO v_set FROM voice_private.export_set_fingerprints_v1(p_user_id, p_set_id) s;
  IF NOT FOUND OR v_set.package_id IS NULL OR v_set.valid_until <= v_now
     OR NOT voice_private.capability_enabled_v1('REPLAY_AUDIO_DISTRIBUTION')
     OR NOT voice_private.transient_source_readable_v1(p_user_id, 'REPLAY_EXPORT', v_set.package_id)
     OR NOT voice_private.public_media_publishable_v1(p_user_id, p_package_id, v_set.replay_version_id)
     OR EXISTS (SELECT 1 FROM voice_private.public_media_objects m WHERE m.package_id = p_package_id) THEN
    RAISE EXCEPTION 'PUBLIC_MEDIA_NOT_AVAILABLE' USING ERRCODE = 'P0002';
  END IF;
  v_id := gen_random_uuid();
  INSERT INTO voice_private.public_media_uploads (id, user_id, command_id, package_id, set_id, replay_version_id, byte_size,
                                                  sha256, upload_state, created_at, expires_at)
  VALUES (v_id, p_user_id, p_command_id, p_package_id, p_set_id, v_set.replay_version_id, p_byte_size, p_sha256, 'RESERVED',
          v_now, least(v_now + interval '30 minutes', v_set.valid_until));
  RETURN QUERY SELECT u.id, u.upload_state, u.refusal, floor(extract(epoch FROM (u.expires_at - v_now)) * 1000)::bigint
    FROM voice_private.public_media_uploads u WHERE u.id = v_id;
END$$;

-- One attempt to send the bytes: its own key, in the ledger before the first byte and held while its lease lives. The
-- rows name what the stream must be (one per part, in order); the key is the server's alone.
CREATE FUNCTION public.server_start_public_media_attempt_v1(p_user_id uuid, p_upload_id uuid)
RETURNS TABLE (attempt_id uuid, storage_key text, byte_size bigint, sha256 text, presentation_ms bigint, part_ordinal integer,
               part_start_ms bigint, part_length_ms bigint, kept_units integer, kept_digest text, asc_digest text,
               preroll_units integer, preroll_digest text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_u voice_private.public_media_uploads;
  v_attempt uuid := gen_random_uuid();
  v_now timestamptz := clock_timestamp();
BEGIN
  IF p_user_id IS NULL OR p_upload_id IS NULL THEN
    RAISE EXCEPTION 'PUBLIC_MEDIA_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT u.* INTO v_u FROM voice_private.public_media_uploads u WHERE u.id = p_upload_id AND u.user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'PUBLIC_MEDIA_NOT_AVAILABLE' USING ERRCODE = 'P0002';
  END IF;
  -- An upload this ends (its time, its attempts, its package no longer publishable) answers NO row: the end stands
  -- (a RAISE would undo it) and the status read names it.
  IF v_u.upload_state IN ('RESERVED', 'VERIFYING', 'VERIFIED') AND v_u.expires_at <= v_now THEN
    PERFORM voice_private.end_public_media_upload_v1(v_u.id, 'EXPIRED', NULL);
    RETURN;
  END IF;
  -- Only a reservation with no live attempt takes one: never after VERIFIED, never two at once.
  IF NOT (v_u.upload_state = 'RESERVED' OR (v_u.upload_state = 'VERIFYING' AND v_u.attempt_until <= v_now)) THEN
    RAISE EXCEPTION 'PUBLIC_MEDIA_STATE' USING ERRCODE = '55000';
  END IF;
  IF voice_private.public_media_live_call_v1(p_user_id) THEN
    RAISE EXCEPTION 'LIVE_CALL_ACTIVE' USING ERRCODE = 'P0001';
  END IF;
  IF v_u.attempts >= 5 THEN
    PERFORM voice_private.end_public_media_upload_v1(v_u.id, 'REFUSED', 'ATTEMPTS');
    RETURN;
  END IF;
  IF NOT voice_private.capability_enabled_v1('REPLAY_AUDIO_DISTRIBUTION')
     OR NOT voice_private.public_media_publishable_v1(p_user_id, v_u.package_id, v_u.replay_version_id)
     OR NOT EXISTS (SELECT 1 FROM voice_private.export_set_fingerprints_v1(p_user_id, v_u.set_id) s
                     WHERE s.valid_until > v_now
                       AND voice_private.transient_source_readable_v1(p_user_id, 'REPLAY_EXPORT', s.package_id)) THEN
    PERFORM voice_private.end_public_media_upload_v1(v_u.id, 'CANCELLED', NULL);
    RETURN;
  END IF;
  -- The previous attempt's key (its lease lapsed) is due once its hold passes.
  UPDATE voice_private.public_media_erasures e SET due_at = least(e.due_at, v_now)
   WHERE e.erased_at IS NULL AND e.storage_key = 'replay-public/' || v_u.attempt_id::text;
  INSERT INTO voice_private.public_media_erasures (storage_key, due_at, held_until)
  VALUES ('replay-public/' || v_attempt::text, v_u.expires_at, v_now + interval '60 seconds');
  UPDATE voice_private.public_media_uploads u
     SET upload_state = 'VERIFYING', attempt_id = v_attempt, attempt_until = least(v_now + interval '60 seconds', u.expires_at),
         attempts = u.attempts + 1
   WHERE u.id = v_u.id;
  RETURN QUERY
    SELECT v_attempt, 'replay-public/' || v_attempt::text, v_u.byte_size, v_u.sha256, f.presentation_ms, f.part_ordinal,
           f.part_start_ms, f.part_length_ms, f.kept_units, f.kept_digest, f.asc_digest, f.preroll_units, f.preroll_digest
      FROM voice_private.export_audio_fingerprints f
     WHERE f.user_id = p_user_id AND f.set_id = v_u.set_id
     ORDER BY f.part_ordinal;
END$$;

-- Every 20 s while the bytes stream: false the moment the attempt is no longer the upload's live one, the reservation
-- ended, the gate closed or a live call started; the stream then stops.
CREATE FUNCTION public.server_heartbeat_public_media_attempt_v1(p_attempt_id uuid)
RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_u voice_private.public_media_uploads;
  v_now timestamptz := clock_timestamp();
  v_until timestamptz;
BEGIN
  IF p_attempt_id IS NULL THEN
    RAISE EXCEPTION 'PUBLIC_MEDIA_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT u.* INTO v_u FROM voice_private.public_media_uploads u WHERE u.attempt_id = p_attempt_id FOR UPDATE;
  IF NOT FOUND OR v_u.upload_state <> 'VERIFYING' OR v_u.attempt_until <= v_now OR v_u.expires_at <= v_now
     OR voice_private.public_media_live_call_v1(v_u.user_id)
     OR NOT voice_private.capability_enabled_v1('REPLAY_AUDIO_DISTRIBUTION') THEN
    RETURN false;
  END IF;
  v_until := least(v_now + interval '60 seconds', v_u.expires_at);
  UPDATE voice_private.public_media_uploads u SET attempt_until = v_until WHERE u.id = v_u.id;
  UPDATE voice_private.public_media_erasures e SET held_until = greatest(coalesce(e.held_until, v_until), v_until)
   WHERE e.storage_key = 'replay-public/' || p_attempt_id::text AND e.erased_at IS NULL;
  RETURN true;
END$$;

-- The stream's end. VERIFIED: the bytes were checked in full and written once under the attempt's key. A refusal word:
-- the file is not the export (REFUSED; every key due). INTERRUPTED: the stream broke (the reservation stands, its key
-- due). Any answer but the live attempt's own changes nothing.
CREATE FUNCTION public.server_finish_public_media_attempt_v1(p_attempt_id uuid, p_outcome text)
RETURNS text
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_u voice_private.public_media_uploads;
  v_now timestamptz := clock_timestamp();
  v_key text := 'replay-public/' || p_attempt_id::text;
BEGIN
  IF p_attempt_id IS NULL OR p_outcome IS NULL OR p_outcome NOT IN ('VERIFIED', 'INTERRUPTED', 'SIZE', 'DIGEST', 'STRUCTURE',
     'NOT_FASTSTART', 'MOOV_TOO_LARGE', 'SANITIZATION', 'VIDEO_FORMAT', 'VIDEO_TIMING', 'AUDIO_FORMAT', 'AUDIO_TIMING',
     'SAMPLE_LAYOUT', 'AUDIO_MISMATCH') THEN
    RAISE EXCEPTION 'PUBLIC_MEDIA_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT u.* INTO v_u FROM voice_private.public_media_uploads u WHERE u.attempt_id = p_attempt_id FOR UPDATE;
  IF NOT FOUND OR v_u.upload_state <> 'VERIFYING' OR v_u.attempt_until <= v_now OR v_u.expires_at <= v_now THEN
    UPDATE voice_private.public_media_erasures e SET due_at = least(e.due_at, v_now)
     WHERE e.storage_key = v_key AND e.erased_at IS NULL
       AND NOT EXISTS (SELECT 1 FROM voice_private.public_media_uploads u WHERE u.storage_key = v_key);
    RETURN 'LEASE_LOST';
  END IF;
  UPDATE voice_private.public_media_erasures e SET held_until = v_now WHERE e.storage_key = v_key AND e.erased_at IS NULL;
  IF p_outcome = 'VERIFIED' THEN
    UPDATE voice_private.public_media_uploads u
       SET upload_state = 'VERIFIED', storage_key = v_key, verified_at = v_now, attempt_until = v_now
     WHERE u.id = v_u.id;
    RETURN 'VERIFIED';
  END IF;
  IF p_outcome = 'INTERRUPTED' THEN
    UPDATE voice_private.public_media_uploads u SET upload_state = 'RESERVED', attempt_until = v_now WHERE u.id = v_u.id;
    UPDATE voice_private.public_media_erasures e SET due_at = least(e.due_at, v_now) WHERE e.storage_key = v_key AND e.erased_at IS NULL;
    RETURN 'RESERVED';
  END IF;
  PERFORM voice_private.end_public_media_upload_v1(v_u.id, 'REFUSED', p_outcome);
  RETURN 'REFUSED';
END$$;

-- The person's explicit publish of the verified video: everything asked again in one transaction, then the object is
-- attached to the PUBLISH package and its key leaves the ledger (the object row holds it). The set's fingerprints are
-- deleted in the same transaction (contract §6; D2 (a)): the object's sha256 is its anchor, so the same upload asked
-- again answers the same object, and the working copy keeps its own window (B′) for saving and sharing.
CREATE FUNCTION public.server_commit_public_media_v1(p_user_id uuid, p_upload_id uuid)
RETURNS TABLE (outcome text, media_id uuid)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_u voice_private.public_media_uploads;
  v_now timestamptz := clock_timestamp();
  v_media uuid := gen_random_uuid();
BEGIN
  IF p_user_id IS NULL OR p_upload_id IS NULL THEN
    RAISE EXCEPTION 'PUBLIC_MEDIA_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT u.* INTO v_u FROM voice_private.public_media_uploads u WHERE u.id = p_upload_id AND u.user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'PUBLIC_MEDIA_NOT_AVAILABLE' USING ERRCODE = 'P0002';
  END IF;
  IF v_u.upload_state = 'COMMITTED' THEN
    RETURN QUERY SELECT 'ALREADY_COMMITTED'::text, v_u.media_id;
    RETURN;
  END IF;
  IF v_u.upload_state <> 'VERIFIED' THEN
    RAISE EXCEPTION 'PUBLIC_MEDIA_STATE' USING ERRCODE = '55000';
  END IF;
  -- An upload this ends answers its end as the outcome (a RAISE would undo it); the key is due now.
  IF v_u.expires_at <= v_now THEN
    PERFORM voice_private.end_public_media_upload_v1(v_u.id, 'EXPIRED', NULL);
    RETURN QUERY SELECT 'EXPIRED'::text, NULL::uuid;
    RETURN;
  END IF;
  IF voice_private.public_media_live_call_v1(p_user_id) THEN
    RAISE EXCEPTION 'LIVE_CALL_ACTIVE' USING ERRCODE = 'P0001';
  END IF;
  IF NOT voice_private.capability_enabled_v1('REPLAY_AUDIO_DISTRIBUTION')
     OR NOT voice_private.public_media_publishable_v1(p_user_id, v_u.package_id, v_u.replay_version_id)
     OR EXISTS (SELECT 1 FROM voice_private.public_media_objects m WHERE m.package_id = v_u.package_id)
     OR NOT EXISTS (SELECT 1 FROM voice_private.export_set_fingerprints_v1(p_user_id, v_u.set_id) s
                     WHERE s.valid_until > v_now AND s.replay_version_id = v_u.replay_version_id
                       AND voice_private.transient_source_readable_v1(p_user_id, 'REPLAY_EXPORT', s.package_id)) THEN
    PERFORM voice_private.end_public_media_upload_v1(v_u.id, 'CANCELLED', NULL);
    RETURN QUERY SELECT 'CANCELLED'::text, NULL::uuid;
    RETURN;
  END IF;
  INSERT INTO voice_private.public_media_objects (id, user_id, package_id, upload_id, storage_key, byte_size, sha256,
                                                  sanitization_contract_id, media_state, verified_at, attached_at)
  VALUES (v_media, p_user_id, v_u.package_id, v_u.id, v_u.storage_key, v_u.byte_size, v_u.sha256,
          'QANDEEL_REPLAY_EXPORT_SANITIZATION_V1', 'ATTACHED', v_u.verified_at, v_now);
  UPDATE voice_private.public_media_uploads u
     SET upload_state = 'COMMITTED', media_id = v_media, terminal_at = v_now WHERE u.id = v_u.id;
  DELETE FROM voice_private.public_media_erasures e WHERE e.storage_key = v_u.storage_key AND e.erased_at IS NULL;
  -- Contract §6 (D2 (a)): the set's fingerprints go in this very transaction; the object's sha256 is now the anchor.
  -- The set's window stays (the copy may still be saved or shared within its deadline); no PUBLISH can take the set again.
  DELETE FROM voice_private.export_audio_fingerprints f WHERE f.set_id = v_u.set_id AND f.user_id = p_user_id;
  RETURN QUERY SELECT 'COMMITTED'::text, v_media;
END$$;

CREATE FUNCTION public.server_cancel_public_media_upload_v1(p_user_id uuid, p_upload_id uuid)
RETURNS text
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_u voice_private.public_media_uploads;
BEGIN
  IF p_user_id IS NULL OR p_upload_id IS NULL THEN
    RAISE EXCEPTION 'PUBLIC_MEDIA_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT u.* INTO v_u FROM voice_private.public_media_uploads u WHERE u.id = p_upload_id AND u.user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  PERFORM voice_private.end_public_media_upload_v1(v_u.id, 'CANCELLED', NULL);
  RETURN (SELECT u.upload_state FROM voice_private.public_media_uploads u WHERE u.id = v_u.id);
END$$;

CREATE FUNCTION public.server_read_public_media_upload_v1(p_user_id uuid, p_upload_id uuid)
RETURNS TABLE (upload_state text, refusal text, expires_in_ms bigint, media_state text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF p_user_id IS NULL OR p_upload_id IS NULL THEN
    RAISE EXCEPTION 'PUBLIC_MEDIA_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  RETURN QUERY
    SELECT CASE WHEN u.upload_state IN ('RESERVED', 'VERIFYING', 'VERIFIED') AND u.expires_at <= clock_timestamp()
                THEN 'EXPIRED' ELSE u.upload_state END,
           u.refusal, greatest(0, floor(extract(epoch FROM (u.expires_at - clock_timestamp())) * 1000))::bigint,
           CASE WHEN m.media_state = 'ATTACHED' AND voice_private.public_media_publication_stands_v1(m.package_id) THEN 'PUBLISHED'
                ELSE m.media_state END
      FROM voice_private.public_media_uploads u
      LEFT JOIN voice_private.public_media_objects m ON m.id = u.media_id
     WHERE u.id = p_upload_id AND u.user_id = p_user_id;
END$$;

-- The creator takes the video down: never served again; its key due now. Another person's package: false.
CREATE FUNCTION public.server_withdraw_public_media_v1(p_user_id uuid, p_package_id uuid)
RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_media uuid;
BEGIN
  IF p_user_id IS NULL OR p_package_id IS NULL THEN
    RAISE EXCEPTION 'PUBLIC_MEDIA_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT m.id INTO v_media FROM voice_private.public_media_objects m
   WHERE m.package_id = p_package_id AND m.user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN false;
  END IF;
  RETURN voice_private.withdraw_public_media_v1(v_media, 'OWNER');
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 9. THE PUBLIC READ (D): per request, per byte range. The key leaves this function for the Replay Media Service only.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.server_resolve_public_media_v1(p_audience_safe_reference text, p_viewer_user_id uuid)
RETURNS TABLE (storage_key text, byte_size bigint, sha256 text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_package uuid;
BEGIN
  IF p_audience_safe_reference IS NULL OR p_viewer_user_id IS NULL THEN
    RAISE EXCEPTION 'PUBLIC_MEDIA_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.resolve_public_replay_artifact_v1(p_audience_safe_reference, p_viewer_user_id)) THEN
    RETURN;
  END IF;
  SELECT d.distribution_package_version_id INTO v_package FROM public.replay_distribution_export_descriptors d
   WHERE d.audience_safe_reference = p_audience_safe_reference;
  IF NOT voice_private.public_media_publication_stands_v1(v_package) THEN
    RETURN;
  END IF;
  RETURN QUERY SELECT m.storage_key, m.byte_size, m.sha256 FROM voice_private.public_media_objects m
    WHERE m.package_id = v_package AND m.media_state = 'ATTACHED';
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 10. THE SWEEP AND THE LEDGER (D). The media worker's reaper, every 10 s.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION public.server_sweep_public_media_v1(p_limit integer)
RETURNS TABLE (expired integer, withdrawn integer, published integer, fingerprints integer, late_outstanding integer)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_now timestamptz := clock_timestamp();
  v_row record;
  v_expired integer := 0;
  v_withdrawn integer := 0;
  v_published integer := 0;
  v_fingerprints integer := 0;
  v_late integer;
BEGIN
  IF p_limit IS NULL OR p_limit < 1 OR p_limit > 100 THEN
    RAISE EXCEPTION 'PUBLIC_MEDIA_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  -- Reservations past their end.
  FOR v_row IN SELECT u.id FROM voice_private.public_media_uploads u
                WHERE u.upload_state IN ('RESERVED', 'VERIFYING', 'VERIFIED') AND u.expires_at <= v_now
                ORDER BY u.expires_at LIMIT p_limit FOR UPDATE SKIP LOCKED LOOP
    PERFORM voice_private.end_public_media_upload_v1(v_row.id, 'EXPIRED', NULL);
    v_expired := v_expired + 1;
  END LOOP;
  -- Attached objects: PUBLISHED evidence the first time the publication is seen standing; withdrawn when it no longer
  -- stands, or never came within an hour of attaching.
  FOR v_row IN SELECT m.id, m.user_id, m.package_id, m.published_at, m.attached_at FROM voice_private.public_media_objects m
                WHERE m.media_state = 'ATTACHED' ORDER BY m.checked_at NULLS FIRST, m.attached_at LIMIT p_limit
                  FOR UPDATE SKIP LOCKED LOOP
    UPDATE voice_private.public_media_objects m SET checked_at = v_now WHERE m.id = v_row.id;
    IF voice_private.public_media_publication_stands_v1(v_row.package_id) THEN
      IF v_row.published_at IS NULL THEN
        UPDATE voice_private.public_media_objects m SET published_at = v_now WHERE m.id = v_row.id;
        INSERT INTO voice_private.distribution_delivery_evidence (user_id, command_id, package_id, destination_action, outcome,
                                                                 recorded_at)
        VALUES (v_row.user_id, v_row.id, v_row.package_id, 'PUBLISH_TO_PUBLIC_WORLD', 'PUBLISHED', v_now)
        ON CONFLICT ON CONSTRAINT distribution_delivery_evidence_pk DO NOTHING;
        v_published := v_published + 1;
      END IF;
    ELSIF v_row.published_at IS NOT NULL THEN
      PERFORM voice_private.withdraw_public_media_v1(v_row.id, 'PUBLICATION_ENDED');
      v_withdrawn := v_withdrawn + 1;
    ELSIF v_row.attached_at + interval '1 hour' <= v_now
          OR NOT voice_private.public_media_publishable_v1(v_row.user_id, v_row.package_id,
               (SELECT p.replay_version_id FROM public.replay_distribution_package_versions p WHERE p.id = v_row.package_id))
             AND NOT EXISTS (SELECT 1 FROM public.replay_distribution_authorizations z
                              WHERE z.distribution_package_version_id = v_row.package_id) THEN
      PERFORM voice_private.withdraw_public_media_v1(v_row.id, 'NOT_PUBLISHED');
      v_withdrawn := v_withdrawn + 1;
    END IF;
  END LOOP;
  -- Fingerprints: a lost source ends the publish deadline now; past it, the row goes.
  UPDATE voice_private.export_audio_fingerprints f
     SET valid_until = least(f.valid_until, v_now)
   WHERE f.artifact_id IN (SELECT x.artifact_id FROM voice_private.export_audio_fingerprints x
                            WHERE x.valid_until > v_now
                              AND NOT voice_private.transient_source_readable_v1(x.user_id, 'REPLAY_EXPORT', x.package_id)
                            LIMIT p_limit);
  DELETE FROM voice_private.export_audio_fingerprints f
   WHERE f.artifact_id IN (SELECT x.artifact_id FROM voice_private.export_audio_fingerprints x
                            WHERE x.valid_until <= v_now LIMIT p_limit);
  GET DIAGNOSTICS v_fingerprints = ROW_COUNT;
  -- Windows (B′): a lost source ends the copy's deadline now; past it (or 6 h after creation if never released), the
  -- row goes.
  UPDATE voice_private.export_delivery_windows w
     SET deliver_until = least(coalesce(w.deliver_until, v_now), v_now)
   WHERE w.set_id IN (SELECT x.set_id FROM voice_private.export_delivery_windows x
                       WHERE (x.deliver_until IS NULL OR x.deliver_until > v_now)
                         AND NOT voice_private.transient_source_readable_v1(x.user_id, 'REPLAY_EXPORT', x.package_id)
                       LIMIT p_limit);
  DELETE FROM voice_private.export_delivery_windows w
   WHERE w.set_id IN (SELECT x.set_id FROM voice_private.export_delivery_windows x
                       WHERE x.deliver_until <= v_now
                          OR (x.deliver_until IS NULL AND x.created_at + interval '6 hours' <= v_now)
                       LIMIT p_limit);
  -- erase_by = due_at + 120 s missed: recorded once.
  UPDATE voice_private.public_media_erasures e SET erasure_late_at = v_now
   WHERE e.erased_at IS NULL AND e.erasure_late_at IS NULL AND e.due_at + interval '120 seconds' < v_now
     AND (e.held_until IS NULL OR e.held_until + interval '120 seconds' < v_now);
  SELECT count(*)::integer INTO v_late FROM voice_private.public_media_erasures e
   WHERE e.erased_at IS NULL AND e.erasure_late_at IS NOT NULL;
  -- Purge, bounded: terminal uploads a day old whose keys are erased, then erased ledger rows a day old.
  DELETE FROM voice_private.public_media_uploads u
   WHERE u.id IN (SELECT x.id FROM voice_private.public_media_uploads x
                   WHERE x.upload_state IN ('REFUSED', 'CANCELLED', 'EXPIRED') AND x.terminal_at < v_now - interval '24 hours'
                     AND NOT EXISTS (SELECT 1 FROM voice_private.public_media_erasures e
                                      WHERE e.erased_at IS NULL
                                        AND (e.storage_key = x.storage_key OR e.storage_key = 'replay-public/' || x.attempt_id::text))
                   LIMIT p_limit);
  DELETE FROM voice_private.public_media_erasures e
   WHERE e.storage_key IN (SELECT y.storage_key FROM voice_private.public_media_erasures y
                            WHERE y.erased_at < v_now - interval '24 hours'
                              AND NOT EXISTS (SELECT 1 FROM voice_private.public_media_objects m WHERE m.storage_key = y.storage_key)
                            LIMIT p_limit);
  RETURN QUERY SELECT v_expired, v_withdrawn, v_published, v_fingerprints, v_late;
END$$;

-- Due keys for the DELETE + HEAD 404 pass. A key an attempt may still be writing (its hold, plus 120 s for a store
-- write already sent) or that a live object holds is never claimed.
CREATE FUNCTION public.server_claim_public_media_erasures_v1(p_limit integer, p_overdue_seconds integer)
RETURNS TABLE (storage_key text, lease_id uuid)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_now timestamptz := clock_timestamp();
BEGIN
  IF p_limit IS NULL OR p_limit < 1 OR p_limit > 100 OR p_overdue_seconds IS NULL OR p_overdue_seconds < 0
     OR p_overdue_seconds > 3600 THEN
    RAISE EXCEPTION 'PUBLIC_MEDIA_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  RETURN QUERY
    WITH pick AS (
      SELECT e.storage_key FROM voice_private.public_media_erasures e
       WHERE e.erased_at IS NULL AND e.due_at + make_interval(secs => p_overdue_seconds) <= v_now
         AND (e.held_until IS NULL OR e.held_until + interval '120 seconds' <= v_now)
         AND (e.lease_until IS NULL OR e.lease_until < v_now)
         AND NOT EXISTS (SELECT 1 FROM voice_private.public_media_objects m
                          WHERE m.storage_key = e.storage_key AND m.media_state = 'ATTACHED')
         AND NOT EXISTS (SELECT 1 FROM voice_private.public_media_uploads u
                          WHERE u.storage_key = e.storage_key AND u.upload_state = 'VERIFIED' AND u.expires_at > v_now)
       ORDER BY e.due_at, e.storage_key
       LIMIT p_limit
       FOR UPDATE OF e SKIP LOCKED
    )
    UPDATE voice_private.public_media_erasures e
       SET lease_id = gen_random_uuid(), lease_until = v_now + interval '60 seconds', attempts = e.attempts + 1
      FROM pick WHERE e.storage_key = pick.storage_key
    RETURNING e.storage_key, e.lease_id;
END$$;

CREATE FUNCTION public.server_complete_public_media_erasure_v1(p_storage_key text, p_lease_id uuid)
RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_n integer;
BEGIN
  IF p_storage_key IS NULL OR p_lease_id IS NULL THEN
    RAISE EXCEPTION 'PUBLIC_MEDIA_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  UPDATE voice_private.public_media_erasures e SET erased_at = clock_timestamp(), lease_id = NULL, lease_until = NULL
   WHERE e.storage_key = p_storage_key AND e.lease_id = p_lease_id AND e.erased_at IS NULL
     AND e.due_at <= clock_timestamp();
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN v_n = 1;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 10b. THE CREATOR'S OWN PATH (F, G-1): the Product Owner's "S8B-07 CP2-B — G-1 FINAL AUTHORIZATION" (2026-11-30). The
--      S7-01 pattern exactly: a public SECURITY INVOKER wrapper, one line into a replay_private SECURITY DEFINER, which
--      calls the FROZEN I-06C / I-05A primitives unchanged. The human is auth.uid() alone (no identity parameter); no
--      grant on any frozen primitive changes; no service role takes part. Every act is the creator's own, separately:
--        read      a presentation hint only (both gates open, the creator's own FINALIZED V2 version, CURRENT, the
--                  analytical seam resolved; publish also needs the I-05A registered admission). Every act re-checks.
--        prepare   «إنشاء فيديو» prepares, approves and authorizes a DOWNLOAD package and nothing else; «مشاركة» its own
--                  SHARE_EXTERNALLY package; the explicit publish confirmation its own PUBLISH package: the creator's
--                  Public draft (S5-02's own path: the registered admission and the one Public identity), the package
--                  prepared and approved (the ONE consent act writes both approvals), the draft READY_FOR_REVIEW
--                  (the canonical I-05A primitive). A PUBLISH package is NOT authorized here: the upload proves the video first.
--                  One standing package per destination and version: a fresh command reuses it, never a duplicate draft.
--        publish   the I-06C commit (publish_public_experience_v1 inside it), only once the video is ATTACHED to exactly
--                  this PUBLISH package by the upload's commit (section 8). A DOWNLOAD or SHARE package never publishes.
--        withdraw  «إلغاء النشر»: the creator's own approval taken back through I-06C (the Public half with it), and the
--                  attached video withdrawn at once (its key due now). Never gated: unpublishing stays possible while
--                  new distributions are closed.
--      Each identity of a chain is derived from (purpose, human, command) by S7-01's ONE derivation, so a retried command
--      re-runs the chain idempotently and answers what it committed; the same command id for another request conflicts.
-- ---------------------------------------------------------------------------------------------------------------------

CREATE FUNCTION replay_private.read_my_replay_video_availability_v1(p_replay_id uuid, p_replay_version_id uuid)
RETURNS TABLE (create_available boolean, share_available boolean, publish_available boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user uuid := (SELECT auth.uid());
  v_projection uuid;
  v_ok boolean;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'REPLAY_AUTHENTICATION_REQUIRED' USING ERRCODE = '42501';
  END IF;
  IF p_replay_id IS NULL OR p_replay_version_id IS NULL THEN
    RAISE EXCEPTION 'REPLAY_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT v.analytical_projection_version_id INTO v_projection
    FROM public.replay_versions v
    JOIN public.replays r ON r.id = v.replay_id AND r.created_by_user_id = v_user
    JOIN public.replay_version_finalizations f ON f.replay_version_id = v.id AND f.replay_id = v.replay_id
    JOIN public.replay_render_contract_versions c
      ON c.id = v.render_contract_version_id AND c.source_window_binding_digest IS NOT NULL
   WHERE v.id = p_replay_version_id AND v.replay_id = p_replay_id;
  v_ok := FOUND
    AND voice_private.capability_enabled_v1('REPLAY_AUDIO_DISTRIBUTION')
    AND EXISTS (SELECT 1 FROM replay_private.replay_launch_capability_states s
                 WHERE s.capability_scope = 'PERSONAL_REPLAY' AND s.feature_flag_state = 'ENABLED'
                   AND s.launch_requirements_state IN ('SATISFIED', 'WAIVED_BY_AUTHORIZED_GOVERNANCE'))
    AND (SELECT a.availability_state FROM public.derive_replay_version_current_availability_v1(p_replay_id, p_replay_version_id) a)
        IS NOT DISTINCT FROM 'CURRENT'
    AND coalesce((SELECT s.resolution_state ~ '^RESOLVED'
                    FROM public.resolve_replay_analytical_distribution_authority_v1(v_projection) s), false);
  -- The source half too, as I-06C's preparation derives it (the ONE derivation, frozen, unchanged): a version whose
  -- selection carries material whose protected-human authority is unresolved (QANDEEL-authored Personal material today)
  -- would be refused at the press; the hint offers nothing the server would then refuse (the HONOR dry run, 2026-11-30).
  IF v_ok THEN
    BEGIN
      PERFORM 1 FROM public.derive_replay_distribution_required_approvers_v1(p_replay_version_id);
    EXCEPTION WHEN SQLSTATE '55000' OR SQLSTATE 'P0001' OR SQLSTATE 'P0002' THEN
      v_ok := false;
    END;
  END IF;
  RETURN QUERY SELECT v_ok, v_ok,
    v_ok AND EXISTS (SELECT 1 FROM public.resolve_public_audience_admission_v1(v_user) a
                      WHERE a.admission = 'ADMITTED' AND a.viewer_class = 'REGISTERED');
END$$;

CREATE FUNCTION replay_private.prepare_my_replay_video_package_v1(
  p_command_id uuid, p_replay_id uuid, p_replay_version_id uuid, p_destination_action text
) RETURNS TABLE (outcome text, package_id uuid, destination_action text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user uuid := (SELECT auth.uid());
  v_publish boolean := p_destination_action = 'PUBLISH_TO_PUBLIC_WORLD';
  v_package uuid;
  v_existing uuid;
  v_experience uuid;
  v_retry boolean;
  v_hint record;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'REPLAY_AUTHENTICATION_REQUIRED' USING ERRCODE = '42501';
  END IF;
  IF p_command_id IS NULL OR p_replay_id IS NULL OR p_replay_version_id IS NULL OR p_destination_action IS NULL
     OR p_destination_action NOT IN ('DOWNLOAD', 'SHARE_EXTERNALLY', 'PUBLISH_TO_PUBLIC_WORLD') THEN
    RAISE EXCEPTION 'REPLAY_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  v_package := replay_private.derive_identity_v1('REPLAY_VIDEO_PACKAGE', v_user, p_command_id);
  -- A committed command of this human re-runs its chain from history (each step answers what it committed), gate or no.
  SELECT EXISTS (SELECT 1 FROM public.replay_distribution_prepare_commands c
                  WHERE c.id = p_command_id AND c.actor_user_id = v_user) INTO v_retry;
  IF NOT v_retry THEN
    SELECT h.* INTO v_hint FROM replay_private.read_my_replay_video_availability_v1(p_replay_id, p_replay_version_id) h;
    IF NOT v_hint.create_available OR (v_publish AND NOT v_hint.publish_available) THEN
      RETURN QUERY SELECT 'NOT_AVAILABLE_NOW'::text, NULL::uuid, p_destination_action;
      RETURN;
    END IF;
    -- One standing package per destination and version: the creator's own, approved by them and every approval still
    -- effective; a delivery package AUTHORIZED, a PUBLISH package not withdrawn and, once committed, still standing.
    SELECT p.id INTO v_existing
      FROM public.replay_distribution_package_versions p
      JOIN public.replays r ON r.id = p.replay_id AND r.created_by_user_id = v_user
     WHERE p.replay_id = p_replay_id AND p.replay_version_id = p_replay_version_id
       AND p.destination_action = p_destination_action
       AND EXISTS (SELECT 1 FROM public.replay_distribution_approvals a
                    WHERE a.distribution_package_version_id = p.id AND a.approver_user_id = v_user)
       AND NOT EXISTS (SELECT 1 FROM public.derive_replay_distribution_effective_approvals_v1(p.id) s
                        WHERE s.effective_state <> 'EFFECTIVE')
       AND CASE WHEN v_publish THEN
             NOT EXISTS (SELECT 1 FROM voice_private.public_media_objects m
                          WHERE m.package_id = p.id AND m.media_state = 'WITHDRAWN')
             AND (NOT EXISTS (SELECT 1 FROM public.replay_distribution_authorizations z
                               WHERE z.distribution_package_version_id = p.id)
                  OR voice_private.public_media_publication_stands_v1(p.id))
           ELSE EXISTS (SELECT 1 FROM public.replay_distribution_authorizations z
                         WHERE z.distribution_package_version_id = p.id
                           AND z.distribution_state = 'AUTHORIZED_FOR_DELIVERY') END
     ORDER BY p.package_revision DESC
     LIMIT 1;
    IF v_existing IS NOT NULL THEN
      RETURN QUERY SELECT 'ALREADY_PREPARED'::text, v_existing, p_destination_action;
      RETURN;
    END IF;
  END IF;

  BEGIN
    IF v_publish THEN
      SELECT d.experience_id INTO v_experience
        FROM public_authoring_private.start_own_public_experience_draft_v1(
               replay_private.derive_identity_v1('REPLAY_VIDEO_PUBLIC_DRAFT', v_user, p_command_id)) d;
    END IF;
    PERFORM 1 FROM public.prepare_replay_distribution_package_v1(
      p_command_id, p_replay_id, p_replay_version_id, v_package, p_destination_action, v_experience,
      CASE WHEN v_publish THEN replay_private.derive_identity_v1('REPLAY_VIDEO_PUBLIC_MANIFEST', v_user, p_command_id) END,
      CASE WHEN v_publish THEN replay_private.derive_identity_v1('REPLAY_VIDEO_PUBLIC_VERSION', v_user, p_command_id) END,
      CASE WHEN v_publish THEN replay_private.derive_identity_v1('REPLAY_VIDEO_PUBLIC_ITEM', v_user, p_command_id) END);
    PERFORM 1 FROM public.approve_replay_distribution_v1(
      replay_private.derive_identity_v1('REPLAY_VIDEO_APPROVAL', v_user, p_command_id), v_package,
      CASE WHEN v_publish THEN replay_private.derive_identity_v1('REPLAY_VIDEO_PUBLIC_APPROVAL', v_user, p_command_id) END);
    IF v_publish THEN
      -- READY through the canonical I-05A primitive (it checks the controller and the approvals and raises on any
      -- refusal); S5-02's own READY reads text bodies, which a video item does not have.
      PERFORM 1 FROM public.commit_public_experience_ready_for_review_v1(
        replay_private.derive_identity_v1('REPLAY_VIDEO_PUBLIC_READY', v_user, p_command_id), v_experience,
        replay_private.derive_identity_v1('REPLAY_VIDEO_PUBLIC_VERSION', v_user, p_command_id));
    ELSE
      PERFORM 1 FROM public.authorize_replay_distribution_v1(
        replay_private.derive_identity_v1('REPLAY_VIDEO_AUTHORIZE', v_user, p_command_id), v_package, NULL);
    END IF;
  EXCEPTION
    WHEN SQLSTATE '40001' OR SQLSTATE 'PT409' THEN
      RETURN QUERY SELECT 'SOURCE_CHANGED'::text, NULL::uuid, p_destination_action;
      RETURN;
    WHEN SQLSTATE '55000' OR SQLSTATE 'P0002' OR SQLSTATE '42501' OR SQLSTATE '0A000' THEN
      RETURN QUERY SELECT 'NOT_AVAILABLE_NOW'::text, NULL::uuid, p_destination_action;
      RETURN;
    WHEN SQLSTATE '23505' THEN
      RETURN QUERY SELECT 'COMMAND_CONFLICT'::text, NULL::uuid, p_destination_action;
      RETURN;
  END;
  RETURN QUERY SELECT CASE WHEN v_retry THEN 'ALREADY_PREPARED' ELSE 'PREPARED' END::text, v_package, p_destination_action;
END$$;

CREATE FUNCTION replay_private.publish_my_replay_video_v1(p_command_id uuid, p_package_id uuid)
RETURNS TABLE (outcome text, package_id uuid)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user uuid := (SELECT auth.uid());
  v_retry boolean;
  v_hint record;
  v_package public.replay_distribution_package_versions;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'REPLAY_AUTHENTICATION_REQUIRED' USING ERRCODE = '42501';
  END IF;
  IF p_command_id IS NULL OR p_package_id IS NULL OR p_command_id = p_package_id THEN
    RAISE EXCEPTION 'REPLAY_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT p.* INTO v_package FROM public.replay_distribution_package_versions p
    JOIN public.replays r ON r.id = p.replay_id AND r.created_by_user_id = v_user
   WHERE p.id = p_package_id AND p.destination_action = 'PUBLISH_TO_PUBLIC_WORLD';
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'NOT_AVAILABLE_NOW'::text, NULL::uuid;
    RETURN;
  END IF;
  SELECT EXISTS (SELECT 1 FROM public.replay_distribution_authorization_commands c
                  WHERE c.id = p_command_id AND c.actor_user_id = v_user) INTO v_retry;
  IF NOT v_retry THEN
    IF EXISTS (SELECT 1 FROM public.replay_distribution_authorizations z WHERE z.distribution_package_version_id = p_package_id) THEN
      RETURN QUERY SELECT CASE WHEN voice_private.public_media_publication_stands_v1(p_package_id)
                               THEN 'ALREADY_PUBLISHED' ELSE 'NOT_AVAILABLE_NOW' END::text,
                          p_package_id;
      RETURN;
    END IF;
    SELECT h.* INTO v_hint FROM replay_private.read_my_replay_video_availability_v1(v_package.replay_id, v_package.replay_version_id) h;
    IF NOT v_hint.publish_available THEN
      RETURN QUERY SELECT 'NOT_AVAILABLE_NOW'::text, NULL::uuid;
      RETURN;
    END IF;
    -- The upload's completion and commit come first: the verified video attached to exactly this package.
    IF NOT EXISTS (SELECT 1 FROM voice_private.public_media_objects m
                    WHERE m.package_id = p_package_id AND m.user_id = v_user AND m.media_state = 'ATTACHED') THEN
      RETURN QUERY SELECT 'VIDEO_NOT_ATTACHED'::text, p_package_id;
      RETURN;
    END IF;
  END IF;
  BEGIN
    PERFORM 1 FROM public.authorize_replay_distribution_v1(
      p_command_id, p_package_id, replay_private.derive_identity_v1('REPLAY_VIDEO_PUBLIC_PUBLISH', v_user, p_command_id));
  EXCEPTION
    WHEN SQLSTATE '40001' OR SQLSTATE 'PT409' THEN
      RETURN QUERY SELECT 'SOURCE_CHANGED'::text, p_package_id;
      RETURN;
    WHEN SQLSTATE '55000' OR SQLSTATE 'P0002' OR SQLSTATE '42501' THEN
      RETURN QUERY SELECT 'NOT_AVAILABLE_NOW'::text, p_package_id;
      RETURN;
    WHEN SQLSTATE '23505' THEN
      RETURN QUERY SELECT 'COMMAND_CONFLICT'::text, NULL::uuid;
      RETURN;
  END;
  RETURN QUERY SELECT CASE WHEN v_retry THEN 'ALREADY_PUBLISHED' ELSE 'PUBLISHED' END::text, p_package_id;
END$$;

CREATE FUNCTION replay_private.withdraw_my_replay_video_publication_v1(p_command_id uuid, p_package_id uuid)
RETURNS TABLE (outcome text, package_id uuid)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user uuid := (SELECT auth.uid());
  v_approval uuid;
  v_media uuid;
  v_outcome text;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'REPLAY_AUTHENTICATION_REQUIRED' USING ERRCODE = '42501';
  END IF;
  IF p_command_id IS NULL OR p_package_id IS NULL OR p_command_id = p_package_id THEN
    RAISE EXCEPTION 'REPLAY_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  -- Never gated. The creator's own approval of their own PUBLISH package, and nobody else's.
  SELECT a.id INTO v_approval
    FROM public.replay_distribution_approvals a
    JOIN public.replay_distribution_package_versions p
      ON p.id = a.distribution_package_version_id AND p.destination_action = 'PUBLISH_TO_PUBLIC_WORLD'
    JOIN public.replays r ON r.id = p.replay_id AND r.created_by_user_id = v_user
   WHERE a.distribution_package_version_id = p_package_id AND a.approver_user_id = v_user
   ORDER BY a.approved_at DESC
   LIMIT 1;
  IF v_approval IS NULL THEN
    RETURN QUERY SELECT 'NOT_AVAILABLE_NOW'::text, NULL::uuid;
    RETURN;
  END IF;
  BEGIN
    SELECT w.outcome INTO v_outcome FROM public.withdraw_replay_distribution_approval_v1(
      p_command_id, v_approval, replay_private.derive_identity_v1('REPLAY_VIDEO_PUBLIC_WITHDRAW', v_user, p_command_id)) w;
  EXCEPTION
    WHEN SQLSTATE '23505' THEN
      RETURN QUERY SELECT 'COMMAND_CONFLICT'::text, NULL::uuid;
      RETURN;
  END;
  -- The video is no longer served from this instant, and its key is due now.
  SELECT m.id INTO v_media FROM voice_private.public_media_objects m
   WHERE m.package_id = p_package_id AND m.user_id = v_user AND m.media_state = 'ATTACHED' FOR UPDATE;
  IF v_media IS NOT NULL THEN
    PERFORM voice_private.withdraw_public_media_v1(v_media, 'OWNER');
  END IF;
  RETURN QUERY SELECT CASE WHEN v_outcome = 'REPLAY_DISTRIBUTION_APPROVAL_WITHDRAWN' THEN 'UNPUBLISHED'
                           ELSE 'ALREADY_UNPUBLISHED' END::text, p_package_id;
END$$;

-- The exposed wrappers: SECURITY INVOKER, each a one-line call into its definer (S7-01's form).
CREATE FUNCTION public.read_my_replay_video_availability_v1(p_replay_id uuid, p_replay_version_id uuid)
RETURNS TABLE (create_available boolean, share_available boolean, publish_available boolean)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT r.create_available, r.share_available, r.publish_available FROM replay_private.read_my_replay_video_availability_v1(p_replay_id, p_replay_version_id) r;
$$;

CREATE FUNCTION public.prepare_my_replay_video_package_v1(
  p_command_id uuid, p_replay_id uuid, p_replay_version_id uuid, p_destination_action text
) RETURNS TABLE (outcome text, package_id uuid, destination_action text)
LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path = '' AS $$
  SELECT r.outcome, r.package_id, r.destination_action FROM replay_private.prepare_my_replay_video_package_v1(p_command_id, p_replay_id, p_replay_version_id, p_destination_action) r;
$$;

CREATE FUNCTION public.publish_my_replay_video_v1(p_command_id uuid, p_package_id uuid)
RETURNS TABLE (outcome text, package_id uuid)
LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path = '' AS $$
  SELECT r.outcome, r.package_id FROM replay_private.publish_my_replay_video_v1(p_command_id, p_package_id) r;
$$;

CREATE FUNCTION public.withdraw_my_replay_video_publication_v1(p_command_id uuid, p_package_id uuid)
RETURNS TABLE (outcome text, package_id uuid)
LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path = '' AS $$
  SELECT r.outcome, r.package_id FROM replay_private.withdraw_my_replay_video_publication_v1(p_command_id, p_package_id) r;
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 11. ACCOUNT ERASURE COVERAGE (ACCT-03 progress, §9): every new relation goes with the account row; the ledger holds no
--     user id, and each key the cascade removes is due at once (the triggers above).
-- ---------------------------------------------------------------------------------------------------------------------
INSERT INTO account_erasure_private.coverage_registry (relation, coverage) VALUES
    ('voice_private.export_audio_fingerprints', 'ACCOUNT_CASCADE'),
    ('voice_private.export_delivery_windows', 'ACCOUNT_CASCADE'),
    ('voice_private.distribution_delivery_evidence', 'ACCOUNT_CASCADE'),
    ('voice_private.public_media_uploads', 'ACCOUNT_CASCADE'),
    ('voice_private.public_media_objects', 'ACCOUNT_CASCADE');

-- ---------------------------------------------------------------------------------------------------------------------
-- 12. OWNERSHIP AND ACL. No role holds any privilege on a new relation; the Replay pool's role executes the new
--     definers; the helpers and triggers belong to no role. (The replaced functions keep their owner and grants.)
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  fn text;
  t text;
  r text;
BEGIN
  FOREACH t IN ARRAY ARRAY['voice_private.export_audio_fingerprints', 'voice_private.export_delivery_windows',
                           'voice_private.distribution_delivery_evidence',
                           'voice_private.public_media_uploads', 'voice_private.public_media_objects',
                           'voice_private.public_media_erasures'] LOOP
    EXECUTE format('ALTER TABLE %s OWNER TO postgres', t);
    EXECUTE format('REVOKE ALL ON TABLE %s FROM PUBLIC', t);
    FOREACH r IN ARRAY ARRAY['anon', 'authenticated', 'service_role', 'qandeel_replay_media'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
        EXECUTE format('REVOKE ALL ON TABLE %s FROM %I', t, r);
      END IF;
    END LOOP;
  END LOOP;
  FOREACH fn IN ARRAY ARRAY[
    'voice_private.guard_export_audio_fingerprint_v1()',
    'voice_private.export_fingerprint_on_set_end_v1()',
    'voice_private.guard_export_delivery_window_v1()',
    'voice_private.guard_distribution_delivery_evidence_v1()',
    'voice_private.guard_public_media_object_v1()',
    'voice_private.guard_public_media_erasure_v1()',
    'voice_private.public_media_key_released_v1(text)',
    'voice_private.public_media_object_removed_v1()',
    'voice_private.public_media_upload_removed_v1()',
    'voice_private.public_media_live_call_v1(uuid)',
    'voice_private.export_set_fingerprints_v1(uuid,uuid)',
    'voice_private.export_delivery_window_v1(uuid,uuid)',
    'voice_private.delivery_package_authorized_v1(uuid,uuid,uuid)',
    'voice_private.public_media_publishable_v1(uuid,uuid,uuid)',
    'voice_private.public_media_publication_stands_v1(uuid)',
    'voice_private.end_public_media_upload_v1(uuid,text,text)',
    'voice_private.withdraw_public_media_v1(uuid,text)',
    'public.server_record_export_audio_fingerprint_v1(uuid,uuid,integer,text,text,integer,text)',
    'public.server_read_export_destinations_v1(uuid,uuid)',
    'public.server_check_export_delivery_v1(uuid,uuid,uuid)',
    'public.server_record_export_delivery_v1(uuid,uuid,uuid,text)',
    'public.server_begin_public_media_upload_v1(uuid,uuid,uuid,uuid,bigint,text)',
    'public.server_start_public_media_attempt_v1(uuid,uuid)',
    'public.server_heartbeat_public_media_attempt_v1(uuid)',
    'public.server_finish_public_media_attempt_v1(uuid,text)',
    'public.server_commit_public_media_v1(uuid,uuid)',
    'public.server_cancel_public_media_upload_v1(uuid,uuid)',
    'public.server_read_public_media_upload_v1(uuid,uuid)',
    'public.server_withdraw_public_media_v1(uuid,uuid)',
    'public.server_resolve_public_media_v1(text,uuid)',
    'public.server_sweep_public_media_v1(integer)',
    'public.server_claim_public_media_erasures_v1(integer,integer)',
    'public.server_complete_public_media_erasure_v1(text,uuid)',
    'replay_private.read_my_replay_video_availability_v1(uuid,uuid)',
    'replay_private.prepare_my_replay_video_package_v1(uuid,uuid,uuid,text)',
    'replay_private.publish_my_replay_video_v1(uuid,uuid)',
    'replay_private.withdraw_my_replay_video_publication_v1(uuid,uuid)',
    'public.read_my_replay_video_availability_v1(uuid,uuid)',
    'public.prepare_my_replay_video_package_v1(uuid,uuid,uuid,text)',
    'public.publish_my_replay_video_v1(uuid,uuid)',
    'public.withdraw_my_replay_video_publication_v1(uuid,uuid)'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
    FOREACH r IN ARRAY ARRAY['anon', 'authenticated', 'service_role', 'qandeel_replay_media'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN EXECUTE format('REVOKE ALL ON FUNCTION %s FROM %I', fn, r); END IF;
    END LOOP;
    IF fn LIKE 'public.server\_%' THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO qandeel_replay_media', fn);
    END IF;
  END LOOP;
END$$;

-- The creator's path (10b): the INVOKER wrappers run as `authenticated` (0169 gave it USAGE on replay_private), which
-- executes exactly these four wrappers and their four definers, and nothing frozen.
GRANT EXECUTE ON FUNCTION
  replay_private.read_my_replay_video_availability_v1(uuid, uuid),
  replay_private.prepare_my_replay_video_package_v1(uuid, uuid, uuid, text),
  replay_private.publish_my_replay_video_v1(uuid, uuid),
  replay_private.withdraw_my_replay_video_publication_v1(uuid, uuid),
  public.read_my_replay_video_availability_v1(uuid, uuid),
  public.prepare_my_replay_video_package_v1(uuid, uuid, uuid, text),
  public.publish_my_replay_video_v1(uuid, uuid),
  public.withdraw_my_replay_video_publication_v1(uuid, uuid)
  TO authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- 13. DEPLOY SELF-ASSERTIONS.
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  v_writers text[];
  v_def text;
  v_proc record;
  v_count integer := 0;
BEGIN
  -- Every voice scope closed, REPLAY_AUDIO_DISTRIBUTION with them.
  IF (SELECT count(*) FROM voice_private.voice_launch_capability_states s
       WHERE s.feature_flag_state = 'DISABLED' AND s.launch_requirements_state = 'UNSATISFIED') <> 4
     OR voice_private.capability_enabled_v1('REPLAY_AUDIO_DISTRIBUTION') THEN
    RAISE EXCEPTION 'S8B-07 CP2-B: every voice capability scope, REPLAY_AUDIO_DISTRIBUTION with them, must remain closed';
  END IF;
  -- Both I-06C seams still fail closed.
  IF (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'public.resolve_replay_analytical_distribution_authority_v1(uuid)'::regprocedure)
       NOT LIKE '%UNRESOLVED%'
     OR (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'public.resolve_replay_distribution_prerequisites_v1(uuid,text)'::regprocedure)
       NOT LIKE '%NOT_EVALUATED%' THEN
    RAISE EXCEPTION 'S8B-07 CP2-B: an I-06C seam no longer fails closed';
  END IF;
  -- One write path for artifacts, still.
  SELECT array_agg(p.proname::text ORDER BY 1) INTO v_writers FROM pg_proc p
   WHERE p.prosrc ~* 'INSERT\s+INTO\s+voice_private\.transient_media_artifacts';
  IF v_writers IS DISTINCT FROM ARRAY['server_request_transient_media_v1'] THEN
    RAISE EXCEPTION 'S8B-07 CP2-B: only the request may insert an artifact (found %)', v_writers;
  END IF;
  -- No voice relation is reachable by an application role.
  IF EXISTS (SELECT 1 FROM information_schema.role_table_grants g
              WHERE g.table_schema = 'voice_private'
                AND g.grantee IN ('anon', 'authenticated', 'service_role', 'qandeel_replay_media', 'PUBLIC')) THEN
    RAISE EXCEPTION 'S8B-07 CP2-B: a voice relation is reachable by an application role';
  END IF;
  -- The descriptor's pin: both tuples, nothing else.
  SELECT pg_get_constraintdef(c.oid) INTO v_def FROM pg_constraint c
   WHERE c.conrelid = 'public.replay_distribution_export_descriptors'::regclass
     AND c.conname = 'replay_distribution_export_descriptors_policy_check';
  IF v_def IS NULL OR strpos(v_def, 'ORIGINAL_TEXT_ONLY') = 0 OR strpos(v_def, 'ORIGINAL_MEDIA_PRESERVED') = 0
     OR strpos(v_def, 'EXACT_SOURCE_TEXT_AUDIO_TRANSCRIPT_DERIVED') = 0
     OR strpos(v_def, 'ORIGINAL_SOURCE_CLOCK_WITH_DECLARED_TEXT_PACING') = 0 THEN
    RAISE EXCEPTION 'S8B-07 CP2-B: the descriptor pin must hold the V1 and the V2 tuples';
  END IF;
  -- No public function is named replay; the Replay census is unchanged.
  IF EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
              WHERE n.nspname = 'public' AND p.proname ~ 'public_media|export_delivery|export_destinations|export_audio_fingerprint'
                AND p.proname ~ 'replay')
     OR (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE c.relkind = 'r' AND ((n.nspname = 'public' AND c.relname ~ '^replay') OR n.nspname = 'replay_private')) <> 36 THEN
    RAISE EXCEPTION 'S8B-07 CP2-B: no public replay function or relation may be added';
  END IF;
  -- G-1 (10b): the four wrappers postgres-owned, SECURITY INVOKER, pinned, `authenticated` only, no human identity in;
  -- their four definers SECURITY DEFINER, pinned, the human from auth.uid(), `authenticated` only.
  FOR v_proc IN SELECT p.oid, p.oid::regprocedure::text AS sig, n.nspname, p.prosecdef, p.proconfig, p.prosrc, p.proowner
                  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                 WHERE n.nspname IN ('public', 'replay_private')
                   AND p.proname IN ('read_my_replay_video_availability_v1', 'prepare_my_replay_video_package_v1',
                                     'publish_my_replay_video_v1', 'withdraw_my_replay_video_publication_v1') LOOP
    v_count := v_count + 1;
    IF pg_get_userbyid(v_proc.proowner) <> 'postgres' OR NOT (v_proc.proconfig @> ARRAY['search_path=""'])
       OR v_proc.prosecdef <> (v_proc.nspname = 'replay_private')
       OR (v_proc.nspname = 'replay_private' AND v_proc.prosrc !~ 'auth\.uid\(\)')
       OR has_function_privilege('public', v_proc.oid, 'EXECUTE')
       OR NOT has_function_privilege('authenticated', v_proc.oid, 'EXECUTE')
       OR EXISTS (SELECT 1 FROM pg_roles x WHERE x.rolname IN ('anon', 'service_role', 'qandeel_replay_media')
                     AND has_function_privilege(x.rolname, v_proc.oid, 'EXECUTE'))
       OR EXISTS (SELECT 1 FROM pg_proc p, unnest((p.proargnames)[1:p.pronargs]) a WHERE p.oid = v_proc.oid
                     AND a ~* '(user|owner|actor|creator|author|approver|member|audience|manifest|digest|authority)') THEN
      RAISE EXCEPTION 'S8B-07 CP2-B: % breaks the creator path posture', v_proc.sig;
    END IF;
    -- The two that reach a frozen 40001 (prepare, publish) answer it, and PT409, with one bounded word (0150, S7-01).
    IF v_proc.nspname = 'replay_private' AND v_proc.sig ~ '(prepare_my_replay_video_package_v1|publish_my_replay_video_v1)'
       AND v_proc.prosrc !~ 'WHEN SQLSTATE ''40001'' OR SQLSTATE ''PT409''' THEN
      RAISE EXCEPTION 'S8B-07 CP2-B: % must absorb the frozen 40001 refusals (and PT409) into a bounded answer', v_proc.sig;
    END IF;
  END LOOP;
  IF v_count <> 8 THEN
    RAISE EXCEPTION 'S8B-07 CP2-B: the creator path is exactly four wrappers and four definers (found %)', v_count;
  END IF;
  -- Nothing frozen was granted: the I-06C acts stay executable by no application role.
  IF EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace CROSS JOIN pg_roles x
              WHERE n.nspname = 'public'
                AND p.proname IN ('prepare_replay_distribution_package_v1', 'approve_replay_distribution_v1',
                                  'withdraw_replay_distribution_approval_v1', 'authorize_replay_distribution_v1')
                AND x.rolname IN ('anon', 'authenticated', 'service_role', 'qandeel_replay_media')
                AND has_function_privilege(x.rolname, p.oid, 'EXECUTE'))
     OR EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                 WHERE n.nspname = 'public'
                   AND p.proname IN ('prepare_replay_distribution_package_v1', 'approve_replay_distribution_v1',
                                     'withdraw_replay_distribution_approval_v1', 'authorize_replay_distribution_v1')
                   AND has_function_privilege('public', p.oid, 'EXECUTE')) THEN
    RAISE EXCEPTION 'S8B-07 CP2-B: a frozen I-06C act became executable by an application role';
  END IF;
END$$;

COMMIT;
