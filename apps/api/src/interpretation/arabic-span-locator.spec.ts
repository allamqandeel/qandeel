import { MAX_SOURCE_EXCERPT_CHARS } from '../conversation-unit/conversation-unit.types';
import { mapFocusAnchor, sliceAnchorSpan } from '../conversational-focus/focus-anchor-mapper';
import { locateCommittedSpan, wholeUnitAnchor, type LocatedSpan } from './arabic-span-locator';

// Every sentence here is synthetic.

/** The located span must be exactly what the frozen exact mapper computes from the returned anchor. */
function expectRoundTrip(text: string, located: LocatedSpan | null): LocatedSpan {
  expect(located).not.toBeNull();
  const span = located as LocatedSpan;
  const mapped = mapFocusAnchor(text, span.anchor);
  expect(mapped.outcome).toBe('MAPPED');
  if (mapped.outcome !== 'MAPPED') throw new Error('unreachable');
  expect(mapped.mapped.span).toEqual({ start: span.start, end: span.end });
  expect(sliceAnchorSpan(text, mapped.mapped.span)).toBe(span.anchor.text);
  return span;
}

describe('locateCommittedSpan (CA-06: located with normalisation, stored as committed)', () => {
  it('finds an exact quote and names its first occurrence', () => {
    const text = 'عايز أنقل شقة جديدة قريبة من الشغل';
    const span = expectRoundTrip(text, locateCommittedSpan(text, 'شقة جديدة'));
    expect(span.how).toBe('EXACT');
    expect(span.anchor).toEqual({ text: 'شقة جديدة', occurrence: 1 });
  });

  it('trims the quote before the exact search', () => {
    const text = 'the garden project is finally moving';
    const span = expectRoundTrip(text, locateCommittedSpan(text, '  garden project \n'));
    expect(span.how).toBe('EXACT');
    expect(span.anchor.text).toBe('garden project');
  });

  it('is insensitive to diacritics: the committed harakat are kept in what is stored', () => {
    const text = 'بَدأتُ أتعلَّم العَزفَ على العود';
    const span = expectRoundTrip(text, locateCommittedSpan(text, 'العزف على العود'));
    expect(span.how).toBe('NORMALISED');
    expect(span.anchor.text).toBe('العَزفَ على العود');
  });

  it('is insensitive to diacritics the model added', () => {
    const text = 'بدأت أتعلم العزف على العود';
    const span = expectRoundTrip(text, locateCommittedSpan(text, 'العَزْف على العُود'));
    expect(span.how).toBe('NORMALISED');
    expect(span.anchor.text).toBe('العزف على العود');
  });

  it('folds alef and hamza forms', () => {
    const text = 'إمتحان الأحياء كان أسهل من المتوقع';
    const span = expectRoundTrip(text, locateCommittedSpan(text, 'امتحان الاحياء'));
    expect(span.how).toBe('NORMALISED');
    expect(span.anchor.text).toBe('إمتحان الأحياء');
    const carrier = 'هو المسؤول عن الورشة';
    expect(expectRoundTrip(carrier, locateCommittedSpan(carrier, 'المسوول عن الورشه')).anchor.text).toBe('المسؤول عن الورشة');
  });

  it('folds ta marbuta / ha and alef maqsura / ya', () => {
    const text = 'الرحله الى المستشفي كانت طويله';
    const span = expectRoundTrip(text, locateCommittedSpan(text, 'الرحلة إلى المستشفى'));
    expect(span.how).toBe('NORMALISED');
    expect(span.anchor.text).toBe('الرحله الى المستشفي');
  });

  it('ignores tatweel on either side', () => {
    const text = 'المشـــروع الجديد محتاج وقت';
    const span = expectRoundTrip(text, locateCommittedSpan(text, 'المشروع الجديد'));
    expect(span.anchor.text).toBe('المشـــروع الجديد');
    const plain = 'المشروع الجديد محتاج وقت';
    expect(expectRoundTrip(plain, locateCommittedSpan(plain, 'المشـروع الجـديد')).anchor.text).toBe('المشروع الجديد');
  });

  it('ignores runs of whitespace, surrounding punctuation and ASCII case', () => {
    const text = 'I started   the Pottery\tclass last week';
    const span = expectRoundTrip(text, locateCommittedSpan(text, '"the pottery class."'));
    expect(span.how).toBe('NORMALISED');
    expect(span.anchor.text).toBe('the Pottery\tclass');
    const arabic = 'بفكر في مشروع المخبز، بجد';
    expect(expectRoundTrip(arabic, locateCommittedSpan(arabic, '«مشروع المخبز»؟')).anchor.text).toBe('مشروع المخبز');
  });

  it('names the right occurrence when the located text repeats', () => {
    const text = 'الدرس الأول صعب، الدرس التاني أسهل من الدرس الاول';
    const span = expectRoundTrip(text, locateCommittedSpan(text, 'الدرس التاني'));
    expect(span.anchor).toEqual({ text: 'الدرس التاني', occurrence: 1 });
    // "الدرس الاول" (plain alef) is exact at the end, while the first mention is spelled with hamza.
    const plain = expectRoundTrip(text, locateCommittedSpan(text, 'الدرس الاول'));
    expect(plain.how).toBe('EXACT');
    expect(plain.start).toBeGreaterThan(20);
    // A repeated exact excerpt: the anchor carries which repetition the span is.
    const repeated = 'خالد قال إن خالد مش جاي';
    const first = expectRoundTrip(repeated, locateCommittedSpan(repeated, 'خالد'));
    expect(first.anchor).toEqual({ text: 'خالد', occurrence: 1 });
    const second = expectRoundTrip(repeated, locateCommittedSpan(repeated, 'إن خالِد'));
    expect(second.how).toBe('NORMALISED');
    expect(second.anchor).toEqual({ text: 'إن خالد', occurrence: 1 });
  });

  it('counts code points, not UTF-16 units', () => {
    const text = '😀😀 الرحلة كانت حلوة';
    const span = expectRoundTrip(text, locateCommittedSpan(text, 'الرحله'));
    expect(span.start).toBe(3);
    expect(span.end).toBe(9);
  });

  it('does no fuzzy matching, no stemming and no paraphrase', () => {
    const text = 'اشتريت عربية جديدة الأسبوع اللي فات';
    expect(locateCommittedSpan(text, 'سيارة جديدة')).toBeNull();
    expect(locateCommittedSpan(text, 'العربيات')).toBeNull();
    expect(locateCommittedSpan(text, 'عربيه جديده غالية')).toBeNull();
    expect(locateCommittedSpan('I bought a new car', 'a new cars')).toBeNull();
  });

  it('has no location for an empty quote, an empty text or punctuation alone', () => {
    expect(locateCommittedSpan('نص قصير', '   ')).toBeNull();
    expect(locateCommittedSpan('', 'نص')).toBeNull();
    expect(locateCommittedSpan('نص قصير', '«»')).toBeNull();
  });
});

describe('wholeUnitAnchor', () => {
  it('cites the whole unit, exactly as the frozen mapper maps it', () => {
    const text = 'وبعدين اتكلمنا تاني عنه';
    const anchor = wholeUnitAnchor(text);
    expect(anchor).toEqual({ text, occurrence: 1 });
    const mapped = mapFocusAnchor(text, anchor);
    expect(mapped.outcome === 'MAPPED' && mapped.mapped.span).toEqual({ start: 0, end: Array.from(text).length });
  });

  it('stays within the exact mapper\'s excerpt bound for a very long unit', () => {
    const text = 'كلمة '.repeat(1200);
    const anchor = wholeUnitAnchor(text);
    expect(Array.from(anchor.text)).toHaveLength(MAX_SOURCE_EXCERPT_CHARS);
    const mapped = mapFocusAnchor(text, anchor);
    expect(mapped.outcome === 'MAPPED' && mapped.mapped.span).toEqual({ start: 0, end: MAX_SOURCE_EXCERPT_CHARS });
  });
});
