import { capabilityStates, QANDEEL_ACTION_KINDS, QANDEEL_ACTION_SPECS, unknownCapabilityStates, type CapabilityGateReading } from '../capabilities/qandeel-capability-catalogue';
import { actionableIntents, validateActionProposal, validatePreferenceChanges } from './reply-intents';

/** RECOVERY-01 Task 9 — the app decides what a reply's intent markers may become; the brain only proposes. */
describe('reply intent validators', () => {
  const open: CapabilityGateReading = {
    sharedInvitation: true, sharedBirth: true, replayCreation: true, voiceNotes: true, liveCall: true, introductions: true, publicEntry: true,
  };
  const all = capabilityStates(open);

  it('accepts every kind of the catalogue with valid fields when its capability is AVAILABLE', () => {
    const fields: Record<string, Record<string, string>> = {
      SHARED_WORLD_INVITE: { name: 'بيتنا', purpose: 'ترتيبات البيت' }, PUBLIC_DRAFT: { title: 'عنوان', text: 'نص' },
      REPLAY: { part: 'recent', exchanges: '3' }, VIDEO_EXPORT: { part: 'WHOLE' },
    };
    for (const kind of QANDEEL_ACTION_KINDS) {
      const result = validateActionProposal({ kind, fields: fields[kind] ?? {} }, all);
      expect(result).toEqual(expect.objectContaining({ ok: true }));
    }
    expect(validateActionProposal({ kind: 'REPLAY', fields: { part: 'recent', exchanges: '3' } }, all))
      .toEqual({ ok: true, proposal: { kind: 'REPLAY', params: { part: 'recent', exchanges: 3 } } });
    expect(validateActionProposal({ kind: 'VIDEO_EXPORT', fields: { part: 'WHOLE' } }, all))
      .toEqual({ ok: true, proposal: { kind: 'VIDEO_EXPORT', params: { part: 'whole' } } });
  });

  it('refuses an unknown kind, a capability not AVAILABLE now and invalid fields', () => {
    expect(validateActionProposal({ kind: 'DELETE_ACCOUNT', fields: {} }, all)).toEqual({ ok: false, reason: 'UNKNOWN_KIND' });
    const closed = capabilityStates({ ...open, sharedBirth: false });
    expect(validateActionProposal({ kind: 'SHARED_WORLD_INVITE', fields: {} }, closed)).toEqual({ ok: false, reason: 'NOT_AVAILABLE' });
    expect(validateActionProposal({ kind: 'REPLAY', fields: { part: 'whole' } }, unknownCapabilityStates())).toEqual({ ok: false, reason: 'NOT_AVAILABLE' });
    const invalid: [string, Record<string, string>][] = [
      ['OPEN_MY_WORLD', { url: 'https://example.com' }],
      ['SHARED_WORLD_INVITE', { name: 'ا'.repeat(81) }],
      ['SHARED_WORLD_INVITE', { sharedId: 'QX-1234' }],
      ['SHARED_WORLD_INVITE', { name: 'x <b>' }],
      ['PUBLIC_DRAFT', { title: 'عنوان' }],
      ['PUBLIC_DRAFT', { title: 'عنوان', text: 'a'.repeat(2001) }],
      ['REPLAY', { part: 'recent' }],
      ['REPLAY', { part: 'whole', exchanges: '2' }],
      ['REPLAY', { part: 'recent', exchanges: '21' }],
      ['REPLAY', { part: 'recent', exchanges: '0' }],
      ['REPLAY', { part: 'recent', exchanges: 'three' }],
      ['REPLAY', { part: 'middle' }],
    ];
    for (const [kind, fields] of invalid) expect(validateActionProposal({ kind, fields }, all)).toEqual({ ok: false, reason: 'INVALID_FIELDS' });
  });

  it('navigation is always available; the Public draft follows the Public entry', () => {
    for (const kind of ['OPEN_CONVERSATIONS', 'OPEN_MY_WORLD', 'OPEN_UNDERSTANDING', 'OPEN_REPLY_PREFERENCES'] as const) {
      expect(validateActionProposal({ kind, fields: {} }, capabilityStates({ ...open, publicEntry: false }))).toEqual(expect.objectContaining({ ok: true }));
      expect(QANDEEL_ACTION_SPECS[kind].class).toBe('NAVIGATION');
    }
    expect(validateActionProposal({ kind: 'PUBLIC_DRAFT', fields: { title: 't', text: 'x' } }, capabilityStates({ ...open, publicEntry: false })))
      .toEqual({ ok: false, reason: 'NOT_AVAILABLE' });
  });

  it('accepts only the IP-IMP-01 vocabulary, one value per field', () => {
    expect(validatePreferenceChanges([
      { field: 'REPLY_LANGUAGE', value: 'EGYPTIAN_ARABIC' }, { field: 'HUMOUR', value: 'DEFAULT' },
      { field: 'TONE', value: 'WARM' }, { field: 'REPLY_LENGTH', value: 'ALWAYS_LONG' },
    ])).toEqual({ changes: [{ field: 'REPLY_LANGUAGE', value: 'EGYPTIAN_ARABIC' }, { field: 'HUMOUR', value: 'DEFAULT' }], rejected: 2 });
    expect(validatePreferenceChanges([{ field: 'HUMOUR', value: 'WELCOME' }, { field: 'HUMOUR', value: 'DECLINED' }]))
      .toEqual({ changes: [], rejected: 1 });
    expect(validatePreferenceChanges([{ field: 'HUMOUR', value: 'WELCOME' }, { field: 'HUMOUR', value: 'WELCOME' }]))
      .toEqual({ changes: [{ field: 'HUMOUR', value: 'WELCOME' }], rejected: 0 });
  });

  it('a Safety GUIDED turn acts on nothing', () => {
    const intents = { action: { kind: 'OPEN_MY_WORLD', fields: {} }, preferences: [{ field: 'HUMOUR', value: 'DECLINED' }] };
    expect(actionableIntents(intents, true)).toEqual({ action: null, preferences: [] });
    expect(actionableIntents(intents, false)).toBe(intents);
  });
});
