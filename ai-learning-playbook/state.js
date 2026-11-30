/* AI Learning Playbook — Central Reactive State (In-Memory First, Opt-In Persistence) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(
      require('./storage.js'),
      require('./scheduler.js'),
      require('./prompt-engine.js')
    );
  } else {
    root.AIP = root.AIP || {};
    root.AIP.STATE = factory(root.AIP.STORAGE, root.AIP.SCHEDULER, root.AIP.PROMPT_ENGINE);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (STORAGE, SCHEDULER, ENGINE) {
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
    const state = {
      interfaceLanguage: 'en',
      activeSection: 'start',
      startMode: 'quick', // 'quick' | 'advanced'
      toolkitTab: 'interventions', // 'interventions' | 'voice' | 'calculator'
      guidanceTab: 'research', // 'research' | 'safety' | 'modes' | 'glossary'
      exploreCategory: 'all',
      gpDuration: '',
      quickStart: createInitialQuickStart(),
      builder: createInitialBuilder(),
      promptOverride: null, // null = auto-generated; string = user manually edited
      calculator: createInitialCalculator(),
      libraryFilters: { query: '', grade: '', subject: '', goal: '', mode: '', time: '' },
      interventionFilters: { query: '', category: '' },
      storage: {
        available: true,
        localStorageOk: true,
        indexedDBOk: true,
        optIn: false,
        lastError: null
      },
      reviewIntervals: SCHEDULER.DEFAULT_INTERVALS.slice(),
      passport: STORAGE.emptyDataset(),
      activeProfileId: '',
      pendingImport: null // { data, preview }
    };

    const listeners = new Set();

    function notify(reason) {
      listeners.forEach(fn => {
        try { fn(state, reason); } catch (_) {}
      });
    }

    function subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    }

    async function init(initialLang) {
      const probe = await STORAGE.probeStorage();
      state.storage.available = probe.available;
      state.storage.localStorageOk = probe.localStorage;
      state.storage.indexedDBOk = probe.indexedDB;

      const prefs = STORAGE.safeReadPrefs();
      state.interfaceLanguage = initialLang || prefs.interfaceLanguage || 'en';
      state.reviewIntervals = SCHEDULER.parseIntervals(prefs.reviewIntervals);
      state.storage.optIn = Boolean(prefs.persistenceOptIn && probe.indexedDB);

      if (state.storage.optIn) {
        try {
          const loaded = await STORAGE.loadAllFromIdb();
          if (loaded.ok && loaded.data) {
            state.passport = loaded.data;
            if (state.passport.profiles.length) {
              state.activeProfileId = state.passport.profiles[0].id;
            }
          }
        } catch (err) {
          state.storage.lastError = err && err.message ? err.message : 'Recovered from storage read error.';
          state.passport = STORAGE.emptyDataset();
        }
      }
      notify('init');
    }

    async function persistIfOptedIn() {
      if (state.storage.localStorageOk) {
        STORAGE.safeWritePrefs({
          persistenceOptIn: state.storage.optIn,
          interfaceLanguage: state.interfaceLanguage,
          reviewIntervals: state.reviewIntervals
        });
      }
      if (!state.storage.optIn || !state.storage.indexedDBOk) {
        return { ok: true, persisted: false };
      }
      try {
        await STORAGE.saveAllToIdb(state.passport);
        state.storage.lastError = null;
        return { ok: true, persisted: true };
      } catch (err) {
        state.storage.lastError = err && err.message ? err.message : 'Could not save to IndexedDB.';
        return { ok: false, error: state.storage.lastError };
      }
    }

    async function setPersistenceOptIn(enable) {
      if (enable && !state.storage.indexedDBOk) {
        state.storage.lastError = 'Browser storage is unavailable in this environment.';
        notify('storage');
        return { ok: false, error: state.storage.lastError };
      }
      state.storage.optIn = Boolean(enable);
      const res = await persistIfOptedIn();
      notify('storage');
      return res;
    }

    async function resetAllData() {
      state.passport = STORAGE.emptyDataset();
      state.activeProfileId = '';
      state.pendingImport = null;
      state.storage.optIn = false;
      state.storage.lastError = null;
      STORAGE.removePrefs();
      const del = await STORAGE.deleteAllIdb();
      notify('reset');
      return del;
    }

    function ensureActiveProfile() {
      if (state.activeProfileId && state.passport.profiles.some(p => p.id === state.activeProfileId)) {
        return state.activeProfileId;
      }
      state.activeProfileId = state.passport.profiles.length ? state.passport.profiles[0].id : '';
      return state.activeProfileId;
    }

    return {
      state,
      subscribe,
      notify,
      init,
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
