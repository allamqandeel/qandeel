/**
 * ISR-01 S1-D — the person's own deletion, headless: ONE command id per confirmed deletion, reused on a retry of the same
 * deletion until it settles; the CURRENT world and the conversation catalog drop a deleted item at once and never show it
 * again from a read that still carries it; a failure changes nothing; and the copy gate (PROPOSED rows, reused rows read
 * from their own approved modules). Synthetic ids and words only.
 */
import type { ConversationCatalogEntry, UnderstandingDeletionOutcome } from '../../runtime-entry';
import { conversationCatalogCopy } from '../catalog/copy';
import { createConversationCatalogController } from '../conversation-catalog-controller';
import { createCurrentPersonalWorldController } from '../current-personal-world-controller';
import { UNDERSTANDING_DELETION_COPY_GATE, understandingDeletionCopy } from '../deletion-copy';
import { createUnderstandingDeletionCommands, mintDeletionCommandId } from '../understanding-deletion';
import { introductionSharingCopy } from '../../introductions/introduction-sharing-copy';
import { sharedCopy } from '../../shared-world/copy';

const SESSION_1 = '11111111-1111-4111-8111-111111111111';
const SESSION_2 = '22222222-2222-4222-8222-222222222222';
const READING = '33333333-3333-4333-8333-333333333333';
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;
const settle = async () => { for (let n = 0; n < 6; n += 1) await Promise.resolve(); };
const counter = () => { let n = 0; return () => `command-${(n += 1)}`; };

/** A scripted deletion endpoint: answers in order, records every command it was sent. */
function endpoint(...answers: UnderstandingDeletionOutcome[]) {
  const sent: { id: string; commandId: string }[] = [];
  return {
    sent,
    send: async (id: string, commandId: string): Promise<UnderstandingDeletionOutcome> => {
      sent.push({ id, commandId });
      return answers.shift() ?? { kind: 'DELETED', already: false };
    },
  };
}
const UNAVAILABLE: UnderstandingDeletionOutcome = { kind: 'UNAVAILABLE', detail: 'server responded 503 UNAVAILABLE' };

describe('ISR-01 S1-D — one command per confirmed deletion', () => {
  it('mints a UUID v4', () => {
    expect(mintDeletionCommandId()).toMatch(UUID_V4);
    expect(mintDeletionCommandId()).not.toBe(mintDeletionCommandId());
  });

  it('a retry of an unsettled deletion sends the SAME command; a settled one releases it', async () => {
    const commands = createUnderstandingDeletionCommands(counter());
    const server = endpoint(UNAVAILABLE, { kind: 'UNAUTHENTICATED' }, { kind: 'DELETED', already: true });
    const send = (_target: unknown, id: string, commandId: string) => server.send(id, commandId);
    expect(await commands.delete('readings', READING, send)).toBe('FAILED');
    expect(await commands.delete('readings', READING, send)).toBe('FAILED');
    expect(await commands.delete('readings', READING, send)).toBe('DELETED');
    expect(server.sent.map((s) => s.commandId)).toEqual(['command-1', 'command-1', 'command-1']);
    // Another deletion (another item, or the same item deleted again later) is a new command.
    expect(await commands.delete('topics', READING, send)).toBe('DELETED');
    expect(server.sent[3].commandId).toBe('command-2');
  });

  it('NOT_FOUND is gone (the same as deleted); INVALID fails and releases its command; a thrown send keeps it', async () => {
    const commands = createUnderstandingDeletionCommands(counter());
    const server = endpoint({ kind: 'NOT_FOUND' }, { kind: 'INVALID' }, UNAVAILABLE);
    const send = (_target: unknown, id: string, commandId: string) => server.send(id, commandId);
    expect(await commands.delete('conversations', SESSION_1, send)).toBe('DELETED');
    expect(await commands.delete('conversations', SESSION_2, send)).toBe('FAILED');
    expect(await commands.delete('conversations', SESSION_2, send)).toBe('FAILED');
    expect(server.sent.map((s) => s.commandId)).toEqual(['command-1', 'command-2', 'command-3']);
    let thrown = 0;
    const throwing = async () => { thrown += 1; throw new Error('boom'); };
    expect(await commands.delete('topics', 't', throwing)).toBe('FAILED');
    expect(await commands.delete('topics', 't', send)).toBe('DELETED');
    expect(thrown).toBe(1);
    expect(server.sent[3].commandId).toBe('command-4');
    expect(await commands.delete('topics', 'x', undefined)).toBe('FAILED');
  });
});

describe('ISR-01 S1-D — the CURRENT world drops a deleted topic and never shows it again', () => {
  const SERVED = {
    asOf: '2026-12-15T10:00:00.000Z',
    threads: [
      { id: 'thread-1', home: { x: '0', y: '0' }, name: { text: 'Synthetic one', source: 'USER_ALIAS' as const }, origin: { sessionId: SESSION_1, sp: 2 } },
      { id: 'thread-2', home: { x: '1', y: '0' }, name: { text: 'Synthetic two', source: 'USER_ALIAS' as const }, origin: { sessionId: SESSION_1, sp: 3 } },
    ],
    relations: [{ a: 'thread-1', b: 'thread-2', kind: 'RELATED' as const }],
  };

  it('on success: gone at once, relations naming it gone, a stale read that still carries it shows it not; then read again', async () => {
    const server = endpoint();
    let reads = 0;
    const world = createCurrentPersonalWorldController({
      transport: { read: async () => { reads += 1; return { kind: 'READ', world: SERVED }; }, deleteTopic: server.send },
      isCurrent: () => true,
      newCommandId: counter(),
    });
    world.refresh();
    await settle();
    expect(world.getState().threads.map((t) => t.id)).toEqual(['thread-1', 'thread-2']);
    expect(await world.deleteTopic('thread-2')).toBe('DELETED');
    expect(server.sent).toEqual([{ id: 'thread-2', commandId: 'command-1' }]);
    expect(world.getState().threads.map((t) => t.id)).toEqual(['thread-1']);
    expect(world.getState().relations).toEqual([]);
    await settle();
    // The world was read again; the server (here, stale) still serves it: it is not held.
    expect(reads).toBe(2);
    expect(world.getState().threads.map((t) => t.id)).toEqual(['thread-1']);
    expect(world.thread('thread-2')).toBeNull();
  });

  it('on failure: nothing changes, nothing is read, and the retry is the SAME command', async () => {
    const server = endpoint(UNAVAILABLE);
    let reads = 0;
    const world = createCurrentPersonalWorldController({
      transport: { read: async () => { reads += 1; return { kind: 'READ', world: SERVED }; }, deleteTopic: server.send },
      isCurrent: () => true,
      newCommandId: counter(),
    });
    world.refresh();
    await settle();
    expect(await world.deleteTopic('thread-2')).toBe('FAILED');
    expect(world.getState().threads.map((t) => t.id)).toEqual(['thread-1', 'thread-2']);
    expect(reads).toBe(1);
    expect(await world.deleteTopic('thread-2')).toBe('DELETED');
    expect(server.sent.map((s) => s.commandId)).toEqual(['command-1', 'command-1']);
  });

  it('a deleted Reading is marked (never drawn again); a failed one is not; no transport, no deletion', async () => {
    const server = endpoint(UNAVAILABLE);
    const world = createCurrentPersonalWorldController({ transport: { read: async () => ({ kind: 'READ', world: SERVED }), deleteReading: server.send }, isCurrent: () => true, newCommandId: counter() });
    expect(await world.deleteReading(READING)).toBe('FAILED');
    expect(world.readingDeleted(READING)).toBe(false);
    expect(await world.deleteReading(READING)).toBe('DELETED');
    expect(world.readingDeleted(READING)).toBe(true);
    expect(server.sent.map((s) => s.commandId)).toEqual(['command-1', 'command-1']);
    const without = createCurrentPersonalWorldController({ transport: { read: async () => ({ kind: 'READ', world: SERVED }) }, isCurrent: () => true });
    expect(await without.deleteTopic('thread-1')).toBe('FAILED');
    expect(await without.deleteReading(READING)).toBe('FAILED');
  });
});

describe('ISR-01 S1-D — the conversation catalog drops a deleted conversation and never lists it again', () => {
  const entry = (sessionId: string): ConversationCatalogEntry => ({ sessionId, status: 'IDLE', createdAt: '2026-12-01T00:00:00.000Z', title: null, opening: null, lastTurnAt: null, turnCount: 0, listedAt: '2026-12-01T00:00:00.000Z' });
  const transport = (server: ReturnType<typeof endpoint>, counted: { reads: number }) => ({
    listSessions: async () => { counted.reads += 1; return { kind: 'LISTED' as const, entries: [entry(SESSION_1), entry(SESSION_2)], hasOlder: false }; },
    renameSession: async () => ({ kind: 'UNAVAILABLE' as const, detail: 'x' }),
    setThreadAlias: async () => ({ kind: 'UNAVAILABLE' as const, detail: 'x' }),
    deleteConversation: server.send,
  });

  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (DEC-15, 2026-12-15; a declared re-anchor): the open conversation is no longer refused by the controller; the person confirms it on the surface and the server ends it before the deletion.
  it('on success the row leaves at once and a stale list does not bring it back; the open conversation is deleted too (DEC-15)', async () => {
    const server = endpoint();
    const counted = { reads: 0 };
    const catalog = createConversationCatalogController({ transport: transport(server, counted), currentSessionId: SESSION_1, isCurrent: () => true, newCommandId: counter() });
    catalog.refresh();
    await settle();
    expect(await catalog.deleteConversation(SESSION_2)).toBe('DELETED');
    expect(server.sent).toEqual([{ id: SESSION_2, commandId: 'command-1' }]);
    expect(catalog.getState().entries.map((e) => e.sessionId)).toEqual([SESSION_1]);
    await settle();
    expect(counted.reads).toBe(2);
    expect(catalog.getState().entries.map((e) => e.sessionId)).toEqual([SESSION_1]);
    expect(await catalog.deleteConversation(SESSION_1)).toBe('DELETED');
    expect(server.sent).toEqual([{ id: SESSION_2, commandId: 'command-1' }, { id: SESSION_1, commandId: 'command-2' }]);
    expect(catalog.getState().entries.map((e) => e.sessionId)).toEqual([]);
  });

  it('on failure the row stays, and the retry is the SAME command', async () => {
    const server = endpoint(UNAVAILABLE);
    const counted = { reads: 0 };
    const catalog = createConversationCatalogController({ transport: transport(server, counted), currentSessionId: SESSION_1, isCurrent: () => true, newCommandId: counter() });
    catalog.refresh();
    await settle();
    expect(await catalog.deleteConversation(SESSION_2)).toBe('FAILED');
    expect(catalog.getState().entries.map((e) => e.sessionId)).toEqual([SESSION_1, SESSION_2]);
    expect(counted.reads).toBe(1);
    expect(await catalog.deleteConversation(SESSION_2)).toBe('DELETED');
    expect(server.sent.map((s) => s.commandId)).toEqual(['command-1', 'command-1']);
  });
});

describe('ISR-01 S1-D — the copy gate', () => {
  // ISR-01 ARC 1 G2 Closure (DEC-22, PO Final Decisions & G2 Closure Directions, 2026-12-15): the Arabic of every new row is
  // APPROVED verbatim (rows 1-7 and 30); the English stays PROPOSED until the Product Owner approves it.
  it.each(['ar', 'en'] as const)('%s: every new row is written; every reused row is the approved row of its own module', (language) => {
    const copy = understandingDeletionCopy(language);
    for (const key of UNDERSTANDING_DELETION_COPY_GATE.arabicApproved) expect(copy[key].trim()).not.toBe('');
    expect(copy.confirm).toBe(introductionSharingCopy(language).deleteShare);
    expect(copy.cancel).toBe(conversationCatalogCopy(language).cancel);
    expect(copy.failed).toBe(sharedCopy(language).actionUnavailable);
    expect(copy.tryAgain).toBe(conversationCatalogCopy(language).tryAgain);
    expect(Object.keys(copy).sort()).toEqual([...UNDERSTANDING_DELETION_COPY_GATE.arabicApproved, ...UNDERSTANDING_DELETION_COPY_GATE.reused].sort());
  });

  // ISR-01 ARC 1 G2 Closure (the PO, 2026-12-15: "All 31 English DEC-22 strings are APPROVED verbatim"): both languages APPROVED.
  it('the gate: Arabic APPROVED (its source named), English APPROVED - no row left PROPOSED', () => {
    expect(UNDERSTANDING_DELETION_COPY_GATE.approvedSource).toBe('PO Final Decisions & G2 Closure Directions, 2026-12-15');
    expect(UNDERSTANDING_DELETION_COPY_GATE.status).toMatch(/^ARABIC APPROVED .* ENGLISH APPROVED \(PO, 2026-12-15; DEC-22 English, verbatim\) — Product Copy Gate/u);
    expect(UNDERSTANDING_DELETION_COPY_GATE.status).not.toMatch(/PROPOSED/u);
    expect(UNDERSTANDING_DELETION_COPY_GATE.englishApproved).toEqual(UNDERSTANDING_DELETION_COPY_GATE.arabicApproved);
    expect(UNDERSTANDING_DELETION_COPY_GATE.englishProposed).toEqual([]);
    expect(Object.keys(UNDERSTANDING_DELETION_COPY_GATE.dec22Rows)).toEqual([...UNDERSTANDING_DELETION_COPY_GATE.arabicApproved]);
  });

  it('the APPROVED Arabic, verbatim (DEC-22 rows 1-7, 30)', () => {
    const ar = understandingDeletionCopy('ar');
    expect([ar.deleteTopic, ar.deleteTopicConfirm, ar.deleteReading, ar.deleteReadingConfirm, ar.deleteConversation, ar.deleteConversationConfirm, ar.deleteOpenConversationConfirm, ar.videoCopiesOutside]).toEqual([
      'حذف الموضوع',
      'حذف هذا الموضوع؟ لا يمكن التراجع عن الحذف.',
      'حذف القراءة',
      'حذف هذه القراءة؟ لا يمكن التراجع عن الحذف.',
      'حذف المحادثة',
      'حذف هذه المحادثة؟ سيُحذف معها ما فهمه أنديل منها وحدها. لا يمكن التراجع عن الحذف.',
      'هذه المحادثة مفتوحة الآن. حذفها يُنهيها، ويُحذف معها ما فهمه أنديل منها وحدها. لا يمكن التراجع عن الحذف.',
      'الفيديوهات التي حفظتها على هاتفك أو شاركتها خارج أنديل لا يمكن لأنديل حذفها.',
    ]);
    expect(understandingDeletionCopy('ar').confirm).toBe('حذف');
    expect(understandingDeletionCopy('en').confirm).toBe('Delete');
  });
});
