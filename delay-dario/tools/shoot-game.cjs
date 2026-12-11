/*
 * delay-dario/tools/shoot-game.cjs
 *
 * Renders the real game (not a mockup) to PNG at a normal desktop viewport, so
 * the visual direction can be judged against the approved mockup. Uses the same
 * test hooks as tests/delay-dario.spec.js.
 *
 *   node delay-dario/tools/shoot-game.cjs [outDir] [WxH]
 *
 * Writes <outDir>/5-title-screen-<W>.png and <outDir>/4-gameplay-<W>.png.
 */
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const OUT = path.resolve(process.argv[2] || path.join(ROOT, 'delay-dario', 'art', 'review'));
const SIZE = process.argv[3] || '1440x900';
const [W, H] = SIZE.split('x').map(Number);

const snap = (page) => page.evaluate(() => window.__DELAY_DARIO_TEST__.snapshot());

async function throwWedge(page, wedge, band) {
  await page.evaluate(([w, b]) => {
    const t = window.__DELAY_DARIO_TEST__;
    const p = t.pointFor(w, t.bandRadiusFrac(b));
    t.throwAt(p.x, p.y);
  }, [wedge, band]);
  await page.waitForFunction(() => window.__DELAY_DARIO_TEST__.snapshot().phase !== 'flight');
}

async function throwBull(page) {
  await page.evaluate(() => {
    const t = window.__DELAY_DARIO_TEST__;
    t.throwAt(0, 0.02 * t.model.R);
  });
  await page.waitForFunction(() => window.__DELAY_DARIO_TEST__.snapshot().phase !== 'flight');
}

(async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({
    channel: 'chrome',
    args: ['--enable-unsafe-swiftshader', '--use-gl=angle']
  });
  const page = await browser.newPage({
    viewport: { width: W, height: H },
    deviceScaleFactor: 2
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

  await page.goto('file://' + path.join(ROOT, 'delay-dario.html'), { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.__DELAY_DARIO_TEST__, null, { timeout: 25000 });
  await page.waitForFunction(() => window.__DELAY_DARIO_TEST__.snapshot().hasWebGL,
    null, { timeout: 25000 });
  await page.waitForTimeout(1600);          // let the portrait texture upload

  const titleShot = path.join(OUT, '5-title-screen-' + W + '.png');
  await page.screenshot({ path: titleShot });
  console.log('wrote ' + titleShot);

  await page.click('#titleStart');
  await page.waitForFunction(() => window.__DELAY_DARIO_TEST__.snapshot().phase === 'intro');
  for (let i = 0; i < 6; i++) {
    const s = await snap(page);
    if (s.phase === 'play') break;
    if (s.phase === 'intro' || s.phase === 'between') {
      await page.click('#overlayBtn');
      await page.waitForTimeout(260);
    } else {
      await page.waitForTimeout(220);
    }
  }
  await page.waitForFunction(() => window.__DELAY_DARIO_TEST__.snapshot().phase === 'play',
    null, { timeout: 15000 });

  await page.waitForTimeout(700);           // camera settles into the aimed view
  await page.evaluate(() => window.__DELAY_DARIO_TEST__.setAim(0, 0));
  await page.waitForTimeout(420);
  const aimShot = path.join(OUT, '6-aiming-' + W + '.png');
  await page.screenshot({ path: aimShot });
  console.log('wrote ' + aimShot);

  await throwWedge(page, 0, 'treble');      // Open Weights, treble
  await throwBull(page);                    // Man of the Year
  await throwWedge(page, 4, 'double');      // Accelerationism, double
  await page.evaluate(() => window.__DELAY_DARIO_TEST__.setAim(0, 0));
  await page.waitForTimeout(1100);          // let the camera and floaters settle

  const playShot = path.join(OUT, '4-gameplay-' + W + '.png');
  await page.screenshot({ path: playShot });
  console.log('wrote ' + playShot);

  /* On phones the whole HUD sits below the board, so a viewport shot cannot
   * show Calypso's panel. A full-page capture is the only honest proof that
   * the stacked layout carries her advice without covering the target. */
  if (W <= 820) {
    const hudShot = path.join(OUT, '7-mobile-hud-' + W + '.png');
    await page.screenshot({ path: hudShot, fullPage: true });
    console.log('wrote ' + hudShot);
  }

  const s = await snap(page);
  console.log('state: phase=' + s.phase + ' influence=' + s.influence +
    ' dartsLeft=' + s.dartsLeft);
  await browser.close();
  if (errors.length) {
    console.error('page problems:\n  ' + errors.join('\n  '));
    process.exitCode = 1;
  }
})().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
