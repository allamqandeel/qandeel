-- =====================================================================================================================
-- 0208 — S8B-07 CP2-B — REPLAY-DIST-01: the distribution of the Personal Replay video, made true (forward only).
--
-- Authority: the Product Owner's D-1 … D-6 (incl. D-1b), Q-1 … Q-5, N-1 … N-5 and C-1 (2026-11-30), and the FINAL
-- IMPLEMENTATION AUTHORIZATION — REPLAY-DIST-01; the controlled amendment
-- docs/canonical-authority/connected-worlds-v2/architecture/QANDEEL_S8B-07_REPLAY_DIST_01_CONTROLLED_AMENDMENT_v1.0.md
-- (§1 – §13). No earlier migration is edited; every replaced function keeps its signature, owner and grants.
--
--   M-1   the I-06C source half (0105 §6): the creator's own Personal units, theirs and QANDEEL's, are admissible.
--   M-2a  the analytical seam (0105 §2): the creator alone, for a projection wholly the creator's MY_WORLD.
--   M-2b  the CW2-08 Replay seam (0105 §3): bound to the two real operator gates, never to a caller's claim. No gate is
--         opened here. PUBLISH stays behind the shared Public seam, which stays closed (N-1-B).
--   M-2c  the availability hint v2: a truthful Public publication state beside create / share.
--   M-3   historical topic names: the person's naming lock, the Session baseline, the alias bound, the resolver and
--         read_my_replay_moment_analysis_v2 (REPLAY-DIST-01 §7).
--   M-4   Replay-scoped account erasure (Q-4 = E-1, N-3-B; REPLAY-DIST-01 §10).
-- =====================================================================================================================

BEGIN;

-- ---------------------------------------------------------------------------------------------------------------------
-- M-1. THE SOURCE HALF (D-1, D-1b; amendment §1 – §3). Same signature, outputs and refusal codes as 0105. The analytical
--      half is unchanged in this body: it still delegates whole to the ONE analytical seam (M-2a).
--      Admissible: every SELECTED item is a MY_WORLD Personal unit of the manifest's Session, USER or ASSISTANT, whose
--      unit row (when it exists) is the creator's own, of that Session and of that role. "Mention is not ownership"
--      (A-3 §4): QANDEEL gives no approval of its own and a person mentioned in the material has none.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.derive_replay_distribution_required_approvers_v1(p_replay_version_id uuid)
RETURNS TABLE(source_authority_resolution text, analytical_authority_resolution text,
              authority_requirement_state text, required_approvers uuid[],
              required_approver_count integer)
LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path='' AS $$
DECLARE
  version public.replay_versions;
  manifest public.replay_source_manifest_versions;
  creator uuid;
  analytical record;
  source_state text;
  approvers uuid[];
BEGIN
  IF p_replay_version_id IS NULL THEN
    RAISE EXCEPTION 'REPLAY_DISTRIBUTION_COMMAND_INVALID' USING ERRCODE='22023';
  END IF;
  SELECT v.* INTO version FROM public.replay_versions v WHERE v.id = p_replay_version_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'REPLAY_NOT_AVAILABLE' USING ERRCODE='P0002';
  END IF;
  SELECT m.* INTO manifest FROM public.replay_source_manifest_versions m
   WHERE m.id = version.source_manifest_version_id;
  IF NOT FOUND OR manifest.source_class <> 'MY_WORLD' OR manifest.personal_owner_user_id IS NULL THEN
    RAISE EXCEPTION 'REPLAY_DISTRIBUTION_CONTRADICTORY_STATE' USING ERRCODE='P0001';
  END IF;
  SELECT r.created_by_user_id INTO creator FROM public.replays r WHERE r.id = version.replay_id;
  IF NOT FOUND OR creator IS DISTINCT FROM manifest.personal_owner_user_id THEN
    RAISE EXCEPTION 'REPLAY_DISTRIBUTION_CONTRADICTORY_STATE' USING ERRCODE='P0001';
  END IF;

  -- THE SOURCE HALF (REPLAY-DIST-01 §1 – §3). Every SELECTED item of the exact selection this version binds, and only
  -- the selected ones. Each must be the creator's own Personal material: a unit of the manifest's own Session, in the
  -- role the manifest captured, owned by the creator. Anything else - another person's unit, a unit of another Session,
  -- an item with no unit, a role the substrate does not know - keeps 0105's refusal.
  IF EXISTS (
    SELECT 1 FROM public.replay_selection_spec_items si
      JOIN public.replay_source_manifest_items mi
        ON mi.manifest_version_id = si.source_manifest_version_id
       AND mi.source_item_ordinal = si.source_item_ordinal
      LEFT JOIN public.conversation_units cu ON cu.id = mi.personal_conversation_unit_id
     WHERE si.selection_spec_version_id = version.selection_spec_version_id
       AND (mi.source_class IS DISTINCT FROM 'MY_WORLD'
            OR mi.personal_conversation_unit_id IS NULL
            OR mi.personal_source_role IS NULL
            OR mi.personal_source_role NOT IN ('USER', 'ASSISTANT')
            OR mi.personal_session_id IS DISTINCT FROM manifest.personal_session_id
            OR (cu.id IS NOT NULL AND (cu.user_id IS DISTINCT FROM creator
                                       OR cu.session_id IS DISTINCT FROM mi.personal_session_id
                                       OR cu.source_role IS DISTINCT FROM mi.personal_source_role)))
  ) THEN
    RAISE EXCEPTION 'REPLAY_DISTRIBUTION_SOURCE_AUTHORITY_UNRESOLVED' USING ERRCODE='55000',
      DETAIL='A distributed segment is not the creator''s own Personal material of this Session; its exact protected-human authority requirement is not resolvable from canonical truth, and unresolved never means approval-free.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.replay_selection_spec_items si
     WHERE si.selection_spec_version_id = version.selection_spec_version_id
  ) THEN
    RAISE EXCEPTION 'REPLAY_DISTRIBUTION_CONTRADICTORY_STATE' USING ERRCODE='P0001';
  END IF;
  source_state := 'RESOLVED_EXACT_HUMAN_REQUIREMENT';
  approvers := ARRAY[creator];

  -- THE ANALYTICAL HALF, delegated whole to the ONE seam (unchanged from 0105).
  SELECT a.resolution_state, a.required_approvers INTO analytical
    FROM public.resolve_replay_analytical_distribution_authority_v1(version.analytical_projection_version_id) a;
  IF NOT FOUND OR analytical.resolution_state NOT IN ('RESOLVED_EXACT_HUMAN_REQUIREMENT',
                                                      'RESOLVED_NO_HUMAN_REQUIREMENT') THEN
    RAISE EXCEPTION 'REPLAY_DISTRIBUTION_ANALYTICAL_AUTHORITY_UNRESOLVED' USING ERRCODE='55000',
      DETAIL='The exact human authority requirement of the represented QANDEEL analytical projection is not derivable from canonical truth; a Replay distribution package may not be prepared over it.';
  END IF;
  IF analytical.resolution_state = 'RESOLVED_EXACT_HUMAN_REQUIREMENT'
     AND coalesce(cardinality(analytical.required_approvers), 0) = 0 THEN
    RAISE EXCEPTION 'REPLAY_DISTRIBUTION_CONTRADICTORY_STATE' USING ERRCODE='P0001',
      DETAIL='An exact analytical human requirement that names nobody is contradictory metadata, never an empty requirement.';
  END IF;
  IF analytical.resolution_state = 'RESOLVED_NO_HUMAN_REQUIREMENT'
     AND coalesce(cardinality(analytical.required_approvers), 0) <> 0 THEN
    RAISE EXCEPTION 'REPLAY_DISTRIBUTION_CONTRADICTORY_STATE' USING ERRCODE='P0001',
      DETAIL='An empty analytical human requirement that still names approvers is contradictory metadata.';
  END IF;

  SELECT coalesce(array_agg(DISTINCT x ORDER BY x), ARRAY[]::uuid[]) INTO approvers
    FROM unnest(approvers || coalesce(analytical.required_approvers, ARRAY[]::uuid[])) x;

  RETURN QUERY SELECT source_state, analytical.resolution_state,
    CASE WHEN cardinality(approvers) > 0 THEN 'RESOLVED_EXACT_HUMAN_REQUIREMENT'
         ELSE 'RESOLVED_NO_HUMAN_REQUIREMENT' END,
    approvers, cardinality(approvers);
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- M-2a. THE ANALYTICAL SEAM (D-2; amendment §3, §5). For a projection that is wholly the creator's own MY_WORLD - its
--       manifest MY_WORLD, owned by the Replay's creator, over a Session of the creator - the requirement is exactly
--       the creator. Everything else answers 0105's UNRESOLVED, which fails preparation closed. Nothing about what the
--       analysis contains is removed per destination (§6); nothing hidden is carried as data (§5, the sanitizer).
-- ---------------------------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.resolve_replay_analytical_distribution_authority_v1(
  p_analytical_projection_version_id uuid
) RETURNS TABLE(resolution_state text, required_approvers uuid[], resolution_basis text)
LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path='' AS $$
DECLARE
  v_owner uuid;
BEGIN
  IF p_analytical_projection_version_id IS NULL THEN
    RAISE EXCEPTION 'REPLAY_DISTRIBUTION_COMMAND_INVALID' USING ERRCODE='22023';
  END IF;
  SELECT m.personal_owner_user_id INTO v_owner
    FROM public.replay_analytical_projection_versions p
    JOIN public.replay_source_manifest_versions m ON m.id = p.source_manifest_version_id
    JOIN public.replays r ON r.id = p.replay_id AND r.created_by_user_id = m.personal_owner_user_id
    JOIN public.conversation_sessions s ON s.id = m.personal_session_id AND s.user_id = m.personal_owner_user_id
   WHERE p.id = p_analytical_projection_version_id
     AND p.source_class = 'MY_WORLD' AND m.source_class = 'MY_WORLD'
     AND m.personal_owner_user_id IS NOT NULL;
  IF v_owner IS NULL THEN
    RETURN QUERY SELECT 'UNRESOLVED_ADDITIONAL_HUMAN_REQUIREMENT'::text, NULL::uuid[],
      'The projection is not wholly the creator''s own MY_WORLD analysis; its protected-human SUBJECT authority has no reviewed server-owned producer here, and unresolved never means approval-free'::text;
    RETURN;
  END IF;
  RETURN QUERY SELECT 'RESOLVED_EXACT_HUMAN_REQUIREMENT'::text, ARRAY[v_owner],
    'REPLAY-DIST-01 D-2: the analysis of the creator''s own Personal conversation, as their own player shows it to them; the creator is its one approver (mention is not ownership)'::text;
END$$;

COMMENT ON FUNCTION public.resolve_replay_analytical_distribution_authority_v1(uuid) IS
  'The ONE analytical-layer distribution authority seam (REPLAY-DIST-01 D-2, 0208). A projection wholly the creator''s '
  'own MY_WORLD analysis answers RESOLVED_EXACT_HUMAN_REQUIREMENT with the creator alone; every other projection '
  'answers UNRESOLVED_ADDITIONAL_HUMAN_REQUIREMENT, which fails preparation closed. Never zero approvers.';

-- ---------------------------------------------------------------------------------------------------------------------
-- M-2b. THE CW2-08 REPLAY SEAM (D-3, Q-2, N-1-B; amendment §8). Bound to the two real operator gates; no dimension is
--       accepted from a caller and none is inferred from another.
--         Service availability: PERSONAL_REPLAY (0169) and REPLAY_AUDIO_DISTRIBUTION (0183), each ENABLED with its
--         launch requirements SATISFIED or WAIVED_BY_AUTHORIZED_GOVERNANCE (CW2-08 §22: two distinct gates).
--         Individual entitlement: the creator's own MY_WORLD Replay, finalized under the PERSONAL_REPLAY gate (its
--         launch evidence). No commercial entitlement is invented (D-3).
--         Safety and moderation for DOWNLOAD / SHARE_EXTERNALLY: the Q-2 POLICY (no further content-safety evaluation;
--         the basis never claims one took place). For PUBLISH: delegated to the shared Public publication seam, which
--         the authorization reaches inside the same commit and which stays closed (N-1-B); no Replay exception.
--       No migration opens either gate.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.resolve_replay_distribution_prerequisites_v1(
  p_distribution_package_version_id uuid, p_destination_action text
) RETURNS TABLE(clearance text, safety_state text, moderation_state text, entitlement_state text,
                feature_state text, launch_state text, clearance_basis text)
LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path='' AS $$
DECLARE
  v_package record;
  v_personal replay_private.replay_launch_capability_states;
  v_distribution voice_private.voice_launch_capability_states;
  v_feature boolean;
  v_launch boolean;
  v_entitled boolean;
  v_publish boolean := p_destination_action = 'PUBLISH_TO_PUBLIC_WORLD';
  v_basis text;
BEGIN
  IF p_distribution_package_version_id IS NULL OR p_destination_action IS NULL THEN
    RAISE EXCEPTION 'REPLAY_DISTRIBUTION_COMMAND_INVALID' USING ERRCODE='22023';
  END IF;
  SELECT p.id, p.replay_id, p.destination_action, r.created_by_user_id AS creator,
         m.source_class, m.personal_owner_user_id AS owner
    INTO v_package
    FROM public.replay_distribution_package_versions p
    JOIN public.replays r ON r.id = p.replay_id
    JOIN public.replay_versions v ON v.id = p.replay_version_id AND v.replay_id = p.replay_id
    JOIN public.replay_source_manifest_versions m ON m.id = v.source_manifest_version_id
   WHERE p.id = p_distribution_package_version_id;

  SELECT s.* INTO v_personal FROM replay_private.replay_launch_capability_states s
   WHERE s.capability_scope = 'PERSONAL_REPLAY';
  SELECT s.* INTO v_distribution FROM voice_private.voice_launch_capability_states s
   WHERE s.capability_scope = 'REPLAY_AUDIO_DISTRIBUTION';

  v_feature := coalesce(v_personal.feature_flag_state = 'ENABLED', false)
               AND coalesce(v_distribution.feature_flag_state = 'ENABLED', false);
  v_launch := coalesce(v_personal.launch_requirements_state IN ('SATISFIED', 'WAIVED_BY_AUTHORIZED_GOVERNANCE'), false)
              AND coalesce(v_distribution.launch_requirements_state IN ('SATISFIED', 'WAIVED_BY_AUTHORIZED_GOVERNANCE'), false);
  v_entitled := v_package.id IS NOT NULL
    AND p_destination_action IN ('DOWNLOAD', 'SHARE_EXTERNALLY', 'PUBLISH_TO_PUBLIC_WORLD')
    AND v_package.destination_action = p_destination_action
    AND v_package.source_class = 'MY_WORLD'
    AND v_package.owner IS NOT NULL AND v_package.owner = v_package.creator
    AND EXISTS (SELECT 1 FROM replay_private.personal_replay_launch_evidence e
                 WHERE e.replay_id = v_package.replay_id AND e.command_kind = 'FINALIZE'
                   AND e.capability_scope = 'PERSONAL_REPLAY');

  -- The basis is the true policy basis, within 0104's 240 characters: the gates as read, the entitlement, and where
  -- Safety and moderation are decided. It never claims an evaluation that did not take place.
  v_basis := '0208 REPLAY-DIST-01: gates PERSONAL_REPLAY and REPLAY_AUDIO_DISTRIBUTION '
    || CASE WHEN v_feature AND v_launch THEN 'open' ELSE 'not open' END
    || '; entitlement: the creator''s own finalized MY_WORLD Replay (D-3); safety/moderation: '
    || CASE WHEN v_publish
            THEN 'the shared Public publication seam, in the same commit (N-1-B)'
            ELSE 'Product Owner policy Q-2, no evaluation claimed' END;

  RETURN QUERY SELECT
    CASE WHEN v_feature AND v_launch AND v_entitled THEN 'CLEARED' ELSE 'REFUSED' END::text,
    'SAFETY_ALLOW'::text,
    'MODERATION_ALLOW'::text,
    CASE WHEN v_entitled THEN 'ENTITLED' ELSE 'NOT_ENTITLED' END::text,
    CASE WHEN v_feature THEN 'FEATURE_ENABLED' ELSE 'FEATURE_DISABLED' END::text,
    CASE WHEN v_launch THEN 'LAUNCH_CLEARED' ELSE 'LAUNCH_NOT_CLEARED' END::text,
    v_basis;
END$$;

COMMENT ON FUNCTION public.resolve_replay_distribution_prerequisites_v1(uuid, text) IS
  'The ONE CW2-08 prerequisite seam for a Replay distribution (REPLAY-DIST-01 M-2b, 0208). It reads the two real '
  'operator gates (PERSONAL_REPLAY, REPLAY_AUDIO_DISTRIBUTION) and the creator''s individual entitlement, and clears '
  'only when every one is positive. Save and share carry the Q-2 policy basis, which claims no evaluation; PUBLISH is '
  'delegated to the shared Public publication seam inside the same commit. No dimension is accepted from a caller.';

-- ---------------------------------------------------------------------------------------------------------------------
-- M-2c. THE AVAILABILITY HINT v2 (amendment §9): v1's answer for create / share, and a truthful Public publication
--       state. The app reads v2 and never prepares a PUBLISH while Public publication is not open, so its normal path
--       creates no Public row for a publication that cannot happen. v1 stays as it is: the server's own path to the
--       closed Public gate is what CP2-B proves (N-1-B).
--         AVAILABLE                     the shared Public seam clears and the creator is an admitted Public viewer
--         PUBLIC_PUBLICATION_NOT_OPEN   create / share are possible; the shared Public seam does not clear
--         NOT_AVAILABLE                 no video can be made now, or the creator is not an admitted Public viewer
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION replay_private.read_my_replay_video_availability_v2(p_replay_id uuid, p_replay_version_id uuid)
RETURNS TABLE (create_available boolean, share_available boolean, publish_state text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user uuid := (SELECT auth.uid());
  v_hint record;
  v_public text;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'REPLAY_AUTHENTICATION_REQUIRED' USING ERRCODE = '42501';
  END IF;
  SELECT h.* INTO v_hint FROM replay_private.read_my_replay_video_availability_v1(p_replay_id, p_replay_version_id) h;
  IF NOT coalesce(v_hint.create_available, false) OR NOT coalesce(v_hint.publish_available, false) THEN
    RETURN QUERY SELECT coalesce(v_hint.create_available, false), coalesce(v_hint.share_available, false),
                        'NOT_AVAILABLE'::text;
    RETURN;
  END IF;
  -- The shared Public seam itself, read as it is: it decides every Public publication, Replay's included.
  BEGIN
    SELECT c.clearance INTO v_public
      FROM public.resolve_public_publication_prerequisites_v1(gen_random_uuid(), gen_random_uuid()) c;
  EXCEPTION WHEN OTHERS THEN
    v_public := NULL;
  END;
  RETURN QUERY SELECT true, coalesce(v_hint.share_available, false),
    CASE WHEN v_public = 'CLEARED' THEN 'AVAILABLE' ELSE 'PUBLIC_PUBLICATION_NOT_OPEN' END::text;
END$$;

CREATE FUNCTION public.read_my_replay_video_availability_v2(p_replay_id uuid, p_replay_version_id uuid)
RETURNS TABLE (create_available boolean, share_available boolean, publish_state text)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT r.create_available, r.share_available, r.publish_state FROM replay_private.read_my_replay_video_availability_v2(p_replay_id, p_replay_version_id) r;
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- M-3. HISTORICAL TOPIC NAMES (D-4, D-6, Q-1, §6.1; amendment §7).
--      An alias is shown at Session S, position p, ONLY on positive evidence:
--        BASELINE  S's baseline (written when S was created) covers the alias: it was known before S began;
--        BOUND     the alias's bound for S (written when the alias was set) is below p, or S had no position yet.
--      A missing row is never evidence. The person's naming lock orders every Session creation against every alias of
--      that person, so every (alias, Session) pair written after this migration carries exactly one of the two.
--      Lock order: the naming lock, then the person's clocks in ascending Session order. Session creation takes only
--      the shared naming lock, before its clock exists. A semantic writer holds only its own clock (AF66-01).
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE public.conversation_session_alias_baselines (
  session_id uuid PRIMARY KEY REFERENCES public.session_semantic_clocks (session_id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  alias_high_water bigint,
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT conversation_session_alias_baselines_high_water_check CHECK (alias_high_water IS NULL OR alias_high_water >= 1)
);

CREATE TABLE public.conversation_thread_alias_session_bounds (
  alias_id bigint NOT NULL REFERENCES public.conversation_thread_aliases (id) ON DELETE CASCADE,
  session_id uuid NOT NULL REFERENCES public.session_semantic_clocks (session_id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  known_after_sp integer,
  CONSTRAINT conversation_thread_alias_session_bounds_pk PRIMARY KEY (alias_id, session_id),
  CONSTRAINT conversation_thread_alias_session_bounds_sp_check CHECK (known_after_sp IS NULL OR known_after_sp >= 1)
);
CREATE INDEX conversation_thread_alias_session_bounds_session_idx
  ON public.conversation_thread_alias_session_bounds (session_id, alias_id);

CREATE FUNCTION public.reject_conversation_name_evidence_mutation_v1()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  RAISE EXCEPTION 'historical name evidence is append-only' USING ERRCODE='55000';
END;
$$;
CREATE TRIGGER conversation_session_alias_baselines_append_only
  BEFORE UPDATE ON public.conversation_session_alias_baselines
  FOR EACH ROW EXECUTE FUNCTION public.reject_conversation_name_evidence_mutation_v1();
CREATE TRIGGER conversation_thread_alias_session_bounds_append_only
  BEFORE UPDATE ON public.conversation_thread_alias_session_bounds
  FOR EACH ROW EXECUTE FUNCTION public.reject_conversation_name_evidence_mutation_v1();

ALTER TABLE public.conversation_session_alias_baselines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_thread_alias_session_bounds ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.conversation_session_alias_baselines FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON TABLE public.conversation_thread_alias_session_bounds FROM PUBLIC, anon, authenticated, service_role;

-- The person's naming lock: one transaction-scoped advisory key per person, in the repository's advisory idiom.
CREATE FUNCTION public.conversation_naming_lock_key_v1(p_user_id uuid)
RETURNS bigint LANGUAGE sql IMMUTABLE SET search_path='' AS $$
  SELECT pg_catalog.hashtextextended('qandeel.thread_naming:' || p_user_id::text, 0);
$$;

-- Session creation (0065's trigger, replaced forward): the clock exactly as before, then the baseline, both under the
-- person's SHARED naming lock. Two Sessions of one person never wait for each other.
CREATE OR REPLACE FUNCTION public.provision_session_semantic_clock_v1()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  PERFORM pg_catalog.pg_advisory_xact_lock_shared(public.conversation_naming_lock_key_v1(NEW.user_id));
  INSERT INTO public.session_semantic_clocks (session_id, user_id)
  VALUES (NEW.id, NEW.user_id)
  ON CONFLICT (session_id) DO NOTHING;
  INSERT INTO public.conversation_session_alias_baselines (session_id, user_id, alias_high_water)
  SELECT NEW.id, NEW.user_id,
         (SELECT max(a.id) FROM public.conversation_thread_aliases a WHERE a.user_id = NEW.user_id)
   WHERE EXISTS (SELECT 1 FROM public.session_semantic_clocks c WHERE c.session_id = NEW.id AND c.user_id = NEW.user_id)
  ON CONFLICT (session_id) DO NOTHING;
  RETURN NULL;
END;$$;

-- The alias (0198's, replaced forward): same signature, outputs, grants, ledger and refusals. In the same
-- transaction and before the alias is written: the EXCLUSIVE naming lock, then FOR SHARE on every clock of the caller in
-- ascending Session order (a semantic commit in progress is waited for; none can commit until the alias does), then one
-- bound per Session. Its own lock_timeout is below the default deadlock_timeout, so in any wait cycle the rename gives
-- way first (55P03, retried by the API) and a conversation transaction is never the deadlock victim.
CREATE OR REPLACE FUNCTION public.set_conversation_thread_alias_v1(p_thread_id uuid, p_alias text)
RETURNS TABLE (thread_id uuid, alias text, created_at timestamptz)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' SET lock_timeout = '500ms' AS $$
DECLARE
  caller uuid := auth.uid();
  normalised text;
  v_alias public.conversation_thread_aliases;
BEGIN
  IF caller IS NULL THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';
  END IF;
  IF p_thread_id IS NULL THEN
    RAISE EXCEPTION 'INVALID_THREAD_ID' USING ERRCODE='22023';
  END IF;
  normalised := btrim(regexp_replace(coalesce(p_alias, ''), '\s+', ' ', 'g'));
  IF length(normalised) < 1 OR length(normalised) > 60 THEN
    RAISE EXCEPTION 'INVALID_ALIAS' USING ERRCODE='22023',
      DETAIL='An alias is 1..60 characters after whitespace normalisation.';
  END IF;
  -- Ownership, with no existence oracle: an unknown Thread and another person's Thread answer alike.
  IF NOT EXISTS (SELECT 1 FROM public.conversation_threads t WHERE t.id = p_thread_id AND t.user_id = caller) THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';
  END IF;
  -- Each statement must see every Session committed before the lock: READ COMMITTED only (the API's level).
  IF pg_catalog.current_setting('transaction_isolation') <> 'read committed' THEN
    RAISE EXCEPTION 'ALIAS_ISOLATION_UNSUPPORTED' USING ERRCODE='25000';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(public.conversation_naming_lock_key_v1(caller));
  PERFORM 1 FROM public.session_semantic_clocks c WHERE c.user_id = caller ORDER BY c.session_id FOR SHARE;
  INSERT INTO public.conversation_thread_aliases (thread_id, user_id, alias)
  VALUES (p_thread_id, caller, normalised)
  RETURNING * INTO v_alias;
  INSERT INTO public.conversation_thread_alias_session_bounds (alias_id, session_id, user_id, known_after_sp)
  SELECT v_alias.id, c.session_id, caller, c.current_sp
    FROM public.session_semantic_clocks c WHERE c.user_id = caller;
  RETURN QUERY SELECT v_alias.thread_id, v_alias.alias, v_alias.created_at;
END;
$$;

-- The ONE historical-name function: {text, source, evidence} for one Thread of one person at one Session position.
-- Executable by no application role; the moment read below is its one caller. A future source (a QANDEEL title owned
-- by INTEL-SEMANTIC-REVIEW-01) is one more branch with its own known-at evidence; nothing in Replay is rebuilt.
CREATE FUNCTION replay_private.resolve_thread_name_at_v1(p_user_id uuid, p_thread_id uuid, p_session_id uuid, p_sp integer)
RETURNS TABLE (name_text text, name_source text, evidence text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_thread public.conversation_threads;
  v_alias record;
  v_wording text;
BEGIN
  IF p_user_id IS NULL OR p_thread_id IS NULL OR p_session_id IS NULL OR p_sp IS NULL OR p_sp < 1 THEN
    RAISE EXCEPTION 'REPLAY_REQUEST_INVALID' USING ERRCODE = '22023';
  END IF;
  SELECT t.* INTO v_thread FROM public.conversation_threads t WHERE t.id = p_thread_id AND t.user_id = p_user_id;
  IF NOT FOUND THEN
    RETURN QUERY SELECT NULL::text, 'NONE'::text, 'NONE'::text;
    RETURN;
  END IF;
  -- 1. The newest alias KNOWN at p, on positive evidence only.
  SELECT a.alias,
         CASE WHEN EXISTS (SELECT 1 FROM public.conversation_session_alias_baselines b
                            WHERE b.session_id = p_session_id AND b.user_id = p_user_id AND b.alias_high_water >= a.id)
              THEN 'BASELINE' ELSE 'BOUND' END AS evidence
    INTO v_alias
    FROM public.conversation_thread_aliases a
   WHERE a.thread_id = p_thread_id AND a.user_id = p_user_id
     AND (EXISTS (SELECT 1 FROM public.conversation_session_alias_baselines b
                   WHERE b.session_id = p_session_id AND b.user_id = p_user_id AND b.alias_high_water >= a.id)
          OR EXISTS (SELECT 1 FROM public.conversation_thread_alias_session_bounds d
                      WHERE d.alias_id = a.id AND d.session_id = p_session_id AND d.user_id = p_user_id
                        AND (d.known_after_sp IS NULL OR p_sp > d.known_after_sp)))
   ORDER BY a.id DESC
   LIMIT 1;
  IF FOUND THEN
    RETURN QUERY SELECT v_alias.alias, 'USER_ALIAS'::text, v_alias.evidence::text;
    RETURN;
  END IF;
  -- 2. The grounding wording (0198's own derivation, unchanged), once the Thread is established at p.
  IF v_thread.established_session_id IS DISTINCT FROM p_session_id OR v_thread.established_sp <= p_sp THEN
    SELECT left(btrim(regexp_replace(r.anchor_text, '\s+', ' ', 'g')), 80) INTO v_wording
      FROM public.conversation_emerging_focuses f
      JOIN public.conversation_reference_resolutions r
        ON r.resolved_handle_id = f.grounding_handle_id AND r.session_id = f.session_id
     WHERE f.id = v_thread.grounding_emerging_focus_id
       AND r.session_position <= v_thread.established_sp
       AND btrim(r.anchor_text) <> ''
     ORDER BY r.session_position, r.same_sp_event_sequence, r.reference_index
     LIMIT 1;
    IF v_wording IS NOT NULL THEN
      RETURN QUERY SELECT v_wording, 'GROUNDING_WORDING'::text, 'GROUNDING_RESOLUTION'::text;
      RETURN;
    END IF;
  END IF;
  -- 3. No known name.
  RETURN QUERY SELECT NULL::text, 'NONE'::text, 'NONE'::text;
END$$;

-- The moment read v2: v1's answer unchanged (its `analysis`, digest-verified as before) and, only when AVAILABLE, each
-- Thread's historical name at the moment's represented position. No `origin`, no evidence class, nothing else.
CREATE FUNCTION replay_private.read_my_replay_moment_analysis_v2(
  p_replay_id uuid, p_replay_version_id uuid, p_selected_ordinal integer
) RETURNS TABLE (outcome text, selected_ordinal integer, tc integer, analysis jsonb, thread_names jsonb)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user uuid := (SELECT auth.uid());
  v_row record;
  v_session uuid;
  v_names jsonb;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'REPLAY_AUTHENTICATION_REQUIRED' USING ERRCODE = '42501';
  END IF;
  FOR v_row IN SELECT r.* FROM replay_private.read_my_replay_moment_analysis_v1(p_replay_id, p_replay_version_id, p_selected_ordinal) r LOOP
    v_names := NULL;
    IF v_row.outcome = 'AVAILABLE' THEN
      SELECT m.personal_session_id INTO v_session
        FROM public.replay_versions v
        JOIN public.replays rp ON rp.id = v.replay_id AND rp.created_by_user_id = v_user
        JOIN public.replay_source_manifest_versions m ON m.id = v.source_manifest_version_id AND m.source_class = 'MY_WORLD'
       WHERE v.id = p_replay_version_id AND v.replay_id = p_replay_id;
      SELECT coalesce(jsonb_agg(jsonb_build_object('threadId', e.value ->> 'id',
                                                   'name', jsonb_build_object('text', n.name_text, 'source', n.name_source))
                                ORDER BY e.ordinality), '[]'::jsonb)
        INTO v_names
        FROM jsonb_array_elements(coalesce(v_row.analysis -> 'threads', '[]'::jsonb)) WITH ORDINALITY AS e(value, ordinality)
        CROSS JOIN LATERAL replay_private.resolve_thread_name_at_v1(v_user, (e.value ->> 'id')::uuid, v_session, v_row.tc) n;
    END IF;
    RETURN QUERY SELECT v_row.outcome, v_row.selected_ordinal, v_row.tc, v_row.analysis, v_names;
  END LOOP;
END$$;

CREATE FUNCTION public.read_my_replay_moment_analysis_v2(p_replay_id uuid, p_replay_version_id uuid, p_selected_ordinal integer)
RETURNS TABLE (outcome text, selected_ordinal integer, tc integer, analysis jsonb, thread_names jsonb)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT r.outcome, r.selected_ordinal, r.tc, r.analysis, r.thread_names
    FROM replay_private.read_my_replay_moment_analysis_v2(p_replay_id, p_replay_version_id, p_selected_ordinal) r;
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- M-4. REPLAY-SCOPED ACCOUNT ERASURE (Q-4 = E-1, N-3-B; amendment §10). The creator's own distribution of their own
--      Personal Replays, and the Public rows the Replay bridge itself wrote for it, go with the account; nothing else
--      changes. Covered, with provenance proven before any delete:
--        the packages of the creator's all-MY_WORLD Replays, with their approvers, approvals, withdrawals, descriptors,
--        preparation and authorization commands and authorizations - unless the package was ever published or carries
--        reconciliation evidence (those stay REPLAY_OUTSIDE_PERSONAL, owned by QAN-BL-ACCT-03 / Stage 9);
--        a Public experience the bridge drafted for such a package (its draft command is the bridge's own derived id),
--        every manifest of which is a bridge artifact of the creator's packages, never published, and named by nothing
--        outside the bridge's own rows (every other referencing relation below, pinned against the catalogue by
--        verify-0208);
--        the creator's Public Identity only when the bridge provisioned it (its ENSURE command and a bridge draft were
--        written by one transaction) and nothing but bridge experiences ever used it.
--      Kept: independent Public data and an identity used independently - the census still reports them, so the
--      coordinator still answers BLOCKED for them, as before. The voice_private delivery rows (fingerprints, windows,
--      evidence, uploads, attempts, media objects, serving) already go with the account row (0207, ON DELETE CASCADE),
--      and every key they held becomes due in the erasure ledger.
-- ---------------------------------------------------------------------------------------------------------------------

-- (a) The five append-only guards the covered rows sit behind, narrowed IN PLACE exactly as 0169 narrowed its two: the
--     live body byte for byte after 0169's prefix - DELETE only, only inside the coordinator's own authorized erasure.
CREATE TEMPORARY TABLE s8b_07_0208_guard_bodies (fn text PRIMARY KEY, before_src text NOT NULL, prefix_at integer NOT NULL)
    ON COMMIT DROP;
DO $$
DECLARE
  guards constant text[] := ARRAY[
    'public.reject_replay_distribution_mutation_v1()',
    'public.reject_publication_package_mutation_v1()',
    'public.reject_public_experience_history_mutation_v1()',
    'public.reject_publication_approval_state_mutation_v1()',
    'public.reject_public_command_history_mutation_v1()'];
  prefix constant text := E'\n  -- S7-01 (0169): the governed account erasure alone may DELETE; nothing else changes.\n'
    || E'  IF TG_OP = ''DELETE'' THEN\n'
    || E'    IF pg_catalog.current_setting(''qandeel.account_erasure'', true) = pg_catalog.txid_current()::text THEN\n'
    || E'      IF account_erasure_private.erasure_authorized_v1() THEN RETURN OLD; END IF;\n'
    || E'    END IF;\n'
    || E'  END IF;';
  guard text;
  definition text;
  source text;
  at integer;
BEGIN
  FOREACH guard IN ARRAY guards LOOP
    SELECT pg_get_functiondef(p.oid), p.prosrc INTO definition, source FROM pg_proc p WHERE p.oid = guard::regprocedure;
    at := regexp_instr(source, '\mBEGIN\M');
    IF at = 0 OR strpos(definition, source) = 0 OR strpos(source, 'qandeel.account_erasure') > 0 THEN
      RAISE EXCEPTION '0208: % has no recognizable body, or was already narrowed', guard;
    END IF;
    INSERT INTO s8b_07_0208_guard_bodies (fn, before_src, prefix_at) VALUES (guard, source, at);
    EXECUTE replace(definition, source, substr(source, 1, at + 4) || prefix || substr(source, at + 5));
  END LOOP;
  FOREACH guard IN ARRAY guards LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_proc p JOIN s8b_07_0208_guard_bodies b ON b.fn = guard
       WHERE p.oid = guard::regprocedure
         AND p.prosrc = substr(b.before_src, 1, b.prefix_at + 4) || prefix || substr(b.before_src, b.prefix_at + 5)
         AND pg_get_userbyid(p.proowner) = 'postgres' AND p.prorettype = 'trigger'::regtype) THEN
      RAISE EXCEPTION '0208: % was not narrowed exactly', guard;
    END IF;
  END LOOP;
END$$;

-- (b) Provenance. The Public experiences the Replay bridge drafted for the person's own Personal Replays, and that
--     nothing but the bridge's own rows names.
CREATE FUNCTION account_erasure_private.replay_bridge_experiences_v1(p_user uuid)
RETURNS uuid[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT coalesce(array_agg(DISTINCT a.public_experience_id ORDER BY a.public_experience_id), ARRAY[]::uuid[])
    FROM public.replay_public_distribution_artifacts a
    JOIN public.replay_distribution_package_versions p ON p.id = a.distribution_package_version_id
    JOIN public.replays r ON r.id = p.replay_id AND r.created_by_user_id = p_user
   WHERE p_user IS NOT NULL AND p.source_class = 'MY_WORLD'
     AND NOT EXISTS (SELECT 1 FROM public.replay_source_manifest_versions m WHERE m.replay_id = r.id AND m.source_class <> 'MY_WORLD')
     -- The bridge drafted it: its draft command is the id the bridge derives from this package's preparation command.
     AND EXISTS (SELECT 1 FROM public.replay_distribution_prepare_commands c
                   JOIN public.public_experience_draft_commands d
                     ON d.id = replay_private.derive_identity_v1('REPLAY_VIDEO_PUBLIC_DRAFT', p_user, c.id)
                    AND d.experience_id = a.public_experience_id AND d.actor_user_id = p_user
                  WHERE c.distribution_package_version_id = p.id AND c.actor_user_id = p_user)
     -- Every Public manifest of it is a bridge artifact of the person's own packages.
     AND NOT EXISTS (SELECT 1 FROM public.publication_package_manifest_versions mv
                      WHERE mv.experience_id = a.public_experience_id
                        AND NOT EXISTS (SELECT 1 FROM public.replay_public_distribution_artifacts b
                                          JOIN public.replay_distribution_package_versions bp ON bp.id = b.distribution_package_version_id
                                          JOIN public.replays br ON br.id = bp.replay_id AND br.created_by_user_id = p_user
                                         WHERE b.public_manifest_version_id = mv.id AND b.public_experience_id = mv.experience_id))
     -- Never published, and named by nothing outside the bridge's own rows (every other referencing relation).
     AND NOT EXISTS (SELECT 1 FROM public_compose_private.discard_commands x WHERE x.experience_id = a.public_experience_id)
     AND NOT EXISTS (SELECT 1 FROM public_compose_private.experience_section_events x WHERE x.experience_id = a.public_experience_id)
     AND NOT EXISTS (SELECT 1 FROM public_compose_private.experience_sections x WHERE x.experience_id = a.public_experience_id)
     AND NOT EXISTS (SELECT 1 FROM public_compose_private.topic_drafts x WHERE x.prepared_experience_id = a.public_experience_id)
     AND NOT EXISTS (SELECT 1 FROM public_compose_private.version_titles x WHERE x.experience_id = a.public_experience_id)
     AND NOT EXISTS (SELECT 1 FROM public_compose_source_private.item_presentation x
                       JOIN public.publication_package_manifest_versions mv ON mv.id = x.manifest_version_id
                      WHERE mv.experience_id = a.public_experience_id)
     AND NOT EXISTS (SELECT 1 FROM public_compose_source_private.version_search_documents x WHERE x.experience_id = a.public_experience_id)
     AND NOT EXISTS (SELECT 1 FROM public.public_discussion_posts x WHERE x.experience_id = a.public_experience_id)
     AND NOT EXISTS (SELECT 1 FROM public.public_experience_disappearance_commands x WHERE x.experience_id = a.public_experience_id)
     AND NOT EXISTS (SELECT 1 FROM public.public_experience_publication_state x WHERE x.experience_id = a.public_experience_id)
     AND NOT EXISTS (SELECT 1 FROM public.public_experience_publish_commands x WHERE x.experience_id = a.public_experience_id)
     AND NOT EXISTS (SELECT 1 FROM public.public_experience_search_projection x WHERE x.experience_id = a.public_experience_id)
     AND NOT EXISTS (SELECT 1 FROM public.public_experience_semantic_placement_commands x WHERE x.experience_id = a.public_experience_id)
     AND NOT EXISTS (SELECT 1 FROM public.public_experience_semantic_placements x WHERE x.experience_id = a.public_experience_id)
     AND NOT EXISTS (SELECT 1 FROM public.public_experience_text_derivative_bodies x
                       JOIN public.publication_package_manifest_items i ON i.package_item_id = x.package_item_id
                       JOIN public.publication_package_manifest_versions mv ON mv.id = i.manifest_version_id
                      WHERE mv.experience_id = a.public_experience_id)
     AND NOT EXISTS (SELECT 1 FROM public.public_experience_vitality_state x WHERE x.experience_id = a.public_experience_id)
     AND NOT EXISTS (SELECT 1 FROM public.public_qandeel_responses x WHERE x.experience_id = a.public_experience_id)
     AND NOT EXISTS (SELECT 1 FROM public_region_private.region_slots x WHERE x.experience_id = a.public_experience_id)
     AND NOT EXISTS (SELECT 1 FROM public_relation_private.explicit_relations x
                      WHERE x.target_experience_id = a.public_experience_id OR x.source_experience_id = a.public_experience_id)
     AND NOT EXISTS (SELECT 1 FROM public_semantic_private.semantic_interpretations x WHERE x.experience_id = a.public_experience_id)
     AND NOT EXISTS (SELECT 1 FROM public_semantic_private.semantic_work x WHERE x.experience_id = a.public_experience_id)
     AND NOT EXISTS (SELECT 1 FROM public_spatial_private.spatial_placements x WHERE x.experience_id = a.public_experience_id)
     AND NOT EXISTS (SELECT 1 FROM public_spatial_private.spatial_requests x WHERE x.experience_id = a.public_experience_id)
     AND NOT EXISTS (SELECT 1 FROM public.publication_package_prepare_commands x WHERE x.experience_id = a.public_experience_id)
     AND NOT EXISTS (SELECT 1 FROM public.replay_source_manifest_items x
                       JOIN public.publication_package_manifest_versions mv ON mv.id = x.public_manifest_version_id
                      WHERE mv.experience_id = a.public_experience_id)
     AND NOT EXISTS (SELECT 1 FROM public.replay_source_manifest_versions x WHERE x.public_experience_id = a.public_experience_id);
$$;

CREATE FUNCTION account_erasure_private.replay_bridge_manifests_v1(p_user uuid)
RETURNS uuid[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT coalesce(array_agg(mv.id ORDER BY mv.id), ARRAY[]::uuid[])
    FROM public.publication_package_manifest_versions mv
   WHERE mv.experience_id = ANY (account_erasure_private.replay_bridge_experiences_v1(p_user));
$$;

-- The person's Public Identity, only when the bridge provisioned it and nothing but bridge experiences used it: its one
-- command is the ENSURE, written by the very transaction that wrote a bridge draft command (the same writing
-- transaction id; neither row is ever updated); no experience, control, manifest, placement or post of it is anything
-- but the bridge's. An identity the person established or used on their own is never this.
CREATE FUNCTION account_erasure_private.replay_bridge_identity_v1(p_user uuid)
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH bridge AS (SELECT account_erasure_private.replay_bridge_experiences_v1(p_user) AS experiences)
  SELECT i.public_identity_ref
    FROM public.public_identities i CROSS JOIN bridge
   WHERE p_user IS NOT NULL AND i.user_id = p_user
     AND cardinality(bridge.experiences) > 0
     AND NOT EXISTS (SELECT 1 FROM public.public_identity_commands c
                      WHERE c.public_identity_ref = i.public_identity_ref AND c.command_kind <> 'ENSURE_PUBLIC_IDENTITY')
     AND EXISTS (SELECT 1 FROM public.public_identity_commands c
                   JOIN public.public_experience_draft_commands d
                     ON d.xmin = c.xmin AND d.actor_user_id = p_user AND d.experience_id = ANY (bridge.experiences)
                  WHERE c.public_identity_ref = i.public_identity_ref AND c.command_kind = 'ENSURE_PUBLIC_IDENTITY'
                    AND c.actor_user_id = p_user)
     AND NOT EXISTS (SELECT 1 FROM public.public_experiences e
                      WHERE e.created_by_public_identity_ref = i.public_identity_ref AND NOT (e.id = ANY (bridge.experiences)))
     AND NOT EXISTS (SELECT 1 FROM public.public_experience_controllers c
                      WHERE c.controller_public_identity_ref = i.public_identity_ref AND NOT (c.experience_id = ANY (bridge.experiences)))
     AND NOT EXISTS (SELECT 1 FROM public.publication_package_manifest_versions mv
                      WHERE mv.publisher_public_identity_ref = i.public_identity_ref AND NOT (mv.experience_id = ANY (bridge.experiences)))
     AND NOT EXISTS (SELECT 1 FROM public.public_experience_semantic_placements x WHERE x.recorded_by_public_identity_ref = i.public_identity_ref)
     AND NOT EXISTS (SELECT 1 FROM public.public_discussion_posts x WHERE x.author_public_identity_ref = i.public_identity_ref);
$$;

-- The person's packages the module erases: of their all-MY_WORLD Replays, never published, with no reconciliation
-- evidence and no approver but the creator, and every Public artifact of which is a bridge experience above.
CREATE FUNCTION account_erasure_private.replay_erasable_packages_v1(p_user uuid)
RETURNS uuid[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH bridge AS (SELECT account_erasure_private.replay_bridge_experiences_v1(p_user) AS experiences)
  SELECT coalesce(array_agg(p.id ORDER BY p.id), ARRAY[]::uuid[])
    FROM public.replay_distribution_package_versions p
    JOIN public.replays r ON r.id = p.replay_id AND r.created_by_user_id = p_user
    CROSS JOIN bridge
   WHERE p_user IS NOT NULL AND p.source_class = 'MY_WORLD'
     AND NOT EXISTS (SELECT 1 FROM public.replay_source_manifest_versions m WHERE m.replay_id = r.id AND m.source_class <> 'MY_WORLD')
     AND NOT EXISTS (SELECT 1 FROM public.replay_distribution_reconciliation_events x WHERE x.distribution_package_version_id = p.id)
     AND NOT EXISTS (SELECT 1 FROM public.replay_reconciliation_commands x WHERE x.distribution_package_version_id = p.id)
     AND NOT EXISTS (SELECT 1 FROM public.replay_distribution_authorizations z
                      WHERE z.distribution_package_version_id = p.id AND z.published_experience_version_id IS NOT NULL)
     AND NOT EXISTS (SELECT 1 FROM public.replay_distribution_required_approvers x
                      WHERE x.distribution_package_version_id = p.id AND x.approver_user_id <> p_user)
     AND NOT EXISTS (SELECT 1 FROM public.replay_public_distribution_artifacts a
                      WHERE a.distribution_package_version_id = p.id AND NOT (a.public_experience_id = ANY (bridge.experiences)));
$$;

-- (c) The module. Runs only inside the coordinator's authorized erasure, called by the Personal Replay module before its
--     own deletes (the packages restrict the Replays). Children first, in the order the restrictive foreign keys require.
CREATE FUNCTION account_erasure_private.erase_replay_distribution_v1(p_deletion_id uuid, p_user uuid)
RETURNS integer
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_packages uuid[];
  v_experiences uuid[];
  v_manifests uuid[];
  v_identity uuid;
BEGIN
  IF p_deletion_id IS NULL OR p_user IS NULL THEN
    RAISE EXCEPTION 'ACCOUNT_ERASURE_CONTRADICTORY_REPLAY' USING ERRCODE = 'P0001';
  END IF;
  v_experiences := account_erasure_private.replay_bridge_experiences_v1(p_user);
  v_manifests := account_erasure_private.replay_bridge_manifests_v1(p_user);
  v_identity := account_erasure_private.replay_bridge_identity_v1(p_user);
  v_packages := account_erasure_private.replay_erasable_packages_v1(p_user);
  -- The census already proved every package of the person's Replays erasable; anything else is a contradiction.
  IF EXISTS (SELECT 1 FROM public.replay_distribution_package_versions p
               JOIN public.replays r ON r.id = p.replay_id AND r.created_by_user_id = p_user
              WHERE NOT (p.id = ANY (v_packages))) THEN
    RAISE EXCEPTION 'ACCOUNT_ERASURE_CONTRADICTORY_REPLAY' USING ERRCODE = 'P0001';
  END IF;

  -- The Replay distribution rows.
  DELETE FROM public.replay_distribution_authorization_commands x WHERE x.distribution_package_version_id = ANY (v_packages);
  DELETE FROM public.replay_distribution_authorizations x WHERE x.distribution_package_version_id = ANY (v_packages);
  DELETE FROM public.replay_distribution_withdrawal_commands x WHERE x.distribution_package_version_id = ANY (v_packages);
  DELETE FROM public.replay_distribution_approval_withdrawal_events x WHERE x.distribution_package_version_id = ANY (v_packages);
  DELETE FROM public.replay_distribution_prepare_commands x WHERE x.distribution_package_version_id = ANY (v_packages);
  DELETE FROM public.replay_distribution_approvals x WHERE x.distribution_package_version_id = ANY (v_packages);
  DELETE FROM public.replay_public_distribution_artifacts x WHERE x.distribution_package_version_id = ANY (v_packages);
  DELETE FROM public.replay_distribution_export_descriptors x WHERE x.distribution_package_version_id = ANY (v_packages);
  DELETE FROM public.replay_distribution_required_approvers x WHERE x.distribution_package_version_id = ANY (v_packages);
  DELETE FROM public.replay_distribution_package_versions x WHERE x.id = ANY (v_packages);

  -- The Public rows the bridge wrote for them.
  DELETE FROM public.publication_approval_withdrawal_commands x WHERE x.manifest_version_id = ANY (v_manifests);
  DELETE FROM public.publication_approval_withdrawal_events x WHERE x.manifest_version_id = ANY (v_manifests);
  DELETE FROM public.public_experience_review_ready_commands x WHERE x.experience_id = ANY (v_experiences);
  DELETE FROM public.public_experience_draft_commands x WHERE x.experience_id = ANY (v_experiences);
  DELETE FROM public.public_experience_lifecycle_events x WHERE x.experience_id = ANY (v_experiences);
  DELETE FROM public.publication_manifest_approvals x WHERE x.manifest_version_id = ANY (v_manifests);
  DELETE FROM public.publication_manifest_required_approvers x WHERE x.manifest_version_id = ANY (v_manifests);
  DELETE FROM public.publication_package_item_authority x WHERE x.manifest_version_id = ANY (v_manifests);
  DELETE FROM public.publication_package_item_provenance x WHERE x.manifest_version_id = ANY (v_manifests);
  UPDATE public.public_experiences x SET current_experience_version_id = NULL WHERE x.id = ANY (v_experiences);
  DELETE FROM public.public_experience_controllers x WHERE x.experience_id = ANY (v_experiences);
  DELETE FROM public.public_experience_versions x WHERE x.experience_id = ANY (v_experiences);
  DELETE FROM public.publication_package_manifest_items x WHERE x.manifest_version_id = ANY (v_manifests);
  DELETE FROM public.publication_package_manifest_versions x WHERE x.id = ANY (v_manifests);
  DELETE FROM public.public_experiences x WHERE x.id = ANY (v_experiences);
  IF v_identity IS NOT NULL THEN
    DELETE FROM public.public_identity_commands x WHERE x.public_identity_ref = v_identity;
    DELETE FROM public.public_identity_display_state x WHERE x.public_identity_ref = v_identity;
    DELETE FROM public.public_identities x WHERE x.public_identity_ref = v_identity AND x.user_id = p_user;
  END IF;
  RETURN cardinality(v_packages);
END$$;

-- (d) The Personal Replay module (0169), replaced forward: its body byte for byte, with the distribution module called
--     first. It still names no distribution relation itself (0169's assertion).
DO $$
DECLARE
  definition text;
  anchor constant text := E'  v_manifests := ARRAY(SELECT m.id FROM public.replay_source_manifest_versions m WHERE m.replay_id = ANY (v_replays));\n';
  call constant text := E'  -- 0208 (REPLAY-DIST-01 M-4): the person''s own distribution and the bridge''s Public rows first.\n'
    || E'  PERFORM account_erasure_private.erase_replay_distribution_v1(p_deletion_id, p_user);\n';
BEGIN
  SELECT pg_get_functiondef(p.oid) INTO definition FROM pg_proc p
   WHERE p.oid = 'account_erasure_private.erase_personal_replays_v1(uuid,uuid)'::regprocedure;
  IF array_length(string_to_array(definition, anchor), 1) <> 2 OR strpos(definition, 'erase_replay_distribution_v1') > 0 THEN
    RAISE EXCEPTION '0208: the Personal Replay module has no unique anchor, or was already extended';
  END IF;
  EXECUTE replace(definition, anchor, call || anchor);
END$$;

-- (e) The residue census (0169's), replaced forward IN PLACE: nine probes no longer count what (c) erases; every other
--     probe is byte for byte unchanged. What (c) does not erase is still counted, so it still answers BLOCKED.
DO $$
DECLARE
  definition text;
  edits constant text[][] := ARRAY[
    ARRAY['public.public_experience_draft_commands x WHERE x.actor_user_id = p_user)',
          'public.public_experience_draft_commands x WHERE x.actor_user_id = p_user AND NOT (x.experience_id = ANY (account_erasure_private.replay_bridge_experiences_v1(p_user))))'],
    ARRAY['public.public_experience_review_ready_commands x WHERE x.actor_user_id = p_user)',
          'public.public_experience_review_ready_commands x WHERE x.actor_user_id = p_user AND NOT (x.experience_id = ANY (account_erasure_private.replay_bridge_experiences_v1(p_user))))'],
    ARRAY['public.public_identities x WHERE x.user_id = p_user)',
          'public.public_identities x WHERE x.user_id = p_user AND x.public_identity_ref IS DISTINCT FROM account_erasure_private.replay_bridge_identity_v1(p_user))'],
    ARRAY['public.public_identity_commands x WHERE x.actor_user_id = p_user)',
          'public.public_identity_commands x WHERE x.actor_user_id = p_user AND x.public_identity_ref IS DISTINCT FROM account_erasure_private.replay_bridge_identity_v1(p_user))'],
    ARRAY['public.publication_approval_withdrawal_commands x WHERE x.actor_user_id = p_user)',
          'public.publication_approval_withdrawal_commands x WHERE x.actor_user_id = p_user AND NOT (x.manifest_version_id = ANY (account_erasure_private.replay_bridge_manifests_v1(p_user))))'],
    ARRAY['public.publication_manifest_required_approvers x WHERE x.approver_user_id = p_user)',
          'public.publication_manifest_required_approvers x WHERE x.approver_user_id = p_user AND NOT (x.manifest_version_id = ANY (account_erasure_private.replay_bridge_manifests_v1(p_user))))'],
    ARRAY['public.replay_distribution_authorizations x WHERE x.authorized_by_user_id = p_user)',
          'public.replay_distribution_authorizations x WHERE x.authorized_by_user_id = p_user AND NOT (x.distribution_package_version_id = ANY (account_erasure_private.replay_erasable_packages_v1(p_user))))'],
    ARRAY['public.replay_distribution_required_approvers x WHERE x.approver_user_id = p_user)',
          'public.replay_distribution_required_approvers x WHERE x.approver_user_id = p_user AND NOT (x.distribution_package_version_id = ANY (account_erasure_private.replay_erasable_packages_v1(p_user))))'],
    ARRAY['public.replay_distribution_package_versions d WHERE d.replay_id = r.id)',
          'public.replay_distribution_package_versions d WHERE d.replay_id = r.id AND NOT (d.id = ANY (account_erasure_private.replay_erasable_packages_v1(p_user))))']];
  i integer;
BEGIN
  SELECT pg_get_functiondef(p.oid) INTO definition FROM pg_proc p
   WHERE p.oid = 'account_erasure_private.residue_classes_v1(uuid,uuid[])'::regprocedure;
  FOR i IN 1 .. array_length(edits, 1) LOOP
    IF array_length(string_to_array(definition, edits[i][1]), 1) <> 2 THEN
      RAISE EXCEPTION '0208: census probe % is not exactly once in the live census', i;
    END IF;
    definition := replace(definition, edits[i][1], edits[i][2]);
  END LOOP;
  EXECUTE definition;
END$$;

-- (f) Coverage: PUBLIC and REPLAY_OUTSIDE_PERSONAL stay uncovered and owned (no project-wide claim); the latter's owner
--     now names exactly what remains.
UPDATE account_erasure_private.residue_class_coverage
   SET owner = 'QAN-BL-ACCT-03 - not opened: non-Personal Replay sources, reconciliation evidence, and a Replay video after a real Public publication (Stage 9); the creator''s own unpublished distribution is covered (0208)'
 WHERE residue_class = 'REPLAY_OUTSIDE_PERSONAL' AND covered = false;
DO $$
BEGIN
  IF (SELECT covered FROM account_erasure_private.residue_class_coverage WHERE residue_class = 'REPLAY_OUTSIDE_PERSONAL') IS DISTINCT FROM false
     OR (SELECT covered FROM account_erasure_private.residue_class_coverage WHERE residue_class = 'PUBLIC') IS DISTINCT FROM false THEN
    RAISE EXCEPTION '0208: PUBLIC and REPLAY_OUTSIDE_PERSONAL stay uncovered (no project-wide claim)';
  END IF;
END$$;


-- ---------------------------------------------------------------------------------------------------------------------
-- OWNERSHIP AND ACL. The replaced functions keep their owner and grants. New relations: no role. New definers and
-- wrappers: postgres-owned; `authenticated` executes exactly the two v2 wrappers and their two definers.
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE
  fn text;
  t text;
  r text;
BEGIN
  FOREACH t IN ARRAY ARRAY['public.conversation_session_alias_baselines', 'public.conversation_thread_alias_session_bounds'] LOOP
    EXECUTE format('ALTER TABLE %s OWNER TO postgres', t);
    FOREACH r IN ARRAY ARRAY['qandeel_replay_media'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN EXECUTE format('REVOKE ALL ON TABLE %s FROM %I', t, r); END IF;
    END LOOP;
  END LOOP;
  FOREACH fn IN ARRAY ARRAY[
    'public.reject_conversation_name_evidence_mutation_v1()',
    'public.conversation_naming_lock_key_v1(uuid)',
    'replay_private.resolve_thread_name_at_v1(uuid,uuid,uuid,integer)',
    'replay_private.read_my_replay_video_availability_v2(uuid,uuid)',
    'replay_private.read_my_replay_moment_analysis_v2(uuid,uuid,integer)',
    'public.read_my_replay_video_availability_v2(uuid,uuid)',
    'public.read_my_replay_moment_analysis_v2(uuid,uuid,integer)',
    'account_erasure_private.replay_bridge_experiences_v1(uuid)',
    'account_erasure_private.replay_bridge_manifests_v1(uuid)',
    'account_erasure_private.replay_bridge_identity_v1(uuid)',
    'account_erasure_private.replay_erasable_packages_v1(uuid)',
    'account_erasure_private.erase_replay_distribution_v1(uuid,uuid)'] LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', fn);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', fn);
    FOREACH r IN ARRAY ARRAY['anon', 'authenticated', 'service_role', 'qandeel_replay_media'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN EXECUTE format('REVOKE ALL ON FUNCTION %s FROM %I', fn, r); END IF;
    END LOOP;
  END LOOP;
END$$;

GRANT EXECUTE ON FUNCTION
  replay_private.read_my_replay_video_availability_v2(uuid, uuid),
  replay_private.read_my_replay_moment_analysis_v2(uuid, uuid, integer),
  public.read_my_replay_video_availability_v2(uuid, uuid),
  public.read_my_replay_moment_analysis_v2(uuid, uuid, integer)
  TO authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- DEPLOY SELF-ASSERTIONS.
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
BEGIN
  -- No gate is opened by this migration: every voice scope (REPLAY_AUDIO_DISTRIBUTION with them) stays closed.
  IF voice_private.capability_enabled_v1('REPLAY_AUDIO_DISTRIBUTION') THEN
    RAISE EXCEPTION '0208: REPLAY_AUDIO_DISTRIBUTION must remain closed';
  END IF;
  -- The shared Public seam is untouched and still fails closed (N-1-B: no PUB-GATE in CP2-B).
  IF (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'public.resolve_public_publication_prerequisites_v1(uuid,uuid)'::regprocedure)
       NOT LIKE '%NOT_EVALUATED%' THEN
    RAISE EXCEPTION '0208: the shared Public publication seam must stay closed';
  END IF;
  -- The alias keeps its signature, its grants and its definer; its lock_timeout is below the default deadlock_timeout.
  IF NOT (SELECT p.proconfig @> ARRAY['lock_timeout=500ms'] FROM pg_proc p
           WHERE p.oid = 'public.set_conversation_thread_alias_v1(uuid,text)'::regprocedure) THEN
    RAISE EXCEPTION '0208: the alias must carry its own lock_timeout';
  END IF;
  -- No public replay relation is added (0207's census of 36 holds).
  IF (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE c.relkind = 'r' AND ((n.nspname = 'public' AND c.relname ~ '^replay') OR n.nspname = 'replay_private')) <> 36 THEN
    RAISE EXCEPTION '0208: no replay relation may be added';
  END IF;
END$$;

COMMIT;
