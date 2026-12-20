const { test } = require('node:test');
const assert = require('node:assert/strict');
const U = require('../prayer-utils.js');
const today = { Fajr: '06:00', Sunrise: '08:00', Dhuhr: '12:30', Asr: '14:15', Maghrib: '16:30', Isha: '18:00' };
const tomorrow = { ...today, Fajr: '06:01' };

test('formats midnight, noon, and provider timezone suffixes', () => {
  assert.equal(U.formatTime('00:05'), '12:05 AM');
  assert.equal(U.formatTime('12:30'), '12:30 PM');
  assert.equal(U.formatTime('18:03 (MST)'), '6:03 PM');
  assert.throws(() => U.formatTime('25:00'));
  assert.throws(() => U.formatTime(undefined));
});
test('next prayer uses the selected location timezone and skips sunrise', () => {
  const next = U.nextPrayer(today, tomorrow, new Date('2026-12-19T14:00:00Z'), 'America/Edmonton');
  assert.equal(next.name, 'Dhuhr');
  assert.equal(next.remaining, 330);
});
test('at the exact prayer time, advances to the next prayer', () => {
  assert.equal(U.nextPrayer(today, tomorrow, new Date('2026-12-19T13:00:00Z'), 'America/Edmonton').name, 'Dhuhr');
});
test('after Isha uses tomorrow’s actual Fajr, with no fabricated fallback', () => {
  const next = U.nextPrayer(today, tomorrow, new Date('2026-12-20T02:00:00Z'), 'America/Edmonton');
  assert.equal(next.name, 'Fajr');
  assert.equal(next.time, '06:01');
  assert.equal(next.tomorrow, true);
  assert.equal(next.remaining, 661);
  assert.equal(U.nextPrayer(today, null, new Date('2026-12-20T02:00:00Z'), 'America/Edmonton'), null);
});
test('tomorrow countdown accounts for a daylight saving transition', () => {
  const next = U.nextPrayer(today, tomorrow, new Date('2026-03-08T06:00:00Z'), 'America/Edmonton');
  assert.equal(next.remaining, 361); // 23:00 MST to 06:01 MDT is 6h 1m.
});
test('calendar keys handle different timezones, month ends and leap years', () => {
  assert.equal(U.dateKey(new Date('2026-12-20T02:00:00Z'), 'America/Edmonton'), '2026-12-19');
  assert.equal(U.addDay('2026-12-31'), '2027-01-01');
  assert.equal(U.addDay('2028-02-28'), '2028-02-29');
});
