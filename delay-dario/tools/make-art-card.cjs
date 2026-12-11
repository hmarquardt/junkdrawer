/*
 * delay-dario/tools/make-art-card.cjs
 *
 * Builds the 1200x630 Open Graph / X card in a real browser, compositing the
 * environment frame captured from the game. Called by make-art.cjs; kept in its
 * own file so each module stays small.
 */
async function renderSocialCard(browser, backdropDataUrl) {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1
  });

  const sans = "'Helvetica Neue',Helvetica,Arial,sans-serif";
  const mono = "ui-monospace,'SF Mono',Menlo,Consolas,monospace";

  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    *{margin:0;padding:0;box-sizing:border-box}
    body{width:1200px;height:630px;overflow:hidden;background:#04060a;
         font-family:${sans};color:#e6f2f7;position:relative}
    .bg{position:absolute;inset:0;background-image:url('${backdropDataUrl}');
        background-size:cover;background-position:58% center}
    .shade{position:absolute;inset:0;background:
        linear-gradient(96deg,rgba(3,5,8,.97) 0%,rgba(3,5,8,.92) 36%,rgba(3,5,8,.42) 68%,rgba(3,5,8,.62) 100%)}
    .scan{position:absolute;inset:0;opacity:.5;
        background:repeating-linear-gradient(0deg,rgba(0,0,0,.34) 0 1px,rgba(0,0,0,0) 1px 3px)}
    .wrap{position:absolute;left:72px;top:0;bottom:0;width:660px;
          display:flex;flex-direction:column;justify-content:center}
    .kick{font-family:${mono};font-size:14px;font-weight:700;letter-spacing:.26em;
          color:#ff3546;text-transform:uppercase;margin:0 0 22px}
    .kick i{display:inline-block;width:22px;height:1px;background:#ff3546;
            vertical-align:middle;margin-right:10px}
    h1{font-size:104px;line-height:.86;letter-spacing:-.035em;font-weight:800;
       text-transform:uppercase;margin:0}
    h1 .c{display:block;color:#63e2ff}
    h1 .r{display:block;color:#ff3546}
    .sub{font-family:${mono};font-size:16px;font-weight:700;letter-spacing:.30em;
         text-transform:uppercase;color:#e6f2f7;margin:24px 0 0}
    .tag{font-size:23px;color:#cfe1ea;margin:20px 0 0;max-width:520px;line-height:1.42;
         font-weight:500}
    .tag b{color:#ff3546;font-weight:700}
    .meta{position:absolute;left:72px;bottom:40px;display:flex;gap:14px;align-items:center;
          font-family:${mono};font-size:12px;font-weight:700;letter-spacing:.14em;
          text-transform:uppercase;color:#93a7b2}
    .meta b{color:#63e2ff}
    .dot{width:4px;height:4px;background:#3d1620}
    .badge{position:absolute;right:60px;top:44px;border:1px solid #1c2833;
           border-left:3px solid #ff3546;padding:13px 18px;background:rgba(4,7,10,.86);
           font-family:${mono}}
    .badge strong{display:block;font-size:10px;font-weight:700;letter-spacing:.22em;
                  color:#63e2ff;margin-bottom:7px}
    .badge span{font-size:11px;color:#93a7b2;line-height:1.6;letter-spacing:.04em}
    .frame{position:absolute;inset:16px;pointer-events:none}
    .frame s{position:absolute;width:18px;height:18px;border:1px solid #ff3546;opacity:.65}
    .frame s:nth-child(1){left:0;top:0;border-right:0;border-bottom:0}
    .frame s:nth-child(2){right:0;top:0;border-left:0;border-bottom:0}
    .frame s:nth-child(3){left:0;bottom:0;border-right:0;border-top:0}
    .frame s:nth-child(4){right:0;bottom:0;border-left:0;border-top:0}
  </style></head><body>
    <div class="bg"></div><div class="shade"></div><div class="scan"></div>
    <div class="frame"><s></s><s></s><s></s><s></s></div>
    <div class="wrap">
      <p class="kick"><i></i>Closed session · Boardroom 01</p>
      <h1><span class="c">DELAY</span><span class="r">DARIO</span></h1>
      <p class="sub">The Accelerationist Invitational</p>
      <p class="tag">Three rounds. Fifteen darts. The target is a policy position
        wearing a face — <b>aim at the ideology, not the man</b>.</p>
    </div>
    <div class="badge"><strong>JUNK DRAWER ARCADE</strong>
      <span>Satirical first-person 3D policy darts<br>Man of the Year // MMXXVI</span></div>
    <div class="meta"><b>Junk Drawer Arcade</b><i class="dot"></i><span>3 rounds</span>
      <i class="dot"></i><span>15 darts</span><i class="dot"></i><span>Free in your browser</span></div>
  </body></html>`;

  await page.setContent(html, { waitUntil: 'load' });
  await page.waitForTimeout(320);
  const buf = await page.screenshot({
    type: 'png', clip: { x: 0, y: 0, width: 1200, height: 630 }
  });
  await page.close();
  return buf;
}

module.exports = { renderSocialCard };
