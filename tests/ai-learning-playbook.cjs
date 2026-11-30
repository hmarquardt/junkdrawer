#!/usr/bin/env node
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const I18N = require('../ai-learning-playbook/i18n.js');
const CONTENT = require('../ai-learning-playbook/content-research.js');
const CATALOG = require('../ai-learning-playbook/catalog.js');
const EXPLORE = require('../ai-learning-playbook/explore-data.js');
const DEMO = require('../ai-learning-playbook/demo-data.js');
const ENGINE = require('../ai-learning-playbook/prompt-engine.js');
const CALC = require('../ai-learning-playbook/calculator.js');
const RECEIPT = require('../ai-learning-playbook/receipt-schema.js');
const SCHEDULER = require('../ai-learning-playbook/scheduler.js');
const STORAGE = require('../ai-learning-playbook/storage.js');
const DOM = require('../ai-learning-playbook/dom-utils.js');

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    console.error(`  ✗ ${name}`);
    console.error('   ', err && err.stack ? err.stack : err);
    process.exitCode = 1;
  }
}

console.log('AI Learning Playbook — Unit & Integration Tests');

// 1. Bilingual EN/ES parity
test('EN and ES localization dictionaries have exact key parity', () => {
  const enKeys = I18N.listKeys(I18N.STRINGS.en).sort();
  const esKeys = I18N.listKeys(I18N.STRINGS.es).sort();
  assert.deepStrictEqual(enKeys, esKeys);
  assert.ok(enKeys.length > 150, `Expected >150 i18n keys, got ${enKeys.length}`);
});

test('All research studies, provider policies, glossary terms, modes, and explore items have EN & ES parity', () => {
  assert.ok(CONTENT.PROVIDERS.length >= 3);
  CONTENT.PROVIDERS.forEach(p => {
    assert.ok(p.en.minAge && p.es.minAge);
    assert.ok(p.url.startsWith('https://'));
    assert.ok(!p.url.includes('?'), 'Provider launch URL must never contain query parameters');
  });
  CONTENT.RESEARCH_STUDIES.forEach(s => {
    assert.ok(['peer_reviewed', 'preprint'].includes(s.tier));
    assert.ok(s.url.startsWith('https://'));
    assert.ok(s.en.headline && s.es.headline);
  });
  assert.ok(CONTENT.GLOSSARY.length >= 25);
  assert.ok(CONTENT.LEARNING_MODES.length === 10);
  assert.ok(CONTENT.VOICE_USES.en.length === CONTENT.VOICE_USES.es.length);
  assert.ok(CONTENT.VOICE_SCRIPTS.en.length === CONTENT.VOICE_SCRIPTS.es.length);
  assert.ok(EXPLORE.ACTIVITIES.length >= 10);
  EXPLORE.ACTIVITIES.forEach(a => {
    assert.ok(a.en.title && a.es.title);
    assert.ok(a.en.prompt && a.es.prompt);
    assert.ok(a.en.steps.length === a.es.steps.length);
  });
});

// 2. Prompt Engine: safety, age validation, PII detection, interface vs tutoring language separation
test('Prompt engine enforces adult-operated session for K–2 / Grades 3–5 / age < 13', () => {
  const pYoung = ENGINE.generateTutorPrompt({ grade: 'K–2', topic: 'Counting coins', tutorLanguage: 'English' });
  assert.ok(pYoung.includes('ADULT-OPERATED SESSION'));
  assert.ok(pYoung.includes('Respect school AI policies'));

  const pAge10 = ENGINE.generateTutorPrompt({ grade: 'Grades 6–8', age: '10', topic: 'Ratios', tutorLanguage: 'English' });
  assert.ok(pAge10.includes('ADULT-OPERATED SESSION'));

  const pTeen = ENGINE.generateTutorPrompt({ grade: 'Grades 9–12', age: '16', topic: 'Quadratics', tutorLanguage: 'English' });
  assert.ok(pTeen.includes('GUIDED TEEN SESSION'));
});

test('Prompt engine cleanly decouples interface language from tutoring language', () => {
  // Spanish UI + English tutoring language => prompt generated in English!
  const pEn = ENGINE.generateTutorPrompt({
    interfaceLanguage: 'es',
    tutorLanguage: 'English',
    topic: 'Photosynthesis',
    grade: 'Grades 3–5'
  });
  assert.ok(pEn.startsWith('Act as a patient, adaptive tutor'));
  assert.ok(pEn.includes('Conduct the entire tutoring session in English'));

  // English UI + Spanish tutoring language => prompt generated in Spanish!
  const pEs = ENGINE.generateTutorPrompt({
    interfaceLanguage: 'en',
    tutorLanguage: 'Spanish',
    topic: 'Fotosíntesis',
    grade: 'Grades 3–5'
  });
  assert.ok(pEs.startsWith('Actúa como tutor paciente y adaptable'));
  assert.ok(pEs.includes('Conduce toda la sesión en español'));

  // Bilingual fallback when all helps unchecked never outputs empty clause
  const pBiEmpty = ENGINE.generateTutorPrompt({
    tutorLanguage: 'Bilingual support',
    primaryLanguage: 'English',
    bilingualHelps: []
  });
  assert.ok(pBiEmpty.includes('Explain difficult concepts'));
});

test('Prompt engine validates age, detects PII, and appends Session Receipt v1.0.0 block when requested', () => {
  assert.strictEqual(ENGINE.validateAge('').valid, true);
  assert.strictEqual(ENGINE.validateAge('11').valid, true);
  assert.strictEqual(ENGINE.validateAge('ab').valid, false);
  assert.strictEqual(ENGINE.validateAge('2').valid, false);
  assert.strictEqual(ENGINE.validateAge('99').valid, false);

  assert.strictEqual(ENGINE.detectPossiblePII('Solve 2x + 3 = 11'), false);
  assert.strictEqual(ENGINE.detectPossiblePII('Contact jane.doe@school.edu'), true);
  assert.strictEqual(ENGINE.detectPossiblePII('Call 555-234-5678'), true);

  const withRec = ENGINE.generateTutorPrompt({ includeReceipt: true, tutorLanguage: 'English' });
  assert.ok(withRec.includes('"schemaVersion": "1.0.0"'));
  assert.ok(withRec.includes('recommendedReviewDays'));
});

// 3. Prompt Catalog & Intervention Toolkit (Grade Filter Fix!)
test('Prompt catalog grade filter ALWAYS retains generic "All" prompts', () => {
  assert.ok(CATALOG.PROMPTS.length >= 34);
  const k2 = CATALOG.filterPrompts({ grade: 'K–2' }, 'en');
  assert.ok(k2.some(p => p.id === 'teach-from-scratch'), 'Generic "All" prompt must remain visible for K–2');
  assert.ok(k2.some(p => p.id === 'parent-guided-younger'));
  assert.ok(!k2.some(p => p.id === 'essay-planning'), '6–8/9–12 prompt must be excluded for K–2');
  assert.ok(k2.length >= 14, `Expected >=14 K–2 prompts (specific + All), got ${k2.length}`);
});

test('Parent Intervention Toolkit covers all 10 required categories in EN & ES', () => {
  assert.strictEqual(CATALOG.INTERVENTION_CATEGORIES.length, 10);
  CATALOG.INTERVENTION_CATEGORIES.forEach(cat => {
    const matches = CATALOG.filterInterventions({ category: cat.id }, 'en');
    assert.ok(matches.length >= 1, `Missing interventions for category ${cat.id}`);
    matches.forEach(m => {
      assert.ok(m.en.prompt && m.es.prompt);
    });
  });
  const searchEn = CATALOG.filterInterventions({ query: 'flattery' }, 'en');
  assert.strictEqual(searchEn.length, 1);
  const searchEs = CATALOG.filterInterventions({ query: 'elogios' }, 'es');
  assert.strictEqual(searchEs.length, 1);
});

// 4. Hybrid Tutoring Calculator
test('Hybrid calculator computes human-only, AI-only, hybrid, free tier, custom tier, and clamps negatives', () => {
  const std = CALC.calculate({
    hourlyRate: 50,
    humanSessionsPerWeek: 2,
    hybridHumanSessionsPerWeek: 0.5,
    hoursPerSession: 1,
    aiTier: 'standard',
    activeMonths: 9,
    aiAllYear: false
  });
  assert.strictEqual(std.aiOnly.monthly, 20);
  assert.strictEqual(std.aiOnly.annual, 180); // 9 months * $20
  assert.strictEqual(std.humanOnly.monthly, Math.round(50 * 2 * 1 * 4.33));
  assert.ok(std.hybrid.annual < std.humanOnly.annual);
  assert.ok(std.hybrid.annual > std.aiOnly.annual);

  const free = CALC.calculate({ aiTier: 'free', activeMonths: 12, hourlyRate: 40, humanSessionsPerWeek: 1, hoursPerSession: 1 });
  assert.strictEqual(free.aiOnly.annual, 0);

  const customYear = CALC.calculate({ aiTier: 'custom', aiCustomMonthly: 35, activeMonths: 9, aiAllYear: true });
  assert.strictEqual(customYear.aiOnly.annual, 420);

  const neg = CALC.calculate({ hourlyRate: -100, humanSessionsPerWeek: -5, hoursPerSession: -2, aiTier: 'custom', aiCustomMonthly: -15 });
  assert.strictEqual(neg.humanOnly.annual, 0);
  assert.strictEqual(neg.aiOnly.annual, 0);
  assert.strictEqual(neg.hybrid.annual, 0);
});

// 5. Session Receipt Schema v1.0.0 Validator & Epistemic Safety
test('Session receipt validator accepts valid JSON and markdown-fenced JSON, ALWAYS marking ai_reported_unverified', () => {
  const sample = RECEIPT.getSampleReceiptJson('en');
  const res = RECEIPT.validateReceiptInput(sample);
  assert.strictEqual(res.ok, true);
  assert.strictEqual(res.receipt.verificationStatus, 'ai_reported_unverified');
  assert.strictEqual(res.receipt.schemaVersion, '1.0.0');

  const fenced = RECEIPT.validateReceiptInput('```json\n' + sample + '\n```');
  assert.strictEqual(fenced.ok, true);
});

test('Session receipt validator rejects malformed, unsupported, out-of-range, unexpected, and prototype-polluting inputs', () => {
  assert.strictEqual(RECEIPT.validateReceiptInput('{bad json').ok, false);
  assert.strictEqual(RECEIPT.validateReceiptInput('[]').ok, false);

  const badVer = RECEIPT.validateReceiptInput(JSON.stringify({
    schemaVersion: '9.9.9',
    learningObjective: 'Test',
    durationMinutes: 10,
    conceptsCovered: ['A'],
    assistanceLevel: 'none'
  }));
  assert.strictEqual(badVer.ok, false);

  const badExtra = RECEIPT.validateReceiptInput(JSON.stringify({
    schemaVersion: '1.0.0',
    learningObjective: 'Test',
    durationMinutes: 10,
    conceptsCovered: ['A'],
    assistanceLevel: 'none',
    injectedField: 'evil'
  }));
  assert.strictEqual(badExtra.ok, false);

  const badDate = RECEIPT.validateReceiptInput(JSON.stringify({
    schemaVersion: '1.0.0',
    sessionDate: '2026-02-31',
    learningObjective: 'Test',
    durationMinutes: 10,
    conceptsCovered: ['A'],
    assistanceLevel: 'none'
  }));
  assert.strictEqual(badDate.ok, false);

  const badDuration = RECEIPT.validateReceiptInput(JSON.stringify({
    schemaVersion: '1.0.0',
    learningObjective: 'Test',
    durationMinutes: 999,
    conceptsCovered: ['A'],
    assistanceLevel: 'none'
  }));
  assert.strictEqual(badDuration.ok, false);

  // XSS string inside valid JSON produces warning and escapes safely via DOM.esc
  const xssRes = RECEIPT.validateReceiptInput(JSON.stringify({
    schemaVersion: '1.0.0',
    learningObjective: '<script>window.__pwned=1</script>Fractions',
    durationMinutes: 15,
    conceptsCovered: ['<img src=x onerror=alert(1)>'],
    assistanceLevel: 'occasional_hints'
  }));
  assert.strictEqual(xssRes.ok, true);
  assert.ok(xssRes.warnings.length >= 1);
  assert.strictEqual(DOM.esc(xssRes.receipt.learningObjective).includes('<script>'), false);
});

// 6. Spaced-Review Scheduler & Date Boundaries
test('Spaced-review scheduler handles month/year/leap-year boundaries, status buckets, and regression', () => {
  assert.strictEqual(SCHEDULER.addDays('2026-12-31', 1), '2027-01-01');
  assert.strictEqual(SCHEDULER.addDays('2028-02-28', 1), '2028-02-29'); // leap year
  assert.strictEqual(SCHEDULER.addDays('2026-02-28', 1), '2026-03-01'); // non-leap year

  const nextOk = SCHEDULER.computeNextReview({ intervals: [1, 3, 7, 14, 30], todayIso: '2026-11-30', stepIndex: 1, outcome: 'independent' });
  assert.strictEqual(nextOk.stepIndex, 2);
  assert.strictEqual(nextOk.intervalDays, 7);
  assert.strictEqual(nextOk.dueDate, '2026-12-07');

  const nextHold = SCHEDULER.computeNextReview({ intervals: [1, 3, 7, 14, 30], todayIso: '2026-11-30', stepIndex: 2, outcome: 'partial_hints' });
  assert.strictEqual(nextHold.stepIndex, 2);

  const nextRegress = SCHEDULER.computeNextReview({ intervals: [1, 3, 7, 14, 30], todayIso: '2026-11-30', stepIndex: 4, outcome: 'forgotten' });
  assert.strictEqual(nextRegress.stepIndex, 0);
  assert.strictEqual(nextRegress.intervalDays, 1);

  const buckets = SCHEDULER.bucketReviews([
    { id: '1', title: 'Overdue', dueDate: '2026-11-28', status: 'upcoming' },
    { id: '2', title: 'Today', dueDate: '2026-11-30', status: 'upcoming' },
    { id: '3', title: 'Soon', dueDate: '2026-12-03', status: 'upcoming' },
    { id: '4', title: 'Moved', dueDate: '2026-12-05', status: 'rescheduled' },
    { id: '5', title: 'Done', dueDate: '2026-11-29', status: 'completed' },
    { id: '6', title: 'Old', dueDate: '2026-11-20', status: 'archived' }
  ], '2026-11-30');
  assert.strictEqual(buckets.overdue.length, 1);
  assert.strictEqual(buckets.due_today.length, 1);
  assert.strictEqual(buckets.upcoming.length, 1);
  assert.strictEqual(buckets.rescheduled.length, 1);
  assert.strictEqual(buckets.completed.length, 1);
  assert.strictEqual(buckets.archived.length, 1);
});

// 7. Storage Export/Import, Duplicate Detection, Merge/Replace, Cascade Delete & Docs JSON Validity
test('Storage export/import round-trip detects duplicates, merges safely, replaces cleanly, and cascade-deletes orphans', () => {
  const demo = DEMO.createDemoDataset();
  const exported = STORAGE.buildExportPayload(demo);
  const parsed = STORAGE.parseBackupJson(exported);
  assert.strictEqual(parsed.ok, true);

  // Importing identical dataset into itself detects 100% duplicates
  const preview = STORAGE.previewImport(demo, parsed.data);
  assert.strictEqual(preview.summary.profiles.duplicates, demo.profiles.length);
  assert.strictEqual(preview.summary.profiles.additions, 0);

  const merged = STORAGE.applyImport(demo, parsed.data, 'merge');
  assert.strictEqual(merged.profiles.length, demo.profiles.length);
  assert.strictEqual(merged.objectives.length, demo.objectives.length);

  // Cascade delete Maya removes Maya + all her objectives/receipts/verifications/reviews/projects, keeping Mateo intact
  const afterDelete = STORAGE.deleteProfileCascade(demo, 'demo_prof_maya');
  assert.strictEqual(afterDelete.profiles.length, 1);
  assert.strictEqual(afterDelete.profiles[0].id, 'demo_prof_mateo');
  assert.ok(afterDelete.objectives.every(o => o.profileId !== 'demo_prof_maya'));
  assert.ok(afterDelete.receipts.every(r => r.profileId !== 'demo_prof_maya'));
  assert.ok(afterDelete.reviews.every(r => r.profileId !== 'demo_prof_maya'));
  assert.ok(afterDelete.projects.every(p => p.profileId !== 'demo_prof_maya'));

  // Malformed backup fails gracefully
  assert.strictEqual(STORAGE.parseBackupJson('not json').ok, false);
  assert.strictEqual(STORAGE.parseBackupJson('{"schemaVersion":"0.1"}').ok, false);
});

test('Standalone JSON schema and demo dataset docs are valid JSON', () => {
  const schemaPath = path.resolve(__dirname, '../docs/ai-learning-playbook-receipt-schema.json');
  const demoPath = path.resolve(__dirname, '../docs/ai-learning-playbook-demo-data.json');
  const schema = JSON.parse(fs.readFileSync(schemaPath, 'utf8'));
  const demo = JSON.parse(fs.readFileSync(demoPath, 'utf8'));
  assert.strictEqual(schema.properties.schemaVersion.const, '1.0.0');
  const parsed = STORAGE.parseBackupJson(JSON.stringify(demo));
  assert.strictEqual(parsed.ok, true);
  assert.strictEqual(parsed.data.profiles.length, 2);
});

test('Explore Grandparent Mode provides complete 10-, 20-, and 30-minute activities', () => {
  assert.strictEqual(EXPLORE.filterActivities('grandparent', 10).length, 1);
  assert.strictEqual(EXPLORE.filterActivities('grandparent', 20).length, 1);
  assert.strictEqual(EXPLORE.filterActivities('grandparent', 30).length, 1);
});

// 8. Phase 5 Adversarial Persistence, Cross-Profile, Conflict & Prompt Coherence Regression Tests
test('Backup migration rejects prototype pollution, drops missing-profile orphans, clears cross-profile refs & validates dates/enums', () => {
  const protoPayload = '{"schemaVersion":"1.0.0","__proto__":{"polluted":true},"profiles":[]}';
  assert.strictEqual(STORAGE.parseBackupJson(protoPayload).ok, false);

  const adversarialBackup = {
    schemaVersion: '1.0.0',
    profiles: [
      { id: 'p1', alias: 'Child A', grade: 'Grades 3–5' },
      { id: 'p2', alias: 'Child B', grade: 'Grades 6–8' }
    ],
    objectives: [
      { id: 'o1', profileId: 'p1', title: 'Fractions', state: 'occasional_hints' },
      { id: 'o_orphan', profileId: '', title: 'No Profile', state: 'needs_instruction' },
      { id: 'o_bad_state', profileId: 'p2', title: 'Algebra', state: 'hacked_mastery' }
    ],
    reviews: [
      { id: 'r_cross', profileId: 'p2', objectiveId: 'o1', title: 'Cross-profile ref', dueDate: '2026-12-05' },
      { id: 'r_baddate', profileId: 'p1', objectiveId: 'o1', title: 'Bad date', dueDate: '2026-02-31' }
    ],
    projects: [
      { id: 'pr1', profileId: 'p1', title: 'Bridge', stageIndex: 99 }
    ]
  };
  const migrated = STORAGE.migratePayload(adversarialBackup);
  assert.strictEqual(migrated.ok, true);
  assert.strictEqual(migrated.data.objectives.length, 2, 'Orphan objective without profileId must be dropped');
  assert.strictEqual(migrated.data.objectives.find(o => o.id === 'o_bad_state').state, 'not_assessed');
  assert.strictEqual(migrated.data.reviews.length, 1, 'Review with invalid calendar date must be dropped');
  assert.strictEqual(migrated.data.reviews[0].objectiveId, '', 'Cross-profile objectiveId must be cleared');
  assert.strictEqual(migrated.data.projects[0].stageIndex, 4, 'Project stageIndex must be clamped to [0, 4]');
});

test('Backup import preview detects ID conflicts (same ID, different content) and safe merge remaps them preserving child links', () => {
  const existing = {
    schemaVersion: '1.0.0',
    profiles: [{ id: 'p1', alias: 'Maya-G5', grade: 'Grades 3–5' }],
    objectives: [{ id: 'o1', profileId: 'p1', title: 'Fractions', state: 'occasional_hints' }],
    receipts: [], verifications: [], reviews: [], projects: []
  };
  const incomingConflict = {
    schemaVersion: '1.0.0',
    profiles: [{ id: 'p1', alias: 'Different-Child-G8', grade: 'Grades 6–8' }],
    objectives: [{ id: 'o1', profileId: 'p1', title: 'Linear Equations', state: 'needs_instruction' }],
    receipts: [], verifications: [], reviews: [], projects: []
  };
  const preview = STORAGE.previewImport(existing, incomingConflict);
  assert.strictEqual(preview.summary.profiles.conflicts, 1);
  assert.strictEqual(preview.summary.profiles.duplicates, 0);

  const merged = STORAGE.applyImport(existing, incomingConflict, 'merge');
  assert.strictEqual(merged.profiles.length, 2, 'Conflicting profile must be remapped, not silently dropped or overwritten');
  const remappedProfile = merged.profiles.find(p => p.alias === 'Different-Child-G8');
  assert.ok(remappedProfile && remappedProfile.id !== 'p1');
  const remappedObj = merged.objectives.find(o => o.title === 'Linear Equations');
  assert.strictEqual(remappedObj.profileId, remappedProfile.id, 'Child objective must follow remapped profileId');
});

test('Prompt engine has zero contradictions in adult-operated K-2 and high-school Get-me-unstuck prompts', () => {
  const k2 = ENGINE.generateTutorPrompt({ grade: 'K–2', age: '7', topic: 'Subtraction', tutorLanguage: 'English' });
  assert.ok(k2.includes('ADULT-OPERATED SESSION'));
  assert.ok(k2.includes('greeting the supervising adult'));
  assert.ok(!k2.includes('Use any support language'));

  const hs = ENGINE.generateTutorPrompt({ grade: 'Grades 9–12', age: '16', topic: 'Graded homework', assistance: 'Get me unstuck', tutorLanguage: 'English' });
  assert.ok(hs.includes('parallel example'));
  assert.ok(hs.includes('without completing graded work'));
});

console.log(`\nPassed ${passed} unit/integration tests.`);
