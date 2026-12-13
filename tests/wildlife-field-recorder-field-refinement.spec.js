/* Wildlife Field Recorder — Field Interface Refinement QA suite (v2026.12.13.3)
 *
 * Covers Section C acceptance criteria:
 *  1. Capture Map toggle, localStorage persistence, background GPS tracking, & state restoration
 *  2. Compact outing strip & Details toggle (mobile collapse + desktop always-expanded + wake lock)
 *  3. Quick Marker capacity (6, 9, 12), Map-visible horizontal snap paging, Map-hidden full layout,
 *     muscle-memory stability, zero layout-shift floating toast, & 5-viewport fit/touch-target matrix
 *  4. Simplified Process / Submit (#tab-process), concurrency lock, failed banner & Advanced tools
 *  5. Visual verification PNG screenshots saved outside the repo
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
const SCREENSHOT_DIR = '/Users/hmarquardt/.gemini/antigravity-cli/brain/3e6ec098-aa52-4f24-8c73-5961d8845a6c/scratch/screenshots/refinement';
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

function blockExternal(page, { allowOpenMeteo = false } = {}) {
  return page.route(/openrouter\.ai|analytics|open-meteo\.com|nominatim\.openstreetmap\.org|api\.gbif\.org/, route => {
    const url = route.request().url();
    if (/analytics-lite\.js|lab\.aismallbizguru\.com|analytics\.aismallbizguru\.com/.test(url)) {
      return route.fulfill({ status: 204, body: '' });
    }
    if (/open-meteo\.com/.test(url)) {
      if (allowOpenMeteo) {
        return jsonResponse(route, 200, {
          latitude: 38.368,
          longitude: -87.768,
          current: {
            temperature_2m: 64.2,
            relative_humidity_2m: 58,
            apparent_temperature: 63.0,
            precipitation: 0,
            weather_code: 1,
            cloud_cover: 20,
            wind_speed_10m: 6.5
          },
          hourly: {
            time: ['2026-12-13T18:00'],
            temperature_2m: [64.2],
            relative_humidity_2m: [58],
            weather_code: [1],
            wind_speed_10m: [6.5]
          }
        });
      }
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

async function jsonResponse(route, status, body) {
  return route.fulfill({
    status,
    headers: { ...CORS, 'content-type': 'application/json' },
    body: JSON.stringify(body)
  });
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
    window.__emitGeoError = (code = 2, message = 'GPS unavailable') => {
      if (state.failure) state.failure({ code, message });
    };
  }, { fail, initialFix });
}

async function installMockWakeLock(page, { fail = false } = {}) {
  await page.addInitScript(({ fail }) => {
    try { localStorage.removeItem('wfr_keep_screen_awake'); } catch (e) {}
    const requests = [];
    let releaseCount = 0;
    let sentinel = null;
    const makeSentinel = () => {
      const listeners = { release: [] };
      const s = {
        released: false,
        addEventListener(type, fn) { if (listeners[type]) listeners[type].push(fn); },
        async release() {
          if (s.released) return;
          s.released = true;
          releaseCount++;
          listeners.release.forEach(f => f());
        }
      };
      return s;
    };
    navigator.wakeLock = undefined;
    Object.defineProperty(navigator, 'wakeLock', {
      configurable: true,
      get: () => ({
        request: async type => {
          requests.push(type);
          if (fail) throw new Error('NotAllowedError: refused');
          sentinel = makeSentinel();
          return sentinel;
        }
      })
    });
    window.__WAKELOCK_TEST__ = {
      get requests() { return requests.slice(); },
      get releaseCount() { return releaseCount; },
      get sentinel() { return sentinel; }
    };
  }, { fail });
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

async function suspendFollowViaDrag(page) {
  const box = await page.locator('#capture-map').boundingBox();
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx - 60, cy + 50, { steps: 6 });
  await page.mouse.up();
}

const TWELVE_MARKER_IDS = [
  'bald_eagle', 'great_blue_heron', 'red_tailed_hawk', 'turkey_vulture',
  'box_turtle', 'water_snake', 'white_tailed_deer', 'coyote',
  'frog', 'osprey', 'kingfisher', 'wood_duck'
];

/* =========================================================================
   1. Map Toggle, Persistence, Background Tracking, & State Restoration
   ========================================================================= */
test.describe('Refinement — Capture Map Toggle, Persistence & Restoration', () => {
  test('REF-MAP-01: map defaults hidden, toggles label/aria-pressed, and persists across reload', async ({ page }) => {
    const errors = collectErrors(page);
    await blockExternal(page);
    await mockTiles(page);
    await installMockGeolocation(page);
    await openCapture(page);

    const toggle = page.locator('#capture-map-toggle');
    const region = page.locator('#capture-map-region');
    await expect(region).toBeHidden();
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await expect(toggle).toContainText('Show Map');
    expect(await page.evaluate(() => localStorage.getItem('wfr_capture_map_visible'))).toBeNull();

    // Show map -> persists true
    await toggle.click();
    await waitFor(page, () => window.__WFR_TEST__.getCaptureMapState().initialized);
    await expect(region).toBeVisible();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await expect(toggle).toContainText('Hide Map');
    expect(await page.evaluate(() => localStorage.getItem('wfr_capture_map_visible'))).toBe('true');

    // Reload -> map restored visible
    await reloadToCapture(page);
    await waitFor(page, () => window.__WFR_TEST__.getCaptureMapState().initialized);
    await expect(region).toBeVisible();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await expect(toggle).toContainText('Hide Map');

    // Hide map -> persists false and survives reload
    await toggle.click();
    await expect(region).toBeHidden();
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await expect(toggle).toContainText('Show Map');
    expect(await page.evaluate(() => localStorage.getItem('wfr_capture_map_visible'))).toBe('false');

    await reloadToCapture(page);
    await expect(region).toBeHidden();
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await expect(toggle).toContainText('Show Map');
    expect(errors).toEqual([]);
  });

  test('REF-MAP-02: paused follow + pan/zoom + background GPS fixes + Quick Marker capture restore faithfully on re-show', async ({ page }) => {
    const errors = collectErrors(page);
    await blockExternal(page);
    await mockTiles(page);
    await installMockGeolocation(page);
    await openCapture(page);

    // Enable map + Full trail + start outing + emit initial fixes
    await page.click('#capture-map-toggle');
    await waitFor(page, () => window.__WFR_TEST__.getCaptureMapState().initialized);
    await page.click('#capture-trail-toggle'); // recent
    await page.click('#capture-trail-toggle'); // full
    await expect(page.locator('#capture-trail-toggle')).toContainText('Trail: Full');

    await page.evaluate(async () => {
      await window.__WFR_TEST__.startOuting();
      const t = Date.now();
      window.__emitGeo(t, 38.368, -87.768, 7);
      window.__emitGeo(t + 6000, 38.369, -87.767, 7);
    });
    await waitFor(page, () => window.__WFR_TEST__.getCaptureMapState().trailLatLngs === 2);

    // Pan + zoom to suspend follow
    await suspendFollowViaDrag(page);
    await page.evaluate(() => {
      // Zoom out to verify zoom level restoration too
      const btn = document.querySelector('#capture-map .leaflet-control-zoom-out');
      if (btn) btn.click();
    });
    await waitFor(page, () => {
      const s = window.__WFR_TEST__.getCaptureMapState();
      return s.follow === false && s.zoom !== 15;
    });
    await expect(page.locator('#capture-recenter')).toBeVisible();
    const savedBeforeHide = await page.evaluate(() => {
      const s = window.__WFR_TEST__.getCaptureMapState();
      return { center: s.center, zoom: s.zoom, follow: s.follow };
    });

    // Hide Map
    await page.click('#capture-map-toggle');
    await expect(page.locator('#capture-map-region')).toBeHidden();

    // Emit newer GPS fixes while map is hidden and capture a Quick Marker sighting
    await page.evaluate(() => {
      const t = Date.now();
      window.__emitGeo(t + 12000, 38.371, -87.765, 6);
      window.__emitGeo(t + 18000, 38.373, -87.763, 5);
    });
    await waitFor(page, async () => (await window.__WFR_TEST__.db.outingPoints.count()) === 4);

    const bgState = await page.evaluate(() => ({
      outing: window.__WFR_TEST__.getActiveOuting(),
      fix: window.__WFR_TEST__.getLastTrackerFix()
    }));
    expect(bgState.outing.distanceMeters).toBeGreaterThan(200);
    expect(bgState.fix.latitude).toBeCloseTo(38.373, 4);
    expect(bgState.fix.longitude).toBeCloseTo(-87.763, 4);

    // Capture Quick Marker while map is hidden -> records accurate latest GPS
    await page.click('#qm-grid button.qm-btn >> nth=0');
    await waitFor(page, async () => (await window.__WFR_TEST__.db.observations.count()) === 1);
    const hiddenObs = await page.evaluate(async () => (await window.__WFR_TEST__.db.observations.toArray())[0]);
    expect(hiddenObs.gpsStatus).toBe('ok');
    expect(hiddenObs.latitude).toBeCloseTo(38.373, 4);
    expect(hiddenObs.longitude).toBeCloseTo(-87.763, 4);

    // Re-show Map -> restores previous center/zoom, follow === false, recenter visible, trail points, & observation marker
    await page.click('#capture-map-toggle');
    await expect(page.locator('#capture-map-region')).toBeVisible();
    await waitFor(page, expectedZoom => {
      const s = window.__WFR_TEST__.getCaptureMapState();
      return s.trailLatLngs === 4 && s.sightingCount === 1 && s.zoom === expectedZoom;
    }, savedBeforeHide.zoom);
    await page.waitForTimeout(120);

    const restored = await page.evaluate(() => window.__WFR_TEST__.getCaptureMapState());
    expect(restored.follow).toBe(false);
    expect(restored.recenterVisible).toBe(true);
    expect(restored.zoom).toBe(savedBeforeHide.zoom);
    expect(Math.abs(restored.center.lat - savedBeforeHide.center.lat)).toBeLessThan(0.0005);
    expect(Math.abs(restored.center.lng - savedBeforeHide.center.lng)).toBeLessThan(0.0005);
    expect(restored.trailPointCount).toBe(4);
    expect(restored.trailLatLngs).toBe(4);
    expect(restored.sightingCount).toBe(1);
    expect(restored.sightingIds).toContain(hiddenObs.localId);
    expect(errors).toEqual([]);
  });

  test('REF-MAP-03: when following is active, hiding Map -> emitting newer GPS fix -> showing Map restores follow and pans to latest vehicle fix', async ({ page }) => {
    const errors = collectErrors(page);
    await blockExternal(page);
    await mockTiles(page);
    await installMockGeolocation(page);
    await openCapture(page);

    await page.click('#capture-map-toggle');
    await waitFor(page, () => window.__WFR_TEST__.getCaptureMapState().initialized);
    await page.evaluate(async () => {
      await window.__WFR_TEST__.startOuting();
      window.__emitGeo(Date.now(), 38.368, -87.768, 7);
    });
    await waitFor(page, () => window.__WFR_TEST__.getCaptureMapState().vehicle !== null);
    expect(await page.evaluate(() => window.__WFR_TEST__.getCaptureMapState().follow)).toBe(true);
    await expect(page.locator('#capture-recenter')).toBeHidden();

    // Hide map while following === true
    await page.click('#capture-map-toggle');
    await expect(page.locator('#capture-map-region')).toBeHidden();

    // Move significantly (> 2 km) while map is hidden
    await page.evaluate(() => {
      window.__emitGeo(Date.now() + 10000, 38.395, -87.740, 6);
    });
    await waitFor(page, () => {
      const fix = window.__WFR_TEST__.getLastTrackerFix();
      return fix && Math.abs(fix.latitude - 38.395) < 0.001;
    });

    // Re-show map -> restores follow and pans to latest vehicle fix
    await page.click('#capture-map-toggle');
    await waitFor(page, () => {
      const s = window.__WFR_TEST__.getCaptureMapState();
      return s.visible && s.follow === true && s.center && Math.abs(s.center.lat - 38.395) < 0.01;
    });
    await page.waitForTimeout(200);

    const state = await page.evaluate(() => window.__WFR_TEST__.getCaptureMapState());
    expect(state.follow).toBe(true);
    expect(state.recenterVisible).toBe(false);
    expect(state.center.lat).toBeGreaterThan(38.39);
    expect(Math.abs(state.center.lng - (-87.740))).toBeLessThan(0.01);
    expect(errors).toEqual([]);
  });
});

/* =========================================================================
   2. Compact Outing Strip & Details Toggle (Mobile & Desktop)
   ========================================================================= */
test.describe('Refinement — Compact Outing Strip & Details Toggle', () => {
  test('REF-OUTING-01..02: mobile compact strip metrics, collapsed Details by default, Details expand & functional Wake Lock', async ({ page }) => {
    const errors = collectErrors(page);
    await blockExternal(page);
    await installMockGeolocation(page);
    await installMockWakeLock(page);
    await openCapture(page, { viewport: { width: 390, height: 844 } });

    const detailsToggle = page.locator('#outing-details-toggle');
    const details = page.locator('#outing-details');
    await expect(detailsToggle).toBeVisible();
    await expect(detailsToggle).toHaveAttribute('aria-expanded', 'false');
    await expect(details).toBeHidden();
    await expect(page.locator('#outing-toggle')).toHaveText('Start Outing');

    // Start outing -> compact strip updates without expanding Details
    await page.click('#outing-toggle');
    await waitFor(page, () => !!window.__WFR_TEST__.getActiveOuting());
    await expect(details).toBeHidden();
    await expect(page.locator('#outing-toggle')).toHaveText('Stop Outing');
    await expect(page.locator('#outing-title')).toContainText('Outing active');

    // Emit fixes + capture 1 quick marker -> verify compact strip metrics
    await page.evaluate(() => {
      const t = Date.now();
      window.__emitGeo(t, 38.368, -87.768, 9);
      window.__emitGeo(t + 5000, 38.370, -87.766, 11);
    });
    await waitFor(page, async () => (await window.__WFR_TEST__.db.outingPoints.count()) === 2);
    await page.click('#qm-grid button.qm-btn >> nth=0');
    await waitFor(page, async () => (await window.__WFR_TEST__.db.observations.count()) === 1);

    const metrics = page.locator('#outing-metrics');
    await expect(metrics).toBeVisible();
    await expect(metrics).toContainText('⏱');
    await expect(metrics).toContainText('GPS ±11m');
    await expect(metrics).toContainText('mi');
    await expect(metrics).toContainText('1 obs');

    // Tracker error updates compact strip to GPS err
    await page.evaluate(() => window.__emitGeoError(2, 'Signal lost'));
    await expect(metrics).toContainText('GPS err');

    // Click Details -> expands #outing-details, revealing wake-lock & import-outing
    await detailsToggle.click();
    await expect(detailsToggle).toHaveAttribute('aria-expanded', 'true');
    await expect(details).toBeVisible();
    await expect(page.locator('#wake-lock-row')).toBeVisible();
    await expect(page.locator('#wake-note')).toBeVisible();
    await expect(page.locator('#import-outing-btn')).toBeVisible();

    // Wake lock works inside expanded Details
    await page.click('#wake-toggle');
    await waitFor(page, () => window.__WFR_TEST__.getWakeLockState().held === true);
    expect(await page.evaluate(() => window.__WAKELOCK_TEST__.requests)).toEqual(['screen']);
    await page.click('#wake-toggle');
    await waitFor(page, () => window.__WFR_TEST__.getWakeLockState().held === false);
    expect(await page.evaluate(() => window.__WAKELOCK_TEST__.releaseCount)).toBe(1);

    // Collapse back
    await detailsToggle.click();
    await expect(detailsToggle).toHaveAttribute('aria-expanded', 'false');
    await expect(details).toBeHidden();
    expect(errors).toEqual([]);
  });

  test('REF-OUTING-03: desktop (1280x720) keeps #outing-details expanded, wake-lock visible, and Quick Markers hidden', async ({ page }) => {
    const errors = collectErrors(page);
    await blockExternal(page);
    await installMockGeolocation(page);
    await installMockWakeLock(page);
    await openCapture(page, { viewport: { width: 1280, height: 720 } });

    await expect(page.locator('#outing-details-toggle')).toBeHidden();
    await expect(page.locator('#outing-details')).toBeVisible();
    await expect(page.locator('#wake-lock-row')).toBeVisible();
    await expect(page.locator('#wake-note')).toBeVisible();
    await expect(page.locator('#import-outing-btn')).toBeVisible();
    await expect(page.locator('#qm-panel')).toBeHidden();
    await expect(page.locator('#qm-toast')).toBeHidden();

    // Wake lock functional on desktop without clicking Details
    await page.click('#wake-toggle');
    await waitFor(page, () => window.__WFR_TEST__.getWakeLockState().held === true);
    expect(errors).toEqual([]);
  });
});

/* =========================================================================
   3. Quick Marker Capacity (6/9/12), Snap Paging, Stability & Viewport Fit
   ========================================================================= */
test.describe('Refinement — Quick Marker Capacity, Paging, Stability & Viewport Fit', () => {
  test('REF-QM-01..03: capacity 6, 9, and 12 layouts across map visible/hidden and swipe paging without accidental capture', async ({ page }) => {
    const errors = collectErrors(page);
    await blockExternal(page);
    await mockTiles(page);
    await installMockGeolocation(page);
    await openCapture(page, { viewport: { width: 390, height: 844 } });

    // A. Default 6 markers: Map hidden AND Map visible -> 3x2, overflow bar hidden
    for (const showMap of [false, true]) {
      await page.evaluate(v => window.__WFR_TEST__.captureMapSetEnabled(v), showMap);
      const info = await page.evaluate(() => window.__WFR_TEST__.getQuickMarkerLayoutInfo());
      expect(info.markerCount).toBe(6);
      expect(info.cols).toBe(3);
      expect(info.paged).toBe(false);
      expect(info.overflowVisible).toBe(false);
      await expect(page.locator('#qm-overflow-bar')).toBeHidden();
      await expect(page.locator('#qm-grid button.qm-btn')).toHaveCount(6);
    }

    // B. Configure 12 markers
    await page.evaluate(async ids => {
      const T = window.__WFR_TEST__;
      const cfg = T.getQuickMarkerState().config;
      cfg.mode = 'manual';
      cfg.buttonCount = 12;
      cfg.manualIds = ids.slice();
      await T.saveQuickMarkerConfig(cfg);
    }, TWELVE_MARKER_IDS);

    // Map visible on 390x844 -> .qm-grid.qm-paged with 2 pages of 6 buttons + overflow bar
    await expect(page.locator('#qm-grid')).toHaveClass(/qm-paged/);
    await expect(page.locator('#qm-grid .qm-page')).toHaveCount(2);
    await expect(page.locator('#qm-grid .qm-page').nth(0).locator('button.qm-btn')).toHaveCount(6);
    await expect(page.locator('#qm-grid .qm-page').nth(1).locator('button.qm-btn')).toHaveCount(6);
    const page1Ids = await page.locator('#qm-grid .qm-page').nth(0).locator('button.qm-btn').evaluateAll(els => els.map(e => e.dataset.qmId));
    const page2Ids = await page.locator('#qm-grid .qm-page').nth(1).locator('button.qm-btn').evaluateAll(els => els.map(e => e.dataset.qmId));
    expect(page1Ids).toEqual(TWELVE_MARKER_IDS.slice(0, 6));
    expect(page2Ids).toEqual(TWELVE_MARKER_IDS.slice(6, 12));

    await expect(page.locator('#qm-overflow-bar')).toBeVisible();
    await expect(page.locator('#qm-overflow-label')).toHaveText('1–6 of 12');
    await expect(page.locator('#qm-page-dots .qm-page-dot')).toHaveCount(2);
    await expect(page.locator('#qm-page-dots .qm-page-dot').nth(0)).toHaveAttribute('aria-current', 'true');

    // Click Next -> updates to 7-12 of 12
    await page.click('#qm-page-next');
    await expect(page.locator('#qm-overflow-label')).toHaveText('7–12 of 12');
    await expect(page.locator('#qm-page-dots .qm-page-dot').nth(1)).toHaveAttribute('aria-current', 'true');

    // Simulate horizontal swipe/drag on #qm-grid back to page 1 (pointerdown/pointermove dx=60 + scroll + click event)
    // and assert NO accidental observation is recorded.
    const box = await page.locator('#qm-grid').boundingBox();
    const startX = box.x + box.width * 0.25;
    const startY = box.y + box.height * 0.5;
    await page.evaluate(() => {
      const grid = document.getElementById('qm-grid');
      const btn = grid.querySelector('.qm-page[data-page-index="1"] button.qm-btn');
      const rect = btn.getBoundingClientRect();
      btn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: rect.left + 15, clientY: rect.top + 15, pointerType: 'touch' }));
      btn.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: rect.left + 75, clientY: rect.top + 16, pointerType: 'touch' }));
      grid.scrollLeft = 0;
      grid.dispatchEvent(new Event('scroll'));
      btn.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: rect.left + 75, clientY: rect.top + 16, pointerType: 'touch' }));
      btn.click();
    });
    await expect(page.locator('#qm-overflow-label')).toHaveText('1–6 of 12');
    expect(await page.evaluate(() => window.__WFR_TEST__.db.observations.count())).toBe(0);
    // Also exercise real mouse/pointer drag across #qm-grid
    await page.mouse.move(startX, startY);
    await page.mouse.down();
    await page.mouse.move(startX + 60, startY, { steps: 5 });
    await page.mouse.up();
    expect(await page.evaluate(() => window.__WFR_TEST__.db.observations.count())).toBe(0);

    // Map hidden across 390x844, 360x640, 412x915, 430x932 -> flat 3x4 grid, all 12 visible simultaneously
    await page.click('#capture-map-toggle');
    await expect(page.locator('#capture-map-region')).toBeHidden();
    for (const vp of [
      { width: 390, height: 844 },
      { width: 360, height: 640 },
      { width: 412, height: 915 },
      { width: 430, height: 932 }
    ]) {
      await page.setViewportSize(vp);
      await page.waitForTimeout(80);
      const layout = await page.evaluate(() => {
        const info = window.__WFR_TEST__.getQuickMarkerLayoutInfo();
        const grid = document.getElementById('qm-grid');
        const btns = Array.from(grid.querySelectorAll('button.qm-btn')).map(b => b.getBoundingClientRect());
        const rows = new Set(btns.map(r => Math.round(r.top)));
        return { info, pagedClass: grid.classList.contains('qm-paged'), btnCount: btns.length, rowCount: rows.size, overflowScrollWidth: grid.scrollWidth, clientWidth: grid.clientWidth };
      });
      expect(layout.info.paged, `map hidden ${vp.width}x${vp.height}`).toBe(false);
      expect(layout.info.cols).toBe(3);
      expect(layout.info.overflowVisible).toBe(false);
      expect(layout.pagedClass).toBe(false);
      expect(layout.btnCount).toBe(12);
      expect(layout.rowCount).toBe(4);
      expect(layout.overflowScrollWidth).toBeLessThanOrEqual(layout.clientWidth + 1);
      await expect(page.locator('#qm-overflow-bar')).toBeHidden();
    }

    // C. Configure 9 markers with Map visible:
    //    412x915 and 430x932 render 3x3 without paging; 390x844, 360x640, 320x568 stay paged 3x2
    await page.setViewportSize({ width: 390, height: 844 });
    await page.click('#capture-map-toggle');
    await waitFor(page, () => window.__WFR_TEST__.getCaptureMapState().visible);
    await page.evaluate(async ids => {
      const T = window.__WFR_TEST__;
      const cfg = T.getQuickMarkerState().config;
      cfg.buttonCount = 9;
      cfg.manualIds = ids.slice(0, 9);
      await T.saveQuickMarkerConfig(cfg);
    }, TWELVE_MARKER_IDS);

    for (const vp of [{ width: 412, height: 915 }, { width: 430, height: 932 }]) {
      await page.setViewportSize(vp);
      await page.waitForTimeout(80);
      const info = await page.evaluate(() => window.__WFR_TEST__.getQuickMarkerLayoutInfo());
      expect(info.paged, `9 markers tall ${vp.width}x${vp.height}`).toBe(false);
      expect(info.cols).toBe(3);
      await expect(page.locator('#qm-overflow-bar')).toBeHidden();
    }
    for (const vp of [{ width: 390, height: 844 }, { width: 360, height: 640 }, { width: 320, height: 568 }]) {
      await page.setViewportSize(vp);
      await page.waitForTimeout(80);
      const info = await page.evaluate(() => window.__WFR_TEST__.getQuickMarkerLayoutInfo());
      expect(info.paged, `9 markers compact ${vp.width}x${vp.height}`).toBe(true);
      expect(info.totalPages).toBe(2);
      await expect(page.locator('#qm-overflow-bar')).toBeVisible();
      await expect(page.locator('#qm-overflow-label')).toHaveText('1–6 of 9');
    }
    expect(errors).toEqual([]);
  });

  test('REF-QM-04: muscle-memory stability across map toggles, active-outing reload with 12 markers, & zero layout-shift toast', async ({ page }) => {
    const errors = collectErrors(page);
    await blockExternal(page);
    await mockTiles(page);
    await installMockGeolocation(page);
    await openCapture(page, { viewport: { width: 390, height: 844 } });

    // Adaptive 6 markers: toggle Map visible <-> hidden and verify slot keys + computedAt stay unchanged
    const initialState = await page.evaluate(() => {
      const s = window.__WFR_TEST__.getQuickMarkerState().resolved;
      return { computedAt: s.computedAt, keys: s.markers.map(m => m.canonicalKey) };
    });
    expect(initialState.keys.length).toBe(6);

    await page.click('#capture-map-toggle');
    await waitFor(page, () => window.__WFR_TEST__.getCaptureMapState().visible);
    const afterShow = await page.evaluate(() => {
      const s = window.__WFR_TEST__.getQuickMarkerState().resolved;
      return { computedAt: s.computedAt, keys: s.markers.map(m => m.canonicalKey) };
    });
    expect(afterShow.keys).toEqual(initialState.keys);
    expect(afterShow.computedAt).toBe(initialState.computedAt);

    await page.click('#capture-map-toggle');
    await expect(page.locator('#capture-map-region')).toBeHidden();
    const afterHide = await page.evaluate(() => {
      const s = window.__WFR_TEST__.getQuickMarkerState().resolved;
      return { computedAt: s.computedAt, keys: s.markers.map(m => m.canonicalKey) };
    });
    expect(afterHide.keys).toEqual(initialState.keys);
    expect(afterHide.computedAt).toBe(initialState.computedAt);

    // Floating #qm-toast on Capture + Undo causes zero layout shift of #qm-panel or .cap-dock
    const beforeRects = await page.evaluate(() => ({
      qm: document.getElementById('qm-panel').getBoundingClientRect().toJSON(),
      dock: document.querySelector('.cap-dock').getBoundingClientRect().toJSON()
    }));
    await page.click('#qm-grid button.qm-btn >> nth=0');
    await expect(page.locator('#qm-toast')).toBeVisible();
    await expect(page.locator('#qm-undo-btn')).toBeVisible();
    const duringToastRects = await page.evaluate(() => ({
      qm: document.getElementById('qm-panel').getBoundingClientRect().toJSON(),
      dock: document.querySelector('.cap-dock').getBoundingClientRect().toJSON()
    }));
    expect(Math.abs(duringToastRects.qm.top - beforeRects.qm.top)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(duringToastRects.qm.height - beforeRects.qm.height)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(duringToastRects.dock.top - beforeRects.dock.top)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(duringToastRects.dock.bottom - beforeRects.dock.bottom)).toBeLessThanOrEqual(0.5);

    await page.click('#qm-undo-btn');
    await expect(page.locator('#qm-toast')).toBeHidden();
    const afterUndoRects = await page.evaluate(() => ({
      qm: document.getElementById('qm-panel').getBoundingClientRect().toJSON(),
      dock: document.querySelector('.cap-dock').getBoundingClientRect().toJSON()
    }));
    expect(Math.abs(afterUndoRects.qm.top - beforeRects.qm.top)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(afterUndoRects.dock.top - beforeRects.dock.top)).toBeLessThanOrEqual(0.5);

    // Active outing reload with 12 markers restores frozen slots 0..11
    await page.evaluate(async ids => {
      const T = window.__WFR_TEST__;
      const cfg = T.getQuickMarkerState().config;
      cfg.mode = 'manual';
      cfg.buttonCount = 12;
      cfg.manualIds = ids.slice();
      await T.saveQuickMarkerConfig(cfg);
      await T.startOuting();
    }, TWELVE_MARKER_IDS);
    const frozenBeforeReload = await page.evaluate(() =>
      window.__WFR_TEST__.getQuickMarkerState().resolved.markers.map(m => m.canonicalKey)
    );
    expect(frozenBeforeReload.length).toBe(12);

    await reloadToCapture(page);
    const frozenAfterReload = await page.evaluate(() => ({
      active: !!window.__WFR_TEST__.getActiveOuting(),
      keys: window.__WFR_TEST__.getQuickMarkerState().resolved.markers.map(m => m.canonicalKey)
    }));
    expect(frozenAfterReload.active).toBe(true);
    expect(frozenAfterReload.keys).toEqual(frozenBeforeReload);
    expect(errors).toEqual([]);
  });

  test('REF-QM-05: 5-viewport fit, zero horizontal overflow, >=44px touch targets, & vertical height matrix', async ({ page }) => {
    const errors = collectErrors(page);
    await blockExternal(page);
    await mockTiles(page);
    await installMockGeolocation(page);
    await openCapture(page, { viewport: { width: 390, height: 844 } });

    const viewports = [
      { width: 320, height: 568 },
      { width: 360, height: 640 },
      { width: 390, height: 844 },
      { width: 412, height: 915 },
      { width: 430, height: 932 }
    ];
    const scenarios = [
      { name: '6-map-hidden', count: 6, mapVisible: false },
      { name: '6-map-visible', count: 6, mapVisible: true },
      { name: '12-map-hidden', count: 12, mapVisible: false },
      { name: '12-map-visible-paged', count: 12, mapVisible: true }
    ];

    const measurements = [];
    for (const sc of scenarios) {
      await page.evaluate(async ({ count, ids, mapVisible }) => {
        const T = window.__WFR_TEST__;
        const cfg = T.getQuickMarkerState().config;
        cfg.mode = 'manual';
        cfg.buttonCount = count;
        cfg.manualIds = ids.slice(0, count);
        await T.saveQuickMarkerConfig(cfg);
        T.captureMapSetEnabled(mapVisible);
      }, { count: sc.count, ids: TWELVE_MARKER_IDS, mapVisible: sc.mapVisible });
      if (sc.mapVisible) {
        await waitFor(page, () => window.__WFR_TEST__.getCaptureMapState().initialized);
      }

      for (const vp of viewports) {
        await page.setViewportSize(vp);
        await page.waitForTimeout(90);
        const m = await page.evaluate(() => {
          const doc = document.documentElement;
          const targets = Array.from(document.querySelectorAll(
            '#capture-map-toggle, #qm-open-config, .qm-btn, .cap-action'
          )).filter(el => el.offsetParent !== null).map(el => {
            const r = el.getBoundingClientRect();
            return {
              id: el.id || el.dataset.qmId || el.className,
              width: Math.round(r.width * 10) / 10,
              height: Math.round(r.height * 10) / 10
            };
          });
          return {
            scrollWidth: doc.scrollWidth,
            clientWidth: doc.clientWidth,
            scrollHeight: doc.scrollHeight,
            clientHeight: doc.clientHeight,
            dockBottom: Math.round(document.querySelector('.cap-dock').getBoundingClientRect().bottom),
            targets
          };
        });
        measurements.push({
          scenario: sc.name,
          viewport: `${vp.width}x${vp.height}`,
          scrollWidth: m.scrollWidth,
          clientWidth: m.clientWidth,
          scrollHeight: m.scrollHeight,
          clientHeight: m.clientHeight,
          dockBottom: m.dockBottom,
          minTargetHeight: Math.min(...m.targets.map(t => t.height)),
          smallTargets: m.targets.filter(t => t.height < 44 || t.width < 44)
        });

        expect(m.scrollWidth, `horiz overflow ${sc.name} @ ${vp.width}x${vp.height}`).toBeLessThanOrEqual(m.clientWidth);
        for (const t of m.targets) {
          expect(t.height, `${t.id} height in ${sc.name} @ ${vp.width}x${vp.height}`).toBeGreaterThanOrEqual(44);
          expect(t.width, `${t.id} width in ${sc.name} @ ${vp.width}x${vp.height}`).toBeGreaterThanOrEqual(44);
        }
      }
    }

    const vertFailures = [];
    for (const m of measurements) {
      const [w, h] = m.viewport.split('x').map(Number);
      const requireZeroVertScroll =
        w >= 390 ||
        (w === 360 && h === 640 && (m.scenario === '6-map-hidden' || m.scenario === '6-map-visible' || m.scenario === '12-map-hidden'));
      if (requireZeroVertScroll && m.scrollHeight > m.clientHeight) {
        vertFailures.push(`${m.scenario} @ ${m.viewport}: scrollHeight=${m.scrollHeight} > clientHeight=${m.clientHeight}`);
      }
    }
    console.log('VIEWPORT_FIT_MATRIX:', JSON.stringify(measurements));
    expect(vertFailures, `Vertical overflow failures:\n${vertFailures.join('\n')}`).toEqual([]);
    expect(errors).toEqual([]);
  });
});

/* =========================================================================
   4. Simplified Process / Submit (#tab-process)
   ========================================================================= */
test.describe('Refinement — Simplified Process / Submit & Advanced Tools', () => {
  test('REF-PROC-01..02: queue summary chips, dynamic counts, Process All processes locally and never auto-submits', async ({ page }) => {
    const errors = collectErrors(page);
    await blockExternal(page);
    await installMockGeolocation(page);

    let transcribeCalls = 0;
    let classifyCalls = 0;
    let submitCalls = 0;
    await page.route('https://openrouter.ai/**', async route => {
      const url = route.request().url();
      if (url.includes('/audio/transcriptions')) {
        transcribeCalls++;
        return jsonResponse(route, 200, { text: 'Heard a Red-shouldered Hawk calling near the creek.' });
      }
      if (url.includes('/chat/completions')) {
        classifyCalls++;
        return jsonResponse(route, 200, {
          choices: [{
            message: {
              content: JSON.stringify({
                subjectCommonName: 'Red-shouldered Hawk',
                subjectScientificName: 'Buteo lineatus',
                subjectConfidence: 0.94,
                category: 'bird',
                categoryConfidence: 0.98,
                behavior: 'calling',
                habitat: 'riparian woods',
                count: 1,
                tags: ['hawk'],
                summary: 'Red-shouldered Hawk calling near creek.',
                needsHumanReview: false,
                reviewReason: null
              })
            }
          }]
        });
      }
      return route.abort();
    });
    await page.route('**/cflab.aismallbizguru.com/**', async route => {
      submitCalls++;
      return jsonResponse(route, 200, { ok: true });
    });

    await openCapture(page);

    // Empty state check on Process tab
    await page.evaluate(() => document.querySelector('nav#tabs button[data-tab="process"]').click());
    await expect(page.locator('#process-all')).toHaveText('Process All — 0 pending');
    await expect(page.locator('#process-all')).toHaveClass(/is-empty/);
    await expect(page.locator('#submit-ready')).toHaveText('Submit — 0 ready');
    await expect(page.locator('#submit-ready')).toHaveClass(/is-empty/);
    await expect(page.locator('#process-failed-banner')).toBeHidden();
    await expect(page.locator('#process-advanced')).not.toHaveAttribute('open', '');

    // Seed 1 pending audio observation, 1 pending no-audio observation, and 1 already-ready Quick Marker
    await page.evaluate(async () => {
      const T = window.__WFR_TEST__;
      T.settings.llmKey = 'sk-or-test-key';
      const now = Date.now();
      await T.db.audioBlobs.put({ blobId: 'aud-proc-1', mimeType: 'audio/webm', sizeBytes: 128, blob: new Blob([new Uint8Array(128)], { type: 'audio/webm' }), createdAt: now });
      await T.db.observations.bulkPut([
        {
          localId: 'obs-p1', createdAt: now - 3000, startedAt: now - 3000,
          latitude: 38.368, longitude: -87.768, gpsStatus: 'ok',
          audioBlobId: 'aud-proc-1', audioMimeType: 'audio/webm', audioSizeBytes: 128,
          transcriptionStatus: 'pending', classificationStatus: 'pending', submitStatus: 'local',
          weatherStatus: 'unavailable', observationSource: 'voice_note'
        },
        {
          localId: 'obs-p2', createdAt: now - 2000, startedAt: now - 2000,
          latitude: 38.368, longitude: -87.768, gpsStatus: 'ok',
          audioBlobId: null, audioMimeType: null, audioSizeBytes: 0,
          transcriptionStatus: 'not_applicable', classificationStatus: 'pending', submitStatus: 'local',
          weatherStatus: 'unavailable', observationSource: 'field_mark'
        },
        {
          localId: 'obs-r1', createdAt: now - 1000, startedAt: now - 1000,
          latitude: 38.368, longitude: -87.768, gpsStatus: 'ok',
          subjectCommonName: 'Bald Eagle', category: 'bird',
          transcriptionStatus: 'not_applicable', classificationStatus: 'done', submitStatus: 'ready',
          weatherStatus: 'unavailable', observationSource: 'quick_marker'
        }
      ]);
      await T.updateQueueChip();
    });
    // Re-open Process tab to trigger loadProcess()
    await page.evaluate(() => document.querySelector('nav#tabs button[data-tab="process"]').click());

    await expect(page.locator('#process-buckets')).toContainText('pending: 2');
    await expect(page.locator('#process-buckets')).toContainText('ready: 1');
    await expect(page.locator('#process-buckets')).toContainText('failed: 0');
    await expect(page.locator('#process-buckets')).toContainText('submitted: 0');
    await expect(page.locator('#process-all')).toHaveText('Process All — 2 observations');
    await expect(page.locator('#submit-ready')).toHaveText('Submit — 1 ready');

    // Run Process All -> transcribes + classifies locally, NEVER submits
    await page.click('#process-all');
    await waitFor(page, async () => {
      const all = await window.__WFR_TEST__.db.observations.toArray();
      return all.every(o => o.submitStatus === 'ready');
    });

    expect(transcribeCalls).toBe(1);
    expect(classifyCalls).toBe(1);
    expect(submitCalls).toBe(0);
    await expect(page.locator('#process-buckets')).toContainText('pending: 0');
    await expect(page.locator('#process-buckets')).toContainText('ready: 3');
    await expect(page.locator('#process-all')).toHaveText('Process All — 0 pending');
    await expect(page.locator('#submit-ready')).toHaveText('Submit — 3 ready');
    expect(errors).toEqual([]);
  });

  test('REF-PROC-03..04: Submit preflight auth (401 preserves local), trip prompt + upload, and double-click concurrency lock', async ({ page }) => {
    const errors = collectErrors(page);
    await blockExternal(page);
    await installMockGeolocation(page);

    let authFailMode = true;
    let tripPosts = 0;
    let obsPosts = 0;
    let slowMode = false;
    await page.route('**/cflab.aismallbizguru.com/**', async route => {
      const req = route.request();
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
      const url = req.url();
      if (url.endsWith('/api/auth/me')) {
        if (authFailMode) return jsonResponse(route, 401, { error: 'Expired' });
        return jsonResponse(route, 200, { user: { email: 'birder@example.com' } });
      }
      if (url.includes('/resources/trips/records') && req.method() === 'POST') {
        tripPosts++;
        if (slowMode) await new Promise(r => setTimeout(r, 250));
        return jsonResponse(route, 201, { id: 'remote-trip-' + tripPosts });
      }
      if (url.includes('/resources/observations/records') && req.method() === 'POST') {
        obsPosts++;
        if (slowMode) await new Promise(r => setTimeout(r, 250));
        return jsonResponse(route, 201, { id: 'remote-obs-' + obsPosts });
      }
      return jsonResponse(route, 200, { records: [] });
    });

    await openCapture(page);
    await page.evaluate(async () => {
      const T = window.__WFR_TEST__;
      const now = Date.now();
      await T.db.observations.bulkPut([
        {
          localId: 'sub-1', createdAt: now - 2000, startedAt: now - 2000,
          latitude: 38.368, longitude: -87.768, gpsStatus: 'ok',
          subjectCommonName: 'Bald Eagle', category: 'bird',
          transcriptionStatus: 'not_applicable', classificationStatus: 'done', submitStatus: 'ready',
          weatherStatus: 'unavailable', observationSource: 'quick_marker'
        },
        {
          localId: 'sub-2', createdAt: now - 1000, startedAt: now - 1000,
          latitude: 38.369, longitude: -87.767, gpsStatus: 'ok',
          subjectCommonName: 'Red Fox', category: 'mammal',
          transcriptionStatus: 'not_applicable', classificationStatus: 'done', submitStatus: 'ready',
          weatherStatus: 'unavailable', observationSource: 'quick_marker'
        }
      ]);
      localStorage.removeItem(T.SESSION_KEY);
    });

    await page.evaluate(() => document.querySelector('nav#tabs button[data-tab="process"]').click());

    // 1. Missing auth -> preflightSubmitAuth blocks cleanly, preserves records intact
    await page.click('#submit-ready');
    await expect(page.locator('#process-log')).toContainText('Not signed in to CFLab');
    expect(tripPosts).toBe(0);
    expect(obsPosts).toBe(0);

    // 2. Expired token (401) -> preflightSubmitAuth clears session & preserves records intact
    await page.evaluate(() => sessionStorage.setItem(window.__WFR_TEST__.SESSION_KEY, 'expired-tok'));
    await page.click('#submit-ready');
    await expect(page.locator('#process-log')).toContainText('session expired');
    expect(tripPosts).toBe(0);
    expect(obsPosts).toBe(0);
    const stillReady = await page.evaluate(() => window.__WFR_TEST__.db.observations.where('submitStatus').equals('ready').count());
    expect(stillReady).toBe(2);

    // 3. Valid auth + double-click Submit -> concurrency lock blocks second click, prompts once for trip name, submits once each
    authFailMode = false;
    slowMode = true;
    await page.evaluate(() => sessionStorage.setItem(window.__WFR_TEST__.SESSION_KEY, 'valid-tok'));

    const dialogPrompts = [];
    page.on('dialog', async dialog => {
      dialogPrompts.push(dialog.message());
      await dialog.accept('Patoka Bottoms Morning Run');
    });

    const submitBtn = page.locator('#submit-ready');
    // Dispatch two rapid clicks while busy
    await page.evaluate(() => {
      const btn = document.getElementById('submit-ready');
      btn.click();
      btn.click();
    });
    // Button should immediately be disabled / aria-busy while in flight
    await expect(submitBtn).toBeDisabled();
    await expect(submitBtn).toHaveAttribute('aria-busy', 'true');

    await waitFor(page, async () => (await window.__WFR_TEST__.db.observations.where('submitStatus').equals('submitted').count()) === 2);
    expect(await submitBtn.evaluate(el => el.disabled)).toBe(false);
    await expect(submitBtn).not.toHaveAttribute('aria-busy', 'true');
    expect(dialogPrompts.length).toBe(1);
    expect(tripPosts).toBe(1);
    expect(obsPosts).toBe(2);
    await expect(page.locator('#process-buckets')).toContainText('submitted: 2');
    await expect(page.locator('#submit-ready')).toHaveText('Submit — 0 ready');
    expect(errors).toEqual([]);
  });

  test('REF-PROC-05: failed banner opens Advanced tools and all 5 Advanced tools work end-to-end', async ({ page }) => {
    const errors = collectErrors(page);
    await blockExternal(page, { allowOpenMeteo: true });
    await installMockGeolocation(page);

    let processAllSecondClickIgnored = false;
    await page.route('https://openrouter.ai/**', async route => {
      const url = route.request().url();
      if (url.includes('/audio/transcriptions')) {
        await new Promise(r => setTimeout(r, 250));
        return jsonResponse(route, 200, { text: 'Northern Flicker drumming.' });
      }
      if (url.includes('/chat/completions')) {
        return jsonResponse(route, 200, {
          choices: [{
            message: {
              content: JSON.stringify({
                subjectCommonName: 'Northern Flicker',
                subjectScientificName: 'Colaptes auratus',
                subjectConfidence: 0.9,
                category: 'bird',
                categoryConfidence: 0.95,
                behavior: 'drumming',
                habitat: 'woodland',
                count: 1,
                tags: ['woodpecker'],
                summary: 'Northern Flicker drumming.',
                needsHumanReview: false,
                reviewReason: null
              })
            }
          }]
        });
      }
      return route.abort();
    });

    await openCapture(page);
    await page.evaluate(async () => {
      const T = window.__WFR_TEST__;
      T.settings.llmKey = 'sk-or-test-key';
      const now = Date.now();
      await T.db.audioBlobs.put({ blobId: 'aud-adv-1', mimeType: 'audio/webm', sizeBytes: 96, blob: new Blob([new Uint8Array(96)], { type: 'audio/webm' }), createdAt: now });
      await T.db.observations.bulkPut([
        {
          localId: 'adv-failed', createdAt: now - 3000, startedAt: now - 3000,
          latitude: 38.368, longitude: -87.768, gpsStatus: 'ok',
          subjectCommonName: 'Eastern Box Turtle', category: 'reptile',
          transcriptionStatus: 'not_applicable', classificationStatus: 'done', submitStatus: 'failed',
          submitError: 'Temporary network glitch',
          weatherStatus: 'deferred', observationSource: 'quick_marker'
        },
        {
          localId: 'adv-pending', createdAt: now - 2000, startedAt: now - 2000,
          latitude: 38.368, longitude: -87.768, gpsStatus: 'ok',
          audioBlobId: 'aud-adv-1', audioMimeType: 'audio/webm', audioSizeBytes: 96,
          transcriptionStatus: 'pending', classificationStatus: 'pending', submitStatus: 'local',
          weatherStatus: 'deferred', observationSource: 'voice_note'
        }
      ]);
    });

    await page.evaluate(() => document.querySelector('nav#tabs button[data-tab="process"]').click());

    // Failed banner visible; Advanced tools collapsed by default
    await expect(page.locator('#process-failed-banner')).toBeVisible();
    await expect(page.locator('#process-failed-text')).toContainText('1 failed observation in queue');
    await expect(page.locator('#process-advanced')).not.toHaveAttribute('open', '');

    // Clicking Recover in Advanced tools opens #process-advanced and focuses #retry-failed
    await page.click('#process-recover-failed');
    await expect(page.locator('#process-advanced')).toHaveAttribute('open', '');
    expect(await page.evaluate(() => document.activeElement && document.activeElement.id)).toBe('retry-failed');

    // 1. Retry failed
    await page.click('#retry-failed');
    await expect(page.locator('#process-log')).toContainText('1 failed record(s) marked ready.');
    await expect(page.locator('#process-failed-banner')).toBeHidden();

    // 2. Process next (plus double-click concurrency guard check on #process-all / #process-next)
    processAllSecondClickIgnored = await page.evaluate(() => {
      const btn = document.getElementById('process-next');
      const allBtn = document.getElementById('process-all');
      btn.click();
      allBtn.click(); // should be ignored because processActionBusy is set
      return allBtn.disabled === true;
    });
    expect(processAllSecondClickIgnored).toBe(true);
    await waitFor(page, async () => {
      const o = await window.__WFR_TEST__.db.observations.get('adv-pending');
      return o && o.submitStatus === 'ready';
    });
    await expect(page.locator('#process-log')).toContainText('Done processing');

    // 3. Build/name trips
    page.on('dialog', async d => d.accept('Advanced Recovery Trip'));
    await page.click('#build-trips');
    await expect(page.locator('#process-log')).toContainText('Trips rebuilt: 1.');

    // 4. Backfill missing weather
    await page.click('#backfill-weather');
    await expect(page.locator('#process-log')).toContainText('Weather backfill complete');

    // 5. Validate ready records (dry-run)
    await page.click('#dry-run-btn');
    await expect(page.locator('#dry-run-result')).toBeVisible();
    await expect(page.locator('#dry-run-result')).toContainText('adv-failed');
    await expect(page.locator('#dry-run-result')).toContainText('adv-pending');
    expect(errors).toEqual([]);
  });
});

/* =========================================================================
   5. Visual Verification Screenshots (saved outside repo)
   ========================================================================= */
test.describe('Refinement — Visual Verification Screenshots', () => {
  test('REF-SHOTS: capture all 8 refinement verification PNG screenshots', async ({ page }) => {
    const errors = collectErrors(page);
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
    await blockExternal(page);
    await mockTiles(page);
    await installMockGeolocation(page);
    await installMockWakeLock(page);
    await openCapture(page, { viewport: { width: 390, height: 844 } });

    // Start outing & show map for 01/02
    await page.evaluate(async () => {
      const T = window.__WFR_TEST__;
      await T.startOuting();
      const t = Date.now();
      window.__emitGeo(t, 38.368, -87.768, 7);
      window.__emitGeo(t + 5000, 38.370, -87.766, 7);
    });
    await waitFor(page, async () => (await window.__WFR_TEST__.db.outingPoints.count()) === 2);

    await page.click('#capture-map-toggle');
    await waitFor(page, () => window.__WFR_TEST__.getCaptureMapState().vehicle !== null);
    await page.click('#capture-trail-toggle');
    await page.click('#capture-trail-toggle'); // Trail: Full
    await page.click('#qm-grid button.qm-btn >> nth=0');
    await waitFor(page, () => window.__WFR_TEST__.getCaptureMapState().sightingCount === 1);
    await page.evaluate(() => { const t = document.getElementById('qm-toast'); if (t) t.hidden = true; });
    await page.waitForTimeout(150);

    // 01-capture-map-visible-6-dark.png
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '01-capture-map-visible-6-dark.png') });

    // 02-capture-map-visible-6-light.png
    await page.evaluate(() => window.__WFR_TEST__.applyTheme('light'));
    await page.waitForTimeout(120);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '02-capture-map-visible-6-light.png') });

    // 03-capture-map-visible-12-overflow.png (dark, active outing, 12 markers paged + overflow bar)
    await page.evaluate(async ids => {
      const T = window.__WFR_TEST__;
      T.applyTheme('dark');
      await T.stopOuting();
      const cfg = T.getQuickMarkerState().config;
      cfg.mode = 'manual';
      cfg.buttonCount = 12;
      cfg.manualIds = ids.slice();
      await T.saveQuickMarkerConfig(cfg);
      await T.startOuting();
      window.__emitGeo(Date.now(), 38.371, -87.765, 6);
    }, TWELVE_MARKER_IDS);
    await expect(page.locator('#qm-overflow-bar')).toBeVisible();
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '03-capture-map-visible-12-overflow.png') });

    // 04-capture-map-hidden-12-dark.png
    await page.click('#capture-map-toggle');
    await expect(page.locator('#capture-map-region')).toBeHidden();
    await page.waitForTimeout(120);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '04-capture-map-hidden-12-dark.png') });

    // 05-capture-map-hidden-12-light.png
    await page.evaluate(() => window.__WFR_TEST__.applyTheme('light'));
    await page.waitForTimeout(120);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '05-capture-map-hidden-12-light.png') });

    // 06-process-simplified-failed-banner.png
    await page.evaluate(async () => {
      const T = window.__WFR_TEST__;
      T.applyTheme('dark');
      const now = Date.now();
      await T.db.observations.bulkPut([
        { localId: 'shot-p1', createdAt: now - 3000, startedAt: now - 3000, transcriptionStatus: 'pending', classificationStatus: 'pending', submitStatus: 'local', weatherStatus: 'unavailable' },
        { localId: 'shot-f1', createdAt: now - 2000, startedAt: now - 2000, subjectCommonName: 'Red Fox', category: 'mammal', transcriptionStatus: 'not_applicable', classificationStatus: 'done', submitStatus: 'failed', submitError: 'Auth needed', weatherStatus: 'unavailable' }
      ]);
      document.querySelector('nav#tabs button[data-tab="process"]').click();
    });
    await expect(page.locator('#process-failed-banner')).toBeVisible();
    await expect(page.locator('#process-advanced')).not.toHaveAttribute('open', '');
    await page.waitForTimeout(120);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '06-process-simplified-failed-banner.png') });

    // 07-process-advanced-expanded.png
    await page.click('#process-recover-failed');
    await expect(page.locator('#process-advanced')).toHaveAttribute('open', '');
    await page.waitForTimeout(120);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '07-process-advanced-expanded.png') });

    // 08-desktop-capture-and-process.png (1280x720, dark, desktop capture showing wake-lock visible & QM hidden)
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.evaluate(() => {
      window.__WFR_TEST__.captureMapSetEnabled(true);
      document.querySelector('nav#tabs button[data-tab="capture"]').click();
    });
    await expect(page.locator('#wake-lock-row')).toBeVisible();
    await expect(page.locator('#qm-panel')).toBeHidden();
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '08-desktop-capture-and-process.png') });

    expect(errors).toEqual([]);
  });
});
