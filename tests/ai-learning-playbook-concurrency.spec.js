const { test, expect } = require('@playwright/test');
const path = require('path');

const fileUrl = `file://${path.resolve(process.cwd(), 'ai-learning-playbook.html')}#passport`;

test.use({ channel: 'chrome' });

// Deterministic synchronization barrier: intercepts BroadcastChannel AND storage events
// so we can hold cross-tab notifications deterministically before concurrent commits execute.
async function installSyncBarrier(context) {
  await context.addInitScript(() => {
    window.__SYNC_BARRIER__ = { hold: false, queue: [] };

    const OrigBC = window.BroadcastChannel;
    if (OrigBC) {
      window.BroadcastChannel = function (name) {
        const bc = new OrigBC(name);
        let userHandler = null;
        const desc = Object.getOwnPropertyDescriptor(OrigBC.prototype, 'onmessage');
        Object.defineProperty(bc, 'onmessage', {
          set(fn) {
            userHandler = fn;
            if (desc && desc.set) {
              desc.set.call(bc, ev => {
                if (window.__SYNC_BARRIER__.hold) {
                  window.__SYNC_BARRIER__.queue.push(() => userHandler && userHandler(ev));
                } else if (userHandler) {
                  userHandler(ev);
                }
              });
            }
          },
          get() { return userHandler; }
        });
        return bc;
      };
    }

    const origAdd = window.addEventListener.bind(window);
    window.addEventListener = function (type, listener, opts) {
      if (type === 'storage' && typeof listener === 'function') {
        return origAdd(type, ev => {
          if (window.__SYNC_BARRIER__.hold) {
            window.__SYNC_BARRIER__.queue.push(() => listener(ev));
          } else {
            listener(ev);
          }
        }, opts);
      }
      return origAdd(type, listener, opts);
    };
  });
}

async function openTab(context) {
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', err => errors.push(`pageerror: ${err.message}`));
  page.on('console', msg => {
    if (msg.type() === 'error' && !msg.text().includes('ERR_FAILED')) {
      errors.push(`console.error: ${msg.text()}`);
    }
  });
  await page.route('**/api/analytics/**', r => r.fulfill({ status: 204, body: '' }));
  await page.goto(fileUrl, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => Boolean(window.__AI_PLAYBOOK_TEST__));
  return { page, errors };
}

test('Concurrent independent writes before BroadcastChannel delivery preserve BOTH records without lost updates', async ({ context }) => {
  await installSyncBarrier(context);
  const { page: tabA, errors: errA } = await openTab(context);

  // Seed Base-G5 with persistence ON
  await tabA.locator('#optInStorageBtn').click();
  await expect(tabA.locator('#storageStatusBanner')).toContainText('Local saving is ON');
  await tabA.locator('#profAlias').fill('Base-G5');
  await tabA.locator('#addProfileForm button[type="submit"]').click();
  await expect(tabA.locator('#panel-passport')).toContainText('Base-G5');

  const { page: tabB, errors: errB } = await openTab(context);
  await expect(tabB.locator('#panel-passport')).toContainText('Base-G5');

  // Hold all cross-tab sync notifications deterministically on BOTH tabs
  await tabA.evaluate(() => { window.__SYNC_BARRIER__.hold = true; });
  await tabB.evaluate(() => { window.__SYNC_BARRIER__.hold = true; });

  // Simultaneous independent creations before either tab receives BroadcastChannel!
  await tabA.locator('#profAlias').fill('ChildA-G4');
  await tabB.locator('#profAlias').fill('ChildB-G7');
  await Promise.all([
    tabA.locator('#addProfileForm button[type="submit"]').click(),
    tabB.locator('#addProfileForm button[type="submit"]').click()
  ]);

  await tabA.waitForFunction(() => window.__AI_PLAYBOOK_TEST__.state.passport.profiles.some(p => p.alias === 'ChildA-G4'));
  await tabB.waitForFunction(() => window.__AI_PLAYBOOK_TEST__.state.passport.profiles.some(p => p.alias === 'ChildB-G7'));

  // Inspect ground-truth IndexedDB directly: ALL 3 profiles MUST exist!
  const idbAliases = await tabA.evaluate(async () => {
    const res = await window.__AI_PLAYBOOK_TEST__.modules.STORAGE.loadAllFromIdb();
    return res.data.profiles.map(p => p.alias).sort();
  });
  expect(idbAliases).toEqual(['Base-G5', 'ChildA-G4', 'ChildB-G7']);

  // Export from Tab A reads consistent committed IndexedDB snapshot (includes ChildB-G7 too, no _rev fields!)
  const exportJson = await tabA.evaluate(() => window.__AI_PLAYBOOK_TEST__.exportBackupTextAsync());
  const exported = JSON.parse(exportJson);
  expect(exported.profiles.map(p => p.alias).sort()).toEqual(['Base-G5', 'ChildA-G4', 'ChildB-G7']);
  expect(exported.profiles.every(p => p._rev === undefined)).toBe(true);

  expect(errA).toEqual([]);
  expect(errB).toEqual([]);
});

test('Conflicting edits to the SAME record fail explicitly with CONFLICT and never silently overwrite', async ({ context }) => {
  await installSyncBarrier(context);
  const { page: tabA, errors: errA } = await openTab(context);

  await tabA.locator('#optInStorageBtn').click();
  await expect(tabA.locator('#storageStatusBanner')).toContainText('Local saving is ON');
  await tabA.locator('#profAlias').fill('ConflictLearner-G6');
  await tabA.locator('#addProfileForm button[type="submit"]').click();
  await tabA.locator('#objSubject').fill('Math');
  await tabA.locator('#objTitle').fill('Divide fractions');
  await tabA.locator('#objInitialState').selectOption('needs_instruction');
  await tabA.locator('#addObjectiveForm button[type="submit"]').click();
  await expect(tabA.locator('#panel-passport')).toContainText('Divide fractions');

  const { page: tabB, errors: errB } = await openTab(context);
  await expect(tabB.locator('#panel-passport')).toContainText('Divide fractions');

  // Hold cross-tab notifications so both tabs hold _rev=1 for the objective
  await tabA.evaluate(() => { window.__SYNC_BARRIER__.hold = true; });
  await tabB.evaluate(() => { window.__SYNC_BARRIER__.hold = true; });

  // Tab A commits needs_instruction -> occasional_hints (_rev 1 -> 2)
  await tabA.locator('[data-obj-state]').first().selectOption('occasional_hints');
  await tabA.waitForFunction(() => window.__AI_PLAYBOOK_TEST__.state.passport.objectives[0]?.state === 'occasional_hints');

  // Tab B (still holding stale _rev=1) attempts needs_instruction -> independently_demonstrated
  await tabB.locator('[data-obj-state]').first().selectOption('independently_demonstrated');

  // Tab B MUST reject the stale write, surface CONFLICT alert, and refresh to Tab A's committed occasional_hints!
  await expect(tabB.locator('#storageErrorBanner')).toHaveAttribute('data-error-code', 'CONFLICT');
  const idbState = await tabA.evaluate(async () => {
    const res = await window.__AI_PLAYBOOK_TEST__.modules.STORAGE.loadAllFromIdb();
    return res.data.objectives[0].state;
  });
  expect(idbState).toBe('occasional_hints');
  const tabBState = await tabB.evaluate(() => window.__AI_PLAYBOOK_TEST__.state.passport.objectives[0].state);
  expect(tabBState).toBe('occasional_hints');

  expect(errA).toEqual([]);
  expect(errB).toEqual([]);
});

test('Stale tabs cannot resurrect deleted profiles or reset data', async ({ context }) => {
  await installSyncBarrier(context);
  const { page: tabA, errors: errA } = await openTab(context);

  await tabA.locator('#optInStorageBtn').click();
  await expect(tabA.locator('#storageStatusBanner')).toContainText('Local saving is ON');
  await tabA.locator('#profAlias').fill('Doomed-G5');
  await tabA.locator('#addProfileForm button[type="submit"]').click();
  await expect(tabA.locator('#panel-passport')).toContainText('Doomed-G5');

  const { page: tabB, errors: errB } = await openTab(context);
  await expect(tabB.locator('#panel-passport')).toContainText('Doomed-G5');

  await tabA.evaluate(() => { window.__SYNC_BARRIER__.hold = true; });
  await tabB.evaluate(() => { window.__SYNC_BARRIER__.hold = true; });

  // 1. Tab A cascade-deletes Doomed-G5
  await tabA.locator('[data-delete-profile]').first().click();
  await tabA.waitForFunction(() => window.__AI_PLAYBOOK_TEST__.state.passport.profiles.length === 0);

  // Stale Tab B attempts to add an objective under deleted Doomed-G5 -> blocked (PARENT_DELETED)!
  await tabB.locator('#objSubject').fill('Science');
  await tabB.locator('#objTitle').fill('Orphan attempt');
  await tabB.locator('#addObjectiveForm button[type="submit"]').click();
  await expect(tabB.locator('#storageErrorBanner')).toHaveAttribute('data-error-code', 'PARENT_DELETED');

  // Stale Tab B creates a brand new profile Survivor-G6 -> succeeds WITHOUT resurrecting Doomed-G5!
  await tabB.locator('#profAlias').fill('Survivor-G6');
  await tabB.locator('#addProfileForm button[type="submit"]').click();
  await tabB.waitForFunction(() => window.__AI_PLAYBOOK_TEST__.state.passport.profiles.some(p => p.alias === 'Survivor-G6'));

  const afterDelIdb = await tabA.evaluate(async () => {
    const res = await window.__AI_PLAYBOOK_TEST__.modules.STORAGE.loadAllFromIdb();
    return { profiles: res.data.profiles.map(p => p.alias), objectives: res.data.objectives.length };
  });
  expect(afterDelIdb).toEqual({ profiles: ['Survivor-G6'], objectives: 0 });

  // 2. Tab A runs complete reset while Tab B still holds Survivor-G6 in memory
  await tabA.locator('#resetAllDataBtn').click();
  await expect(tabA.locator('#storageStatusBanner')).toContainText('Local saving is OFF');

  // Stale Tab B tries to create GhostAfterReset-G4 -> MUST be blocked (PERSISTENCE_PAUSED_OR_RESET), IDB stays empty!
  await tabB.locator('#profAlias').fill('GhostAfterReset-G4');
  await tabB.locator('#addProfileForm button[type="submit"]').click();
  await expect(tabB.locator('#storageErrorBanner')).toHaveAttribute('data-error-code', 'PERSISTENCE_PAUSED_OR_RESET');

  const afterResetIdb = await tabA.evaluate(async () => {
    const res = await window.__AI_PLAYBOOK_TEST__.modules.STORAGE.loadAllFromIdb();
    return res.data.profiles.length;
  });
  expect(afterResetIdb).toBe(0);

  expect(errA).toEqual([]);
  expect(errB).toEqual([]);
});

test('Paused persistence protects saved records, re-enabling merges safely, concurrent merge preserves live edits & failed transactions roll back cleanly', async ({ context }) => {
  await installSyncBarrier(context);
  const { page: tabA, errors: errA } = await openTab(context);

  // Seed SavedBeforePause-G5
  await tabA.locator('#optInStorageBtn').click();
  await expect(tabA.locator('#storageStatusBanner')).toContainText('Local saving is ON');
  await tabA.locator('#profAlias').fill('SavedBeforePause-G5');
  await tabA.locator('#addProfileForm button[type="submit"]').click();
  await expect(tabA.locator('#panel-passport')).toContainText('SavedBeforePause-G5');

  // Pause persistence -> add GuestOnly-G3 in memory -> IndexedDB MUST NOT contain GuestOnly-G3!
  await tabA.locator('#optOutStorageBtn').click();
  await expect(tabA.locator('#storageStatusBanner')).toContainText('Previously saved records still remain');
  await tabA.locator('#profAlias').fill('GuestOnly-G3');
  await tabA.locator('#addProfileForm button[type="submit"]').click();
  await expect(tabA.locator('#panel-passport')).toContainText('GuestOnly-G3');

  const idbWhilePaused = await tabA.evaluate(async () => {
    const res = await window.__AI_PLAYBOOK_TEST__.modules.STORAGE.loadAllFromIdb();
    return res.data.profiles.map(p => p.alias);
  });
  expect(idbWhilePaused).toEqual(['SavedBeforePause-G5']);

  // Reload in a fresh tab (starts paused with empty in-memory passport), then click Enable local saving -> MUST load SavedBeforePause-G5, NEVER wipe it!
  const { page: tabB, errors: errB } = await openTab(context);
  await tabB.locator('#optInStorageBtn').click();
  await expect(tabB.locator('#storageStatusBanner')).toContainText('Local saving is ON');
  await expect(tabB.locator('#panel-passport')).toContainText('SavedBeforePause-G5');

  // Concurrent backup merge while barrier held: Tab B adds LiveConcurrent-G7 while Tab A (after enabling) merges a backup containing Imported-G8
  await tabA.locator('#optInStorageBtn').click();
  await expect(tabA.locator('#storageStatusBanner')).toContainText('Local saving is ON');
  await tabA.evaluate(() => { window.__SYNC_BARRIER__.hold = true; });
  await tabB.evaluate(() => { window.__SYNC_BARRIER__.hold = true; });

  await tabB.locator('#profAlias').fill('LiveConcurrent-G7');
  await tabB.locator('#addProfileForm button[type="submit"]').click();
  await tabB.waitForFunction(() => window.__AI_PLAYBOOK_TEST__.state.passport.profiles.some(p => p.alias === 'LiveConcurrent-G7'));

  const incomingJson = JSON.stringify({
    schemaVersion: '1.0.0',
    profiles: [{ id: 'imp_p1', alias: 'Imported-G8', grade: 'Grades 6–8' }],
    objectives: [], receipts: [], verifications: [], reviews: [], projects: []
  });
  await tabA.evaluate(txt => window.__AI_PLAYBOOK_TEST__.importBackupText(txt), incomingJson);
  await tabA.locator('#confirmImportMerge').click();

  const afterMerge = await tabA.evaluate(async () => {
    const res = await window.__AI_PLAYBOOK_TEST__.modules.STORAGE.loadAllFromIdb();
    return res.data.profiles.map(p => p.alias).sort();
  });
  expect(afterMerge).toEqual(['GuestOnly-G3', 'Imported-G8', 'LiveConcurrent-G7', 'SavedBeforePause-G5']);

  // Failed transaction rollback test: inject mid-transaction QuotaExceededError during atomic replace -> previously committed 4 profiles MUST stay intact!
  const faultRes = await tabA.evaluate(async () => {
    const fakeReplacement = {
      schemaVersion: '1.0.0',
      profiles: [{ id: 'should_rollback', alias: 'RolledBack', grade: 'K–2' }],
      objectives: [], receipts: [], verifications: [], reviews: [], projects: []
    };
    return window.__AI_PLAYBOOK_TEST__.store.commitImport(fakeReplacement, 'replace', {
      injectFault: () => { throw new DOMException('Simulated quota full', 'QuotaExceededError'); }
    });
  });
  expect(faultRes.ok).toBe(false);
  expect(faultRes.code).toBe('QUOTA_EXCEEDED');

  const afterRollback = await tabA.evaluate(async () => {
    const res = await window.__AI_PLAYBOOK_TEST__.modules.STORAGE.loadAllFromIdb();
    return res.data.profiles.map(p => p.alias).sort();
  });
  expect(afterRollback).toEqual(['GuestOnly-G3', 'Imported-G8', 'LiveConcurrent-G7', 'SavedBeforePause-G5']);

  expect(errA).toEqual([]);
  expect(errB).toEqual([]);
});

test('Backward compatibility: existing v2026.11.30.2 IndexedDB records without epoch or _rev load, update, and export cleanly', async ({ context }) => {
  const { page, errors } = await openTab(context);

  // Seed legacy v2026.11.30.2 records directly into IndexedDB + localStorage prefs (no epoch, no revision, no _rev)
  await page.evaluate(async () => {
    localStorage.setItem('aip.prefs.v1', JSON.stringify({
      persistenceOptIn: true,
      interfaceLanguage: 'en',
      reviewIntervals: [1, 3, 7, 14, 30]
    }));
    await new Promise((resolve, reject) => {
      const req = indexedDB.open('ai-learning-playbook', 1);
      req.onupgradeneeded = ev => {
        const db = ev.target.result;
        ['meta', 'profiles', 'objectives', 'receipts', 'verifications', 'reviews', 'projects'].forEach(n => {
          if (!db.objectStoreNames.contains(n)) db.createObjectStore(n, { keyPath: 'id' });
        });
      };
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction(['meta', 'profiles', 'objectives'], 'readwrite');
        tx.objectStore('meta').put({ id: 'schema', schemaVersion: '1.0.0', updatedAt: '2026-11-30T18:00:00.000Z' });
        tx.objectStore('profiles').put({ id: 'legacy_p1', alias: 'LegacyMaya-G5', grade: 'Grades 3–5', tutorLanguage: 'English', primaryLanguage: 'English', interests: ['art'], instructionalNotes: '', misconceptions: [], createdAt: '2026-11-29' });
        tx.objectStore('objectives').put({ id: 'legacy_o1', profileId: 'legacy_p1', subject: 'Math', title: 'Legacy fractions', state: 'occasional_hints', notes: 'From v2026.11.30.2', updatedAt: '2026-11-29' });
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onerror = () => reject(tx.error);
      };
      req.onerror = () => reject(req.error);
    });
  });

  // Reload so boot() loads legacy v2026.11.30.2 data
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => Boolean(window.__AI_PLAYBOOK_TEST__));
  await expect(page.locator('#storageStatusBanner')).toContainText('Local saving is ON');
  await expect(page.locator('#panel-passport')).toContainText('LegacyMaya-G5');
  await expect(page.locator('#panel-passport')).toContainText('Legacy fractions');

  // Edit legacy objective state -> upgrades cleanly with _rev=1 and meta.revision=1!
  await page.locator('[data-obj-state="legacy_o1"]').selectOption('independently_demonstrated');
  await page.waitForFunction(() => window.__AI_PLAYBOOK_TEST__.state.passport.objectives[0]?.state === 'independently_demonstrated');

  const upgraded = await page.evaluate(async () => {
    const snap = await window.__AI_PLAYBOOK_TEST__.modules.STORAGE.loadAllFromIdb();
    return {
      metaRev: snap.meta.revision,
      objState: snap.data.objectives[0].state,
      objRev: snap.data.objectives[0]._rev,
      profileAlias: snap.data.profiles[0].alias
    };
  });
  expect(upgraded).toEqual({
    metaRev: 1,
    objState: 'independently_demonstrated',
    objRev: 1,
    profileAlias: 'LegacyMaya-G5'
  });

  // Clean up
  await page.locator('#resetAllDataBtn').click();
  expect(errors).toEqual([]);
});
