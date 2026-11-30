/* AI Learning Playbook — Central Reactive State with Transactional Record-Level Concurrency Control */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(
      require('./storage.js'),
      require('./scheduler.js'),
      require('./prompt-engine.js'),
      root
    );
  } else {
    root.AIP = root.AIP || {};
    root.AIP.STATE = factory(root.AIP.STORAGE, root.AIP.SCHEDULER, root.AIP.PROMPT_ENGINE, root);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (STORAGE, SCHEDULER, ENGINE, globalObj) {
  'use strict';

  function createInitialBuilder() {
    return {
      grade: 'Grades 3–5',
      age: '',
      subject: '',
      topic: '',
      confidence: 'Okay',
      difficulty: '',
      goal: 'Learn a new concept',
      approach: 'Work with me',
      modes: ['Let AI choose/adapt'],
      tutorLanguage: 'English',
      primaryLanguage: 'English',
      supportLanguage: 'Spanish',
      bilingualHelps: ENGINE.BILINGUAL_HELPS.filter(h => h.recommended).map(h => h.value),
      duration: '15 minutes',
      intensity: 'Normal',
      materials: '',
      assistance: 'Balanced',
      supervision: 'auto',
      includeReceipt: false,
      selectedProfileId: ''
    };
  }

  function createInitialQuickStart() {
    return {
      scenarioId: 'stuck-homework',
      grade: 'Grades 3–5',
      topic: '',
      duration: '15 minutes',
      tutorLanguage: 'English',
      includeReceipt: false
    };
  }

  function createInitialCalculator() {
    return {
      hourlyRate: 40,
      humanSessionsPerWeek: 2,
      hybridHumanSessionsPerWeek: 0.5,
      hoursPerSession: 1,
      aiTier: 'standard',
      aiCustomMonthly: 20,
      activeMonths: 9,
      aiAllYear: false
    };
  }

  function createStore() {
    const tabId = `tab_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const state = {
      interfaceLanguage: 'en',
      activeSection: 'start',
      startMode: 'quick',
      toolkitTab: 'interventions',
      guidanceTab: 'research',
      exploreCategory: 'all',
      gpDuration: '',
      quickStart: createInitialQuickStart(),
      builder: createInitialBuilder(),
      promptOverride: null,
      calculator: createInitialCalculator(),
      libraryFilters: { query: '', grade: '', subject: '', goal: '', mode: '', time: '' },
      interventionFilters: { query: '', category: '' },
      storage: {
        available: true,
        localStorageOk: true,
        indexedDBOk: true,
        optIn: false,
        hasSavedSnapshot: false,
        epoch: null,
        revision: 0,
        lastError: null,
        lastErrorCode: null
      },
      reviewIntervals: SCHEDULER.DEFAULT_INTERVALS.slice(),
      passport: STORAGE.emptyDataset(),
      activeProfileId: '',
      pendingImport: null
    };

    const listeners = new Set();
    let channel = null;

    function notify(reason) {
      listeners.forEach(fn => {
        try { fn(state, reason); } catch (_) {}
      });
    }

    function subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    }

    function broadcastSync(type) {
      try {
        if (channel) channel.postMessage({ sender: tabId, type, ts: Date.now() });
      } catch (_) {}
    }

    function applyCommittedSnapshot(data, meta) {
      state.passport = data || STORAGE.emptyDataset();
      state.storage.epoch = meta ? meta.epoch : null;
      state.storage.revision = meta ? meta.revision : 0;
      state.storage.hasSavedSnapshot = (state.passport.profiles || []).length > 0;
      ensureActiveProfile();
    }

    function ensureActiveProfile() {
      if (state.activeProfileId && state.passport.profiles.some(p => p.id === state.activeProfileId)) {
        return state.activeProfileId;
      }
      state.activeProfileId = state.passport.profiles.length ? state.passport.profiles[0].id : '';
      return state.activeProfileId;
    }

    async function reloadFromIdbIfOptedIn() {
      const prefs = STORAGE.safeReadPrefs();
      // If this tab is currently paused/guest (optIn === false), do NOT silently flip it ON
      // or clobber unsaved in-memory work; only refresh saved-snapshot awareness.
      if (!state.storage.optIn) {
        const probe = await STORAGE.probeStorage();
        state.storage.hasSavedSnapshot = Boolean(probe.hasSavedRecords);
        notify('sync');
        return;
      }
      state.storage.optIn = Boolean(prefs.persistenceOptIn && state.storage.indexedDBOk);
      state.reviewIntervals = SCHEDULER.parseIntervals(prefs.reviewIntervals);
      if (!state.storage.optIn) {
        const probe = await STORAGE.probeStorage();
        state.storage.hasSavedSnapshot = Boolean(probe.hasSavedRecords);
        notify('sync');
        return;
      }
      try {
        const loaded = await STORAGE.loadAllFromIdb();
        if (loaded.ok && loaded.data) {
          applyCommittedSnapshot(loaded.data, loaded.meta);
          notify('sync');
        }
      } catch (err) {
        state.storage.lastError = err && err.message ? err.message : 'Cross-tab sync read failed.';
        state.storage.lastErrorCode = 'SYNC_ERROR';
        notify('sync');
      }
    }

    function setupCrossTabSync() {
      try {
        if (typeof globalObj.BroadcastChannel === 'function') {
          channel = new globalObj.BroadcastChannel('ai-learning-playbook-sync');
          channel.onmessage = ev => {
            const msg = ev && ev.data;
            if (!msg || msg.sender === tabId) return;
            if (msg.type === 'reset') {
              state.passport = STORAGE.emptyDataset();
              state.activeProfileId = '';
              state.storage.optIn = false;
              state.storage.hasSavedSnapshot = false;
              state.storage.epoch = null;
              state.storage.revision = 0;
              notify('sync');
            } else {
              reloadFromIdbIfOptedIn();
            }
          };
        }
      } catch (_) {}

      try {
        if (typeof globalObj.addEventListener === 'function') {
          globalObj.addEventListener('storage', ev => {
            if (ev && ev.key === STORAGE.PREFS_KEY) {
              reloadFromIdbIfOptedIn();
            }
          });
        }
      } catch (_) {}
    }

    async function init(initialLang) {
      const probe = await STORAGE.probeStorage();
      state.storage.available = probe.available;
      state.storage.localStorageOk = probe.localStorage;
      state.storage.indexedDBOk = probe.indexedDB;
      state.storage.hasSavedSnapshot = Boolean(probe.hasSavedRecords);

      const prefs = STORAGE.safeReadPrefs();
      state.interfaceLanguage = initialLang || prefs.interfaceLanguage || 'en';
      state.reviewIntervals = SCHEDULER.parseIntervals(prefs.reviewIntervals);
      state.storage.optIn = Boolean(prefs.persistenceOptIn && probe.indexedDB);

      if (state.storage.optIn) {
        try {
          const loaded = await STORAGE.loadAllFromIdb();
          if (loaded.ok && loaded.data) {
            applyCommittedSnapshot(loaded.data, loaded.meta);
          }
        } catch (err) {
          state.storage.lastError = err && err.message ? err.message : 'Recovered from storage read error.';
          state.storage.lastErrorCode = 'LOAD_ERROR';
          state.passport = STORAGE.emptyDataset();
        }
      }
      setupCrossTabSync();
      notify('init');
    }

    // Save tiny UI preferences only (never touches IndexedDB learner records)
    function savePrefsOnly() {
      if (!state.storage.localStorageOk) return { ok: true };
      const res = STORAGE.safeWritePrefs({
        persistenceOptIn: state.storage.optIn,
        interfaceLanguage: state.interfaceLanguage,
        reviewIntervals: state.reviewIntervals
      });
      if (!res.ok && state.storage.optIn) {
        state.storage.lastError = res.error || 'Could not save preferences.';
        state.storage.lastErrorCode = 'PREFS_ERROR';
      }
      return res;
    }

    // Guard: verify live prefs before any IndexedDB write so a tab that missed an opt-out/reset broadcast CANNOT write!
    function verifyLiveOptInForWrite() {
      if (!state.storage.optIn || !state.storage.indexedDBOk) return { persist: false };
      if (state.storage.localStorageOk) {
        const livePrefs = STORAGE.safeReadPrefs();
        if (!livePrefs.persistenceOptIn) {
          state.storage.optIn = false;
          return {
            persist: false,
            blocked: true,
            code: 'PERSISTENCE_PAUSED_OR_RESET',
            error: 'Local saving was paused or reset in another tab. Refreshing status so previously cleared or paused data is not overwritten.'
          };
        }
      }
      return { persist: true };
    }

    // Apply in-memory mutation when persistence is OFF (or storage unavailable)
    function applyOpsInMemory(ops) {
      for (let i = 0; i < ops.length; i++) {
        const op = ops[i];
        if (op.type === 'create') {
          state.passport[op.store].push(Object.assign({}, op.record, { _rev: 1 }));
        } else if (op.type === 'update') {
          const arr = state.passport[op.store];
          const idx = arr.findIndex(x => x.id === op.id);
          if (idx >= 0) {
            const cur = arr[idx];
            const next = typeof op.transform === 'function'
              ? op.transform(Object.assign({}, cur))
              : Object.assign({}, cur, op.patch || {});
            next.id = cur.id;
            next._rev = (cur._rev || 0) + 1;
            arr[idx] = next;
          }
        } else if (op.type === 'upsertReviewForObjective') {
          const obj = state.passport.objectives.find(o => o.id === op.objectiveId);
          if (obj) {
            const idx = state.passport.reviews.findIndex(r => r.objectiveId === op.objectiveId && r.status !== 'archived');
            const existing = idx >= 0 ? state.passport.reviews[idx] : null;
            const rec = op.buildReview(existing, obj);
            rec._rev = (existing ? (existing._rev || 0) : 0) + 1;
            if (idx >= 0) state.passport.reviews[idx] = rec;
            else state.passport.reviews.push(rec);
          }
        } else if (op.type === 'delete') {
          state.passport[op.store] = state.passport[op.store].filter(x => x.id !== op.id);
          if (op.store === 'objectives') {
            state.passport.reviews = state.passport.reviews.filter(r => r.objectiveId !== op.id);
          }
        } else if (op.type === 'deleteProfileCascade') {
          state.passport = STORAGE.deleteProfileCascade(state.passport, op.profileId);
        }
      }
      ensureActiveProfile();
      return { ok: true, persisted: false };
    }

    // Primary transactional record-level write entry point (ZERO whole-store clear()!)
    async function mutateRecords(ops, extraOpts) {
      const check = verifyLiveOptInForWrite();
      if (check.blocked) {
        const probe = await STORAGE.probeStorage();
        state.storage.hasSavedSnapshot = Boolean(probe.hasSavedRecords);
        state.storage.lastError = check.error;
        state.storage.lastErrorCode = check.code;
        if (!probe.hasSavedRecords) {
          state.passport = STORAGE.emptyDataset();
          state.activeProfileId = '';
          state.storage.epoch = null;
          state.storage.revision = 0;
        }
        notify('conflict');
        return { ok: false, code: check.code, error: check.error };
      }

      if (!check.persist) {
        state.storage.lastError = null;
        state.storage.lastErrorCode = null;
        return applyOpsInMemory(ops);
      }

      const res = await STORAGE.commitRecordMutation({
        expectedEpoch: state.storage.epoch,
        ops,
        injectFault: extraOpts && extraOpts.injectFault
      });

      if (res.ok) {
        applyCommittedSnapshot(res.data, res.meta);
        state.storage.lastError = null;
        state.storage.lastErrorCode = null;
        broadcastSync('update');
        return { ok: true, persisted: true, meta: res.meta };
      }

      // Transaction aborted cleanly (conflict, parent deleted, epoch mismatch, or quota failure).
      // Reload authoritative committed state from IndexedDB so this tab immediately reflects truth!
      state.storage.lastError = res.error || 'Could not save change.';
      state.storage.lastErrorCode = res.code || 'TX_ERROR';
      if (res.code === 'CONFLICT' || res.code === 'RECORD_DELETED' || res.code === 'PARENT_DELETED' || res.code === 'EPOCH_MISMATCH') {
        try {
          const fresh = await STORAGE.loadAllFromIdb();
          if (fresh.ok) {
            if (!fresh.meta && !(fresh.data.profiles || []).length) {
              // Database was reset in another tab
              state.passport = STORAGE.emptyDataset();
              state.activeProfileId = '';
              state.storage.epoch = null;
              state.storage.revision = 0;
              state.storage.hasSavedSnapshot = false;
            } else {
              applyCommittedSnapshot(fresh.data, fresh.meta);
            }
          }
        } catch (_) {}
      }
      notify('conflict');
      return res;
    }

    async function commitImport(incoming, mode, extraOpts) {
      const check = verifyLiveOptInForWrite();
      if (check.blocked) {
        state.storage.lastError = check.error;
        state.storage.lastErrorCode = check.code;
        notify('conflict');
        return { ok: false, code: check.code, error: check.error };
      }
      if (!check.persist) {
        state.passport = STORAGE.applyImport(state.passport, incoming, mode);
        ensureActiveProfile();
        state.storage.lastError = null;
        state.storage.lastErrorCode = null;
        return { ok: true, persisted: false };
      }

      const res = await STORAGE.commitImportTransaction({
        expectedEpoch: state.storage.epoch,
        incoming,
        mode,
        injectFault: extraOpts && extraOpts.injectFault
      });
      if (res.ok) {
        applyCommittedSnapshot(res.data, res.meta);
        state.storage.lastError = null;
        state.storage.lastErrorCode = null;
        broadcastSync(mode === 'replace' ? 'replace' : 'update');
        return { ok: true, persisted: true, meta: res.meta };
      }

      state.storage.lastError = res.error || 'Import failed.';
      state.storage.lastErrorCode = res.code || 'TX_ERROR';
      if (res.code === 'EPOCH_MISMATCH') {
        try {
          const fresh = await STORAGE.loadAllFromIdb();
          if (fresh.ok) applyCommittedSnapshot(fresh.data, fresh.meta);
        } catch (_) {}
      }
      notify('conflict');
      return res;
    }

    // Export a consistent committed IndexedDB snapshot when opted in (or in-memory dataset when offline/guest)
    async function exportConsistentSnapshot() {
      if (state.storage.optIn && state.storage.indexedDBOk) {
        const snap = await STORAGE.loadAllFromIdb();
        if (snap.ok && snap.data) {
          applyCommittedSnapshot(snap.data, snap.meta);
          return STORAGE.buildExportPayload(snap.data);
        }
      }
      return STORAGE.buildExportPayload(state.passport);
    }

    async function setPersistenceOptIn(enable) {
      if (enable && !state.storage.indexedDBOk) {
        state.storage.lastError = 'Browser storage is unavailable in this environment.';
        state.storage.lastErrorCode = 'UNAVAILABLE';
        notify('storage');
        return { ok: false, error: state.storage.lastError };
      }
      if (enable) {
        // Safely merge any unsaved guest data with existing IndexedDB snapshot — NEVER wipe previously saved records!
        const res = await STORAGE.enablePersistenceSafeMerge(state.passport);
        if (!res.ok) {
          state.storage.lastError = res.error || 'Could not enable local saving.';
          state.storage.lastErrorCode = res.code || 'TX_ERROR';
          notify('storage');
          return res;
        }
        state.storage.optIn = true;
        applyCommittedSnapshot(res.data, res.meta);
        state.storage.lastError = null;
        state.storage.lastErrorCode = null;
        savePrefsOnly();
        broadcastSync('update');
        notify('storage');
        return { ok: true, persisted: true };
      }

      // Pausing persistence: keep previously saved IndexedDB records intact and honestly surface that fact
      state.storage.optIn = false;
      state.storage.lastError = null;
      state.storage.lastErrorCode = null;
      const probe = await STORAGE.probeStorage();
      state.storage.hasSavedSnapshot = Boolean(probe.hasSavedRecords);
      savePrefsOnly();
      broadcastSync('optout');
      notify('storage');
      return { ok: true, persisted: false };
    }

    async function resetAllData() {
      state.passport = STORAGE.emptyDataset();
      state.activeProfileId = '';
      state.pendingImport = null;
      state.storage.optIn = false;
      state.storage.hasSavedSnapshot = false;
      state.storage.epoch = null;
      state.storage.revision = 0;
      state.storage.lastError = null;
      state.storage.lastErrorCode = null;
      STORAGE.removePrefs();
      const del = await STORAGE.deleteAllIdb();
      broadcastSync('reset');
      notify('reset');
      return del;
    }

    // Legacy compatibility helper for existing tests (simulating quota failure or saving prefs)
    async function persistIfOptedIn() {
      savePrefsOnly();
      if (!state.storage.optIn || !state.storage.indexedDBOk) return { ok: true, persisted: false };
      try {
        await STORAGE.saveAllToIdb(state.passport);
        state.storage.lastError = null;
        state.storage.lastErrorCode = null;
        return { ok: true, persisted: true };
      } catch (err) {
        state.storage.lastError = err && err.message ? err.message : 'Could not save to IndexedDB.';
        state.storage.lastErrorCode = 'QUOTA_EXCEEDED';
        return { ok: false, error: state.storage.lastError };
      }
    }

    return {
      state,
      subscribe,
      notify,
      init,
      savePrefsOnly,
      mutateRecords,
      commitImport,
      exportConsistentSnapshot,
      persistIfOptedIn,
      setPersistenceOptIn,
      resetAllData,
      ensureActiveProfile,
      createInitialBuilder,
      createInitialQuickStart
    };
  }

  return {
    createStore,
    createInitialBuilder,
    createInitialQuickStart,
    createInitialCalculator
  };
});
