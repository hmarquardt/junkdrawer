/*
 * tools/make-stank-social.cjs
 *
 * Renders the committed 1200 x 630 social preview for stank-o-meter.html.
 * The artwork is drawn with Canvas 2D in a real browser so the card matches
 * the instrument: riveted steel, hazard rails, an analog Stank Quotient gauge
 * and the NBOGS seal.
 *
 *   node tools/make-stank-social.cjs
 *
 * Output: stank-o-meter-social.png (deterministic; re-running repaints the
 * same pixels).
 */
const { chromium } = require('playwright');
const { launchManagedPlaywright } = require('../tests/helpers/managed-playwright.cjs');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'stank-o-meter-social.png');
const READING = 78;

(async function main() {
  const managed = await launchManagedPlaywright(chromium, {
    launchOptions: { channel: 'chrome' },
    tag: 'stank-social',
    timeoutSeconds: 120,
  });
  const browser = managed.browser;
  try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.setContent('<!doctype html><html><body style="margin:0;background:#0a0b08"><canvas id="c" width="1200" height="630"></canvas></body></html>');

  const dataUrl = await page.evaluate(async (reading) => {
    const canvas = document.getElementById('c');
    const ctx = canvas.getContext('2d');
    const W = 1200, H = 630;

    function stripes(y, h) {
      ctx.save();
      ctx.beginPath(); ctx.rect(0, y, W, h); ctx.clip();
      ctx.fillStyle = '#171a12'; ctx.fillRect(0, y, W, h);
      ctx.fillStyle = '#f6c22b';
      for (let x = -70; x < W + 70; x += 58) {
        ctx.beginPath();
        ctx.moveTo(x, y); ctx.lineTo(x + 29, y); ctx.lineTo(x + 2, y + h); ctx.lineTo(x - 27, y + h);
        ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }

    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#242b1e'); bg.addColorStop(0.5, '#161a12'); bg.addColorStop(1, '#0a0b08');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

    // hazard rails
    stripes(0, 26);
    stripes(H - 26, 26);

    // plate frame
    ctx.strokeStyle = '#3a4237'; ctx.lineWidth = 2;
    ctx.strokeRect(30, 44, W - 60, H - 88);
    ctx.strokeStyle = 'rgba(246,194,43,0.18)'; ctx.lineWidth = 1;
    ctx.strokeRect(38, 52, W - 76, H - 104);

    // rivets
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    [[52, 66], [W - 52, 66], [52, H - 66], [W - 52, H - 66]].forEach(([x, y]) => {
      ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.beginPath(); ctx.arc(x + 1, y + 1, 3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
    });

    // NBOGS seal
    function seal(cx, cy, r) {
      ctx.save(); ctx.translate(cx, cy);
      ctx.fillStyle = '#f6c22b';
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#14170f'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(0, 0, r - 2, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, r - 11, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#14170f';
      ctx.beginPath(); ctx.arc(0, 0, r - 22, 0, Math.PI * 2); ctx.fill();
      // trash can glyph
      ctx.fillStyle = '#f6c22b';
      ctx.fillRect(-10, -12, 20, 27);
      ctx.fillRect(-14, -17, 28, 5);
      ctx.fillStyle = '#14170f';
      ctx.fillRect(-4, -6, 3.4, 17);
      ctx.fillRect(1.6, -6, 3.4, 17);
      // stink lines
      ctx.strokeStyle = '#d0542c'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-8, -26); ctx.quadraticCurveTo(-3, -31, 2, -26); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(5, -30); ctx.quadraticCurveTo(10, -35, 15, -30); ctx.stroke();
      // ring text
      ctx.fillStyle = '#14170f';
      ctx.font = '700 9px Helvetica, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('NBOGS', 0, -(r - 25));
      ctx.fillText('STATION 07', 0, r - 18);
      ctx.restore();
    }
    seal(104, 130, 50);

    // wordmark block
    ctx.textAlign = 'left';
    ctx.fillStyle = '#f6c22b';
    ctx.font = '700 15px "Courier New", ui-monospace, monospace';
    ctx.fillText('NATIONAL BUREAU OF OLFACTORY GARBAGE SCIENCE', 178, 106);
    ctx.fillStyle = '#bcc4b2';
    ctx.font = '700 13px "Courier New", ui-monospace, monospace';
    ctx.fillText('FIELD STATION 07 · WE TAKE YOUR GARBAGE SERIOUSLY', 178, 128);

    ctx.fillStyle = '#f7f1de';
    ctx.font = '800 62px "Helvetica Neue", Helvetica, Arial, sans-serif';
    ctx.fillText('THE STANK-O-METER', 176, 192);

    ctx.fillStyle = '#f6c22b';
    ctx.font = '700 20px "Courier New", ui-monospace, monospace';
    ctx.fillText('FROM FRAGRANCE TO BIOLOGICAL WARFARE', 178, 222);

    // gauge
    const cx = 306, cy = 424, rOut = 150, rIn = 118;
    const bands = [
      [0, 16, '#8bbf5a'], [16, 31, '#c9c94d'], [31, 51, '#f0b52e'],
      [51, 71, '#e6822a'], [71, 86, '#d0482a'], [86, 100, '#c11f1a']
    ];
    const rad = (sq) => ((-120 + 240 * sq / 100) - 90) * Math.PI / 180;
    bands.forEach(([a, b, color]) => {
      ctx.beginPath();
      ctx.arc(cx, cy, rOut, rad(a), rad(b), false);
      ctx.arc(cx, cy, rIn, rad(b), rad(a), true);
      ctx.closePath();
      ctx.fillStyle = color; ctx.fill();
    });

    // tick marks and labels
    for (let v = 0; v <= 100; v += 5) {
      const major = v % 20 === 0;
      const angle = ((-120 + 240 * v / 100) - 90) * Math.PI / 180;
      const inner = rIn - 6;
      const outer = rIn - (major ? 20 : 13);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
      ctx.lineTo(cx + Math.cos(angle) * outer, cy + Math.sin(angle) * outer);
      ctx.strokeStyle = major ? '#f1ead6' : '#8d9880';
      ctx.lineWidth = major ? 2 : 1;
      ctx.stroke();
      if (major) {
        ctx.fillStyle = '#d7dcc9';
        ctx.font = '700 12px "Courier New", ui-monospace, monospace';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(String(v), cx + Math.cos(angle) * (rIn - 34), cy + Math.sin(angle) * (rIn - 34) + 1);
      }
    }
    ctx.textBaseline = 'alphabetic';

    // needle
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((-120 + 240 * reading / 100) * Math.PI / 180);
    ctx.beginPath();
    ctx.moveTo(0, -rIn + 8); ctx.lineTo(6.5, 12); ctx.lineTo(-6.5, 12); ctx.closePath();
    ctx.fillStyle = '#f6c22b'; ctx.fill();
    ctx.strokeStyle = '#191506'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#2b3128';
    ctx.beginPath(); ctx.arc(cx, cy, 15, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#f6c22b'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, cy, 15, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#f6c22b';
    ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#9aa593';
    ctx.font = '700 11px "Courier New", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('RELATIVE ODOR POTENTIAL', cx, cy + 62);

    // readout block
    ctx.textAlign = 'left';
    ctx.fillStyle = '#9aa593';
    ctx.font = '700 16px "Courier New", ui-monospace, monospace';
    ctx.fillText('COLLECTION-DAY READING', 560, 300);
    ctx.fillStyle = '#f6c22b';
    ctx.font = '800 168px "Courier New", ui-monospace, monospace';
    ctx.fillText(String(reading), 552, 452);
    ctx.fillStyle = '#9aa593';
    ctx.font = '700 20px "Courier New", ui-monospace, monospace';
    ctx.fillText('/ 100 STANK QUOTIENT', 560, 484);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 38px "Helvetica Neue", Helvetica, Arial, sans-serif';
    ctx.fillText('ADVANCED STANK', 560, 534);
    ctx.fillStyle = '#d7dcc9';
    ctx.font = '600 20px "Helvetica Neue", Helvetica, Arial, sans-serif';
    ctx.fillText('Predict the stink before it hits the dump.', 562, 566);

    // footer
    ctx.fillStyle = '#bcc4b2';
    ctx.font = '600 15px "Courier New", ui-monospace, monospace';
    ctx.fillText('hmarquardt.github.io/junkdrawer/stank-o-meter.html', 64, 596);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#9aa593';
    ctx.font = '600 13px "Helvetica Neue", Helvetica, Arial, sans-serif';
    ctx.fillText('Entertainment heuristic · not a scientific odor measurement', 1136, 596);

    return canvas.toDataURL('image/png');
  }, READING);

  fs.writeFileSync(OUT, Buffer.from(dataUrl.split(',')[1], 'base64'));
  const kb = Math.round(fs.statSync(OUT).size / 1024);
  console.log('wrote ' + path.relative(ROOT, OUT) + ' (' + kb + ' KB, 1200x630)');
  } finally {
    await managed.close();
  }
})().catch((err) => { console.error(err); process.exitCode = 1; });
