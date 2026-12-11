/*
 * delay-dario/tools/check-mockup-layout.cjs
 *
 * Layout guard for art/mockup-scene.html. Measures the rendered HUD, legend,
 * lockup and board and fails if any two of them overlap, or if the review
 * furniture never got built. Run after editing the scene:
 *
 *   node delay-dario/tools/check-mockup-layout.cjs
 */
const { chromium } = require('playwright');
const path = require('node:path');

const SCENE = path.resolve(__dirname, '..', 'art', 'mockup-scene.html');
const SELECTORS = ['.score', '.readouts', '.meter', '.feed', '.lockup',
  '.legend', '.board', '.board-reflect', '.ticker'];

(async function main() {
  const browser = await chromium.launch({ channel: 'chrome' });
  const page = await browser.newPage({
    viewport: { width: 2560, height: 1440 }, deviceScaleFactor: 1
  });
  await page.goto('file://' + SCENE, { waitUntil: 'load' });
  await page.waitForFunction('window.__READY__ === true', null, { timeout: 30000 });

  const result = await page.evaluate((selectors) => {
    const rect = (s) => {
      const el = document.querySelector(s);
      if (!el) return null;
      const b = el.getBoundingClientRect();
      return { s: s, x: Math.round(b.x), y: Math.round(b.y),
               w: Math.round(b.width), h: Math.round(b.height) };
    };
    const hit = (a, z) =>
      !(a.x + a.w <= z.x || z.x + z.w <= a.x || a.y + a.h <= z.y || z.y + z.h <= a.y);

    const rects = selectors.map(rect).filter(Boolean);
    const overlaps = [];
    for (let i = 0; i < rects.length; i++) {
      for (let j = i + 1; j < rects.length; j++) {
        if (hit(rects[i], rects[j])) {
          overlaps.push(rects[i].s + ' <> ' + rects[j].s);
        }
      }
    }
    const img = document.querySelector('.board img');
    return {
      rects: rects,
      overlaps: overlaps,
      legendRows: document.querySelectorAll('.lg-row').length,
      darts: document.querySelectorAll('svg.geo > g').length,
      imageLoaded: !!(img && img.complete && img.naturalWidth > 0),
      overflowY: document.documentElement.scrollHeight > 1440
    };
  }, SELECTORS);

  await browser.close();
  console.log(JSON.stringify(result, null, 1));

  const problems = [];
  if (result.overlaps.length) problems.push('overlapping blocks: ' + result.overlaps.join(', '));
  if (result.legendRows !== 12) problems.push('legend rows: ' + result.legendRows);
  if (result.darts < 3) problems.push('darts rendered: ' + result.darts);
  if (!result.imageLoaded) problems.push('board plate failed to load');
  if (result.overflowY) problems.push('scene overflows 1440px');

  if (problems.length) {
    console.error('\nFAIL\n  ' + problems.join('\n  '));
    process.exit(1);
  }
  console.log('\nPASS — no overlap, legend complete, board plate loaded');
})().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
