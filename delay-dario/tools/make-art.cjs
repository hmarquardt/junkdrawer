/*
 * delay-dario/tools/make-art.cjs
 *
 * Regenerates the two committed raster assets from the real Three.js scene, so
 * the social card and the title poster always depict the lounge the game
 * actually renders.
 *
 *   node delay-dario/tools/make-art.cjs
 *
 * Outputs:
 *   delay-dario/poster.jpg   1600x1000  title-screen backdrop, graded, no text
 *   delay-dario/social.png   1200x630   Open Graph / X card with the title lockup
 *
 * Requires Playwright (a dev dependency of this repo) and Google Chrome. WebGL
 * falls back to SwiftShader where there is no GPU.
 */
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const THREE_PATH = path.join(ROOT, 'andi-the-rat-slayer', 'three.min.js');
const LOUNGE_PATH = path.join(ROOT, 'delay-dario', 'lounge.js');
const OUT_DIR = path.join(ROOT, 'delay-dario');
const WIDE = { w: 1600, h: 1000 };

async function renderScene(browser) {
  const page = await browser.newPage({
    viewport: { width: WIDE.w, height: WIDE.h }, deviceScaleFactor: 1
  });
  await page.setContent(
    '<!doctype html><html><head><meta charset="utf-8"><style>' +
    'html,body{margin:0;padding:0;background:#000;overflow:hidden}canvas{display:block}' +
    '</style></head><body></body></html>'
  );
  await page.addScriptTag({ path: THREE_PATH });
  await page.addScriptTag({ path: LOUNGE_PATH });

  const shot = await page.evaluate(async (W) => {
    const T = window.THREE;
    const renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    renderer.setSize(W.w, W.h, false);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.outputColorSpace = T.SRGBColorSpace;
    document.body.appendChild(renderer.domElement);

    const api = window.DelayDarioLounge.build(T, renderer, { reducedMotion: true });
    api.resize(W.w, W.h);
    api.setView(0);

    for (let i = 0; i < 8; i++) {
      api.render(1000 + i * 16);
      await new Promise(function (r) { requestAnimationFrame(r); });
    }

    const raw = document.createElement('canvas');
    raw.width = W.w; raw.height = W.h;
    raw.getContext('2d').drawImage(renderer.domElement, 0, 0);

    // graded poster: vignette + floor falloff so the title lockup reads on top
    const post = document.createElement('canvas');
    post.width = W.w; post.height = W.h;
    const g = post.getContext('2d');
    g.drawImage(raw, 0, 0);
    const vg = g.createRadialGradient(W.w * 0.46, W.h * 0.42, W.h * 0.16, W.w * 0.5, W.h * 0.5, W.w * 0.78);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(0.62, 'rgba(6,4,3,0.34)');
    vg.addColorStop(1, 'rgba(4,3,2,0.86)');
    g.fillStyle = vg;
    g.fillRect(0, 0, W.w, W.h);
    const foot = g.createLinearGradient(0, W.h * 0.52, 0, W.h);
    foot.addColorStop(0, 'rgba(6,4,3,0)');
    foot.addColorStop(1, 'rgba(6,4,3,0.92)');
    g.fillStyle = foot;
    g.fillRect(0, W.h * 0.52, W.w, W.h * 0.48);
    g.fillStyle = 'rgba(18,24,38,0.10)';
    g.fillRect(0, 0, W.w, W.h);

    return { raw: raw.toDataURL('image/png'), poster: post.toDataURL('image/jpeg', 0.92) };
  }, WIDE);

  await page.close();
  return shot;
}

module.exports = { renderScene };

if (require.main === module) {
  const { renderSocialCard } = require('./make-art-card.cjs');
  (async () => {
    const browser = await chromium.launch({
      channel: 'chrome',
      headless: true,
      args: ['--enable-unsafe-swiftshader', '--use-gl=angle']
    });
    try {
      const out = await renderScene(browser);
      fs.writeFileSync(path.join(OUT_DIR, 'poster.jpg'),
        Buffer.from(String(out.poster).split(',')[1], 'base64'));
      console.log('wrote delay-dario/poster.jpg');
      // The Open Graph card now carries the approved portrait and award
      // branding. It is rendered from art/social-scene.html:
      //   node delay-dario/tools/make-mockup.cjs social-card social-scene.html 1200x630
      // Do not regenerate it from the scene render: that reintroduced the
      // retired procedural caricature.
      console.log('social card: render art/social-scene.html (see comment above)');
    } finally {
      await browser.close();
    }
  })();
}
