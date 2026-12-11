/*
 * delay-dario/tools/make-mockup.cjs
 *
 * Renders the gameplay mockup from art/mockup-scene.html, which composites the
 * generated environment plate and portrait with vector scoring geometry taken
 * from delay-dario/lounge.js.
 *
 *   node delay-dario/tools/make-mockup.cjs [outName]
 *
 * Output: delay-dario/art/out/<outName>.png (default mockup-gameplay), 2x DPR.
 * Requires Playwright and Google Chrome, same as make-art.cjs.
 */
const { chromium } = require('playwright');
const path = require('node:path');

const ART = path.resolve(__dirname, '..', 'art');
const OUT_DIR = path.join(ART, 'out');

function parseArgs(argv) {
  const opts = { name: 'mockup-gameplay', scene: 'mockup-scene.html', w: 2560, h: 1440 };
  argv.forEach((a) => {
    if (/^\d+x\d+$/.test(a)) {
      const p = a.split('x');
      opts.w = parseInt(p[0], 10);
      opts.h = parseInt(p[1], 10);
    } else if (a.endsWith('.html')) {
      opts.scene = a;
    } else {
      opts.name = a;
    }
  });
  return opts;
}

(async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const scene = path.join(ART, opts.scene);
  const out = path.join(OUT_DIR, opts.name + '.png');

  const browser = await chromium.launch({
    channel: 'chrome',
    args: ['--force-color-profile=srgb']
  });
  const page = await browser.newPage({
    viewport: { width: opts.w, height: opts.h },
    deviceScaleFactor: 2
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('requestfailed', (r) =>
    errors.push('requestfailed ' + r.url() + ' ' + (r.failure() || {}).errorText));

  await page.goto('file://' + scene, { waitUntil: 'load' });
  await page.waitForFunction('window.__READY__ === true', null, { timeout: 30000 });
  await page.screenshot({ path: out, type: 'png' });
  await browser.close();

  console.log('rendered ' + out + ' (' + opts.w * 2 + 'x' + opts.h * 2 + ')');
  if (errors.length) {
    console.error('scene problems:\n  ' + errors.join('\n  '));
    process.exitCode = 1;
  }
})().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
