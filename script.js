'use strict';

const U = SalaatUtils;
const $ = id => document.getElementById(id);
const LOCATION_TTL = 30 * 60 * 1000;
const state = { location: null, today: null, tomorrow: null, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  day: '', revision: 0, busy: false, locationNotice: '', scheduleNotice: '', cached: false };

// Storage failures (for example a full disk) must never prevent prayer times loading.
function read(key, fallback = null) {
  try { const raw = localStorage.getItem(key); return raw === null ? fallback : JSON.parse(raw); } catch { return fallback; }
}
function write(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Keep working without a cache. */ } }
function notice() {
  $('status-message').textContent = state.scheduleNotice || state.locationNotice;
  $('status').hidden = !$('status-message').textContent;
}
function busy(value) {
  state.busy = value;
  document.querySelector('main').setAttribute('aria-busy', String(value));
  for (const button of document.querySelectorAll('#retry, #detect-location, #location-form button[type="submit"]')) button.disabled = value;
  $('method').disabled = value;
}

class RequestError extends Error {}
async function requestJSON(url, provider) {
  const cooldown = read(`cooldown:${provider}`, 0);
  if (Date.now() < cooldown) throw new RequestError('Service is taking a break. Please retry after ' + new Date(cooldown).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + '.');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if ([402, 403, 429].includes(response.status)) {
      const retry = response.headers.get('Retry-After');
      const retryAt = retry && /^\d+$/.test(retry) ? Date.now() + Number(retry) * 1000 : Date.parse(retry);
      write(`cooldown:${provider}`, Math.max(Date.now() + 60000, Number.isFinite(retryAt) ? retryAt : Date.now() + 5 * 60000));
      throw new RequestError('Service is temporarily limited. Saved times are used when available. Please try again later.');
    }
    if (!response.ok) throw new RequestError('Could not reach the service. Please try again.');
    return await response.json();
  } finally { clearTimeout(timeout); }
}

function locationKey(location) {
  return location.mode === 'auto' ? `${location.latitude.toFixed(3)},${location.longitude.toFixed(3)}` : `${location.city.toLowerCase()},${location.country.toLowerCase()}`;
}
function showLocation() {
  const location = state.location;
  $('location-name').textContent = location.city || 'Current location';
  $('location-detail').textContent = [location.country, location.mode === 'manual' ? 'Selected location' : 'Device location'].filter(Boolean).join(' · ');
  $('city-input').value = location.city || '';
  $('country-input').value = location.country || '';
}
async function detectLocation() {
  state.locationNotice = '';
  const position = await new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject, {
    enableHighAccuracy: false, timeout: 10000, maximumAge: 0
  }));
  const { latitude, longitude } = position.coords;
  state.location = { mode: 'auto', latitude, longitude, updated: Date.now() };
  state.timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  write('salaat:location', state.location);
  showLocation();
  // Prayer times use coordinates directly. Reverse geocoding is only a label.
  const currentLocation = state.location;
  const labels = requestJSON(`https://api.bigdatacloud.net/data/reverse-geocode-client?${new URLSearchParams({ latitude, longitude, localityLanguage: 'en' })}`, 'location')
    .then(data => {
      if (state.location !== currentLocation) return;
      currentLocation.city = data.city || data.locality || data.principalSubdivision || '';
      currentLocation.country = data.countryName || '';
      if (!currentLocation.city) throw new Error('Missing city');
      write('salaat:location', currentLocation);
      showLocation();
    }).catch(() => {
      if (state.location !== currentLocation) return;
      state.locationNotice = 'City name unavailable. Prayer times still use your device location.';
      notice();
    });
  await Promise.allSettled([loadTimes(), labels]);
}

function validateSchedule(data) {
  if (data.code !== 200 || !data.data?.meta?.timezone) throw new RequestError('Prayer times are unavailable for this location. Check the city and country.');
  for (const name of [...U.prayers, 'Sunrise']) U.minutes(data.data.timings?.[name]);
  // Validate the timezone before saving any API result.
  U.dateKey(new Date(), data.data.meta.timezone);
  return { timings: data.data.timings, timezone: data.data.meta.timezone };
}
async function scheduleFor(day, location, method) {
  const key = `salaat:times:${locationKey(location)}:${method}:${day}`;
  const cached = read(key);
  if (cached?.timings && cached?.timezone) {
    try { return { ...validateSchedule({ code: 200, data: { timings: cached.timings, meta: { timezone: cached.timezone } } }), cached: true }; } catch { /* Fetch a valid replacement. */ }
  }
  const params = new URLSearchParams({ method });
  let endpoint = 'timingsByCity';
  if (location.mode === 'auto') {
    endpoint = 'timings';
    params.set('latitude', location.latitude);
    params.set('longitude', location.longitude);
  } else {
    params.set('city', location.city);
    params.set('country', location.country);
  }
  const apiDate = day.split('-').reverse().join('-');
  const result = validateSchedule(await requestJSON(`https://api.aladhan.com/v1/${endpoint}/${apiDate}?${params}`, 'prayers'));
  write(key, result);
  // Bound storage to a week of schedules rather than growing on every day/method.
  try {
    const cutoff = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
    for (const storedKey of Object.keys(localStorage)) if (storedKey.startsWith('salaat:times:') && storedKey.slice(-10) < cutoff) localStorage.removeItem(storedKey);
  } catch { /* Cache maintenance is optional. */ }
  return { ...result, cached: false };
}

async function loadTimes() {
  if (!state.location) return;
  const revision = ++state.revision;
  const location = state.location;
  const method = $('method').value;
  busy(true);
  state.scheduleNotice = '';
  state.today = null;
  state.tomorrow = null;
  resetSchedule();
  notice();
  try {
    let day = U.dateKey(new Date(), state.timezone);
    let today = await scheduleFor(day, location, method);
    if (revision !== state.revision) return;
    const localDay = U.dateKey(new Date(), today.timezone);
    if (localDay !== day) { day = localDay; today = await scheduleFor(day, location, method); }
    if (revision !== state.revision) return;
    state.timezone = today.timezone;
    state.day = day;
    state.today = today.timings;
    state.cached = today.cached;
    render();
    try {
      const tomorrow = await scheduleFor(U.addDay(day), location, method);
      if (revision !== state.revision) return;
      state.tomorrow = tomorrow.timings;
    } catch {
      if (revision !== state.revision) return;
      state.scheduleNotice = "Today's times are ready. Tomorrow's Fajr is unavailable; retry later.";
    }
    render();
  } catch (error) {
    if (revision !== state.revision) return;
    state.scheduleNotice = error instanceof RequestError ? error.message : 'Unable to load prayer times. Check your connection and retry.';
    $('next-name').textContent = 'A little pause';
    $('countdown').textContent = 'Retry or choose a city to get started.';
  } finally { if (revision === state.revision) { busy(false); notice(); } }
}
function resetSchedule() {
  for (const name of [...U.prayers, 'Sunrise']) $(name.toLowerCase()).textContent = '—';
  $('next-name').textContent = '—';
  $('next-time').textContent = '—';
  $('countdown').textContent = 'Getting your prayer times…';
  $('next-day').textContent = '';
  $('data-source').textContent = 'Times by Aladhan';
  for (const row of document.querySelectorAll('.prayer-row')) {
    row.classList.remove('is-next'); row.removeAttribute('aria-current'); row.querySelector('.row-tag').textContent = '';
  }
}
function render() {
  const now = new Date();
  $('today-date').textContent = new Intl.DateTimeFormat('en', { timeZone: state.timezone, month: 'short', day: 'numeric' }).format(now);
  if (!state.today) return;
  for (const name of [...U.prayers, 'Sunrise']) $(name.toLowerCase()).textContent = U.formatTime(state.today[name]);
  const next = U.nextPrayer(state.today, state.tomorrow, now, state.timezone);
  for (const row of document.querySelectorAll('.prayer-row')) {
    const active = Boolean(next && !next.tomorrow && row.dataset.prayer === next.name);
    row.classList.toggle('is-next', active);
    if (active) row.setAttribute('aria-current', 'true'); else row.removeAttribute('aria-current');
    row.querySelector('.row-tag').textContent = active ? 'Next' : '';
  }
  $('next-name').textContent = next?.name || 'Fajr';
  $('next-time').textContent = next ? U.formatTime(next.time) : '—';
  $('next-day').textContent = next?.tomorrow || !next ? 'Tomorrow' : '';
  if (next) {
    const total = Math.ceil(next.remaining);
    const hours = Math.floor(total / 60), minutes = total % 60;
    $('countdown').textContent = `In ${hours ? `${hours}h ` : ''}${minutes}m · time to reconnect`;
  } else $('countdown').textContent = "Tomorrow's times are not available yet.";
  $('data-source').textContent = `${state.cached ? 'Saved today · ' : ''}Times by Aladhan`;
}

function locationError(error) {
  state.locationNotice = error.code === 1 ? 'Location access is off. Enter your city, or enable location access and retry.' : 'Could not detect your location. Enter your city or try again.';
  if (!state.location) {
    $('location-name').textContent = 'Where do you pray?';
    $('location-detail').textContent = 'Choose a city to get started';
    $('next-name').textContent = 'Welcome';
    $('countdown').textContent = 'Add your location for daily prayer times.';
  }
  $('location-form').hidden = false;
  notice();
}
async function useDeviceLocation() {
  busy(true);
  try { await detectLocation(); $('location-form').hidden = true; }
  catch (error) { locationError(error); if (state.location && !state.today) await loadTimes(); }
  finally { busy(false); }
}
$('edit-location').addEventListener('click', () => { $('location-form').hidden = !$('location-form').hidden; if (!$('location-form').hidden) $('city-input').focus(); });
$('close-location').addEventListener('click', () => { $('location-form').hidden = true; });
$('detect-location').addEventListener('click', useDeviceLocation);
$('location-form').addEventListener('submit', async event => {
  event.preventDefault();
  const city = $('city-input').value.trim(), country = $('country-input').value.trim();
  if (!city || !country) return;
  state.location = { mode: 'manual', city, country, updated: Date.now() };
  state.locationNotice = '';
  write('salaat:location', state.location);
  showLocation();
  $('location-form').hidden = true;
  await loadTimes();
});
$('method').addEventListener('change', () => { write('salaat:method', $('method').value); loadTimes(); });
$('retry').addEventListener('click', () => state.location ? loadTimes() : useDeviceLocation());

async function init() {
  let legacyMethod;
  try { legacyMethod = localStorage.getItem('selectedValue'); } catch { /* Default below. */ }
  const method = String(read('salaat:method', legacyMethod ?? '1'));
  $('method').value = [...$('method').options].some(option => option.value === method) ? method : '1';
  const saved = read('salaat:location');
  if (saved && ((saved.mode === 'manual' && typeof saved.city === 'string' && typeof saved.country === 'string') ||
    (saved.mode === 'auto' && Number.isFinite(saved.latitude) && Number.isFinite(saved.longitude) && Math.abs(saved.latitude) <= 90 && Math.abs(saved.longitude) <= 180))) state.location = saved;
  render();
  if (state.location) {
    showLocation();
    if (state.location.mode === 'manual' || Date.now() - state.location.updated < LOCATION_TTL) await loadTimes();
    else await useDeviceLocation();
  } else await useDeviceLocation();
}
init();
setInterval(() => {
  if (state.busy || !state.today) return;
  if (U.dateKey(new Date(), state.timezone) !== state.day) loadTimes();
  else render();
}, 1000);
