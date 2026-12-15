import { mapHistoricalAnalyticalFamilies, mapHistoricalProjectionRow } from './historical-projection-mapper';
import { HistoricalProjectionIntegrityError } from './historical-projection.types';
import { GAP, MATERIAL, READING, SESSION, THREAD, FOCUS, projectionRow } from './historical-projection.fixture.spec';

const rejects = (row: unknown, code: HistoricalProjectionIntegrityError['code'], detail: RegExp) => {
  let caught: unknown;
  try { mapHistoricalProjectionRow(row); } catch (error) { caught = error; }
  expect(caught).toBeInstanceOf(HistoricalProjectionIntegrityError);
  expect((caught as HistoricalProjectionIntegrityError).code).toBe(code);
  expect((caught as HistoricalProjectionIntegrityError).detail).toMatch(detail);
};

describe('the Layer-A row becomes typed knowledge (cases 1-9)', () => {
  it('1. maps every family by name, renames the canonical Hypothesis to Reading and the Memory to Material, and drops the internal same-SP sequence', () => {
    const knowledge = mapHistoricalProjectionRow(projectionRow());
    expect([knowledge.sessionId, knowledge.liveHead, knowledge.tc, knowledge.sealed]).toEqual([SESSION, 3, 2, true]);
    expect(knowledge.revision).toEqual({ liveHead: 3, worldVersion: 12, pendingExpiries: 1 });
    expect(JSON.stringify(knowledge)).not.toContain('sameSpEventSequence');
    expect(JSON.stringify(knowledge)).not.toContain('reasonCode');
    expect(knowledge.liveFocus).toEqual({ value: { kind: 'THREAD', threadId: THREAD }, atSp: 1 });
    expect(knowledge.threads[0]).toEqual({ id: THREAD, establishmentPath: 'TE-01', establishedInSession: true, establishedSp: 1, groundingEmergingFocusId: FOCUS, home: { x: '0', y: '-3' }, state: 'ESTABLISHED_ACTIVE',
      // COSMOS E-2 Slice A (D-3 / D-4): the additive V2 fields, mapped as a closed pair and the caller's own origin.
      name: { text: 'مديري', source: 'GROUNDING_WORDING' }, origin: { sessionId: SESSION, sp: 1 } });
    expect(knowledge.threadReadingAppearances).toEqual([{ bindingId: 'binding-1', threadId: THREAD, readingId: READING, boundSp: 2, current: true }]);
    expect(knowledge.evidenceParticipations).toEqual([{ readingId: READING, materialId: MATERIAL, evidenceId: `memory:${MATERIAL}`, role: 'SUPPORTING' }]);
    expect(knowledge.materials[0].supersedesMaterialId).toBeNull();
    expect(knowledge.questions[0].gapId).toBe(GAP);
    expect(knowledge.questionAppearances[0]).toMatchObject({ gapId: GAP, readingId: READING, readingVersion: 3, appearedAtSp: 2 });
    expect(knowledge.confidences.map((c) => [c.id, c.resolution])).toEqual([['confidence-1', 'CURRENT'], ['confidence-0', 'SUPERSEDED']]);
    expect(knowledge.emergingFocuses[0].state).toBe('EMERGING_PREGEOGRAPHIC');
  });

  it('2. a Thread known only through the world baseline has no Session-local state here', () => {
    const knowledge = mapHistoricalProjectionRow(projectionRow({
      threads: [{ id: THREAD, establishmentPath: 'TE-02', establishedInSession: false, establishedSp: null, groundingEmergingFocusId: null, home: { x: '4', y: '4' }, sessionLifecycle: null, name: { text: null, source: 'NONE' }, origin: { sessionId: 'session-earlier', sp: 3 } }],
      emerging_focuses: [{ id: FOCUS, startedSp: 1, lastAttentionSp: null, promotedThreadId: null }],
    }));
    expect(knowledge.threads[0].state).toBe('ESTABLISHED_UNBOUND_IN_SESSION');
    expect(knowledge.threads[0].establishedSp).toBeNull();
  });

  it('2b. (Slice A) a name carries text exactly when it has a source; an origin is a positive Session Position, the establishing one here', () => {
    const base = (projectionRow().threads as Record<string, unknown>[])[0];
    expect(mapHistoricalProjectionRow(projectionRow({ threads: [{ ...base, name: { text: 'My manager', source: 'USER_ALIAS' } }] })).threads[0].name).toEqual({ text: 'My manager', source: 'USER_ALIAS' });
    expect(mapHistoricalProjectionRow(projectionRow({ threads: [{ ...base, name: { text: null, source: 'NONE' } }] })).threads[0].name).toEqual({ text: null, source: 'NONE' });
    rejects(projectionRow({ threads: [{ ...base, name: { text: null, source: 'USER_ALIAS' } }] }), 'HISTORICAL_PROJECTION_INCOHERENT', /text exactly when it has a source/u);
    rejects(projectionRow({ threads: [{ ...base, name: { text: 'x', source: 'NONE' } }] }), 'HISTORICAL_PROJECTION_INCOHERENT', /text exactly when it has a source/u);
    rejects(projectionRow({ threads: [{ ...base, name: { text: 'x', source: 'AI_TITLE' } }] }), 'HISTORICAL_PROJECTION_ROW_MALFORMED', /name.source/u);
    // INTEL-RECOVERY-01 (C1, 0210): QANDEEL's own name for a topic crosses as served; it is still a closed, coherent pair.
    expect(mapHistoricalProjectionRow(projectionRow({ threads: [{ ...base, name: { text: 'فكرة فتح الكافيه', source: 'QANDEEL_NAME' } }] })).threads[0].name)
      .toEqual({ text: 'فكرة فتح الكافيه', source: 'QANDEEL_NAME' });
    rejects(projectionRow({ threads: [{ ...base, name: { text: null, source: 'QANDEEL_NAME' } }] }), 'HISTORICAL_PROJECTION_INCOHERENT', /text exactly when it has a source/u);
    rejects(projectionRow({ threads: [{ ...base, origin: { sessionId: SESSION, sp: 2 } }] }), 'HISTORICAL_PROJECTION_INCOHERENT', /establishing Session Position/u);
    rejects(projectionRow({ threads: [{ ...base, origin: { sessionId: SESSION, sp: 0, extra: 1 } }] }), 'HISTORICAL_PROJECTION_ROW_MALFORMED', /unknown key extra/u);
  });

  it('2c. (ISR-01 B-2 / DEC-14, migration 0257) a topic kept after its founding conversation was deleted has no origin: null, never "established here"', () => {
    const kept = { id: THREAD, establishmentPath: 'TE-01', establishedInSession: false, establishedSp: null, groundingEmergingFocusId: null, home: { x: '4', y: '4' },
      sessionLifecycle: 'ACTIVE', name: { text: null, source: 'NONE' }, origin: null };
    const knowledge = mapHistoricalProjectionRow(projectionRow({ threads: [kept], emerging_focuses: [{ id: FOCUS, startedSp: 1, lastAttentionSp: null, promotedThreadId: null }] }));
    expect(knowledge.threads[0]).toMatchObject({ origin: null, establishedInSession: false, name: { text: null, source: 'NONE' } });
    const base = (projectionRow().threads as Record<string, unknown>[])[0];
    rejects(projectionRow({ threads: [{ ...base, origin: null }] }), 'HISTORICAL_PROJECTION_INCOHERENT', /has its origin here/u);
    rejects(projectionRow({ threads: [{ ...kept, establishedInSession: null }] }), 'HISTORICAL_PROJECTION_ROW_MALFORMED', /establishedInSession/u);
  });

  it('3. an unknown key, a missing family and a non-object are malformed transport, never knowledge', () => {
    rejects({ ...projectionRow(), extra: 1 }, 'HISTORICAL_PROJECTION_ROW_MALFORMED', /unknown key extra/u);
    const { confidences: _dropped, ...withoutConfidences } = projectionRow();
    rejects(withoutConfidences, 'HISTORICAL_PROJECTION_ROW_MALFORMED', /missing confidences/u);
    rejects(null, 'HISTORICAL_PROJECTION_ROW_MALFORMED', /must be an object/u);
    rejects(projectionRow({ threads: [{ ...(projectionRow().threads as Record<string, unknown>[])[0], label: 'manager' }] }), 'HISTORICAL_PROJECTION_ROW_MALFORMED', /unknown key label/u);
  });

  it('4. a Home coordinate is exact integer text, never a float', () => {
    rejects(projectionRow({ threads: [{ ...(projectionRow().threads as Record<string, unknown>[])[0], home: { x: 0, y: '-3' } }] }), 'HISTORICAL_PROJECTION_ROW_MALFORMED', /home\.x: must be exact integer text/u);
    rejects(projectionRow({ threads: [{ ...(projectionRow().threads as Record<string, unknown>[])[0], home: { x: '1.5', y: '-3' } }] }), 'HISTORICAL_PROJECTION_ROW_MALFORMED', /home\.x/u);
  });

  it('5. the header is coherent: TC <= LH, sealed means TC < LH, the revision names the same Live Head, Moments are exactly SP(1)..SP(TC)', () => {
    rejects(projectionRow({ tc: 4 }), 'HISTORICAL_PROJECTION_INCOHERENT', /TC beyond the Live Head/u);
    rejects(projectionRow({ sealed: false }), 'HISTORICAL_PROJECTION_INCOHERENT', /sealed means TC < LH/u);
    rejects(projectionRow({ revision: { liveHead: 4, sameSpEventSequence: '4', worldVersion: 12, pendingExpiries: 1 } }), 'HISTORICAL_PROJECTION_INCOHERENT', /different Live Head/u);
    rejects(projectionRow({ moments: (projectionRow().moments as unknown[]).slice(0, 1) }), 'HISTORICAL_PROJECTION_INCOHERENT', /not exactly SP\(1\) \.\. SP\(TC\)/u);
  });

  it('6. no family may name a Session Position beyond TC or an endpoint that is not known at TC', () => {
    rejects(projectionRow({ live_focus: { kind: 'THREAD', ref: THREAD, atSp: 3, reasonCode: null } }), 'HISTORICAL_PROJECTION_INCOHERENT', /effective beyond TC/u);
    rejects(projectionRow({ thread_reading_appearances: [{ bindingId: 'b', threadId: THREAD, hypothesisId: 'unknown-reading', boundSp: 2, current: true }] }), 'HISTORICAL_PROJECTION_INCOHERENT', /endpoint that is not known/u);
    rejects(projectionRow({ reading_relations: [{ a: READING, b: 'zzzz-unknown' }] }), 'HISTORICAL_PROJECTION_INCOHERENT', /endpoint that is not known/u);
    rejects(projectionRow({ evidence_participations: [{ hypothesisId: READING, evidenceId: 'memory:other', memoryId: MATERIAL, role: 'SUPPORTING' }] }), 'HISTORICAL_PROJECTION_INCOHERENT', /names another Material/u);
    rejects(projectionRow({ question_appearances: [{ ...(projectionRow().question_appearances as Record<string, unknown>[])[0], appearedAtSp: 3 }] }), 'HISTORICAL_PROJECTION_INCOHERENT', /appeared beyond TC/u);
    rejects(projectionRow({ emerging_focuses: [{ id: FOCUS, startedSp: 1, lastAttentionSp: 2, promotedThreadId: 'unknown-thread' }] }), 'HISTORICAL_PROJECTION_INCOHERENT', /promoted to a Thread that is not known/u);
  });

  it('7. Z66-04 is re-derived: PREVALID only beyond the then-current version, CURRENT only at it', () => {
    const base = (projectionRow().confidences as Record<string, unknown>[])[0];
    rejects(projectionRow({ confidences: [{ ...base, targetVersion: 4, resolution: 'CURRENT' }] }), 'HISTORICAL_PROJECTION_INCOHERENT', /not PREVALID/u);
    rejects(projectionRow({ confidences: [{ ...base, targetVersion: 2, resolution: 'PREVALID' }] }), 'HISTORICAL_PROJECTION_INCOHERENT', /PREVALID for a version already known/u);
    rejects(projectionRow({ confidences: [{ ...base, targetVersion: 2, resolution: 'CURRENT' }] }), 'HISTORICAL_PROJECTION_INCOHERENT', /CURRENT for a version other than/u);
    expect(mapHistoricalProjectionRow(projectionRow({ confidences: [{ ...base, targetVersion: 4, resolution: 'PREVALID' }] })).confidences[0].resolution).toBe('PREVALID');
  });

  it('8. R-C5 is re-derived: exactly the SP mapping carries a Session Position, and an expiry inside SP <= TC is never ACTIVE', () => {
    const material = (projectionRow().materials as Record<string, unknown>[])[0];
    rejects(projectionRow({ materials: [{ ...material, expiry: { mapping: 'PENDING', sp: 2 } }] }), 'HISTORICAL_PROJECTION_INCOHERENT', /exactly the SP mapping/u);
    rejects(projectionRow({ materials: [{ ...material, expiry: { mapping: 'SP', sp: 1 } }] }), 'HISTORICAL_PROJECTION_INCOHERENT', /expired inside a Session Position <= TC yet ACTIVE/u);
    expect(mapHistoricalProjectionRow(projectionRow({ materials: [{ ...material, statusAtTc: 'EXPIRED', expiry: { mapping: 'SP', sp: 1 } }] })).materials[0].statusAtTc).toBe('EXPIRED');
    expect(mapHistoricalProjectionRow(projectionRow({ materials: [{ ...material, expiry: { mapping: 'SP', sp: 3 } }] })).materials[0].statusAtTc).toBe('ACTIVE');
  });

  it('9. a Reading carries its creation step and no lineage beyond its then-current version', () => {
    const reading = (projectionRow().readings as Record<string, unknown>[])[0];
    rejects(projectionRow({ readings: [{ ...reading, lineage: [] }] }), 'HISTORICAL_PROJECTION_INCOHERENT', /creation step/u);
    rejects(projectionRow({ readings: [{ ...reading, versionAtTc: 2 }] }), 'HISTORICAL_PROJECTION_INCOHERENT', /lineage beyond the then-current version/u);
    // T-03C R2: subject groundings are their own family - anchored at their own
    // SP, naming a focus known at TC, never defaulted and never duplicated.
    expect(mapHistoricalProjectionRow(projectionRow()).readings[0].subjectGroundings).toEqual([{ emergingFocusId: FOCUS, groundedAtSp: 2 }]);
    expect(mapHistoricalProjectionRow(projectionRow({ readings: [{ ...reading, subjectGroundings: [] }] })).readings[0].subjectGroundings).toEqual([]);
    rejects(projectionRow({ readings: [{ ...reading, subjectGroundings: [{ emergingFocusId: FOCUS, groundedAtSp: 3 }] }] }), 'HISTORICAL_PROJECTION_INCOHERENT', /grounded beyond TC/u);
    rejects(projectionRow({ readings: [{ ...reading, subjectGroundings: [{ emergingFocusId: 'focus-unknown', groundedAtSp: 2 }] }] }), 'HISTORICAL_PROJECTION_INCOHERENT', /Emerging Focus that is not known at TC/u);
    rejects(projectionRow({ readings: [{ ...reading, subjectGroundings: [{ emergingFocusId: FOCUS, groundedAtSp: 1 }, { emergingFocusId: FOCUS, groundedAtSp: 2 }] }] }), 'HISTORICAL_PROJECTION_INCOHERENT', /subject grounding appears twice/u);
    const { subjectGroundings: _dropped, ...ungrounded } = reading;
    rejects(projectionRow({ readings: [ungrounded] }), 'HISTORICAL_PROJECTION_ROW_MALFORMED', /readings\[0\]/u);
    rejects(projectionRow({ readings: [{ ...reading, subjectGroundings: [{ emergingFocusId: FOCUS, groundedAtSp: 2, threadId: 'x' }] }] }), 'HISTORICAL_PROJECTION_ROW_MALFORMED', /subjectGroundings\[0\]/u);
  });
});

describe('S7-01: the analytical families of one Replay moment are mapped by the same checks', () => {
  const familiesOf = (row: Record<string, unknown>): Record<string, unknown> => {
    const { session_id: _s, live_head: _l, tc: _t, sealed: _x, revision: _r, moments: _m, ...families } = row;
    // 0169 reads the frozen V1 projection: its Threads carry no `name` / `origin` (those are the Personal V2 row's only).
    const threads = (families.threads as Record<string, unknown>[]).map(({ name: _n, origin: _o, ...thread }) => thread);
    // ... and its Readings carry no `evidenceChange` (COSMOS E-2 0200 gates V2 only).
    const readings = (families.readings as Record<string, unknown>[]).map(({ evidenceChange: _c, ...reading }) => reading);
    return { ...families, threads, readings, materials: (families.materials as Record<string, unknown>[]).map(({ expiry: _e, ...material }) => material) };
  };

  it('maps exactly the canonical families, without the header, the Moments or a Material expiry', () => {
    const { sessionId: _s, liveHead: _l, tc: _t, sealed: _x, revision: _r, moments: _m, materials, ...canonical } = mapHistoricalProjectionRow(projectionRow());
    const families = mapHistoricalAnalyticalFamilies(familiesOf(projectionRow()), 2);
    // Identical to the canonical families except that a V1 Thread is not named and names no Session, and a V1 Reading
    // carries no served reliance (0200 is V2's).
    const threads = canonical.threads.map((thread) => ({ ...thread, name: { text: null, source: 'NONE' }, origin: null }));
    const readings = canonical.readings.map((reading) => ({ ...reading, evidenceChange: null }));
    expect(families).toEqual({ ...canonical, threads, readings, materials: materials.map(({ expiry: _e, ...material }) => material) });
    expect(JSON.stringify(families)).not.toMatch(/expiry|committedText|liveHead|sessionId|GROUNDING_WORDING/u);
  });

  // PR #402 CI (COSMOS E-2 Slice A had made this path require V2's keys): a Replay analysis is V1 exactly. A Thread that
  // carries a name or an origin — a Session identity — is refused, never passed on.
  it('refuses a Replay Thread that carries a V2 name or origin', () => {
    const v1 = familiesOf(projectionRow());
    const [thread] = v1.threads as Record<string, unknown>[];
    expect(() => mapHistoricalAnalyticalFamilies({ ...v1, threads: [{ ...thread, origin: { sessionId: 'x', sp: 1 } }] }, 2)).toThrow(/unknown key origin/u);
    expect(() => mapHistoricalAnalyticalFamilies({ ...v1, threads: [{ ...thread, name: { text: 'n', source: 'USER_ALIAS' } }] }, 2)).toThrow(/unknown key name/u);
    const [reading] = v1.readings as Record<string, unknown>[];
    expect(() => mapHistoricalAnalyticalFamilies({ ...v1, readings: [{ ...reading, evidenceChange: 'NONE' }] }, 2)).toThrow(/unknown key evidenceChange/u);
  });

  // COSMOS E-2 (migration 0200; PG-02 / INTEL-TM-01): a Reading's own words cross exactly when QANDEEL may rely on it.
  describe('the served reliance of a Reading (0200)', () => {
    const [reading] = projectionRow().readings as Record<string, unknown>[];
    const [confidence] = projectionRow().confidences as Record<string, unknown>[];
    const withheld = (kind: string, extra: Record<string, unknown> = {}) =>
      ({ ...reading, statement: null, assumptions: [], disconfirmingConditions: [], evidenceChange: kind, ...extra });
    const rowWith = (entry: Record<string, unknown>, confidences = projectionRow().confidences) => projectionRow({ readings: [entry], confidences });

    it('a relied-on Reading carries its statement and NONE', () => {
      const [mapped] = mapHistoricalProjectionRow(projectionRow()).readings;
      expect(mapped).toMatchObject({ statement: 'the manager avoids direct feedback', disconfirmingConditions: ['direct feedback observed'], evidenceChange: 'NONE' });
    });

    it.each(['REVIEW_PENDING', 'NO_REMAINING_SUPPORT'])('a %s Reading crosses with no words of its own, and keeps its identity and history', (kind) => {
      const confidences = (projectionRow().confidences as Record<string, unknown>[]).map((entry) => ({ ...entry, assumptions: [] }));
      const [mapped] = mapHistoricalProjectionRow(rowWith(withheld(kind), confidences)).readings;
      expect(mapped).toMatchObject({ id: READING, statement: null, assumptions: [], disconfirmingConditions: [], evidenceChange: kind, statusAtTc: 'ACTIVE', versionAtTc: 3 });
      expect(mapped.lineage).toHaveLength(3);
      expect(JSON.stringify(mapHistoricalProjectionRow(rowWith(withheld(kind), confidences)).readings)).not.toMatch(/the manager avoids direct feedback|direct feedback observed/u);
    });

    it('refuses a withheld Reading that carries any word of its own, never repairing it', () => {
      for (const extra of [{ statement: 'the manager avoids direct feedback' }, { assumptions: ['a'] }, { disconfirmingConditions: ['b'] }]) {
        expect(() => mapHistoricalProjectionRow(rowWith(withheld('REVIEW_PENDING', extra)))).toThrow(/a withheld Reading carries words of its own/u);
      }
    });

    it('refuses a relied-on Reading without a statement, a missing or unknown reliance, and a Confidence of a withheld Reading that carries assumptions', () => {
      expect(() => mapHistoricalProjectionRow(rowWith({ ...reading, statement: null }))).toThrow(HistoricalProjectionIntegrityError);
      const { evidenceChange: _c, ...noReliance } = reading;
      expect(() => mapHistoricalProjectionRow(rowWith(noReliance))).toThrow(/missing evidenceChange/u);
      expect(() => mapHistoricalProjectionRow(rowWith({ ...reading, evidenceChange: 'CLEAR' }))).toThrow(HistoricalProjectionIntegrityError);
      expect(() => mapHistoricalProjectionRow(rowWith({ ...reading, evidenceChange: null }))).toThrow(HistoricalProjectionIntegrityError);
      expect(() => mapHistoricalProjectionRow(rowWith(withheld('NO_REMAINING_SUPPORT'), [{ ...confidence, assumptions: ['the team is small'] }])))
        .toThrow(/the Confidence of a withheld Reading carries its assumptions/u);
    });
  });

  it('fails closed on a header, a Material expiry, a missing family, a coherence defect or a TC that is not a Session Position', () => {
    expect(() => mapHistoricalAnalyticalFamilies({ ...familiesOf(projectionRow()), tc: 2 }, 2)).toThrow(/unknown key tc/u);
    expect(() => mapHistoricalAnalyticalFamilies({ ...familiesOf(projectionRow()), materials: projectionRow().materials }, 2)).toThrow(/unknown key expiry/u);
    const { gaps: _gaps, ...withoutGaps } = familiesOf(projectionRow());
    expect(() => mapHistoricalAnalyticalFamilies(withoutGaps, 2)).toThrow(/missing gaps/u);
    expect(() => mapHistoricalAnalyticalFamilies(familiesOf(projectionRow()), 1)).toThrow(HistoricalProjectionIntegrityError);
    expect(() => mapHistoricalAnalyticalFamilies(familiesOf(projectionRow()), 0)).toThrow(/TC is a Session Position/u);
  });
});
