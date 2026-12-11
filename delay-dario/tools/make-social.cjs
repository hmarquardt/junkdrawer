/*
 * delay-dario/tools/make-social.cjs
 *
 * Rebuilds delay-dario/social.png (1200x630) with Calypso on the card: the
 * approved scene and lockup are kept, a control-room monitor carrying her
 * photograph is composited over the dark shoulder of the portrait, and the
 * "NOW WITH EQUINE INTELLIGENCE" line is added to the copy block.
 *
 *   node delay-dario/tools/make-social.cjs
 *
 * Idempotent: every pixel it writes is at a fixed position over regions it
 * owns, so re-running repaints the same card.
 */
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const BASE = path.join(ROOT, 'delay-dario', 'social.png');
const HORSE = path.join(ROOT, 'delay-dario', 'calypso-portrait.jpg');

const b64 = (file, mime) => `data:${mime};base64,${fs.readFileSync(file).toString('base64')}`;

(async function main() {
  const browser = await chromium.launch({ channel: 'chrome' });
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.setContent('<!doctype html><html><body style="margin:0"><canvas id="c" width="1200" height="630"></canvas></body></html>');

  const dataUrl = await page.evaluate(async ({ base, horse }) => {
    const load = (src) => new Promise((res, rej) => {
      const im = new Image();
      im.onload = () => res(im);
      im.onerror = rej;
      im.src = src;
    });
    const [scene, stallion] = await Promise.all([load(base), load(horse)]);
    const c = document.getElementById('c');
    const g = c.getContext('2d');

    g.drawImage(scene, 0, 0, 1200, 630);

    /* ---- the equine line, under the copy block ---- */
    const label = 'NOW WITH EQUINE INTELLIGENCE';
    g.font = '700 17px "Helvetica Neue", Arial, sans-serif';
    const tw = g.measureText(label).width;
    const cx = 66, cy = 470, h = 38, w = tw + 52;
    g.fillStyle = 'rgba(6,12,17,0.86)';
    g.fillRect(cx, cy, w, h);
    g.strokeStyle = 'rgba(99,226,255,0.55)';
    g.lineWidth = 1;
    g.strokeRect(cx + 0.5, cy + 0.5, w - 1, h - 1);
    g.fillStyle = '#ff3546';
    g.fillRect(cx, cy, 3, h);
    g.fillStyle = '#a5eeff';
    g.textBaseline = 'middle';
    g.fillText(label, cx + 18, cy + h / 2 + 1);

    /* ---- the monitor ---- */
    const mx = 828, my = 372, mw = 336, mh = 226;
    g.save();
    g.shadowColor = 'rgba(0,0,0,0.75)';
    g.shadowBlur = 28;
    g.shadowOffsetY = 10;
    g.fillStyle = '#05080c';
    g.fillRect(mx, my, mw, mh);
    g.restore();

    const px = mx + 10, py = my + 10, pw = mw - 20, ph = 142;
    const s = Math.max(pw / stallion.width, ph / stallion.height);
    g.drawImage(stallion, px + (pw - stallion.width * s) / 2, py + (ph - stallion.height * s) * 0.42,
      stallion.width * s, stallion.height * s);
    g.fillStyle = 'rgba(0,0,0,0.14)';
    for (let y = py; y < py + ph; y += 3) g.fillRect(px, y, pw, 1);

    g.font = '700 11px ui-monospace, Menlo, monospace';
    g.fillStyle = 'rgba(159,242,255,0.92)';
    g.textAlign = 'left';
    g.fillText('CAM 04', px + 10, py + 16);
    g.textAlign = 'right';
    g.fillText('LIVE FEED', px + pw - 10, py + 16);
    g.textAlign = 'left';

    g.fillStyle = 'rgba(4,7,10,0.96)';
    g.fillRect(mx + 10, py + ph, pw, mh - ph - 10);
    g.fillStyle = '#63e2ff';
    g.fillRect(mx + 10, py + ph, pw, 2);
    g.fillStyle = 'rgba(232,250,255,0.98)';
    g.font = '700 16px "Helvetica Neue", Arial, sans-serif';
    g.fillText('CALYPSO — CHIEF EQUINE ADVISOR', mx + 20, py + ph + 28);
    g.fillStyle = 'rgba(198,240,255,0.95)';
    g.font = '700 14px ui-monospace, Menlo, monospace';
    g.fillText('NEIGH MEANS NO.', mx + 20, py + ph + 52);

    g.fillStyle = 'rgba(255,48,68,0.95)';
    g.beginPath();
    g.arc(px + 16, py + 30, 4, 0, Math.PI * 2);
    g.fill();

    return c.toDataURL('image/png');
  }, { base: b64(BASE, 'image/png'), horse: b64(HORSE, 'image/jpeg') });

  fs.writeFileSync(BASE, Buffer.from(dataUrl.split(',')[1], 'base64'));
  console.log('wrote delay-dario/social.png (' + Math.round(fs.statSync(BASE).size / 1024) + ' KB)');
  await browser.close();
})().catch((err) => { console.error(err.message); process.exit(1); });
