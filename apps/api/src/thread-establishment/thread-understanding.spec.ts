// INTEL-RECOVERY-01 (C1 / C2): the establishing judgement's understanding of a topic is normalised, never refused, and
// never a rule of its own - a name the model did not give, or gave unusably, leaves the person's own words; a relation
// is kept only to a topic the model was actually shown.
import {
  MAX_TOPIC_NAME_CHARS,
  knownTopicsOf,
  readThreadUnderstanding,
  topicNameOf,
} from './thread-understanding';
import { TOPIC_NAME_SENSITIVE_REPAIR } from '../cognition/sensitive-inference';

const KNOWN = [
  { topicRef: 'T1', surfaces: ['الكافيه'] },
  { topicRef: 'T2', surfaces: ['شغلي'] },
];

describe('INTEL-RECOVERY-01 thread understanding', () => {
  it('a name is the model\'s own words, whitespace-normalised, in any language, within the alias bound', () => {
    expect(topicNameOf('  فكرة   فتح\nالكافيه ')).toBe('فكرة فتح الكافيه');
    expect(topicNameOf('Opening the café')).toBe('Opening the café');
    expect(topicNameOf('ا'.repeat(MAX_TOPIC_NAME_CHARS))).toBe('ا'.repeat(MAX_TOPIC_NAME_CHARS));
    expect(MAX_TOPIC_NAME_CHARS).toBe(60);
  });

  it.each([
    ['null (the subject is not yet clear)', null],
    ['blank', '   '],
    ['beyond the bound', 'ا'.repeat(MAX_TOPIC_NAME_CHARS + 1)],
    ['not text', 42],
  ])('a name that is %s leaves no QANDEEL name', (_label, value) => {
    expect(topicNameOf(value)).toBeNull();
  });

  it('nothing given is nothing recorded, with no repair: creating nothing is a valid understanding', () => {
    expect(readThreadUnderstanding(null, [], KNOWN)).toEqual({ topicName: null, relatedTopics: [], repairs: [] });
    expect(readThreadUnderstanding(undefined, undefined, KNOWN)).toEqual({ topicName: null, relatedTopics: [], repairs: [] });
  });

  it('keeps a name and the relations to topics it was shown (a sub-topic, a broader one, a related one)', () => {
    expect(readThreadUnderstanding('منيو الكافيه', [{ topicRef: 'T1', relation: 'PART_OF' }, { topicRef: 'T2', relation: 'RELATED' }], KNOWN))
      .toEqual({ topicName: 'منيو الكافيه', relatedTopics: [{ topicRef: 'T1', relation: 'PART_OF' }, { topicRef: 'T2', relation: 'RELATED' }], repairs: [] });
    expect(readThreadUnderstanding('المشروع كله', [{ topicRef: 'T1', relation: 'CONTAINS' }], KNOWN).relatedTopics)
      .toEqual([{ topicRef: 'T1', relation: 'CONTAINS' }]);
  });

  it('drops, never refuses: an unusable name, a relation to an unknown topic or of an unknown kind, a repetition', () => {
    const understood = readThreadUnderstanding('   ', [
      { topicRef: 'T9', relation: 'RELATED' },
      { topicRef: 'T1', relation: 'PARENT' },
      'T2',
      { topicRef: 'T2', relation: 'RELATED' },
      { topicRef: 'T2', relation: 'PART_OF' },
    ], KNOWN);
    expect(understood.topicName).toBeNull();
    expect(understood.relatedTopics).toEqual([{ topicRef: 'T2', relation: 'RELATED' }]);
    expect(understood.repairs).toEqual(['TOPIC_NAME_DROPPED', 'TOPIC_RELATION_DROPPED', 'TOPIC_RELATION_DROPPED', 'TOPIC_RELATION_DROPPED',
      'TOPIC_RELATION_DUPLICATE_DROPPED']);
    expect(readThreadUnderstanding('اسم', 'T1', KNOWN)).toEqual({ topicName: 'اسم', relatedTopics: [], repairs: ['TOPIC_RELATIONS_DROPPED'] });
  });

  it('with no known topic, no relation can be kept: nothing is forced together', () => {
    expect(readThreadUnderstanding('اسم', [{ topicRef: 'T1', relation: 'RELATED' }], []).relatedTopics).toEqual([]);
  });

  it('repairs are codes only: never the words of a name or a topic', () => {
    const { repairs } = readThreadUnderstanding('x'.repeat(61), [{ topicRef: 'الكافيه', relation: 'RELATED' }], KNOWN);
    for (const repair of repairs) expect(repair).toMatch(/^[A-Z][A-Z0-9_]*$/u);
  });

  it('known topics get opaque request-local refs, once per Thread, in order; a topic with no words is not shown', () => {
    const { knownTopics, threadIdByRef } = knownTopicsOf([
      { threadId: 'thread-a', surfaces: ['الكافيه', 'الكافيه', ' '] },
      { threadId: 'thread-b', surfaces: ['   '] },
      { threadId: 'thread-a', surfaces: ['تاني'] },
      { threadId: 'thread-c', surfaces: ['شغلي'] },
    ]);
    expect(knownTopics).toEqual([{ topicRef: 'T1', surfaces: ['الكافيه'] }, { topicRef: 'T2', surfaces: ['شغلي'] }]);
    expect([...threadIdByRef]).toEqual([['T1', 'thread-a'], ['T2', 'thread-c']]);
    expect(JSON.stringify(knownTopics)).not.toContain('thread-');
  });
});

describe('ISR-01 B-4: a topic name never states an unstated sensitive matter', () => {
  it('a topic name naming an unstated sensitive matter is dropped (the person\'s words name the topic); a stated one stays', () => {
    const inferred = readThreadUnderstanding('اكتئاب ما بعد الشغل', [], [], ['بقيت تعبان قوي بعد الشغل']);
    expect(inferred).toEqual({ topicName: null, relatedTopics: [], repairs: [TOPIC_NAME_SENSITIVE_REPAIR] });
    expect(readThreadUnderstanding('رحلة علاج السكري', [], [], ['عندي سكري ومتابع مع دكتور']).topicName).toBe('رحلة علاج السكري');
    expect(readThreadUnderstanding('Job search', [], [], ['I am looking for a job']).topicName).toBe('Job search');
  });

});
