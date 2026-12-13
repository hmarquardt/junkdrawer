/* Wildlife Field Recorder — Adaptive Quick Markers Hardening & Regression Suite
 *
 * Covers:
 * A. Road-cruising GPS integrity, bounding outing-track interpolation, & contamination guards
 * B. Deployed-style HTTP + Service Worker 100% offline reload & reconnect sync
 * C. Authentication regression, account isolation, & late-response race guards
 * D. Race-proof targeted Undo & sync/tombstone integrity
 * E. Field usability, touch scroll guard, debounce, 320px dark/light layout, & badge dedup
 */
const { test, expect } = require('@playwright/test');
const path = require('path');
const fs = require('fs');
const http = require('http');

if (process.env.WFR_BROWSER === 'webkit') {
  test.use({ browserName: 'webkit', headless: true, actionTimeout: 45000, navigationTimeout: 45000 });
} else {
  test.use({ channel: 'chrome', headless: true, actionTimeout: 45000, navigationTimeout: 45000 });
}

const ROOT_DIR = process.cwd();
const PAGE_URL = `file://${path.resolve(ROOT_DIR, 'wildlife-field-recorder.html')}`;
const TILE_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64'
);
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, PATCH, DELETE, OPTIONS',
  'access-control-allow-headers': 'authorization, content-type, x-filename, x-file-id, x-record-id, x-resource'
};

/* ---------- shared helpers ---------- */

function blockExternal(page) {
  return page.route(/openrouter\.ai|analytics|open-meteo\.com|nominatim\.openstreetmap\.org|api\.gbif\.org/, route => {
    const url = route.request().url();
    if (/analytics-lite\.js|lab\.aismallbizguru\.com|analytics\.aismallbizguru\.com/.test(url)) {
      return route.fulfill({ status: 204, body: '' });
    }
    if (/open-meteo\.com/.test(url)) {
      return route.fulfill({ status: 503, headers: CORS, body: '{}' });
    }
    return route.abort();
  });
}

function collectErrors(page) {
  const errors = [];
  page.on('pageerror', e => {
    const msg = e && e.message ? e.message : String(e || '');
    if (/open-meteo\.com[\s\S]*due to access control checks/i.test(msg)) return;
    errors.push(msg);
  });
  page.on('console', m => {
    if (m.type() === 'error') {
      const txt = m.text();
      if (/ERR_FAILED|ERR_INTERNET_DISCONNECTED|analytics|tile\.openstreetmap|Failed to load resource|open-meteo\.com[\s\S]*due to access control checks/i.test(txt)) return;
      errors.push(txt);
    }
  });
  return errors;
}

async function mockTiles(page, { fail = false } = {}) {
  await page.route('**tile.openstreetmap.org/**', route =>
    fail ? route.abort() : route.fulfill({ status: 200, contentType: 'image/png', body: TILE_PNG })
  );
}

async function installMockGeolocation(page, { fail = false, initialFix = null } = {}) {
  await page.addInitScript(({ fail, initialFix }) => {
    const state = { watches: 0, clears: [], success: null, failure: null, fail, nextCurrentFix: initialFix };
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        watchPosition(success, failure) {
          state.watches++;
          state.success = success;
          state.failure = failure;
          if (state.fail && failure) {
            setTimeout(() => failure({ code: 2, message: 'Position unavailable' }), 0);
          }
          return 700 + state.watches;
        },
        clearWatch(id) {
          state.clears.push(id);
        },
        getCurrentPosition(success, failure) {
          if (state.fail && !state.nextCurrentFix) {
            if (failure) failure({ code: 2, message: 'Position unavailable' });
            return;
          }
          const f = state.nextCurrentFix || { latitude: 38.368, longitude: -87.768, accuracy: 8, timestamp: Date.now() };
          success({
            timestamp: f.timestamp || Date.now(),
            coords: {
              latitude: f.latitude,
              longitude: f.longitude,
              accuracy: f.accuracy ?? 8,
              altitude: null,
              altitudeAccuracy: null,
              heading: null,
              speed: f.speed ?? null
            }
          });
        }
      }
    });
    window.__geoState = state;
    window.__setNextCurrentPosition = fix => {
      state.nextCurrentFix = fix;
    };
    window.__emitGeo = (timestamp, latitude, longitude, accuracy = 8, extras = {}) => {
      if (state.success) {
        state.success({
          timestamp,
          coords: {
            latitude,
            longitude,
            accuracy,
            altitude: null,
            altitudeAccuracy: null,
            heading: null,
            speed: null,
            ...extras
          }
        });
      }
    };
  }, { fail, initialFix });
}

async function waitFor(page, predicate, arg = undefined, timeout = 20000) {
  const start = Date.now();
  for (;;) {
    if (await page.evaluate(predicate, arg)) return;
    if (Date.now() - start > timeout) {
      throw new Error('waitFor timeout: ' + predicate.toString().slice(0, 140));
    }
    await page.waitForTimeout(80);
  }
}

async function openCapture(page, { url = PAGE_URL, viewport = { width: 390, height: 844 } } = {}) {
  if (viewport) await page.setViewportSize(viewport);
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.__WFR_TEST__ && !!window.__WFR_TEST__.getQuickMarkerState().resolved);
  await page.evaluate(() => document.querySelector('nav#tabs button[data-tab="capture"]').click());
  await expect(page.locator('#tab-capture')).toHaveClass(/active/);
}

async function jsonResponse(route, status, body) {
  return route.fulfill({
    status,
    headers: { ...CORS, 'content-type': 'application/json' },
    body: JSON.stringify(body)
  });
}

function startStaticWfrServer() {
  const files = {
    '/wildlife-field-recorder.html': { file: 'wildlife-field-recorder.html', type: 'text/html; charset=utf-8' },
    '/wfr-quick-markers-catalog.js': { file: 'wfr-quick-markers-catalog.js', type: 'application/javascript; charset=utf-8' },
    '/wfr-quick-markers-engine.js': { file: 'wfr-quick-markers-engine.js', type: 'application/javascript; charset=utf-8' },
    '/wfr-sw.js': { file: 'wfr-sw.js', type: 'application/javascript; charset=utf-8' }
  };
  const server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
    if (reqUrl.pathname === '/analytics-lite.js') {
      res.writeHead(200, { 'content-type': 'application/javascript; charset=utf-8' });
      res.end('/* test stub */');
      return;
    }
    const spec = files[reqUrl.pathname];
    if (!spec) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const content = fs.readFileSync(path.resolve(ROOT_DIR, spec.file));
    res.writeHead(200, {
      'content-type': spec.type,
      'cache-control': 'no-cache'
    });
    res.end(content);
  });
  return new Promise((resolve, reject) => {
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

/* =========================================================================
   A. Road-Cruising GPS Integrity & Contamination Guards
   ========================================================================= */
test.describe('Hardening A — Road-Cruising GPS Integrity & Contamination Guards', () => {
  test('QM-HARD-A1: movement-aware GPS validity accepts fresh/walking fixes and rejects 45 mph driving & low-accuracy fixes without stale leaks', async ({ page }) => {
    const errors = collectErrors(page);
    await blockExternal(page);
    await installMockGeolocation(page, { fail: true });
    await openCapture(page);

    const now = Date.parse('2026-12-13T18:00:00Z');
    await page.evaluate(async t => {
      const T = window.__WFR_TEST__;
      T.setQuickMarkerClockOverride(t);
      T.setQuickMarkerDebounceMs(0);

      // 1) 45 mph driving (20.1168 m/s), 30s old -> REJECTED
      T.setQuickMarkerLastFix({ latitude: 38.368, longitude: -87.768, accuracyMeters: 10, speed: 20.1168, timestamp: t - 30000 });
      await T.captureQuickMarkerSighting('bald_eagle');

      // 2) Fresh fix inside thresholds (3s old without speed -> 33.6m < 50m disp, 15m accuracy) -> ok
      T.setQuickMarkerLastFix({ latitude: 38.369, longitude: -87.767, accuracyMeters: 15, timestamp: t - 3000 });
      await T.captureQuickMarkerSighting('vulture');

      // 3) Walking (1.5 m/s), 20s old -> cached_recent
      T.setQuickMarkerLastFix({ latitude: 38.370, longitude: -87.766, accuracyMeters: 10, speed: 1.5, timestamp: t - 20000 });
      await T.captureQuickMarkerSighting('turtle');

      // 4) Low accuracy (150m), 3s old -> REJECTED
      T.setQuickMarkerLastFix({ latitude: 38.371, longitude: -87.765, accuracyMeters: 150, speed: 0, timestamp: t - 3000 });
      await T.captureQuickMarkerSighting('snake');
    }, now);

    const rows = await page.evaluate(async () => window.__WFR_TEST__.db.observations.toArray());
    const byId = new Map(rows.map(o => [o.quickMarkerId, o]));

    const driving = byId.get('bald_eagle');
    expect(driving.gpsStatus).toBe('unavailable');
    expect(driving.latitude).toBeNull();
    expect(driving.longitude).toBeNull();
    expect(driving.gpsProvenance.isStale).toBe(true);
    expect(driving.gpsProvenance.source).toBe('rejected_stale_or_low_quality');
    expect(driving.weatherStatus).toBe('missing-location');

    const fresh = byId.get('vulture');
    expect(fresh.gpsStatus).toBe('ok');
    expect(fresh.latitude).toBeCloseTo(38.369, 5);
    expect(fresh.longitude).toBeCloseTo(-87.767, 5);
    expect(fresh.gpsProvenance.isStale).toBe(false);

    const walking = byId.get('turtle');
    expect(walking.gpsStatus).toBe('cached_recent');
    expect(walking.latitude).toBeCloseTo(38.370, 5);
    expect(walking.gpsProvenance.isCached).toBe(true);
    expect(walking.gpsProvenance.isStale).toBe(false);
    expect(walking.gpsProvenance.movementRegime).toBe('walking');

    const lowAcc = byId.get('snake');
    expect(lowAcc.gpsStatus).toBe('unavailable');
    expect(lowAcc.latitude).toBeNull();
    expect(lowAcc.longitude).toBeNull();
    expect(lowAcc.gpsProvenance.isStale).toBe(true);
    expect(lowAcc.gpsProvenance.reason).toBe('accuracy_too_low');
    expect(errors).toEqual([]);
  });

  test('QM-HARD-A2: bounding outing-track interpolation recovers unavailable taps cleanly and rejects wide >30s or implausible-speed gaps', async ({ page }) => {
    const errors = collectErrors(page);
    await blockExternal(page);
    await installMockGeolocation(page);
    await openCapture(page);

    const t0 = Date.parse('2026-12-13T18:10:00Z');
    const result = await page.evaluate(async tapTime => {
      const T = window.__WFR_TEST__;
      T.setQuickMarkerDebounceMs(0);
      T.setQuickMarkerClockOverride(tapTime);

      const outing = await T.startOuting();
      const oid = outing.localOutingId;

      // Case 1: Trustworthy bounding track points at (tapTime - 8s) and (tapTime + 8s), ~89m apart (<=150m), <=15s from tap.
      // Emit pre-tap point with driving speed 20 m/s so 8s displacement (160m > 120m) forces initial snapshot to 'unavailable'
      // while persisting the exact breadcrumb in outingPoints.
      window.__emitGeo(tapTime - 8000, 38.3680, -87.7680, 8, { speed: 20 });
      await new Promise(r => setTimeout(r, 80));
      const obsValid = await T.captureQuickMarkerSighting('bald_eagle');

      // Post-tap bounding point at tapTime + 8s (~89m north)
      window.__emitGeo(tapTime + 8000, 38.3688, -87.7680, 8, { speed: 5.5 });
      await new Promise(r => setTimeout(r, 150));
      const validAfter = await T.db.observations.get(obsValid.localId);

      // Case 2: Gap > 30s (tap2 at tap2Time, points at -20s and +20s => 40s gap) -> must NOT interpolate
      const tap2Time = tapTime + 120000;
      T.setQuickMarkerClockOverride(tap2Time);
      window.__emitGeo(tap2Time - 20000, 38.3700, -87.7680, 8, { speed: null });
      await new Promise(r => setTimeout(r, 80));
      const obsWideGap = await T.captureQuickMarkerSighting('vulture');
      window.__emitGeo(tap2Time + 20000, 38.3708, -87.7680, 8, { speed: 2 });
      await new Promise(r => setTimeout(r, 150));
      const wideGapAfter = await T.db.observations.get(obsWideGap.localId);

      // Case 3: Post-tap track jumps too far/fast (>250m in 11s => >22 m/s > 20 m/s limit) -> must NOT interpolate
      const tap3Time = tapTime + 240000;
      T.setQuickMarkerClockOverride(tap3Time);
      window.__emitGeo(tap3Time - 7000, 38.3720, -87.7680, 8, { speed: 22 }); // 7*22=154m > 120m -> unavailable at tap
      await new Promise(r => setTimeout(r, 80));
      const obsTooFast = await T.captureQuickMarkerSighting('turtle');
      window.__emitGeo(tap3Time + 4000, 38.3750, -87.7680, 8, { speed: 25 }); // ~333m in 11s = 30.3 m/s
      await new Promise(r => setTimeout(r, 150));
      const tooFastAfter = await T.db.observations.get(obsTooFast.localId);

      return { oid, validBefore: obsValid, validAfter, wideGapAfter, tooFastAfter, tapTime };
    }, t0);

    expect(result.validBefore.gpsStatus).toBe('unavailable');
    expect(result.validBefore.latitude).toBeNull();
    expect(result.validAfter.gpsStatus).toBe('interpolated');
    expect(result.validAfter.gpsProvenance.source).toBe('outing_track_interpolated');
    expect(result.validAfter.latitude).toBeCloseTo(38.3684, 4);
    expect(result.validAfter.longitude).toBeCloseTo(-87.7680, 4);
    expect(result.validAfter.createdAt).toBe(result.tapTime);
    expect(result.validAfter.startedAt).toBe(result.tapTime);

    expect(result.wideGapAfter.gpsStatus).toBe('unavailable');
    expect(result.wideGapAfter.latitude).toBeNull();
    expect(result.wideGapAfter.longitude).toBeNull();

    expect(result.tooFastAfter.gpsStatus).toBe('unavailable');
    expect(result.tooFastAfter.latitude).toBeNull();
    expect(result.tooFastAfter.longitude).toBeNull();
    expect(errors).toEqual([]);
  });

  test('QM-HARD-A3: non-outing late async geolocation rejects displaced fix, and exports/maps/adaptive exclude untrustworthy coordinates', async ({ page }) => {
    const errors = collectErrors(page);
    await blockExternal(page);
    await mockTiles(page);
    await installMockGeolocation(page, { fail: true });
    await openCapture(page);

    const now = Date.parse('2026-12-13T18:20:00Z');
    // 1) Non-outing late async geolocation returning a fix 10s later & >400m displaced -> rejected
    await page.evaluate(async t => {
      const T = window.__WFR_TEST__;
      T.setQuickMarkerClockOverride(t);
      T.setQuickMarkerLastFix(null);
      window.__setNextCurrentPosition({
        latitude: 38.3720,
        longitude: -87.7680,
        accuracy: 8,
        speed: 1.0,
        timestamp: t + 10000
      });
      await T.captureQuickMarkerSighting('bald_eagle');
    }, now);
    await page.waitForTimeout(150);

    const lateRejected = await page.evaluate(async () => (await window.__WFR_TEST__.db.observations.toArray())[0]);
    expect(lateRejected.gpsStatus).toBe('unavailable');
    expect(lateRejected.latitude).toBeNull();
    expect(lateRejected.gpsProvenance.asyncFixRejected).toBe(true);

    // Clear mock getCurrentPosition override so opening capture map does not populate captureMapLastFix with Gibson Lake coords
    await page.evaluate(() => window.__setNextCurrentPosition(null));

    // 2) Contamination guard: seed Gibson Lake untrustworthy observations vs 1 trustworthy general observation
    await page.click('#capture-map-toggle');
    await waitFor(page, () => window.__WFR_TEST__.getCaptureMapState().initialized);

    const contamination = await page.evaluate(async () => {
      const T = window.__WFR_TEST__;
      const sessionNow = Date.now() + 120000;
      T.setQuickMarkerClockOverride(sessionNow);
      await T.db.observations.clear();
      // 3 untrustworthy observations inside Gibson Lake coords, plus 1 trustworthy observation far outside areas
      const badUnavailable = {
        localId: 'bad-unavail', createdAt: sessionNow - 30000, startedAt: sessionNow - 30000,
        subjectCommonName: 'Cormorant', category: 'bird',
        latitude: null, longitude: null, gpsStatus: 'unavailable', submitStatus: 'ready'
      };
      const badStale = {
        localId: 'bad-stale', createdAt: sessionNow - 20000, startedAt: sessionNow - 20000,
        subjectCommonName: 'Cormorant', category: 'bird',
        latitude: 38.385, longitude: -87.720, accuracyMeters: 10,
        gpsStatus: 'cached_stale', gpsProvenance: { isStale: true }, submitStatus: 'ready'
      };
      const badAcc = {
        localId: 'bad-acc', createdAt: sessionNow - 10000, startedAt: sessionNow - 10000,
        subjectCommonName: 'Cormorant', category: 'bird',
        latitude: 38.385, longitude: -87.720, accuracyMeters: 300,
        gpsStatus: 'ok', submitStatus: 'ready'
      };
      const goodObs = {
        localId: 'good-obs', createdAt: sessionNow - 5000, startedAt: sessionNow - 5000,
        subjectCommonName: 'Great Blue Heron', category: 'bird',
        latitude: 39.500, longitude: -86.500, accuracyMeters: 9,
        gpsStatus: 'ok', submitStatus: 'ready'
      };
      await T.db.observations.bulkPut([badUnavailable, badStale, badAcc, goodObs]);

      const cfg = T.getQuickMarkerState().config;
      cfg.mode = 'adaptive';
      cfg.selectedAreaId = 'auto';
      cfg.lastSlotIds = [];
      await T.saveQuickMarkerConfig(cfg);
      T.setQuickMarkerLastFix(null);
      await T.refreshQuickMarkers({ force: true });
      await T.captureMapRefreshSightings();

      return {
        trustFlags: [badUnavailable, badStale, badAcc, goodObs].map(o => ({
          id: o.localId,
          appTrustworthy: T.isObservationLocationTrustworthy(o),
          engineTrustworthy: T.WFRQuickMarkersEngine.hasTrustworthyLocation(o)
        })),
        resolvedAreaId: T.getQuickMarkerState().resolved.area.id,
        resolvedAreaSource: T.getQuickMarkerState().resolved.area.resolutionSource,
        captureMapIds: T.getCaptureMapState().sightingIds
      };
    });

    expect(contamination.trustFlags).toEqual([
      { id: 'bad-unavail', appTrustworthy: false, engineTrustworthy: false },
      { id: 'bad-stale', appTrustworthy: false, engineTrustworthy: false },
      { id: 'bad-acc', appTrustworthy: false, engineTrustworthy: false },
      { id: 'good-obs', appTrustworthy: true, engineTrustworthy: true }
    ]);
    // Must NOT infer Gibson Lake from badStale or badAcc
    expect(contamination.resolvedAreaId).toBe('general');
    expect(contamination.captureMapIds).toEqual(['good-obs']);

    // Map tab & GeoJSON / GPX exports must include ONLY good-obs
    await page.evaluate(() => document.querySelector('nav#tabs button[data-tab="map"]').click());
    await page.waitForTimeout(150);

    const [geoDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.click('#map-export-geojson')
    ]);
    const geoJson = JSON.parse(fs.readFileSync(await geoDownload.path(), 'utf8'));
    const pointFeatures = geoJson.features.filter(f => f.geometry && f.geometry.type === 'Point');
    expect(pointFeatures).toHaveLength(1);
    expect(pointFeatures[0].properties.localId).toBe('good-obs');

    const [gpxDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.click('#map-export-gpx')
    ]);
    const gpxXml = fs.readFileSync(await gpxDownload.path(), 'utf8');
    expect((gpxXml.match(/<trkpt /g) || [])).toHaveLength(1);
    expect(gpxXml).toContain('lat="39.5"');
    expect(gpxXml).not.toContain('38.385');
    expect(errors).toEqual([]);
  });
});

/* =========================================================================
   B. Deployed-Style HTTP + Service Worker Offline Reload
   ========================================================================= */
test.describe('Hardening B — Deployed HTTP + Service Worker Offline Reload', () => {
  test('QM-HARD-B1: SW caches shell + modules, reloads 100% offline with stopped server, captures & restores active outing, then syncs on reconnect', async ({ page, context }) => {
    test.skip(process.env.WFR_BROWSER === 'webkit', 'WebKit headless does not reliably support localhost Service Worker offline reload');
    const errors = collectErrors(page);
    await blockExternal(page);
    await installMockGeolocation(page);

    const { server, baseUrl } = await startStaticWfrServer();
    let cflabPosts = [];
    await page.route('**/cflab.aismallbizguru.com/**', async route => {
      const req = route.request();
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
      const url = req.url();
      if (url.endsWith('/api/auth/login')) {
        return jsonResponse(route, 200, { token: 'cflu_sw_test', user: { id: 'sw-u1', email: 'sw@example.com' } });
      }
      if (url.endsWith('/api/auth/me')) {
        return jsonResponse(route, 200, { user: { id: 'sw-u1', email: 'sw@example.com' } });
      }
      if (url.includes('/resources/observations/records')) {
        if (req.method() === 'GET') return jsonResponse(route, 200, { records: [] });
        if (req.method() === 'POST') {
          cflabPosts.push(req.postDataJSON());
          return jsonResponse(route, 201, { id: 'remote-sw-1' });
        }
      }
      return jsonResponse(route, 200, { records: [] });
    });

    try {
      await openCapture(page, { url: `${baseUrl}/wildlife-field-recorder.html` });

      // Wait for Service Worker registration & precache of HTML + catalog + engine
      const swStatus = await page.evaluate(async () => {
        const reg = await navigator.serviceWorker.ready;
        const versionStatus = window.__WFR_TEST__.getQuickMarkerModuleVersionStatus();
        const cacheNames = await caches.keys();
        const shellName = cacheNames.find(n => n.startsWith('junkdrawer-wfr-shell-'));
        const cachedUrls = shellName ? (await (await caches.open(shellName)).keys()).map(r => r.url) : [];
        return { scope: reg.scope, active: !!reg.active, versionStatus, cachedUrls };
      });
      expect(swStatus.active).toBe(true);
      expect(swStatus.versionStatus.matches).toBe(true);
      expect(swStatus.cachedUrls.some(u => u.endsWith('/wildlife-field-recorder.html'))).toBe(true);
      expect(swStatus.cachedUrls.some(u => u.includes('wfr-quick-markers-catalog.js'))).toBe(true);
      expect(swStatus.cachedUrls.some(u => u.includes('wfr-quick-markers-engine.js'))).toBe(true);

      // Sign in while online so token persists across offline reload for later reconnect sync
      await page.evaluate(() => document.querySelector('nav#tabs button[data-tab="admin"]').click());
      await page.fill('#cfg-auth-email', 'sw@example.com');
      await page.fill('#cfg-auth-password', 'password-123');
      await page.click('#cfg-sign-in');
      await expect(page.locator('#cfg-auth-signed-in')).toBeVisible();
      await page.evaluate(() => document.querySelector('nav#tabs button[data-tab="capture"]').click());

      // Start an outing and record the frozen marker order
      await page.evaluate(async () => {
        const T = window.__WFR_TEST__;
        await T.startOuting();
        window.__emitGeo(Date.now(), 38.368, -87.768, 7);
      });
      await waitFor(page, () => !!window.__WFR_TEST__.getLastTrackerFix());

      const frozenBeforeOffline = await page.locator('#qm-grid button.qm-btn').evaluateAll(els =>
        els.map(el => el.dataset.qmKey)
      );
      expect(frozenBeforeOffline.length).toBe(6);

      // Go 100% offline AND shut down the local HTTP server to prove real Service Worker cache serving
      await context.setOffline(true);
      await new Promise(resolve => server.close(resolve));

      // Capture a sighting while 100% offline
      await page.click('#qm-grid button.qm-btn >> nth=0');
      await waitFor(page, async () => (await window.__WFR_TEST__.db.observations.count()) === 1);
      await expect(page.locator('#qm-toast-sub')).toContainText('Offline');

      // Reload the page while 100% offline & server stopped
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => !!window.__WFR_TEST__ && !!window.__WFR_TEST__.getActiveOuting() && !!window.__WFR_TEST__.getQuickMarkerState().resolved);
      await page.evaluate(() => document.querySelector('nav#tabs button[data-tab="capture"]').click());

      const offlineRestore = await page.evaluate(async () => {
        const T = window.__WFR_TEST__;
        const btns = Array.from(document.querySelectorAll('#qm-grid button.qm-btn'));
        const svgsPresent = btns.every(b => !!b.querySelector('.qm-btn-icon svg'));
        const keys = btns.map(b => b.dataset.qmKey);
        // Verify adaptive calculation engine runs locally offline
        const preview = T.WFRQuickMarkersEngine.resolveQuickMarkers({
          config: T.getQuickMarkerState().config,
          localObservations: await T.db.observations.toArray(),
          remoteObservations: [],
          nowMs: Date.now()
        });
        return {
          versionMatches: T.getQuickMarkerModuleVersionStatus().matches,
          activeOutingId: T.getActiveOuting().localOutingId,
          keys,
          svgsPresent,
          obsCount: await T.db.observations.count(),
          adaptiveMarkerCount: preview.markers.length
        };
      });

      expect(offlineRestore.versionMatches).toBe(true);
      expect(offlineRestore.activeOutingId).toBeTruthy();
      expect(offlineRestore.keys).toEqual(frozenBeforeOffline);
      expect(offlineRestore.svgsPresent).toBe(true);
      expect(offlineRestore.obsCount).toBe(1);
      expect(offlineRestore.adaptiveMarkerCount).toBe(6);
      await expect(page.locator('#qm-context-badge')).toContainText('🔒');

      // Reconnect and verify queued observation submits cleanly to mocked CFLab endpoint
      await context.setOffline(false);
      const synced = await page.evaluate(async () => {
        const T = window.__WFR_TEST__;
        const obs = (await T.db.observations.toArray())[0];
        await T.submitObservation(obs);
        return T.db.observations.get(obs.localId);
      });
      expect(cflabPosts).toHaveLength(1);
      expect(cflabPosts[0].data.observationSource).toBe('quick_marker');
      expect(synced.submitStatus).toBe('submitted');
      expect(synced.backendObservationId).toBe('remote-sw-1');
      expect(errors).toEqual([]);
    } finally {
      await new Promise(resolve => {
        if (!server.listening) return resolve();
        server.close(() => resolve());
      });
    }
  });
});

/* =========================================================================
   C. Authentication Regression & Account Isolation
   ========================================================================= */
test.describe('Hardening C — Authentication Regression & Account Isolation', () => {
  test('QM-HARD-C1: remote history isolates accounts across sign-out, direct switch, and late in-flight responses', async ({ page }) => {
    const errors = collectErrors(page);
    await blockExternal(page);
    await installMockGeolocation(page);

    const now = Date.parse('2026-12-13T18:00:00Z');
    const makeRecords = (species, prefix) => [1, 2, 3, 4].map(i => ({
      id: `${prefix}-${i}`,
      data: {
        createdAt: now - i * 86400000,
        startedAt: now - i * 86400000,
        subjectCommonName: species,
        category: 'bird',
        outingLocalId: `${prefix}-outing-${i}`,
        latitude: 38.368,
        longitude: -87.768
      }
    }));

    let holdNextAcctARecords = false;
    let releaseDelayedAcctARecords = null;

    await page.route('**/cflab.aismallbizguru.com/**', async route => {
      const req = route.request();
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
      const url = req.url();
      const authHeader = req.headers().authorization || '';

      if (url.endsWith('/api/auth/login')) {
        const body = req.postDataJSON();
        if (body.email === 'acct-a@example.com') {
          return jsonResponse(route, 200, { token: 'tok-acct-a', user: { id: 'u-a', email: 'acct-a@example.com' } });
        }
        return jsonResponse(route, 200, { token: 'tok-acct-b', user: { id: 'u-b', email: 'acct-b@example.com' } });
      }
      if (url.endsWith('/api/auth/logout')) {
        return jsonResponse(route, 200, { ok: true });
      }
      if (url.endsWith('/api/auth/me')) {
        if (authHeader.includes('tok-acct-a')) return jsonResponse(route, 200, { user: { id: 'u-a', email: 'acct-a@example.com' } });
        if (authHeader.includes('tok-acct-b')) return jsonResponse(route, 200, { user: { id: 'u-b', email: 'acct-b@example.com' } });
        return jsonResponse(route, 401, { error: 'Unauthorized' });
      }
      if (url.includes('/resources/observations/records')) {
        if (authHeader.includes('tok-acct-a')) {
          if (holdNextAcctARecords) {
            holdNextAcctARecords = false;
            return new Promise(resolve => {
              releaseDelayedAcctARecords = () => resolve(jsonResponse(route, 200, { records: makeRecords('Pelican', 'a-late') }));
            });
          }
          return jsonResponse(route, 200, { records: makeRecords('Pelican', 'a') });
        }
        if (authHeader.includes('tok-acct-b')) {
          return jsonResponse(route, 200, { records: makeRecords('Kingfisher', 'b') });
        }
      }
      return jsonResponse(route, 200, { records: [] });
    });

    await openCapture(page);
    await page.evaluate(async t => {
      const T = window.__WFR_TEST__;
      T.setQuickMarkerClockOverride(t);
      const cfg = T.getQuickMarkerState().config;
      cfg.mode = 'adaptive';
      cfg.lastSlotIds = [];
      await T.saveQuickMarkerConfig(cfg);
    }, now);

    // 1) Sign in as Account A -> loads Account A's Pelican records tagged with Account A's key
    await page.evaluate(() => document.querySelector('nav#tabs button[data-tab="admin"]').click());
    await page.fill('#cfg-auth-email', 'acct-a@example.com');
    await page.fill('#cfg-auth-password', 'pw-a');
    await page.click('#cfg-sign-in');
    await expect(page.locator('#cfg-auth-signed-in')).toBeVisible();
    await waitFor(page, async () => (await window.__WFR_TEST__.db.remoteHistoryCache.count()) === 4);

    const acctAState = await page.evaluate(async () => {
      const T = window.__WFR_TEST__;
      const rows = await T.db.remoteHistoryCache.toArray();
      return {
        acctKey: T.currentRemoteHistoryAccountKey(),
        rowKeys: rows.map(r => r.accountKey),
        markers: T.getQuickMarkerState().resolved.markers.map(m => m.canonicalKey),
        diag: T.getQuickMarkerState().resolved.diagnostics
      };
    });
    expect(acctAState.acctKey).toContain('u-a');
    expect(acctAState.rowKeys.every(k => k === acctAState.acctKey)).toBe(true);
    expect(acctAState.markers).toContain('pelican');
    expect(acctAState.diag.remoteIncludedCount).toBe(4);

    // 2) Signed-out isolation: even if rows exist, signed-out adaptive uses 0 remote observations; signOut clears cache
    await page.evaluate(async () => {
      const T = window.__WFR_TEST__;
      await T.signOut();
      // Inject orphaned cache row while signed out and recompute -> must NOT leak
      await T.persistRemoteHistoryCacheRecords(
        [{ id: 'orphan-1', createdAt: Date.now(), subjectCommonName: 'Pelican', category: 'bird', outingLocalId: 'o1' }],
        'orphaned|acct'
      );
      const cfg = T.getQuickMarkerState().config;
      cfg.lastSlotIds = [];
      await T.saveQuickMarkerConfig(cfg);
      await T.refreshQuickMarkers({ force: true });
    });
    const signedOutCheck = await page.evaluate(() => ({
      diag: window.__WFR_TEST__.getQuickMarkerState().resolved.diagnostics,
      markers: window.__WFR_TEST__.getQuickMarkerState().resolved.markers.map(m => m.canonicalKey)
    }));
    expect(signedOutCheck.diag.remoteIncludedCount).toBe(0);
    expect(signedOutCheck.markers).not.toContain('pelican');

    // 3) Re-login as Account A, then trigger a slow Account A remote sync and switch directly to Account B mid-flight
    await page.fill('#cfg-auth-email', 'acct-a@example.com');
    await page.fill('#cfg-auth-password', 'pw-a');
    await page.click('#cfg-sign-in');
    await expect(page.locator('#cfg-auth-signed-in')).toBeVisible();
    await waitFor(page, async () => (await window.__WFR_TEST__.db.remoteHistoryCache.count()) === 4);

    holdNextAcctARecords = true;
    const inflightPromise = page.evaluate(() => {
      window.__inflightSyncA = window.__WFR_TEST__.syncRemoteHistoryCache({ force: true });
    });
    await inflightPromise;
    await waitFor(page, () => true);
    // Wait until Playwright route has captured Account A's delayed request
    const deadline = Date.now() + 5000;
    while (!releaseDelayedAcctARecords && Date.now() < deadline) {
      await page.waitForTimeout(30);
    }
    expect(typeof releaseDelayedAcctARecords).toBe('function');

    // Direct switch to Account B without signing out first (via signIn() while Account A sync is in flight)
    await page.evaluate(async () => {
      const T = window.__WFR_TEST__;
      const cfg = T.getQuickMarkerState().config;
      cfg.lastSlotIds = [];
      await T.saveQuickMarkerConfig(cfg);
      document.getElementById('cfg-auth-email').value = 'acct-b@example.com';
      document.getElementById('cfg-auth-password').value = 'pw-b';
      await T.signIn();
    });
    await waitFor(page, async () => {
      const rows = await window.__WFR_TEST__.db.remoteHistoryCache.toArray();
      return rows.length === 4 && rows.every(r => r.subjectCommonName === 'Kingfisher');
    });

    // Release delayed Account A response AFTER switching to Account B -> must be discarded!
    releaseDelayedAcctARecords();
    const lateResult = await page.evaluate(async () => window.__inflightSyncA);
    expect(lateResult.status).toBe('discarded_account_changed');

    const acctBState = await page.evaluate(async () => {
      const T = window.__WFR_TEST__;
      const rows = await T.db.remoteHistoryCache.toArray();
      await T.refreshQuickMarkers({ force: true });
      return {
        acctKey: T.currentRemoteHistoryAccountKey(),
        subjects: rows.map(r => r.subjectCommonName),
        rowKeys: rows.map(r => r.accountKey),
        markers: T.getQuickMarkerState().resolved.markers.map(m => m.canonicalKey)
      };
    });
    expect(acctBState.acctKey).toContain('u-b');
    expect(acctBState.subjects.every(s => s === 'Kingfisher')).toBe(true);
    expect(acctBState.rowKeys.every(k => k === acctBState.acctKey)).toBe(true);
    expect(acctBState.markers).toContain('kingfisher');
    expect(acctBState.markers).not.toContain('pelican');
    expect(errors).toEqual([]);
  });

  test('QM-HARD-C2: remote history 500, 401, network abort, and offline never block sign-in, session restore, or Quick Marker capture', async ({ page, context }) => {
    const errors = collectErrors(page);
    await blockExternal(page);
    await installMockGeolocation(page);

    let recordsMode = '500';
    await page.route('**/cflab.aismallbizguru.com/**', async route => {
      const req = route.request();
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
      const url = req.url();
      if (url.endsWith('/api/auth/login')) {
        return jsonResponse(route, 200, { token: 'tok-resilient', user: { id: 'u-res', email: 'res@example.com' } });
      }
      if (url.endsWith('/api/auth/me')) {
        return jsonResponse(route, 200, { user: { id: 'u-res', email: 'res@example.com' } });
      }
      if (url.includes('/resources/observations/records')) {
        if (recordsMode === '500') return jsonResponse(route, 500, { error: 'Internal Server Error' });
        if (recordsMode === '401') return jsonResponse(route, 401, { error: 'Unauthorized' });
        if (recordsMode === 'abort') return route.abort('failed');
      }
      return jsonResponse(route, 200, { records: [] });
    });

    await openCapture(page);

    // Sign in when remote history returns 500 -> sign-in succeeds and Quick Marker capture works immediately
    await page.evaluate(() => document.querySelector('nav#tabs button[data-tab="admin"]').click());
    await page.fill('#cfg-auth-email', 'res@example.com');
    await page.fill('#cfg-auth-password', 'pw-res');
    await page.click('#cfg-sign-in');
    await expect(page.locator('#cfg-auth-signed-in')).toBeVisible();

    const sync500 = await page.evaluate(() => window.__WFR_TEST__.syncRemoteHistoryCache({ force: true }));
    expect(sync500.status).toBe('error');

    recordsMode = '401';
    const sync401 = await page.evaluate(() => window.__WFR_TEST__.syncRemoteHistoryCache({ force: true }));
    expect(sync401.status).toBe('error');

    recordsMode = 'abort';
    const syncAbort = await page.evaluate(() => window.__WFR_TEST__.syncRemoteHistoryCache({ force: true }));
    expect(syncAbort.status).toBe('error');

    // Reload exercises restoreSession while remote history aborts -> session still restores and capture works
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !!window.__WFR_TEST__ && !!window.__WFR_TEST__.getQuickMarkerState().resolved);
    await waitFor(page, () => !!window.__WFR_TEST__.getCurrentUser());
    await page.evaluate(() => document.querySelector('nav#tabs button[data-tab="capture"]').click());

    // Offline check too
    await context.setOffline(true);
    const syncOffline = await page.evaluate(() => window.__WFR_TEST__.syncRemoteHistoryCache({ force: true }));
    expect(syncOffline).toEqual({ status: 'skipped', reason: 'offline' });

    await page.click('#qm-grid button.qm-btn >> nth=0');
    await waitFor(page, async () => (await window.__WFR_TEST__.db.observations.count()) === 1);
    expect(errors).toEqual([]);
  });
});

/* =========================================================================
   D. Race-Proof Targeted Undo & Sync Integrity
   ========================================================================= */
test.describe('Hardening D — Race-Proof Targeted Undo & Sync Integrity', () => {
  test('QM-HARD-D1..D2: immediate Undo and Undo during slow in-flight weather never resurrect records', async ({ page }) => {
    const errors = collectErrors(page);
    await installMockGeolocation(page);

    let releaseWeather = null;
    await page.route(/openrouter\.ai|analytics|nominatim\.openstreetmap\.org|api\.gbif\.org/, route => {
      if (/analytics/.test(route.request().url())) return route.fulfill({ status: 204, body: '' });
      return route.abort();
    });
    await page.route('https://api.open-meteo.com/**', route =>
      new Promise(resolve => {
        releaseWeather = () => resolve(jsonResponse(route, 200, {
          current: { temperature_2m: 58, relative_humidity_2m: 45, wind_speed_10m: 6, weather_code: 1 }
        }));
      })
    );

    await openCapture(page);
    const oid = await page.evaluate(async () => {
      const T = window.__WFR_TEST__;
      const o = await T.startOuting();
      T.setQuickMarkerLastFix({ latitude: 38.368, longitude: -87.768, accuracyMeters: 7, timestamp: Date.now() });
      return o.localOutingId;
    });

    // D1: Immediate Undo
    await page.click('#qm-grid button.qm-btn[data-qm-id="bald_eagle"]');
    await waitFor(page, async () => (await window.__WFR_TEST__.db.observations.count()) === 1);
    await page.click('#qm-undo-btn');
    await waitFor(page, async () => (await window.__WFR_TEST__.db.observations.count()) === 0);

    // Wait for first weather request if any and release it, then reset resolver
    if (releaseWeather) {
      releaseWeather();
      releaseWeather = null;
    }

    const afterImmediate = await page.evaluate(async id => {
      const T = window.__WFR_TEST__;
      const outing = await T.db.outings.get(id);
      await T.refreshQuickMarkers({ force: true, allowDuringActiveOuting: false });
      return {
        obsCount: await T.db.observations.count(),
        outingCount: outing.observationCount,
        activeCount: T.getActiveOuting().observationCount
      };
    }, oid);
    expect(afterImmediate).toEqual({ obsCount: 0, outingCount: 0, activeCount: 0 });

    // D2: Undo during slow in-flight weather enrichment
    await page.click('#qm-grid button.qm-btn[data-qm-id="vulture"]');
    await waitFor(page, async () => (await window.__WFR_TEST__.db.observations.count()) === 1);
    const vultureId = await page.evaluate(async () => (await window.__WFR_TEST__.db.observations.toArray())[0].localId);

    const wDeadline = Date.now() + 5000;
    while (!releaseWeather && Date.now() < wDeadline) await page.waitForTimeout(30);
    expect(typeof releaseWeather).toBe('function');

    await page.click('#qm-undo-btn');
    await waitFor(page, async () => (await window.__WFR_TEST__.db.observations.count()) === 0);

    // Fulfill delayed weather AFTER Undo -> must NOT resurrect observation in IndexedDB
    releaseWeather();
    await page.waitForTimeout(150);

    const resurrected = await page.evaluate(async id => {
      const T = window.__WFR_TEST__;
      return {
        row: await T.db.observations.get(id),
        count: await T.db.observations.count(),
        tombstoned: T.isQuickMarkerTombstoned(id)
      };
    }, vultureId);
    expect(resurrected.row).toBeUndefined();
    expect(resurrected.count).toBe(0);
    expect(resurrected.tombstoned).toBe(true);
    expect(errors).toEqual([]);
  });

  test('QM-HARD-D3..D5: Undo during in-flight POST triggers compensating DELETE, handles already-synced guards, and keeps failed-sync Undo tombstoned', async ({ page, context }) => {
    const errors = collectErrors(page);
    await blockExternal(page);
    await mockTiles(page);
    await installMockGeolocation(page);

    let postMode = 'hold';
    let releaseInflightPost = null;
    let deleteMode = 'ok';
    const backendDeletes = [];
    const remoteRecords = [];

    await page.route('**/cflab.aismallbizguru.com/**', async route => {
      const req = route.request();
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
      const url = req.url();
      if (url.endsWith('/api/auth/login')) {
        return jsonResponse(route, 200, { token: 'tok-undo-sync', user: { id: 'u-undo', email: 'undo@example.com' } });
      }
      if (url.endsWith('/api/auth/me')) {
        return jsonResponse(route, 200, { user: { id: 'u-undo', email: 'undo@example.com' } });
      }
      if (url.includes('/resources/observations/records')) {
        if (req.method() === 'GET') {
          return jsonResponse(route, 200, { records: remoteRecords });
        }
        if (req.method() === 'POST') {
          if (postMode === 'hold') {
            return new Promise(resolve => {
              releaseInflightPost = () => resolve(jsonResponse(route, 201, { id: 'remote-inflight-1' }));
            });
          }
          if (postMode === '500') {
            return jsonResponse(route, 500, { error: 'Server error' });
          }
          return jsonResponse(route, 201, { id: 'remote-synced-2' });
        }
        if (req.method() === 'DELETE') {
          backendDeletes.push(url);
          if (deleteMode === '500') return jsonResponse(route, 500, { error: 'Delete failed' });
          return jsonResponse(route, 200, { deleted: true });
        }
      }
      return jsonResponse(route, 200, { records: [] });
    });

    await openCapture(page);
    await page.click('#capture-map-toggle');
    await waitFor(page, () => window.__WFR_TEST__.getCaptureMapState().initialized);

    await page.evaluate(async () => {
      const T = window.__WFR_TEST__;
      T.setQuickMarkerDebounceMs(0);
      T.setQuickMarkerLastFix({ latitude: 38.368, longitude: -87.768, accuracyMeters: 8, timestamp: Date.now() });
      document.getElementById('cfg-auth-email').value = 'undo@example.com';
      document.getElementById('cfg-auth-password').value = 'pw-undo';
      await T.signIn();
    });

    // D3: Undo during in-flight POST -> compensating DELETE & no local resurrection
    await page.click('#qm-grid button.qm-btn[data-qm-id="bald_eagle"]');
    await waitFor(page, async () => (await window.__WFR_TEST__.db.observations.count()) === 1);
    const d3ObsId = await page.evaluate(async () => (await window.__WFR_TEST__.db.observations.toArray())[0].localId);

    await page.evaluate(async id => {
      const T = window.__WFR_TEST__;
      const obs = await T.db.observations.get(id);
      window.__inflightSubmit = T.submitObservation(obs);
    }, d3ObsId);

    const pDeadline = Date.now() + 5000;
    while (!releaseInflightPost && Date.now() < pDeadline) await page.waitForTimeout(30);
    expect(typeof releaseInflightPost).toBe('function');

    await page.click('#qm-undo-btn');
    await waitFor(page, async () => (await window.__WFR_TEST__.db.observations.count()) === 0);

    releaseInflightPost();
    const submitOutcome = await page.evaluate(async () => window.__inflightSubmit);
    expect(submitOutcome.skipped).toBe('tombstoned');
    expect(submitOutcome.backendObservationId).toBe('remote-inflight-1');
    expect(backendDeletes.some(u => u.endsWith('/remote-inflight-1'))).toBe(true);
    expect(await page.evaluate(() => window.__WFR_TEST__.db.observations.count())).toBe(0);
    await expect(page.locator('#queue-chip')).toHaveText('Queue 0');
    expect(await page.evaluate(() => window.__WFR_TEST__.getCaptureMapState().sightingCount)).toBe(0);

    // D4: Already-submitted observation:
    // - Offline refusal preserves data integrity & guides to Review tab
    // - Backend DELETE failure refusal preserves data integrity
    postMode = 'ok';
    await page.click('#qm-grid button.qm-btn >> nth=1');
    await waitFor(page, async () => (await window.__WFR_TEST__.db.observations.count()) === 1);
    const d4ObsId = await page.evaluate(async () => {
      const T = window.__WFR_TEST__;
      const obs = (await T.db.observations.toArray())[0];
      await T.submitObservation(obs);
      return obs.localId;
    });

    await context.setOffline(true);
    const offlineUndo = await page.evaluate(id => window.__WFR_TEST__.undoQuickMarkerSighting(id), d4ObsId);
    expect(offlineUndo).toEqual({ undone: false, reason: 'already_synced_offline_or_signed_out' });
    await expect(page.locator('#qm-toast-sub')).toContainText('Review tab');
    expect(await page.evaluate(id => window.__WFR_TEST__.db.observations.get(id), d4ObsId)).toBeTruthy();

    await context.setOffline(false);
    deleteMode = '500';
    const failedRemoteUndo = await page.evaluate(id => window.__WFR_TEST__.undoQuickMarkerSighting(id), d4ObsId);
    expect(failedRemoteUndo.undone).toBe(false);
    expect(failedRemoteUndo.reason).toBe('backend_delete_failed');
    await expect(page.locator('#qm-toast-sub')).toContainText('Review tab');
    expect(await page.evaluate(id => window.__WFR_TEST__.db.observations.get(id), d4ObsId)).toBeTruthy();

    deleteMode = 'ok';
    const cleanSyncedUndo = await page.evaluate(id => window.__WFR_TEST__.undoQuickMarkerSighting(id), d4ObsId);
    expect(cleanSyncedUndo).toEqual({ undone: true, alreadySynced: true, wasInFlight: false });
    expect(backendDeletes.some(u => u.endsWith('/remote-synced-2'))).toBe(true);
    expect(await page.evaluate(() => window.__WFR_TEST__.db.observations.count())).toBe(0);

    // D5: Sync failure followed by Undo -> tombstoned and stays deleted even if remote history returns that localId
    postMode = '500';
    await page.click('#qm-grid button.qm-btn >> nth=2');
    await waitFor(page, async () => (await window.__WFR_TEST__.db.observations.count()) === 1);
    const d5ObsId = await page.evaluate(async () => {
      const T = window.__WFR_TEST__;
      const obs = (await T.db.observations.toArray())[0];
      try { await T.submitObservation(obs); } catch (e) {}
      return obs.localId;
    });
    const d5AfterFail = await page.evaluate(id => window.__WFR_TEST__.db.observations.get(id), d5ObsId);
    expect(d5AfterFail.submitStatus).toBe('failed');

    await page.click('#qm-undo-btn');
    await waitFor(page, async () => (await window.__WFR_TEST__.db.observations.count()) === 0);

    remoteRecords.push({
      id: 'zombie-rem-1',
      data: {
        localId: d5ObsId,
        createdAt: Date.now(),
        startedAt: Date.now(),
        subjectCommonName: 'Turtle',
        category: 'reptile',
        outingLocalId: 'rem-o1',
        latitude: 38.368,
        longitude: -87.768
      }
    });
    const d5SyncCheck = await page.evaluate(async id => {
      const T = window.__WFR_TEST__;
      await T.syncRemoteHistoryCache({ force: true });
      return {
        localCount: await T.db.observations.count(),
        remoteCacheCount: await T.db.remoteHistoryCache.count(),
        tombstoned: T.isQuickMarkerTombstoned(id)
      };
    }, d5ObsId);
    expect(d5SyncCheck.tombstoned).toBe(true);
    expect(d5SyncCheck.localCount).toBe(0);
    expect(d5SyncCheck.remoteCacheCount).toBe(0);
    expect(errors).toEqual([]);
  });

  test('QM-HARD-D6: rapid capture of 3 different species + targeted Undo of middle sighting preserves other 2 accurately', async ({ page }) => {
    const errors = collectErrors(page);
    await blockExternal(page);
    await mockTiles(page);
    await installMockGeolocation(page);
    await openCapture(page);

    await page.click('#capture-map-toggle');
    await waitFor(page, () => window.__WFR_TEST__.getCaptureMapState().initialized);

    const oid = await page.evaluate(async () => {
      const T = window.__WFR_TEST__;
      const cfg = T.getQuickMarkerState().config;
      cfg.mode = 'manual';
      cfg.buttonCount = 6;
      cfg.manualIds = ['bald_eagle', 'vulture', 'turtle', 'snake', 'deer', 'great_blue_heron'];
      await T.saveQuickMarkerConfig(cfg);
      const o = await T.startOuting();
      window.__emitGeo(Date.now(), 38.368, -87.768, 7);
      return o.localOutingId;
    });
    await waitFor(page, () => !!window.__WFR_TEST__.getLastTrackerFix());

    await page.click('#qm-grid button.qm-btn[data-qm-id="bald_eagle"]');
    await page.click('#qm-grid button.qm-btn[data-qm-id="vulture"]');
    await page.click('#qm-grid button.qm-btn[data-qm-id="turtle"]');
    await waitFor(page, async () => (await window.__WFR_TEST__.db.observations.count()) === 3);
    await waitFor(page, () => window.__WFR_TEST__.getCaptureMapState().sightingCount === 3);

    const middleId = await page.evaluate(async () => {
      const rows = await window.__WFR_TEST__.db.observations.toArray();
      return rows.find(o => o.quickMarkerId === 'vulture').localId;
    });

    await page.evaluate(id => window.__WFR_TEST__.undoQuickMarkerSighting(id), middleId);
    await waitFor(page, async () => (await window.__WFR_TEST__.db.observations.count()) === 2);
    await waitFor(page, () => window.__WFR_TEST__.getCaptureMapState().sightingCount === 2);

    const afterMiddleUndo = await page.evaluate(async id => {
      const T = window.__WFR_TEST__;
      const obs = await T.db.observations.toArray();
      const outing = await T.db.outings.get(id);
      await T.stopOuting();
      const adaptive = T.WFRQuickMarkersEngine.resolveQuickMarkers({
        config: { ...T.getQuickMarkerState().config, mode: 'adaptive', lastSlotIds: [] },
        localObservations: obs,
        remoteObservations: [],
        nowMs: Date.now()
      });
      return {
        names: obs.map(o => o.subjectCommonName).sort(),
        outingCount: outing.observationCount,
        mapIds: T.getCaptureMapState().sightingIds,
        rankedKeys: adaptive.candidates.map(c => c.canonicalKey)
      };
    }, oid);

    expect(afterMiddleUndo.names).toEqual(['Bald Eagle', 'Turtle']);
    expect(afterMiddleUndo.outingCount).toBe(2);
    expect(afterMiddleUndo.mapIds).toHaveLength(2);
    expect(afterMiddleUndo.mapIds).not.toContain(middleId);
    expect(afterMiddleUndo.rankedKeys).toContain('bald_eagle');
    expect(afterMiddleUndo.rankedKeys).toContain('turtle');
    expect(afterMiddleUndo.rankedKeys).not.toContain('vulture');
    await expect(page.locator('#queue-chip')).toHaveText('Queue 2');
    expect(errors).toEqual([]);
  });
});

/* =========================================================================
   E. Field Usability & Scroll Guard
   ========================================================================= */
test.describe('Hardening E — Field Usability, Scroll Guard, & 320px Layout', () => {
  test('QM-HARD-E1..E3: vertical scroll gesture does not trigger tap, multi-species taps + debounce behave cleanly, and 320px dark/light UI has no overflow or duplicate badge prefix', async ({ page }) => {
    const errors = collectErrors(page);
    await blockExternal(page);
    await mockTiles(page);
    await installMockGeolocation(page);
    await openCapture(page, { viewport: { width: 320, height: 568 } });

    // E1: Simulated vertical touch/pointer scroll gesture (dy = 35px) on #qm-btn must NOT capture
    await page.evaluate(() => {
      const btn = document.querySelector('#qm-grid button.qm-btn');
      const rect = btn.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      btn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch', clientX: x, clientY: y }));
      btn.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerType: 'touch', clientX: x, clientY: y + 35 }));
      btn.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerType: 'touch', clientX: x, clientY: y + 35 }));
      btn.click();
    });
    await page.waitForTimeout(120);
    expect(await page.evaluate(() => window.__WFR_TEST__.db.observations.count())).toBe(0);

    // Wait past the 350ms scroll suppression window, then perform a normal stationary tap -> DOES capture
    await page.waitForTimeout(380);
    await page.click('#qm-grid button.qm-btn[data-qm-id="bald_eagle"]');
    await waitFor(page, async () => (await window.__WFR_TEST__.db.observations.count()) === 1);
    await expect(page.locator('#capture-status')).toHaveText('Last: Bald Eagle');

    // E2: Same-species double-tap suppressed within debounce window, while rapid multi-species taps succeed immediately
    const secondSpeciesId = await page.locator('#qm-grid button.qm-btn').nth(1).getAttribute('data-qm-id');
    const thirdSpeciesId = await page.locator('#qm-grid button.qm-btn').nth(2).getAttribute('data-qm-id');
    await page.evaluate(({ s1, s2, s3 }) => {
      document.querySelector(`#qm-grid button.qm-btn[data-qm-id="${s1}"]`).click(); // suppressed (same species <650ms)
      document.querySelector(`#qm-grid button.qm-btn[data-qm-id="${s2}"]`).click(); // immediate multi-species
      document.querySelector(`#qm-grid button.qm-btn[data-qm-id="${s3}"]`).click(); // immediate multi-species
    }, { s1: 'bald_eagle', s2: secondSpeciesId, s3: thirdSpeciesId });
    await waitFor(page, async () => (await window.__WFR_TEST__.db.observations.count()) === 3);

    // Same species succeeds once debounce window expires
    await page.evaluate(() => window.__WFR_TEST__.setQuickMarkerDebounceMs(60));
    await page.waitForTimeout(90);
    await page.click('#qm-grid button.qm-btn[data-qm-id="bald_eagle"]');
    await waitFor(page, async () => (await window.__WFR_TEST__.db.observations.count()) === 4);

    // E3: Seasonal badge deduplicates location prefix (e.g. "Seasonal · Gibson Lake ...", not "Seasonal · Gibson Lake · Gibson Lake ...")
    await page.evaluate(async () => {
      const T = window.__WFR_TEST__;
      T.setQuickMarkerClockOverride(Date.parse('2026-04-15T14:00:00Z'));
      const cfg = T.getQuickMarkerState().config;
      cfg.mode = 'seasonal';
      cfg.selectedAreaId = 'gibson_lake';
      await T.saveQuickMarkerConfig(cfg);
    });
    const badgeText = (await page.locator('#qm-context-badge').textContent()).trim();
    expect(badgeText).toMatch(/^Seasonal · Gibson Lake/);
    expect((badgeText.match(/Gibson Lake/gi) || [])).toHaveLength(1);

    // Dark & Light themes at 320px width: zero horizontal overflow + clean Capture Map toggle
    for (const theme of ['dark', 'light']) {
      await page.evaluate(t => window.__WFR_TEST__.applyTheme(t), theme);
      await page.waitForTimeout(80);
      const beforeMap = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth
      }));
      expect(beforeMap.scrollWidth, `${theme} 320px overflow before map`).toBeLessThanOrEqual(beforeMap.clientWidth);

      await page.click('#capture-map-toggle');
      await waitFor(page, () => window.__WFR_TEST__.getCaptureMapState().visible);
      const withMap = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth
      }));
      expect(withMap.scrollWidth, `${theme} 320px overflow with map`).toBeLessThanOrEqual(withMap.clientWidth);

      await page.click('#capture-map-toggle');
      await waitFor(page, () => !window.__WFR_TEST__.getCaptureMapState().visible);
    }
    expect(errors).toEqual([]);
  });
});
