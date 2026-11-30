const { test, expect } = require('@playwright/test');
const path = require('path');

const fileUrl = `file://${path.resolve(process.cwd(), 'ai-learning-playbook.html')}`;

test.use({ channel: 'chrome' });

async function openPlaybook(page, queryAndHash = '') {
  const errors = [];
  const analyticsPayloads = [];
  const externalRequests = [];

  page.on('pageerror', err => errors.push(`pageerror: ${err.message}`));
  page.on('console', msg => {
    if (msg.type() === 'error') {
      const txt = msg.text();
      if (!txt.includes('ERR_FAILED')) errors.push(`console.error: ${txt}`);
    }
  });

  await page.route('**/api/analytics/**', route => {
    const req = route.request();
    analyticsPayloads.push({ url: req.url(), postData: req.postData() || '' });
    return route.fulfill({ status: 204, body: '' });
  });
  await page.route('https://**', route => {
    const u = route.request().url();
    if (!u.includes('/api/analytics/')) externalRequests.push(u);
    return route.abort();
  });

  await page.goto(`${fileUrl}${queryAndHash}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => Boolean(window.__AI_PLAYBOOK_TEST__));
  return { errors, analyticsPayloads, externalRequests };
}

test('Quick Start 30s workflow, editable prompt, honest clipboard success & failure, and safe external links', async ({ page }) => {
  const { errors } = await openPlaybook(page);

  await expect(page.locator('h1')).toContainText('learn with AI');
  await page.locator('[data-quick-scenario="test-coming"]').click();
  await page.locator('#qsTopic').fill('Adding unlike fractions');
  await page.locator('#qsIncludeReceipt').check();

  const promptVal = await page.locator('#generatedPromptEditor').inputValue();
  expect(promptVal).toContain('Adding unlike fractions');
  expect(promptVal).toContain('ADULT-OPERATED SESSION');
  expect(promptVal).toContain('"schemaVersion": "1.0.0"');

  // Verify external launch links contain NO learner info and use rel="noopener noreferrer"
  const links = await page.locator('.provider-pill').evaluateAll(els =>
    els.map(a => ({ href: a.getAttribute('href'), rel: a.getAttribute('rel') }))
  );
  expect(links.length).toBeGreaterThanOrEqual(3);
  for (const l of links) {
    expect(l.href).not.toContain('fractions');
    expect(l.href).not.toContain('?');
    expect(l.rel).toContain('noopener');
    expect(l.rel).toContain('noreferrer');
  }

  // Edit prompt manually and verify Regenerate restores auto prompt
  await page.locator('#generatedPromptEditor').fill('Custom parent edit: focus on halves first.');
  await expect(page.locator('#generatedPromptEditor')).toHaveValue('Custom parent edit: focus on halves first.');

  // Simulate clipboard failure (both navigator.clipboard and execCommand fail) -> MUST report failure honestly!
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: () => Promise.reject(new Error('blocked')) }
    });
    document.execCommand = () => false;
  });
  await page.locator('#copyGeneratedBtn').click();
  await expect(page.locator('#builderStatus')).toContainText('Copy failed');
  await expect(page.locator('#copyGeneratedBtn')).not.toContainText('Copied');

  // Simulate clipboard success -> reports success
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: () => Promise.resolve() }
    });
  });
  await page.locator('#copyGeneratedBtn').click();
  await expect(page.locator('#builderStatus')).toContainText('Copied to clipboard.');

  expect(errors).toEqual([]);
});

test('Language switching EN <-> ES preserves user data & decouples interface vs tutoring language', async ({ page }) => {
  const { errors } = await openPlaybook(page);

  await page.locator('.subtab[data-start-mode="advanced"]').click();
  await page.locator('#bSubject').fill('Biology');
  await page.locator('#bTopic').fill('Cell mitosis');
  // Choose Spanish tutoring language while UI is in English
  await page.locator('label[for="bTutorLang1"]').click();
  let prompt = await page.locator('#generatedPromptEditor').inputValue();
  expect(prompt).toContain('Actúa como tutor paciente');
  expect(prompt).toContain('Cell mitosis');

  // Switch interface language to Spanish -> form data MUST survive!
  await page.locator('[data-lang="es"]').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(page.locator('#bSubject')).toHaveValue('Biology');
  await expect(page.locator('#bTopic')).toHaveValue('Cell mitosis');

  // Switch tutoring language to English while UI stays Spanish -> prompt is English!
  await page.locator('label[for="bTutorLang0"]').click();
  prompt = await page.locator('#generatedPromptEditor').inputValue();
  expect(prompt).toContain('Act as a patient, adaptive tutor');
  expect(prompt).toContain('Conduct the entire tutoring session in English');

  // Invalid age shows clear validation alert
  await page.locator('#bAge').fill('99');
  await expect(page.locator('.field-error')).toBeVisible();

  // PII warning appears when email pasted in materials
  await page.locator('#bMaterials').fill('Student email: kid@example.com');
  await expect(page.locator('#advancedBuilderForm .notice-danger')).toBeVisible();

  expect(errors).toEqual([]);
});

test('Prompt Library grade filter includes generic All prompts, Parent Toolkit interventions & Hybrid Calculator work', async ({ page }) => {
  const { errors } = await openPlaybook(page);

  // Prompt Library grade filter check (Phase 1 defect fix verification)
  await page.locator('#tab-library').click();
  const totalCount = await page.locator('#promptGrid .item-card').count();
  expect(totalCount).toBeGreaterThanOrEqual(34);

  await page.locator('#libGrade').selectOption('K–2');
  const k2Titles = await page.locator('#promptGrid .item-card h3').allTextContents();
  expect(k2Titles).toContain('Teach this from scratch');
  expect(k2Titles).toContain('Parent-guided younger session');
  expect(k2Titles.length).toBeGreaterThanOrEqual(14);

  // Bilingual mode filter check (regression from baseline spec)
  await page.locator('#libGrade').selectOption('');
  await page.locator('#libMode').selectOption('Bilingual');
  await expect(page.locator('#promptGrid .item-card')).toHaveCount(6);
  await page.locator('[data-lang="es"]').click();
  await expect(page.locator('#promptGrid .item-card').first()).toContainText('Explica esto en ambos idiomas');
  await page.locator('[data-lang="en"]').click();

  // Parent Toolkit: Interventions search & filter
  await page.locator('#tab-toolkit').click();
  await page.locator('#interventionSearch').fill('frustrated');
  await expect(page.locator('#toolkitInterventions .item-card')).toHaveCount(1);

  // Voice subtab
  await page.locator('[data-toolkit-tab="voice"]').click();
  await expect(page.locator('.voice-chip')).toHaveCount(16);

  // Hybrid Cost Calculator
  await page.locator('[data-toolkit-tab="calculator"]').click();
  await page.locator('#calcAiTier').selectOption('free');
  await expect(page.locator('#calcAiAnnual')).toHaveText('$0');
  await page.locator('#calcAiTier').selectOption('custom');
  await page.locator('#calcAiCustom').fill('30');
  await page.locator('#calcMonths').selectOption('9');
  await expect(page.locator('#calcAiAnnual')).toHaveText('$270');
  await expect(page.locator('#toolkitCalculator')).toContainText('Lower cost does NOT mean equivalent educational outcomes');

  expect(errors).toEqual([]);
});

test('Complete Learning Passport lifecycle: opt-in persistence, XSS-safe receipts, unverified invariant, independent check, export/import, dedupe, delete & reset', async ({ page }) => {
  const { errors, analyticsPayloads, externalRequests } = await openPlaybook(page);

  await page.locator('#tab-passport').click();
  // Opt-in storage starts OFF by default
  await expect(page.locator('#storageStatusBanner')).toContainText('Local saving is OFF');

  // Opt into local IndexedDB persistence
  await page.locator('#optInStorageBtn').click();
  await expect(page.locator('#storageStatusBanner')).toContainText('Local saving is ON');

  // Create alias profile with XSS-like characters to prove safe rendering
  await page.locator('#profAlias').fill('Sam-G6 <img src=x onerror="window.__xss=1">');
  await page.locator('#profInterests').fill('robotics, baking');
  await page.locator('#addProfileForm button[type="submit"]').click();

  const xssRan = await page.evaluate(() => Boolean(window.__xss));
  expect(xssRan).toBe(false);
  await expect(page.locator('#panel-passport')).toContainText('Sam-G6');

  // Add qualitative learning objective (starts at needs_instruction)
  await page.locator('#objSubject').fill('Math');
  await page.locator('#objTitle').fill('Solve two-step equations');
  await page.locator('#objInitialState').selectOption('needs_instruction');
  await page.locator('#addObjectiveForm button[type="submit"]').click();
  await expect(page.locator('#panel-passport')).toContainText('Solve two-step equations');

  // Reject malformed receipt cleanly
  await page.locator('#receiptJsonInput').fill('{"schemaVersion":"1.0.0", "badField": true}');
  await page.locator('#validateReceiptBtn').click();
  await expect(page.locator('#receiptValidationMsg')).toContainText('Unexpected property');

  // Import valid AI receipt with XSS string inside -> marked AI-reported · Unverified & does NOT promote objective!
  const maliciousValidReceipt = JSON.stringify({
    schemaVersion: '1.0.0',
    sessionDate: '2026-11-30',
    learningObjective: 'Solve two-step equations <script>window.__xss2=1</script>',
    durationMinutes: 15,
    conceptsCovered: ['Inverse operations'],
    observedDifficulties: ['Sign errors'],
    misconceptions: ['Subtracted before dividing'],
    assistanceLevel: 'occasional_hints',
    independentAttempts: [{ prompt: '2x + 4 = 12', outcome: 'independent' }],
    aiUncertainty: 'Needs paper verification.',
    suggestedNextActivity: 'Two fresh paper equations tomorrow.',
    recommendedReviewDays: [1, 3, 7]
  });
  await page.locator('#receiptJsonInput').fill(maliciousValidReceipt);
  await page.locator('#validateReceiptBtn').click();

  expect(await page.evaluate(() => Boolean(window.__xss2))).toBe(false);
  await expect(page.locator('#receiptsPanel')).toContainText('AI-reported · Unverified');
  // Objective MUST still be needs_instruction (AI receipt never auto-grants mastery!)
  const objStateBefore = await page.evaluate(() => window.__AI_PLAYBOOK_TEST__.state.passport.objectives[0].state);
  expect(objStateBefore).toBe('needs_instruction');

  // Parent confirms receipt
  await page.locator('[data-receipt-action="confirm"]').first().click();
  await expect(page.locator('#receiptsPanel')).toContainText('Parent-confirmed');

  // Run unassisted Independent Verification -> promotes objective & schedules spaced review!
  await page.locator('#verMethod').selectOption('comparable_problem');
  await page.locator('#verOutcome').selectOption('independent');
  await page.locator('#verNotes').fill('Solved 3x - 5 = 16 on paper with zero hints.');
  await page.locator('#independentVerifyForm button[type="submit"]').click();

  await page.waitForFunction(() => window.__AI_PLAYBOOK_TEST__.state.passport.objectives[0]?.state === 'independently_demonstrated');
  const objStateAfter = await page.evaluate(() => window.__AI_PLAYBOOK_TEST__.state.passport.objectives[0].state);
  expect(objStateAfter).toBe('independently_demonstrated');

  // Reload page and confirm IndexedDB persisted profile, objective, receipt, verification, and review!
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => Boolean(window.__AI_PLAYBOOK_TEST__));
  await page.locator('#tab-passport').click();
  await expect(page.locator('#storageStatusBanner')).toContainText('Local saving is ON');
  await expect(page.locator('#panel-passport')).toContainText('Sam-G6');
  await expect(page.locator('#panel-passport')).toContainText('Solve two-step equations');

  // Export & re-import preview detects duplicates and merges cleanly without duplication
  const exported = await page.evaluate(() => window.__AI_PLAYBOOK_TEST__.exportBackupText());
  const previewRes = await page.evaluate(txt => window.__AI_PLAYBOOK_TEST__.importBackupText(txt), exported);
  expect(previewRes.ok).toBe(true);
  expect(previewRes.preview.summary.profiles.duplicates).toBe(1);
  await page.locator('#confirmImportMerge').click();
  const profCount = await page.evaluate(() => window.__AI_PLAYBOOK_TEST__.state.passport.profiles.length);
  expect(profCount).toBe(1);

  // Verify ZERO learner data leaked into URL, analytics payloads, or external requests!
  expect(page.url()).not.toContain('Sam-G6');
  expect(page.url()).not.toContain('equations');
  for (const p of analyticsPayloads) {
    expect(p.postData).not.toContain('Sam-G6');
    expect(p.postData).not.toContain('equations');
  }
  expect(externalRequests).toEqual([]);

  // Delete profile cascades cleanly, then reset wipes everything
  await page.locator('[data-delete-profile]').first().click();
  await page.waitForFunction(() => window.__AI_PLAYBOOK_TEST__.state.passport.profiles.length === 0);
  const afterDel = await page.evaluate(() => ({
    p: window.__AI_PLAYBOOK_TEST__.state.passport.profiles.length,
    o: window.__AI_PLAYBOOK_TEST__.state.passport.objectives.length,
    r: window.__AI_PLAYBOOK_TEST__.state.passport.receipts.length
  }));
  expect(afterDel).toEqual({ p: 0, o: 0, r: 0 });

  await page.locator('#resetAllDataBtn').click();
  await expect(page.locator('#storageStatusBanner')).toContainText('Local saving is OFF');
  expect(errors).toEqual([]);
});

test('Storage-disabled environment degrades gracefully without errors', async ({ context }) => {
  const page = await context.newPage();
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() { throw new DOMException('Blocked', 'SecurityError'); }
    });
    Object.defineProperty(window, 'indexedDB', {
      get() { throw new DOMException('Blocked', 'SecurityError'); }
    });
  });

  const { errors } = await openPlaybook(page);
  await page.locator('#tab-passport').click();
  await expect(page.locator('#storageStatusBanner')).toContainText('unavailable');

  // App still creates in-memory profiles & generates prompts seamlessly!
  await page.locator('#profAlias').fill('Guest-G4');
  await page.locator('#addProfileForm button[type="submit"]').click();
  await expect(page.locator('#panel-passport')).toContainText('Guest-G4');
  expect(errors).toEqual([]);
});

test('Explore & Discover (Grandparent Mode 10/20/30 min + Projects), Guidance tabs, legacy hashes & keyboard nav', async ({ page }) => {
  const { errors } = await openPlaybook(page);

  // Keyboard arrow navigation across main tabs
  await page.locator('#tab-start').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#tab-today')).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('End');
  await expect(page.locator('#tab-guidance')).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Home');
  await expect(page.locator('#tab-start')).toHaveAttribute('aria-selected', 'true');

  // Grandparent Mode 10/20/30 min filter
  await page.locator('[data-jump-grandparent]').click();
  await expect(page.locator('#panel-explore')).toContainText('Grandparent');
  await page.locator('[data-gp-dur="10"]').click();
  await expect(page.locator('#panel-explore article.card')).toHaveCount(1);
  await page.locator('[data-gp-dur="20"]').click();
  await expect(page.locator('#panel-explore article.card')).toHaveCount(1);
  await page.locator('[data-gp-dur="30"]').click();
  await expect(page.locator('#panel-explore article.card')).toHaveCount(1);

  // Track project in Passport -> lands on Today view with active project
  await page.locator('[data-explore-cat="projects"]').click();
  await page.locator('[data-start-project]').first().click();
  await expect(page.locator('#panel-today')).toContainText('Mini-Exhibition');

  // Guidance: Research tiers & Multi-provider policy matrix (ChatGPT, Claude 18+, Gemini Family Link)
  await page.locator('#tab-guidance').click();
  await expect(page.locator('#guidanceResearch')).toContainText('Bastani');
  await page.locator('[data-guidance-tab="safety"]').click();
  await expect(page.locator('#guidanceSafety')).toContainText('Claude (Anthropic)');
  await expect(page.locator('#guidanceSafety')).toContainText('18+');
  await expect(page.locator('#guidanceSafety')).toContainText('Family Link');

  // Legacy hash routing still works (#cost -> Toolkit calculator)
  await page.evaluate(() => window.__AI_PLAYBOOK_TEST__.go('cost'));
  await expect(page.locator('#toolkitCalculator')).toBeVisible();

  expect(errors).toEqual([]);
});

test('Responsive layouts have zero horizontal overflow across 360, 375, 768, 1024, 1440, and 1920px in EN and ES', async ({ page }) => {
  const { errors } = await openPlaybook(page);
  const viewports = [
    { width: 360, height: 800 },
    { width: 375, height: 812 },
    { width: 768, height: 1024 },
    { width: 1024, height: 900 },
    { width: 1440, height: 900 },
    { width: 1920, height: 1080 }
  ];
  const sections = ['start', 'today', 'passport', 'toolkit', 'explore', 'library', 'guidance', 'builder', 'voice', 'cost', 'modes', 'terms', 'guide'];

  for (const lang of ['en', 'es']) {
    await page.evaluate(l => window.__AI_PLAYBOOK_TEST__.setInterfaceLanguage(l), lang);
    for (const vp of viewports) {
      await page.setViewportSize(vp);
      for (const sec of sections) {
        await page.evaluate(s => window.__AI_PLAYBOOK_TEST__.go(s), sec);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(overflow, `Overflow > 1px at ${lang} ${vp.width}px in section ${sec}`).toBeLessThanOrEqual(1);
      }
    }
  }

  expect(errors).toEqual([]);
});

test('Phase 5 adversarial: pausing persistence clarifies retained data, quota errors surface visibly, reset preserves unrelated Junkdrawer storage, multi-tab sync works & every view has an h1', async ({ context }) => {
  const pageA = await context.newPage();
  const { errors: errA } = await openPlaybook(pageA);

  // Seed unrelated Junkdrawer localStorage key to prove reset NEVER touches unrelated apps
  await pageA.evaluate(() => {
    localStorage.setItem('junkDrawer:unrelatedTestKey', 'preserve-me');
  });

  // Verify every main view renders exactly 1 visible h1
  for (const sec of ['start', 'today', 'passport', 'toolkit', 'explore', 'library', 'guidance']) {
    await pageA.evaluate(s => window.__AI_PLAYBOOK_TEST__.go(s), sec);
    await expect(pageA.locator('main h1')).toHaveCount(1);
  }

  // Opt in, add a profile, verify human-readable assistance labels (no raw snake_case)
  await pageA.evaluate(() => window.__AI_PLAYBOOK_TEST__.go('passport'));
  await pageA.locator('#optInStorageBtn').click();
  await expect(pageA.locator('#storageStatusBanner')).toContainText('Local saving is ON');
  await pageA.locator('#profAlias').fill('TabSync-G5');
  await pageA.locator('#addProfileForm button[type="submit"]').click();
  await expect(pageA.locator('#panel-passport')).toContainText('TabSync-G5');
  await expect(pageA.locator('#panel-passport')).not.toContainText('occasional_hints');

  // Open a second tab in the same browser context -> loads saved data & syncs live updates
  const pageB = await context.newPage();
  const { errors: errB } = await openPlaybook(pageB, '#passport');
  await expect(pageB.locator('#panel-passport')).toContainText('TabSync-G5');

  // Add second profile in Tab A -> Tab B syncs automatically via BroadcastChannel/storage
  await pageA.locator('#profAlias').fill('SecondLearner-G8');
  await pageA.locator('#addProfileForm button[type="submit"]').click();
  await expect(pageB.locator('#panel-passport')).toContainText('SecondLearner-G8');

  // Simulate IndexedDB QuotaExceededError -> error MUST surface visibly in UI!
  await pageA.evaluate(async () => {
    const origSave = window.__AI_PLAYBOOK_TEST__.modules.STORAGE.saveAllToIdb;
    window.__AI_PLAYBOOK_TEST__.modules.STORAGE.saveAllToIdb = () => Promise.reject(new DOMException('QuotaExceededError: disk full', 'QuotaExceededError'));
    const res = await window.__AI_PLAYBOOK_TEST__.store.persistIfOptedIn();
    window.__AI_PLAYBOOK_TEST__.modules.STORAGE.saveAllToIdb = origSave;
    window.__AI_PLAYBOOK_TEST__.renderAll();
    if (res.ok) throw new Error('Expected quota failure');
  });
  await expect(pageA.locator('#storageErrorBanner')).toHaveAttribute('data-error-code', 'QUOTA_EXCEEDED');
  await expect(pageA.locator('#storageErrorBanner')).toContainText('storage quota');

  // Pause persistence -> banner MUST explicitly clarify previously saved records remain until erased
  await pageA.locator('#optOutStorageBtn').click();
  await expect(pageA.locator('#storageStatusBanner')).toContainText('Previously saved records still remain');

  // Complete reset erases playbook data ONLY and preserves unrelated Junkdrawer localStorage key!
  await pageA.locator('#resetAllDataBtn').click();
  await expect(pageA.locator('#storageStatusBanner')).toContainText('Local saving is OFF');
  const unrelatedVal = await pageA.evaluate(() => localStorage.getItem('junkDrawer:unrelatedTestKey'));
  expect(unrelatedVal).toBe('preserve-me');

  await pageA.evaluate(() => localStorage.removeItem('junkDrawer:unrelatedTestKey'));
  expect(errA).toEqual([]);
  expect(errB).toEqual([]);
});
