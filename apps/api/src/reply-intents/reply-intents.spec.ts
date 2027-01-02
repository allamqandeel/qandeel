import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { capabilityStates, ANDEEL_ACTION_KINDS, ANDEEL_ACTION_SPECS, unknownCapabilityStates, type CapabilityGateReading } from '../capabilities/andeel-capability-catalogue';
import { stripReplyIntentMarkup } from './reply-intent-markup';
import { actionableIntents, isGroundedIn, normalizeForGrounding, validateActionProposal, validatePreferenceChanges } from './reply-intents';

/** RECOVERY-01 Task 9 — the app decides what a reply's intent markers may become; the brain only proposes. */
describe('reply intent validators', () => {
  const open: CapabilityGateReading = {
    sharedInvitation: true, sharedBirth: true, replayCreation: true, voiceNotes: true, liveCall: true, introductions: true, publicEntry: true,
  };
  const all = capabilityStates(open);
  const pref = (field: string, value: string, said = 'من دلوقتي') => ({ field, value, said });

  // RECOVERY-01 Task 9 v1.1 (paid run D4): a bound the marker cannot carry makes every such reply malformed. The longest
  // action each kind allows - every text field at its maximum, in Arabic - must still be ONE closed marker that parses.
  it('the longest action each kind allows still fits one closed marker and parses back to itself', () => {
    for (const kind of ANDEEL_ACTION_KINDS) {
      const params = ANDEEL_ACTION_SPECS[kind].params as Record<string, { kind: string; max?: number; values?: readonly string[] }>;
      const fields = Object.entries(params).map(([name, spec]) => [name, spec.kind === 'TEXT' ? 'ب'.repeat(spec.max!) : spec.kind === 'COUNT' ? String(spec.max) : spec.values![0]]);
      const marker = `[[act:${kind}${fields.map(([name, value]) => ` | ${name}: ${value}`).join('')}]]`;
      const parsed = stripReplyIntentMarkup(`حاضر.\n${marker}`);
      expect(parsed.kind).toBe('OK');
      if (parsed.kind !== 'OK') continue;
      expect(parsed.text).toBe('حاضر.');
      expect(parsed.intents.action).toEqual({ kind, fields: Object.fromEntries(fields) });
    }
  });

  it('accepts every kind of the catalogue with valid fields when its capability is AVAILABLE', () => {
    const fields: Record<string, Record<string, string>> = {
      SHARED_WORLD_INVITE: { name: 'بيتنا', purpose: 'ترتيبات البيت' }, PUBLIC_DRAFT: { title: 'عنوان', text: 'نص' },
      REPLAY: { part: 'recent', exchanges: '3' }, VIDEO_EXPORT: { part: 'WHOLE' },
      OPEN_CONVERSATION: { topic: 'مشروع التطبيق' }, OPEN_TOPIC: { topic: 'رحلة الصيف' },
    };
    for (const kind of ANDEEL_ACTION_KINDS) {
      const result = validateActionProposal({ kind, fields: fields[kind] ?? {} }, all);
      expect(result).toEqual(expect.objectContaining({ ok: true }));
    }
    expect(validateActionProposal({ kind: 'REPLAY', fields: { part: 'recent', exchanges: '3' } }, all))
      .toEqual({ ok: true, proposal: { kind: 'REPLAY', params: { part: 'recent', exchanges: 3 } } });
    expect(validateActionProposal({ kind: 'VIDEO_EXPORT', fields: { part: 'WHOLE' } }, all))
      .toEqual({ ok: true, proposal: { kind: 'VIDEO_EXPORT', params: { part: 'whole' } } });
    expect(validateActionProposal({ kind: 'VIDEO_EXPORT', fields: { part: 'topic', topic: 'الجزء بتاع المشروع' } }, all))
      .toEqual({ ok: true, proposal: { kind: 'VIDEO_EXPORT', params: { part: 'topic', topic: 'الجزء بتاع المشروع' } } });
    // Closure (R3a): a recent or topic part may cite the person's words that point to it (the 0233 writer grounds them).
    expect(validateActionProposal({ kind: 'REPLAY', fields: { part: 'recent', exchanges: '1', said: 'اللي لسه قايلينه' } }, all))
      .toEqual({ ok: true, proposal: { kind: 'REPLAY', params: { part: 'recent', exchanges: 1, said: 'اللي لسه قايلينه' } } });
    // R3 WP6 (0342): a topic left out, a topic joined; where either changes nothing it is dropped, never a reason to refuse.
    for (const [fields, params] of [
      [{ part: 'whole', without: 'الصحة', said: 'من غير العيا' }, { part: 'whole', without: 'الصحة', said: 'من غير العيا' }],
      [{ part: 'recent', exchanges: '4', without: 'الصحة', said: 'آخر أربعة' }, { part: 'recent', exchanges: 4, without: 'الصحة', said: 'آخر أربعة' }],
      [{ part: 'topic', topic: 'الشغل', also: 'البيت', said: 'الشغل والبيت' }, { part: 'topic', topic: 'الشغل', also: 'البيت', said: 'الشغل والبيت' }],
      [{ part: 'whole', also: 'البيت', said: 'x' }, { part: 'whole' }],
      [{ part: 'choose', without: 'الصحة', also: 'البيت' }, { part: 'choose' }],
    ] as const) expect(validateActionProposal({ kind: 'REPLAY', fields }, all)).toEqual({ ok: true, proposal: { kind: 'REPLAY', params } });
    expect(validateActionProposal({ kind: 'VIDEO_EXPORT', fields: { part: 'topic', topic: 'المرتب', said: 'الجزء بتاع الفلوس' } }, all))
      .toEqual({ ok: true, proposal: { kind: 'VIDEO_EXPORT', params: { part: 'topic', topic: 'المرتب', said: 'الجزء بتاع الفلوس' } } });
  });

  it('refuses an unknown kind, a capability not AVAILABLE now and invalid fields — never an id, a time or a range', () => {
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
      // v1.2 (FIX-2): the 2000-character draft restored; one more is refused, and only a line break is allowed in it.
      ['PUBLIC_DRAFT', { title: 'عنوان', text: 'a'.repeat(2001) }],
      ['PUBLIC_DRAFT', { title: 'عنوان', text: 'سطر\tبعده' }],
      ['PUBLIC_DRAFT', { title: 'عنوان\nتاني', text: 'نص' }],
      ['REPLAY', { part: 'recent' }],
      ['REPLAY', { part: 'whole', exchanges: '2' }],
      ['REPLAY', { part: 'recent', exchanges: '21' }],
      ['REPLAY', { part: 'recent', exchanges: '0' }],
      ['REPLAY', { part: 'recent', exchanges: 'three' }],
      ['REPLAY', { part: 'middle' }],
      ['REPLAY', { part: 'topic' }],
      ['REPLAY', { part: 'topic', topic: 'المشروع', exchanges: '2' }],
      ['VIDEO_EXPORT', { part: 'recent', exchanges: '2', topic: 'المشروع' }],
      ['VIDEO_EXPORT', { part: 'whole', topic: 'المشروع' }],
      ['REPLAY', { part: 'topic', topic: 'ا'.repeat(61) }],
      ['REPLAY', { part: 'topic', topic: 'x', first: '00000000-0000-4000-8000-000000000001' }],
      ['REPLAY', { part: 'topic', topic: 'x', from: '10:00' }],
      ['OPEN_CONVERSATION', {}],
      ['OPEN_CONVERSATION', { topic: 'x', session: '00000000-0000-4000-8000-000000000001' }],
      ['OPEN_TOPIC', { topic: '[[act:X]]' }],
      // Closure (R3a): cited words within their bound, and only where the action knows them.
      ['REPLAY', { part: 'choose', said: 'ا'.repeat(201) }],
      ['REPLAY', { part: 'recent', exchanges: '2', said: 'ا'.repeat(201) }],
      ['OPEN_TOPIC', { topic: 'المرتب', said: 'المرتب' }],
    ];
    // QAN-BL-AI-10: words cited with a whole or a chosen part are left aside; what was asked is prepared, and nothing of them is carried.
    for (const [kind, part] of [['REPLAY', 'whole'], ['VIDEO_EXPORT', 'choose']] as const)
      expect(validateActionProposal({ kind, fields: { part, said: 'الحتة ديك' } }, all)).toEqual({ ok: true, proposal: { kind, params: { part } } });
    for (const [kind, fields] of invalid) expect([kind, fields, validateActionProposal({ kind, fields }, all)]).toEqual([kind, fields, { ok: false, reason: 'INVALID_FIELDS' }]);
  });

  it('navigation is always available; the Public draft follows the Public entry', () => {
    for (const kind of ['OPEN_CONVERSATIONS', 'OPEN_MY_WORLD', 'OPEN_UNDERSTANDING', 'OPEN_REPLY_PREFERENCES'] as const) {
      expect(validateActionProposal({ kind, fields: {} }, capabilityStates({ ...open, publicEntry: false }))).toEqual(expect.objectContaining({ ok: true }));
      expect(ANDEEL_ACTION_SPECS[kind].class).toBe('NAVIGATION');
    }
    for (const kind of ['OPEN_CONVERSATION', 'OPEN_TOPIC'] as const) {
      expect(validateActionProposal({ kind, fields: { topic: 'المشروع' } }, unknownCapabilityStates())).toEqual(expect.objectContaining({ ok: true }));
    }
    expect(validateActionProposal({ kind: 'PUBLIC_DRAFT', fields: { title: 't', text: 'x' } }, capabilityStates({ ...open, publicEntry: false })))
      .toEqual({ ok: false, reason: 'NOT_AVAILABLE' });
  });

  it('accepts only the IP-IMP-01 vocabulary with the cited words, one value per field', () => {
    expect(validatePreferenceChanges([
      pref('REPLY_LANGUAGE', 'EGYPTIAN_ARABIC', 'كلمني بالمصري'), pref('HUMOUR', 'DEFAULT'),
      pref('TONE', 'WARM'), pref('REPLY_LENGTH', 'ALWAYS_LONG'), pref('EXPLANATION_STYLE', 'DIRECT', 'x [[pref'),
      pref('REPLY_LENGTH', 'ALWAYS_BRIEF', ' '),
    ])).toEqual({ changes: [pref('REPLY_LANGUAGE', 'EGYPTIAN_ARABIC', 'كلمني بالمصري'), pref('HUMOUR', 'DEFAULT')], rejected: 4 });
    expect(validatePreferenceChanges([pref('HUMOUR', 'WELCOME'), pref('HUMOUR', 'DECLINED')])).toEqual({ changes: [], rejected: 1 });
    expect(validatePreferenceChanges([pref('HUMOUR', 'WELCOME'), pref('HUMOUR', 'WELCOME', 'تاني')]))
      .toEqual({ changes: [pref('HUMOUR', 'WELCOME')], rejected: 0 });
  });

  it('grounding mirrors the 0233 comparison exactly (its deploy guard G4) and needs the words in THIS message', () => {
    const migration = readFileSync(join(__dirname, '../../../../database/migrations/0233_recovery_01_task_09_identity_capabilities_adaptation_v1.sql'), 'utf8');
    const g4 = /norm_v1\('([^']+)'\) <> '([^']+)'/u.exec(migration);
    expect(g4).not.toBeNull();
    expect(normalizeForGrounding(g4![1])).toBe(g4![2]);
    expect(isGroundedIn('رجّع اللغة زي ما كانت', 'خلاص رجع اللغة زي ما كانت، والهزار برضه لأ')).toBe(true);
    expect(isGroundedIn('خليك مختصر دايما', 'مراتي بتحب الردود المختصرة')).toBe(false);
    expect(isGroundedIn('م', 'م')).toBe(false);
  });

  it('a Safety GUIDED turn acts on nothing', () => {
    const intents = { action: { kind: 'OPEN_MY_WORLD', fields: {} }, preferences: [pref('HUMOUR', 'DECLINED')] };
    expect(actionableIntents(intents, true)).toEqual({ action: null, preferences: [] });
    expect(actionableIntents(intents, false)).toBe(intents);
  });
});
