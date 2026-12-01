/**
 * S8B-07 CP2-B (contract v0.2 FINAL §2 – §4, §7, §10; annex C, D) — the finished Replay video after DONE: ONE sanitized
 * working copy, delivered in any order and any number of times to the destinations the server authorizes, never
 * re-rendered for one, and deleted at its deadline.
 *
 *  - The deadline is the SERVER's: least(DONE + 1 h, now + each answer's `deliverableForMs`), on the phone's MONOTONIC
 *    clock (a changed wall clock moves nothing); it only ever comes earlier, never later (no extension by a retry or by
 *    latency). At it, no new delivery starts; a running save is cancelled (its pending row deleted), a running upload is
 *    cancelled and its reservation released; a share handed to Android's chooser keeps the file for at most 10 minutes
 *    from the hand-over (the chooser's return proves nothing about the receiving app), then the copy is deleted.
 *  - EVERY delivery is checked by the server first (the owner, the export DONE, the gate, the source, the destination's
 *    own package on the export's version). A refusal delivers nothing; SOURCE_UNAVAILABLE deletes the working copy.
 *  - Live Voice comes first, absolutely: no publish starts during a live call, and a call that begins stops a running
 *    upload at once (its connection closed; the server's heartbeat refuses it as well).
 *  - The evidence (P-2) is queued with its command id made before the delivery; its failure is never shown.
 *  - The copy's words are the sheet's; this holds no text, no path in its state, and logs nothing.
 *  - G-1 (0207 section 10b; the Product Owner's "G-1 FINAL AUTHORIZATION", 2026-11-30): «مشاركة» prepares its own SHARE
 *    package when first pressed, and the publication prepares its own PUBLISH package only after the explicit
 *    confirmation — never by reusing the DOWNLOAD or SHARE authority. The upload's completion and commit come first; the
 *    publication is then asked of the API, separately. «إلغاء النشر» is the API's G-1 route (the approval withdrawn, then
 *    the video), never the Media Service's bytes-only stop.
 */
import type { ReplayDeliveryNative } from '../replay-export/native';
import type { ReplayDistributionClient, ReplayDestinationRow, ReplayDeliveryOutcome } from './client';
import type { EvidenceQueue } from './evidence-queue';

/** P-1: a working copy is deliverable for at most one hour after DONE. */
export const WORKING_COPY_MAX_MS = 60 * 60_000;
/** Annex C: a share handed to the system keeps the file this long at most (a bounded grace for that one delivery). */
export const SHARE_GRACE_MS = 10 * 60_000;
/** An interrupted upload is resumed under the same command this many more times before it is given up. */
export const UPLOAD_RESUMES = 2;

/** G-1: the creator's own packages and publication, on the API, bound to the export's Replay version. */
export interface ReplayDistributionVideo {
  /** What the server offered for this version when the video was made (a hint; every act re-checks). */
  readonly offer: { readonly share: boolean; readonly publish: boolean; readonly publishNotOpen: boolean };
  /** Prepares, or finds, this destination's own package; null: not now. PUBLISH only after the explicit confirmation. */
  prepare(destination: 'SHARE_EXTERNALLY' | 'PUBLISH_TO_PUBLIC_WORLD'): Promise<string | null>;
  /** The publication, once the video is attached. UNKNOWN: no answer (the same command is asked again). */
  publish(commandId: string, packageId: string): Promise<'PUBLISHED' | 'NOT_ATTACHED' | 'REFUSED' | 'UNKNOWN'>;
  /** «إلغاء النشر», never gated. */
  unpublish(commandId: string, packageId: string): Promise<'UNPUBLISHED' | 'REFUSED' | 'UNKNOWN'>;
}

export interface ReplayDistributionPorts {
  readonly client: ReplayDistributionClient;
  readonly video: ReplayDistributionVideo;
  readonly native: ReplayDeliveryNative;
  readonly evidence: EvidenceQueue;
  /** The phone's monotonic clock, ms (never the wall clock). */
  readonly now: () => number;
  readonly newCommandId: () => string;
  /** The bearer for the native upload, as a header; null: signed out. */
  readonly authorization: () => Record<string, string> | null;
  readonly liveCall: { active(): boolean; subscribe(listener: (active: boolean) => void): () => void };
}

export interface ReplayDistributionRequest {
  /** The committed, sanitized MP4 (the export engine's DONE path). */
  readonly path: string;
  /** The export set (0207) the video was made from. */
  readonly setId: string;
  /** DONE, on the monotonic clock. */
  readonly doneAt: number;
}

export type ReplayDistributionPhase = 'LOADING' | 'READY' | 'EXPIRED' | 'DISCARDED';
export type ReplayDistributionActivity =
  | null
  | { readonly kind: 'SAVE' }
  | { readonly kind: 'SHARE' }
  | { readonly kind: 'PUBLISH'; readonly sent: number; readonly total: number }
  | { readonly kind: 'WITHDRAW' };
export type ReplayDistributionNotice =
  | null | 'SAVED' | 'SAVE_DENIED' | 'HANDED' | 'SHARE_DONE' | 'PUBLISHED' | 'WITHDRAWN' | 'LIVE_CALL' | 'TOO_LARGE'
  | 'UNAVAILABLE' | 'FAILED' | 'EXPIRED' | 'CANCELLED';

export interface ReplayDistributionState {
  readonly phase: ReplayDistributionPhase;
  /**
   * REPLAY-DIST-01 M-2c: `publishNotOpen` - the act is shown as not open yet, because the shared Public gate is closed (never
   * hidden, never prepared); it is exclusive with `publish`.
   */
  readonly offered: { readonly save: boolean; readonly share: boolean; readonly publish: boolean; readonly publishNotOpen: boolean };
  readonly published: boolean;
  readonly activity: ReplayDistributionActivity;
  readonly notice: ReplayDistributionNotice;
}

export interface ReplayDistributionController {
  getState(): ReplayDistributionState;
  subscribe(listener: () => void): () => void;
  /** Reads the destinations and the server's deadline. */
  open(): Promise<void>;
  save(): Promise<void>;
  share(): Promise<void>;
  /** PUBLISH, only after the explicit confirmation (`confirmed` must be true). */
  publish(confirmed: boolean): Promise<void>;
  /** Cancels the running save or upload. */
  cancel(): Promise<void>;
  withdraw(): Promise<void>;
  /** Applies the deadline (call on a timer and on resume); returns whether the copy is gone. */
  tick(): boolean;
  /** The user discards the copy (or leaves the sheet). */
  discard(): void;
  dispose(): void;
}

const EMPTY_OFFER = Object.freeze({ save: false, share: false, publish: false, publishNotOpen: false });

export function createReplayDistribution(request: ReplayDistributionRequest, ports: ReplayDistributionPorts): ReplayDistributionController {
  const { client, native, evidence, now } = ports;
  let state: ReplayDistributionState = { phase: 'LOADING', offered: EMPTY_OFFER, published: false, activity: null, notice: null };
  const listeners = new Set<() => void>();
  let deadlineAt = request.doneAt + WORKING_COPY_MAX_MS;
  let rows: readonly ReplayDestinationRow[] = [];
  let shareHandedAt: number | null = null;
  let publishCommand: string | null = null;
  let uploadId: string | null = null;
  /** G-1: the video is attached to its PUBLISH package (committed); only the publication is left to ask. */
  let attached = false;
  let publicationCommand: string | null = null;
  let unpublishCommand: string | null = null;
  let userCancelled = false;
  let callStopped = false;
  let gone = false;

  const set = (patch: Partial<ReplayDistributionState>) => {
    state = { ...state, ...patch };
    for (const l of [...listeners]) l();
  };
  /** Only ever earlier: least(DONE + 1 h, every server answer's own deadline). */
  const bound = (deliverableForMs: number, askedAt: number) => {
    deadlineAt = Math.min(deadlineAt, askedAt + deliverableForMs);
  };
  const packageOf = (destination: ReplayDestinationRow['destination']) => rows.find((r) => r.destination === destination) ?? null;
  const expired = () => now() >= deadlineAt;

  const removeCopy = () => {
    if (gone) return;
    gone = true;
    // A share handed to Android's chooser may still be read by the receiving app: the file waits for it, at most
    // SHARE_GRACE_MS from the hand-over, then goes (privacy kept: it is in the app-private, not-backed-up folder).
    const graceLeft = shareHandedAt === null ? 0 : shareHandedAt + SHARE_GRACE_MS - now();
    if (graceLeft > 0) setTimeout(() => native.discardWorkingCopy(request.path), graceLeft);
    else native.discardWorkingCopy(request.path);
  };
  const end = (phase: 'EXPIRED' | 'DISCARDED', notice: ReplayDistributionNotice) => {
    removeCopy();
    set({ phase, activity: null, offered: EMPTY_OFFER, notice });
  };

  const unsubscribeCall = ports.liveCall.subscribe((active) => {
    if (!active || state.activity?.kind !== 'PUBLISH') return;
    callStopped = true;
    native.cancelDelivery();
  });

  /** Reads the destinations again (a package was just prepared); the deadline only ever comes earlier. */
  const refresh = async (): Promise<boolean> => {
    const askedAt = now();
    const answer = await client.destinations(request.setId);
    if (gone || !answer.ok) return false;
    bound(answer.value.deliverableForMs, askedAt);
    rows = answer.value.destinations;
    return true;
  };

  /** G-1: this destination's own package, prepared when first needed; false: not now (said as UNAVAILABLE). */
  const ensure = async (destination: 'SHARE_EXTERNALLY' | 'PUBLISH_TO_PUBLIC_WORLD', kind: 'SHARE' | 'PUBLISH'): Promise<boolean> => {
    if (packageOf(destination) !== null) return true;
    if (state.phase !== 'READY' || state.activity !== null || expired()) return false;
    set({ activity: kind === 'SHARE' ? { kind: 'SHARE' } : { kind: 'PUBLISH', sent: 0, total: 0 }, notice: null });
    const packageId = await ports.video.prepare(destination);
    const read = packageId !== null && await refresh();
    set({ activity: null });
    if (!read || packageOf(destination)?.packageId !== packageId) { set({ notice: packageId === null ? 'UNAVAILABLE' : 'FAILED' }); return false; }
    return true;
  };

  /** The check before a delivery: the package's own authority now; SOURCE_UNAVAILABLE deletes the copy. */
  const checked = async (destination: ReplayDestinationRow['destination']): Promise<string | null> => {
    if (state.phase !== 'READY' || state.activity !== null || expired()) {
      if (state.phase === 'READY' && expired()) tick();
      return null;
    }
    const pkg = packageOf(destination);
    if (pkg === null) return null;
    const askedAt = now();
    const answer = await client.check(request.setId, pkg.packageId);
    if (!answer.ok) { set({ notice: answer.failure === 'NOT_FOUND' ? 'UNAVAILABLE' : 'FAILED' }); return null; }
    bound(answer.value.deliverableForMs, askedAt);
    if (!answer.value.allowed) {
      if (answer.value.reason === 'SOURCE_UNAVAILABLE') end('EXPIRED', 'UNAVAILABLE');
      else set({ notice: 'UNAVAILABLE' });
      return null;
    }
    if (expired()) { tick(); return null; }
    return pkg.packageId;
  };

  const record = (packageId: string, outcome: ReplayDeliveryOutcome, commandId: string) => {
    // Never awaited by the delivery and never shown: the queue retries on its own.
    void evidence.add(commandId, packageId, outcome).then(() => evidence.flush()).catch(() => undefined);
  };

  const afterActivity = () => {
    // The deadline may have passed while a delivery ran (or stopped it): it is applied the moment the delivery ends.
    if (!gone && expired()) tick();
  };

  const tick = (): boolean => {
    if (gone) return true;
    if (state.phase === 'LOADING' || state.phase === 'DISCARDED') return false;
    if (!expired()) return false;
    const activity = state.activity;
    if (activity?.kind === 'SAVE' || activity?.kind === 'PUBLISH') {
      // The nearest safe point: the running save or upload is cancelled; the copy goes once it has stopped.
      native.cancelDelivery();
      if (activity.kind === 'PUBLISH' && uploadId !== null) void client.cancel(uploadId);
      set({ phase: 'EXPIRED', offered: EMPTY_OFFER, notice: 'EXPIRED' });
      return false;
    }
    // No new delivery after the deadline; a share already handed over keeps the file its bounded grace (removeCopy).
    end('EXPIRED', 'EXPIRED');
    return true;
  };

  const publishOnce = async (packageId: string): Promise<'PUBLISHED' | 'RESUME' | ReplayDistributionNotice> => {
    if (ports.liveCall.active()) return 'LIVE_CALL';
    const facts = await native.workingCopy(request.path);
    if (facts === null) return 'FAILED';
    publishCommand ??= ports.newCommandId();
    const begun = await client.beginUpload(publishCommand, { packageId, setId: request.setId, byteSize: facts.bytes, sha256: facts.sha256 });
    if (!begun.ok) {
      if (begun.failure === 'FILE_TOO_LARGE') return 'TOO_LARGE';
      if (begun.failure === 'LIVE_CALL_ACTIVE') return 'LIVE_CALL';
      if (begun.failure === 'NETWORK' || begun.failure === 'BUSY') return 'RESUME';
      publishCommand = null;
      return begun.failure === 'NOT_FOUND' ? 'UNAVAILABLE' : 'FAILED';
    }
    uploadId = begun.value.uploadId;
    let upload = begun.value.state;
    if (upload === 'RESERVED') {
      const headers = ports.authorization();
      if (headers === null) return 'FAILED';
      set({ activity: { kind: 'PUBLISH', sent: 0, total: facts.bytes } });
      const progress = native.addListener('onUploadProgress', (e) => {
        if (state.activity?.kind === 'PUBLISH') set({ activity: { kind: 'PUBLISH', sent: e.sent, total: e.total } });
      });
      let put: { readonly status: number; readonly body: string };
      try { put = await native.upload(client.contentUrl(uploadId), headers, request.path); } finally { progress.remove(); }
      if (userCancelled) return 'CANCELLED';
      if (callStopped || ports.liveCall.active()) return 'LIVE_CALL';
      const body = put.status === 200 ? client.decodeUploadBody(put.body) : null;
      if (body !== null) upload = body.state;
      else {
        const status = await client.uploadStatus(uploadId);
        if (!status.ok) return 'RESUME';
        upload = status.value.state;
      }
    }
    if (upload === 'RESERVED') return 'RESUME';
    if (upload === 'VERIFIED') {
      const committed = await client.commit(uploadId);
      if (!committed.ok) return committed.failure === 'NETWORK' || committed.failure === 'BUSY' ? 'RESUME' : 'FAILED';
      if (committed.value === 'COMMITTED' || committed.value === 'ALREADY_COMMITTED') return 'PUBLISHED';
      publishCommand = null;
      return 'FAILED';
    }
    if (upload === 'COMMITTED') return 'PUBLISHED';
    publishCommand = null;
    return 'FAILED';
  };

  /** G-1: the publication of the attached video, under one command (reused when no answer came). */
  const publication = async (): Promise<void> => {
    const pkg = packageOf('PUBLISH_TO_PUBLIC_WORLD');
    if (pkg === null || state.activity !== null) return;
    set({ activity: { kind: 'PUBLISH', sent: 0, total: 0 }, notice: null });
    publicationCommand ??= ports.newCommandId();
    let answer = await ports.video.publish(publicationCommand, pkg.packageId);
    if (answer === 'UNKNOWN') answer = await ports.video.publish(publicationCommand, pkg.packageId);
    if (answer !== 'UNKNOWN') publicationCommand = null;
    set({ activity: null, published: answer === 'PUBLISHED' || state.published,
      notice: answer === 'PUBLISHED' ? 'PUBLISHED' : answer === 'REFUSED' || answer === 'NOT_ATTACHED' ? 'UNAVAILABLE' : 'FAILED' });
    afterActivity();
  };

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    async open() {
      if (state.phase !== 'LOADING') return;
      const askedAt = now();
      const answer = await client.destinations(request.setId);
      if (gone) return;
      if (!answer.ok) { end('EXPIRED', answer.failure === 'NOT_FOUND' ? 'UNAVAILABLE' : 'FAILED'); return; }
      bound(answer.value.deliverableForMs, askedAt);
      rows = answer.value.destinations;
      const publishRow = packageOf('PUBLISH_TO_PUBLIC_WORLD');
      // FINAL CORRECTION F-1: while the shared Public gate is closed the act is offered only as not open, even beside a
      // PUBLISH package an earlier preparation left: a closed gate never lets a press start an upload.
      const gateClosed = ports.video.offer.publishNotOpen && !ports.video.offer.publish;
      set({
        phase: 'READY',
        offered: {
          save: packageOf('DOWNLOAD') !== null,
          // The hint offers more only beside the export's own DOWNLOAD package: no row, nothing is deliverable.
          share: packageOf('SHARE_EXTERNALLY') !== null || (packageOf('DOWNLOAD') !== null && ports.video.offer.share),
          publish: !gateClosed && (publishRow !== null || (packageOf('DOWNLOAD') !== null && ports.video.offer.publish)),
          publishNotOpen: gateClosed && (publishRow !== null || packageOf('DOWNLOAD') !== null),
        },
        published: publishRow?.state === 'PUBLISHED',
      });
      tick();
    },

    async save() {
      const commandId = ports.newCommandId();
      const packageId = await checked('DOWNLOAD');
      if (packageId === null) return;
      set({ activity: { kind: 'SAVE' }, notice: null });
      const outcome = await native.saveToLibrary(request.path);
      set({ activity: null, notice: outcome === 'SAVED' ? 'SAVED' : outcome === 'DENIED' ? 'SAVE_DENIED' : outcome === 'UNAVAILABLE' ? 'UNAVAILABLE'
        : outcome === 'CANCELLED' ? (state.phase === 'EXPIRED' ? 'EXPIRED' : 'CANCELLED') : 'FAILED' });
      if (outcome === 'SAVED') record(packageId, 'SAVED_TO_DEVICE', commandId);
      afterActivity();
    },

    async share() {
      const commandId = ports.newCommandId();
      if (!(await ensure('SHARE_EXTERNALLY', 'SHARE'))) return;
      const packageId = await checked('SHARE_EXTERNALLY');
      if (packageId === null) return;
      set({ activity: { kind: 'SHARE' }, notice: null });
      const outcome = await native.share(request.path);
      if (outcome === 'HANDED') { shareHandedAt = now(); record(packageId, 'HANDED_TO_SHARE_SHEET', commandId); }
      if (outcome === 'COMPLETED') record(packageId, 'SHARE_COMPLETED', commandId);
      set({ activity: null, notice: outcome === 'HANDED' ? 'HANDED' : outcome === 'COMPLETED' ? 'SHARE_DONE' : outcome === 'CANCELLED' ? null : 'FAILED' });
      afterActivity();
    },

    async publish(confirmed) {
      if (confirmed !== true || state.published || !state.offered.publish) return;
      if (ports.liveCall.active()) { set({ notice: 'LIVE_CALL' }); return; }
      if (!(await ensure('PUBLISH_TO_PUBLIC_WORLD', 'PUBLISH'))) return;
      if (attached) { await publication(); return; }
      const packageId = await checked('PUBLISH_TO_PUBLIC_WORLD');
      if (packageId === null) return;
      userCancelled = false;
      callStopped = false;
      set({ activity: { kind: 'PUBLISH', sent: 0, total: 0 }, notice: null });
      let outcome: Awaited<ReturnType<typeof publishOnce>> = 'RESUME';
      for (let n = 0; n <= UPLOAD_RESUMES && outcome === 'RESUME'; n += 1) {
        if (expired() || userCancelled) break;
        outcome = await publishOnce(packageId);
      }
      if (outcome === 'PUBLISHED') {
        // The upload is complete and committed: the video is attached. The publication is its own request (G-1).
        publishCommand = null; uploadId = null; attached = true;
        set({ activity: null });
        await publication();
        return;
      }
      set({ activity: null, notice: outcome === 'RESUME' ? 'FAILED' : state.phase === 'EXPIRED' ? 'EXPIRED' : outcome });
      afterActivity();
    },

    async cancel() {
      const activity = state.activity;
      if (activity?.kind === 'PUBLISH') {
        userCancelled = true;
        native.cancelDelivery();
        const id = uploadId;
        uploadId = null;
        publishCommand = null;
        if (id !== null) await client.cancel(id);
      } else if (activity?.kind === 'SAVE') {
        native.cancelDelivery();
      }
    },

    async withdraw() {
      const pkg = packageOf('PUBLISH_TO_PUBLIC_WORLD');
      if (pkg === null || !state.published || state.activity !== null) return;
      set({ activity: { kind: 'WITHDRAW' }, notice: null });
      // G-1's «إلغاء النشر» (the approval, then the video): one command, reused when no answer came.
      unpublishCommand ??= ports.newCommandId();
      const answer = await ports.video.unpublish(unpublishCommand, pkg.packageId);
      if (answer !== 'UNKNOWN') unpublishCommand = null;
      set({ activity: null, published: answer !== 'UNPUBLISHED', notice: answer === 'UNPUBLISHED' ? 'WITHDRAWN' : answer === 'REFUSED' ? 'UNAVAILABLE' : 'FAILED' });
    },

    tick,

    discard() {
      if (state.activity?.kind === 'SAVE' || state.activity?.kind === 'PUBLISH') native.cancelDelivery();
      if (state.activity?.kind === 'PUBLISH' && uploadId !== null) void client.cancel(uploadId);
      end('DISCARDED', null);
    },

    dispose() {
      unsubscribeCall();
      listeners.clear();
    },
  };
}
