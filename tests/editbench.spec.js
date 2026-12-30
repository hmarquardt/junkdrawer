const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const vm = require('node:vm');
const https = require('node:https');
const { execFileSync } = require('node:child_process');

test.use({ channel: 'chrome' });

const REPO_ROOT = process.cwd();
const HTML_PATH = path.resolve(REPO_ROOT, 'editbench.html');
const PAGE_URL = `file://${HTML_PATH}`;
const SOCIAL_CARD_PATH = path.resolve(REPO_ROOT, 'assets/social/editbench.png');
const PARITY_PATH = path.resolve(REPO_ROOT, 'editbench/fixtures/cv_parity_reference.json');
const PARITY_OUT = path.resolve(REPO_ROOT, 'editbench/reports/phase2/browser_cv_parity_actual.json');
const EXPECTED_FLAGSHIP_HASH = '41d5118a7854070ea047bac7a389adf1847949988cf6fc97d2229d578b697b9c';

function loadEmbeddedBundle() {
  const html = fs.readFileSync(HTML_PATH, 'utf-8');
  const m = /<script type="application\/json" id="offlineDemoBundle">([\s\S]*?)<\/script>/.exec(html);
  if (!m) throw new Error('offlineDemoBundle script not found in editbench.html');
  return JSON.parse(m[1]);
}

function buildSelfContainedHtml(bundle, jobId = 'flagship_8') {
  const figs = bundle.candidates.map((c) => {
    const uri = c.data_uri || bundle.candidates.find((x) => x.asset_id === c.same_as).data_uri;
    return `<figure data-editbench-role="candidate" data-candidate-id="${c.asset_id}"><img src="${uri}" alt="Candidate ${c.asset_id}"></figure>`;
  }).join('\n');
  return `<!doctype html><html><head><meta name="editbench-expected-candidates" content="A,B,C,D,E,F,G,H"></head><body>` +
    `<p data-editbench-role="instruction">${bundle.instruction}</p>` +
    `<figure data-editbench-role="reference"><img src="${bundle.reference.data_uri}" alt="Reference"></figure>${figs}</body></html>`;
}

function buildSelfContainedMhtml(bundle) {
  const parts = [
    'MIME-Version: 1.0',
    'Content-Type: multipart/related; boundary="EDITBENCH_TEST_BOUND"',
    '',
  ];
  const htmlFigs = bundle.candidates.map((c) =>
    `<figure data-editbench-role="candidate" data-candidate-id="${c.asset_id}"><img src="cid:cand_${c.asset_id}"></figure>`
  ).join('');
  const rootHtml = `<!doctype html><html><head><meta name="editbench-expected-candidates" content="A,B,C,D,E,F,G,H"></head><body>` +
    `<p data-editbench-role="instruction">${bundle.instruction}</p>` +
    `<figure data-editbench-role="reference"><img src="cid:ref_img"></figure>${htmlFigs}</body></html>`;
  parts.push(
    '--EDITBENCH_TEST_BOUND',
    'Content-Type: text/html; charset="utf-8"',
    'Content-Transfer-Encoding: 7bit',
    '',
    rootHtml
  );
  const addDataUriPart = (cid, dataUri) => {
    const [, mime, b64] = /^data:([^;]+);base64,(.+)$/.exec(dataUri);
    parts.push(
      '--EDITBENCH_TEST_BOUND',
      `Content-Type: ${mime}`,
      'Content-Transfer-Encoding: base64',
      `Content-ID: <${cid}>`,
      '',
      b64
    );
  };
  addDataUriPart('ref_img', bundle.reference.data_uri);
  for (const c of bundle.candidates) {
    const uri = c.data_uri || bundle.candidates.find((x) => x.asset_id === c.same_as).data_uri;
    addDataUriPart(`cand_${c.asset_id}`, uri);
  }
  parts.push('--EDITBENCH_TEST_BOUND--', '');
  return parts.join('\r\n');
}

function pngDimensions(buf) {
  if (buf.length < 24 || buf.readUInt32BE(0) !== 0x89504e47) return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

async function openCleanPage(page, { blockAllExternal = true, url = PAGE_URL } = {}) {
  const errors = [];
  const externalRequests = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console.error: ${m.text()}`);
  });
  if (blockAllExternal) {
    await page.route(/^https?:\/\//, (route) => {
      externalRequests.push(route.request().url());
      return route.abort();
    });
  }
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(120);
  return { errors, externalRequests };
}

test('WPS metadata, inline SVG favicon, 1200x630 social card, CFLab analytics guard, UTM, and default model', async ({ page }) => {
  const html = fs.readFileSync(HTML_PATH, 'utf-8');
  const manifest = JSON.parse(fs.readFileSync(path.resolve(REPO_ROOT, 'junk-drawer.json'), 'utf-8'));

  // Version sync with junk-drawer.json
  const entry = manifest.pages['editbench.html'];
  expect(entry).toBeTruthy();
  expect(entry.version).toMatch(/^\d{4}\.\d{2}\.\d{2}\.\d+$/);
  expect(html).toContain(`JUNKDRAWER_DEPLOY_FOOTER version="${entry.version}"`);
  expect(html).toContain(`data-deploy-version="${entry.version}"`);

  // Inline SVG favicon (WPS-01)
  const favMatch = /<link\s+rel="icon"\s+type="image\/svg\+xml"\s+href="(data:image\/svg\+xml,[^"]+)"/i.exec(html);
  expect(favMatch).toBeTruthy();
  const decodedSvg = decodeURIComponent(favMatch[1].slice('data:image/svg+xml,'.length));
  expect(decodedSvg.length).toBeLessThanOrEqual(1024);
  expect(decodedSvg).toContain('xmlns="http://www.w3.org/2000/svg"');
  expect(decodedSvg).toContain('viewBox="0 0 32 32"');
  expect(decodedSvg).not.toMatch(/<(script|image|filter|font|foreignObject)|href=|@import|\bon[a-z]+=/i);

  // Real 1200x630 raster social preview card (WPS-05)
  const cardBuf = fs.readFileSync(SOCIAL_CARD_PATH);
  expect(pngDimensions(cardBuf)).toEqual({ width: 1200, height: 630 });

  // CFLab analytics hardened guard (WPS-03)
  const analytics = /<script data-site="([^"]+)">([\s\S]*?)<\/script>/.exec(html);
  expect(analytics).toBeTruthy();
  expect(analytics[1]).toBe('as_i5CfW5DyIwS3Zd0prGvRkF');
  function runGuard(location, navigator = {}, window = {}) {
    const loaded = [];
    const doc = {
      currentScript: { dataset: { site: analytics[1] } },
      createElement: () => ({ setAttribute(k, v) { this[k] = v; } }),
      head: { appendChild: (s) => loaded.push(s) },
    };
    vm.runInNewContext(analytics[2], { location, navigator, window, document: doc });
    return loaded;
  }
  const prod = { protocol: 'https:', hostname: 'hmarquardt.github.io', pathname: '/junkdrawer/editbench.html' };
  const prodLoaded = runGuard(prod);
  expect(prodLoaded.length).toBe(1);
  expect(prodLoaded[0]['data-site']).toBe('as_i5CfW5DyIwS3Zd0prGvRkF');
  expect(prodLoaded[0].src).toBe('https://analytics.aismallbizguru.com/script.js');
  expect(prodLoaded[0].defer).toBe(true);
  expect(runGuard({ ...prod, hostname: 'localhost' }).length).toBe(0);
  expect(runGuard({ ...prod, protocol: 'file:' }).length).toBe(0);
  expect(runGuard({ ...prod, pathname: '/other/page.html' }).length).toBe(0);
  expect(runGuard(prod, { doNotTrack: '1' }).length).toBe(0);
  expect(runGuard(prod, { globalPrivacyControl: true }).length).toBe(0);
  expect(runGuard(prod, {}, { doNotTrack: '1' }).length).toBe(0);

  // Load with full UTM query params (WPS-04) and inspect live DOM metadata (WPS-06..10, 12..15)
  const utmUrl = `${PAGE_URL}?utm_source=test&utm_medium=social&utm_campaign=launch&utm_content=card&utm_term=demo`;
  const { errors, externalRequests } = await openCleanPage(page, { url: utmUrl });
  expect(externalRequests).toEqual([]);

  const meta = await page.evaluate(() => {
    const q = (sel) => document.querySelector(sel)?.getAttribute('content') || '';
    const canonical = document.querySelector('link[rel="canonical"]')?.getAttribute('href') || '';
    return {
      title: document.title,
      description: q('meta[name="description"]'),
      themeColor: q('meta[name="theme-color"]'),
      colorScheme: q('meta[name="color-scheme"]'),
      canonical,
      ogType: q('meta[property="og:type"]'),
      ogSite: q('meta[property="og:site_name"]'),
      ogTitle: q('meta[property="og:title"]'),
      ogDesc: q('meta[property="og:description"]'),
      ogUrl: q('meta[property="og:url"]'),
      ogImg: q('meta[property="og:image"]'),
      ogW: q('meta[property="og:image:width"]'),
      ogH: q('meta[property="og:image:height"]'),
      ogAlt: q('meta[property="og:image:alt"]'),
      twCard: q('meta[name="twitter:card"]'),
      twTitle: q('meta[name="twitter:title"]'),
      twDesc: q('meta[name="twitter:description"]'),
      twImg: q('meta[name="twitter:image"]'),
      twAlt: q('meta[name="twitter:image:alt"]'),
      h1Count: document.querySelectorAll('h1').length,
      hasMain: !!document.querySelector('main#main'),
      hasSkipLink: !!document.querySelector('a.skip-link[href="#main"]'),
      defaultModel: window.__EDITBENCH_TEST__.getStateSummary().prefs.model,
    };
  });

  const expectedCanon = 'https://hmarquardt.github.io/junkdrawer/editbench.html';
  const expectedImg = 'https://hmarquardt.github.io/junkdrawer/assets/social/editbench.png';
  expect(meta.canonical).toBe(expectedCanon);
  expect(meta.ogUrl).toBe(expectedCanon);
  expect(meta.ogImg).toBe(expectedImg);
  expect(meta.twImg).toBe(expectedImg);
  expect(meta.ogType).toBe('website');
  expect(meta.ogSite).toBe("Hank's Junk Drawer");
  expect(meta.ogW).toBe('1200');
  expect(meta.ogH).toBe('630');
  expect(meta.ogAlt.length).toBeGreaterThan(10);
  expect(meta.twCard).toBe('summary_large_image');
  expect(meta.twAlt.length).toBeGreaterThan(10);
  expect(meta.description.length).toBeGreaterThanOrEqual(40);
  expect(meta.description.length).toBeLessThanOrEqual(320);
  expect(meta.themeColor).toBe('#0d1014');
  expect(meta.colorScheme).toBe('dark');
  expect(meta.h1Count).toBe(1);
  expect(meta.hasMain).toBe(true);
  expect(meta.hasSkipLink).toBe(true);
  expect(meta.defaultModel).toBe('openai/gpt-5.6-luna');
  expect(errors).toEqual([]);
});

test('offline demo loads, runs CV worker, preserves ties, detects watermark, and exports cleanly', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { errors, externalRequests } = await openCleanPage(page);

  await page.click('#btnLoadDemo');
  await page.waitForFunction(() => window.__EDITBENCH_TEST__.getStateSummary().hasReport === true, undefined, { timeout: 20000 });

  const sum = await page.evaluate(() => window.__EDITBENCH_TEST__.getStateSummary());
  const report = await page.evaluate(() => window.__EDITBENCH_TEST__.getReport());

  expect(sum.manifestHash).toBe(EXPECTED_FLAGSHIP_HASH);
  expect(sum.duplicateGroups).toEqual([['A', 'C']]);
  expect(sum.unchangedIds).toEqual(['F']);
  expect(sum.rankingStatus).toBe('suppressed_insufficient_coverage');
  expect(externalRequests).toEqual([]);

  const byId = Object.fromEntries(report.candidate_evaluations.map((e) => [e.candidate_id, e]));
  expect(byId.F.cv_metrics.perceptual.pixel_exact_unchanged).toBe(true);
  expect(byId.G.assessments.content_flags.flags).toContain('visible_watermark');
  expect(byId.H.cv_metrics.quality.cand_blockiness).toBeGreaterThan(byId.A.cv_metrics.quality.cand_blockiness + 0.5);

  await expect(page.locator('#importDropZone')).toBeHidden();
  await expect(page.locator('#stageWrap')).toBeVisible();
  await page.evaluate(() => window.__EDITBENCH_TEST__.selectCandidateForTest('G'));
  await page.evaluate(() => window.__EDITBENCH_TEST__.selectCandidateForTest('E'));
  await page.click('#modeSlider');
  await expect(page.locator('#sbsGrid')).toBeHidden();
  await expect(page.locator('#sliderStage')).toBeVisible();
  await page.check('#ovHeat');
  await page.focus('#sliderHandle');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  const sAfter = await page.evaluate(() => window.__EDITBENCH_TEST__.getStateSummary().sliderPct);
  expect(sAfter).toBe(40);

  await page.click('#tabBtnMatrix');
  const exportsObj = await page.evaluate(() => window.__EDITBENCH_TEST__.getExports());
  const parsedJson = JSON.parse(exportsObj.json);
  expect(parsedJson.manifest.manifest_hash).toBe(EXPECTED_FLAGSHIP_HASH);
  expect(exportsObj.csv).toContain('candidate_id,status,rank');
  expect(exportsObj.md).toContain('# EditBench Evaluation Report:');

  expect(errors).toEqual([]);
});

test('HTML and MHTML imports produce identical canonical manifest_hash', async ({ page }) => {
  const { errors, externalRequests } = await openCleanPage(page);
  const bundle = loadEmbeddedBundle();
  const htmlText = buildSelfContainedHtml(bundle);
  const mhtmlText = buildSelfContainedMhtml(bundle);

  const mHtml = await page.evaluate((t) => window.__EDITBENCH_TEST__.importHtmlStringForTest(t, 'flagship_8'), htmlText);
  const mMhtml = await page.evaluate((t) => window.__EDITBENCH_TEST__.importMhtmlStringForTest(t, 'flagship_8'), mhtmlText);

  expect(mHtml.manifest_hash).toBe(EXPECTED_FLAGSHIP_HASH);
  expect(mMhtml.manifest_hash).toBe(EXPECTED_FLAGSHIP_HASH);
  expect(mMhtml.source.ingestion_method).toBe('mhtml');
  expect(mHtml.duplicate_groups).toEqual(mMhtml.duplicate_groups);
  expect(mHtml.candidates.map((c) => [c.asset_id, c.sha256, c.status])).toEqual(
    mMhtml.candidates.map((c) => [c.asset_id, c.sha256, c.status])
  );
  expect(externalRequests).toEqual([]);
  expect(errors).toEqual([]);
});

test('manual file upload workflow detects duplicates and unchanged candidates', async ({ page }) => {
  const { errors } = await openCleanPage(page);
  const bundle = loadEmbeddedBundle();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'eb-manual-'));
  try {
    const writeUri = (name, dataUri) => {
      const b64 = dataUri.split(',')[1];
      const out = path.join(tmpDir, name);
      fs.writeFileSync(out, Buffer.from(b64, 'base64'));
      return out;
    };
    const refPath = writeUri('reference.png', bundle.reference.data_uri);
    const aUri = bundle.candidates.find((c) => c.asset_id === 'A').data_uri;
    const fUri = bundle.candidates.find((c) => c.asset_id === 'F').data_uri;
    const aPath = writeUri('A.png', aUri);
    const cPath = writeUri('C.png', aUri);
    const fPath = writeUri('F.png', fUri);

    await page.click('#btnToggleManual');
    await page.setInputFiles('#fileRefManual', refPath);
    await page.setInputFiles('#fileCandsManual', [aPath, cPath, fPath]);
    await page.fill('#instructionInput', 'Test manual upload instruction.');
    await page.waitForFunction(() => window.__EDITBENCH_TEST__.getStateSummary().candidateIds.length === 3, undefined, { timeout: 10000 });
    const sum = await page.evaluate(() => window.__EDITBENCH_TEST__.getStateSummary());
    expect(sum.candidateIds).toEqual(['A', 'C', 'F']);
    expect(sum.duplicateGroups).toEqual([['A', 'C']]);
    expect(sum.unchangedIds).toEqual(['F']);
    expect(errors).toEqual([]);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('malicious HTML and MHTML security: blocks active SVG, scripts, CSS imports, remote resources, corrupted/missing images, and path traversal', async ({ page }) => {
  const { errors, externalRequests } = await openCleanPage(page);
  const bundle = loadEmbeddedBundle();
  const pngTiny = bundle.reference.data_uri.split(',')[1];
  const truncPng = Buffer.from(pngTiny, 'base64').subarray(0, 48).toString('base64');
  const svgEvil = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="window.__svg_pwned=1"><script>window.__svg_pwned=2</script><image href="https://evil.example/leak.png" width="10" height="10"/></svg>').toString('base64');

  const evilHtml = `<!doctype html><html><head>
    <meta name="editbench-expected-candidates" content="A,B,C,D,E,F">
    <link rel="stylesheet" href="https://evil.example/s.css">
    <style>@import url("https://evil.example/imp.css"); body { background: url("https://evil.example/bg.png"); }</style>
    <script>window.__html_pwned = true;</script>
  </head><body>
    <p data-editbench-role="instruction">Security probe instruction.</p>
    <figure data-editbench-role="reference"><img src="data:image/png;base64,${pngTiny}" onerror="window.__onerror_pwned=true"></figure>
    <figure data-editbench-role="candidate" data-candidate-id="A"><img src="data:image/svg+xml;base64,${svgEvil}"></figure>
    <figure data-editbench-role="candidate" data-candidate-id="B"><img src="https://evil.example/cand.png"></figure>
    <figure data-editbench-role="candidate" data-candidate-id="C"><img src="data:image/png;base64,${truncPng}"></figure>
    <figure data-editbench-role="candidate" data-candidate-id="D"><a href="javascript:window.__jsuri_pwned=true">x</a><img src="javascript:alert(1)"></figure>
    <figure data-editbench-role="candidate" data-candidate-id="E"><img src="data:image/png;base64,${pngTiny}"></figure>
    <iframe src="https://evil.example/frame.html"></iframe>
  </body></html>`;

  const mHtml = await page.evaluate((t) => window.__EDITBENCH_TEST__.importHtmlStringForTest(t, 'evil_html'), evilHtml);
  const evilFlags = await page.evaluate(() => ({
    h: window.__html_pwned, s: window.__svg_pwned, o: window.__onerror_pwned, j: window.__jsuri_pwned,
  }));
  expect(evilFlags).toEqual({ h: undefined, s: undefined, o: undefined, j: undefined });
  expect(externalRequests).toEqual([]);
  const hCodes = new Set(mHtml.diagnostics.map((d) => d.code));
  expect(hCodes.has('STRIPPED_SCRIPT')).toBe(true);
  expect(hCodes.has('BLOCKED_ACTIVE_SVG')).toBe(true);
  expect(hCodes.has('BLOCKED_REMOTE_URL')).toBe(true);
  expect(hCodes.has('CORRUPTED_IMAGE')).toBe(true);
  expect(hCodes.has('MISSING_CANDIDATE')).toBe(true);
  const hById = Object.fromEntries(mHtml.candidates.map((c) => [c.asset_id, c.status]));
  expect(hById.A).toBe('corrupted');
  expect(hById.B).toBe('blocked_remote');
  expect(hById.C).toBe('corrupted');
  expect(hById.F).toBe('missing');

  const evilMhtml = [
    'MIME-Version: 1.0',
    'Content-Type: multipart/related; boundary="EVILBOUND"',
    '',
    '--EVILBOUND',
    'Content-Type: text/html; charset="utf-8"',
    'Content-Transfer-Encoding: 7bit',
    '',
    `<html><head><script>window.__mhtml_pwned=true;</script></head><body>` +
      `<p data-editbench-role="instruction">MHTML evil probe.</p>` +
      `<figure data-editbench-role="reference"><img src="cid:refimg" onerror="window.__mhtml_err=true"></figure>` +
      `<figure data-editbench-role="candidate" data-candidate-id="A"><img src="../../etc/passwd"></figure>` +
      `<figure data-editbench-role="candidate" data-candidate-id="B"><img src="https://evil.example/mhtml.png"></figure>` +
      `<figure data-editbench-role="candidate" data-candidate-id="C"><img src="data:image/svg+xml;base64,${svgEvil}"></figure>` +
      `</body></html>`,
    '--EVILBOUND',
    'Content-Type: image/png',
    'Content-Transfer-Encoding: base64',
    'Content-ID: <refimg>',
    '',
    pngTiny,
    '--EVILBOUND',
    'Content-Type: image/png',
    'Content-Transfer-Encoding: base64',
    'Content-Location: ../../etc/passwd',
    '',
    pngTiny,
    '--EVILBOUND--',
    '',
  ].join('\r\n');

  const mMhtml = await page.evaluate((t) => window.__EDITBENCH_TEST__.importMhtmlStringForTest(t, 'evil_mhtml'), evilMhtml);
  const mhtmlFlags = await page.evaluate(() => ({ p: window.__mhtml_pwned, e: window.__mhtml_err }));
  expect(mhtmlFlags).toEqual({ p: undefined, e: undefined });
  expect(externalRequests).toEqual([]);
  const mCodes = new Set(mMhtml.diagnostics.map((d) => d.code));
  expect(mCodes.has('STRIPPED_SCRIPT')).toBe(true);
  expect(mCodes.has('BLOCKED_ACTIVE_SVG')).toBe(true);
  expect(mCodes.has('BLOCKED_REMOTE_URL')).toBe(true);
  expect(errors).toEqual([]);
});

test('mocked OpenRouter concurrent eval, param compatibility, schema fallback, retry, cancel, budget cap, and credential safety', async ({ page }) => {
  const { errors } = await openCleanPage(page, { blockAllExternal: false });

  const TEST_KEY = 'sk-or-test-secret-do-not-persist-999';
  const allConsoleText = [];
  page.on('console', (m) => allConsoleText.push(m.text()));
  let inFlight = 0;
  let maxInFlight = 0;
  let seenBodies = [];
  let attemptCount = 0;
  let totalRequests = 0;

  await page.route('**/openrouter.ai/api/v1/chat/completions', async (route) => {
    totalRequests++;
    inFlight++;
    if (inFlight > maxInFlight) maxInFlight = inFlight;
    const reqBody = route.request().postDataJSON();
    seenBodies.push(reqBody);
    const myAttempt = ++attemptCount;

    await new Promise((r) => setTimeout(r, 40));

    if (myAttempt === 1 && reqBody.response_format?.type === 'json_schema') {
      inFlight--;
      return route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: { message: 'json_schema response_format unsupported' } }) });
    }
    if (myAttempt === 2) {
      inFlight--;
      return route.fulfill({ status: 429, contentType: 'application/json', body: JSON.stringify({ error: { message: 'rate limited' } }) });
    }

    const userText = (reqBody.messages?.[1]?.content?.[0]?.text || '');
    const m = /Evaluate candidate '([^']+)'/.exec(userText);
    const cid = m ? m[1] : 'A';
    const isUnchangedF = cid === 'F';
    const payload = {
      candidate_id: cid,
      assessments: [
        { criterion: 'visual_feature_fidelity', score: 6.5, categorical_result: null, flags: [], observable_evidence: ['obs'], judgment_rationale: ['rat'], regions: [], confidence: 'high', limitations: [] },
        { criterion: 'instruction_following', score: isUnchangedF ? 6.0 : 6.5, categorical_result: null, flags: [], observable_evidence: ['obs'], judgment_rationale: ['rat'], regions: [], confidence: 'high', limitations: [] },
        { criterion: 'image_consistency', score: 6.5, categorical_result: null, flags: [], observable_evidence: ['obs'], judgment_rationale: ['rat'], regions: [], confidence: 'high', limitations: [] },
        { criterion: 'technical_quality', score: 6.5, categorical_result: null, flags: [], observable_evidence: ['obs'], judgment_rationale: ['rat'], regions: [], confidence: 'high', limitations: [] },
        { criterion: 'naturalness', score: 6.5, categorical_result: null, flags: [], observable_evidence: ['obs'], judgment_rationale: ['rat'], regions: [], confidence: 'high', limitations: [] },
        { criterion: 'content_flags', score: null, categorical_result: 'none', flags: ['none'], observable_evidence: ['obs'], judgment_rationale: ['rat'], regions: [], confidence: 'medium', limitations: [] },
        { criterion: 'overall_effectiveness', score: cid === 'A' ? 6.8 : (cid === 'C' ? 6.2 : 5.5), categorical_result: null, flags: [], observable_evidence: ['obs'], judgment_rationale: ['rat'], regions: [], confidence: 'high', limitations: [] },
      ],
    };

    inFlight--;
    const content = myAttempt === 3 ? '{bad json' : JSON.stringify(payload);
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        choices: [{ message: { content } }],
        usage: { prompt_tokens: 800, completion_tokens: 400, completion_tokens_details: { reasoning_tokens: 120 }, cost: 0.0015 },
      }),
    });
  });

  await page.click('#btnLoadDemo');
  await page.waitForFunction(() => window.__EDITBENCH_TEST__.getStateSummary().hasReport === true, undefined, { timeout: 20000 });
  await page.click('#tabBtnConfig');
  await page.fill('#orApiKey', TEST_KEY);
  await page.fill('#cfgConcurrency', '2');
  await page.dispatchEvent('#cfgConcurrency', 'change');

  expect(totalRequests).toBe(0);
  await page.click('#btnRunAI');
  await expect(page.locator('#transmitModal')).toBeVisible();
  await page.click('#btnModalCancel');
  await expect(page.locator('#transmitModal')).toBeHidden();
  expect(totalRequests).toBe(0);

  const storageDump = await page.evaluate(async () => ({
    ls: JSON.stringify(localStorage),
    ss: JSON.stringify(sessionStorage),
    idb: window.indexedDB && indexedDB.databases ? JSON.stringify(await indexedDB.databases()) : '[]',
    hook: JSON.stringify(window.__EDITBENCH_TEST__.getStateSummary()),
  }));
  expect(storageDump.ls).not.toContain(TEST_KEY);
  expect(storageDump.ss).not.toContain(TEST_KEY);
  expect(storageDump.idb).not.toContain(TEST_KEY);
  expect(storageDump.hook).not.toContain(TEST_KEY);
  expect(allConsoleText.join('\n')).not.toContain(TEST_KEY);

  await page.click('#btnRunAI');
  await expect(page.locator('#transmitModal')).toBeVisible();
  await page.click('#btnModalConfirm');
  await page.waitForFunction(() => document.getElementById('statusText').textContent.includes('Evaluation complete'), undefined, { timeout: 20000 });
  const aiReport = await page.evaluate(() => window.__EDITBENCH_TEST__.getReport());

  expect(maxInFlight).toBeLessThanOrEqual(2);
  expect(seenBodies[0].model).toBe('openai/gpt-5.6-luna');
  expect(seenBodies[0].temperature).toBeUndefined();
  expect(seenBodies[0].reasoning).toEqual({ max_tokens: 512 });
  expect(seenBodies.some((b) => b.response_format?.type === 'json_object')).toBe(true);

  const byId = Object.fromEntries(aiReport.candidate_evaluations.map((e) => [e.candidate_id, e]));
  expect(byId.F.discrepancies.some((d) => d.code === 'CV_UNCHANGED_VS_HIGH_INSTRUCTION')).toBe(true);
  expect(byId.G.discrepancies.some((d) => d.code === 'CV_WATERMARK_VS_NONE_FLAG')).toBe(true);
  expect(byId.A.assessments.overall_effectiveness.score).toBe(byId.C.assessments.overall_effectiveness.score);
  expect(byId.A.rank).toBe(byId.C.rank);

  const ex = await page.evaluate(() => window.__EDITBENCH_TEST__.getExports());
  expect(ex.json).not.toContain(TEST_KEY);
  expect(ex.csv).not.toContain(TEST_KEY);
  expect(ex.md).not.toContain(TEST_KEY);

  await page.fill('#cfgBudgetCap', '0.01');
  await page.dispatchEvent('#cfgBudgetCap', 'change');
  await page.evaluate(() => window.__EDITBENCH_TEST__.runAIForTest());
  const statusAfterCap = await page.textContent('#statusText');
  expect(statusAfterCap).toContain('BudgetGuard');

  await page.fill('#cfgBudgetCap', '0.50');
  await page.dispatchEvent('#cfgBudgetCap', 'change');
  const reqBeforeCancel = totalRequests;
  await page.unroute('**/openrouter.ai/api/v1/chat/completions');
  let cancelReqStarted = 0;
  await page.route('**/openrouter.ai/api/v1/chat/completions', async (route) => {
    totalRequests++;
    cancelReqStarted++;
    await new Promise((r) => setTimeout(r, 1500));
    await route.abort('aborted').catch(() => {});
  });
  await page.click('#btnRunAI');
  await expect(page.locator('#btnCancelRun')).toBeVisible();
  await expect.poll(() => cancelReqStarted, { timeout: 10000 }).toBeGreaterThanOrEqual(1);
  await page.click('#btnCancelRun');
  await page.waitForFunction(() => document.getElementById('statusText').textContent.includes('Evaluation cancelled.'), undefined, { timeout: 5000 });
  const reqAfterCancel = totalRequests;
  await page.waitForTimeout(250);
  expect(totalRequests).toBe(reqAfterCancel);
  expect(reqAfterCancel - reqBeforeCancel).toBeLessThanOrEqual(2);
  expect(allConsoleText.join('\n')).not.toContain(TEST_KEY);

  await page.click('#btnClearData');
  const postClear = await page.evaluate(() => ({
    sum: window.__EDITBENCH_TEST__.getStateSummary(),
    lsLen: localStorage.length,
    keyInput: document.getElementById('orApiKey').value,
  }));
  expect(postClear.sum.apiKeyPresentInClosure).toBe(false);
  expect(postClear.sum.hasManifest).toBe(false);
  expect(postClear.lsLen).toBe(0);
  expect(postClear.keyInput).toBe('');

  const unexpectedErrors = errors.filter((e) => !e.includes('400 (Bad Request)') && !e.includes('429 (Too Many Requests)') && !e.includes('Failed to load resource: net::ERR_FAILED'));
  expect(unexpectedErrors).toEqual([]);
});

test('responsive layouts (320/390/768/1024/1440) have no horizontal overflow', async ({ page }) => {
  const { errors } = await openCleanPage(page);
  await page.click('#btnLoadDemo');
  await page.waitForFunction(() => window.__EDITBENCH_TEST__.getStateSummary().hasReport === true, undefined, { timeout: 20000 });

  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(100);
    const metrics = await page.evaluate(() => {
      const wb = document.querySelector('.workbench');
      const imgBox = document.getElementById('imgRef').getBoundingClientRect();
      return {
        docOverflow: document.documentElement.scrollWidth > window.innerWidth + 1,
        wbOverflow: wb.scrollWidth > window.innerWidth + 1,
        imgLeft: imgBox.left,
        imgRight: imgBox.right,
        winW: window.innerWidth,
      };
    });
    expect(metrics.docOverflow, `doc overflow at ${width}px`).toBe(false);
    expect(metrics.wbOverflow, `workbench overflow at ${width}px`).toBe(false);
    expect(metrics.imgLeft, `imgRef left at ${width}px`).toBeGreaterThanOrEqual(0);
    expect(metrics.imgRight, `imgRef right at ${width}px`).toBeLessThanOrEqual(metrics.winW + 1);
  }
  expect(errors).toEqual([]);
});

test('HTTPS localhost serving matches file:// manifest_hash and blocks analytics/external requests', async ({ browser }) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'eb-https-'));
  const keyFile = path.join(tmpDir, 'key.pem');
  const certFile = path.join(tmpDir, 'cert.pem');
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-keyout', keyFile, '-out', certFile, '-days', '1', '-nodes', '-subj', '/CN=127.0.0.1'], { stdio: 'ignore' });
  const htmlBytes = fs.readFileSync(HTML_PATH);
  const bundle = loadEmbeddedBundle();
  const sampleHtml = buildSelfContainedHtml(bundle);
  const sampleMhtml = buildSelfContainedMhtml(bundle);

  const server = https.createServer({ key: fs.readFileSync(keyFile), cert: fs.readFileSync(certFile) }, (req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(htmlBytes);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true });
  const page = await ctx.newPage();
  const errors = [];
  const externalRequests = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console.error: ${m.text()}`); });
  await page.route(/^https?:\/\//, (route) => {
    const u = route.request().url();
    if (u.startsWith(`https://127.0.0.1:${port}`)) return route.continue();
    externalRequests.push(u);
    return route.abort();
  });

  try {
    await page.goto(`https://127.0.0.1:${port}/editbench.html`, { waitUntil: 'domcontentloaded' });
    expect(await page.evaluate(() => window.isSecureContext)).toBe(true);
    const mHtml = await page.evaluate((t) => window.__EDITBENCH_TEST__.importHtmlStringForTest(t, 'flagship_8'), sampleHtml);
    const mMhtml = await page.evaluate((t) => window.__EDITBENCH_TEST__.importMhtmlStringForTest(t, 'flagship_8'), sampleMhtml);
    expect(mHtml.manifest_hash).toBe(EXPECTED_FLAGSHIP_HASH);
    expect(mMhtml.manifest_hash).toBe(EXPECTED_FLAGSHIP_HASH);
    const rep = await page.evaluate(() => window.__EDITBENCH_TEST__.runCVForTest());
    expect(rep.candidate_evaluations.length).toBe(8);
    expect(externalRequests).toEqual([]);
    expect(errors).toEqual([]);
  } finally {
    await ctx.close();
    server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('browser CV vs Python reference parity (runs when local editbench/ fixtures exist)', async ({ page }) => {
  test.skip(!fs.existsSync(PARITY_PATH), 'Local editbench/ parity fixtures not present in public checkout');
  const { errors } = await openCleanPage(page);
  const parityRef = JSON.parse(fs.readFileSync(PARITY_PATH, 'utf-8'));
  const actualRows = [];

  for (const pCase of parityRef.cases) {
    const refBuf = fs.readFileSync(pCase.reference.path);
    const refMime = pCase.reference.mime_type || 'image/png';
    const refUri = `data:${refMime};base64,${refBuf.toString('base64')}`;
    const figs = pCase.candidates.map((c) => {
      const b = fs.readFileSync(c.relative_path);
      const mime = c.mime_type || 'image/png';
      return `<figure data-editbench-role="candidate" data-candidate-id="${c.candidate_id}"><img src="data:${mime};base64,${b.toString('base64')}"></figure>`;
    }).join('\n');
    const html = `<html><body><p data-editbench-role="instruction">${pCase.instruction}</p><figure data-editbench-role="reference"><img src="${refUri}"></figure>${figs}</body></html>`;

    await page.evaluate((t) => window.__EDITBENCH_TEST__.importHtmlStringForTest(t, 'parity'), html);
    const rep = await page.evaluate(() => window.__EDITBENCH_TEST__.runCVForTest());
    const byId = Object.fromEntries(rep.candidate_evaluations.map((e) => [e.candidate_id, e]));

    for (const refC of pCase.candidates) {
      const jsM = byId[refC.candidate_id].cv_metrics;
      const pyM = refC.metrics;
      const rec = {
        case_id: pCase.case_id,
        candidate_id: refC.candidate_id,
        py_regime: pyM.edit_regime,
        js_regime: jsM.edit_regime,
        py_exact: pyM.pixel_exact_unchanged,
        js_exact: jsM.perceptual.pixel_exact_unchanged,
        py_ssim: pyM.ssim_global,
        js_ssim: jsM.ssim.ssim_global,
        d_ssim: +(jsM.ssim.ssim_global - pyM.ssim_global).toFixed(5),
        py_de: pyM.delta_e_mean,
        js_de: jsM.perceptual.delta_e_mean,
        d_de: +(jsM.perceptual.delta_e_mean - pyM.delta_e_mean).toFixed(4),
        py_grad: pyM.gradient_cosine_sim,
        js_grad: jsM.perceptual.gradient_cosine_sim,
        d_grad: +(jsM.perceptual.gradient_cosine_sim - pyM.gradient_cosine_sim).toFixed(5),
        py_border: pyM.border_change_fraction,
        js_border: jsM.regions.border_change_fraction,
        d_border: +(jsM.regions.border_change_fraction - pyM.border_change_fraction).toFixed(5),
        py_block: pyM.cand_blockiness,
        js_block: jsM.quality.cand_blockiness,
        d_block: +(jsM.quality.cand_blockiness - pyM.cand_blockiness).toFixed(4),
        py_wm: pyM.corner_overlay_detected,
        js_wm: jsM.watermark.corner_overlay_detected,
      };
      actualRows.push(rec);

      expect(rec.js_exact).toBe(rec.py_exact);
      expect(rec.js_regime).toBe(rec.py_regime);
      expect(rec.js_wm).toBe(rec.py_wm);
      expect(Math.abs(rec.d_ssim)).toBeLessThan(0.03);
      expect(Math.abs(rec.d_block)).toBeLessThan(0.08);
      expect(Math.abs(rec.d_border)).toBeLessThan(0.05);
      expect(Math.abs(rec.d_grad)).toBeLessThan(0.08);
    }
  }

  fs.mkdirSync(path.dirname(PARITY_OUT), { recursive: true });
  fs.writeFileSync(PARITY_OUT, JSON.stringify(actualRows, null, 2));
  expect(errors).toEqual([]);
});
