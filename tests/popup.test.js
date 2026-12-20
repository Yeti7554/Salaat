const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const U = require('../prayer-utils.js');
const source = fs.readFileSync(require.resolve('../script.js'), 'utf8');
const timings = { Fajr: '06:00', Sunrise: '08:00', Dhuhr: '12:30', Asr: '14:15', Maghrib: '16:30', Isha: '18:00' };
const schedule = { code: 200, data: { timings, meta: { timezone: 'America/Edmonton' } } };
function fixture({ saved, denied = false, reverseLimited = false, prayerLimited = false, corrupt = false } = {}) {
  const store = { ...(saved ? { 'salaat:location': JSON.stringify(saved) } : {}) };
  const storage = Object.assign(Object.create(null), store);
  Object.defineProperties(storage, {
    getItem: { value: key => storage[key] ?? null },
    setItem: { value: (key, value) => { storage[key] = value; } },
    removeItem: { value: key => { delete storage[key]; } }
  });
  const elements = new Map();
  const element = id => {
    if (!elements.has(id)) elements.set(id, { textContent: '', hidden: true, value: '', disabled: false,
      options: ['0','1','2','3','4','5','7'].map(value => ({ value })),
      handlers: {}, addEventListener(type, fn) { this.handlers[type] = fn; }, focus() {},
      setAttribute() {}, removeAttribute() {}, classList: { add() {}, remove() {}, toggle() {} }
    });
    return elements.get(id);
  };
  const rows = [...U.prayers, 'Sunrise'].map(name => ({ ...element(name), dataset: { prayer: name }, querySelector: () => element(`${name}-tag`) }));
  const calls = [];
  const context = vm.createContext({ SalaatUtils: U, Intl, Date, URLSearchParams, AbortController, console,
    setTimeout, clearTimeout, setInterval() {}, localStorage: storage,
    document: { getElementById: element, querySelector: () => element('main'), querySelectorAll: selector => selector === '.prayer-row' ? rows : [] },
    navigator: { geolocation: { getCurrentPosition(resolve, reject) { denied ? reject({ code: 1 }) : resolve({ coords: { latitude: 53.54, longitude: -113.49 } }); } } },
    async fetch(url) {
      calls.push(url);
      const reverse = url.includes('bigdatacloud');
      const limited = reverse ? reverseLimited : prayerLimited;
      return { status: limited ? 429 : 200, ok: !limited, headers: { get: () => '120' }, async json() { return reverse ? { city: 'Edmonton', countryName: 'Canada' } : corrupt ? { code: 200, data: {} } : schedule; } };
    }
  });
  vm.runInContext(source, context);
  const settle = async () => { for (let i = 0; i < 15; i++) await new Promise(resolve => setImmediate(resolve)); };
  return { context, element, calls, storage, settle };
}

test('fresh device location loads coordinate schedules and city name', async () => {
  const f = fixture(); await f.settle();
  assert.equal(f.element('location-name').textContent, 'Edmonton');
  assert.equal(f.element('fajr').textContent, '6:00 AM');
  assert.equal(f.calls.filter(url => url.includes('aladhan')).length, 2);
  assert.ok(f.calls.some(url => url.includes('latitude=53.54')));
  assert.equal(f.element('status').hidden, true);
});
test('reverse-geocoding rate limits do not block prayer times or loop requests', async () => {
  const f = fixture({ reverseLimited: true }); await f.settle();
  assert.equal(f.element('fajr').textContent, '6:00 AM');
  assert.match(f.element('status-message').textContent, /City name unavailable/);
  await vm.runInContext('useDeviceLocation()', f.context);
  assert.equal(f.calls.filter(url => url.includes('bigdatacloud')).length, 1);
});
test('denied geolocation offers manual city entry without external requests', async () => {
  const f = fixture({ denied: true }); await f.settle();
  assert.equal(f.element('location-form').hidden, false);
  assert.match(f.element('status-message').textContent, /Location access is off/);
  assert.equal(f.calls.length, 0);
  f.element('city-input').value = 'New York'; f.element('country-input').value = 'United States';
  await f.element('location-form').handlers.submit({ preventDefault() {} });
  assert.equal(f.element('location-name').textContent, 'New York');
  assert.ok(f.calls.some(url => url.includes('city=New+York') && url.includes('country=United+States')));
});
test('recent saved coordinates skip location requests; schedule cache prevents refetching', async () => {
  const f = fixture({ saved: { mode: 'auto', latitude: 53.54, longitude: -113.49, city: 'Edmonton', updated: Date.now() } });
  await f.settle();
  assert.equal(f.calls.length, 2);
  await vm.runInContext('loadTimes()', f.context);
  assert.equal(f.calls.length, 2);
  assert.match(f.element('data-source').textContent, /Saved today/);
});
test('prayer provider rate limit respects cooldown on retry', async () => {
  const f = fixture({ saved: { mode: 'manual', city: 'Edmonton', country: 'Canada' }, prayerLimited: true }); await f.settle();
  assert.equal(f.calls.length, 1);
  assert.match(f.element('status-message').textContent, /temporarily limited/);
  await vm.runInContext('loadTimes()', f.context);
  assert.equal(f.calls.length, 1);
  assert.match(f.element('status-message').textContent, /retry after/);
  assert.equal(f.element('retry').disabled, false);
});
test('malformed API responses produce a recoverable error', async () => {
  const f = fixture({ saved: { mode: 'manual', city: 'Edmonton', country: 'Canada' }, corrupt: true }); await f.settle();
  assert.match(f.element('status-message').textContent, /unavailable/);
  assert.equal(f.element('next-name').textContent, 'A little pause');
});
test('switching methods requests distinct schedules and preserves the selected method', async () => {
  const f = fixture({ saved: { mode: 'manual', city: 'Edmonton', country: 'Canada' } }); await f.settle();
  f.element('method').value = '3';
  f.element('method').handlers.change(); await f.settle();
  assert.equal(f.storage['salaat:method'], '"3"');
  assert.equal(f.calls.filter(url => url.includes('method=3')).length, 2);
});
