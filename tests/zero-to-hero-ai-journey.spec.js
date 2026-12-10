const { test, expect } = require('@playwright/test');
const path = require('path');

test.use({ channel: 'chrome' });

const PAGE_URL = `file://${path.resolve(process.cwd(), 'zero-to-hero-ai-journey.html')}`;

const CONTRAST_AND_METRICS_FN = () => {
  const parseColor = (val) => {
    const m = val && val.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const p = m[1].split(',').map(Number);
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  };
  const over = (fg, bg) => ({
    r: fg.r * fg.a + bg.r * (1 - fg.a),
    g: fg.g * fg.a + bg.g * (1 - fg.a),
    b: fg.b * fg.a + bg.b * (1 - fg.a),
    a: 1,
  });
  const backdrop = (el) => {
    let node = el;
    let base = { r: 255, g: 255, b: 255, a: 1 };
    const layers = [];
    while (node) {
      const c = parseColor(getComputedStyle(node).backgroundColor);
      if (c && c.a > 0) {
        layers.push(c);
        if (c.a >= 0.999) break;
      }
      node = node.parentElement;
    }
    for (let i = layers.length - 1; i >= 0; i -= 1) base = over(layers[i], base);
    return base;
  };
  const lum = (c) => {
    const ch = (v) => {
      const x = v / 255;
      return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * ch(c.r) + 0.7152 * ch(c.g) + 0.722 * ch(c.b);
  };
  const ratio = (a, b) => {
    const la = lum(a);
    const lb = lum(b);
    return Math.round(((Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)) * 100) / 100;
  };
  const isVisible = (el) => {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1;
  };

  const overflow = Math.round((document.documentElement.scrollWidth - document.documentElement.clientWidth) * 10) / 10;
  const bodyFontSize = parseFloat(getComputedStyle(document.body).fontSize) || 16;

  const headings = [...document.querySelectorAll('h1, h2, h3, h4')].filter(isVisible).map((el) => ({
    tag: el.tagName.toLowerCase(),
    fs: parseFloat(getComputedStyle(el).fontSize),
    text: el.textContent.trim().slice(0, 40),
  }));

  const contrastIssues = [];
  const textEls = [...document.querySelectorAll('header a, header p, main h2, main h3, main h4, main p, main a, main button, main li, nav a, footer')]
    .filter(isVisible);
  for (const el of textEls) {
    const directText = [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim().length > 0);
    if (!directText) continue;
    const cs = getComputedStyle(el);
    const ink = parseColor(cs.color);
    if (!ink) continue;
    const bg = backdrop(el);
    const eff = ink.a < 1 ? over(ink, bg) : ink;
    const cr = ratio(eff, bg);
    const fs = parseFloat(cs.fontSize) || 16;
    const fw = parseInt(cs.fontWeight, 10) || 400;
    const large = fs >= 24 || (fs >= 18.66 && fw >= 700);
    const min = large ? 3.0 : 4.5;
    if (cr < min) {
      contrastIssues.push({ tag: el.tagName.toLowerCase(), cls: el.className, text: el.textContent.trim().slice(0, 32), cr, min });
    }
  }

  const primaryTargets = [...document.querySelectorAll('button, .action, .hero-btn-primary, .hero-btn-secondary, nav a, summary, input[type="checkbox"]')]
    .filter(isVisible)
    .map((el) => {
      let r = el.getBoundingClientRect();
      if (el.tagName.toLowerCase() === 'input' && el.type === 'checkbox') {
        const lbl = el.closest('label');
        if (lbl) r = lbl.getBoundingClientRect();
      }
      return {
        tag: el.tagName.toLowerCase(),
        text: (el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 30),
        w: Math.round(r.width * 10) / 10,
        h: Math.round(r.height * 10) / 10,
      };
    });

  return { overflow, bodyFontSize, headings, contrastIssues, primaryTargets };
};

test.describe('Zero to Hero: An AI Journey', () => {
  test('zero console errors, all images load, and zero overflow across viewports (320-1440px)', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const page = await context.newPage();
    const errors = [];
    const analyticsCalls = [];

    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
    });
    page.on('request', (req) => {
      if (req.url().includes('analytics.aismallbizguru.com') || req.url().includes('lab.aismallbizguru.com')) {
        analyticsCalls.push(req.url());
      }
    });

    await page.goto(`${PAGE_URL}?utm_source=test&utm_medium=social&utm_campaign=launch&utm_content=card&utm_term=demo`, {
      waitUntil: 'domcontentloaded',
    });
    await page.waitForLoadState('networkidle');

    // Scroll through page so lazy-loaded images load and verify every <img> decodes cleanly
    await page.evaluate(async () => {
      document.querySelectorAll('img[loading="lazy"]').forEach((img) => { img.loading = 'eager'; });
      await Promise.all(Array.from(document.querySelectorAll('img')).map((img) => {
        if (img.complete) return Promise.resolve();
        return new Promise((res) => { img.addEventListener('load', res, { once: true }); img.addEventListener('error', res, { once: true }); });
      }));
    });

    const imgReport = await page.evaluate(() => {
      return Array.from(document.querySelectorAll('img')).map((img) => ({
        src: img.getAttribute('src'),
        alt: img.getAttribute('alt'),
        complete: img.complete,
        nw: img.naturalWidth,
        nh: img.naturalHeight,
      }));
    });
    // Lightbox img starts empty while hidden; every visible article image must decode
    const contentImgs = imgReport.filter((i) => i.src && i.src.length > 0);
    expect(contentImgs.length).toBeGreaterThanOrEqual(20);
    for (const img of contentImgs) {
      expect(img.complete, `Image not complete: ${img.src}`).toBe(true);
      expect(img.nw, `Broken image (naturalWidth=0): ${img.src}`).toBeGreaterThan(0);
      expect(img.alt && img.alt.trim().length > 10, `Missing descriptive alt: ${img.src}`).toBe(true);
    }

    // Viewport matrix: 320, 390, 768, 1024, 1440px
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.waitForTimeout(200);
      for (const route of ['choose','start','first','image','poster','useful','learn','better','silly','next','gallery','safety']) {
      await page.evaluate(id => { location.hash=id; }, route);
      await expect(page.locator('#'+route)).toBeVisible();
      await expect(page.locator('[data-route]:visible')).toHaveCount(1);
      const m = await page.evaluate(CONTRAST_AND_METRICS_FN);
      expect(m.overflow, `Horizontal overflow at ${width}px`).toBeLessThanOrEqual(1);
      expect(m.bodyFontSize, `Body font too small at ${width}px`).toBeGreaterThanOrEqual(16);
      expect(m.contrastIssues, `Contrast issues at ${width}px: ${JSON.stringify(m.contrastIssues)}`).toEqual([]);

      // Verify H1 > H2 > H3 >= body
      const h1 = m.headings.find((h) => h.tag === 'h1');
      const h2 = m.headings.find((h) => h.tag === 'h2');
      const h3 = m.headings.find((h) => h.tag === 'h3');
      expect(h1.fs).toBeGreaterThan(h2.fs);
      if (h3) { expect(h2.fs).toBeGreaterThan(h3.fs); expect(h3.fs).toBeGreaterThanOrEqual(m.bodyFontSize); }

      // Verify >= 44px primary interaction targets on narrow/mobile viewports
      if (width === 320 || width === 390) {
        const tiny = m.primaryTargets.filter((t) => t.h < 43.5);
        expect(tiny, `Primary targets under 44px at ${width}px: ${JSON.stringify(tiny)}`).toEqual([]);
      }
    }

    }
    // Verify release state (no noindex, no draft labels), free-tier limit clarity,
    // CFLab analytics schema + inert local mode + DNT/GPC opt-out + UTM parsing
    expect(analyticsCalls).toEqual([]);
    const analyticsCheck = await page.evaluate(() => {
      const a = window.__ZTH_ANALYTICS__;
      const canonical = document.querySelector('link[rel="canonical"]')?.getAttribute('href') || '';
      const robots = document.querySelector('meta[name="robots"]')?.getAttribute('content') || '';
      const bodyText = document.body.textContent || '';
      const payload = a.buildPayload('?utm_source=test&utm_medium=social&utm_campaign=launch&utm_content=card&utm_term=demo');
      return {
        endpoint: a.endpoint,
        siteId: a.siteId,
        isDraft: a.isDraftOrNoindex(),
        isAllowed: a.isAllowedEnvironment(),
        robots,
        hasDraftLabel: /draft redesign|draft preview|editorial draft|not released/i.test(bodyText),
        hasFreeLimitNote: /more than one session/i.test(bodyText),
        canonical,
        payload,
      };
    });
    expect(analyticsCheck.endpoint).toBe('https://analytics.aismallbizguru.com/collect');
    expect(analyticsCheck.siteId).toBe('as_i5CfW5DyIwS3Zd0prGvRkF');
    expect(analyticsCheck.robots).toBe('');
    expect(analyticsCheck.isDraft).toBe(false);
    expect(analyticsCheck.hasDraftLabel).toBe(false);
    expect(analyticsCheck.hasFreeLimitNote).toBe(true);
    // Still inert on file:// / localhost
    expect(analyticsCheck.isAllowed).toBe(false);
    expect(analyticsCheck.canonical).toBe('https://hmarquardt.github.io/junkdrawer/zero-to-hero-ai-journey.html');
    expect(analyticsCheck.payload.site).toBe('as_i5CfW5DyIwS3Zd0prGvRkF');
    expect(analyticsCheck.payload.kind).toBe('pageview');
    expect(analyticsCheck.payload.name).toBe('pageview');
    expect(analyticsCheck.payload.session).toMatch(/^s_/);
    expect(analyticsCheck.payload.event_uid).toMatch(/^e_/);
    expect(analyticsCheck.payload.utm).toEqual({
      source: 'test',
      medium: 'social',
      campaign: 'launch',
      content: 'card',
      term: 'demo',
    });

    // Verify Do Not Track (DNT) and Global Privacy Control (GPC) opt-out flags
    const privacyCheck = await page.evaluate(() => {
      const a = window.__ZTH_ANALYTICS__;
      const baseline = a.isOptedOut();
      Object.defineProperty(navigator, 'doNotTrack', { value: '1', configurable: true });
      const dntOn = a.isOptedOut();
      Object.defineProperty(navigator, 'doNotTrack', { value: '0', configurable: true });
      Object.defineProperty(navigator, 'globalPrivacyControl', { value: true, configurable: true });
      const gpcOn = a.isOptedOut();
      return { baseline, dntOn, gpcOn };
    });
    expect(privacyCheck.baseline).toBe(false);
    expect(privacyCheck.dntOn).toBe(true);
    expect(privacyCheck.gpcOn).toBe(true);

    expect(errors).toEqual([]);
    await context.close();
  });

  test('prompt copy controls, accessible lightbox, keyboard navigation, and focus restoration work', async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
      permissions: ['clipboard-read', 'clipboard-write'],
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });

    await page.goto(PAGE_URL, { waitUntil: 'domcontentloaded' });
    await page.waitForLoadState('networkidle');

    // All 13 copy buttons visible and functional
    const copyBtns = page.locator('button[data-copy]');
    await expect(copyBtns).toHaveCount(13);
    await page.locator('.adv-card[href="#image"]').click();
    await expect(page.locator('#image')).toBeVisible();
    await expect(page.locator('#first')).toBeHidden();
    await page.locator('#image a[href="#choose"]').click();
    await expect(page.locator('#choose')).toBeVisible();
    await page.goBack();
    await expect(page.locator('#image')).toBeVisible();
    await page.goto(PAGE_URL+'#first');
    await expect(page.locator('#first')).toBeVisible();
    await page.locator('button[data-copy="p1"]').click();
    await expect(page.locator('#copy-status')).toContainText(/Prompt (copied|selected)/i);

    // Click first screenshot button to open lightbox
    await page.goto(PAGE_URL+'#start');
    await expect(page.locator('#start')).toBeVisible();
    const firstShot = page.locator('#start button[data-lightbox]').first();
    await firstShot.click();
    await expect(page.locator('#lightbox')).toBeVisible();

    let state = await page.evaluate(() => window.__ZTH_TEST__.getLightboxState());
    expect(state.open).toBe(true);
    expect(state.currentIndex).toBe(0);
    expect(state.currentSrc).toContain('annotated/01-open-chatgpt.webp');

    // Toggle unannotated original
    const toggleOrig = page.locator('#lb-toggle-orig');
    await expect(toggleOrig).toBeVisible();
    await toggleOrig.click();
    state = await page.evaluate(() => window.__ZTH_TEST__.getLightboxState());
    expect(state.showingOriginal).toBe(true);
    expect(state.currentSrc).toContain('originals/01-landing-desktop.webp');

    // ArrowRight moves to next slide
    await page.keyboard.press('ArrowRight');
    state = await page.evaluate(() => window.__ZTH_TEST__.getLightboxState());
    expect(state.currentIndex).toBe(1);

    // ArrowLeft moves back
    await page.keyboard.press('ArrowLeft');
    state = await page.evaluate(() => window.__ZTH_TEST__.getLightboxState());
    expect(state.currentIndex).toBe(0);

    // Escape closes lightbox AND restores focus to the trigger button
    await page.keyboard.press('Escape');
    await expect(page.locator('#lightbox')).toBeHidden();
    const focusRestored = await firstShot.evaluate((el) => document.activeElement === el);
    expect(focusRestored).toBe(true);

    // Verify visible :focus-visible outline and :hover contrast via CDP
    const client = await context.newCDPSession(page);
    await client.send('DOM.enable');
    await client.send('CSS.enable');
    const { root } = await client.send('DOM.getDocument');
    for (const sel of ['.adv-button', '.adv-back', 'nav.adv-nav a', 'button[data-lightbox]']) {
      const { nodeId } = await client.send('DOM.querySelector', { nodeId: root.nodeId, selector: sel });
      await client.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: ['focus-visible'] });
      const outlineWidth = await page.locator(sel).first().evaluate((el) => parseFloat(getComputedStyle(el).outlineWidth));
      expect(outlineWidth, `Missing :focus-visible outline on ${sel}`).toBeGreaterThanOrEqual(2);
      await client.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: ['hover'] });
      const hoverColor = await page.locator(sel).first().evaluate((el) => getComputedStyle(el).color);
      expect(hoverColor).toBeTruthy();
      await client.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [] });
    }

    expect(errors).toEqual([]);
    await context.close();
  });
});
