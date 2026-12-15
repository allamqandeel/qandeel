// T-03C - the strict mapping of the database's Layer-A row into `K(TC)`.
//
// A projection row is produced by a SECURITY DEFINER function the caller
// cannot influence, but it still crosses a transport: every field is checked
// against its exact shape and its coherence with the header before it can
// become knowledge. A missing family, an unknown key, an SP beyond TC, a
// relation whose endpoint is not a known Reading, a Moment gap - each is a
// transport / integrity failure that fails closed. Nothing here is inferred,
// defaulted, repaired or ranked.

import type {
  ConfidenceResolutionAtTc,
  DisclosedConfidence,
  DisclosedEmergingFocus,
  DisclosedEvidenceParticipation,
  DisclosedGap,
  DisclosedHistoricalEvidence,
  DisclosedLiveFocusAtTc,
  DisclosedMaterial,
  DisclosedMoment,
  DisclosedQuestion,
  DisclosedQuestionAppearance,
  DisclosedReading,
  DisclosedReadingLineageStep,
  DisclosedReadingRelation,
  DisclosedSubjectGrounding,
  DisclosedThread,
  DisclosedThreadName,
  DisclosedThreadOrigin,
  DisclosedThreadReadingAppearance,
  DisclosedThreadRelation,
  HistoricalExpiryMapping,
  LiveFocusWireValue,
  ReadingLineageStepKind,
  ThreadRelationKind,
  ThreadStateAtTc,
  CurrentPersonalThread,
  CurrentPersonalWorld,
  TopicConversation,
  TopicConversationsPage,
} from '@qandeel/runtime';
import { HistoricalProjectionIntegrityError, type HistoricalKnowledge } from './historical-projection.types';

/**
 * S7-01: the analytical families of `K(TC)` - everything except the header (Session, Live Head, TC, seal, revision)
 * and the Moments - with the Material shape as a parameter. The canonical projection maps every family with its
 * expiry; a Replay moment's frozen analysis carries the same families without `materials[].expiry`.
 */
export type HistoricalAnalyticalFamilies<M = DisclosedMaterial> =
  Omit<HistoricalKnowledge, 'sessionId' | 'liveHead' | 'tc' | 'sealed' | 'revision' | 'moments' | 'materials'> & { readonly materials: readonly M[] };
/** A Material known at TC without its wall-clock expiry mapping. */
export type DisclosedMaterialAtTc = Omit<DisclosedMaterial, 'expiry'>;

type Row = Record<string, unknown>;

const fail = (detail: string): never => { throw new HistoricalProjectionIntegrityError('HISTORICAL_PROJECTION_ROW_MALFORMED', detail); };
const incoherent = (detail: string): never => { throw new HistoricalProjectionIntegrityError('HISTORICAL_PROJECTION_INCOHERENT', detail); };

function isRecord(value: unknown): value is Row {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const proto: unknown = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}
function record(value: unknown, path: string, keys: readonly string[]): Row {
  if (!isRecord(value)) return fail(`${path}: must be an object`);
  for (const key of keys) if (!Object.prototype.hasOwnProperty.call(value, key)) return fail(`${path}: missing ${key}`);
  for (const key of Object.keys(value)) if (!keys.includes(key)) return fail(`${path}: unknown key ${key}`);
  return value;
}
function list(value: unknown, path: string): readonly unknown[] {
  return Array.isArray(value) ? value : fail(`${path}: must be an array`);
}
function text(value: unknown, path: string): string {
  return typeof value === 'string' && value.length > 0 ? value : fail(`${path}: must be a non-empty string`);
}
function textOrNull(value: unknown, path: string): string | null {
  return value === null ? null : text(value, path);
}
function integer(value: unknown, path: string): number {
  return typeof value === 'number' && Number.isSafeInteger(value) ? value : fail(`${path}: must be a safe integer`);
}
function integerOrNull(value: unknown, path: string): number | null {
  return value === null ? null : integer(value, path);
}
function sessionPosition(value: unknown, path: string): number {
  const sp = integer(value, path);
  return sp >= 1 ? sp : fail(`${path}: a Session Position is >= 1`);
}
function sessionPositionOrNull(value: unknown, path: string): number | null {
  return value === null ? null : sessionPosition(value, path);
}
function boolean(value: unknown, path: string): boolean {
  return typeof value === 'boolean' ? value : fail(`${path}: must be a boolean`);
}
function finiteOrNull(value: unknown, path: string): number | null {
  if (value === null) return null;
  return typeof value === 'number' && Number.isFinite(value) ? value : fail(`${path}: must be a finite number`);
}
function texts(value: unknown, path: string): readonly string[] {
  return list(value, path).map((entry, index) => text(entry, `${path}[${index}]`));
}
function oneOf<T extends string>(value: unknown, path: string, allowed: readonly T[]): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : fail(`${path}: must be one of ${allowed.join(', ')}`);
}
/** Exact integer text: a Home coordinate never passes through a float. */
function integerText(value: unknown, path: string): string {
  return typeof value === 'string' && /^-?[0-9]{1,20}$/u.test(value) ? value : fail(`${path}: must be exact integer text`);
}

const MOMENT_KEYS = ['id', 'sp', 'sourceRole', 'sourceTurnId', 'ordinalWithinTurn', 'committedText', 'spanStart', 'spanEnd'] as const;
const FOCUS_KEYS = ['id', 'startedSp', 'lastAttentionSp', 'promotedThreadId'] as const;
const LIVE_FOCUS_KEYS = ['kind', 'ref', 'atSp', 'reasonCode'] as const;
// COSMOS E-2 Slice A (D-3 / D-4): V2 adds `name` and `origin` per Thread; everything else is V1's.
const THREAD_KEYS = ['id', 'establishmentPath', 'establishedInSession', 'establishedSp', 'groundingEmergingFocusId', 'home', 'sessionLifecycle', 'name', 'origin'] as const;
// The frozen V1 Thread (0072): what `get_session_historical_projection_v1` returns, and so what a Replay moment's analysis
// carries (0169 reads V1, never V2). PR #402 CI: requiring V2's keys here refused every real Replay analysis.
const THREAD_KEYS_V1 = ['id', 'establishmentPath', 'establishedInSession', 'establishedSp', 'groundingEmergingFocusId', 'home', 'sessionLifecycle'] as const;
/** A V1 Thread has no name and no origin: it is NOT named (never a fabricated name) and names no Session. */
const NO_THREAD_NAME: DisclosedThreadName = Object.freeze({ text: null, source: 'NONE' });
type ThreadVersion = 'V1' | 'V2';
type ReadingVersion = ThreadVersion | 'V4';
const THREAD_NAME_KEYS = ['text', 'source'] as const;
const THREAD_ORIGIN_KEYS = ['sessionId', 'sp'] as const;
// INTEL-RECOVERY-01 (C1, 0210): QANDEEL's own name for a topic joins the closed set, between the alias and the wording.
const THREAD_NAME_SOURCES = ['USER_ALIAS', 'QANDEEL_NAME', 'GROUNDING_WORDING', 'NONE'] as const;
const THREAD_APPEARANCE_KEYS = ['bindingId', 'threadId', 'hypothesisId', 'boundSp', 'current'] as const;
// The frozen V1 Reading (0072): what a Replay moment's analysis carries (0169 reads V1).
const READING_KEYS_V1 = ['id', 'statement', 'type', 'domain', 'scope', 'origin', 'assumptions', 'disconfirmingConditions', 'statusAtTc', 'versionAtTc', 'lineage', 'subjectGroundings'] as const;
// COSMOS E-2 (migration 0200; PG-02 / INTEL-TM-01): V2 adds each Reading's served reliance; a withheld Reading's own
// words are withheld by the server, and anything else is refused here, never repaired.
const READING_KEYS = [...READING_KEYS_V1, 'evidenceChange'] as const;
const READING_EVIDENCE_CHANGES = ['NONE', 'REVIEW_PENDING', 'NO_REMAINING_SUPPORT'] as const;
// SEMANTIC-ZOOM-RICHNESS-01 (0212, controlled amendment H-1 / H-2): a Replay moment's Reading (the moment read v4) carries
// the server's five answers - V1's keys plus three; the words are present exactly when H-2 allows them.
const READING_KEYS_V4 = [...READING_KEYS_V1, 'relianceAtTc', 'evidenceRecordAtTc', 'presentRestriction'] as const;
const RELIANCES_AT_TC = ['RELIED', 'NOT_RELIED_REVIEW_PENDING', 'NOT_RELIED_NO_REMAINING_SUPPORT', 'UNKNOWN'] as const;
const EVIDENCE_RECORDS_AT_TC = ['RECORDED', 'NONE_EXISTED', 'UNAVAILABLE_PRE_GATE', 'UNAVAILABLE_UNPOSITIONED'] as const;
const PRESENT_RESTRICTIONS = ['NONE', 'SUPPORT_WITHDRAWN_BY_YOU'] as const;
const LINEAGE_KEYS = ['kind', 'fromStatus', 'toStatus', 'fromVersion', 'toVersion'] as const;
const SUBJECT_GROUNDING_KEYS = ['emergingFocusId', 'groundedAtSp'] as const;
const RELATION_KEYS = ['a', 'b'] as const;
const PARTICIPATION_KEYS = ['hypothesisId', 'evidenceId', 'memoryId', 'role'] as const;
const MATERIAL_KEYS = ['id', 'type', 'content', 'source', 'confidence', 'importance', 'version', 'supersedesMemoryId', 'supersededByMemoryId', 'statusAtTc', 'expiry'] as const;
const EXPIRY_KEYS = ['mapping', 'sp'] as const;
const GAP_KEYS = ['id', 'informationNeeded', 'whyItMatters', 'userAnswerability', 'preferredQuestionType', 'readingIds', 'statusAtTc', 'openEpochAtTc', 'closureReasonAtTc'] as const;
const QUESTION_KEYS = ['id', 'informationGapId', 'questionText', 'questionType', 'answerFormat', 'informationNeeded', 'targetReadingIds'] as const;
const QUESTION_APPEARANCE_KEYS = ['bindingId', 'informationGapId', 'gapOpenEpoch', 'hypothesisId', 'hypothesisVersion', 'questionType', 'sourceTurnId', 'assistantTurnId', 'appearedAtSp'] as const;
const CONFIDENCE_KEYS = ['id', 'targetReadingId', 'targetVersion', 'missingInformationCodes', 'supportingEvidenceIds', 'contradictingEvidenceIds', 'assumptions', 'alternativeReadingIds', 'resolution'] as const;
const REVISION_KEYS = ['liveHead', 'sameSpEventSequence', 'worldVersion', 'pendingExpiries'] as const;
const FAMILY_KEYS = ['emerging_focuses', 'live_focus', 'threads', 'thread_reading_appearances', 'readings', 'reading_relations', 'evidence_participations',
  'materials', 'gaps', 'questions', 'question_appearances', 'confidences'] as const;
const MATERIAL_AT_TC_KEYS = MATERIAL_KEYS.filter((key) => key !== 'expiry');
const ROW_KEYS = ['session_id', 'live_head', 'tc', 'sealed', 'revision', 'moments', 'emerging_focuses', 'live_focus', 'threads', 'thread_reading_appearances', 'readings',
  'reading_relations', 'evidence_participations', 'materials', 'gaps', 'questions', 'question_appearances', 'confidences'] as const;
const LINEAGE_KINDS: readonly ReadingLineageStepKind[] = ['LEGACY_BASELINE', 'CREATED', 'STATUS_TRANSITION', 'VERSION_ADVANCED'];
const EXPIRY_MAPPINGS: readonly HistoricalExpiryMapping[] = ['NO_EXPIRY', 'PRE_FIRST_SP', 'SP', 'PENDING', 'NOT_IN_SESSION'];
const RESOLUTIONS: readonly ConfidenceResolutionAtTc[] = ['CURRENT', 'SUPERSEDED', 'PREVALID'];

function mapLiveFocus(raw: unknown, tc: number): DisclosedLiveFocusAtTc {
  const row = record(raw, 'live_focus', LIVE_FOCUS_KEYS);
  const kind = oneOf(row.kind, 'live_focus.kind', ['NONE', 'EMERGING', 'THREAD'] as const);
  const ref = textOrNull(row.ref, 'live_focus.ref');
  const atSp = sessionPositionOrNull(row.atSp, 'live_focus.atSp');
  if ((kind === 'NONE') !== (ref === null)) return incoherent('live_focus: NONE carries no reference, EMERGING / THREAD always do');
  if (kind !== 'NONE' && atSp === null) return incoherent('live_focus: a non-NONE Live Focus became effective at a Session Position');
  if (atSp !== null && atSp > tc) return incoherent('live_focus: effective beyond TC');
  const value: LiveFocusWireValue = kind === 'NONE' ? { kind } : kind === 'EMERGING' ? { kind, emergingFocusId: ref as string } : { kind, threadId: ref as string };
  return { value, atSp };
}

function mapThreadState(raw: unknown): ThreadStateAtTc {
  if (raw === null) return 'ESTABLISHED_UNBOUND_IN_SESSION';
  switch (oneOf(raw, 'threads[].sessionLifecycle', ['ACTIVE', 'DORMANT', 'REOPENED'] as const)) {
    case 'ACTIVE': return 'ESTABLISHED_ACTIVE';
    case 'DORMANT': return 'ESTABLISHED_DORMANT';
    default: return 'ESTABLISHED_REOPENED';
  }
}

function mapThread(raw: unknown, index: number, tc: number, version: ThreadVersion): DisclosedThread {
  const path = `threads[${index}]`;
  const row = record(raw, path, version === 'V2' ? THREAD_KEYS : THREAD_KEYS_V1);
  const home = record(row.home, `${path}.home`, ['x', 'y']);
  const establishedInSession = boolean(row.establishedInSession, `${path}.establishedInSession`);
  const establishedSp = sessionPositionOrNull(row.establishedSp, `${path}.establishedSp`);
  if (establishedInSession !== (establishedSp !== null)) return incoherent(`${path}: an establishing Session Position exists exactly for a Thread established in this Session`);
  if (establishedSp !== null && establishedSp > tc) return incoherent(`${path}: established beyond TC`);
  return {
    id: text(row.id, `${path}.id`),
    establishmentPath: text(row.establishmentPath, `${path}.establishmentPath`),
    establishedInSession,
    establishedSp,
    groundingEmergingFocusId: textOrNull(row.groundingEmergingFocusId, `${path}.groundingEmergingFocusId`),
    home: { x: integerText(home.x, `${path}.home.x`), y: integerText(home.y, `${path}.home.y`) },
    state: mapThreadState(row.sessionLifecycle),
    name: version === 'V2' ? mapThreadName(row.name, `${path}.name`) : NO_THREAD_NAME,
    origin: version === 'V2' ? mapThreadOrigin(row.origin, `${path}.origin`, establishedInSession, establishedSp) : null,
  };
}

/** The name is a closed pair: text exactly when the source is not NONE. */
function mapThreadName(raw: unknown, path: string): DisclosedThreadName {
  const row = record(raw, path, THREAD_NAME_KEYS);
  const source = oneOf(row.source, `${path}.source`, THREAD_NAME_SOURCES);
  const text = textOrNull(row.text, `${path}.text`);
  if ((source === 'NONE') !== (text === null)) return incoherent(`${path}: a name carries text exactly when it has a source`);
  return { text, source };
}

/**
 * The origin names the caller's own Session; for a Thread established here it is THIS Session at the establishing SP.
 * ISR-01 Final Corrective Round (B-2 / DEC-14, migration 0257): a topic kept after its founding conversation was deleted has
 * no origin - JSON null, never a fabricated one - and so can never be "established here".
 */
function mapThreadOrigin(raw: unknown, path: string, establishedInSession: boolean, establishedSp: number | null): DisclosedThreadOrigin | null {
  if (raw === null) {
    if (establishedInSession) return incoherent(`${path}: a Thread established here has its origin here`);
    return null;
  }
  const row = record(raw, path, THREAD_ORIGIN_KEYS);
  const sp = integer(row.sp, `${path}.sp`);
  if (sp < 1) return incoherent(`${path}.sp: a Session Position is at least 1`);
  if (establishedInSession && sp !== establishedSp) return incoherent(`${path}: a Thread established here originates at its establishing Session Position`);
  return { sessionId: text(row.sessionId, `${path}.sessionId`), sp };
}

function mapHistoricalEvidence(row: Row, path: string): DisclosedHistoricalEvidence {
  const evidence = {
    relianceAtTc: oneOf(row.relianceAtTc, `${path}.relianceAtTc`, RELIANCES_AT_TC),
    evidenceRecordAtTc: oneOf(row.evidenceRecordAtTc, `${path}.evidenceRecordAtTc`, EVIDENCE_RECORDS_AT_TC),
    presentRestriction: oneOf(row.presentRestriction, `${path}.presentRestriction`, PRESENT_RESTRICTIONS),
  };
  const unavailable = evidence.evidenceRecordAtTc === 'UNAVAILABLE_PRE_GATE' || evidence.evidenceRecordAtTc === 'UNAVAILABLE_UNPOSITIONED';
  if ((evidence.relianceAtTc === 'UNKNOWN') !== unavailable) return incoherent(`${path}: reliance is unknown exactly when the record is unavailable`);
  if (evidence.evidenceRecordAtTc === 'NONE_EXISTED' && evidence.relianceAtTc !== 'RELIED') return incoherent(`${path}: with no evidence nothing withholds reliance`);
  return evidence;
}

function mapReading(raw: unknown, index: number, tc: number, emergingFocusIds: ReadonlySet<string>, version: ReadingVersion): DisclosedReading {
  const path = `readings[${index}]`;
  const row = record(raw, path, version === 'V2' ? READING_KEYS : version === 'V4' ? READING_KEYS_V4 : READING_KEYS_V1);
  const evidenceChange = version === 'V2' ? oneOf(row.evidenceChange, `${path}.evidenceChange`, READING_EVIDENCE_CHANGES) : null;
  const historicalEvidence = version === 'V4' ? mapHistoricalEvidence(row, path) : undefined;
  const withheld = (evidenceChange !== null && evidenceChange !== 'NONE')
    || (historicalEvidence !== undefined
      && (!(historicalEvidence.relianceAtTc === 'RELIED' || historicalEvidence.relianceAtTc === 'UNKNOWN') || historicalEvidence.presentRestriction !== 'NONE'));
  const assumptions = texts(row.assumptions, `${path}.assumptions`);
  const disconfirmingConditions = texts(row.disconfirmingConditions, `${path}.disconfirmingConditions`);
  if (withheld && (row.statement !== null || assumptions.length > 0 || disconfirmingConditions.length > 0)) {
    return fail(`${path}: a withheld Reading carries words of its own`);
  }
  const statement = withheld ? null : text(row.statement, `${path}.statement`);
  // T-03C R2: the canonical subject groundings known at TC - each anchored at
  // its own Session Position and naming an Emerging Focus this Session knows
  // at TC. Never inferred here from statement, scope, Evidence or appearance.
  const subjectGroundings: DisclosedSubjectGrounding[] = list(row.subjectGroundings, `${path}.subjectGroundings`).map((entry, groundingIndex) => {
    const groundingPath = `${path}.subjectGroundings[${groundingIndex}]`;
    const grounding = record(entry, groundingPath, SUBJECT_GROUNDING_KEYS);
    const groundedAtSp = sessionPosition(grounding.groundedAtSp, `${groundingPath}.groundedAtSp`);
    const emergingFocusId = text(grounding.emergingFocusId, `${groundingPath}.emergingFocusId`);
    if (groundedAtSp > tc) return incoherent(`${groundingPath}: grounded beyond TC`);
    if (!emergingFocusIds.has(emergingFocusId)) return incoherent(`${groundingPath}: an Emerging Focus that is not known at TC`);
    return { emergingFocusId, groundedAtSp };
  });
  if (new Set(subjectGroundings.map((grounding) => grounding.emergingFocusId)).size !== subjectGroundings.length) return incoherent(`${path}: a subject grounding appears twice`);
  const lineage: DisclosedReadingLineageStep[] = list(row.lineage, `${path}.lineage`).map((step, stepIndex) => {
    const stepPath = `${path}.lineage[${stepIndex}]`;
    const entry = record(step, stepPath, LINEAGE_KEYS);
    return {
      kind: oneOf(entry.kind, `${stepPath}.kind`, LINEAGE_KINDS),
      fromStatus: textOrNull(entry.fromStatus, `${stepPath}.fromStatus`),
      toStatus: text(entry.toStatus, `${stepPath}.toStatus`),
      fromVersion: integerOrNull(entry.fromVersion, `${stepPath}.fromVersion`),
      toVersion: integer(entry.toVersion, `${stepPath}.toVersion`),
    };
  });
  if (lineage.length === 0) return incoherent(`${path}: a known Reading carries its creation step`);
  const versionAtTc = integer(row.versionAtTc, `${path}.versionAtTc`);
  if (versionAtTc < 1 || lineage.some((step) => step.toVersion > versionAtTc)) return incoherent(`${path}: lineage beyond the then-current version`);
  return {
    id: text(row.id, `${path}.id`),
    statement,
    type: text(row.type, `${path}.type`),
    domain: text(row.domain, `${path}.domain`),
    scope: text(row.scope, `${path}.scope`),
    origin: text(row.origin, `${path}.origin`),
    assumptions,
    disconfirmingConditions,
    statusAtTc: text(row.statusAtTc, `${path}.statusAtTc`),
    versionAtTc,
    lineage,
    subjectGroundings,
    evidenceChange,
    ...(historicalEvidence === undefined ? {} : { historicalEvidence }),
  };
}

function mapMaterialFields(row: Row, path: string): DisclosedMaterialAtTc {
  return {
    id: text(row.id, `${path}.id`),
    type: text(row.type, `${path}.type`),
    content: text(row.content, `${path}.content`),
    source: text(row.source, `${path}.source`),
    confidence: finiteOrNull(row.confidence, `${path}.confidence`),
    importance: finiteOrNull(row.importance, `${path}.importance`),
    version: integer(row.version, `${path}.version`),
    supersedesMaterialId: textOrNull(row.supersedesMemoryId, `${path}.supersedesMemoryId`),
    supersededByMaterialId: textOrNull(row.supersededByMemoryId, `${path}.supersededByMemoryId`),
    statusAtTc: text(row.statusAtTc, `${path}.statusAtTc`),
  };
}

function mapMaterial(raw: unknown, index: number, tc: number): DisclosedMaterial {
  const path = `materials[${index}]`;
  const row = record(raw, path, MATERIAL_KEYS);
  const expiry = record(row.expiry, `${path}.expiry`, EXPIRY_KEYS);
  const mapping = oneOf(expiry.mapping, `${path}.expiry.mapping`, EXPIRY_MAPPINGS);
  const sp = sessionPositionOrNull(expiry.sp, `${path}.expiry.sp`);
  if ((mapping === 'SP') !== (sp !== null)) return incoherent(`${path}.expiry: exactly the SP mapping carries a Session Position`);
  const material = mapMaterialFields(row, path);
  if (mapping === 'SP' && sp !== null && sp <= tc && material.statusAtTc === 'ACTIVE') return incoherent(`${path}: expired inside a Session Position <= TC yet ACTIVE`);
  return { ...material, expiry: { mapping, sp } };
}

function mapMaterialAtTc(raw: unknown, index: number): DisclosedMaterialAtTc {
  const path = `materials[${index}]`;
  return mapMaterialFields(record(raw, path, MATERIAL_AT_TC_KEYS), path);
}

/** Maps one projection row into `K(TC)`; throws `HistoricalProjectionIntegrityError` on any shape or coherence defect. */
export function mapHistoricalProjectionRow(raw: unknown): HistoricalKnowledge {
  const row = record(raw, 'projection', ROW_KEYS);
  const sessionId = text(row.session_id, 'projection.session_id');
  const liveHead = sessionPosition(row.live_head, 'projection.live_head');
  const tc = sessionPosition(row.tc, 'projection.tc');
  const sealed = boolean(row.sealed, 'projection.sealed');
  if (tc > liveHead) return incoherent('projection: TC beyond the Live Head');
  if (sealed !== tc < liveHead) return incoherent('projection: sealed means TC < LH');
  const revisionRow = record(row.revision, 'projection.revision', REVISION_KEYS);
  const revision = {
    liveHead: sessionPosition(revisionRow.liveHead, 'projection.revision.liveHead'),
    worldVersion: integer(revisionRow.worldVersion, 'projection.revision.worldVersion'),
    pendingExpiries: integer(revisionRow.pendingExpiries, 'projection.revision.pendingExpiries'),
  };
  if (revision.liveHead !== liveHead) return incoherent('projection.revision: a different Live Head than the header');

  const moments: DisclosedMoment[] = list(row.moments, 'moments').map((entry, index) => {
    const path = `moments[${index}]`;
    const moment = record(entry, path, MOMENT_KEYS);
    const spanStart = integer(moment.spanStart, `${path}.spanStart`);
    const spanEnd = integer(moment.spanEnd, `${path}.spanEnd`);
    if (spanStart < 0 || spanEnd <= spanStart) return incoherent(`${path}: an empty or negative span`);
    return {
      id: text(moment.id, `${path}.id`),
      sp: sessionPosition(moment.sp, `${path}.sp`),
      sourceRole: oneOf(moment.sourceRole, `${path}.sourceRole`, ['USER', 'ASSISTANT'] as const),
      sourceTurnId: text(moment.sourceTurnId, `${path}.sourceTurnId`),
      ordinalWithinTurn: integer(moment.ordinalWithinTurn, `${path}.ordinalWithinTurn`),
      committedText: text(moment.committedText, `${path}.committedText`),
      spanStart,
      spanEnd,
    };
  });
  // Every Session Position <= TC is exactly one committed Moment: gapless, in order.
  if (moments.length !== tc || moments.some((moment, index) => moment.sp !== index + 1)) return incoherent('moments: not exactly SP(1) .. SP(TC) in order');

  return { sessionId, liveHead, tc, sealed, revision, moments, ...mapFamilies(row, tc, mapMaterial, 'V2') };
}

/**
 * S7-01: maps the analytical families of ONE Replay moment's frozen `K(TC)` (no header, no Moments, no Material
 * expiry) under exactly the checks of the canonical projection; throws `HistoricalProjectionIntegrityError` on any
 * shape or coherence defect. It adds no second projection: the families come from the same canonical function.
 */
export function mapHistoricalAnalyticalFamilies(raw: unknown, tc: number, readingVersion: 'V1' | 'V4' = 'V1'): HistoricalAnalyticalFamilies<DisclosedMaterialAtTc> {
  if (!Number.isSafeInteger(tc) || tc < 1) return fail('analysis: TC is a Session Position >= 1');
  return mapFamilies(record(raw, 'analysis', FAMILY_KEYS), tc, mapMaterialAtTc, 'V1', readingVersion);
}

function mapFamilies<M extends DisclosedMaterialAtTc>(row: Row, tc: number, mapMaterialOf: (raw: unknown, index: number, tc: number) => M, threadVersion: ThreadVersion,
  readingVersion: ReadingVersion = threadVersion): HistoricalAnalyticalFamilies<M> {

  const emergingFocuses: DisclosedEmergingFocus[] = list(row.emerging_focuses, 'emerging_focuses').map((entry, index) => {
    const path = `emerging_focuses[${index}]`;
    const focus = record(entry, path, FOCUS_KEYS);
    const startedSp = sessionPosition(focus.startedSp, `${path}.startedSp`);
    const lastAttentionSp = sessionPositionOrNull(focus.lastAttentionSp, `${path}.lastAttentionSp`);
    if (startedSp > tc || (lastAttentionSp !== null && (lastAttentionSp > tc || lastAttentionSp < startedSp))) return incoherent(`${path}: attention outside [startedSp, TC]`);
    return { id: text(focus.id, `${path}.id`), startedSp, lastAttentionSp, promotedThreadId: textOrNull(focus.promotedThreadId, `${path}.promotedThreadId`), state: 'EMERGING_PREGEOGRAPHIC' };
  });

  const liveFocus = mapLiveFocus(row.live_focus, tc);
  const threads = list(row.threads, 'threads').map((entry, index) => mapThread(entry, index, tc, threadVersion));
  const threadIds = new Set(threads.map((thread) => thread.id));
  if (threadIds.size !== threads.length) return incoherent('threads: a Thread appears twice');
  for (const focus of emergingFocuses) {
    if (focus.promotedThreadId !== null && !threadIds.has(focus.promotedThreadId)) return incoherent('emerging_focuses: promoted to a Thread that is not known at TC');
  }
  if (liveFocus.value.kind === 'THREAD' && !threadIds.has(liveFocus.value.threadId)) return incoherent('live_focus: a Thread that is not known at TC');
  if (liveFocus.value.kind === 'EMERGING' && !emergingFocuses.some((focus) => focus.id === (liveFocus.value as { emergingFocusId: string }).emergingFocusId)) {
    return incoherent('live_focus: an Emerging Focus that is not known at TC');
  }

  const emergingFocusIds = new Set(emergingFocuses.map((focus) => focus.id));
  const readings = list(row.readings, 'readings').map((entry, index) => mapReading(entry, index, tc, emergingFocusIds, readingVersion));
  const readingIds = new Set(readings.map((reading) => reading.id));
  if (readingIds.size !== readings.length) return incoherent('readings: a Reading appears twice');
  const versionOf = new Map(readings.map((reading) => [reading.id, reading.versionAtTc]));
  // 0200: a withheld Reading's Confidence carries none of its reader's context (CC-2).
  const withheldIds = new Set(readings.filter((reading) => (reading.evidenceChange !== null && reading.evidenceChange !== 'NONE')
    || (reading.historicalEvidence !== undefined && reading.statement === null)).map((reading) => reading.id));

  const threadReadingAppearances: DisclosedThreadReadingAppearance[] = list(row.thread_reading_appearances, 'thread_reading_appearances').map((entry, index) => {
    const path = `thread_reading_appearances[${index}]`;
    const appearance = record(entry, path, THREAD_APPEARANCE_KEYS);
    const boundSp = sessionPosition(appearance.boundSp, `${path}.boundSp`);
    const threadId = text(appearance.threadId, `${path}.threadId`);
    const readingId = text(appearance.hypothesisId, `${path}.hypothesisId`);
    if (boundSp > tc) return incoherent(`${path}: bound beyond TC`);
    if (!threadIds.has(threadId) || !readingIds.has(readingId)) return incoherent(`${path}: an endpoint that is not known at TC`);
    return { bindingId: text(appearance.bindingId, `${path}.bindingId`), threadId, readingId, boundSp, current: boolean(appearance.current, `${path}.current`) };
  });

  const readingRelations: DisclosedReadingRelation[] = list(row.reading_relations, 'reading_relations').map((entry, index) => {
    const path = `reading_relations[${index}]`;
    const relation = record(entry, path, RELATION_KEYS);
    const a = text(relation.a, `${path}.a`);
    const b = text(relation.b, `${path}.b`);
    if (!(a < b) || !readingIds.has(a) || !readingIds.has(b)) return incoherent(`${path}: an unordered pair or an endpoint that is not known at TC`);
    return { a, b };
  });

  const materials = list(row.materials, 'materials').map((entry, index) => mapMaterialOf(entry, index, tc));
  const materialIds = new Set(materials.map((material) => material.id));
  if (materialIds.size !== materials.length) return incoherent('materials: a Material appears twice');
  for (const material of materials) {
    if (material.supersedesMaterialId !== null && !materialIds.has(material.supersedesMaterialId)) return incoherent('materials: lineage to a predecessor that is not known at TC');
    if (material.supersededByMaterialId !== null && !materialIds.has(material.supersededByMaterialId)) return incoherent('materials: lineage to a successor that is not known at TC');
  }

  const evidenceParticipations: DisclosedEvidenceParticipation[] = list(row.evidence_participations, 'evidence_participations').map((entry, index) => {
    const path = `evidence_participations[${index}]`;
    const participation = record(entry, path, PARTICIPATION_KEYS);
    const readingId = text(participation.hypothesisId, `${path}.hypothesisId`);
    const materialId = text(participation.memoryId, `${path}.memoryId`);
    const evidenceId = text(participation.evidenceId, `${path}.evidenceId`);
    if (evidenceId !== `memory:${materialId}`) return incoherent(`${path}: the evidence identity names another Material`);
    if (!readingIds.has(readingId) || !materialIds.has(materialId)) return incoherent(`${path}: an endpoint that is not known at TC`);
    return { readingId, materialId, evidenceId, role: oneOf(participation.role, `${path}.role`, ['SUPPORTING', 'CONTRADICTING'] as const) };
  });

  const gaps: DisclosedGap[] = list(row.gaps, 'gaps').map((entry, index) => {
    const path = `gaps[${index}]`;
    const gap = record(entry, path, GAP_KEYS);
    const readingIdsOfGap = texts(gap.readingIds, `${path}.readingIds`);
    if (readingIdsOfGap.some((id) => !readingIds.has(id))) return incoherent(`${path}: a related Reading that is not known at TC`);
    return {
      id: text(gap.id, `${path}.id`),
      informationNeeded: text(gap.informationNeeded, `${path}.informationNeeded`),
      whyItMatters: textOrNull(gap.whyItMatters, `${path}.whyItMatters`),
      userAnswerability: textOrNull(gap.userAnswerability, `${path}.userAnswerability`),
      preferredQuestionType: textOrNull(gap.preferredQuestionType, `${path}.preferredQuestionType`),
      readingIds: readingIdsOfGap,
      statusAtTc: text(gap.statusAtTc, `${path}.statusAtTc`),
      openEpochAtTc: integer(gap.openEpochAtTc, `${path}.openEpochAtTc`),
      closureReasonAtTc: textOrNull(gap.closureReasonAtTc, `${path}.closureReasonAtTc`),
    };
  });
  const gapIds = new Set(gaps.map((gap) => gap.id));
  if (gapIds.size !== gaps.length) return incoherent('gaps: a Gap appears twice');

  const questions: DisclosedQuestion[] = list(row.questions, 'questions').map((entry, index) => {
    const path = `questions[${index}]`;
    const question = record(entry, path, QUESTION_KEYS);
    const gapId = text(question.informationGapId, `${path}.informationGapId`);
    const targetReadingIds = texts(question.targetReadingIds, `${path}.targetReadingIds`);
    if (!gapIds.has(gapId) || targetReadingIds.some((id) => !readingIds.has(id))) return incoherent(`${path}: a Gap or Reading that is not known at TC`);
    return {
      id: text(question.id, `${path}.id`),
      gapId,
      questionText: text(question.questionText, `${path}.questionText`),
      questionType: text(question.questionType, `${path}.questionType`),
      answerFormat: text(question.answerFormat, `${path}.answerFormat`),
      informationNeeded: text(question.informationNeeded, `${path}.informationNeeded`),
      targetReadingIds,
    };
  });

  const questionAppearances: DisclosedQuestionAppearance[] = list(row.question_appearances, 'question_appearances').map((entry, index) => {
    const path = `question_appearances[${index}]`;
    const appearance = record(entry, path, QUESTION_APPEARANCE_KEYS);
    const gapId = text(appearance.informationGapId, `${path}.informationGapId`);
    const readingId = text(appearance.hypothesisId, `${path}.hypothesisId`);
    const appearedAtSp = sessionPosition(appearance.appearedAtSp, `${path}.appearedAtSp`);
    if (appearedAtSp > tc) return incoherent(`${path}: appeared beyond TC`);
    if (!gapIds.has(gapId) || !readingIds.has(readingId)) return incoherent(`${path}: a Gap or Reading that is not known at TC`);
    return {
      bindingId: text(appearance.bindingId, `${path}.bindingId`),
      gapId,
      gapOpenEpoch: integer(appearance.gapOpenEpoch, `${path}.gapOpenEpoch`),
      readingId,
      readingVersion: integer(appearance.hypothesisVersion, `${path}.hypothesisVersion`),
      questionType: text(appearance.questionType, `${path}.questionType`),
      sourceTurnId: text(appearance.sourceTurnId, `${path}.sourceTurnId`),
      assistantTurnId: textOrNull(appearance.assistantTurnId, `${path}.assistantTurnId`),
      appearedAtSp,
    };
  });

  const confidences: DisclosedConfidence[] = list(row.confidences, 'confidences').map((entry, index) => {
    const path = `confidences[${index}]`;
    const confidence = record(entry, path, CONFIDENCE_KEYS);
    const readingId = text(confidence.targetReadingId, `${path}.targetReadingId`);
    const targetVersion = integer(confidence.targetVersion, `${path}.targetVersion`);
    const resolution = oneOf(confidence.resolution, `${path}.resolution`, RESOLUTIONS);
    const versionAtTc = versionOf.get(readingId);
    if (versionAtTc === undefined) return incoherent(`${path}: a Reading that is not known at TC`);
    // Z66-04, re-derived: PREVALID iff the target version is beyond the then-current version; CURRENT never below it.
    if (resolution === 'PREVALID' && targetVersion <= versionAtTc) return incoherent(`${path}: PREVALID for a version already known at TC`);
    if (resolution !== 'PREVALID' && targetVersion > versionAtTc) return incoherent(`${path}: a version beyond TC that is not PREVALID`);
    if (resolution === 'CURRENT' && targetVersion !== versionAtTc) return incoherent(`${path}: CURRENT for a version other than the then-current one`);
    const alternativeReadingIds = texts(confidence.alternativeReadingIds, `${path}.alternativeReadingIds`);
    const confidenceAssumptions = texts(confidence.assumptions, `${path}.assumptions`);
    if (withheldIds.has(readingId) && confidenceAssumptions.length > 0) return fail(`${path}: the Confidence of a withheld Reading carries its assumptions`);
    if (alternativeReadingIds.some((id) => !readingIds.has(id))) return incoherent(`${path}: an alternative Reading that is not known at TC`);
    return {
      id: text(confidence.id, `${path}.id`),
      readingId,
      targetVersion,
      resolution,
      missingInformationCodes: texts(confidence.missingInformationCodes, `${path}.missingInformationCodes`),
      supportingEvidenceIds: texts(confidence.supportingEvidenceIds, `${path}.supportingEvidenceIds`),
      contradictingEvidenceIds: texts(confidence.contradictingEvidenceIds, `${path}.contradictingEvidenceIds`),
      assumptions: confidenceAssumptions,
      alternativeReadingIds,
    };
  });

  return {
    emergingFocuses, liveFocus, threads, threadReadingAppearances,
    readings, readingRelations, evidenceParticipations, materials, gaps, questions, questionAppearances, confidences,
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// COSMOS E-2 corrections, Slice C (PO D-5, Option U; migration 0199): the user-level CURRENT Personal World row. The
// same trust boundary as the Session-bound row: exact keys, typed values, a coherent name, a positive origin position.
// No Session Position, Live Head, lifecycle or appearance is accepted here — the current world carries none.
// ---------------------------------------------------------------------------------------------------------------------
const CURRENT_WORLD_ROW_KEYS = ['as_of', 'threads'] as const;
const CURRENT_THREAD_KEYS = ['id', 'home', 'name', 'origin'] as const;

function mapCurrentThread(raw: unknown, index: number): CurrentPersonalThread {
  const path = `threads[${index}]`;
  const row = record(raw, path, CURRENT_THREAD_KEYS);
  const home = record(row.home, `${path}.home`, ['x', 'y']);
  return {
    id: text(row.id, `${path}.id`),
    home: { x: integerText(home.x, `${path}.home.x`), y: integerText(home.y, `${path}.home.y`) },
    name: mapThreadName(row.name, `${path}.name`),
    // Not established "in this Session": there is no Session here, so only the positive-position law applies.
    origin: mapThreadOrigin(row.origin, `${path}.origin`, false, null),
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// MAP-RECOVERY-01 FIX-2 (migration 0211): the established relations among the topics a read disclosed, as the database
// knew them at that read's position. The same trust boundary: exact keys, a known kind, the stored orientation (a < b),
// each pair once, and BOTH topics ones this read discloses - anything else is corruption, never a relation to draw.
// ---------------------------------------------------------------------------------------------------------------------
const THREAD_RELATION_KEYS = ['a', 'b', 'kind'] as const;
const THREAD_RELATION_KINDS: readonly ThreadRelationKind[] = ['PART_OF', 'CONTAINS', 'RELATED'];

export function mapThreadRelations(raw: unknown, threadIds: readonly string[]): DisclosedThreadRelation[] {
  const disclosed = new Set(threadIds);
  const pairs = new Set<string>();
  return list(raw, 'relations').map((entry, index) => {
    const path = `relations[${index}]`;
    const row = record(entry, path, THREAD_RELATION_KEYS);
    const a = text(row.a, `${path}.a`);
    const b = text(row.b, `${path}.b`);
    const kind = THREAD_RELATION_KINDS.find((candidate) => candidate === row.kind) ?? fail(`${path}.kind: not a relation kind`);
    if (!(a < b)) return incoherent(`${path}: not in the stored orientation`);
    if (!disclosed.has(a) || !disclosed.has(b)) return incoherent(`${path}: a topic this read does not disclose`);
    if (pairs.has(`${a}|${b}`)) return incoherent(`${path}: the pair appears twice`);
    pairs.add(`${a}|${b}`);
    return { a, b, kind };
  });
}

/** The 0211 read's one row: `relations` and nothing else. */
export function mapThreadRelationsRow(raw: unknown, threadIds: readonly string[]): DisclosedThreadRelation[] {
  return mapThreadRelations(record(raw, 'row', ['relations']).relations, threadIds);
}

export function mapCurrentPersonalWorldRow(raw: unknown): Omit<CurrentPersonalWorld, 'relations'> {
  const row = record(raw, 'row', CURRENT_WORLD_ROW_KEYS);
  const asOf = text(row.as_of, 'row.as_of');
  if (Number.isNaN(Date.parse(asOf))) return incoherent('row.as_of: the instant of the read is not a date');
  const threads = list(row.threads, 'row.threads').map((thread, index) => mapCurrentThread(thread, index));
  const ids = new Set<string>();
  for (const thread of threads) {
    if (ids.has(thread.id)) return incoherent(`threads: ${thread.id} appears twice`);
    ids.add(thread.id);
  }
  return { asOf, threads };
}

const TOPIC_CONVERSATION_KEYS = ['session_id', 'latest_sp', 'latest_at', 'title', 'opening', 'covered', 'more'] as const;

/**
 * SEMANTIC-ZOOM-RICHNESS-01 CP-2 E-B (0212 `get_my_thread_conversations_v1`): one page of the caller's conversations of one
 * topic, newest first. Every row is decoded exactly; the page holds at most `pageSize` rows, each conversation once, in
 * non-increasing wall-time order; `more` is the same on every row and only a full page has more. The next key is the last
 * row's own (`latestAt`, `sessionId`), passed back unchanged.
 */
export function mapTopicConversationsRows(raw: unknown, pageSize: number): TopicConversationsPage {
  const rows = list(raw, 'rows');
  if (rows.length > pageSize) return incoherent(`rows: more than one page (${rows.length} > ${pageSize})`);
  let more: boolean | null = null;
  const seen = new Set<string>();
  const conversations: TopicConversation[] = rows.map((entry, index) => {
    const path = `rows[${index}]`;
    const row = record(entry, path, TOPIC_CONVERSATION_KEYS);
    const sessionId = text(row.session_id, `${path}.session_id`);
    const latestAt = text(row.latest_at, `${path}.latest_at`);
    if (Number.isNaN(Date.parse(latestAt))) return incoherent(`${path}.latest_at: not an instant`);
    const rowMore = boolean(row.more, `${path}.more`);
    if (more !== null && rowMore !== more) return incoherent(`${path}.more: differs within one page`);
    more = rowMore;
    if (seen.has(sessionId)) return incoherent(`${path}: a conversation appears twice`);
    seen.add(sessionId);
    return {
      sessionId,
      latestSp: sessionPosition(row.latest_sp, `${path}.latest_sp`),
      latestAt,
      title: textOrNull(row.title, `${path}.title`),
      opening: textOrNull(row.opening, `${path}.opening`),
      covered: boolean(row.covered, `${path}.covered`),
    };
  });
  for (let index = 1; index < conversations.length; index += 1) {
    if (Date.parse(conversations[index].latestAt) > Date.parse(conversations[index - 1].latestAt)) return incoherent(`rows[${index}]: out of order`);
  }
  if (more === true && conversations.length !== pageSize) return incoherent('rows: only a full page has more');
  const last = conversations.at(-1);
  return { conversations, next: more === true && last !== undefined ? { afterLatestAt: last.latestAt, afterSessionId: last.sessionId } : null };
}
