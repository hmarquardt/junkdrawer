/* AI Learning Playbook — Opt-In Versioned Local Persistence (IndexedDB + Guarded localStorage prefs) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root);
  } else {
    root.AIP = root.AIP || {};
    root.AIP.STORAGE = factory(root);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (globalObj) {
  'use strict';

  const DB_NAME = 'ai-learning-playbook';
  const DB_VERSION = 1;
  const EXPORT_SCHEMA_VERSION = '1.0.0';
  const PREFS_KEY = 'aip.prefs.v1';
  const STORES = ['meta', 'profiles', 'objectives', 'receipts', 'verifications', 'reviews', 'projects'];

  function emptyDataset() {
    return {
      schemaVersion: EXPORT_SCHEMA_VERSION,
      exportedAt: null,
      profiles: [],
      objectives: [],
      receipts: [],
      verifications: [],
      reviews: [],
      projects: []
    };
  }

  function safeReadPrefs() {
    try {
      if (globalObj.JDStorage && typeof globalObj.JDStorage.getJSON === 'function') {
        const val = globalObj.JDStorage.getJSON(PREFS_KEY, null);
        if (val && typeof val === 'object') return val;
      } else if (globalObj.localStorage) {
        const raw = globalObj.localStorage.getItem(PREFS_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') return parsed;
        }
      }
    } catch (_) {
      // Storage disabled or malformed — recover cleanly
    }
    return { persistenceOptIn: false, reviewIntervals: [1, 3, 7, 14, 30] };
  }

  function safeWritePrefs(prefs) {
    const clean = {
      persistenceOptIn: Boolean(prefs.persistenceOptIn),
      interfaceLanguage: prefs.interfaceLanguage === 'es' ? 'es' : 'en',
      reviewIntervals: Array.isArray(prefs.reviewIntervals) ? prefs.reviewIntervals.slice(0, 8) : [1, 3, 7, 14, 30]
    };
    try {
      if (globalObj.JDStorage && typeof globalObj.JDStorage.setJSON === 'function') {
        return globalObj.JDStorage.setJSON(PREFS_KEY, clean);
      }
      if (globalObj.localStorage) {
        globalObj.localStorage.setItem(PREFS_KEY, JSON.stringify(clean));
        return { ok: true };
      }
      return { ok: false, error: 'localStorage unavailable' };
    } catch (e) {
      return { ok: false, error: e && e.message ? e.message : 'Storage write failed' };
    }
  }

  function removePrefs() {
    try {
      if (globalObj.JDStorage && typeof globalObj.JDStorage.remove === 'function') {
        globalObj.JDStorage.remove(PREFS_KEY);
      } else if (globalObj.localStorage) {
        globalObj.localStorage.removeItem(PREFS_KEY);
      }
    } catch (_) {}
  }

  function isIndexedDbAvailable() {
    try {
      return Boolean(globalObj.indexedDB && typeof globalObj.indexedDB.open === 'function');
    } catch (_) {
      return false;
    }
  }

  function openDb() {
    return new Promise((resolve, reject) => {
      if (!isIndexedDbAvailable()) {
        reject(new Error('IndexedDB is not available in this browser context.'));
        return;
      }
      try {
        const req = globalObj.indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = function (event) {
          const db = event.target.result;
          STORES.forEach(name => {
            if (!db.objectStoreNames.contains(name)) {
              db.createObjectStore(name, { keyPath: 'id' });
            }
          });
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB.'));
      } catch (err) {
        reject(err);
      }
    });
  }

  async function probeStorage() {
    let lsOk = false;
    try {
      if (globalObj.localStorage) {
        const testKey = 'aip.__probe__';
        globalObj.localStorage.setItem(testKey, '1');
        globalObj.localStorage.removeItem(testKey);
        lsOk = true;
      }
    } catch (_) {
      lsOk = false;
    }
    let idbOk = false;
    if (isIndexedDbAvailable()) {
      try {
        const db = await openDb();
        db.close();
        idbOk = true;
      } catch (_) {
        idbOk = false;
      }
    }
    return { localStorage: lsOk, indexedDB: idbOk, available: idbOk };
  }

  function readAllFromStore(db, storeName) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => reject(req.error || new Error(`Failed to read store ${storeName}`));
    });
  }

  async function loadAllFromIdb() {
    const db = await openDb();
    try {
      const data = emptyDataset();
      const [profiles, objectives, receipts, verifications, reviews, projects] = await Promise.all([
        readAllFromStore(db, 'profiles'),
        readAllFromStore(db, 'objectives'),
        readAllFromStore(db, 'receipts'),
        readAllFromStore(db, 'verifications'),
        readAllFromStore(db, 'reviews'),
        readAllFromStore(db, 'projects')
      ]);
      data.profiles = profiles;
      data.objectives = objectives;
      data.receipts = receipts;
      data.verifications = verifications;
      data.reviews = reviews;
      data.projects = projects;
      return { ok: true, data };
    } finally {
      db.close();
    }
  }

  async function saveAllToIdb(dataset) {
    const db = await openDb();
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORES, 'readwrite');
        tx.oncomplete = () => resolve({ ok: true });
        tx.onerror = () => reject(tx.error || new Error('IndexedDB write transaction failed.'));
        tx.onabort = () => reject(tx.error || new Error('IndexedDB write transaction aborted.'));

        const collections = ['profiles', 'objectives', 'receipts', 'verifications', 'reviews', 'projects'];
        collections.forEach(name => {
          const store = tx.objectStore(name);
          store.clear();
          const items = Array.isArray(dataset[name]) ? dataset[name] : [];
          items.forEach(item => {
            if (item && typeof item === 'object' && item.id) {
              store.put(item);
            }
          });
        });
        tx.objectStore('meta').put({
          id: 'schema',
          schemaVersion: EXPORT_SCHEMA_VERSION,
          updatedAt: new Date().toISOString()
        });
      });
    } finally {
      db.close();
    }
  }

  async function deleteAllIdb() {
    if (!isIndexedDbAvailable()) return { ok: true };
    return new Promise(resolve => {
      try {
        const req = globalObj.indexedDB.deleteDatabase(DB_NAME);
        req.onsuccess = () => resolve({ ok: true });
        req.onerror = () => resolve({ ok: false, error: 'Could not delete IndexedDB.' });
        req.onblocked = () => resolve({ ok: false, error: 'Database deletion blocked by another open tab.' });
      } catch (e) {
        resolve({ ok: false, error: e.message });
      }
    });
  }

  // Idempotent migration hook for future schema versions (v1.0.0 -> current)
  function migratePayload(rawObj) {
    if (!rawObj || typeof rawObj !== 'object' || Array.isArray(rawObj)) {
      return { ok: false, error: 'Backup must be a JSON object.' };
    }
    const ver = rawObj.schemaVersion;
    if (ver !== '1.0.0') {
      return { ok: false, error: `Unsupported backup schemaVersion "${String(ver)}". Expected "1.0.0".` };
    }

    const validCollections = ['profiles', 'objectives', 'receipts', 'verifications', 'reviews', 'projects'];
    const cleaned = emptyDataset();
    cleaned.exportedAt = typeof rawObj.exportedAt === 'string' ? rawObj.exportedAt : null;

    for (let i = 0; i < validCollections.length; i++) {
      const col = validCollections[i];
      const arr = rawObj[col];
      if (arr === undefined) continue;
      if (!Array.isArray(arr)) {
        return { ok: false, error: `Collection "${col}" must be an array.` };
      }
      cleaned[col] = arr.filter(item => item && typeof item === 'object' && !Array.isArray(item) && typeof item.id === 'string' && item.id.trim().length > 0)
        .map(item => {
          // Strip prototype pollution keys defensively
          const copy = {};
          Object.keys(item).forEach(k => {
            if (k !== '__proto__' && k !== 'constructor' && k !== 'prototype') {
              copy[k] = item[k];
            }
          });
          // Epistemic safeguard on imported receipts: never allow unknown verification status
          if (col === 'receipts' && !['ai_reported_unverified', 'parent_confirmed', 'parent_corrected', 'rejected'].includes(copy.verificationStatus)) {
            copy.verificationStatus = 'ai_reported_unverified';
          }
          return copy;
        });
    }

    // Ensure profileId integrity (drop orphaned child records pointing to non-existent profiles if profiles exist)
    const profileIds = new Set(cleaned.profiles.map(p => p.id));
    ['objectives', 'receipts', 'verifications', 'reviews', 'projects'].forEach(col => {
      cleaned[col] = cleaned[col].filter(item => !item.profileId || profileIds.has(item.profileId));
    });

    return { ok: true, data: cleaned };
  }

  function parseBackupJson(rawText) {
    if (typeof rawText !== 'string' || !rawText.trim()) {
      return { ok: false, error: 'Backup file or text is empty.' };
    }
    if (rawText.length > 2 * 1024 * 1024) {
      return { ok: false, error: 'Backup file exceeds 2 MB safety limit.' };
    }
    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch (e) {
      return { ok: false, error: `Invalid JSON: ${e.message}` };
    }
    return migratePayload(parsed);
  }

  function recordFingerprint(col, item) {
    if (col === 'profiles') return `${item.id}|${(item.alias || '').toLowerCase()}`;
    if (col === 'objectives') return `${item.id}|${item.profileId}|${(item.title || '').toLowerCase()}`;
    if (col === 'receipts') return `${item.id}|${item.profileId}|${item.sessionDate}|${(item.learningObjective || '').toLowerCase()}`;
    return String(item.id);
  }

  function previewImport(existing, incoming) {
    const collections = ['profiles', 'objectives', 'receipts', 'verifications', 'reviews', 'projects'];
    const summary = {};
    let totalIncoming = 0;
    let totalDuplicates = 0;

    collections.forEach(col => {
      const cur = Array.isArray(existing[col]) ? existing[col] : [];
      const inc = Array.isArray(incoming[col]) ? incoming[col] : [];
      const existingIds = new Set(cur.map(x => x.id));
      const existingFps = new Set(cur.map(x => recordFingerprint(col, x)));
      let dupes = 0;
      let additions = 0;
      inc.forEach(item => {
        if (existingIds.has(item.id) || existingFps.has(recordFingerprint(col, item))) {
          dupes += 1;
        } else {
          additions += 1;
        }
      });
      summary[col] = { incoming: inc.length, additions, duplicates: dupes };
      totalIncoming += inc.length;
      totalDuplicates += dupes;
    });

    return { summary, totalIncoming, totalDuplicates };
  }

  function applyImport(existing, incoming, mode) {
    if (mode === 'replace') {
      return Object.assign(emptyDataset(), incoming, { schemaVersion: EXPORT_SCHEMA_VERSION });
    }
    // Safe merge: skip duplicates by ID or fingerprint, never silently clobber existing records
    const merged = emptyDataset();
    const collections = ['profiles', 'objectives', 'receipts', 'verifications', 'reviews', 'projects'];
    collections.forEach(col => {
      const cur = Array.isArray(existing[col]) ? existing[col].slice() : [];
      const inc = Array.isArray(incoming[col]) ? incoming[col] : [];
      const seenIds = new Set(cur.map(x => x.id));
      const seenFps = new Set(cur.map(x => recordFingerprint(col, x)));
      inc.forEach(item => {
        const fp = recordFingerprint(col, item);
        if (!seenIds.has(item.id) && !seenFps.has(fp)) {
          cur.push(item);
          seenIds.add(item.id);
          seenFps.add(fp);
        }
      });
      merged[col] = cur;
    });
    return merged;
  }

  // Cascade delete a profile and ALL child records so no orphans are ever left behind!
  function deleteProfileCascade(dataset, profileId) {
    return Object.assign({}, dataset, {
      profiles: (dataset.profiles || []).filter(p => p.id !== profileId),
      objectives: (dataset.objectives || []).filter(o => o.profileId !== profileId),
      receipts: (dataset.receipts || []).filter(r => r.profileId !== profileId),
      verifications: (dataset.verifications || []).filter(v => v.profileId !== profileId),
      reviews: (dataset.reviews || []).filter(rv => rv.profileId !== profileId),
      projects: (dataset.projects || []).filter(pr => pr.profileId !== profileId)
    });
  }

  function buildExportPayload(dataset) {
    return JSON.stringify({
      schemaVersion: EXPORT_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      profiles: dataset.profiles || [],
      objectives: dataset.objectives || [],
      receipts: dataset.receipts || [],
      verifications: dataset.verifications || [],
      reviews: dataset.reviews || [],
      projects: dataset.projects || []
    }, null, 2);
  }

  return {
    DB_NAME,
    DB_VERSION,
    EXPORT_SCHEMA_VERSION,
    PREFS_KEY,
    emptyDataset,
    safeReadPrefs,
    safeWritePrefs,
    removePrefs,
    probeStorage,
    loadAllFromIdb,
    saveAllToIdb,
    deleteAllIdb,
    migratePayload,
    parseBackupJson,
    previewImport,
    applyImport,
    deleteProfileCascade,
    buildExportPayload
  };
});
