-- =====================================================================================================================
-- 0258 — INTEL-SEMANTIC-REVIEW-01 (ISR-01), ARC 1, Stage 1 Final Corrective Round (work package c5, blocker B-5): THE
--        PUBLIC AND SHARED REPLAY REACH OF A CONVERSATION'S DELETION, THE COPIES OUTSIDE QANDEEL REPORTED, AND THE
--        RE-ARM OF EVERY HELD DELETION (VOICE, REPLAY, PUBLIC) ONCE WHAT HELD IT HAS GONE.
--
-- Authority: the Final Corrective Round decisions (…_STAGE1_FINAL_CORRECTIVE_DECISIONS_v1.md) B-5 - complete the erasure
-- reach to the public and shared Replay copies QANDEEL holds, re-arm owed erasure work after a call ends, keep the
-- person's rights to publish and export their own Replay, distinguish the copies under QANDEEL's control from files
-- already exported outside it; the ISR-01 Phase C contract §4.4 row 2 (a conversation's deletion deletes "its Replay
-- versions and exports"), §4.5, §4.6 step 8, §4.7; REPLAY-DIST-01 (the S8B-07 CP2-B controlled amendment) §1 (a
-- distribution package is only ever of the creator's own MY_WORLD Replay), §3 (the creator is the one approver), §6
-- ("QANDEEL controls only the file it hands over"), §9 (PUBLISH goes through the shared Public path; the gate is closed
-- until Stage 9), §10 (the Replay-scoped erasure: the creator's own distribution and the Public rows the Replay bridge
-- itself wrote, the bridge-only Public Identity, "Files the person already saved on their phone or shared outside the app
-- are not touched"); 0107 (CW2-05 §31-32: Replay claims no recall of an exported external copy; a private source never
-- forces a Public Experience to ABSENT - "CW2-05 declines to invent that rule").
--
-- Before 0258, 0246's reach (erase_session_replays_and_voice_v1) left a deleted conversation's Replay WHOLE, as PUBLIC
-- residue, as soon as the person had prepared it for Public World: the PUBLISH package's bridge draft (a never-published
-- Public Experience no one else can see) held the Replay, its versions, its packages, its uploaded public media and the
-- bridge's Public rows for ever, and the run ended BLOCKED (PUBLIC). Its export delivery evidence was never erased at
-- all. And 0248 re-armed only a run the voice module held, and only once NOTHING held it: a deletion held by a call AND a
-- Replay / Public class was never re-armed, so its recordings stayed after the call ended.
--
-- THE INVENTORY (the census in verify-0258, so a new location fails it):
--   personal Replay rows               every relation of the Replay family hangs off public.replays by a deleting-
--                                      restrict foreign key: 0246's recursive delete (erase_module_rows_v1) takes them;
--   Shared World                       no Personal Replay can reach it: a distribution package is MY_WORLD only
--                                      (REPLAY-DIST-01 §1, the package's CHECK), a Shared World material has no Replay
--                                      kind, and the Shared "share" of a Personal Replay video is SHARE_EXTERNALLY - the
--                                      phone's share sheet, outside QANDEEL (below). A Replay BUILT FROM a Shared World
--                                      (source_class SHARED_WORLD) is not a Personal conversation's and is not reached;
--   Public World                       the PUBLISH package's bridge: the draft Experience, its versions, manifests, items,
--                                      provenance, authority, approvals, lifecycle, draft / ready commands (THIS reach),
--                                      the uploaded video (voice_private.public_media_uploads / _objects: 0246, the delete
--                                      trigger releases each key to the existing public-media erasure ledger);
--   in-QANDEEL working copies          transient playback / export media, layouts, fingerprints, delivery windows (0246;
--                                      each key due now in the existing transient-media erasure ledger);
--   delivery evidence                  voice_private.distribution_delivery_evidence (THIS reach: reported, then erased);
--   caches                             replay_current_version_state is a Replay row; the media routes answer no-store; no
--                                      server-side media cache exists;
--   notification payloads              activity_items may point at REPLAY only from a Shared World context (its CHECK),
--                                      and the REPLAY entry is not executable: no Personal Replay is ever a payload;
--   thumbnails / captions              none stored: a caption is burned into the video (caption_policy), no thumbnail
--                                      object exists;
--   OUTSIDE QANDEEL (never reachable)  a video saved to the phone (DOWNLOAD / SAVED_TO_DEVICE), handed to the share sheet
--                                      or shared (SHARE_EXTERNALLY), and the REPLAY-LOCAL on-device export: QANDEEL
--                                      cannot reach them and does not pretend to (REPLAY-DIST-01 §6, §10; 0107).
--
-- 1. THE PUBLIC HOLD, NARROWED (0246's session_replays_v1, one counted edit). A Public artifact holds the Replay only when
--    it is NOT the bridge's own never-published draft for this Replay alone (replay_artifact_held_v1, deciding with the
--    account erasure's own provenance predicate account_erasure_private.replay_bridge_experiences_v1, 0208 - one engine).
--    Unchanged, and still holding (honest PUBLIC residue): a real publication (an authorization with a published
--    Experience version - Stage 9, QAN-BL-REPLAY-S9-01; the Public gate is closed), another approver (CW2-02 §26), an
--    artifact of an independent or shared Public Experience (REPLAY-DIST-01 §10: independent Public data is never
--    touched). REPLAY (reconciliation evidence, another world) is unchanged (0107 / 0208: append-only, QAN-BL-ACCT-03).
--    A held published video is still withdrawn at once (0246: its publication no longer stands, the existing sweep erases
--    its key). What another person sees follows the Public World's own rules unchanged: a draft was never visible to
--    anyone; a real publication's lifecycle is not decided here (the gap is reported, not filled).
-- 2. THE REACH, EXTENDED (0246's erase_session_replays_and_voice_v1, counted edits). For the Replays the reach deletes:
--      a. the copies already delivered outside QANDEEL are REPORTED, never claimed erased: one content-free decision record
--         (ERASURE / OWNER_DELETION / NO_CHANGE / COPIES_OUTSIDE_QANDEEL; subject_ids = the delivered packages, session_id
--         = the conversation), from the existing delivery evidence, before it is erased;
--      b. the delivery evidence is erased (it named packages that no longer exist);
--      c. after the Replays, the bridge's Public rows for exactly those packages (erase_replay_public_bridge_v1: 0208's
--         statements, scoped), and the person's Public Identity only when the bridge provisioned it and these were its
--         last bridge Experiences (0208's identity rule, REPLAY-DIST-01 §10) - so a later account erasure is not left
--         BLOCKED by an orphaned bridge identity.
--    The four Public guards (experience history, package, approval state, command history) admit the reach exactly as
--    0246 made the Replay guards admit it: the reach's own setting, inside an erasure run, under the governed Personal
--    erasure gate; their account-erasure exemption is unchanged.
-- 3. THE RE-ARM, GENERALISED (0248's erasure_rearmable_v1 and rearm_voice_held_erasures_v1, counted edits). A held run
--    (any of VOICE / REPLAY / PUBLIC; never UNREGISTERED; its evidence held back by the expansion, never a residue found
--    by the last step) is re-armed when a class that held it no longer holds the conversation: the call ended, the
--    recording finalised, or a Replay / Public hold cleared. The owed work (the recordings, the voice rows, an erasable
--    Replay) then runs although another class may still hold the evidence; the run ends BLOCKED with the smaller residue
--    or ERASED. No cycle: a run is re-armed only when its recorded residue strictly loses a class.
--
-- Unchanged: publishing and exporting a Replay that is not deleted (no publish / export function is edited); the account
-- erasure (0169 / 0208); the Replay readers (0246's read filter); every person stays LEGACY; the consent catalogue stays
-- empty; no provider, prompt, reply, queue order, permit or latency rule. Counted CREATE OR REPLACE edits only; every
-- earlier counted edit stays byte-identical.
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. THE PUBLIC HOLD OF ONE ARTIFACT
-- ---------------------------------------------------------------------------------------------------------------------
-- Whether a Public artifact of p_replay (naming p_experience) holds the Replay: true unless the experience is the bridge's
-- own never-published draft (0208's provenance predicate) and no package of any other Replay names it.
CREATE FUNCTION cognition_private.replay_artifact_held_v1(p_user_id uuid, p_replay_id uuid, p_experience_id uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT NOT (p_experience_id = ANY (account_erasure_private.replay_bridge_experiences_v1(p_user_id)))
      OR EXISTS (SELECT 1 FROM public.replay_public_distribution_artifacts b
                   JOIN public.replay_distribution_package_versions bp ON bp.id = b.distribution_package_version_id
                  WHERE b.public_experience_id = p_experience_id AND bp.replay_id <> p_replay_id)
$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. THE BRIDGE'S PUBLIC ROWS (0208's erase_replay_distribution_v1 Public statements, scoped to the given experiences)
-- ---------------------------------------------------------------------------------------------------------------------
-- Called by the reach, after the Replays (their artifacts restrict the manifests), with the experiences proven the bridge's
-- before anything was deleted; p_identity is the bridge-only identity to erase with them, or NULL.
CREATE FUNCTION cognition_private.erase_replay_public_bridge_v1(p_user_id uuid, p_experiences uuid[], p_identity uuid) RETURNS bigint
LANGUAGE plpgsql VOLATILE SET search_path = '' AS $$
DECLARE
  v_manifests uuid[];
  v_n bigint := 0;
  v_k bigint;
BEGIN
  IF coalesce(cardinality(p_experiences), 0) = 0 THEN RETURN 0; END IF;
  IF NOT cognition_private.replay_reach_authorized_v1() THEN
    RAISE EXCEPTION 'COGNITION_ERASURE_NOT_AUTHORIZED' USING ERRCODE = '42501';
  END IF;
  v_manifests := ARRAY(SELECT mv.id FROM public.publication_package_manifest_versions mv WHERE mv.experience_id = ANY (p_experiences));
  DELETE FROM public.publication_approval_withdrawal_commands x WHERE x.manifest_version_id = ANY (v_manifests);
  GET DIAGNOSTICS v_k = ROW_COUNT; v_n := v_n + v_k;
  DELETE FROM public.publication_approval_withdrawal_events x WHERE x.manifest_version_id = ANY (v_manifests);
  GET DIAGNOSTICS v_k = ROW_COUNT; v_n := v_n + v_k;
  DELETE FROM public.public_experience_review_ready_commands x WHERE x.experience_id = ANY (p_experiences);
  GET DIAGNOSTICS v_k = ROW_COUNT; v_n := v_n + v_k;
  DELETE FROM public.public_experience_draft_commands x WHERE x.experience_id = ANY (p_experiences);
  GET DIAGNOSTICS v_k = ROW_COUNT; v_n := v_n + v_k;
  DELETE FROM public.public_experience_lifecycle_events x WHERE x.experience_id = ANY (p_experiences);
  GET DIAGNOSTICS v_k = ROW_COUNT; v_n := v_n + v_k;
  DELETE FROM public.publication_manifest_approvals x WHERE x.manifest_version_id = ANY (v_manifests);
  GET DIAGNOSTICS v_k = ROW_COUNT; v_n := v_n + v_k;
  DELETE FROM public.publication_manifest_required_approvers x WHERE x.manifest_version_id = ANY (v_manifests);
  GET DIAGNOSTICS v_k = ROW_COUNT; v_n := v_n + v_k;
  DELETE FROM public.publication_package_item_authority x WHERE x.manifest_version_id = ANY (v_manifests);
  GET DIAGNOSTICS v_k = ROW_COUNT; v_n := v_n + v_k;
  DELETE FROM public.publication_package_item_provenance x WHERE x.manifest_version_id = ANY (v_manifests);
  GET DIAGNOSTICS v_k = ROW_COUNT; v_n := v_n + v_k;
  UPDATE public.public_experiences x SET current_experience_version_id = NULL WHERE x.id = ANY (p_experiences);
  DELETE FROM public.public_experience_controllers x WHERE x.experience_id = ANY (p_experiences);
  GET DIAGNOSTICS v_k = ROW_COUNT; v_n := v_n + v_k;
  DELETE FROM public.public_experience_versions x WHERE x.experience_id = ANY (p_experiences);
  GET DIAGNOSTICS v_k = ROW_COUNT; v_n := v_n + v_k;
  DELETE FROM public.publication_package_manifest_items x WHERE x.manifest_version_id = ANY (v_manifests);
  GET DIAGNOSTICS v_k = ROW_COUNT; v_n := v_n + v_k;
  DELETE FROM public.publication_package_manifest_versions x WHERE x.id = ANY (v_manifests);
  GET DIAGNOSTICS v_k = ROW_COUNT; v_n := v_n + v_k;
  DELETE FROM public.public_experiences x WHERE x.id = ANY (p_experiences);
  GET DIAGNOSTICS v_k = ROW_COUNT; v_n := v_n + v_k;
  IF p_identity IS NOT NULL THEN
    DELETE FROM public.public_identity_commands x WHERE x.public_identity_ref = p_identity;
    GET DIAGNOSTICS v_k = ROW_COUNT; v_n := v_n + v_k;
    DELETE FROM public.public_identity_display_state x WHERE x.public_identity_ref = p_identity;
    GET DIAGNOSTICS v_k = ROW_COUNT; v_n := v_n + v_k;
    DELETE FROM public.public_identities x WHERE x.public_identity_ref = p_identity AND x.user_id = p_user_id;
    GET DIAGNOSTICS v_k = ROW_COUNT; v_n := v_n + v_k;
  END IF;
  RETURN v_n;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. THE COUNTED EDITS OF LIVE DEFINITIONS (every earlier edit left byte-identical)
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION pg_temp.isr01_0258_edit(p_function regprocedure, p_edits jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_def text := pg_catalog.pg_get_functiondef(p_function);
  v_edit jsonb;
  v_found integer;
BEGIN
  FOR v_edit IN SELECT e FROM jsonb_array_elements(p_edits) e LOOP
    v_found := (length(v_def) - length(replace(v_def, v_edit ->> 'from', ''))) / length(v_edit ->> 'from');
    IF v_found <> (v_edit ->> 'count')::integer THEN
      RAISE EXCEPTION 'ISR-01 0258: % carries % occurrence(s) of a declared edit, expected %', p_function, v_found, v_edit ->> 'count';
    END IF;
    v_def := replace(v_def, v_edit ->> 'from', v_edit ->> 'to');
  END LOOP;
  EXECUTE v_def;
END$$;

-- 3a. session_replays_v1 (0246): a Public artifact holds the Replay only when it is not the bridge's own draft for it.
SELECT pg_temp.isr01_0258_edit('cognition_private.session_replays_v1(uuid,uuid)', jsonb_build_array(
  jsonb_build_object('count', 1, 'from', $e$                             AND (EXISTS (SELECT 1 FROM public.replay_public_distribution_artifacts a WHERE a.distribution_package_version_id = p.id)
$e$, 'to', $e$                             -- ISR-01 (0258): B-5 - the bridge's own never-published draft of this Replay is the reach's, not a hold.
                             AND (EXISTS (SELECT 1 FROM public.replay_public_distribution_artifacts a WHERE a.distribution_package_version_id = p.id
                                            AND cognition_private.replay_artifact_held_v1(p_user_id, x.replay_id, a.public_experience_id))
$e$)));

-- 3b. erase_session_replays_and_voice_v1 (0246): the copies outside QANDEEL reported, the delivery evidence erased, and
--     the bridge's Public rows after the Replays.
SELECT pg_temp.isr01_0258_edit('cognition_private.erase_session_replays_and_voice_v1(cognition_private.erasure_runs)', jsonb_build_array(
  jsonb_build_object('count', 1, 'from', $e$  v_packages uuid[];
$e$, 'to', $e$  v_packages uuid[];
  -- ISR-01 (0258): B-5 - the bridge's Public experiences of the erased packages, and the bridge-only identity.
  v_bridge uuid[];
  v_identity uuid;
$e$),
  jsonb_build_object('count', 1, 'from', $e$  v_packages := ARRAY(SELECT p.id FROM public.replay_distribution_package_versions p WHERE p.replay_id = ANY (v_replays));
$e$, 'to', $e$  v_packages := ARRAY(SELECT p.id FROM public.replay_distribution_package_versions p WHERE p.replay_id = ANY (v_replays));
  -- ISR-01 (0258): B-5 - proven the bridge's before anything is deleted (the hold kept every other artifact's Replay).
  v_bridge := ARRAY(SELECT DISTINCT a.public_experience_id FROM public.replay_public_distribution_artifacts a
                     WHERE a.distribution_package_version_id = ANY (v_packages) ORDER BY 1);
  IF NOT (v_bridge <@ account_erasure_private.replay_bridge_experiences_v1(u)) THEN
    RAISE EXCEPTION 'COGNITION_ERASURE_RESIDUE' USING ERRCODE = '55000', DETAIL = 'PUBLIC';
  END IF;
  v_identity := CASE WHEN cardinality(v_bridge) > 0 AND account_erasure_private.replay_bridge_experiences_v1(u) <@ v_bridge
                     THEN account_erasure_private.replay_bridge_identity_v1(u) END;
$e$),
  jsonb_build_object('count', 1, 'from', $e$  -- The conversation's Replays, whole (versions, projections, render contracts, selections, manifests, private
$e$, 'to', $e$  -- ISR-01 (0258): B-5 - a copy already saved to the phone or handed to the share sheet left QANDEEL: it cannot be
  -- reached, and it is reported (content-free), never claimed erased. Then the delivery evidence goes with its packages.
  INSERT INTO cognition_private.decision_records (user_id, responsibility, mode, decision_kind, outcome, reason_code, subject_ids,
                                                  session_id)
  SELECT u, 'ERASURE', 'ACTIVE', 'OWNER_DELETION', 'NO_CHANGE', 'COPIES_OUTSIDE_QANDEEL',
         ARRAY(SELECT DISTINCT d.package_id FROM voice_private.distribution_delivery_evidence d
                WHERE d.user_id = u AND d.package_id = ANY (v_packages) AND d.destination_action IN ('DOWNLOAD', 'SHARE_EXTERNALLY')
                ORDER BY 1 LIMIT 64), s
   WHERE EXISTS (SELECT 1 FROM voice_private.distribution_delivery_evidence d
                  WHERE d.user_id = u AND d.package_id = ANY (v_packages) AND d.destination_action IN ('DOWNLOAD', 'SHARE_EXTERNALLY'));
  DELETE FROM voice_private.distribution_delivery_evidence d WHERE d.user_id = u AND d.package_id = ANY (v_packages);
  GET DIAGNOSTICS v_k = ROW_COUNT; v_n := v_n + v_k;

  -- The conversation's Replays, whole (versions, projections, render contracts, selections, manifests, private
$e$),
  jsonb_build_object('count', 1, 'from', $e$    DELETE FROM cognition_private.replay_version_withdrawals w WHERE w.replay_version_id = ANY (v_versions);
  END IF;
$e$, 'to', $e$    DELETE FROM cognition_private.replay_version_withdrawals w WHERE w.replay_version_id = ANY (v_versions);
  END IF;
  -- ISR-01 (0258): B-5 - the Public rows the Replay bridge wrote for these packages (REPLAY-DIST-01 §10, scoped).
  v_n := v_n + cognition_private.erase_replay_public_bridge_v1(u, v_bridge, v_identity);
$e$)));

-- 3c. The four Public guards admit the conversation's reach (before their account-erasure exemption, left as it was).
SELECT pg_temp.isr01_0258_edit('public.reject_public_experience_history_mutation_v1()', jsonb_build_array(
  jsonb_build_object('count', 1, 'from', $e$  IF TG_OP = 'DELETE' THEN
    IF pg_catalog.current_setting($e$, 'to', $e$  IF TG_OP = 'DELETE' THEN
    -- ISR-01 (0258): B-5 - the conversation's reach of a person's deletion (the reach's own setting checked first).
    IF pg_catalog.current_setting('cognition.replay_reach', true) = pg_catalog.txid_current()::text THEN
      IF cognition_private.replay_reach_authorized_v1() THEN RETURN OLD; END IF;
    END IF;
    IF pg_catalog.current_setting($e$)));
SELECT pg_temp.isr01_0258_edit('public.reject_publication_package_mutation_v1()', jsonb_build_array(
  jsonb_build_object('count', 1, 'from', $e$  IF TG_OP = 'DELETE' THEN
    IF pg_catalog.current_setting($e$, 'to', $e$  IF TG_OP = 'DELETE' THEN
    -- ISR-01 (0258): B-5 - the conversation's reach of a person's deletion (the reach's own setting checked first).
    IF pg_catalog.current_setting('cognition.replay_reach', true) = pg_catalog.txid_current()::text THEN
      IF cognition_private.replay_reach_authorized_v1() THEN RETURN OLD; END IF;
    END IF;
    IF pg_catalog.current_setting($e$)));
SELECT pg_temp.isr01_0258_edit('public.reject_publication_approval_state_mutation_v1()', jsonb_build_array(
  jsonb_build_object('count', 1, 'from', $e$  IF TG_OP = 'DELETE' THEN
    IF pg_catalog.current_setting($e$, 'to', $e$  IF TG_OP = 'DELETE' THEN
    -- ISR-01 (0258): B-5 - the conversation's reach of a person's deletion (the reach's own setting checked first).
    IF pg_catalog.current_setting('cognition.replay_reach', true) = pg_catalog.txid_current()::text THEN
      IF cognition_private.replay_reach_authorized_v1() THEN RETURN OLD; END IF;
    END IF;
    IF pg_catalog.current_setting($e$)));
SELECT pg_temp.isr01_0258_edit('public.reject_public_command_history_mutation_v1()', jsonb_build_array(
  jsonb_build_object('count', 1, 'from', $e$  IF TG_OP = 'DELETE' THEN
    IF pg_catalog.current_setting($e$, 'to', $e$  IF TG_OP = 'DELETE' THEN
    -- ISR-01 (0258): B-5 - the conversation's reach of a person's deletion (the reach's own setting checked first).
    IF pg_catalog.current_setting('cognition.replay_reach', true) = pg_catalog.txid_current()::text THEN
      IF cognition_private.replay_reach_authorized_v1() THEN RETURN OLD; END IF;
    END IF;
    IF pg_catalog.current_setting($e$)));

-- 3d. erasure_rearmable_v1 (0248): any held run, re-armed once a class that held it no longer holds the conversation.
SELECT pg_temp.isr01_0258_edit('cognition_private.erasure_rearmable_v1(cognition_private.erasure_runs)', jsonb_build_array(
  jsonb_build_object('count', 1, 'from', $e$     AND 'VOICE' = ANY (coalesce(p_run.residue_classes, '{}'::text[]))
$e$, 'to', $e$     -- ISR-01 (0258): B-5 - a run any module held (VOICE, REPLAY or PUBLIC), not the voice module's alone.
     AND coalesce(cardinality(p_run.residue_classes), 0) > 0
$e$),
  jsonb_build_object('count', 1, 'from', $e$     AND cardinality(cognition_private.session_evidence_residue_v1(p_run.user_id, p_run.subject_id)) = 0
$e$, 'to', $e$     -- ISR-01 (0258): B-5 - a class that held it no longer holds the conversation (the call ended, the recording
     -- finalised, a Replay / Public hold cleared): the owed work runs although another class may still hold the evidence.
     AND NOT (p_run.residue_classes <@ cognition_private.session_evidence_residue_v1(p_run.user_id, p_run.subject_id))
$e$)));

-- 3e. rearm_voice_held_erasures_v1 (0248): every held run is a candidate (the predicate decides).
SELECT pg_temp.isr01_0258_edit('cognition_private.rearm_voice_held_erasures_v1(integer)', jsonb_build_array(
  jsonb_build_object('count', 1, 'from', $e$       AND 'VOICE' = ANY (coalesce(r.residue_classes, '{}'::text[]))
$e$, 'to', $e$       -- ISR-01 (0258): B-5 - every held run, not the voice module's alone (the predicate decides).
       AND coalesce(cardinality(r.residue_classes), 0) > 0
$e$)));

DROP FUNCTION pg_temp.isr01_0258_edit(regprocedure, jsonb);

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. PRIVILEGES
-- ---------------------------------------------------------------------------------------------------------------------
REVOKE ALL ON FUNCTION cognition_private.replay_artifact_held_v1(uuid, uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION cognition_private.erase_replay_public_bridge_v1(uuid, uuid[], uuid) FROM PUBLIC;

-- ---------------------------------------------------------------------------------------------------------------------
-- 5. DEPLOY GUARD
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles r CROSS JOIN pg_proc p
              WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND p.pronamespace = 'cognition_private'::regnamespace
                AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')) THEN
    RAISE EXCEPTION 'ISR-01 0258: an application role executes a cognition_private internal';
  END IF;
  -- 0258's nine counted edits are in place.
  IF (SELECT count(*) FROM pg_proc p WHERE p.prosrc LIKE '%ISR-01 (0258)%' AND p.oid IN (
        'cognition_private.session_replays_v1(uuid,uuid)'::regprocedure,
        'cognition_private.erase_session_replays_and_voice_v1(cognition_private.erasure_runs)'::regprocedure,
        'public.reject_public_experience_history_mutation_v1()'::regprocedure,
        'public.reject_publication_package_mutation_v1()'::regprocedure,
        'public.reject_publication_approval_state_mutation_v1()'::regprocedure,
        'public.reject_public_command_history_mutation_v1()'::regprocedure,
        'cognition_private.erasure_rearmable_v1(cognition_private.erasure_runs)'::regprocedure,
        'cognition_private.rearm_voice_held_erasures_v1(integer)'::regprocedure)) <> 8 THEN
    RAISE EXCEPTION 'ISR-01 0258: a counted edit is not in place';
  END IF;
  -- Every earlier counted edit is still in place: 0246's twelve, 0248's two, and the 0237 erasure's (0238 ... 0243).
  IF (SELECT count(*) FROM pg_proc p WHERE p.prosrc LIKE '%ISR-01 (0246)%' AND p.oid IN (
        'cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)'::regprocedure,
        'cognition_private.session_evidence_residue_v1(uuid,uuid)'::regprocedure,
        'public.derive_replay_version_current_availability_v1(uuid,uuid)'::regprocedure,
        'replay_private.read_my_replay_v1(uuid)'::regprocedure,
        'replay_private.list_my_conversation_replays_v1(uuid)'::regprocedure,
        'voice_private.recording_readable_v1(uuid,uuid)'::regprocedure,
        'voice_private.public_media_publication_stands_v1(uuid)'::regprocedure,
        'public.reject_replay_component_mutation_v1()'::regprocedure,
        'public.reject_replay_version_component_mutation_v1()'::regprocedure,
        'public.reject_replay_distribution_mutation_v1()'::regprocedure,
        'replay_private.reject_personal_replay_launch_evidence_mutation_v1()'::regprocedure,
        'voice_private.account_erasure_delete_v1()'::regprocedure)) <> 12 THEN
    RAISE EXCEPTION 'ISR-01 0258: a 0246 counted edit is missing';
  END IF;
  IF (SELECT count(*) FROM pg_proc p WHERE p.prosrc LIKE '%ISR-01 (0248)%' AND p.oid IN (
        'public.server_claim_cognitive_erasures_v1(integer)'::regprocedure,
        'cognition_private.guard_erasure_run_v1()'::regprocedure)) <> 2 THEN
    RAISE EXCEPTION 'ISR-01 0258: a 0248 counted edit is missing';
  END IF;
  IF NOT (SELECT bool_and(p.prosrc LIKE '%cognition_private.erasure_understanding_revisions_v1(%'
                      AND p.prosrc LIKE '%cognition_private.erasure_episode_sessions_v1(%'
                      AND p.prosrc LIKE '%cognition_private.erasure_hearing_sessions_v1(%'
                      AND p.prosrc LIKE '%cognition_private.erasure_evidence_items_v1(%'
                      AND (p.prosrc LIKE '%cognition_private.erase_knowledge_embeddings_v1(%'
                           OR p.prosrc LIKE '%cognition_private.erasure_embedding_targeted_v1(%')) FROM pg_proc p
           WHERE p.oid IN ('cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)'::regprocedure,
                           'cognition_private.erasure_remaining_v1(cognition_private.erasure_runs)'::regprocedure)) THEN
    RAISE EXCEPTION 'ISR-01 0258: an earlier counted edit of the 0237 erasure (0238 / 0239 / 0240 / 0242 / 0243) is missing';
  END IF;
  -- The reach still carries 0246's statements, and the Public bridge runs after the Replays.
  IF (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'cognition_private.erase_session_replays_and_voice_v1(cognition_private.erasure_runs)'::regprocedure)
       NOT LIKE '%distribution_delivery_evidence%erase_module_rows_v1(''public.replays''%erase_replay_public_bridge_v1(u, v_bridge, v_identity)%' THEN
    RAISE EXCEPTION 'ISR-01 0258: the reach does not report and erase the delivery evidence, then the Replays, then the bridge';
  END IF;
  -- The account erasure keeps its one exemption in every Public guard (verify-0208 T-DB-01d).
  IF EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid IN (
        'public.reject_public_experience_history_mutation_v1()'::regprocedure,
        'public.reject_publication_package_mutation_v1()'::regprocedure,
        'public.reject_publication_approval_state_mutation_v1()'::regprocedure,
        'public.reject_public_command_history_mutation_v1()'::regprocedure)
        AND (length(p.prosrc) - length(replace(p.prosrc, 'qandeel.account_erasure', ''))) / length('qandeel.account_erasure') <> 1) THEN
    RAISE EXCEPTION 'ISR-01 0258: a Public guard lost or doubled its account-erasure exemption';
  END IF;
  -- Not narrowed: a published or reconciled Replay stays outside every erasure (0208's decision).
  IF EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid IN ('public.reject_public_publication_state_mutation_v1()'::regprocedure,
                                                     'public.reject_replay_post_finalization_mutation_v1()'::regprocedure)
                AND p.prosrc LIKE '%cognition.replay_reach%') THEN
    RAISE EXCEPTION 'ISR-01 0258: the publication state or the reconciliation evidence must not admit the reach';
  END IF;
END$$;
