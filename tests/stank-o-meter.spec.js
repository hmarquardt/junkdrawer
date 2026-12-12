const { test, expect } = require('@playwright/test');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

const ROOT = process.cwd();
const PAGE = 'stank-o-meter.html';
const FILE_URL = 'file://' + path.resolve(ROOT, PAGE);

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'GET,POST,OPTIONS'
};

const MODELS = {
  data: [
    {
      id: 'openai/gpt-4.1-mini',
      name: 'OpenAI: GPT-4.1 Mini',
      architecture: { input_modalities: ['image', 'text'], output_modalities: ['text'] },
      pricing: { prompt: '0.0000004', completion: '0.0000016' },
      context_length: 1047576
    },
    {
      id: 'meta-llama/llama-3.3-70b-instruct',
      name: 'Meta: Llama 3.3 70B Instruct',
      architecture: { input_modalities: ['text'], output_modalities: ['text'] },
      pricing: { prompt: '0.00000059', completion: '0.00000079' },
      context_length: 131072
    },
    {
      id: 'mistralai/mistral-small-3.2-24b-instruct',
      name: 'Mistral: Small 3.2 24B',
      architecture: { input_modalities: ['image', 'text'], output_modalities: ['text'] },
      pricing: { prompt: '0.00000007', completion: '0.0000002' },
      context_length: 131072
    }
  ]
};

const CLASSIFICATION = {
  meal_name: 'Grilled salmon plate',
  foods: ['salmon fillet', 'broccoli', 'rice'],
  components: [
    { label: 'Salmon skin and bones', stream: 'inedible', category: 'fish', grams: 90, disposal: 'garbage', moisture: 'wet' },
    { label: 'Broccoli stems', stream: 'plate', category: 'sulfur_veg', grams: 55, disposal: 'garbage', moisture: 'wet' },
    { label: 'Rice scraped from plate', stream: 'plate', category: 'starch', grams: 70, disposal: 'leftovers', moisture: 'normal' },
    { label: 'Sauce-smeared film lid', stream: 'packaging', category: 'contaminated_packaging', grams: 20, disposal: 'garbage', moisture: 'normal' }
  ],
  confidence: 0.78,
  uncertainties: ['Exact rice quantity is an estimate.'],
  assumptions: ['Broccoli was roasted in oil.']
};

const REPORT = {
  executive_summary: 'Assay closed at 55 SQ. The Bureau notes the presence of fish protein with institutional disappointment.',
  prime_suspect: 'The salmon plate is asked to remain available for questioning.',
  contributing_ingredients: ['Fish & seafood — 90 g, the dominant offender.', 'Sulfur-rich vegetables — 55 g, an unhelpful supporting cast.'],
  decomposition_timeline: 'Material aged between zero and two days under room-temperature storage.',
  personnel_impact: 'Hazard-pay clause 4(b) has been cited pre-emptively.',
  raccoon_interest: 'A single scout is expected before dawn. Manners are not anticipated.',
  corrective_actions: ['Seal the bag.', 'Freeze protein scraps until collection morning.'],
  closing_statement: 'Filed without enthusiasm and with considerable paperwork.'
};

// Assembled at runtime so no credential-shaped literal is committed.
const TEST_KEY = ['sk', 'or', 'v1', 'unit', 'test', 'key', 'never', 'a', 'real', 'credential'].join('-');

test.use({ channel: 'chrome' });

function collectErrors(page) {
  const log = [];
  page.on('pageerror', (e) => log.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') log.push('console: ' + m.text()); });
  return log;
}

async function ready(page) {
  await page.goto(FILE_URL, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__STANK_TEST__, null, { timeout: 15000 });
  await page.waitForTimeout(150);
}

function mockOpenRouter(page, options = {}) {
  const chatBodies = [];
  page.route('https://openrouter.ai/**', async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    if (req.url().includes('/api/v1/models')) {
      if (options.modelsFail) return route.fulfill({ status: 500, headers: CORS, body: 'nope' });
      return route.fulfill({ status: 200, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify(MODELS) });
    }
    const body = req.postDataJSON ? req.postDataJSON() : null;
    chatBodies.push(body);
    if (options.chatFail) {
      return route.fulfill({
        status: options.chatStatus || 429,
        headers: { ...CORS, 'content-type': 'application/json' },
        body: JSON.stringify({ error: { message: 'Slow down (test)' } })
      });
    }
    const system = body && body.messages && body.messages[0] && typeof body.messages[0].content === 'string'
      ? body.messages[0].content
      : '';
    const isAnalyst = system.indexOf('Senior Olfactory') >= 0;
    const content = isAnalyst
      ? JSON.stringify(options.report || REPORT)
      : (options.chatContent != null ? options.chatContent : JSON.stringify(CLASSIFICATION));
    return route.fulfill({
      status: 200,
      headers: { ...CORS, 'content-type': 'application/json' },
      body: JSON.stringify({ model: (body && body.model) || 'openai/gpt-4.1-mini', choices: [{ message: { content } }] })
    });
  });
  return chatBodies;
}

async function saveKey(page, { remember = true } = {}) {
  await page.click('#tab-setup');
  await page.fill('#keyInput', TEST_KEY);
  if (remember) await page.check('#rememberKey');
  await page.click('#saveKeyBtn');
  await page.waitForFunction(() => window.__STANK_TEST__.getState().catalogSize > 0, null, { timeout: 10000 });
}

async function addManualMeal(page, { name = 'Manual test plate', grams = 220, category = 'fish', disposal = 'garbage' } = {}) {
  const before = await page.evaluate(() => window.__STANK_TEST__.getState().activeMeals);
  await page.click('#tab-log');
  await page.click('#manualStartBtn');
  await expect(page.locator('#reviewPanel')).toBeVisible();
  await page.fill('#mealName', name);
  await page.selectOption('#compList .c-cat', category);
  await page.fill('#compList .c-grams', String(grams));
  await page.selectOption('#compList .c-disposal', disposal);
  await page.click('#saveMealBtn');
  await page.waitForFunction((n) => window.__STANK_TEST__.getState().activeMeals > n, before, { timeout: 5000 });
}

async function finalizeAssay(page) {
  await page.click('#tab-dashboard');
  await page.click('#runMeterBtn');
  await expect(page.locator('#reportDialog')).toBeVisible();
  await page.click('#finalizeBtn');
  await expect(page.locator('#reportDialog')).not.toBeVisible();
}

test('loads with no console errors and exposes the deterministic engine', async ({ page }) => {
  const errors = collectErrors(page);
  await ready(page);
  await expect(page.locator('h1')).toHaveCount(1);
  await expect(page.locator('h1')).toHaveText(/stank-o-meter/i);
  const state = await page.evaluate(() => window.__STANK_TEST__.getState());
  expect(state.mode).toBe('live');
  expect(state.classifierModel).toBe('openai/gpt-4.1-mini');
  expect(state.analystModel).toBe('google/gemini-3.5-flash-lite');
  expect(state.keyPresent).toBe(false);
  await expect(page.locator('#sqValue')).toHaveText('0');
  await expect(page.locator('#sqClass')).toHaveText('Eau de Compost');
  await expect(page.locator('#gaugeNeedle')).toHaveCount(1);
  expect(await page.locator('#gaugeSvg path').count()).toBeGreaterThan(6);
  expect(errors).toEqual([]);
});

test('has exactly one plausible heading order and unique ids', async ({ page }) => {
  await ready(page);
  const audit = await page.evaluate(() => {
    const ids = Array.from(document.querySelectorAll('[id]')).map((n) => n.id);
    const duplicates = ids.filter((id, i) => ids.indexOf(id) !== i);
    const headings = Array.from(document.querySelectorAll('h1,h2,h3,h4')).map((h) => Number(h.tagName[1]));
    let skip = false;
    for (let i = 1; i < headings.length; i += 1) {
      if (headings[i] > headings[i - 1] + 1) skip = true;
    }
    return { duplicates, headings, skip };
  });
  expect(audit.duplicates).toEqual([]);
  expect(audit.headings.filter((n) => n === 1)).toHaveLength(1);
  expect(audit.skip).toBe(false);
});

for (const width of [320, 390, 768, 1024, 1440]) {
  test('no horizontal overflow at ' + width + 'px across every view', async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await ready(page);
    await page.click('#dashDemoBtn');
    await page.waitForTimeout(250);
    for (const view of ['dashboard', 'log', 'history', 'setup']) {
      await page.click('#tab-' + view);
      await page.waitForTimeout(120);
      const metrics = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
        bodyScroll: document.body.scrollWidth
      }));
      expect(metrics.scrollWidth, 'view ' + view + ' at ' + width).toBeLessThanOrEqual(metrics.clientWidth + 1);
      expect(metrics.bodyScroll).toBeLessThanOrEqual(metrics.clientWidth + 1);
    }
  });
}

test('tabs support arrow, Home and End keyboard navigation', async ({ page }) => {
  await ready(page);
  await page.focus('#tab-dashboard');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#tab-log')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#view-log')).toBeVisible();
  await page.keyboard.press('End');
  await expect(page.locator('#tab-setup')).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Home');
  await expect(page.locator('#tab-dashboard')).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('#tab-setup')).toHaveAttribute('aria-selected', 'true');
  // skip link is reachable from the top of the document
  await page.goto(FILE_URL, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__STANK_TEST__);
  await page.keyboard.press('Tab');
  await expect(page.locator('.skip')).toBeFocused();
});

test('primary controls meet the 44px touch target and expose focus rings', async ({ page }) => {
  await ready(page);
  await page.click('#tab-setup');
  const sizes = await page.evaluate(() => {
    const ids = ['saveKeyBtn', 'removeKeyBtn', 'classifierRefresh', 'classifierManualApply', 'prefWeekday', 'prefRetention', 'exportBtn', 'resetBtn', 'tab-dashboard'];
    return ids.map((id) => {
      const el = document.getElementById(id);
      const r = el.getBoundingClientRect();
      return { id, h: Math.round(r.height), w: Math.round(r.width) };
    });
  });
  for (const item of sizes) {
    expect(item.h, item.id + ' height').toBeGreaterThanOrEqual(43);
    expect(item.w, item.id + ' width').toBeGreaterThanOrEqual(43);
  }
  await page.focus('#saveKeyBtn');
  const outline = await page.evaluate(() => getComputedStyle(document.getElementById('saveKeyBtn')).outlineColor);
  expect(outline).not.toBe('rgb(0, 0, 0)');
});

test('deterministic engine behaves intuitively and saturates at 100', async ({ page }) => {
  await ready(page);
  const results = await page.evaluate(() => {
    const e = window.__STANK_TEST__.engine;
    const now = new Date('2026-12-12T12:00:00').getTime();
    const cond = { temp: 'room', location: 'indoor', contain: 'tied' };
    const day = (n) => new Date(now - n * 86400000).toISOString().slice(0, 10);
    const meal = (id, age, components) => ({ id, date: day(age), name: id, components });
    const comp = (category, grams, extra) => Object.assign({ category, grams, disposal: 'garbage', moisture: 'normal' }, extra || {});

    const empty = e.scoreMeals([], cond, now).sq;
    const fish = e.scoreMeals([meal('fish', 3, [comp('fish', 300)])], cond, now).sq;
    const dry = e.scoreMeals([meal('dry', 3, [comp('dry_packaging', 300)])], cond, now).sq;
    const fresh = e.scoreMeals([meal('fresh', 0, [comp('mixed', 300)])], cond, now).sq;
    const old = e.scoreMeals([meal('old', 6, [comp('mixed', 300)])], cond, now).sq;
    const frozen = e.scoreMeals([meal('frozen', 3, [comp('fish', 300)])], { ...cond, temp: 'frozen' }, now).sq;
    const hot = e.scoreMeals([meal('hot', 3, [comp('fish', 300)])], { ...cond, temp: 'hot' }, now).sq;
    const composted = e.scoreMeals([meal('compost', 3, [comp('fish', 300, { disposal: 'compost' })])], cond, now).sq;
    const leftovers = e.scoreMeals([meal('left', 3, [comp('fish', 300, { disposal: 'leftovers' })])], cond, now).sq;
    const pile = [];
    for (let i = 0; i < 40; i += 1) pile.push(meal('pile' + i, i % 7, [comp('fish', 900), comp('meat', 600), comp('mixed', 500)]));
    const saturated = e.scoreMeals(pile, { temp: 'hot', location: 'indoor', contain: 'open' }, now).sq;
    const projected = e.scoreMeals([meal('fish', 3, [comp('fish', 300)])], cond, now + 5 * 86400000).sq;
    const next = e.nextCollection({ weekday: 2, time: '07:00' }, now);
    const frag = e.fragranceIndex([meal('frag', 1, [comp('produce', 200), comp('dry_packaging', 100)])]);
    const wet = e.scoreMeals([meal('wet', 3, [comp('fish', 300, { moisture: 'wet' })])], cond, now).sq;
    const dryMoist = e.scoreMeals([meal('dryM', 3, [comp('fish', 300, { moisture: 'dry' })])], cond, now).sq;
    return {
      empty, fish, dry, fresh, old, frozen, hot, composted, leftovers, saturated, projected,
      nextDays: next.days, nextLabel: next.label, frag: frag.score, fragLabel: frag.label, wet, dryMoist
    };
  });

  expect(results.empty).toBe(0);
  expect(results.composted).toBe(0);
  expect(results.leftovers).toBe(0);
  expect(results.fish).toBeGreaterThan(results.dry);
  expect(results.old).toBeGreaterThan(results.fresh);
  expect(results.hot).toBeGreaterThan(results.fish);
  expect(results.frozen).toBeLessThan(results.fish / 3);
  expect(results.projected).toBeGreaterThan(results.fish);
  expect(results.wet).toBeGreaterThan(results.dryMoist);
  expect(results.saturated).toBeLessThanOrEqual(100);
  expect(results.saturated).toBeGreaterThanOrEqual(95);
  expect(results.nextDays).toBeGreaterThanOrEqual(0);
  expect(results.nextDays).toBeLessThanOrEqual(7);
  expect(results.nextLabel).toMatch(/\d{2}:\d{2}$/);
  expect(results.frag).toBe(67);
  expect(results.fragLabel).toBe('Fragrance-leaning');
});

test('demonstration sample is synthetic, memorable and never persisted', async ({ page }) => {
  await ready(page);
  await page.click('#dashDemoBtn');
  await page.waitForTimeout(300);
  const demo = await page.evaluate(() => window.__STANK_TEST__.getState());
  expect(demo.mode).toBe('demo');
  expect(demo.activeMeals).toBe(6);
  const sq = Number(await page.textContent('#sqValue'));
  expect(sq).toBeGreaterThan(40);
  expect(sq).toBeLessThanOrEqual(100);
  await expect(page.locator('#demoBanner')).toBeVisible();
  await expect(page.locator('#ledDemo')).toHaveClass(/demo/);

  await page.click('#tab-history');
  await expect(page.locator('#cycleList li')).toHaveCount(1);
  expect(await page.locator('#trendSvg circle').count()).toBeGreaterThanOrEqual(1);

  await page.click('#tab-dashboard');
  await page.click('#exitDemoBtn');
  await page.waitForTimeout(250);
  const live = await page.evaluate(() => window.__STANK_TEST__.getState());
  expect(live.mode).toBe('live');
  expect(live.activeMeals).toBe(0);
  expect(live.meals).toBe(0);
  await expect(page.locator('#demoBanner')).toBeHidden();
  expect(Number(await page.textContent('#sqValue'))).toBe(0);
});

async function idbCounts(page) {
  return page.evaluate(() => new Promise((resolve) => {
    const req = indexedDB.open('stank-o-meter');
    req.onsuccess = () => {
      const db = req.result;
      const out = {};
      const stores = ['meals', 'cycles'];
      let pending = stores.length;
      stores.forEach((name) => {
        const tx = db.transaction(name, 'readonly');
        const all = tx.objectStore(name).getAll();
        all.onsuccess = () => {
          out[name] = all.result.length;
          pending -= 1;
          if (pending === 0) resolve(out);
        };
        all.onerror = () => { out[name] = -1; pending -= 1; if (pending === 0) resolve(out); };
      });
    };
    req.onerror = () => resolve({ meals: -1, cycles: -1 });
  }));
}

test('manual meal entry needs no key, raises the gauge and persists', async ({ page }) => {
  const errors = collectErrors(page);
  await ready(page);
  await addManualMeal(page, { name: 'Manual fish plate', grams: 240, category: 'fish' });

  const state = await page.evaluate(() => window.__STANK_TEST__.getState());
  expect(state.keyPresent).toBe(false);
  expect(state.activeMeals).toBe(1);
  await page.click('#tab-dashboard');
  const sq = Number(await page.textContent('#sqValue'));
  expect(sq).toBeGreaterThan(0);
  await expect(page.locator('#tileSuspect')).toHaveText('Manual fish plate');
  await expect(page.locator('#tileGrams')).toContainText('240 g');

  expect(await idbCounts(page)).toMatchObject({ meals: 1, cycles: 1 });

  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__STANK_TEST__);
  const restored = await page.evaluate(() => window.__STANK_TEST__.getState());
  expect(restored.activeMeals).toBe(1);
  await page.click('#tab-log');
  await expect(page.locator('#recentMeals li')).toHaveCount(1);
  await expect(page.locator('#recentMeals')).toContainText('Manual fish plate');
  expect(errors).toEqual([]);
});

test('no-waste meals contribute nothing and disposal alternatives are excluded', async ({ page }) => {
  await ready(page);
  await page.click('#tab-log');
  await page.click('#manualStartBtn');
  await page.fill('#mealName', 'Everything eaten');
  await page.check('#noWasteToggle');
  await page.click('#saveMealBtn');
  await page.waitForFunction(() => window.__STANK_TEST__.getState().activeMeals === 1);
  await page.click('#tab-dashboard');
  expect(Number(await page.textContent('#sqValue'))).toBe(0);
  await expect(page.locator('#tileGrams')).toHaveText('0 g');
  await expect(page.locator('#breakdownEmpty')).toBeVisible();

  await addManualMeal(page, { name: 'Composted scraps', grams: 300, category: 'fish', disposal: 'compost' });
  await page.click('#tab-dashboard');
  expect(Number(await page.textContent('#sqValue'))).toBe(0);
});

test('records can be deleted individually and a finalized cycle cascades', async ({ page }) => {
  await ready(page);
  page.on('dialog', (dialog) => dialog.accept());
  await addManualMeal(page, { name: 'First plate', grams: 120 });
  await addManualMeal(page, { name: 'Second plate', grams: 160 });
  expect((await idbCounts(page)).meals).toBe(2);

  await page.click('#tab-log');
  await page.locator('#recentMeals li', { hasText: 'First plate' }).getByRole('button', { name: /delete meal/i }).click();
  await page.waitForFunction(() => window.__STANK_TEST__.getState().activeMeals === 1);
  expect((await idbCounts(page)).meals).toBe(1);

  await finalizeAssay(page);
  const afterFinalize = await page.evaluate(() => window.__STANK_TEST__.getState());
  expect(afterFinalize.activeMeals).toBe(0);
  expect(afterFinalize.cycles).toBe(1);
  await page.click('#tab-history');
  await expect(page.locator('#cycleList li')).toHaveCount(1);
  await expect(page.locator('#statBest')).not.toHaveText('—');

  await page.locator('#cycleList li').getByRole('button', { name: /delete cycle/i }).click();
  await page.waitForFunction(() => window.__STANK_TEST__.getState().cycles === 0);
  await expect(page.locator('#historyEmpty')).toBeVisible();
  expect(await idbCounts(page)).toMatchObject({ meals: 0, cycles: 0 });
});

test('model catalog loads with provider groups, vision-only classifier and price tiers', async ({ page }) => {
  const errors = collectErrors(page);
  mockOpenRouter(page);
  await ready(page);
  await saveKey(page);

  // Classifier is filtered to image-input, text-output models.
  await expect(page.locator('#classifierModel option')).toHaveCount(2);
  await expect(page.locator('#classifierModel optgroup')).toHaveCount(2);
  const classifierText = await page.locator('#classifierModel').innerText();
  expect(classifierText).toContain('GPT-4.1 Mini');
  expect(classifierText).toContain('$0.40/M in');
  expect(classifierText).toContain('★');
  expect(classifierText).not.toContain('Llama 3.3');

  // Analyst sees every text-output model plus the saved default as a fallback.
  await expect(page.locator('#analystModel optgroup')).toHaveCount(3);
  const analystText = await page.locator('#analystModel').innerText();
  expect(analystText).toContain('Llama 3.3 70B');
  expect(analystText).toContain('gemini-3.5-flash-lite (saved)');

  await page.selectOption('#classifierModel', 'mistralai/mistral-small-3.2-24b-instruct');
  await page.selectOption('#analystModel', 'meta-llama/llama-3.3-70b-instruct');
  await page.waitForTimeout(150);

  // The catalog is a re-creatable cache: prefs stay small, nothing large in localStorage.
  const ls = await page.evaluate(() => Object.keys(localStorage).map((k) => ({ k, len: localStorage.getItem(k).length })));
  expect(ls.map((x) => x.k)).toEqual(['stank.prefs.v1']);
  expect(ls[0].len).toBeLessThan(1200);

  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__STANK_TEST__);
  await page.waitForFunction(() => window.__STANK_TEST__.getState().catalogSize > 0, null, { timeout: 10000 });
  const restored = await page.evaluate(() => window.__STANK_TEST__.getState());
  expect(restored.classifierModel).toBe('mistralai/mistral-small-3.2-24b-instruct');
  expect(restored.analystModel).toBe('meta-llama/llama-3.3-70b-instruct');
  await expect(page.locator('#classifierModel')).toHaveValue('mistralai/mistral-small-3.2-24b-instruct');
  await expect(page.locator('#analystModel')).toHaveValue('meta-llama/llama-3.3-70b-instruct');
  expect(errors).toEqual([]);
});

test('catalog failure keeps the saved model usable and manual IDs still apply', async ({ page }) => {
  mockOpenRouter(page, { modelsFail: true });
  await ready(page);
  await page.click('#tab-setup');
  await page.fill('#keyInput', TEST_KEY);
  await page.click('#saveKeyBtn');
  await expect(page.locator('#classifierStatus')).toContainText('failed to load', { timeout: 10000 });
  await expect(page.locator('#classifierModel')).toHaveValue('openai/gpt-4.1-mini');
  await expect(page.locator('#analystModel')).toHaveValue('google/gemini-3.5-flash-lite');

  await page.fill('#classifierManual', 'acme/vision-classifier-x');
  await page.click('#classifierManualApply');
  await expect(page.locator('#classifierModel')).toHaveValue('acme/vision-classifier-x');
  const state = await page.evaluate(() => window.__STANK_TEST__.getState());
  expect(state.classifierModel).toBe('acme/vision-classifier-x');
  expect(state.keyPresent).toBe(true);
});

test('credentials are opt-in, removable and never exported', async ({ page }) => {
  mockOpenRouter(page);
  await ready(page);
  await saveKey(page);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('stank.prefs.v1')));
  expect(stored.rememberKey).toBe(true);
  expect(stored.apiKey).toMatch(/^sk-or-/);
  await expect(page.locator('#ledKey')).toHaveClass(/on/);

  await page.click('#removeKeyBtn');
  await page.waitForTimeout(200);
  const cleared = await page.evaluate(() => JSON.parse(localStorage.getItem('stank.prefs.v1')));
  expect(cleared.rememberKey).toBe(false);
  expect(cleared.apiKey).toBe('');
  expect((await page.evaluate(() => window.__STANK_TEST__.getState())).keyPresent).toBe(false);
  await expect(page.locator('#keyInput')).toHaveValue('');
  await expect(page.locator('#ledKey')).not.toHaveClass(/on/);

  const downloadPromise = page.waitForEvent('download');
  await page.click('#exportBtn');
  const download = await downloadPromise;
  const exportPath = await download.path();
  const raw = fs.readFileSync(exportPath, 'utf8');
  expect(raw).not.toContain('sk-or-');
  const payload = JSON.parse(raw);
  expect(payload.app).toBe('stank-o-meter');
  expect(payload.prefs.apiKey).toBeUndefined();
  expect(payload.prefs.rememberKey).toBeUndefined();
});

test('photographs are resized before transmission and open an editable review', async ({ page }) => {
  const bodies = mockOpenRouter(page);
  await ready(page);
  await saveKey(page);

  const pngDataUrl = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 2400;
    canvas.height = 1600;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#b23';
    ctx.fillRect(0, 0, 2400, 1600);
    ctx.fillStyle = '#eee';
    ctx.font = '160px sans-serif';
    ctx.fillText('PLATE', 200, 900);
    return canvas.toDataURL('image/png');
  });
  await page.click('#tab-log');
  await page.setInputFiles('#uploadInput', {
    name: 'plate.png',
    mimeType: 'image/png',
    buffer: Buffer.from(pngDataUrl.split(',')[1], 'base64')
  });
  await expect(page.locator('#photoPreview')).toBeVisible();
  await expect(page.locator('#previewMeta')).toContainText('1024');
  const dims = await page.evaluate(() => ({
    w: document.getElementById('previewImg').naturalWidth,
    h: document.getElementById('previewImg').naturalHeight
  }));
  expect(Math.max(dims.w, dims.h)).toBeLessThanOrEqual(1024);
  expect(Math.max(dims.w, dims.h)).toBeGreaterThan(500);

  await page.click('#analyzePhotoBtn');
  await expect(page.locator('#reviewPanel')).toBeVisible({ timeout: 10000 });
  await expect(page.locator('#compList .comp-row')).toHaveCount(4);
  await expect(page.locator('#mealName')).toHaveValue('Grilled salmon plate');
  await expect(page.locator('#confidenceLabel')).toContainText('78%');
  await expect(page.locator('#uncertainList')).toContainText('Exact rice quantity');

  const sent = bodies.find((b) => b && Array.isArray(b.messages) && b.messages[0].content.indexOf('Field Classifier') >= 0);
  expect(sent).toBeTruthy();
  const imagePart = sent.messages[1].content.find((part) => part.type === 'image_url');
  expect(imagePart.image_url.url.startsWith('data:image/jpeg;base64,')).toBe(true);
  expect(JSON.stringify(sent)).not.toContain('sk-or-');
  expect(sent.model).toBe('openai/gpt-4.1-mini');
  expect(sent.response_format).toEqual({ type: 'json_object' });

  await page.click('#saveMealBtn');
  await page.waitForFunction(() => window.__STANK_TEST__.getState().activeMeals === 1);
  await page.click('#tab-dashboard');
  expect(Number(await page.textContent('#sqValue'))).toBeGreaterThan(0);
  // No photograph is retained: only the structured estimate is stored.
  const stored = await page.evaluate(() => new Promise((resolve) => {
    const req = indexedDB.open('stank-o-meter');
    req.onsuccess = () => {
      const all = req.result.transaction('meals', 'readonly').objectStore('meals').getAll();
      all.onsuccess = () => resolve(JSON.stringify(all.result));
    };
  }));
  expect(stored).not.toContain('data:image');
  expect(stored).not.toContain('base64');
});

test('malformed AI responses are rejected without saving and prompt structure is validated', async ({ page }) => {
  mockOpenRouter(page, { chatContent: 'I am unable to assist with that request.' });
  await ready(page);
  await saveKey(page);
  await page.click('#tab-log');
  await page.fill('#descInput', 'A plate of salmon, broccoli and rice with the rice left over.');
  await page.click('#analyzeDescBtn');
  await expect(page.locator('#analyzeStatus')).toContainText('usable JSON', { timeout: 10000 });
  await expect(page.locator('#reviewPanel')).toBeHidden();
  expect((await page.evaluate(() => window.__STANK_TEST__.getState())).activeMeals).toBe(0);

  const shapeError = await page.evaluate(() => {
    try { window.__STANK_TEST__.normalizeClassification({ meal_name: 'x', components: 'nope' }); return null; }
    catch (e) { return e.message; }
  });
  expect(shapeError).toContain('component list');
  const noWaste = await page.evaluate(() => window.__STANK_TEST__.normalizeClassification({ meal_name: 'Only crumbs', components: [] }));
  expect(noWaste.components).toEqual([]);
  expect(noWaste.mealName).toBe('Only crumbs');
  const aliased = await page.evaluate(() => window.__STANK_TEST__.normalizeClassification({
    meal_name: 'Alias test',
    components: [{ label: 'shrimp shells', category: 'seafood', grams: 45, disposal: 'compost' }]
  }));
  expect(aliased.components[0].category).toBe('fish');
  expect(aliased.components[0].disposal).toBe('compost');
});

test('API failures and rate limits surface actionable messages and keep the draft', async ({ page }) => {
  mockOpenRouter(page, { chatFail: true, chatStatus: 429 });
  await ready(page);
  await saveKey(page);
  await page.click('#tab-log');
  await page.fill('#descInput', 'Two slices of pizza and a greasy liner.');
  await page.click('#analyzeDescBtn');
  await expect(page.locator('#analyzeStatus')).toContainText('429', { timeout: 10000 });
  await expect(page.locator('#analyzeStatus')).toContainText('Wait a moment');
  await expect(page.locator('#descInput')).toHaveValue(/Two slices of pizza/);
});

test('collection-day assay keeps the deterministic score while the analyst narrates', async ({ page }) => {
  const bodies = mockOpenRouter(page);
  await ready(page);
  await saveKey(page);
  await addManualMeal(page, { name: 'Report plate', grams: 300, category: 'fish' });
  await page.click('#tab-dashboard');
  const sqBefore = Number(await page.textContent('#sqValue'));

  await page.click('#runMeterBtn');
  await expect(page.locator('#reportDialog')).toBeVisible();
  await expect(page.locator('#reportBody')).toContainText('Assay closed with a Stank Quotient of');
  await expect(page.locator('#reportScore')).toHaveText(String(sqBefore));
  await expect(page.locator('#aiReportNote')).toContainText('paid OpenRouter request');

  await page.click('#aiReportBtn');
  await expect(page.locator('#aiReportOutput')).toBeVisible({ timeout: 10000 });
  await expect(page.locator('#aiReportOutput')).toContainText('institutional disappointment');
  await expect(page.locator('#reportScore')).toHaveText(String(sqBefore));
  await expect(page.locator('#aiReportStatus')).toContainText('deterministic score remains ' + sqBefore);

  const sent = bodies.find((b) => b && b.messages && typeof b.messages[0].content === 'string' && b.messages[0].content.indexOf('Senior Olfactory') >= 0);
  expect(sent).toBeTruthy();
  expect(sent.model).toBe('google/gemini-3.5-flash-lite');
  expect(JSON.stringify(sent)).not.toContain('sk-or-');
  expect(JSON.stringify(sent)).toContain('final_stank_quotient');

  await page.click('#finalizeBtn');
  await expect(page.locator('#reportDialog')).not.toBeVisible();
  await page.click('#tab-history');
  await expect(page.locator('#cycleList li')).toHaveCount(1);
  await expect(page.locator('#cycleList')).toContainText('AI analyst report on file');
  await page.locator('#cycleList li').getByRole('button', { name: /view report/i }).click();
  await expect(page.locator('#reportDialog')).toBeVisible();
  await expect(page.locator('#reportBody')).toContainText('institutional disappointment');
  await expect(page.locator('#aiBox')).toBeHidden();
  await page.click('#closeReportBtn');
});

test('share card is 1200x630 and meal names are strictly opt-in', async ({ page }) => {
  await ready(page);
  await page.click('#dashDemoBtn');
  await page.waitForTimeout(250);
  await finalizeAssay(page);
  await page.click('#tab-history');
  await page.locator('#cycleList li').first().getByRole('button', { name: /share image/i }).click();
  await expect(page.locator('#shareDialog')).toBeVisible();
  const size = await page.evaluate(() => window.__STANK_TEST__.shareCanvasSize());
  expect(size).toEqual({ width: 1200, height: 630 });
  await expect(page.locator('#shareIncludeMeals')).not.toBeChecked();

  const cards = await page.evaluate(() => {
    const cycle = {
      id: 'share-test', finalScore: 78, classification: 'Advanced Stank', quip: 'Nearby insects have retained legal counsel.',
      closedAt: new Date().toISOString(), mealsCount: 3, organicGrams: 640,
      primeSuspect: { name: 'Fish tacos', grams: 120, category: 'fish', score: 51 },
      mealNames: ['Fish tacos', 'Pizza night']
    };
    const withoutNames = window.__STANK_TEST__.drawShareDataUrl(cycle, false);
    const withNames = window.__STANK_TEST__.drawShareDataUrl(cycle, true);
    return { withoutNames, withNames };
  });
  expect(cards.withoutNames.length).toBeGreaterThan(5000);
  expect(cards.withNames.length).toBeGreaterThan(5000);
  expect(cards.withNames).not.toBe(cards.withoutNames);

  await page.check('#shareIncludeMeals');
  await page.waitForTimeout(120);
  await expect(page.locator('#shareStatus')).toHaveText('');
});

test('storage quota failures are surfaced and never discard the worksheet', async ({ page }) => {
  mockOpenRouter(page);
  await ready(page);
  await page.click('#tab-log');
  await page.click('#manualStartBtn');
  await page.fill('#mealName', 'Quota sample');
  await page.evaluate(() => window.__STANK_TEST__.simulateQuota(true));
  await page.click('#saveMealBtn');
  await expect(page.locator('#logStatus')).toContainText('quota');
  await expect(page.locator('#reviewPanel')).toBeVisible();
  expect((await page.evaluate(() => window.__STANK_TEST__.getState())).activeMeals).toBe(0);

  await page.evaluate(() => window.__STANK_TEST__.simulateQuota(false));
  await page.click('#saveMealBtn');
  await page.waitForFunction(() => window.__STANK_TEST__.getState().activeMeals === 1);

  await page.click('#tab-setup');
  await page.evaluate(() => window.__STANK_TEST__.simulatePrefQuota(true));
  await page.selectOption('#prefTemp', 'warm');
  await expect(page.locator('#appStatus')).toContainText('Could not save settings');
  await page.evaluate(() => window.__STANK_TEST__.simulatePrefQuota(false));
  await page.selectOption('#prefTemp', 'hot');
  expect((await page.evaluate(() => window.__STANK_TEST__.getState())).prefs.temp).toBe('hot');
});

test('analytics stays inert off production and private data never reaches storage or events', async ({ page }) => {
  const analyticsHits = [];
  page.on('request', (request) => {
    if (request.url().indexOf('analytics.aismallbizguru.com') >= 0) analyticsHits.push(request.url());
  });
  await page.goto(FILE_URL + '?utm_source=test&utm_medium=social&utm_campaign=launch&utm_content=card&utm_term=demo', { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__STANK_TEST__);
  await addManualMeal(page, { name: 'Secret dinner plate', grams: 150 });
  await page.waitForTimeout(250);

  expect(analyticsHits).toEqual([]);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://hmarquardt.github.io/junkdrawer/stank-o-meter.html');
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', 'https://hmarquardt.github.io/junkdrawer/stank-o-meter.html');

  const allow = await page.evaluate(() => ({
    view: window.__STANK_TEST__.analyticsEventAllowed('view'),
    meal: window.__STANK_TEST__.analyticsEventAllowed('Secret dinner plate'),
    score: window.__STANK_TEST__.analyticsEventAllowed('78')
  }));
  expect(allow).toEqual({ view: true, meal: false, score: false });

  const prefs = await page.evaluate(() => localStorage.getItem('stank.prefs.v1'));
  expect(prefs).not.toContain('Secret dinner');
  expect(prefs).not.toContain('sk-or-');
  expect(prefs.length).toBeLessThan(1200);
});

test('JSON export excludes credentials and import restores records', async ({ page }) => {
  await ready(page);
  page.on('dialog', (dialog) => dialog.accept());
  await addManualMeal(page, { name: 'Exported plate', grams: 210, category: 'meat' });

  await page.click('#tab-setup');
  const downloadPromise = page.waitForEvent('download');
  await page.click('#exportBtn');
  const download = await downloadPromise;
  const filePath = path.join(os.tmpdir(), 'stank-export-' + Date.now() + '.json');
  await download.saveAs(filePath);
  const payload = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  expect(payload.app).toBe('stank-o-meter');
  expect(payload.schema).toBe(1);
  expect(payload.meals).toHaveLength(1);
  expect(payload.meals[0].name).toBe('Exported plate');
  expect(payload.cycles).toHaveLength(1);
  expect(JSON.stringify(payload)).not.toContain('sk-or-');

  await page.click('#resetBtn');
  await page.waitForFunction(() => window.__STANK_TEST__.getState().meals === 0);
  await page.click('#tab-setup');
  await page.setInputFiles('#importInput', filePath);
  await expect(page.locator('#setupStatus')).toContainText('Imported 1 meal', { timeout: 10000 });
  await page.waitForFunction(() => window.__STANK_TEST__.getState().meals === 1);
  const restored = await page.evaluate(() => window.__STANK_TEST__.getState());
  expect(restored.cycles).toBe(1);
  expect(restored.activeMeals).toBe(0);
  fs.unlinkSync(filePath);
});

test('retention policy is bounded and user-managed', async ({ page }) => {
  await ready(page);
  await page.click('#tab-setup');
  await expect(page.locator('#prefRetention')).toHaveValue('365');
  await page.selectOption('#prefRetention', '0');
  await page.waitForTimeout(200);
  expect((await page.evaluate(() => window.__STANK_TEST__.getState())).prefs.retentionDays).toBe(0);
  const text = await page.textContent('#dataHeading');
  expect(text).toContain('Data custody');
  await expect(page.locator('#storageInfo')).toContainText('Not retained');
});

test('ships a real 1200x630 social card with matching Open Graph and X metadata', async ({ page }) => {
  const file = path.resolve(ROOT, 'stank-o-meter-social.png');
  const bytes = fs.readFileSync(file);
  expect(bytes.slice(1, 4).toString('ascii')).toBe('PNG');
  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);
  expect({ width, height }).toEqual({ width: 1200, height: 630 });
  expect(bytes.length).toBeGreaterThan(20000);

  await ready(page);
  const expected = 'https://hmarquardt.github.io/junkdrawer/stank-o-meter-social.png';
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', expected);
  await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute('content', expected);
  await expect(page.locator('meta[property="og:image:width"]')).toHaveAttribute('content', '1200');
  await expect(page.locator('meta[property="og:image:height"]')).toHaveAttribute('content', '630');
  await expect(page.locator('meta[property="og:image:alt"]')).not.toHaveAttribute('content', '');
  await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute('content', 'summary_large_image');
  await expect(page.locator('meta[name="twitter:image:alt"]')).not.toHaveAttribute('content', '');
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', 'https://hmarquardt.github.io/junkdrawer/stank-o-meter.html');
  await expect(page.locator('meta[name="twitter:title"]')).not.toHaveAttribute('content', '');

  const favicon = await page.getAttribute('link[rel="icon"]', 'href');
  expect(favicon.startsWith('data:image/svg+xml,')).toBe(true);
  expect(favicon).not.toContain(' ');
  expect(decodeURIComponent(favicon.split(',')[1])).toContain('<svg');
});

test('the 404 page is branded, no-index and loads no analytics', async () => {
  const html = fs.readFileSync(path.resolve(ROOT, '404.html'), 'utf8');
  expect(html).toContain('name="robots" content="noindex, follow"');
  expect(html).toContain('href="./"');
  expect(html).toContain('class="skip" href="#main"');
  expect(html).toContain('JUNKDRAWER_DEPLOY_FOOTER version="2026.12.12.1"');
  expect(html).not.toContain('analytics.aismallbizguru.com');
  expect(html).not.toContain('rel="canonical"');
});

test('key text and focus indicators meet WCAG AA contrast on their surfaces', async ({ page }) => {
  await ready(page);
  await page.click('#dashDemoBtn');
  await page.waitForTimeout(200);
  await page.click('#tab-setup');
  const pairs = [
    ['#appStatus', '#12150f'],
    ['.sq-quip', '#1b1f17'],
    ['.tile .s', '#0d1109'],
    ['.tile .k', '#0d1109'],
    ['.tag', '#101309'],
    ['.sub', '#14170f'],
    ['.motto', '#14170f'],
    ['.help', '#1b1f17'],
    ['.disclaimer', '#0f120a'],
    ['.cycle-date', '#12150f'],
    ['.banner', '#1c1408'],
    ['#keyStatusText', '#1b1f17'],
    ['.inline-note', '#191309']
  ];
  const results = await page.evaluate((pairsIn) => {
    const toRgb = (value) => {
      const raw = String(value).trim();
      const hex = raw.match(/^#([0-9a-f]{6})$/i);
      if (hex) {
        const n = parseInt(hex[1], 16);
        return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a: 1 };
      }
      const m = raw.match(/rgba?\(([^)]+)\)/);
      if (!m) return null;
      const parts = m[1].split(',').map((n) => parseFloat(n.trim()));
      return { r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 ? parts[3] : 1 };
    };
    const lum = (c) => {
      const ch = [c.r, c.g, c.b].map((v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
    };
    const ratio = (a, b) => {
      const la = lum(a), lb = lum(b);
      return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
    };
    return pairsIn.map(([selector, backdrop]) => {
      const el = document.querySelector(selector);
      if (!el) return { selector, ratio: 0, missing: true };
      const fg = toRgb(getComputedStyle(el).color);
      const bg = toRgb(backdrop);
      return { selector, ratio: ratio(fg, bg), missing: false };
    });
  }, pairs);
  for (const item of results) {
    expect(item.missing, item.selector + ' exists').toBe(false);
    expect(item.ratio, item.selector + ' contrast').toBeGreaterThanOrEqual(4.5);
  }

  const focus = await page.evaluate(() => {
    const el = document.getElementById('saveKeyBtn');
    return getComputedStyle(el).outlineColor;
  });
  expect(focus).toMatch(/rgb\(/);
});
