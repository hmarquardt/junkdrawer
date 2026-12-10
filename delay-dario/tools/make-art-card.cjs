/*
 * delay-dario/tools/make-art-card.cjs
 * Builds the 1200x630 Open Graph / X card in a real browser, using the
 * environment frame captured from the game as the backdrop. Called by
 * make-art.cjs; kept separate to keep each file small.
 */
async function renderSocialCard(browser, backdropDataUrl) {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1
  });

  const sans = "system-ui,-apple-system,'Segoe UI',sans-serif";
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    *{margin:0;padding:0;box-sizing:border-box}
    body{width:1200px;height:630px;overflow:hidden;background:#0a0706;
         font-family:Georgia,'Times New Roman',serif;color:#f4ead9;position:relative}
    .bg{position:absolute;inset:0;background-image:url('${backdropDataUrl}');
        background-size:cover;background-position:center}
    .shade{position:absolute;inset:0;background:
        linear-gradient(100deg,rgba(6,4,3,.95) 0%,rgba(6,4,3,.87) 38%,rgba(6,4,3,.28) 66%,rgba(6,4,3,.55) 100%),
        radial-gradient(70% 90% at 6% 50%,rgba(0,0,0,.6),rgba(0,0,0,0) 70%)}
    .wrap{position:absolute;left:74px;top:0;bottom:0;display:flex;flex-direction:column;
          justify-content:center;width:730px}
    .kick{font-family:${sans};font-size:16px;font-weight:800;letter-spacing:.30em;
          color:#d8b878;text-transform:uppercase;margin:0 0 24px}
    h1{font-size:94px;line-height:.9;letter-spacing:-.045em;font-weight:700;margin:0}
    h1 em{display:block;font-style:normal;color:#f2d9a4}
    .sub{font-family:${sans};font-size:18px;font-weight:800;letter-spacing:.32em;
         text-transform:uppercase;color:#f4ead9;margin:24px 0 0}
    .tag{font-style:italic;font-size:26px;color:#e6d9c4;margin:20px 0 0;max-width:520px;line-height:1.35}
    .meta{position:absolute;left:74px;bottom:42px;display:flex;gap:16px;align-items:center;
          font-family:${sans};font-size:13px;font-weight:800;letter-spacing:.16em;
          text-transform:uppercase;color:#bcac95}
    .meta b{color:#d8b878}
    .dot{width:5px;height:5px;border-radius:50%;background:#5b4a37}
    .badge{position:absolute;right:64px;top:52px;border:1px solid rgba(216,184,120,.45);
           border-radius:10px;padding:13px 19px;background:rgba(10,7,6,.66);text-align:right}
    .badge strong{display:block;font-family:${sans};font-size:11px;font-weight:800;
                  letter-spacing:.2em;color:#d8b878;margin-bottom:6px}
    .badge span{font-size:14px;color:#e6d9c4;line-height:1.35}
    .board{position:absolute;right:56px;bottom:52px;width:230px;height:230px;border-radius:50%;
           border:9px solid #3a2418;box-shadow:0 18px 48px rgba(0,0,0,.72),inset 0 0 40px rgba(0,0,0,.6);
           background:conic-gradient(#2f4034 0 30deg,#71302a 30deg 60deg,#2f4034 60deg 90deg,
             #71302a 90deg 120deg,#2f4034 120deg 150deg,#71302a 150deg 180deg,
             #2f4034 180deg 210deg,#71302a 210deg 240deg,#2f4034 240deg 270deg,
             #71302a 270deg 300deg,#2f4034 300deg 330deg,#71302a 330deg 360deg)}
    .board i{position:absolute;inset:28px;border-radius:50%;border:3px solid #8b7140;
             background:radial-gradient(circle,#2f4034 0 43%,#71302a 43% 100%)}
    .board u{position:absolute;inset:0;border-radius:50%;background:
             radial-gradient(circle,rgba(255,220,170,.20) 0,rgba(0,0,0,0) 58%),
             radial-gradient(circle at 34% 30%,rgba(255,232,190,.26),rgba(0,0,0,0) 46%)}
    .board s{position:absolute;left:50%;top:50%;width:22px;height:22px;margin:-11px 0 0 -11px;
             border-radius:50%;background:#8e3a30;border:2px solid #c9a460}
  </style></head><body>
    <div class="bg"></div><div class="shade"></div>
    <div class="wrap">
      <p class="kick">Silicon Valley · Executive Lounge</p>
      <h1>DELAY<em>DARIO</em></h1>
      <p class="sub">The Accelerationist Invitational</p>
      <p class="tag">Three rounds. Fifteen darts. The future of AI is on the board.</p>
    </div>
    <div class="badge"><strong>JUNK DRAWER ARCADE</strong><span>A satirical first-person<br>3D policy darts tournament</span></div>
    <div class="meta"><b>Junk Drawer Arcade</b><i class="dot"></i><span>3 rounds</span>
      <i class="dot"></i><span>15 darts</span><i class="dot"></i><span>Free in your browser</span></div>
  </body></html>`;

  await page.setContent(html, { waitUntil: 'load' });
  await page.waitForTimeout(300);
  const buf = await page.screenshot({
    type: 'png', clip: { x: 0, y: 0, width: 1200, height: 630 }
  });
  await page.close();
  return buf;
}

module.exports = { renderSocialCard };
