const { test, expect } = require('@playwright/test');
const path = require('node:path');
const fs = require('node:fs');

const ROOT = process.cwd();
const PAGE = 'delay-dario.html';
const REPO_FILE = path.resolve(ROOT, PAGE);
const FILE_URL = 'file://' + REPO_FILE;
const ORIGIN = 'https://hmarquardt.github.io';
const PAGE_URL = ORIGIN + '/junkdrawer/' + PAGE;
const COLLECTOR = 'https://analytics.aismallbizguru.com/script.js';
const SITE_ID = 'as_i5CfW5DyIwS3Zd0prGvRkF';

test.use({
  channel: 'chrome',
  launchOptions: { args: ['--enable-unsafe-swiftshader', '--use-gl=angle'] }
});

function collectErrors(page) {
  const log = [];
  page.on('pageerror', (e) => log.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') log.push('console: ' + m.text()); });
  return log;
}

async function ready(page, url = FILE_URL) {
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.__DELAY_DARIO_TEST__, null, { timeout: 25000 });
  await page.waitForFunction(() => window.__DELAY_DARIO_TEST__.snapshot().hasWebGL, null, { timeout: 25000 });
}

const snap = (page) => page.evaluate(() => window.__DELAY_DARIO_TEST__.snapshot());

async function startRound(page) {
  // Click through whichever overlay is showing (round intro, or the
  // between-rounds card) until the game is actually accepting throws.
  for (let i = 0; i < 5; i++) {
    const s = await snap(page);
    if (s.phase === 'play') return;
    if (s.phase === 'intro' || s.phase === 'between') {
      await page.click('#overlayBtn');
      await page.waitForTimeout(150);
      continue;
    }
    await page.waitForTimeout(200);
  }
  await page.waitForFunction(() => window.__DELAY_DARIO_TEST__.snapshot().phase === 'play',
    null, { timeout: 15000 });
}

/* Wait until a real, animated throw has landed and been scored. */
async function waitForLog(page, count) {
  await page.waitForFunction((n) => window.__DELAY_DARIO_TEST__.snapshot().logCount === n,
    count, { timeout: 12000 });
}

/* Throw at a named band inside a given wedge, deterministically. */
async function throwWedge(page, wedge, band) {
  await page.evaluate(([w, b]) => {
    const t = window.__DELAY_DARIO_TEST__;
    const p = t.pointFor(w, t.bandRadiusFrac(b));
    t.throwAt(p.x, p.y);
  }, [wedge, band]);
  await page.waitForFunction(() => window.__DELAY_DARIO_TEST__.snapshot().phase !== 'flight');
}

async function throwBull(page, band) {
  await page.evaluate((b) => {
    const t = window.__DELAY_DARIO_TEST__;
    const r = t.bandRadiusFrac(b) * t.model.R;
    t.throwAt(0, r);
  }, band);
  await page.waitForFunction(() => window.__DELAY_DARIO_TEST__.snapshot().phase !== 'flight');
}

async function throwAtRadius(page, frac) {
  await page.evaluate((f) => {
    const t = window.__DELAY_DARIO_TEST__;
    t.throwAt(0, f * t.model.R);
  }, frac);
  await page.waitForFunction(() => window.__DELAY_DARIO_TEST__.snapshot().phase !== 'flight');
}

/* ------------------------------------------------------------------ *
 * 1. Boot, WebGL, scene and clean console
 * ------------------------------------------------------------------ */
test('boots the 3D lounge with clean console and a WebGL canvas', async ({ page }) => {
  const errors = collectErrors(page);
  await ready(page);
  await expect(page.locator('h1')).toHaveCount(1);
  await expect(page.locator('#titleStart')).toBeEnabled();
  await expect(page.locator('#legend .legendRow')).toHaveCount(12);

  const s = await snap(page);
  expect(s.hasWebGL).toBe(true);
  expect(s.phase).toBe('title');

  // three.js really produced a WebGL context and is rendering
  const gl = await page.evaluate(() => {
    const c = document.querySelector('#stage canvas');
    if (!c) return null;
    const ctx = c.getContext('webgl2') || c.getContext('webgl');
    return ctx ? ctx.getParameter(ctx.VERSION) : null;
  });
  expect(gl).toBeTruthy();

  await page.click('#titleStart');
  await page.waitForFunction(() => window.__DELAY_DARIO_TEST__.snapshot().phase === 'intro');
  expect((await snap(page)).phase).toBe('intro');
  expect(errors).toEqual([]);
});

/* ------------------------------------------------------------------ *
 * 2. Every wedge and every multiplier, straight off the shared model
 * ------------------------------------------------------------------ */
test('every wedge scores its value in the single, treble and double bands', async ({ page }) => {
  await ready(page);
  const rows = await page.evaluate(() => {
    const t = window.__DELAY_DARIO_TEST__;
    const out = [];
    for (let i = 0; i < t.wedgeCount; i++) {
      ['single', 'treble', 'double'].forEach((band) => {
        const p = t.pointFor(i, t.bandRadiusFrac(band));
        const r = t.evaluate(p.x, p.y);
        out.push({
          i, band, wedge: r.wedge, name: r.name, mult: r.multiplier,
          value: r.value, wedgeValue: r.wedgeValue, inBoard: r.inBoard, gotBand: r.band
        });
      });
    }
    return { out, wedges: t.model.WEDGES };
  });

  expect(rows.wedges).toHaveLength(12);
  const positive = rows.wedges.filter((w) => w.value > 0).map((w) => w.name);
  const negative = rows.wedges.filter((w) => w.value < 0).map((w) => w.name);
  expect(positive).toEqual([
    'Open Weights', 'Compute Abundance', 'Accelerationism',
    'Open Research', 'Interoperability', 'Public Benchmarks'
  ]);
  expect(negative).toEqual([
    'Safety Theater', 'Closed Models', 'Compute Caps',
    'Policy Delay', 'Frontier Control', 'Regulatory Capture'
  ]);

  const MULT = { single: 1, treble: 3, double: 2 };
  expect(rows.out).toHaveLength(36);
  rows.out.forEach((r) => {
    const w = rows.wedges[r.i];
    expect(r.inBoard, w.name + ' ' + r.band).toBe(true);
    expect(r.wedge, w.name + ' ' + r.band).toBe(r.i);
    expect(r.name).toBe(w.name);
    expect(r.gotBand).toBe(r.band);
    expect(r.mult).toBe(MULT[r.band]);
    expect(r.value).toBe(w.value * MULT[r.band]);
  });
});

/* ------------------------------------------------------------------ *
 * 3. Bull, outer bull, misses and every band boundary
 * ------------------------------------------------------------------ */
test('bull, outer bull, misses and band boundaries behave exactly', async ({ page }) => {
  await ready(page);

  const res = await page.evaluate(() => {
    const t = window.__DELAY_DARIO_TEST__;
    const R = t.model.R;
    const at = (f) => { const r = t.evaluate(0, f * R); return { f, band: r.band, value: r.value, inBoard: r.inBoard }; };
    return {
      bull: t.evaluate(0, t.bandRadiusFrac('bull') * R),
      outer: t.evaluate(0, t.bandRadiusFrac('outer bull') * R),
      edges: [
        at(0), at(0.03), at(0.040), at(0.095), at(0.20),
        at(0.580), at(0.585), at(0.626), at(0.632),
        at(0.950), at(0.956), at(0.99), at(1.0),
        at(1.0002), at(1.35)
      ]
    };
  });

  expect(res.bull.band).toBe('bull');
  expect(res.bull.name).toBe('Man of the Year');
  expect(res.bull.value).toBe(50);
  expect(res.bull.inBoard).toBe(true);
  expect(res.outer.band).toBe('outer bull');
  expect(res.outer.name).toBe('Frontier Pass');
  expect(res.outer.value).toBe(15);

  const byFrac = Object.fromEntries(res.edges.map((e) => [String(e.f), e]));
  expect(byFrac['0'].band).toBe('bull');
  expect(byFrac['0.03'].band).toBe('bull');
  expect(byFrac['0.04'].band).toBe('outer bull');
  expect(byFrac['0.095'].band).toBe('single');
  expect(byFrac['0.2'].band).toBe('single');
  expect(byFrac['0.58'].band).toBe('single');   // just inside the inner single band
  expect(byFrac['0.585'].band).toBe('treble');
  expect(byFrac['0.626'].band).toBe('treble');
  expect(byFrac['0.632'].band).toBe('single');  // just outside the treble
  expect(byFrac['0.95'].band).toBe('single');
  expect(byFrac['0.956'].band).toBe('double');
  expect(byFrac['0.99'].band).toBe('double');
  expect(byFrac['1'].band).toBe('double');
  expect(byFrac['1.0002'].inBoard).toBe(false);
  expect(byFrac['1.0002'].value).toBe(0);
  expect(byFrac['1.35'].inBoard).toBe(false);
  expect(byFrac['1.35'].value).toBe(0);
});

/* ------------------------------------------------------------------ *
 * 4. All fifteen throws across all three rounds
 * ------------------------------------------------------------------ */
test('plays all fifteen throws across the three rounds and reports a result', async ({ page }) => {
  const errors = collectErrors(page);
  await ready(page);
  await page.click('#titleStart');

  const plan = [
    // round 1 — mixed: single, treble, negative double, bull, miss
    [['wedge', 0, 'single'], ['wedge', 2, 'treble'], ['wedge', 1, 'double'], ['bull', 'bull'], ['miss']],
    // round 2 — mostly gatekeeping
    [['wedge', 4, 'double'], ['wedge', 3, 'treble'], ['wedge', 6, 'single'], ['bull', 'outer bull'], ['wedge', 8, 'single']],
    // round 3 — the summit
    [['wedge', 11, 'single'], ['wedge', 1, 'single'], ['wedge', 5, 'treble'], ['wedge', 7, 'double'], ['wedge', 9, 'single']]
  ];

  let expected = 0;
  // Open Weights +25, Compute Abundance +18, Safety Theater −18, Closed Models −18,
  // Accelerationism +25, Compute Caps −25, Open Research +18, Policy Delay −15,
  // Interoperability +15, Frontier Control −15, Public Benchmarks +15, Regulatory Capture −25
  const values = [
    [25, 54, -36, 50, 0],
    [50, -54, 18, 15, 15],
    [15, -18, -75, -30, -15]
  ];

  for (let round = 0; round < 3; round++) {
    await startRound(page);
    expect((await snap(page)).round).toBe(round);
    for (let d = 0; d < 5; d++) {
      const step = plan[round][d];
      if (step[0] === 'wedge') await throwWedge(page, step[1], step[2]);
      else if (step[0] === 'bull') await throwBull(page, step[1]);
      else await throwAtRadius(page, 1.4);          // clean miss beyond the double ring
      expected += values[round][d];
      const s = await snap(page);
      expect(s.logCount, `round ${round + 1} dart ${d + 1}`).toBe(round * 5 + d + 1);
      expect(s.dartsLeft).toBe(4 - d);
    }
    const after = await snap(page);
    if (round < 2) expect(after.phase).toBe('between');
  }

  const final = await snap(page);
  expect(final.phase).toBe('done');
  expect(final.logCount).toBe(15);
  expect(final.throwNo).toBe(15);
  expect(final.roundScore).toBe(values[2].reduce((a, b) => a + b, 0));

  // round 1 clears its 70-point objective (+25 banked); rounds 2 and 3 do not
  expect(final.bonus).toBe(25);
  expect(final.influence).toBe(expected + 25);
  await expect(page.locator('#throwLog tr')).toHaveCount(15);
  await expect(page.locator('#overlay')).toBeVisible();
  await expect(page.locator('#overlayBtn')).toHaveText('Play again');
  await expect(page.locator('#overlayTitle')).not.toBeEmpty();

  expect(errors).toEqual([]);
});

/* ------------------------------------------------------------------ *
 * 5. Goal bonuses, verdict tiers, restart
 * ------------------------------------------------------------------ */
test('goal bonuses bank, the verdict tiers resolve and restart clears the card', async ({ page }) => {
  await ready(page);
  await page.click('#titleStart');

  // 5 trebles on Permissionless R&D = 375 per round, so every goal is met
  for (let round = 0; round < 3; round++) {
    await startRound(page);
    for (let d = 0; d < 5; d++) await throwWedge(page, 0, 'treble');
  }

  const done = await snap(page);
  expect(done.phase).toBe('done');
  expect(done.bonus).toBe(75);                 // 3 rounds x +25
  expect(done.influence).toBe(3 * 375 + 75);   // 1200
  await expect(page.locator('#overlayTitle')).toHaveText('Accelerationist of the Year');
  await expect(page.locator('#overlayText')).toContainText('Final influence 1200');

  // restart returns to round 1 with a clean card
  await page.click('#overlayBtn');
  await page.waitForFunction(() => window.__DELAY_DARIO_TEST__.snapshot().phase === 'intro');
  const fresh = await snap(page);
  expect(fresh.phase).toBe('intro');
  expect(fresh.round).toBe(0);
  expect(fresh.influence).toBe(0);
  expect(fresh.bonus).toBe(0);
  expect(fresh.dartsLeft).toBe(5);
  expect(fresh.logCount).toBe(0);
  expect(fresh.throwNo).toBe(0);
  await expect(page.locator('#throwLog')).toContainText('No darts thrown yet.');
});

test('round objective and per-round score are shown between rounds', async ({ page }) => {
  await ready(page);
  await page.click('#titleStart');
  await startRound(page);
  for (let d = 0; d < 5; d++) await throwWedge(page, 2, 'treble');   // +54 each = 270

  const s = await snap(page);
  expect(s.phase).toBe('between');
  expect(s.roundScore).toBe(270);
  await expect(page.locator('#overlayTitle')).toHaveText('Round 1 complete');
  await expect(page.locator('#overlayText')).toContainText('270 of 70');
  await expect(page.locator('#overlayText')).toContainText('+25 banked');
  await expect(page.locator('#roundList li').nth(0)).toHaveClass(/done/);
  await expect(page.locator('#roundList li').nth(1)).toHaveClass(/active/);
  await expect(page.locator('#btnNext')).toBeEnabled();

  await page.click('#btnNext');
  await page.waitForFunction(() => window.__DELAY_DARIO_TEST__.snapshot().phase === 'intro');
  expect((await snap(page)).round).toBe(1);
  await expect(page.locator('#scoreGoal')).toHaveText('95');
});

test('a dart inside the treble ring can never be worth less than the single', async ({ page }) => {
  await ready(page);
  const ok = await page.evaluate(() => {
    const t = window.__DELAY_DARIO_TEST__;
    const bad = [];
    for (let i = 0; i < t.wedgeCount; i++) {
      const w = t.model.WEDGES[i];
      const s = t.evaluate(...Object.values(t.pointFor(i, t.bandRadiusFrac('single'))));
      const tr = t.evaluate(...Object.values(t.pointFor(i, t.bandRadiusFrac('treble'))));
      const db = t.evaluate(...Object.values(t.pointFor(i, t.bandRadiusFrac('double'))));
      if (Math.abs(tr.value) !== Math.abs(w.value) * 3) bad.push([i, 'treble']);
      if (Math.abs(db.value) !== Math.abs(w.value) * 2) bad.push([i, 'double']);
      if (Math.sign(s.value) !== Math.sign(w.value)) bad.push([i, 'sign']);
    }
    return bad;
  });
  expect(ok).toEqual([]);
});


/* ------------------------------------------------------------------ *
 * 8. Mouse, touch and keyboard
 * ------------------------------------------------------------------ */
test('mouse aim, hold and release throws a dart', async ({ page }) => {
  await ready(page);
  await page.click('#titleStart');
  await startRound(page);

  const box = await page.locator('#stage canvas').boundingBox();
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;

  await page.mouse.move(cx, cy - 40);
  await page.waitForTimeout(60);
  const aimed = await snap(page);
  expect(Math.abs(aimed.aim.y)).toBeGreaterThan(0.01);

  await page.mouse.move(cx, cy - 40);
  await page.mouse.down();
  await page.waitForTimeout(700);           // ~0.64 of the 1.1s ramp: near the sweet spot
  await page.mouse.up();

  await waitForLog(page, 1);
  const after = await snap(page);
  expect(after.dartsLeft).toBe(4);
  expect(after.lastResult).not.toBeNull();
  expect(after.dartsOnBoard).toBe(1);      // a real dart mesh is stuck in the board
});

test.describe('touch input', () => {
  test.use({ hasTouch: true });

  test('touch tap-hold-release throws a dart', async ({ page }) => {
    await ready(page);
    await page.click('#titleStart');
    await startRound(page);

    const box = await page.locator('#stage canvas').boundingBox();
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);

    // the tap itself arms and releases a charge; a dart must have left the board
    await waitForLog(page, 1);
    expect((await snap(page)).dartsLeft).toBe(4);
  });
});

test('keyboard aim, Space throw, T throw and N for the next round', async ({ page }) => {
  await ready(page);
  await page.click('#titleStart');
  await startRound(page);

  const before = await snap(page);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  const moved = await snap(page);
  expect(moved.aim.x).toBeGreaterThan(before.aim.x);
  await expect(page.locator('#aimChip')).not.toBeEmpty();

  await page.keyboard.down('Space');
  await page.waitForTimeout(700);
  await page.keyboard.up('Space');
  await waitForLog(page, 1);

  await page.keyboard.press('t');
  await waitForLog(page, 2);

  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('t');
    await waitForLog(page, 3 + i);
  }
  await page.waitForFunction(() => window.__DELAY_DARIO_TEST__.snapshot().phase === 'between',
    null, { timeout: 12000 });
  expect((await snap(page)).logCount).toBe(5);

  await page.keyboard.press('n');
  await page.waitForFunction(() => window.__DELAY_DARIO_TEST__.snapshot().phase === 'intro');
  expect((await snap(page)).round).toBe(1);
});

test('the Throw dart button always works without a pointing device', async ({ page }) => {
  await ready(page);
  await page.click('#titleStart');
  await startRound(page);
  await expect(page.locator('#btnThrow')).toBeEnabled();
  await page.click('#btnThrow');
  await waitForLog(page, 1);
  expect((await snap(page)).dartsLeft).toBe(4);
});

/* ------------------------------------------------------------------ *
 * 9. Sound controls
 * ------------------------------------------------------------------ */
test('sound toggles, reports aria-pressed and survives a reload', async ({ page }) => {
  await ready(page);
  const btn = page.locator('#btnSound');
  await expect(btn).toHaveAttribute('aria-pressed', 'true');
  await btn.click();
  await expect(btn).toHaveAttribute('aria-pressed', 'false');
  await expect(btn).toHaveText(/Sound off/);

  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('dd.prefs.v1') || '{}'));
  expect(stored.sound).toBe(false);

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.__DELAY_DARIO_TEST__);
  await expect(page.locator('#btnSound')).toHaveAttribute('aria-pressed', 'false');

  // only a small bounded preference object is persisted
  const keys = await page.evaluate(() => {
    const out = {};
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      out[k] = localStorage.getItem(k).length;
    }
    return out;
  });
  expect(Object.keys(keys)).toEqual(['dd.prefs.v1']);
  expect(keys['dd.prefs.v1']).toBeLessThan(200);
});

/* ------------------------------------------------------------------ *
 * 10. CFLab analytics: attribution, inertness, privacy opt-outs
 * ------------------------------------------------------------------ */

/* Serve the real page from the production origin so the analytics guard,
 * relative asset URLs and canonical URL behave exactly as deployed. */
async function serveRepo(page) {
  const TYPES = {
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
    '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg',
    '.svg': 'image/svg+xml', '.css': 'text/css', '.txt': 'text/plain', '.ico': 'image/x-icon'
  };
  await page.route(ORIGIN + '/**', async (route) => {
    const u = new URL(route.request().url());
    const rel = decodeURIComponent(u.pathname.replace(/^\/junkdrawer\/?/, '')) || 'index.html';
    const file = path.resolve(ROOT, rel);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      return route.fulfill({ status: 404, body: 'not found' });
    }
    return route.fulfill({
      status: 200,
      contentType: TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream',
      body: fs.readFileSync(file)
    });
  });
}

/* The shared CFLab collector is third-party code we must not edit or vendor,
 * so it is fetched once per run. If it cannot be reached the attribution test
 * skips loudly rather than pretending to have passed. */
let collectorSource = null;
test.beforeAll(async () => {
  try {
    const res = await fetch(COLLECTOR, { signal: AbortSignal.timeout(15000) });
    if (res.ok) collectorSource = await res.text();
  } catch {
    collectorSource = null;
  }
});

test('CFLab is inert off production and on the file:// build', async ({ page }) => {
  const requested = [];
  page.on('request', (r) => {
    if (r.url().includes('analytics.aismallbizguru.com')) requested.push(r.url());
  });
  await ready(page);                    // file:// — the guard must not fire
  await page.click('#titleStart');
  await page.waitForTimeout(400);
  expect(requested).toEqual([]);
});

test('UTM attribution reaches the collector with a clean canonical URL', async ({ page }) => {
  test.skip(!collectorSource, 'CFLab collector unreachable; cannot verify UTM forwarding');

  const beacons = [];
  const errors = collectErrors(page);
  await serveRepo(page);
  await page.route(COLLECTOR, (route) => route.fulfill({
    status: 200, contentType: 'text/javascript; charset=utf-8', body: collectorSource
  }));
  await page.route('https://analytics.aismallbizguru.com/collect', async (route) => {
    try { beacons.push(JSON.parse(route.request().postData() || '{}')); } catch { beacons.push(null); }
    await route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' }, body: '' });
  });

  const utm = '?utm_source=test&utm_medium=social&utm_campaign=launch&utm_content=card&utm_term=demo';
  await ready(page, PAGE_URL + utm);
  await page.waitForTimeout(900);

  await expect.poll(() => beacons.length, { timeout: 8000 }).toBeGreaterThan(0);
  const hit = beacons.find((b) => b && b.kind === 'pageview');
  expect(hit).toBeTruthy();
  expect(hit.site).toBe(SITE_ID);
  expect(hit.utm).toEqual({
    source: 'test', medium: 'social', campaign: 'launch', content: 'card', term: 'demo'
  });
  expect(hit.path).toBe('/junkdrawer/delay-dario.html');
  expect(hit.path).not.toContain('?');

  const ls = await page.evaluate(() => Object.keys(localStorage));
  expect(ls).not.toContain('junkstats.visitor_id');

  const canonical = await page.getAttribute('link[rel=canonical]', 'href');
  expect(canonical).toBe('https://hmarquardt.github.io/junkdrawer/delay-dario.html');
  expect(canonical).not.toContain('utm');
  expect(errors).toEqual([]);
});

for (const optOut of ['doNotTrack', 'globalPrivacyControl']) {
  test(`analytics stays silent when ${optOut} is set`, async ({ page }) => {
    const beacons = [];
    await serveRepo(page);
    await page.addInitScript((which) => {
      if (which === 'doNotTrack') {
        Object.defineProperty(navigator, 'doNotTrack', { get: () => '1', configurable: true });
      } else {
        Object.defineProperty(navigator, 'globalPrivacyControl', { get: () => true, configurable: true });
      }
    }, optOut);
    await page.route(COLLECTOR, (route) => route.fulfill({
      status: 200, contentType: 'text/javascript; charset=utf-8', body: collectorSource || '/* noop */'
    }));
    await page.route('https://analytics.aismallbizguru.com/collect', async (route) => {
      beacons.push(route.request().postData());
      await route.fulfill({ status: 204, body: '' });
    });

    await ready(page, PAGE_URL);
    await page.waitForTimeout(900);
    expect(await page.evaluate(() => document.querySelectorAll(
      'script[src*="analytics.aismallbizguru.com"]').length)).toBe(0);
    expect(beacons).toEqual([]);
  });
}

test('no third-party tracker is present and no legacy LabBox endpoint is used', async () => {
  const html = fs.readFileSync(path.join(ROOT, PAGE), 'utf8');
  ['googletagmanager', 'gtag(', 'plausible', 'umami', 'mixpanel', 'posthog',
    'fbq(', 'lab.aismallbizguru.com', 'analytics-lite.js'].forEach((needle) => {
    expect(html, needle).not.toContain(needle);
  });
  expect(html).toContain('https://analytics.aismallbizguru.com/script.js');
  expect(html).toContain("data-site', '" + SITE_ID + "'");
});

/* ------------------------------------------------------------------ *
 * 11. Metadata, social card, favicon and version consistency
 * ------------------------------------------------------------------ */
test('social card is a real 1200x630 PNG and metadata points at it', async ({ page }) => {
  const png = fs.readFileSync(path.join(ROOT, 'delay-dario', 'social.png'));
  expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');   // PNG signature
  expect(png.readUInt32BE(16)).toBe(1200);                              // IHDR width
  expect(png.readUInt32BE(20)).toBe(630);                               // IHDR height
  expect(png.length).toBeGreaterThan(20000);

  await ready(page);
  const meta = await page.evaluate(() => {
    const get = (sel, attr) => {
      const el = document.querySelector(sel);
      return el ? el.getAttribute(attr) : null;
    };
    return {
      ogType: get('meta[property="og:type"]', 'content'),
      ogSite: get('meta[property="og:site_name"]', 'content'),
      ogTitle: get('meta[property="og:title"]', 'content'),
      ogDesc: get('meta[property="og:description"]', 'content'),
      ogUrl: get('meta[property="og:url"]', 'content'),
      ogImage: get('meta[property="og:image"]', 'content'),
      ogW: get('meta[property="og:image:width"]', 'content'),
      ogH: get('meta[property="og:image:height"]', 'content'),
      ogAlt: get('meta[property="og:image:alt"]', 'content'),
      twCard: get('meta[name="twitter:card"]', 'content'),
      twTitle: get('meta[name="twitter:title"]', 'content'),
      twDesc: get('meta[name="twitter:description"]', 'content'),
      twImage: get('meta[name="twitter:image"]', 'content'),
      twAlt: get('meta[name="twitter:image:alt"]', 'content'),
      canonical: get('link[rel="canonical"]', 'href'),
      title: document.title,
      desc: get('meta[name="description"]', 'content'),
      lang: document.documentElement.getAttribute('lang'),
      robots: get('meta[name="robots"]', 'content'),
      themeColor: get('meta[name="theme-color"]', 'content'),
      colorScheme: get('meta[name="color-scheme"]', 'content')
    };
  });

  const expectedImage = 'https://hmarquardt.github.io/junkdrawer/delay-dario/social.png';
  expect(meta.ogType).toBe('website');
  expect(meta.ogSite).toBe('Junk Drawer Arcade');
  expect(meta.ogTitle).toContain('DELAY DARIO');
  expect(meta.ogDesc.length).toBeGreaterThan(20);
  expect(meta.ogUrl).toBe('https://hmarquardt.github.io/junkdrawer/delay-dario.html');
  expect(meta.ogImage).toBe(expectedImage);
  expect(meta.ogW).toBe('1200');
  expect(meta.ogH).toBe('630');
  expect(meta.ogAlt.length).toBeGreaterThan(20);
  expect(meta.twCard).toBe('summary_large_image');
  expect(meta.twTitle).toBe(meta.ogTitle);
  expect(meta.twImage).toBe(expectedImage);
  expect(meta.twAlt.length).toBeGreaterThan(20);
  expect(meta.canonical).toBe(meta.ogUrl);
  expect(meta.canonical).not.toMatch(/[?#]/);
  expect(meta.title).toContain('DELAY DARIO');
  expect(meta.desc.length).toBeGreaterThanOrEqual(40);
  expect(meta.desc.length).toBeLessThanOrEqual(320);
  expect(meta.lang).toBe('en');
  expect(meta.robots).toBeNull();
  expect(meta.themeColor).toBeTruthy();
  expect(meta.colorScheme).toBe('dark');

  expect(meta.ogImage.startsWith('https://hmarquardt.github.io/junkdrawer/')).toBe(true);
  const local = path.join(ROOT, meta.ogImage.replace('https://hmarquardt.github.io/junkdrawer/', ''));
  expect(fs.existsSync(local)).toBe(true);
});

test('inline SVG favicon is valid, small and percent-encoded', async ({ page }) => {
  await ready(page);
  const href = await page.getAttribute('link[rel="icon"]', 'href');
  expect(href.startsWith('data:image/svg+xml,')).toBe(true);
  const svg = decodeURIComponent(href.slice('data:image/svg+xml,'.length));
  expect(svg).toContain('<svg');
  expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
  expect(svg).toContain('viewBox="0 0 32 32"');
  expect(Buffer.byteLength(svg, 'utf8')).toBeLessThanOrEqual(1024);
  ['<script', '<image', '<filter', '<foreignObject', 'onload=', 'onclick=', '@import', 'url(']
    .forEach((bad) => expect(svg).not.toContain(bad));
  expect(await page.getAttribute('link[rel="icon"]', 'type')).toBe('image/svg+xml');
});

test('footer version matches the catalog registration', async ({ page }) => {
  await ready(page);
  const footerVersion = await page.getAttribute('footer[data-junkdrawer-deploy-footer]', 'data-deploy-version');
  expect(footerVersion).toMatch(/^\d{4}\.\d{2}\.\d{2}\.\d+$/);

  const html = fs.readFileSync(path.join(ROOT, PAGE), 'utf8');
  const m = html.match(/JUNKDRAWER_DEPLOY_FOOTER version="([^"]+)"/);
  expect(m).toBeTruthy();
  expect(m[1]).toBe(footerVersion);
  expect(html).toContain('version ' + footerVersion);

  const catalog = JSON.parse(fs.readFileSync(path.join(ROOT, 'junk-drawer.json'), 'utf8'));
  const entry = catalog.pages[PAGE];
  expect(entry).toBeTruthy();
  expect(entry.version).toBe(footerVersion);
  expect(entry.title).toBeTruthy();
  expect(entry.description.length).toBeGreaterThan(20);
  expect(entry.emoji).toBeTruthy();
  expect(entry.hide).not.toBe(true);
});

/* ------------------------------------------------------------------ *
 * 12. Responsive layout, accessibility, reduced motion
 * ------------------------------------------------------------------ */
for (const vp of [
  { width: 320, height: 720 }, { width: 390, height: 844 }, { width: 768, height: 1024 },
  { width: 1024, height: 768 }, { width: 1440, height: 900 }
]) {
  test(`no horizontal overflow at ${vp.width}x${vp.height}`, async ({ page }) => {
    await page.setViewportSize(vp);
    await ready(page);
    const title = await page.evaluate(() => ({
      scrollW: document.documentElement.scrollWidth,
      clientW: document.documentElement.clientWidth
    }));
    expect(title.scrollW).toBeLessThanOrEqual(title.clientW + 1);

    await page.click('#titleStart');
    await page.waitForFunction(() => window.__DELAY_DARIO_TEST__.snapshot().phase === 'intro');
    await page.click('#overlayBtn');
    await page.waitForFunction(() => window.__DELAY_DARIO_TEST__.snapshot().phase === 'play');

    const play = await page.evaluate(() => ({
      scrollW: document.documentElement.scrollWidth,
      clientW: document.documentElement.clientWidth,
      stageW: document.getElementById('stage').clientWidth,
      stageH: document.getElementById('stage').clientHeight
    }));
    expect(play.scrollW).toBeLessThanOrEqual(play.clientW + 1);
    expect(play.stageW).toBeGreaterThan(200);
    expect(play.stageH).toBeGreaterThan(200);

    // the board must still be aimable: the canvas covers the stage
    const canvasBox = await page.locator('#stage canvas').boundingBox();
    expect(canvasBox.width).toBeGreaterThan(play.stageW * 0.9);
  });
}

test('landmarks, skip link, focus rings and 44px primary targets', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await ready(page);

  await expect(page.locator('a.skip')).toHaveAttribute('href', '#main');
  await expect(page.locator('header.topbar')).toHaveCount(1);
  await expect(page.locator('nav[aria-label]')).toHaveCount(1);
  await expect(page.locator('main#main')).toHaveCount(1);
  await expect(page.locator('footer[data-junkdrawer-deploy-footer]')).toHaveCount(1);
  await expect(page.locator('#status[role=status]')).toHaveCount(1);
  await expect(page.locator('#scorecard, aside.side')).toHaveCount(1);

  // the whole experience lives inside the main landmark
  await expect(page.locator('main#main #titleScreen')).toHaveCount(1);
  await expect(page.locator('main#main #arena')).toHaveCount(1);
  await expect(page.locator('main#main #notes')).toHaveCount(1);
  expect(await page.evaluate(() => window.__DELAY_DARIO_TEST__ && document.querySelectorAll('main').length)).toBe(1);

  // heading order never skips a level
  const levels = await page.evaluate(() => Array.from(document.querySelectorAll('h1,h2,h3,h4'))
    .map((h) => Number(h.tagName.slice(1))));
  expect(levels.filter((l) => l === 1)).toHaveLength(1);
  for (let i = 1; i < levels.length; i++) {
    expect(levels[i] - levels[i - 1]).toBeLessThanOrEqual(1);
  }

  // primary targets clear 44px on a phone
  for (const sel of ['#titleStart', '#titleHelp', '#btnSound', '#btnHelp']) {
    const b = await page.locator(sel).boundingBox();
    expect(b.height, sel).toBeGreaterThanOrEqual(44);
  }

  // keyboard focus produces a visible ring
  await page.keyboard.press('Tab');
  const ring = await page.evaluate(() => {
    const el = document.activeElement;
    const cs = getComputedStyle(el);
    return { tag: el.tagName, width: cs.outlineWidth, style: cs.outlineStyle };
  });
  expect(ring.width).not.toBe('0px');
  expect(ring.style).not.toBe('none');
});

test('rendered text meets WCAG AA contrast on every surface', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await ready(page);
  await page.click('#titleStart');
  await startRound(page);

  const results = await page.evaluate(() => {
    const parse = (str) => {
      if (!str) return null;
      let m = str.match(/rgba?\(([^)]+)\)/);
      if (m) {
        const p = m[1].split(',').map((x) => parseFloat(x));
        return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
      }
      m = str.match(/#([0-9a-f]{6})/i);
      if (m) {
        const v = parseInt(m[1], 16);
        return { r: (v >> 16) & 255, g: (v >> 8) & 255, b: v & 255, a: 1 };
      }
      m = str.match(/#([0-9a-f]{3})/i);
      if (m) {
        const v = parseInt(m[1].replace(/./g, (c) => c + c), 16);
        return { r: (v >> 16) & 255, g: (v >> 8) & 255, b: v & 255, a: 1 };
      }
      return null;
    };
    const over = (fg, bg) => ({
      r: fg.r * fg.a + bg.r * (1 - fg.a),
      g: fg.g * fg.a + bg.g * (1 - fg.a),
      b: fg.b * fg.a + bg.b * (1 - fg.a),
      a: 1
    });
    const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
    const lum = (c) => 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
    const ratio = (a, b) => {
      const l1 = lum(a), l2 = lum(b);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    };

    const black = { r: 0, g: 0, b: 0, a: 1 };
    const samples = [
      ['#titleScreen .eyebrow', '.eyebrow'],
      ['title tagline', '.tagline'],
      ['.titleMeta span', '.titleMeta span'],
      ['#status', '#status'],
      ['.miniStats span', '.miniStats span'],
      ['.miniStats b', '.miniStats b'],
      ['.legendHead', '.legendHead'],
      ['.legendRow span', '.legendRow span'],
      ['.legendRow b', '.legendRow b'],
      ['#commentary', '#commentary'],
      ['#btnThrow', '#btnThrow'],
      ['#btnRestart', '#btnRestart'],
      ['.credit', '.credit'],
      ['#overlayText', '.overlay p'],
      ['.notesBody p', '.notesBody p']
    ];

    return samples.map(([name, sel]) => {
      const el = document.querySelector(sel);
      if (!el) return { name, sel, missing: true };
      const cs = getComputedStyle(el);
      const fgRaw = parse(cs.color);
      // the first gradient stop is the lighter surface under light text, so it is
      // the conservative (lowest-contrast) background to test against
      const bgRaw = parse(cs.backgroundColor) && parse(cs.backgroundColor).a > 0.01
        ? parse(cs.backgroundColor)
        : (parse(cs.backgroundImage) || black);
      const bg = over(bgRaw.a < 1 ? bgRaw : { ...bgRaw, a: 1 }, black);
      const fg = over(fgRaw, bg);
      const size = parseFloat(cs.fontSize);
      const weight = parseInt(cs.fontWeight, 10) || 400;
      const large = size >= 24 || (size >= 18.66 && weight >= 700);
      return { name, sel, size, weight, ratio: ratio(fg, bg), need: large ? 3.0 : 4.5 };
    });
  });

  const failures = results.filter((r) => r.missing || r.ratio < r.need);
  expect(failures.map((f) => `${f.name} (${f.ratio ? f.ratio.toFixed(2) : 'n/a'} < ${f.need})`)).toEqual([]);
});

test('hover and active states keep AA contrast on primary and secondary controls', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await ready(page);
  await page.click('#titleStart');
  await startRound(page);

  const contrastOf = (sel) => page.evaluate((s) => {
    const el = document.querySelector(s);
    const cs = getComputedStyle(el);
    const parse = (str) => {
      if (!str) return null;
      let m = str.match(/rgba?\(([^)]+)\)/);
      if (m) { const p = m[1].split(',').map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; }
      m = str.match(/#([0-9a-f]{6})/i);
      if (m) { const v = parseInt(m[1], 16); return { r: (v >> 16) & 255, g: (v >> 8) & 255, b: v & 255, a: 1 }; }
      return null;
    };
    const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
    const lum = (c) => 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
    const fg = parse(cs.color);
    const bg = parse(cs.backgroundColor) && parse(cs.backgroundColor).a > 0.01
      ? parse(cs.backgroundColor) : parse(cs.backgroundImage);
    const l1 = lum(fg), l2 = lum(bg);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }, sel);

  for (const sel of ['#btnThrow', '#btnRestart']) {
    const rest = await contrastOf(sel);
    expect(rest, sel + ' rest').toBeGreaterThanOrEqual(4.5);
    await page.hover(sel);
    await page.waitForTimeout(120);
    const hover = await contrastOf(sel);
    expect(hover, sel + ' hover').toBeGreaterThanOrEqual(4.5);
    expect(await page.evaluate((s) => getComputedStyle(document.querySelector(s)).cursor, sel)).not.toBe('not-allowed');
    await page.mouse.move(5, 5);
    await page.waitForTimeout(80);
  }
});

test('reduced motion still plays a full round', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await ready(page);
  await page.click('#titleStart');
  await startRound(page);
  for (let d = 0; d < 5; d++) await throwWedge(page, 4, 'single');
  const s = await snap(page);
  expect(s.phase).toBe('between');
  expect(s.roundScore).toBe(125);       // 5 x +25 Accelerationism
  expect(s.logCount).toBe(5);
});

test('back to title restores the title screen and keeps the scorecard intact', async ({ page }) => {
  await ready(page);
  await page.click('#titleStart');
  await startRound(page);
  await throwWedge(page, 0, 'single');
  await page.click('#btnTitle');
  await expect(page.locator('#titleScreen')).toBeVisible();
  await expect(page.locator('#arena')).toBeHidden();
  expect((await snap(page)).phase).toBe('title');

  // re-entering starts a clean tournament rather than resuming mid-round
  await page.click('#titleStart');
  await page.waitForFunction(() => window.__DELAY_DARIO_TEST__.snapshot().phase === 'intro');
  const s = await snap(page);
  expect(s.influence).toBe(0);
  expect(s.dartsLeft).toBe(5);
});

/* ------------------------------------------------------------------ *
 * 13. Calypso: chief equine advisor
 * ------------------------------------------------------------------ */
test('Calypso is on a labelled monitor, clear of the target, and answers after a beat', async ({ page }) => {
  const errors = collectErrors(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await ready(page);
  await page.click('#titleStart');
  await startRound(page);

  const horse = await page.evaluate(() => {
    const t = window.__DELAY_DARIO_TEST__;
    return {
      present: t.calypso.present(),
      bounds: t.calypso.bounds(),
      rect: t.calypso.screenRect(),
      board: t.calypso.boardCircle(),
      caption: t.calypso.caption(),
      monitor: t.calypso.monitorCaption()
    };
  });
  expect(horse.present).toBe(true);

  /* world space: the monitor ends at x < -0.47 while the disc spans ±0.47 */
  expect(horse.bounds.max.x).toBeLessThan(-0.40 * 1.075);

  // screen space: the projected monitor must not touch the projected disc
  const { rect, board } = horse;
  const nx = Math.max(rect.left, Math.min(board.cx, rect.right));
  const ny = Math.max(rect.top, Math.min(board.cy, rect.bottom));
  expect(Math.hypot(board.cx - nx, board.cy - ny) - board.r).toBeGreaterThan(0);

  // it is a visible monitor, not a sliver
  expect(rect.bottom - rect.top).toBeGreaterThan(80);

  // the panel is attributed to her, and the monitor repeats what she says
  await expect(page.locator('.calypsoId')).toContainText('Chief Equine Advisor');
  expect(horse.monitor).toBe(horse.caption);

  // the comedic beat: ask, pause, answer
  const started = Date.now();
  await throwWedge(page, 0, 'treble');
  const asking = await page.evaluate(() => ({
    consulting: window.__DELAY_DARIO_TEST__.calypso.consulting(),
    caption: window.__DELAY_DARIO_TEST__.calypso.caption()
  }));
  expect(asking.consulting).toBe(true);
  expect(asking.caption).toBe('CONSULTING CALYPSO…');

  await page.waitForFunction(() => !window.__DELAY_DARIO_TEST__.calypso.consulting(), null, { timeout: 5000 });
  expect(Date.now() - started).toBeGreaterThanOrEqual(500);
  const after = await page.evaluate(() => ({
    caption: window.__DELAY_DARIO_TEST__.calypso.caption(),
    monitor: window.__DELAY_DARIO_TEST__.calypso.monitorCaption()
  }));
  expect(after.caption).not.toBe('CONSULTING CALYPSO…');
  expect(after.caption.length).toBeGreaterThan(8);
  expect(after.monitor).toBe(after.caption);
  await expect(page.locator('#commentary')).toHaveText(after.caption);

  expect(errors).toEqual([]);
});

test('the scoring target is a policy board and the portrait is only branding', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await ready(page);
  await page.click('#titleStart');
  await startRound(page);

  const t = await page.evaluate(() => {
    const h = window.__DELAY_DARIO_TEST__;
    return {
      faceUsesPortrait: h.calypso.boardFaceUsesPortrait(),
      branding: h.calypso.brandingBounds(),
      wedges: h.model.WEDGES.map((w) => w.name),
      board: h.calypso.boardCircle()
    };
  });

  // nothing on the scoring disc is a likeness
  expect(t.faceUsesPortrait).toBe(false);
  expect(t.wedges).toHaveLength(12);

  // the portrait plate is mounted clear of the disc, so it can never be hit
  expect(t.branding.max.x - t.branding.min.x).toBeGreaterThan(0.4);
  expect(t.branding.min.x).toBeGreaterThan(0.40 * 1.075);

  // every scoring zone is a policy position or the award seal
  expect(t.wedges).toEqual([
    'Open Weights', 'Safety Theater', 'Compute Abundance', 'Closed Models',
    'Accelerationism', 'Compute Caps', 'Open Research', 'Policy Delay',
    'Interoperability', 'Frontier Control', 'Regulatory Capture', 'Public Benchmarks'
  ]);
});

test('Calypso stays out of the target at every viewport', async ({ page }) => {
  for (const vp of [{ width: 320, height: 720 }, { width: 390, height: 844 },
    { width: 768, height: 1024 }, { width: 1024, height: 768 }, { width: 1440, height: 900 }]) {
    await page.setViewportSize(vp);
    await ready(page);
    await page.click('#titleStart');
    await startRound(page);
    await page.waitForTimeout(200);

    const r = await page.evaluate(() => {
      const t = window.__DELAY_DARIO_TEST__;
      return { rect: t.calypso.screenRect(), board: t.calypso.boardCircle() };
    });
    const { rect, board } = r;
    const nx = Math.max(rect.left, Math.min(board.cx, rect.right));
    const ny = Math.max(rect.top, Math.min(board.cy, rect.bottom));
    const gap = Math.hypot(board.cx - nx, board.cy - ny) - board.r;
    expect(gap, vp.width + 'x' + vp.height).toBeGreaterThan(0);
  }
});

test('the recordings and the monitor label are the licensed, shipped ones', async ({ page }) => {
  const credits = JSON.parse(fs.readFileSync(path.join(ROOT, 'delay-dario/audio/CREDITS.json'), 'utf8'));
  expect(credits.cues).toHaveLength(6);
  const names = credits.cues.map((c) => c.file);
  expect(names.sort()).toEqual([
    'calypso-final-down.mp3', 'calypso-final-up.mp3', 'calypso-neigh.mp3',
    'calypso-round.mp3', 'calypso-snort.mp3', 'calypso-whinny.mp3'
  ]);
  for (const cue of credits.cues) {
    expect(cue.licence, cue.file).toContain('CC0');
    expect(cue.source_page, cue.file).toContain('freesound.org');
    const fileSize = fs.statSync(path.join(ROOT, 'delay-dario/audio', cue.file)).size;
    expect(fileSize, cue.file).toBeGreaterThan(3000);
    expect(fileSize, cue.file).toBeLessThan(120000);
  }

  // the label is painted on the feed, and the plate is baked for file:// use
  const lounge = fs.readFileSync(path.join(ROOT, 'delay-dario/lounge.js'), 'utf8');
  expect(lounge).toContain('CALYPSO — CHIEF EQUINE ADVISOR');
  expect(fs.existsSync(path.join(ROOT, 'delay-dario/calypso-portrait.js'))).toBe(true);
  expect(fs.readFileSync(path.join(ROOT, 'delay-dario/calypso-portrait.js'), 'utf8'))
    .toContain("window.DD_CALYPSO_SRC = 'data:image/jpeg;base64,");

  // the title screen advertises her and the notes cite the real reporting
  await ready(page);
  await expect(page.locator('.equine')).toContainText(/now with equine intelligence/i);
  await page.evaluate(() => { document.getElementById('notes').open = true; });
  const notes = await page.locator('#notes').innerText();
  expect(notes).toMatch(/TIME reported on December 10, 2026/i);
  expect(notes).toMatch(/Calypso/i);
  expect(notes).toMatch(/fictional/i);
  const link = await page.getAttribute('#notes a[href*="person-of-the-year-2026-dario-amodei"]', 'href');
  expect(link).toBe('https://time.com/article/2026/12/10/person-of-the-year-2026-dario-amodei/');
});

/* ------------------------------------------------------------------ *
 * 14. Equine reactions: inverted, timed, and muted on demand
 * ------------------------------------------------------------------ */
const horseCues = (page) => page.evaluate(() => window.__DELAY_DARIO_TEST__.audio.events()
  .filter((e) => e.indexOf('horse:') === 0).map((e) => e.slice(6)));

async function settle(page) {
  await page.waitForFunction(() => !window.__DELAY_DARIO_TEST__.calypso.consulting(), null, { timeout: 5000 });
}

test('the horse approves of bad policy and disapproves of good policy', async ({ page }) => {
  await ready(page);
  await page.click('#titleStart');
  await startRound(page);

  await page.evaluate(() => window.__DELAY_DARIO_TEST__.audio.clear());
  await throwWedge(page, 0, 'single');            // Open Weights, positive
  await settle(page);
  expect(await horseCues(page)).toContain('snort');

  await page.waitForTimeout(1300);                // the anti-machine-gun guard
  await page.evaluate(() => window.__DELAY_DARIO_TEST__.audio.clear());
  await throwWedge(page, 1, 'single');            // Safety Theater, negative
  await settle(page);
  expect(await horseCues(page)).toContain('whinny');
});

test('three clean throws in a row earn the agitated neigh', async ({ page }) => {
  await ready(page);
  await page.click('#titleStart');
  await startRound(page);

  await page.evaluate(() => window.__DELAY_DARIO_TEST__.audio.clear());
  for (const wedge of [0, 2, 4]) {                // three positive zones
    await throwWedge(page, wedge, 'single');
    await settle(page);
    await page.waitForTimeout(120);
  }
  const cues = await horseCues(page);
  expect(cues).toContain('neigh');
  const caption = await page.evaluate(() => window.__DELAY_DARIO_TEST__.calypso.caption());
  expect(caption.length).toBeGreaterThan(6);
});

test('rounds and the final result get their own horse reaction', async ({ page }) => {
  await ready(page);
  await page.click('#titleStart');

  await page.evaluate(() => window.__DELAY_DARIO_TEST__.audio.clear());
  await startRound(page);
  for (let d = 0; d < 5; d++) await throwWedge(page, 0, 'treble');   // clears round one
  await page.waitForFunction(() => window.__DELAY_DARIO_TEST__.snapshot().phase === 'between');
  await page.waitForTimeout(1800);
  expect(await horseCues(page)).toContain('round');

  // play out the remaining rounds at speed and listen for the verdict
  for (let round = 1; round < 3; round++) {
    await page.evaluate(() => window.__DELAY_DARIO_TEST__.nextRound());
    await page.waitForFunction(() => window.__DELAY_DARIO_TEST__.snapshot().phase === 'intro');
    await page.evaluate(() => window.__DELAY_DARIO_TEST__.takeBoard());
    await page.waitForFunction(() => window.__DELAY_DARIO_TEST__.snapshot().phase === 'play');
    for (let d = 0; d < 5; d++) await throwWedge(page, 0, 'treble');
  }
  await page.waitForFunction(() => window.__DELAY_DARIO_TEST__.snapshot().phase === 'done');
  await page.waitForTimeout(2000);
  const cues = await horseCues(page);
  expect(cues).toContain('finalUp');
});

test('the sound toggle silences every horse cue', async ({ page }) => {
  await ready(page);
  await page.click('#titleStart');
  await startRound(page);

  await page.click('#btnSound');
  expect(await page.evaluate(() => window.__DELAY_DARIO_TEST__.audio.on())).toBe(false);
  await page.evaluate(() => window.__DELAY_DARIO_TEST__.audio.clear());
  await throwWedge(page, 1, 'single');           // negative: would whinny
  await settle(page);
  expect(await page.evaluate(() => window.__DELAY_DARIO_TEST__.audio.events())).toEqual([]);
  // the advice still lands; only the sound is muted
  const caption = await page.evaluate(() => window.__DELAY_DARIO_TEST__.calypso.caption());
  expect(caption).not.toBe('CONSULTING CALYPSO…');
});

/* ------------------------------------------------------------------ *
 * 15. Mobile acceptance: real obstruction, real HUD overlap
 *
 * The horizontal-overflow test above passes happily while a legend covers the
 * whole board. This one hit-tests the playable disc through elementFromPoint
 * and measures the actual HUD boxes against the stage.
 * ------------------------------------------------------------------ */
async function boardOnScreen(page) {
  return page.evaluate(() => {
    const t = window.__DELAY_DARIO_TEST__;
    const cv = document.querySelector('#stage canvas');
    const stage = document.getElementById('stage');
    const c = cv.getBoundingClientRect();
    const s = stage.getBoundingClientRect();
    const b = t.calypso.boardCircle();
    return {
      canvas: { left: c.left, top: c.top, right: c.right, bottom: c.bottom },
      stage: { left: s.left, top: s.top, right: s.right, bottom: s.bottom },
      board: { cx: c.left + b.cx, cy: c.top + b.cy, r: b.r }
    };
  });
}

test('mobile: the board is unobstructed and no HUD panel overlaps another', async ({ page }) => {
  for (const vp of [{ width: 390, height: 844 }, { width: 320, height: 720 }]) {
    await page.setViewportSize(vp);
    await ready(page);
    await page.click('#titleStart');
    await startRound(page);
    await page.evaluate(() => document.getElementById('stage').scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(260);

    const geo = await boardOnScreen(page);
    expect(geo.board.r, vp.width + 'px board radius').toBeGreaterThan(60);

    /* 1. Only the canvas, the aim reticle and the score floaters may live
     *    inside the stage during play. */
    const intruders = await page.evaluate(() => {
      const stage = document.getElementById('stage');
      return Array.from(stage.children)
        .filter((el) => {
          if (el.tagName === 'CANVAS' || el.id === 'reticle' || el.id === 'floaters') return false;
          if (el.hidden) return false;
          return getComputedStyle(el).display !== 'none';
        })
        .map((el) => el.id || el.className);
    });
    expect(intruders, vp.width + 'px stage children').toEqual([]);

    /* 2. Nothing but the canvas answers a hit test anywhere on the disc. */
    const probes = await page.evaluate(({ board, canvas }) => {
      const pts = [[0, 0]];
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        pts.push([Math.cos(a) * board.r * 0.55, Math.sin(a) * board.r * 0.55]);
        pts.push([Math.cos(a) * board.r * 0.92, Math.sin(a) * board.r * 0.92]);
      }
      const out = [];
      for (const [dx, dy] of pts) {
        const x = board.cx + dx;
        const y = board.cy + dy;
        if (x < canvas.left + 1 || x > canvas.right - 1) continue;
        if (y < canvas.top + 1 || y > canvas.bottom - 1) continue;
        if (y < 0 || y > window.innerHeight - 1) continue;
        const el = document.elementFromPoint(x, y);
        out.push(el ? el.tagName : 'null');
      }
      return out;
    }, geo);
    expect(probes.length, vp.width + 'px probes inside the disc').toBeGreaterThanOrEqual(9);
    probes.forEach((tag) => expect(tag).toBe('CANVAS'));

    /* 3. Every supplementary panel sits below the stage and none overlaps
     *    another — measured, not assumed. */
    const layout = await page.evaluate(() => {
      const box = (el) => {
        const r = el.getBoundingClientRect();
        return { name: el.id || el.className, left: r.left, top: r.top, right: r.right, bottom: r.bottom,
          w: r.width, h: r.height };
      };
      return {
        stage: box(document.getElementById('stage')),
        boxes: Array.from(document.querySelectorAll('.hud .panel, .actionbar')).map(box)
      };
    });

    expect(layout.boxes).toHaveLength(5);
    for (const b of layout.boxes) {
      expect(b.w, b.name + ' width').toBeGreaterThan(150);
      expect(b.h, b.name + ' height').toBeGreaterThan(10);
      expect(b.top, b.name + ' must clear the board').toBeGreaterThan(layout.stage.bottom - 1);
    }
    for (let i = 0; i < layout.boxes.length; i++) {
      for (let j = i + 1; j < layout.boxes.length; j++) {
        const a = layout.boxes[i], b = layout.boxes[j];
        const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        const overlap = Math.max(0, ox) * Math.max(0, oy);
        expect(overlap, a.name + ' overlaps ' + b.name).toBe(0);
      }
    }

    // 4. The board is not clipped out of the stage either.
    expect(geo.board.cx - geo.board.r).toBeGreaterThanOrEqual(geo.stage.left - 1);
    expect(geo.board.cx + geo.board.r).toBeLessThanOrEqual(geo.stage.right + 1);
  }
});

test('field notes explain controls, scoring and the satire boundary', async ({ page }) => {
  await ready(page);
  await expect(page.locator('#notes')).not.toHaveAttribute('open', '');
  await page.click('#titleHelp');
  await expect(page.locator('#notes')).toHaveAttribute('open', '');
  const text = await page.locator('#notes').innerText();
  expect(text).toContain('65%');
  expect(text).toContain('treble');
  expect(text).toContain('CC BY 2.0');
  expect(text).toMatch(/fictional/i);
  await page.click('#btnHelp');
  await expect(page.locator('#notes')).not.toHaveAttribute('open', '');
});

