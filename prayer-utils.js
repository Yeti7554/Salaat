/* Shared date and schedule helpers, also used by the Node regression tests. */
(function (root) {
  'use strict';
  const prayers = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
  const dateKey = (date, timeZone) => new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(date);
  function addDay(key) {
    const date = new Date(`${key}T12:00:00Z`);
    date.setUTCDate(date.getUTCDate() + 1);
    return date.toISOString().slice(0, 10);
  }
  function minutes(time) {
    const match = /^(\d{2}):(\d{2})/.exec(time || '');
    if (!match || +match[1] > 23 || +match[2] > 59) throw new Error('Invalid prayer time');
    return +match[1] * 60 + +match[2];
  }
  function formatTime(time) {
    const value = minutes(time);
    const hour = Math.floor(value / 60);
    return `${hour % 12 || 12}:${String(value % 60).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
  }
  function prayerInstant(day, time, timeZone) {
    const value = minutes(time);
    const target = Date.parse(`${day}T00:00:00Z`) + value * 60000;
    let instant = target;
    const formatter = new Intl.DateTimeFormat('en-GB', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
    for (let i = 0; i < 3; i++) {
      const parts = formatter.formatToParts(new Date(instant));
      const get = type => parts.find(p => p.type === type).value;
      const wallTime = Date.parse(`${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}:${get('second')}Z`);
      instant += target - wallTime;
    }
    return instant;
  }
  function nextPrayer(today, tomorrow, now, timeZone) {
    const parts = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(now);
    const part = name => Number(parts.find(p => p.type === name).value);
    const current = part('hour') * 60 + part('minute') + part('second') / 60;
    for (const name of prayers) {
      if (minutes(today[name]) > current) return { name, time: today[name], tomorrow: false, remaining: (prayerInstant(dateKey(now, timeZone), today[name], timeZone) - now.getTime()) / 60000 };
    }
    return tomorrow ? { name: 'Fajr', time: tomorrow.Fajr, tomorrow: true, remaining: (prayerInstant(addDay(dateKey(now, timeZone)), tomorrow.Fajr, timeZone) - now.getTime()) / 60000 } : null;
  }
  const api = { prayers, dateKey, addDay, minutes, formatTime, nextPrayer };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SalaatUtils = api;
})(globalThis);
