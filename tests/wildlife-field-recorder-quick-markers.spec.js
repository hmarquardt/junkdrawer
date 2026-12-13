/* Wildlife Field Recorder — Adaptive Quick Markers QA suite
 *
 * Covers single-tap capture integrity, broad vs species-level identity,
 * non-blocking network & duplicate-tap suppression, targeted Undo, GPS
 * unavailable/stale provenance, offline capture + reload + CFLab submit,
 * active-outing freeze & inter-outing slot stability, Dexie v2->v3 migration,
 * Adaptive/Seasonal/Manual config UI, responsive mobile/desktop checks,
 * outdoor contrast ratios, and visual verification screenshots.
 */
const { test, expect } = require('@playwright/test');
const path = require('path');
const fs = require('fs');

if (process.env.WFR_BROWSER === 'webkit') {
  test.use({ browserName: 'webkit', headless: true, actionTimeout: 45000, navigationTimeout: 45000 });
} else {
  test.use({ channel: 'chrome', headless: true, actionTimeout: 45000, navigationTimeout: 45000 });
}

const PAGE_URL = `file://${path.resolve(process.cwd(), 'wildlife-field-recorder.html')}`;
const SCREENSHOT_DIR = '/Users/hmarquardt/.gemini/antigravity-cli/brain/3e6ec098-aa52-4f24-8c73-5961d8845a6c/scratch/screenshots';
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
      if (/ERR_FAILED|analytics|tile\.openstreetmap|Failed to load resource|open-meteo\.com[\s\S]*due to access control checks/i.test(txt)) return;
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
    const state = { watches: 0, clears: [], success: null, failure: null, fail };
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
          if (state.fail) {
            if (failure) failure({ code: 2, message: 'Position unavailable' });
            return;
          }
          const f = initialFix || { latitude: 38.368, longitude: -87.768, accuracy: 8 };
          success({
            timestamp: Date.now(),
            coords: {
              latitude: f.latitude,
              longitude: f.longitude,
              accuracy: f.accuracy || 8,
              altitude: null,
              altitudeAccuracy: null,
              heading: null,
              speed: null
            }
          });
        }
      }
    });
    window.__geoState = state;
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

async function openCapture(page, { viewport = { width: 390, height: 844 } } = {}) {
  if (viewport) await page.setViewportSize(viewport);
  await page.goto(PAGE_URL, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.__WFR_TEST__ && !!window.__WFR_TEST__.getQuickMarkerState().resolved);
  await page.evaluate(() => document.querySelector('nav#tabs button[data-tab="capture"]').click());
  await expect(page.locator('#tab-capture')).toHaveClass(/active/);
}

async function reloadToCapture(page) {
  await page.reload({ waitUntil: 'domcontentloaded' });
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

async function getGridMarkers(page) {
  return page.locator('#qm-grid button.qm-btn').evaluateAll(els =>
    els.map(el => ({
      id: el.dataset.qmId,
      key: el.dataset.qmKey,
      category: el.dataset.category,
      label: (el.querySelector('.qm-btn-label') || el).textContent.trim()
    }))
  );
}

/* =========================================================================
   1. Capture & Integrity (QM-CAP-*)
   ========================================================================= */
test.describe('Quick Markers — Capture & Integrity', () => {
  test('QM-CAP-01: single-tap observation creation populates full metadata and increments outing count', async ({ page }) => {
    const errors = collectErrors(page);
    await blockExternal(page);
    await installMockGeolocation(page);
    await openCapture(page);

    const outingId = await page.evaluate(async () => {
      const o = await window.__WFR_TEST__.startOuting();
      return o.localOutingId;
    });
    await page.evaluate(() => {
      window.__emitGeo(Date.now(), 38.368, -87.768, 7);
    });
    await waitFor(page, () => !!window.__WFR_TEST__.getLastTrackerFix());

    const beforeTap = Date.now();
    await page.click('#qm-grid button.qm-btn[data-qm-id="bald_eagle"]');
    await waitFor(page, async () => (await window.__WFR_TEST__.db.observations.count()) === 1);
    const afterTap = Date.now();

    const result = await page.evaluate(async oid => {
      const T = window.__WFR_TEST__;
      const obs = (await T.db.observations.toArray())[0];
      const outing = await T.db.outings.get(oid);
      return { obs, outing, activeCount: T.getActiveOuting().observationCount };
    }, outingId);

    expect(result.obs.observationSource).toBe('quick_marker');
    expect(result.obs.identificationSource).toBe('human_quick_marker');
    expect(result.obs.subjectCommonName).toBe('Bald Eagle');
    expect(result.obs.subjectScientificName).toBe('Haliaeetus leucocephalus');
    expect(result.obs.subjectConfidence).toBeNull();
    expect(result.obs.categoryConfidence).toBeNull();
    expect(result.obs.category).toBe('bird');
    expect(result.obs.submitStatus).toBe('ready');
    expect(result.obs.classificationStatus).toBe('done');
    expect(result.obs.transcriptionStatus).toBe('not_applicable');
    expect(result.obs.startedAt).toBeGreaterThanOrEqual(beforeTap - 1000);
    expect(result.obs.startedAt).toBeLessThanOrEqual(afterTap + 1000);
    expect(result.obs.createdAt).toBe(result.obs.startedAt);
    expect(result.obs.outingLocalId).toBe(outingId);
    expect(result.obs.gpsStatus).toBe('ok');
    expect(result.outing.observationCount).toBe(1);
    expect(result.activeCount).toBe(1);

    await expect(page.locator('#qm-toast')).toBeVisible();
    await expect(page.locator('#qm-toast-msg')).toHaveText('Bald Eagle saved');
    await expect(page.locator('#queue-chip')).toHaveText('Queue 1');
    expect(errors).toEqual([]);
  });

  test('QM-CAP-02: broad wildlife keeps scientificName null and Eagle stays distinct from Bald Eagle', async ({ page }) => {
    const errors = collectErrors(page);
    await blockExternal(page);
    await installMockGeolocation(page);
    await openCapture(page);

    await page.evaluate(async () => {
      const T = window.__WFR_TEST__;
      const cfg = T.getQuickMarkerState().config;
      cfg.mode = 'manual';
      cfg.buttonCount = 6;
      cfg.manualIds = ['bald_eagle', 'eagle', 'turtle', 'vulture', 'snake', 'deer'];
      await T.saveQuickMarkerConfig(cfg);
      T.setQuickMarkerDebounceMs(0);
    });

    for (const id of ['turtle', 'eagle', 'vulture', 'snake', 'bald_eagle']) {
      await page.click(`#qm-grid button.qm-btn[data-qm-id="${id}"]`);
    }
    await waitFor(page, async () => (await window.__WFR_TEST__.db.observations.count()) === 5);

    const observations = await page.evaluate(async () => window.__WFR_TEST__.db.observations.toArray());
    const byId = new Map(observations.map(o => [o.quickMarkerId, o]));

    for (const broadId of ['turtle', 'eagle', 'vulture', 'snake']) {
      const o = byId.get(broadId);
      expect(o, broadId).toBeTruthy();
      expect(o.subjectScientificName).toBeNull();
      expect(o.subjectConfidence).toBeNull();
      expect(o.categoryConfidence).toBeNull();
      expect(o.identificationSource).toBe('human_quick_marker');
    }

    const eagle = byId.get('eagle');
    const baldEagle = byId.get('bald_eagle');
    expect(eagle.subjectCommonName).toBe('Eagle');
    expect(eagle.subjectScientificName).toBeNull();
    expect(baldEagle.subjectCommonName).toBe('Bald Eagle');
    expect(baldEagle.subjectScientificName).toBe('Haliaeetus leucocephalus');
    expect(eagle.quickMarkerCanonicalKey).not.toBe(baldEagle.quickMarkerCanonicalKey);
    expect(errors).toEqual([]);
  });

  test('QM-CAP-03: rapid successive captures persist immediately with stalled network and trigger zero LLM calls', async ({ page }) => {
    const errors = collectErrors(page);
    const stalledResolvers = [];
    let openRouterCalls = 0;

    await page.route(/analytics/, route => route.fulfill({ status: 204, body: '' }));
    await page.route('https://openrouter.ai/**', route => {
      openRouterCalls++;
      return route.abort();
    });
    await page.route('https://api.open-meteo.com/**', route =>
      new Promise(resolve => {
        stalledResolvers.push(() => resolve(route.abort().catch(() => {})));
      })
    );
    await page.route('**/cflab.aismallbizguru.com/**', route =>
      new Promise(resolve => {
        stalledResolvers.push(() => resolve(route.abort().catch(() => {})));
      })
    );

    await installMockGeolocation(page);
    await openCapture(page);
    await page.evaluate(async () => {
      const T = window.__WFR_TEST__;
      await T.startOuting();
      window.__emitGeo(Date.now(), 38.368, -87.768, 8);
    });
    await waitFor(page, () => !!window.__WFR_TEST__.getLastTrackerFix());

    const ids = await page.locator('#qm-grid button.qm-btn').evaluateAll(els => els.slice(0, 4).map(el => el.dataset.qmId));
    expect(ids.length).toBe(4);

    const t0 = Date.now();
    await page.evaluate(markerIds => {
      for (const id of markerIds) {
        const btn = document.querySelector(`#qm-grid button.qm-btn[data-qm-id="${id}"]`);
        if (btn) btn.click();
      }
    }, ids);
    await waitFor(page, async () => (await window.__WFR_TEST__.db.observations.count()) === 4);
    const elapsed = Date.now() - t0;
    expect(elapsed).toBeLessThan(2000);

    // Verify needsProcessing is false and Process tab triggers zero LLM calls
    await page.evaluate(() => document.querySelector('nav#tabs button[data-tab="process"]').click());
    await page.click('#process-all');
    await expect(page.locator('#process-log')).toContainText('Nothing to process');
    expect(openRouterCalls).toBe(0);

    for (const release of stalledResolvers) release();
    expect(errors).toEqual([]);
  });

  test('QM-CAP-04: duplicate tap suppression blocks rapid double-tap and allows tap after debounce window', async ({ page }) => {
    const errors = collectErrors(page);
    await blockExternal(page);
    await installMockGeolocation(page);
    await openCapture(page);

    const firstId = await page.locator('#qm-grid button.qm-btn').first().getAttribute('data-qm-id');
    // Double-tap within 100ms while default 650ms debounce is active
    await page.evaluate(id => {
      const btn = document.querySelector(`#qm-grid button.qm-btn[data-qm-id="${id}"]`);
      btn.click();
      btn.click();
    }, firstId);
    await waitFor(page, async () => (await window.__WFR_TEST__.db.observations.count()) === 1);
    await page.waitForTimeout(120);
    expect(await page.evaluate(() => window.__WFR_TEST__.db.observations.count())).toBe(1);

    // Lower debounce and wait past it, then tap again
    await page.evaluate(() => window.__WFR_TEST__.setQuickMarkerDebounceMs(50));
    await page.waitForTimeout(80);
    await page.click(`#qm-grid button.qm-btn[data-qm-id="${firstId}"]`);
    await waitFor(page, async () => (await window.__WFR_TEST__.db.observations.count()) === 2);
    expect(errors).toEqual([]);
  });

  test('QM-CAP-05: targeted Undo removes only the latest sighting and updates outing count, queue chip, and capture map', async ({ page }) => {
    const errors = collectErrors(page);
    await blockExternal(page);
    await mockTiles(page);
    await installMockGeolocation(page);
    await openCapture(page);

    await page.evaluate(async () => {
      const T = window.__WFR_TEST__;
      const cfg = T.getQuickMarkerState().config;
      cfg.mode = 'manual';
      cfg.buttonCount = 6;
      cfg.manualIds = ['bald_eagle', 'turtle', 'vulture', 'snake', 'deer', 'great_blue_heron'];
      await T.saveQuickMarkerConfig(cfg);
    });

    await page.click('#capture-map-toggle');
    await waitFor(page, () => window.__WFR_TEST__.getCaptureMapState().initialized);
    const outingId = await page.evaluate(async () => (await window.__WFR_TEST__.startOuting()).localOutingId);
    await page.evaluate(() => window.__emitGeo(Date.now(), 38.368, -87.768, 8));
    await waitFor(page, () => window.__WFR_TEST__.getCaptureMapState().vehicle !== null);

    await page.click('#qm-grid button.qm-btn[data-qm-id="bald_eagle"]');
    await waitFor(page, async () => (await window.__WFR_TEST__.db.observations.count()) === 1);
    await page.click('#qm-grid button.qm-btn[data-qm-id="turtle"]');
    await waitFor(page, async () => (await window.__WFR_TEST__.db.observations.count()) === 2);
    await waitFor(page, () => window.__WFR_TEST__.getCaptureMapState().sightingCount === 2);

    await expect(page.locator('#qm-toast-msg')).toHaveText('Turtle saved');
    await expect(page.locator('#qm-undo-btn')).toBeVisible();
    await expect(page.locator('#queue-chip')).toHaveText('Queue 2');

    await page.click('#qm-undo-btn');
    await waitFor(page, async () => (await window.__WFR_TEST__.db.observations.count()) === 1);
    await waitFor(page, () => window.__WFR_TEST__.getCaptureMapState().sightingCount === 1);

    const remaining = await page.evaluate(async oid => {
      const T = window.__WFR_TEST__;
      const obsList = await T.db.observations.toArray();
      const outing = await T.db.outings.get(oid);
      return { obsList, outing, map: T.getCaptureMapState() };
    }, outingId);

    expect(remaining.obsList).toHaveLength(1);
    expect(remaining.obsList[0].subjectCommonName).toBe('Bald Eagle');
    expect(remaining.outing.observationCount).toBe(1);
    expect(remaining.map.sightingCount).toBe(1);
    await expect(page.locator('#queue-chip')).toHaveText('Queue 1');
    await expect(page.locator('#qm-toast-msg')).toHaveText('Turtle removed');
    expect(errors).toEqual([]);
  });

  test('QM-CAP-06a: unavailable GPS saves cleanly without blocking and marks missing-location weather', async ({ page }) => {
    const errors = collectErrors(page);
    await blockExternal(page);
    await installMockGeolocation(page, { fail: true });
    await openCapture(page);

    await page.click('#qm-grid button.qm-btn[data-qm-id="bald_eagle"]');
    await waitFor(page, async () => (await window.__WFR_TEST__.db.observations.count()) === 1);
    await page.waitForTimeout(150);

    const obs = await page.evaluate(async () => (await window.__WFR_TEST__.db.observations.toArray())[0]);
    expect(obs.latitude).toBeNull();
    expect(obs.longitude).toBeNull();
    expect(obs.gpsStatus).toBe('unavailable');
    expect(obs.gpsProvenance.isCached).toBe(false);
    expect(obs.weatherStatus).toBe('missing-location');
    expect(errors).toEqual([]);
  });

  test('QM-CAP-06b: movement-aware GPS rejects 45s-old unknown-speed fix and accepts 45s-old stationary fix as cached_recent', async ({ page }) => {
    const errors = collectErrors(page);
    await blockExternal(page);
    await installMockGeolocation(page, { fail: true });
    await openCapture(page);

    const fixedNow = Date.parse('2026-12-13T18:00:00Z');
    // 1) 45s-old fix WITHOUT reported speed -> conservative 11.2 m/s road-cruising limit (15s) rejects it
    await page.evaluate(now => {
      const T = window.__WFR_TEST__;
      T.setQuickMarkerClockOverride(now);
      T.setQuickMarkerDebounceMs(0);
      T.setQuickMarkerLastFix({
        latitude: 38.368,
        longitude: -87.768,
        accuracyMeters: 12,
        timestamp: now - 45000
      });
    }, fixedNow);

    await page.click('#qm-grid button.qm-btn[data-qm-id="bald_eagle"]');
    await waitFor(page, async () => (await window.__WFR_TEST__.db.observations.count()) === 1);

    const rejectedObs = await page.evaluate(async () => (await window.__WFR_TEST__.db.observations.toArray())[0]);
    expect(rejectedObs.latitude).toBeNull();
    expect(rejectedObs.longitude).toBeNull();
    expect(rejectedObs.gpsStatus).toBe('unavailable');
    expect(rejectedObs.gpsProvenance.isCached).toBe(false);
    expect(rejectedObs.gpsProvenance.isStale).toBe(true);
    expect(rejectedObs.gpsProvenance.source).toBe('rejected_stale_or_low_quality');
    expect(rejectedObs.weatherStatus).toBe('missing-location');

    // 2) 45s-old fix WITH stationary speed: 0 (<= 1.0 m/s threshold -> 60s stationary limit) -> cached_recent
    await page.evaluate(now => {
      const T = window.__WFR_TEST__;
      T.setQuickMarkerLastFix({
        latitude: 38.368,
        longitude: -87.768,
        accuracyMeters: 12,
        speed: 0,
        timestamp: now - 45000
      });
    }, fixedNow);

    await page.click('#qm-grid button.qm-btn[data-qm-id="vulture"]');
    await waitFor(page, async () => (await window.__WFR_TEST__.db.observations.count()) === 2);

    const stationaryObs = await page.evaluate(async () => {
      const rows = await window.__WFR_TEST__.db.observations.toArray();
      return rows.find(o => o.quickMarkerId === 'vulture');
    });
    expect(stationaryObs.latitude).toBeCloseTo(38.368, 5);
    expect(stationaryObs.longitude).toBeCloseTo(-87.768, 5);
    expect(stationaryObs.gpsStatus).toBe('cached_recent');
    expect(stationaryObs.gpsStatus).not.toBe('ok');
    expect(stationaryObs.gpsProvenance.isCached).toBe(true);
    expect(stationaryObs.gpsProvenance.isStale).toBe(false);
    expect(stationaryObs.gpsProvenance.ageMs).toBe(45000);
    expect(stationaryObs.gpsProvenance.accuracyMeters).toBe(12);
    expect(stationaryObs.gpsProvenance.movementRegime).toBe('stationary');
    expect(errors).toEqual([]);
  });

  test('QM-CAP-07: offline capture survives reload and submits to CFLab with Quick Marker provenance', async ({ page }) => {
    const errors = collectErrors(page);
    await blockExternal(page);
    await installMockGeolocation(page);
    await openCapture(page);

    // Go offline and capture
    await page.context().setOffline(true);
    await page.click('#qm-grid button.qm-btn[data-qm-id="bald_eagle"]');
    await waitFor(page, async () => (await window.__WFR_TEST__.db.observations.count()) === 1);
    await expect(page.locator('#qm-toast-sub')).toContainText('Offline');

    // Reconnect and reload page to verify persistence across reload
    await page.context().setOffline(false);

    const cflabCalls = [];
    await page.route('**/cflab.aismallbizguru.com/**', async route => {
      const req = route.request();
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
      const url = req.url();
      cflabCalls.push({ method: req.method(), url, body: req.method() === 'POST' ? req.postDataJSON() : null });
      if (url.endsWith('/api/auth/login')) {
        return jsonResponse(route, 200, { token: 'cflu_qm_test_token', user: { email: 'birder@example.com' } });
      }
      if (url.endsWith('/api/auth/me')) {
        return jsonResponse(route, 200, { user: { email: 'birder@example.com' } });
      }
      if (url.includes('/resources/observations/records')) {
        if (req.method() === 'GET') return jsonResponse(route, 200, { records: [] });
        if (req.method() === 'POST') return jsonResponse(route, 201, { id: 'remote-qm-obs-1' });
      }
      return jsonResponse(route, 200, { records: [] });
    });

    await reloadToCapture(page);
    expect(await page.evaluate(() => window.__WFR_TEST__.db.observations.count())).toBe(1);

    // Sign in via Admin tab (exercises login) and reload once more to exercise /api/auth/me session restore
    await page.evaluate(() => document.querySelector('nav#tabs button[data-tab="admin"]').click());
    await page.fill('#cfg-auth-email', 'birder@example.com');
    await page.fill('#cfg-auth-password', 'correct horse battery staple');
    await page.click('#cfg-sign-in');
    await expect(page.locator('#cfg-auth-signed-in')).toBeVisible();
    await waitFor(page, async () => !!(await window.__WFR_TEST__.db.quickMarkerConfig.get('remote_cache_meta')));

    await reloadToCapture(page);
    await waitFor(page, () => !!window.__WFR_TEST__.getCurrentUser());
    expect(cflabCalls.some(c => c.url.endsWith('/api/auth/me'))).toBe(true);

    // Submit the persisted Quick Marker observation
    const submitted = await page.evaluate(async () => {
      const T = window.__WFR_TEST__;
      const obs = (await T.db.observations.toArray())[0];
      await T.submitObservation(obs);
      return T.db.observations.get(obs.localId);
    });

    const postCall = cflabCalls.find(c => c.method === 'POST' && c.url.includes('/resources/observations/records'));
    expect(postCall).toBeTruthy();
    expect(postCall.body.data.observationSource).toBe('quick_marker');
    expect(postCall.body.data.identificationSource).toBe('human_quick_marker');
    expect(postCall.body.data.subjectCommonName).toBe('Bald Eagle');
    expect(submitted.submitStatus).toBe('submitted');
    expect(submitted.backendObservationId).toBe('remote-qm-obs-1');
    expect(errors).toEqual([]);
  });
});

/* =========================================================================
   2. Active Outing Freeze & Inter-Outing Stability (QM-OUTING-*)
   ========================================================================= */
test.describe('Quick Markers — Active Outing Freeze & Slot Stability', () => {
  test('QM-OUTING-01..03: freezes layout during active outing, survives reload, and preserves retained slots after stop', async ({ page }) => {
    const errors = collectErrors(page);
    await blockExternal(page);
    await installMockGeolocation(page);

    // Mock CFLab so syncRemoteHistoryCache can run mid-outing
    await page.route('**/cflab.aismallbizguru.com/**', async route => {
      const req = route.request();
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
      if (req.url().endsWith('/api/auth/me')) return jsonResponse(route, 200, { user: { email: 'birder@example.com' } });
      if (req.url().includes('/resources/observations/records')) {
        return jsonResponse(route, 200, {
          records: [
            { id: 'rem-1', data: { createdAt: Date.parse('2026-12-10T15:00:00Z'), startedAt: Date.parse('2026-12-10T15:00:00Z'), subjectCommonName: 'Pelican', category: 'bird', outingLocalId: 'remote-o1', latitude: 38.352, longitude: -87.798 } },
            { id: 'rem-2', data: { createdAt: Date.parse('2026-12-11T15:00:00Z'), startedAt: Date.parse('2026-12-11T15:00:00Z'), subjectCommonName: 'Pelican', category: 'bird', outingLocalId: 'remote-o2', latitude: 38.352, longitude: -87.798 } },
            { id: 'rem-3', data: { createdAt: Date.parse('2026-12-12T15:00:00Z'), startedAt: Date.parse('2026-12-12T15:00:00Z'), subjectCommonName: 'Pelican', category: 'bird', outingLocalId: 'remote-o3', latitude: 38.352, longitude: -87.798 } }
          ]
        });
      }
      return jsonResponse(route, 200, { records: [] });
    });

    await openCapture(page);

    const startTime = Date.parse('2026-12-13T23:55:00Z');
    await page.evaluate(async t => {
      const T = window.__WFR_TEST__;
      T.setQuickMarkerClockOverride(t);
      const cfg = T.getQuickMarkerState().config;
      cfg.selectedAreaId = 'auto';
      cfg.buttonCount = 6;
      await T.saveQuickMarkerConfig(cfg);
      // Seed prior history so Bald Eagle, Vulture, Deer, Goose are in initial top slots
      const base = t - 5 * 86400000;
      await T.db.outings.bulkPut([
        { localOutingId: 'hist-o1', startedAt: base, endedAt: base + 3600000, status: 'completed', source: 'wfr_local' },
        { localOutingId: 'hist-o2', startedAt: base + 86400000, endedAt: base + 90000000, status: 'completed', source: 'wfr_local' },
        { localOutingId: 'hist-o3', startedAt: base + 2 * 86400000, endedAt: base + 2 * 86400000 + 3600000, status: 'completed', source: 'wfr_local' }
      ]);
      await T.db.observations.bulkPut([
        { localId: 'h1', outingLocalId: 'hist-o1', createdAt: base + 1000, startedAt: base + 1000, subjectCommonName: 'Bald Eagle', category: 'bird', latitude: 38.368, longitude: -87.768, submitStatus: 'ready' },
        { localId: 'h2', outingLocalId: 'hist-o2', createdAt: base + 86401000, startedAt: base + 86401000, subjectCommonName: 'Bald Eagle', category: 'bird', latitude: 38.368, longitude: -87.768, submitStatus: 'ready' },
        { localId: 'h3', outingLocalId: 'hist-o3', createdAt: base + 172801000, startedAt: base + 172801000, subjectCommonName: 'Bald Eagle', category: 'bird', latitude: 38.368, longitude: -87.768, submitStatus: 'ready' },
        { localId: 'h4', outingLocalId: 'hist-o1', createdAt: base + 2000, startedAt: base + 2000, subjectCommonName: 'Vulture', category: 'bird', latitude: 38.368, longitude: -87.768, submitStatus: 'ready' },
        { localId: 'h5', outingLocalId: 'hist-o2', createdAt: base + 86402000, startedAt: base + 86402000, subjectCommonName: 'Vulture', category: 'bird', latitude: 38.368, longitude: -87.768, submitStatus: 'ready' }
      ]);
      await T.refreshQuickMarkers({ force: true });
      await T.startOuting();
    }, startTime);

    const frozenLayout = await getGridMarkers(page);
    expect(frozenLayout.length).toBe(6);
    await expect(page.locator('#qm-context-badge')).toContainText('🔒');

    const frozenOuting = await page.evaluate(async () => {
      const T = window.__WFR_TEST__;
      return T.db.outings.get(T.getActiveOuting().localOutingId);
    });
    expect(frozenOuting.frozenQuickMarkers).toBeTruthy();
    expect(frozenOuting.frozenQuickMarkers.markers.map(m => m.canonicalKey)).toEqual(frozenLayout.map(m => m.key));

    // Tap markers, advance clock across midnight + season boundary, inject remote history, move GPS to Cane Ridge
    await page.click('#qm-grid button.qm-btn[data-qm-id="bald_eagle"]');
    await waitFor(page, async () => (await window.__WFR_TEST__.db.observations.count()) === 6);

    await page.evaluate(async () => {
      const T = window.__WFR_TEST__;
      // Cross midnight and into warm summer season
      T.setQuickMarkerClockOverride(Date.parse('2027-07-15T14:00:00Z'));
      // Inject strong remote history for Fox & Muskrat across multiple outings
      const t = Date.parse('2027-07-12T14:00:00Z');
      await T.persistRemoteHistoryCacheRecords([
        { id: 'r-f1', createdAt: t, startedAt: t, subjectCommonName: 'Fox', category: 'mammal', outingLocalId: 'ro-1', latitude: 38.352, longitude: -87.798 },
        { id: 'r-f2', createdAt: t - 86400000, startedAt: t - 86400000, subjectCommonName: 'Fox', category: 'mammal', outingLocalId: 'ro-2', latitude: 38.352, longitude: -87.798 },
        { id: 'r-f3', createdAt: t - 2 * 86400000, startedAt: t - 2 * 86400000, subjectCommonName: 'Fox', category: 'mammal', outingLocalId: 'ro-3', latitude: 38.352, longitude: -87.798 },
        { id: 'r-f4', createdAt: t - 3 * 86400000, startedAt: t - 3 * 86400000, subjectCommonName: 'Fox', category: 'mammal', outingLocalId: 'ro-4', latitude: 38.352, longitude: -87.798 }
      ]);
      sessionStorage.setItem('wfr_session_v1', 'cflu_qm_test_token');
      await T.syncRemoteHistoryCache({ force: true });
      window.__emitGeo(Date.parse('2027-07-15T14:00:00Z'), 38.352, -87.798, 6);
      await T.refreshQuickMarkers();
    });

    const layoutAfterStorm = await getGridMarkers(page);
    expect(layoutAfterStorm).toEqual(frozenLayout);

    // Reload page while outing is active: frozen layout must resume intact
    await reloadToCapture(page);
    await waitFor(page, () => !!window.__WFR_TEST__.getActiveOuting());
    const layoutAfterReload = await getGridMarkers(page);
    expect(layoutAfterReload).toEqual(frozenLayout);
    await expect(page.locator('#qm-context-badge')).toContainText('🔒');

    // Stop outing -> lastSlotIds saved, retained markers keep their prior slot indices on next compute
    await page.evaluate(async () => {
      const T = window.__WFR_TEST__;
      const t = Date.parse('2027-07-15T14:00:00Z');
      T.setQuickMarkerClockOverride(t);
      // Seed 4 fresh outings in the new 30d window so Fox enters, while Bald Eagle & Vulture stay retained
      await T.db.outings.bulkPut([
        { localOutingId: 's-o1', startedAt: t - 86400000, endedAt: t - 82800000, status: 'completed', source: 'wfr_local' },
        { localOutingId: 's-o2', startedAt: t - 2 * 86400000, endedAt: t - 2 * 86400000 + 3600000, status: 'completed', source: 'wfr_local' },
        { localOutingId: 's-o3', startedAt: t - 3 * 86400000, endedAt: t - 3 * 86400000 + 3600000, status: 'completed', source: 'wfr_local' },
        { localOutingId: 's-o4', startedAt: t - 4 * 86400000, endedAt: t - 4 * 86400000 + 3600000, status: 'completed', source: 'wfr_local' }
      ]);
      await T.db.observations.bulkPut([
        { localId: 'n-be1', outingLocalId: 's-o1', createdAt: t - 86400000, startedAt: t - 86400000, subjectCommonName: 'Bald Eagle', category: 'bird', latitude: 38.352, longitude: -87.798, submitStatus: 'ready' },
        { localId: 'n-be2', outingLocalId: 's-o2', createdAt: t - 2 * 86400000, startedAt: t - 2 * 86400000, subjectCommonName: 'Bald Eagle', category: 'bird', latitude: 38.352, longitude: -87.798, submitStatus: 'ready' },
        { localId: 'n-vu1', outingLocalId: 's-o1', createdAt: t - 86300000, startedAt: t - 86300000, subjectCommonName: 'Vulture', category: 'bird', latitude: 38.352, longitude: -87.798, submitStatus: 'ready' },
        { localId: 'n-vu2', outingLocalId: 's-o2', createdAt: t - 2 * 86400000 + 1000, startedAt: t - 2 * 86400000 + 1000, subjectCommonName: 'Vulture', category: 'bird', latitude: 38.352, longitude: -87.798, submitStatus: 'ready' },
        { localId: 'n-fx1', outingLocalId: 's-o1', createdAt: t - 86200000, startedAt: t - 86200000, subjectCommonName: 'Fox', category: 'mammal', latitude: 38.352, longitude: -87.798, submitStatus: 'ready' },
        { localId: 'n-fx2', outingLocalId: 's-o2', createdAt: t - 2 * 86400000 + 2000, startedAt: t - 2 * 86400000 + 2000, subjectCommonName: 'Fox', category: 'mammal', latitude: 38.352, longitude: -87.798, submitStatus: 'ready' },
        { localId: 'n-fx3', outingLocalId: 's-o3', createdAt: t - 3 * 86400000 + 2000, startedAt: t - 3 * 86400000 + 2000, subjectCommonName: 'Fox', category: 'mammal', latitude: 38.352, longitude: -87.798, submitStatus: 'ready' },
        { localId: 'n-fx4', outingLocalId: 's-o4', createdAt: t - 4 * 86400000 + 2000, startedAt: t - 4 * 86400000 + 2000, subjectCommonName: 'Fox', category: 'mammal', latitude: 38.352, longitude: -87.798, submitStatus: 'ready' }
      ]);
      await T.stopOuting();
    });

    const postStopState = await page.evaluate(async () => {
      const T = window.__WFR_TEST__;
      const storedCfg = await T.db.quickMarkerConfig.get('default');
      return { storedCfg, resolved: T.getQuickMarkerState().resolved };
    });

    const prevKeys = frozenLayout.map(m => m.key);
    const nextKeys = postStopState.resolved.markers.map(m => m.canonicalKey);
    expect(postStopState.storedCfg.lastSlotIds).toHaveLength(6);
    expect(nextKeys).toContain('fox');
    // Any marker retained across the recalculation stays at its prior slot index
    for (let i = 0; i < prevKeys.length; i++) {
      if (nextKeys.includes(prevKeys[i])) {
        expect(nextKeys.indexOf(prevKeys[i])).toBe(i);
      }
    }
    expect(errors).toEqual([]);
  });
});

/* =========================================================================
   3. Dexie v2 -> v3 Non-Destructive Migration & Compatibility (QM-COMPAT-*)
   ========================================================================= */
test.describe('Quick Markers — Dexie v2 -> v3 Migration & Compatibility', () => {
  test('QM-COMPAT-01: v2 database upgrades cleanly to v3; Review, buildTrips, Map, GeoJSON & GPX work alongside Quick Markers', async ({ page }) => {
    const errors = collectErrors(page);
    await blockExternal(page);
    await mockTiles(page);
    await installMockGeolocation(page);
    await openCapture(page);

    const base = Date.parse('2026-12-10T15:00:00Z');
    // Replace DB with a genuine Dexie v2 database and seed all pre-existing v2 tables
    await page.evaluate(async t => {
      const T = window.__WFR_TEST__;
      T.db.close();
      await Dexie.delete('WildlifeFieldRecorder');
      const v2 = new Dexie('WildlifeFieldRecorder');
      v2.version(2).stores({
        observations: 'localId, createdAt, submitStatus, category, tripLocalId, outingLocalId',
        audioBlobs: 'blobId',
        trips: 'localTripId, startedAt, submitStatus',
        photos: 'localPhotoId, observationLocalId, uploadStatus',
        logs: '++id, timestamp',
        outings: 'localOutingId, startedAt, endedAt, status, source, localDateKey',
        outingPoints: 'localPointId, outingLocalId, timestamp, [outingLocalId+timestamp]'
      });
      await v2.open();
      await v2.outings.put({
        localOutingId: 'v2-outing-1',
        startedAt: t,
        endedAt: t + 1800000,
        status: 'completed',
        source: 'wfr_local',
        localDateKey: '2026-12-10',
        pointCount: 2,
        observationCount: 3
      });
      await v2.outingPoints.bulkPut([
        { localPointId: 'v2-pt-1', outingLocalId: 'v2-outing-1', timestamp: t, latitude: 38.368, longitude: -87.768, kind: 'breadcrumb' },
        { localPointId: 'v2-pt-2', outingLocalId: 'v2-outing-1', timestamp: t + 60000, latitude: 38.369, longitude: -87.767, kind: 'breadcrumb' }
      ]);
      try {
        await v2.audioBlobs.put({ blobId: 'v2-audio-1', mimeType: 'audio/webm', size: 16, blob: new Blob([new Uint8Array(16)], { type: 'audio/webm' }) });
      } catch (e) {
        // WebKit file:// IndexedDB rejects Blob values; store raw bytes fallback
        await v2.audioBlobs.put({ blobId: 'v2-audio-1', mimeType: 'audio/webm', size: 16, bytes: new Uint8Array(16) });
      }
      await v2.photos.put({ localPhotoId: 'v2-photo-1', observationLocalId: 'v2-obs-photo', uploadStatus: 'local', mimeType: 'image/png', blobId: 'v2-photo-blob-1' });
      await v2.trips.put({
        localTripId: 'v2-trip-1',
        title: 'Legacy December Trip',
        startedAt: t,
        endedAt: t + 1800000,
        observationLocalIds: ['v2-obs-voice', 'v2-obs-photo', 'v2-obs-mark'],
        observationCount: 3,
        categories: ['bird', 'unknown'],
        subjectSummaries: ['Red-tailed Hawk', 'Great Blue Heron', 'Field mark'],
        submitStatus: 'local'
      });
      await v2.observations.bulkPut([
        {
          localId: 'v2-obs-voice', outingLocalId: 'v2-outing-1', tripLocalId: 'v2-trip-1',
          createdAt: t + 1000, startedAt: t + 1000, stoppedAt: t + 15000, durationSeconds: 14,
          latitude: 38.368, longitude: -87.768, gpsStatus: 'ok',
          audioBlobId: 'v2-audio-1', audioMimeType: 'audio/webm', audioSizeBytes: 16,
          transcript: 'Red-tailed Hawk soaring over dike', subjectCommonName: 'Red-tailed Hawk', category: 'bird',
          transcriptionStatus: 'done', classificationStatus: 'done', submitStatus: 'ready'
        },
        {
          localId: 'v2-obs-photo', outingLocalId: 'v2-outing-1', tripLocalId: 'v2-trip-1',
          createdAt: t + 2000, startedAt: t + 2000, stoppedAt: t + 2000,
          latitude: 38.3685, longitude: -87.7675, gpsStatus: 'ok',
          photoLocalIds: ['v2-photo-1'], observationSource: 'photo_import',
          subjectCommonName: 'Great Blue Heron', category: 'bird',
          transcriptionStatus: 'not_applicable', classificationStatus: 'done', submitStatus: 'ready'
        },
        {
          localId: 'v2-obs-mark', outingLocalId: 'v2-outing-1', tripLocalId: 'v2-trip-1',
          createdAt: t + 3000, startedAt: t + 3000, stoppedAt: t + 3000,
          latitude: 38.369, longitude: -87.767, gpsStatus: 'ok',
          observationSource: 'field_mark', userNoteText: 'Historical field note kept intact',
          subjectCommonName: 'Field mark', category: 'unknown',
          transcriptionStatus: 'not_applicable', classificationStatus: 'done', submitStatus: 'local'
        }
      ]);
      v2.close();
    }, base);

    // Reload triggers v2 -> v3 upgrade
    await reloadToCapture(page);

    const migrated = await page.evaluate(async () => {
      const T = window.__WFR_TEST__;
      return {
        verno: T.db.verno,
        stores: T.db.tables.map(t => t.name),
        obs: await T.db.observations.toArray(),
        outings: await T.db.outings.count(),
        points: await T.db.outingPoints.count(),
        trips: await T.db.trips.count(),
        photos: await T.db.photos.count(),
        audioBlobs: await T.db.audioBlobs.count()
      };
    });

    expect(migrated.verno).toBe(3);
    expect(migrated.stores).toEqual(expect.arrayContaining(['quickMarkerConfig', 'remoteHistoryCache', 'observations', 'outings', 'outingPoints', 'trips', 'photos', 'audioBlobs']));
    expect(migrated.obs).toHaveLength(3);
    expect(migrated.obs.find(o => o.localId === 'v2-obs-mark').userNoteText).toBe('Historical field note kept intact');
    expect(migrated.outings).toBe(1);
    expect(migrated.points).toBe(2);
    expect(migrated.trips).toBe(1);
    expect(migrated.photos).toBe(1);
    expect(migrated.audioBlobs).toBe(1);

    // Capture a Quick Marker observation alongside the v2 records
    await page.evaluate(() => {
      window.__WFR_TEST__.setQuickMarkerLastFix({ latitude: 38.370, longitude: -87.766, accuracyMeters: 8, timestamp: Date.now() });
    });
    await page.click('#qm-grid button.qm-btn[data-qm-id="bald_eagle"]');
    await waitFor(page, async () => (await window.__WFR_TEST__.db.observations.count()) === 4);

    // Review tab renders, filters, and edits cleanly
    await page.evaluate(() => document.querySelector('nav#tabs button[data-tab="review"]').click());
    await expect(page.locator('#review-list .review-card')).toHaveCount(4);
    await page.selectOption('#review-filter-category', 'bird');
    await expect(page.locator('#review-list .review-card')).toHaveCount(3);
    await page.fill('#review-search', 'Bald Eagle');
    await expect(page.locator('#review-list .review-card')).toHaveCount(1);
    await page.click('#review-list .review-card button[data-obs-edit]');
    await page.fill('#edit-notes', 'Edited QM note');
    await page.click('#edit-save');
    await page.fill('#review-search', '');
    await page.selectOption('#review-filter-category', '');
    await expect(page.locator('#review-list .review-card')).toHaveCount(4);

    // Trips tab: buildTrips groups cleanly (accept prompt)
    page.on('dialog', d => d.accept());
    await page.evaluate(() => document.querySelector('nav#tabs button[data-tab="trips"]').click());
    await page.click('#trips-rebuild');
    await waitFor(page, async () => (await window.__WFR_TEST__.db.trips.count()) >= 1);
    await expect(page.locator('#trips-list .card')).not.toHaveCount(0);

    // Map tab: renders and GeoJSON + GPX export download cleanly
    await page.evaluate(() => document.querySelector('nav#tabs button[data-tab="map"]').click());
    await page.waitForTimeout(150);

    const [geoDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.click('#map-export-geojson')
    ]);
    expect(geoDownload.suggestedFilename()).toMatch(/\.geojson$/);
    const geoPath = await geoDownload.path();
    const geoJson = JSON.parse(fs.readFileSync(geoPath, 'utf8'));
    expect(geoJson.type).toBe('FeatureCollection');
    expect(geoJson.features.some(f => f.properties && f.properties.subjectCommonName === 'Bald Eagle')).toBe(true);

    const [gpxDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.click('#map-export-gpx')
    ]);
    expect(gpxDownload.suggestedFilename()).toMatch(/\.gpx$/);
    const gpxPath = await gpxDownload.path();
    const gpxXml = fs.readFileSync(gpxPath, 'utf8');
    expect(gpxXml).toContain('<gpx');
    expect(gpxXml).toContain('<trkpt');

    expect(errors).toEqual([]);
  });
});

/* =========================================================================
   4. Profile Modes & Configuration UI (QM-CFG-*)
   ========================================================================= */
test.describe('Quick Markers — Profile Modes & Configuration UI', () => {
  test('QM-CFG-01: adaptive mode ranks multi-outing local species first and displays concise explanations', async ({ page }) => {
    const errors = collectErrors(page);
    await blockExternal(page);
    await installMockGeolocation(page);
    await openCapture(page);

    const now = Date.parse('2026-12-13T18:00:00Z');
    await page.evaluate(async t => {
      const T = window.__WFR_TEST__;
      T.setQuickMarkerClockOverride(t);

      // 4 outings at Gibson Lake (38.385, -87.720 — inside Gibson Lake 4.5mi, outside Cane Ridge 4.0mi)
      // 4 outings at Cane Ridge (38.330, -87.845 — inside Cane Ridge 4.0mi, outside Gibson Lake 4.5mi)
      const outings = [];
      const obs = [];
      for (let i = 1; i <= 4; i++) {
        const ts = t - i * 2 * 86400000;
        outings.push({ localOutingId: 'gib-' + i, startedAt: ts, endedAt: ts + 3600000, status: 'completed', source: 'wfr_local' });
        obs.push({
          localId: 'gib-corm-' + i, outingLocalId: 'gib-' + i, createdAt: ts + 1000, startedAt: ts + 1000,
          latitude: 38.385, longitude: -87.720, subjectCommonName: 'Cormorant', category: 'bird',
          observationSource: i === 1 ? 'voice' : i === 2 ? 'photo_import' : 'quick_marker', submitStatus: 'ready'
        });
        obs.push({
          localId: 'gib-heron-' + i, outingLocalId: 'gib-' + i, createdAt: ts + 5000, startedAt: ts + 5000,
          latitude: 38.3852, longitude: -87.7202, subjectCommonName: 'Great Blue Heron', category: 'bird',
          observationSource: 'voice', submitStatus: 'ready'
        });

        const cts = ts + 43200000;
        outings.push({ localOutingId: 'cane-' + i, startedAt: cts, endedAt: cts + 3600000, status: 'completed', source: 'wfr_local' });
        obs.push({
          localId: 'cane-turk-' + i, outingLocalId: 'cane-' + i, createdAt: cts + 1000, startedAt: cts + 1000,
          latitude: 38.330, longitude: -87.845, subjectCommonName: 'Wild Turkey', category: 'bird',
          observationSource: 'voice', submitStatus: 'ready'
        });
      }
      await T.db.outings.bulkPut(outings);
      await T.db.observations.bulkPut(obs);
      // Clear initial empty-history lastSlotIds so fresh adaptive ranking is evaluated directly
      const cfg = T.getQuickMarkerState().config;
      cfg.lastSlotIds = [];
      cfg.selectedAreaId = 'gibson_lake';
      await T.saveQuickMarkerConfig(cfg);
    }, now);

    await page.click('#qm-open-config');
    await expect(page.locator('#qm-config-overlay')).toBeVisible();

    await waitFor(page, () => {
      const text = document.querySelector('#qm-cfg-resolved-list')?.textContent || '';
      return text.includes('Cormorant') && text.includes('Gibson Lake');
    });

    const firstTwoText = await page.locator('#qm-cfg-resolved-list .qm-cfg-item').evaluateAll(els =>
      els.slice(0, 2).map(el => el.textContent.replace(/\s+/g, ' ').trim())
    );
    expect(firstTwoText.join(' | ')).toContain('Cormorant');
    expect(firstTwoText.join(' | ')).toContain('Great Blue Heron');
    expect(firstTwoText[0]).toMatch(/Observed on 4 outings in the past 30 days \(Gibson Lake\)\./);

    // Switch to Cane Ridge via UI and verify Cane Ridge explanation + #1 ranking when slot memory is fresh
    await page.selectOption('#qm-cfg-area', 'cane_ridge');
    await waitFor(page, () => {
      const text = document.querySelector('#qm-cfg-resolved-list')?.textContent || '';
      return text.includes('Wild Turkey') && text.includes('Cane Ridge');
    });
    const caneTurkey = page.locator('#qm-cfg-resolved-list .qm-cfg-item', { hasText: 'Wild Turkey' });
    await expect(caneTurkey).toContainText('Observed on 4 outings in the past 30 days (Cane Ridge).');

    await page.click('#qm-config-close');
    await page.evaluate(async () => {
      const T = window.__WFR_TEST__;
      const cfg = T.getQuickMarkerState().config;
      cfg.lastSlotIds = [];
      cfg.selectedAreaId = 'cane_ridge';
      await T.saveQuickMarkerConfig(cfg);
    });
    await page.click('#qm-open-config');
    await expect(page.locator('#qm-config-close')).toBeFocused();
    await expect(page.locator('#qm-cfg-resolved-list .qm-cfg-item').first()).toContainText('Wild Turkey');
    const caneFirst = await page.locator('#qm-cfg-resolved-list .qm-cfg-item').first().textContent();
    expect(caneFirst).toContain('Wild Turkey');
    expect(caneFirst).toMatch(/Observed on 4 outings in the past 30 days \(Cane Ridge\)\./);
    expect(errors).toEqual([]);
  });

  test('QM-CFG-02: pin, exclude, restore, custom species, button count 1..9, manual reorder, seasonal override, custom area, preview, reset, Escape focus restore', async ({ page }) => {
    const errors = collectErrors(page);
    await blockExternal(page);
    await installMockGeolocation(page);
    await openCapture(page);

    // Open config via #qm-open-config (for Escape focus restore check)
    await page.click('#qm-open-config');
    await expect(page.locator('#qm-config-overlay')).toBeVisible();

    // Pin & Unpin & Exclude & Restore
    await page.locator('#qm-cfg-resolved-list button[data-qm-pin-toggle]').first().click();
    await expect(page.locator('#qm-cfg-resolved-list .qm-cfg-item-name').first()).toContainText('📌');
    await page.locator('#qm-cfg-resolved-list button[data-qm-pin-toggle]').first().click();
    await expect(page.locator('#qm-cfg-resolved-list .qm-cfg-item-name').first()).not.toContainText('📌');

    const excludedKey = await page.locator('#qm-cfg-resolved-list button[data-qm-exclude]').first().getAttribute('data-qm-exclude');
    await page.locator('#qm-cfg-resolved-list button[data-qm-exclude]').first().click();
    await expect(page.locator(`button[data-qm-restore-excluded="${excludedKey}"]`)).toBeVisible();
    await page.locator(`button[data-qm-restore-excluded="${excludedKey}"]`).click();
    await expect(page.locator(`button[data-qm-restore-excluded="${excludedKey}"]`)).toHaveCount(0);

    // Button count stepper 1..12 + layout preview check (await each async re-render)
    for (let n = 7; n <= 12; n++) {
      await page.click('#qm-cfg-count-inc');
      await expect(page.locator('#qm-cfg-count-val')).toHaveText(String(n));
    }
    await expect(page.locator('#qm-cfg-count-inc')).toBeDisabled();
    await expect(page.locator('#qm-cfg-preview .qm-preview-chip')).toHaveCount(12);
    await expect(page.locator('#qm-grid button.qm-btn')).toHaveCount(12);

    for (let n = 11; n >= 1; n--) {
      await page.click('#qm-cfg-count-dec');
      await expect(page.locator('#qm-cfg-count-val')).toHaveText(String(n));
    }
    await expect(page.locator('#qm-cfg-count-dec')).toBeDisabled();
    await expect(page.locator('#qm-cfg-preview .qm-preview-chip')).toHaveCount(1);
    await expect(page.locator('#qm-grid button.qm-btn')).toHaveCount(1);

    for (let n = 2; n <= 6; n++) {
      await page.click('#qm-cfg-count-inc');
      await expect(page.locator('#qm-cfg-count-val')).toHaveText(String(n));
    }

    // Custom wildlife creation WITH scientific name and WITHOUT scientific name
    await page.locator('details summary', { hasText: 'Add custom wildlife marker' }).click();
    await page.fill('#qm-custom-label', 'Pileated Woodpecker');
    await page.fill('#qm-custom-sci', 'Dryocopus pileatus');
    await page.selectOption('#qm-custom-cat', 'bird');
    await page.click('#qm-custom-add-btn');
    await expect(page.locator('#qm-cfg-resolved-list')).toContainText('Pileated Woodpecker');

    await page.locator('details summary', { hasText: 'Add custom wildlife marker' }).click();
    await page.fill('#qm-custom-label', 'Mystery Frog');
    await page.fill('#qm-custom-sci', '');
    await page.selectOption('#qm-custom-cat', 'amphibian');
    await page.click('#qm-custom-add-btn');
    await expect(page.locator('#qm-cfg-resolved-list')).toContainText('Mystery Frog');

    const customCheck = await page.evaluate(() => {
      const cm = window.__WFR_TEST__.getQuickMarkerState().config.customMarkers;
      return Object.values(cm);
    });
    expect(customCheck.find(c => c.label === 'Pileated Woodpecker').scientificName).toBe('Dryocopus pileatus');
    expect(customCheck.find(c => c.label === 'Mystery Frog').scientificName).toBeNull();

    // Switch to Manual mode: reorder Up/Down, Remove, Add
    await page.click('button[data-qm-mode="manual"]');
    await expect(page.locator('button[data-qm-mode="manual"]')).toHaveAttribute('aria-pressed', 'true');
    const secondBefore = await page.locator('#qm-cfg-resolved-list .qm-cfg-item').nth(1).getAttribute('data-cfg-marker');
    await page.locator(`button[data-qm-move-up="${secondBefore}"]`).click();
    await expect(page.locator('#qm-cfg-resolved-list .qm-cfg-item').first()).toHaveAttribute('data-cfg-marker', secondBefore);
    await page.locator(`button[data-qm-move-down="${secondBefore}"]`).click();
    await expect(page.locator('#qm-cfg-resolved-list .qm-cfg-item').nth(1)).toHaveAttribute('data-cfg-marker', secondBefore);

    await page.locator(`button[data-qm-manual-remove="${secondBefore}"]`).click();
    await expect(page.locator(`#qm-cfg-resolved-list .qm-cfg-item[data-cfg-marker="${secondBefore}"]`)).toHaveCount(0);
    await page.locator(`button[data-qm-manual-add="${secondBefore}"]`).click();
    await expect(page.locator(`#qm-cfg-resolved-list .qm-cfg-item[data-cfg-marker="${secondBefore}"]`)).toHaveCount(1);

    // Switch to Seasonal mode: cross-year profile (Jan 10 falls in 11-15..03-15) & manual override
    await page.evaluate(() => window.__WFR_TEST__.setQuickMarkerClockOverride(Date.parse('2027-01-10T12:00:00Z')));
    await page.click('button[data-qm-mode="seasonal"]');
    await expect(page.locator('#qm-cfg-seasonal-profile')).toBeVisible();
    await page.selectOption('#qm-cfg-area', 'gibson_lake');
    await expect(page.locator('#qm-config-body')).toContainText('Gibson Lake Winter Waterfowl & Eagles');

    await page.selectOption('#qm-cfg-seasonal-profile', 'snakey_point_herps');
    await expect(page.locator('#qm-config-body')).toContainText('Snakey Point Warm Herps & Creek');

    // Create Custom Geographic Area
    await page.locator('details summary', { hasText: 'Manage geographic areas' }).click();
    await page.fill('#qm-area-name', 'Patoka River Bottoms');
    await page.fill('#qm-area-lat', '38.395');
    await page.fill('#qm-area-lon', '-87.520');
    await page.fill('#qm-area-rad', '3.5');
    await page.fill('#qm-area-kw', 'patoka, bottoms');
    await page.click('#qm-area-save');
    await expect(page.locator('#qm-cfg-area')).toContainText('Patoka River Bottoms');

    // Restore defaults
    await page.click('#qm-cfg-reset');
    await expect(page.locator('button[data-qm-mode="adaptive"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#qm-cfg-count-val')).toHaveText('6');

    // Escape closes modal and restores focus to #qm-open-config
    await page.keyboard.press('Escape');
    await expect(page.locator('#qm-config-overlay')).toBeHidden();
    const focusedId = await page.evaluate(() => document.activeElement && document.activeElement.id);
    expect(focusedId).toBe('qm-open-config');
    expect(errors).toEqual([]);
  });
});

/* =========================================================================
   5. Responsive Mobile & Desktop Regression + Screenshots (QM-UI-*)
   ========================================================================= */
test.describe('Quick Markers — Responsive Mobile & Desktop + Screenshots', () => {
  test('QM-UI-01..03: portrait viewports have zero overflow, >=44px touch targets, >=4.5:1 outdoor contrast, and clean map coexistence', async ({ page }) => {
    const errors = collectErrors(page);
    await blockExternal(page);
    await mockTiles(page);
    await installMockGeolocation(page);
    await openCapture(page, { viewport: { width: 390, height: 844 } });

    const viewports = [
      { width: 320, height: 568 },
      { width: 360, height: 740 },
      { width: 390, height: 844 },
      { width: 412, height: 915 },
      { width: 430, height: 932 }
    ];

    // Trigger one sighting so toast + undo button are also measured on each viewport
    await page.click('#qm-grid button.qm-btn >> nth=0');
    await expect(page.locator('#qm-toast')).toBeVisible();

    for (const vp of viewports) {
      await page.setViewportSize(vp);
      await page.waitForTimeout(80);
      const metrics = await page.evaluate(() => {
        const docScroll = document.documentElement.scrollWidth;
        const docClient = document.documentElement.clientWidth;
        const btns = Array.from(document.querySelectorAll('#qm-grid button.qm-btn, #qm-open-config, #qm-undo-btn')).map(el => {
          const r = el.getBoundingClientRect();
          return { id: el.id || el.dataset.qmId, width: r.width, height: r.height };
        });
        return { docScroll, docClient, btns };
      });
      expect(metrics.docScroll, `overflow at ${vp.width}x${vp.height}`).toBeLessThanOrEqual(metrics.docClient);
      for (const b of metrics.btns) {
        expect(b.height, `${b.id} height at ${vp.width}`).toBeGreaterThanOrEqual(44);
        expect(b.width, `${b.id} width at ${vp.width}`).toBeGreaterThanOrEqual(44);
      }
    }

    // Outdoor contrast check (>= 4.5:1) on .qm-btn in dark and light themes
    for (const theme of ['dark', 'light']) {
      await page.evaluate(t => window.__WFR_TEST__.applyTheme(t), theme);
      await page.waitForTimeout(260); // allow 140ms CSS background-color transition to settle
      const ratios = await page.evaluate(() => {
        const parseRgb = s => {
          const m = s.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
          return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : [0, 0, 0];
        };
        const lum = ([r, g, b]) => {
          const lin = [r, g, b].map(v => {
            const c = v / 255;
            return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
          });
          return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
        };
        const contrast = (c1, c2) => {
          const l1 = lum(c1), l2 = lum(c2);
          return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
        };
        return Array.from(document.querySelectorAll('#qm-grid button.qm-btn')).map(btn => {
          const bg = parseRgb(getComputedStyle(btn).backgroundColor);
          const label = btn.querySelector('.qm-btn-label') || btn;
          const fg = parseRgb(getComputedStyle(label).color);
          return { id: btn.dataset.qmId, ratio: contrast(fg, bg) };
        });
      });
      expect(ratios.length).toBeGreaterThan(0);
      for (const item of ratios) {
        expect(item.ratio, `${theme} contrast for ${item.id}`).toBeGreaterThanOrEqual(4.5);
      }
    }

    // Reset to dark and verify Capture Map + Quick Markers coexist on 390x844 with zero overlap/overflow
    await page.evaluate(() => window.__WFR_TEST__.applyTheme('dark'));
    await page.setViewportSize({ width: 390, height: 844 });
    await page.click('#capture-map-toggle');
    await waitFor(page, () => window.__WFR_TEST__.getCaptureMapState().initialized);
    await expect(page.locator('#capture-map-region')).toBeVisible();
    await expect(page.locator('#qm-panel')).toBeVisible();

    const layoutCheck = await page.evaluate(() => {
      const mapRect = document.getElementById('capture-map-region').getBoundingClientRect();
      const qmRect = document.getElementById('qm-panel').getBoundingClientRect();
      const actionsRect = document.querySelector('.cap-actions').getBoundingClientRect();
      return {
        scroll: document.documentElement.scrollWidth,
        client: document.documentElement.clientWidth,
        mapBottom: mapRect.bottom,
        qmTop: qmRect.top,
        qmBottom: qmRect.bottom,
        actionsTop: actionsRect.top
      };
    });
    expect(layoutCheck.scroll).toBeLessThanOrEqual(layoutCheck.client);
    expect(layoutCheck.mapBottom).toBeLessThanOrEqual(layoutCheck.qmTop + 1);
    expect(layoutCheck.qmBottom).toBeLessThanOrEqual(layoutCheck.actionsTop + 1);
    expect(errors).toEqual([]);
  });

  test('QM-UI-04: desktop viewports hide Quick Markers panel & toast while Admin config opens cleanly', async ({ page }) => {
    const errors = collectErrors(page);
    await blockExternal(page);
    await installMockGeolocation(page);
    await openCapture(page, { viewport: { width: 1024, height: 900 } });

    for (const vp of [{ width: 1024, height: 900 }, { width: 1440, height: 900 }]) {
      await page.setViewportSize(vp);
      await expect(page.locator('#qm-panel')).toBeHidden();
      await expect(page.locator('#qm-toast')).toBeHidden();
    }

    // Even if a toast were triggered programmatically, desktop hides #qm-toast
    await page.evaluate(() => window.__WFR_TEST__.captureQuickMarkerSighting('bald_eagle'));
    await expect(page.locator('#qm-toast')).toBeHidden();

    // Admin config trigger opens dialog cleanly on desktop and Escape restores focus
    await page.evaluate(() => document.querySelector('nav#tabs button[data-tab="admin"]').click());
    await page.click('#admin-open-qm-config');
    await expect(page.locator('#qm-config-overlay')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#qm-config-overlay')).toBeHidden();
    const focused = await page.evaluate(() => document.activeElement && document.activeElement.id);
    expect(focused).toBe('admin-open-qm-config');
    expect(errors).toEqual([]);
  });

  test('QM-UI-05: capture 8 clean PNG screenshots for mobile & desktop visual verification', async ({ page }) => {
    const errors = collectErrors(page);
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
    await blockExternal(page);
    await installMockGeolocation(page);
    await openCapture(page, { viewport: { width: 390, height: 844 } });

    const fixedNow = Date.parse('2026-12-13T18:00:00Z');
    await page.evaluate(async t => {
      const T = window.__WFR_TEST__;
      T.setQuickMarkerClockOverride(t);
      await T.db.outings.bulkPut([
        { localOutingId: 'ss-o1', startedAt: t - 86400000, endedAt: t - 82800000, status: 'completed', source: 'wfr_local' },
        { localOutingId: 'ss-o2', startedAt: t - 2 * 86400000, endedAt: t - 2 * 86400000 + 3600000, status: 'completed', source: 'wfr_local' },
        { localOutingId: 'ss-o3', startedAt: t - 3 * 86400000, endedAt: t - 3 * 86400000 + 3600000, status: 'completed', source: 'wfr_local' }
      ]);
      await T.db.observations.bulkPut([
        { localId: 'ss-1', outingLocalId: 'ss-o1', createdAt: t - 86400000, startedAt: t - 86400000, subjectCommonName: 'Bald Eagle', category: 'bird', latitude: 38.368, longitude: -87.768, submitStatus: 'ready' },
        { localId: 'ss-2', outingLocalId: 'ss-o2', createdAt: t - 2 * 86400000, startedAt: t - 2 * 86400000, subjectCommonName: 'Bald Eagle', category: 'bird', latitude: 38.368, longitude: -87.768, submitStatus: 'ready' },
        { localId: 'ss-3', outingLocalId: 'ss-o3', createdAt: t - 3 * 86400000, startedAt: t - 3 * 86400000, subjectCommonName: 'Great Blue Heron', category: 'bird', latitude: 38.368, longitude: -87.768, submitStatus: 'ready' }
      ]);
      await T.refreshQuickMarkers({ force: true });
      await T.startOuting();
      window.__emitGeo(t, 38.368, -87.768, 7);
    }, fixedNow);
    await waitFor(page, () => !!window.__WFR_TEST__.getLastTrackerFix());

    // 1. mobile-adaptive-dark.png
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'mobile-adaptive-dark.png') });

    // 2. mobile-adaptive-light.png
    await page.evaluate(() => window.__WFR_TEST__.applyTheme('light'));
    await page.waitForTimeout(80);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'mobile-adaptive-light.png') });

    // 5. mobile-saved-undo-toast.png (right after tap while in adaptive dark or light; switch back to dark for crisp contrast)
    await page.evaluate(() => window.__WFR_TEST__.applyTheme('dark'));
    await page.click('#qm-grid button.qm-btn >> nth=0');
    await expect(page.locator('#qm-toast')).toBeVisible();
    await expect(page.locator('#qm-undo-btn')).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'mobile-saved-undo-toast.png') });

    // 6. mobile-config-adaptive.png (open config modal showing explanations + preview)
    await page.click('#qm-open-config');
    await expect(page.locator('#qm-config-overlay')).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'mobile-config-adaptive.png') });
    await page.keyboard.press('Escape');
    await expect(page.locator('#qm-config-overlay')).toBeHidden();

    // Stop outing so mode switches update live panel
    await page.evaluate(async () => window.__WFR_TEST__.stopOuting());

    // 3. mobile-seasonal.png
    await page.evaluate(async () => {
      const T = window.__WFR_TEST__;
      const cfg = T.getQuickMarkerState().config;
      cfg.mode = 'seasonal';
      cfg.selectedAreaId = 'gibson_lake';
      await T.saveQuickMarkerConfig(cfg);
    });
    await expect(page.locator('#qm-context-badge')).toContainText('Seasonal');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'mobile-seasonal.png') });

    // 4. mobile-manual.png
    await page.evaluate(async () => {
      const T = window.__WFR_TEST__;
      const cfg = T.getQuickMarkerState().config;
      cfg.mode = 'manual';
      await T.saveQuickMarkerConfig(cfg);
    });
    await expect(page.locator('#qm-context-badge')).toContainText('Manual');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'mobile-manual.png') });

    // 7. mobile-320-width.png
    await page.setViewportSize({ width: 320, height: 568 });
    await page.waitForTimeout(80);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'mobile-320-width.png') });

    // 8. desktop-capture-unchanged.png
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.waitForTimeout(80);
    await expect(page.locator('#qm-panel')).toBeHidden();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'desktop-capture-unchanged.png') });

    expect(errors).toEqual([]);
  });
});
