/**
 * S8B-03 (CP2) — Voice Notes for ONE runtime generation: the device parts (built once per app runtime) and the Session's
 * own composition (built per generation, retired with it).
 *
 * The drafts belong to the ACCOUNT on this device, not to the generation: they survive a sign-out and are shown again
 * only to the same account (decision D3, OD-6). The recorder and the player are the platform's, created per use.
 */
import { Platform } from 'react-native';

import type { ConversationExchangeView, ForegroundSignal } from '../runtime-entry';
import {
  createDeviceVoiceDraftFiles,
  createEphemeralVoiceDraftKeyValue,
  createVoiceDraftKeyValue,
  createVoiceDraftStore,
  type VoiceDraftFiles,
  type VoiceDraftStore,
  type VoiceDraftKeyValue,
  voiceDraftDatabaseFiles,
} from './voice-draft-store';
import type { VoiceNoteApiClient } from './voice-note-api';
import { createVoiceNoteCapture, type VoiceRecorderPort } from './voice-note-capture';
import { createVoiceNotesController } from './voice-note-controller';
import { createVoiceNotePlayback, type VoiceNotePlayerPort } from './voice-note-playback';
import { createExpoVoiceNotePlayerPort } from './voice-note-player-port';
import { createCaptureScreenHold, createExpoVoiceRecorderPort } from './voice-note-recorder-port';
import { createVoiceNoteSession, withRecordingDeleted, type VoiceNoteSession } from './voice-note-session';
import { createVoiceLiveNotes, type VoicePcmStreamPort } from './voice-live-note';
import { createExpoVoicePcmStreamPort } from './voice-pcm-stream-port';
import { createVoiceReplies, type VoiceReplyRecord } from './voice-reply';

export interface VoiceNoteDevice {
  readonly store: VoiceDraftStore;
  readonly files: VoiceDraftFiles;
  readonly recorder: () => VoiceRecorderPort;
  readonly player: VoiceNotePlayerPort;
  readonly screen: { hold(): void; release(): void };
  /** S8B-04 (CP2, D-S1): the PCM stream beside the recorder for the live note; null: no live note on this device. */
  readonly pcmStream: VoicePcmStreamPort | null;
}

/**
 * RECOVERY-01 Task 11 (iOS REAL EXPERIENCE) — whether this platform may run the live note's PCM stream BESIDE the M4A
 * recorder. Android may: its recorder and its stream are independent inputs (S8B-04 CP2, proven on the device). iOS may
 * not: both sit on the ONE shared audio session, and the stream's start re-categorises it and its stop deactivates it, which
 * ends the recorder after about 0.7 s while the capture still counts (the first real iPhone: two notes stored with 11 AAC
 * frames, `NO_SPEECH`, no reply). An iOS note is therefore transcribed by the batch path alone — the path the contract
 * names whenever a live note is not opened (FVP-2) — and nothing else about it changes.
 */
export function liveNoteStreamBesideRecorder(os: string): boolean {
  return os !== 'ios';
}

/**
 * RECOVERY-01 Task 11 (0234): an earlier build of this task kept a phone-side list of reply ids in this database; the
 * replies now come from the server's history, so the list is retired and its files are removed (ids only, never words
 * or audio). Nothing else uses this name.
 */
const RETIRED_VOICE_REPLY_MEMORY_DATABASE_NAME = 'qandeel-voice-replies';
export function removeRetiredReplyMemory(): void {
  try {
    for (const file of voiceDraftDatabaseFiles(RETIRED_VOICE_REPLY_MEMORY_DATABASE_NAME)) if (file.exists) file.delete();
  } catch {
    // Best-effort: the next start tries again.
  }
}

/** The platform's parts. Building them touches nothing: the store opens, and a recorder is made, on first use. */
export function createDeviceVoiceNotes(): VoiceNoteDevice {
  removeRetiredReplyMemory();
  const files = createDeviceVoiceDraftFiles();
  return {
    files,
    store: createVoiceDraftStore(createVoiceDraftKeyValue(), files),
    recorder: createExpoVoiceRecorderPort,
    player: createExpoVoiceNotePlayerPort(),
    screen: createCaptureScreenHold(),
    pcmStream: liveNoteStreamBesideRecorder(Platform.OS) ? createExpoVoicePcmStreamPort() : null,
  };
}

/**
 * For tests and proofs that do not exercise Voice Notes: an in-memory store with no files, a microphone that is never
 * granted and a player that never loads. Nothing here touches the platform.
 */
export function createInertVoiceNoteDevice(): VoiceNoteDevice {
  const files: VoiceDraftFiles = {
    adopt: async () => {
      throw new Error('no recorder in an inert device');
    },
    size: () => null,
    check: () => 'INCOMPLETE',
    checkUri: () => 'INCOMPLETE',
    read: () => new Uint8Array(0),
    remove: () => undefined,
    removeUri: () => undefined,
    removeOwner: () => undefined,
  };
  return {
    files,
    store: createVoiceDraftStore(createEphemeralVoiceDraftKeyValue(), files),
    recorder: () => ({
      permission: async () => 'DENIED',
      requestPermission: async () => 'DENIED',
      prepare: async () => {
        throw new Error('no recorder in an inert device');
      },
      record: () => undefined,
      stop: async () => undefined,
      status: () => ({ isRecording: false, durationMillis: 0 }),
      currentInput: async () => null,
      onEnded: () => () => undefined,
    }),
    player: {
      create: async () => {
        throw new Error('no player in an inert device');
      },
    },
    screen: { hold: () => undefined, release: () => undefined },
    pcmStream: null,
  };
}

/**
 * S8B-06 CP3 — the microphone for a live call, at the moment of the reader's press (G1.2 §5): the same recorder port and the
 * same rule as a Voice Note's capture (the OS prompt only while the answer is still undetermined). True only when granted.
 */
export async function microphoneForCall(device: VoiceNoteDevice): Promise<boolean> {
  const recorder = device.recorder();
  let permission = await recorder.permission();
  if (permission === 'UNDETERMINED') permission = await recorder.requestPermission();
  return permission === 'GRANTED';
}

/** A command or draft id: a random version-4 UUID. It carries no reader data. */
export function mintVoiceNoteId(): string {
  const hex = (count: number) => Array.from({ length: count }, () => Math.floor(Math.random() * 16).toString(16)).join('');
  const variant = (8 + Math.floor(Math.random() * 4)).toString(16);
  return `${hex(8)}-${hex(4)}-4${hex(3)}-${variant}${hex(3)}-${hex(12)}`;
}

export interface VoiceNoteSessionRuntimeOptions {
  readonly owner: string;
  readonly sessionId: string;
  readonly transport: { readonly api: VoiceNoteApiClient; readonly authorization: () => Record<string, string> | null };
  readonly device: VoiceNoteDevice;
  readonly foreground: ForegroundSignal;
  readonly isCurrent: () => boolean;
  /** THIS Session's conversation: a committed note joins it, and a deleted recording's turn is shown as deleted. */
  readonly conversation: {
    adopt(exchange: ConversationExchangeView, sessionId: string): void;
    getState(): { readonly exchanges: readonly ConversationExchangeView[] };
    /** RECOVERY-01 Task 11 (0234): the history's changes, so the replies it names come back as audio bars. */
    subscribe?(listener: () => void): () => void;
  };
  readonly newId?: () => string;
  /** S8B-07 CP1-B (§7): the phone's one playback slot; absent, the S8B-03 behaviour, unchanged. */
  readonly playbackOwner?: { claim(key: string, release: () => void): { drop(): void } | null };
}

export function createVoiceNoteSessionRuntime(options: VoiceNoteSessionRuntimeOptions): VoiceNoteSession {
  const { owner, sessionId, transport, device, foreground, isCurrent, conversation } = options;
  const newId = options.newId ?? mintVoiceNoteId;
  const playback = createVoiceNotePlayback({
    player: device.player, urlOf: (recordingId) => transport.api.playbackUrl(recordingId), authorization: transport.authorization, foreground,
    ...(options.playbackOwner === undefined ? {} : { owner: options.playbackOwner }),
  });
  // S8B-04 (CP2): the turn of a note sent here joins the conversation at once (its words arrive with its answer); the
  // answer, once the turn is done, is merged over it by turn id like any server report.
  const provisional = new Map<string, ConversationExchangeView>();
  const replies = createVoiceReplies({
    api: transport.api, player: device.player, authorization: transport.authorization, foreground, isCurrent,
    onWillPlay: () => playback.pause(),
    delivery: replyAudioDelivery(Platform.OS),
    // RECOVERY-01 Task 11 (PO, 2026-12-12; permanent voice messages): the reply is an audio bar the reader plays, on both
    // platforms, like a received voice message; nothing speaks by itself.
    autoplay: false,
    onExchange: (turnId, exchange) => {
      const held = provisional.get(turnId);
      provisional.delete(turnId);
      if (exchange !== null) conversation.adopt(held?.voiceNote === undefined ? exchange : { ...exchange, voiceNote: held.voiceNote }, sessionId);
      else if (held !== undefined) conversation.adopt({ ...held, replyState: 'FAILED' }, sessionId);
    },
  });
  // RECOVERY-01 Task 11 (0234, permanent voice messages): every reply the history names comes back as an audio bar, now
  // and whenever the history changes (an older page, a reopened conversation); the subscription ends with the replies.
  const restoreFromHistory = () => {
    const records: VoiceReplyRecord[] = [];
    for (const exchange of conversation.getState().exchanges) {
      if (exchange.voiceReply !== undefined) {
        records.push({ turnId: exchange.userTurn.id, replyId: exchange.voiceReply.replyId, playable: exchange.voiceReply.playable });
      }
    }
    if (records.length > 0) replies.restore(records);
  };
  restoreFromHistory();
  const stopHistory = conversation.subscribe?.(restoreFromHistory) ?? null;
  const sessionReplies: typeof replies = {
    ...replies,
    retire() {
      stopHistory?.();
      replies.retire();
    },
  };
  const liveNotes = createVoiceLiveNotes({ api: transport.api, stream: device.pcmStream, newId });
  return createVoiceNoteSession({
    api: transport.api,
    capture: createVoiceNoteCapture({ owner, sessionId, recorder: device.recorder(), store: device.store, foreground, newId, screen: device.screen }),
    notes: createVoiceNotesController({
      owner, sessionId, api: transport.api, store: device.store, files: device.files, foreground, isCurrent, newId,
      onCommitted: (exchange, of) => conversation.adopt(exchange, of),
      onReplying: ({ recordingId, turnId, replyId, durationMs, availableUntil }) => {
        const exchange: ConversationExchangeView = {
          userTurn: { id: turnId, content: '', idempotencyKey: null, createdAt: new Date().toISOString() },
          replyState: 'PENDING',
          reply: null,
          voiceNote: { recordingId, available: true, availableUntil, durationMs },
        };
        provisional.set(turnId, exchange);
        conversation.adopt(exchange, sessionId);
        replies.start(turnId, replyId);
      },
    }),
    playback,
    replies: sessionReplies,
    liveNote: { begin: () => liveNotes.begin(sessionId), finish: () => liveNotes.finish(), cancel: () => liveNotes.cancel() },
    foreground,
    newId,
    isCurrent,
    exportAccess: { url: (fileName) => transport.api.exportVoiceUrl(fileName), authorization: transport.authorization },
    onRecordingDeleted: (recordingId) => {
      const turn = conversation.getState().exchanges.find((exchange) => exchange.voiceNote?.recordingId === recordingId);
      if (turn !== undefined) conversation.adopt(withRecordingDeleted(turn, recordingId), sessionId);
    },
  });
}

/** RECOVERY-01 Task 11: the iOS player reads a spoken reply only by byte range, once it is finished (device-proven). */
export function replyAudioDelivery(os: string): 'stream' | 'ranged' {
  return os === 'ios' ? 'ranged' : 'stream';
}
