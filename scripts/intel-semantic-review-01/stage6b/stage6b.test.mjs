// The evaluation's own clock and material (no database, no provider): node --test scripts/intel-semantic-review-01/stage6b/stage6b.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const C = require('./stage6b-clock.cjs');
C.teachIntl();
const REAL = Date.UTC(2026, 11, 25, 10, 0, 0); // a Friday
const shown = (zone, ms) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: zone, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms)).map((x) => [x.type, x.value])); return `${p.weekday} ${p.hour}:${p.minute}`; };

test('a moment of the life is shown as its own weekday and hour, whatever the real day is', () => {
  const day = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
  for (const [d, h, m] of [[0, 19, 20], [2, 10, 0], [6, 23, 59], [7, 0, 0], [31, 17, 40], [48, 8, 5]]) for (const drift of [0, 3_600_000, 86_400_000]) {
    const offset = C.offsetFor(d * 86_400 + h * 3600 + m * 60, 6, REAL + drift);
    assert.ok(offset >= 0 && offset < C.WEEK);
    assert.equal(shown(C.zoneOf(offset), REAL + drift), `${day[d % 7]} ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
  }
});

test('a zone is written and read back, ahead and behind; every other zone is answered as before', () => {
  for (const n of [0, 59, 3600, 361_815, -86_400, -3]) assert.equal(C.offsetOf(C.zoneOf(n)) + 0, n + 0);
  assert.equal(C.offsetOf('Africa/Cairo'), null);
  assert.equal(shown('Africa/Cairo', REAL), 'Fri 12:00');
});

test('time passes only for one readable person, by whole seconds, never backwards', () => {
  const user = '00000000-0000-4000-8000-000000000001';
  assert.match(C.passStatement(user, 60, 0, C.zoneOf(5)), /not a disposable isr_ database/u);
  for (const bad of [["x' OR 1", 60, 0, C.zoneOf(5)], [user, -1, 0, C.zoneOf(5)], [user, 1.5, 0, C.zoneOf(5)], [user, 60, 0, "SIM-1:00:00'; --"]]) assert.throws(() => C.passStatement(...bad));
});

test('the material is the frozen one', () => {
  for (const line of readFileSync(new URL('./MATERIAL.sha256', import.meta.url), 'utf8').split('\n').filter((l) => /^[0-9a-f]{64}\s/u.test(l))) {
    const [hash, file] = line.trim().split(/\s+\*?/u);
    const text = readFileSync(new URL(`./${file.replace(/^.*stage6b\//u, '')}`, import.meta.url));
    const lf = Buffer.from(text.toString('utf8').replace(/\r\n/gu, '\n'));
    assert.ok([text, lf].some((b) => createHash('sha256').update(b).digest('hex') === hash), file);
  }
});

test('a day written in words steps back with the days that are shown, as Luna writes it', () => {
  const today = Date.UTC(2026, 11, 27); const back = (text, days = 7) => C.earlier(text, days, today);
  assert.equal(back('العملية يوم ٣١ ديسمبر ٢٠٢٦ الساعة ٩'), 'العملية يوم ٢٤ ديسمبر ٢٠٢٦ الساعة ٩');
  assert.equal(back('من النهارده ٢٧ ديسمبر لـ٣١ ديسمبر'), 'من النهارده ٢٠ ديسمبر لـ٢٤ ديسمبر');
  assert.equal(back('يوم ٢ يناير ٢٠٢٧، وبعدها ٥ يناير'), 'يوم ٢٦ ديسمبر ٢٠٢٦، وبعدها ٢٩ ديسمبر');
  assert.equal(back('on 3 January 2027 and 2026-12-31'), 'on 27 December 2026 and 2026-12-24');
  assert.equal(back('بعد ٤ أيام من ٢٧ ديسمبر الساعة ٥', 14), 'بعد ٤ أيام من ١٣ ديسمبر الساعة ٥');
  for (const same of ['اتولدت ١٢ مارس ١٩٨٣', '٣٠ صابونة', '3 مرات', 'عندي ٤٣ سنة', '1983-03-12', '٣٥ ديسمبر']) assert.equal(back(same), same);
});
