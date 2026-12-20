# Salaat 3.0 · Prayer times

A Chrome extension that keeps your daily prayers a click away.

[Get Salaat on the Chrome Web Store](https://chromewebstore.google.com/detail/salaat-prayer-times/abdmibnfefhnpmcjbekbdlmhfhajfdkb)

## Features

- A compact ivory and forest-green popup with today's five prayer times and sunrise.
- Next-prayer highlighting and a live countdown, including tomorrow's Fajr after Isha.
- Automatic device location, or manual city and country entry.
- Seven calculation methods, with your selection saved across sessions.
- Daily schedules cached by location, calculation method, and date.
- Timezone-aware dates and countdowns, including daylight saving changes.

## Location and reliability

Prayer times come from [Aladhan](https://aladhan.com/prayer-times-api). Automatic mode sends the device's coordinates directly to the timings endpoint, so prayer times do not depend on reverse geocoding.

[BigDataCloud's free client-side reverse geocoding API](https://www.bigdatacloud.com/docs/article/fair-use-policy-for-free-client-side-reverse-geocoding-api) supplies the city label. No API key is needed. This endpoint must be called from the user's device with its current, consented coordinates; the extension requests a fresh device position before using it. A failed city lookup leaves coordinate-based prayer times working. The previous geocode.xyz dependency has been removed.

Automatic locations are cached for 30 minutes to avoid unnecessary requests. To refresh immediately, click the pencil beside the location, then **Use my location**. If device location is denied or unavailable, enter a city and country. Manual locations remain selected until changed.

Network requests time out, and HTTP 402/403/429 responses trigger a persistent cooldown that respects `Retry-After` (five minutes by default). Retrying or reopening the popup does not repeatedly hit a throttled provider. Valid cached schedules for the requested day/location/method remain usable offline. Expired schedules are never displayed as today's times. Cache entries older than a week are removed when new schedules are saved.

## Privacy

Location and settings are stored locally in the extension's browser storage. In automatic mode, coordinates are sent to Aladhan for prayer times and to BigDataCloud for the city label. BigDataCloud describes its use of coordinate and network signals in its [free API explanation](https://www.bigdatacloud.com/docs/article/why-is-reverse-geocoding-api-free). Manual mode sends the entered city and country to Aladhan. There is no application backend or analytics. No location request is sent when a recently saved automatic location or a manual location can be used.

## Local development

1. Open `chrome://extensions` and enable **Developer mode**.
2. Click **Load unpacked** and select this repository.
3. Open Salaat from the toolbar. After editing files, click **Reload** on its extension card and reopen the popup.

No build step or dependencies are required. Chrome may ask you to approve the changed API host permission when updating an existing installation.

Run regression tests with Node.js 18 or newer:

```sh
node --test tests/*.test.js
```

Tests cover time formatting, timezones, midnight and daylight saving changes, device and manual locations, API failures, rate-limit cooldowns, calculation-method changes, and cache reuse. API responses and device coordinates in these tests are fixtures.

[Version history](VERSION-HISTORY.md) · [Feedback](https://forms.gle/2ME4Aq1DxfaecRda6)
