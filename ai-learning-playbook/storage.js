/* AI Learning Playbook — Hardened Transactional Record-Level IndexedDB Persistence + Guarded Prefs */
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
  const COLLECTIONS = ['profiles', 'objectives', 'receipts', 'verifications', 'reviews', 'projects'];
  const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
  const VALID_STATES = new Set([
    'not_assessed', 'needs_instruction', 'substantial_assistance',
    'occasional_hints', 'independently_demonstrated', 'retention_verified', 'review_due'
  ]);
  const VALID_ASSISTANCE = new Set(['none', 'occasional_hints', 'substantial', 'full_demo']);
  const VALID_RECEIPT_STATUS = new Set(['ai_reported_unverified', 'parent_confirmed', 'parent_corrected', 'rejected']);
  const VALID_VERIFY_METHODS = new Set([
    'comparable_problem', 'own_words', 'unfamiliar_application',
    'delayed_retrieval', 'parent_demonstration', 'offline_check'
  ]);
  const VALID_VERIFY_OUTCOMES = new Set(['independent', 'partial_hints', 'assisted', 'forgotten']);
  const VALID_REVIEW_STATUS = new Set(['upcoming', 'due_today', 'overdue', 'rescheduled', 'completed', 'archived']);

  function newEpochId() {
    return `ep_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  }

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

  function stripInternalFields(record) {
    if (!record || typeof record !== 'object') return record;
    const copy = {};
    Object.keys(record).forEach(k => {
      if (k !== '_rev' && !FORBIDDEN_KEYS.has(k)) copy[k] = record[k];
    });
    return copy;
  }

  function isValidIsoDate(val) {
    if (typeof val !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(val)) return false;
    const [y, m, d] = val.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && (dt.getUTCMonth() + 1) === m && dt.getUTCDate() === d;
  }

  function todayIso() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function cleanStr(val, maxLen) {
    return String(val == null ? '' : val)
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
      .trim()
      .slice(0, maxLen || 240);
  }

  function hasForbiddenKeysDeep(obj, depth) {
    if ((depth || 0) > 8 || !obj || typeof obj !== 'object') return false;
    if (Array.isArray(obj)) {
      return obj.some(item => hasForbiddenKeysDeep(item, (depth || 0) + 1));
    }
    const keys = Object.keys(obj);
    for (let i = 0; i < keys.length; i++) {
      if (FORBIDDEN_KEYS.has(keys[i])) return true;
      if (hasForbiddenKeysDeep(obj[keys[i]], (depth || 0) + 1)) return true;
    }
    return false;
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
    } catch (_) {}
    return { persistenceOptIn: false, reviewIntervals: [1, 3, 7, 14, 30] };
  }

  function safeWritePrefs(prefs) {
    const clean = {
      persistenceOptIn: Boolean(prefs.persistenceOptIn),
      interfaceLanguage: prefs.interfaceLanguage === 'es' ? 'es' : 'en',
      reviewIntervals: Array.isArray(prefs.reviewIntervals) ? prefs.reviewIntervals.slice(0, 8) : [1, 3, 7, 14, 30],
      syncToken: Date.now()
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

  function idbReq(request) {
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('IndexedDB request failed.'));
    });
  }

  // Read all stores + meta inside ONE consistent IndexedDB transaction
  function readAllInTx(tx, callback) {
    const out = { data: emptyDataset(), meta: null };
    let pending = STORES.length;
    STORES.forEach(name => {
      const req = tx.objectStore(name).getAll();
      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? req.result : [];
        if (name === 'meta') {
          const schemaRow = rows.find(r => r && r.id === 'schema') || null;
          out.meta = schemaRow ? {
            schemaVersion: schemaRow.schemaVersion || EXPORT_SCHEMA_VERSION,
            revision: Number.isInteger(schemaRow.revision) ? schemaRow.revision : 0,
            epoch: typeof schemaRow.epoch === 'string' && schemaRow.epoch ? schemaRow.epoch : 'legacy_v1',
            updatedAt: schemaRow.updatedAt || null
          } : null;
        } else {
          out.data[name] = rows;
        }
        pending -= 1;
        if (pending === 0) callback(out);
      };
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
    let hasSavedRecords = false;
    if (isIndexedDbAvailable()) {
      try {
        const db = await openDb();
        try {
          const tx = db.transaction(['profiles'], 'readonly');
          const profiles = await idbReq(tx.objectStore('profiles').getAll());
          hasSavedRecords = Array.isArray(profiles) && profiles.length > 0;
        } catch (_) {}
        db.close();
        idbOk = true;
      } catch (_) {
        idbOk = false;
      }
    }
    return { localStorage: lsOk, indexedDB: idbOk, available: idbOk, hasSavedRecords };
  }

  // Single atomic readonly transaction across all stores -> guarantees consistent point-in-time snapshot
  async function loadAllFromIdb() {
    const db = await openDb();
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORES, 'readonly');
        let snapshot = null;
        readAllInTx(tx, res => { snapshot = res; });
        tx.oncomplete = () => resolve({
          ok: true,
          data: snapshot ? snapshot.data : emptyDataset(),
          meta: snapshot ? snapshot.meta : null
        });
        tx.onerror = () => reject(tx.error || new Error('Failed to read consistent snapshot from IndexedDB.'));
        tx.onabort = () => reject(tx.error || new Error('Read transaction aborted.'));
      });
    } finally {
      db.close();
    }
  }

  // Check epoch compatibility (supports backward-compatible upgrade from v2026.11.30.2 records without epoch)
  function checkEpochCompatibility(liveMeta, expectedEpoch) {
    if (!liveMeta) {
      // Database was never initialized yet OR was completely reset/deleted by another tab!
      if (expectedEpoch && expectedEpoch !== 'legacy_v1') {
        return { ok: false, code: 'EPOCH_MISMATCH', message: 'Saved data was reset in another tab.' };
      }
      return { ok: true, epoch: newEpochId(), revision: 0 };
    }
    const liveEpoch = typeof liveMeta.epoch === 'string' && liveMeta.epoch ? liveMeta.epoch : 'legacy_v1';
    const liveRev = Number.isInteger(liveMeta.revision) ? liveMeta.revision : 0;
    if (expectedEpoch && expectedEpoch !== liveEpoch) {
      return { ok: false, code: 'EPOCH_MISMATCH', message: 'Saved data was reset or replaced in another tab.' };
    }
    return { ok: true, epoch: liveEpoch, revision: liveRev };
  }

  // Transactional record-level mutation engine (ZERO whole-store clear() during ordinary edits!)
  // Uses native IndexedDB readwrite transaction serialization + optimistic per-record _rev + epoch guard.
  async function commitRecordMutation(params) {
    const expectedEpoch = params && params.expectedEpoch !== undefined ? params.expectedEpoch : null;
    const ops = Array.isArray(params && params.ops) ? params.ops : [];
    const injectFault = params && typeof params.injectFault === 'function' ? params.injectFault : null;

    if (!ops.length) return { ok: true, meta: null, data: null };

    const db = await openDb();
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORES, 'readwrite');
        let outcome = null;
        let snapshotAfter = null;

        function failTx(code, message, extra) {
          outcome = Object.assign({ ok: false, code, error: message }, extra || {});
          try { tx.abort(); } catch (_) {}
        }

        tx.oncomplete = () => {
          resolve(outcome || {
            ok: true,
            data: snapshotAfter ? snapshotAfter.data : emptyDataset(),
            meta: snapshotAfter ? snapshotAfter.meta : null
          });
        };
        tx.onerror = () => {
          if (outcome) return resolve(outcome);
          const err = tx.error;
          const msg = err && err.message ? err.message : 'IndexedDB write transaction failed.';
          resolve({ ok: false, code: err && err.name === 'QuotaExceededError' ? 'QUOTA_EXCEEDED' : 'TX_ERROR', error: msg });
        };
        tx.onabort = () => {
          if (outcome) return resolve(outcome);
          const err = tx.error;
          const msg = err && err.message ? err.message : 'IndexedDB transaction aborted.';
          resolve({ ok: false, code: err && err.name === 'QuotaExceededError' ? 'QUOTA_EXCEEDED' : 'TX_ABORTED', error: msg });
        };

        const metaReq = tx.objectStore('meta').get('schema');
        metaReq.onsuccess = () => {
          const liveMeta = metaReq.result || null;
          const epCheck = checkEpochCompatibility(liveMeta, expectedEpoch);
          if (!epCheck.ok) {
            return failTx(epCheck.code, epCheck.message);
          }

          let idx = 0;
          function nextOp() {
            if (idx >= ops.length) {
              if (injectFault) {
                try {
                  injectFault(tx);
                } catch (err) {
                  return failTx(err && err.name === 'QuotaExceededError' ? 'QUOTA_EXCEEDED' : 'INJECTED_FAULT', err.message || 'Fault injected.');
                }
              }
              const nextMeta = {
                id: 'schema',
                schemaVersion: EXPORT_SCHEMA_VERSION,
                epoch: epCheck.epoch,
                revision: epCheck.revision + 1,
                updatedAt: new Date().toISOString()
              };
              const metaPut = tx.objectStore('meta').put(nextMeta);
              metaPut.onsuccess = () => {
                readAllInTx(tx, res => {
                  snapshotAfter = res;
                });
              };
              return;
            }

            const op = ops[idx++];
            if (op.type === 'create') {
              const runCreate = () => {
                const st = tx.objectStore(op.store);
                const getExisting = st.get(op.record.id);
                getExisting.onsuccess = () => {
                  if (getExisting.result) {
                    return failTx('CONFLICT', `Record "${op.record.id}" already exists.`, {
                      conflict: { store: op.store, id: op.record.id, current: getExisting.result }
                    });
                  }
                  const toStore = Object.assign({}, op.record, { _rev: 1 });
                  const putReq = st.put(toStore);
                  putReq.onsuccess = nextOp;
                };
              };

              const checkObjective = () => {
                if (!op.requireObjectiveId) return runCreate();
                const objReq = tx.objectStore('objectives').get(op.requireObjectiveId);
                objReq.onsuccess = () => {
                  const obj = objReq.result;
                  if (!obj || (op.requireParentProfileId && obj.profileId !== op.requireParentProfileId)) {
                    return failTx('PARENT_DELETED', 'The linked learning objective was deleted in another tab.');
                  }
                  runCreate();
                };
              };

              if (op.requireParentProfileId) {
                const profReq = tx.objectStore('profiles').get(op.requireParentProfileId);
                profReq.onsuccess = () => {
                  if (!profReq.result) {
                    return failTx('PARENT_DELETED', 'The learner profile was deleted in another tab.');
                  }
                  checkObjective();
                };
              } else {
                checkObjective();
              }
              return;
            }

            if (op.type === 'update') {
              const st = tx.objectStore(op.store);
              const getReq = st.get(op.id);
              getReq.onsuccess = () => {
                const current = getReq.result;
                if (!current) {
                  return failTx('RECORD_DELETED', 'This record was deleted in another tab.');
                }
                const liveRev = Number.isInteger(current._rev) ? current._rev : 0;
                const expRev = Number.isInteger(op.expectedRev) ? op.expectedRev : 0;
                if (liveRev !== expRev) {
                  return failTx('CONFLICT', 'This record was modified in another tab before your change was saved.', {
                    conflict: {
                      store: op.store,
                      id: op.id,
                      expectedRev: expRev,
                      liveRev,
                      current
                    }
                  });
                }
                const updated = typeof op.transform === 'function'
                  ? op.transform(Object.assign({}, current))
                  : Object.assign({}, current, op.patch || {});
                updated.id = current.id;
                updated._rev = liveRev + 1;
                const putReq = st.put(updated);
                putReq.onsuccess = nextOp;
              };
              return;
            }

            if (op.type === 'upsertReviewForObjective') {
              // Used by Independent Verification: atomically verify profile + objective exist, then update or create review
              const profReq = tx.objectStore('profiles').get(op.profileId);
              profReq.onsuccess = () => {
                if (!profReq.result) return failTx('PARENT_DELETED', 'The learner profile was deleted in another tab.');
                const objReq = tx.objectStore('objectives').get(op.objectiveId);
                objReq.onsuccess = () => {
                  const obj = objReq.result;
                  if (!obj || obj.profileId !== op.profileId) {
                    return failTx('PARENT_DELETED', 'The learning objective was deleted in another tab.');
                  }
                  const revStore = tx.objectStore('reviews');
                  const allRevReq = revStore.getAll();
                  allRevReq.onsuccess = () => {
                    const existing = (allRevReq.result || []).find(r => r.objectiveId === op.objectiveId && r.status !== 'archived');
                    const record = op.buildReview(existing || null, obj);
                    const prevRev = existing && Number.isInteger(existing._rev) ? existing._rev : 0;
                    record._rev = prevRev + 1;
                    const putReq = revStore.put(record);
                    putReq.onsuccess = nextOp;
                  };
                };
              };
              return;
            }

            if (op.type === 'delete') {
              const st = tx.objectStore(op.store);
              const delReq = st.delete(op.id);
              delReq.onsuccess = () => {
                if (op.store === 'objectives') {
                  // Cascade delete reviews belonging to this objective inside the same transaction
                  const rStore = tx.objectStore('reviews');
                  const allR = rStore.getAll();
                  allR.onsuccess = () => {
                    const toDelete = (allR.result || []).filter(r => r.objectiveId === op.id);
                    let rem = toDelete.length;
                    if (!rem) return nextOp();
                    toDelete.forEach(r => {
                      const d = rStore.delete(r.id);
                      d.onsuccess = () => { rem -= 1; if (rem === 0) nextOp(); };
                    });
                  };
                } else {
                  nextOp();
                }
              };
              return;
            }

            if (op.type === 'deleteProfileCascade') {
              const pid = op.profileId;
              const delProf = tx.objectStore('profiles').delete(pid);
              delProf.onsuccess = () => {
                const childCols = ['objectives', 'receipts', 'verifications', 'reviews', 'projects'];
                let pendingCols = childCols.length;
                childCols.forEach(col => {
                  const cStore = tx.objectStore(col);
                  const allReq = cStore.getAll();
                  allReq.onsuccess = () => {
                    const victims = (allReq.result || []).filter(item => item.profileId === pid);
                    let rem = victims.length;
                    if (!rem) {
                      pendingCols -= 1;
                      if (pendingCols === 0) nextOp();
                      return;
                    }
                    victims.forEach(v => {
                      const d = cStore.delete(v.id);
                      d.onsuccess = () => {
                        rem -= 1;
                        if (rem === 0) {
                          pendingCols -= 1;
                          if (pendingCols === 0) nextOp();
                        }
                      };
                    });
                  };
                });
              };
              return;
            }

            failTx('UNKNOWN_OP', `Unknown mutation op "${op.type}".`);
          }

          nextOp();
        };
      });
    } finally {
      db.close();
    }
  }

  // Atomic transactional backup merge/replace (merges against LIVE committed IDB inside the transaction!)
  async function commitImportTransaction(params) {
    const incoming = params.incoming;
    const mode = params.mode === 'replace' ? 'replace' : 'merge';
    const expectedEpoch = params.expectedEpoch !== undefined ? params.expectedEpoch : null;
    const injectFault = params && typeof params.injectFault === 'function' ? params.injectFault : null;

    const db = await openDb();
    try {
      return await new Promise(resolve => {
        const tx = db.transaction(STORES, 'readwrite');
        let outcome = null;
        let snapshotAfter = null;

        function failTx(code, message) {
          outcome = { ok: false, code, error: message };
          try { tx.abort(); } catch (_) {}
        }

        tx.oncomplete = () => resolve(outcome || {
          ok: true,
          data: snapshotAfter ? snapshotAfter.data : emptyDataset(),
          meta: snapshotAfter ? snapshotAfter.meta : null
        });
        tx.onerror = () => {
          if (outcome) return resolve(outcome);
          const err = tx.error;
          resolve({ ok: false, code: err && err.name === 'QuotaExceededError' ? 'QUOTA_EXCEEDED' : 'TX_ERROR', error: err ? err.message : 'Import transaction failed.' });
        };
        tx.onabort = () => {
          if (outcome) return resolve(outcome);
          const err = tx.error;
          resolve({ ok: false, code: err && err.name === 'QuotaExceededError' ? 'QUOTA_EXCEEDED' : 'TX_ABORTED', error: err ? err.message : 'Import transaction aborted.' });
        };

        readAllInTx(tx, live => {
          // For replace, check epoch compatibility if caller had an epoch; always mint a fresh epoch so stale tabs cannot resurrect replaced data!
          const liveEpoch = live.meta ? live.meta.epoch : null;
          const liveRev = live.meta ? live.meta.revision : 0;
          if (expectedEpoch && liveEpoch && expectedEpoch !== liveEpoch) {
            return failTx('EPOCH_MISMATCH', 'Saved data was reset or replaced in another tab before import completed.');
          }

          const nextDataset = mode === 'replace'
            ? Object.assign(emptyDataset(), incoming, { schemaVersion: EXPORT_SCHEMA_VERSION })
            : applyImport(live.data, incoming, 'merge');

          const nextEpoch = mode === 'replace'
            ? newEpochId()
            : (liveEpoch || newEpochId());

          if (mode === 'replace') {
            COLLECTIONS.forEach(col => {
              const st = tx.objectStore(col);
              st.clear();
              (nextDataset[col] || []).forEach(item => {
                if (item && item.id) {
                  st.put(Object.assign({}, item, { _rev: 1 }));
                }
              });
            });
          } else {
            // Merge: put only newly added/remapped items; NEVER clear existing committed records!
            COLLECTIONS.forEach(col => {
              const st = tx.objectStore(col);
              const existingIds = new Set((live.data[col] || []).map(x => x.id));
              (nextDataset[col] || []).forEach(item => {
                if (item && item.id && !existingIds.has(item.id)) {
                  st.put(Object.assign({}, item, { _rev: 1 }));
                }
              });
            });
          }

          if (injectFault) {
            try {
              injectFault(tx);
            } catch (err) {
              return failTx(err && err.name === 'QuotaExceededError' ? 'QUOTA_EXCEEDED' : 'INJECTED_FAULT', err.message || 'Fault injected.');
            }
          }

          const nextMeta = {
            id: 'schema',
            schemaVersion: EXPORT_SCHEMA_VERSION,
            epoch: nextEpoch,
            revision: liveRev + 1,
            updatedAt: new Date().toISOString()
          };
          tx.objectStore('meta').put(nextMeta).onsuccess = () => {
            readAllInTx(tx, res => { snapshotAfter = res; });
          };
        });
      });
    } finally {
      db.close();
    }
  }

  // Safely enable persistence WITHOUT overwriting previously saved IndexedDB records:
  // Atomically reads live IDB and merges any unsaved in-memory guest records into it.
  async function enablePersistenceSafeMerge(inMemoryDataset) {
    const hasGuestData = COLLECTIONS.some(c => Array.isArray(inMemoryDataset[c]) && inMemoryDataset[c].length > 0);
    if (!hasGuestData) {
      const loaded = await loadAllFromIdb();
      if (!loaded.meta) {
        // Initialize meta epoch cleanly on empty DB so subsequent mutations have a valid epoch
        const initRes = await commitImportTransaction({ incoming: emptyDataset(), mode: 'merge', expectedEpoch: null });
        return initRes;
      }
      return loaded;
    }
    return commitImportTransaction({ incoming: inMemoryDataset, mode: 'merge', expectedEpoch: null });
  }

  // Backward-compatible legacy alias (delegates to atomic replace transaction for test compatibility)
  async function saveAllToIdb(dataset) {
    const res = await commitImportTransaction({ incoming: dataset, mode: 'replace', expectedEpoch: null });
    if (!res.ok) throw new Error(res.error || 'IndexedDB write failed.');
    return res;
  }

  async function deleteAllIdb() {
    if (!isIndexedDbAvailable()) return { ok: true };
    // First clear all stores and remove meta inside an atomic transaction so open tabs immediately see empty DB even before deleteDatabase finishes
    try {
      const db = await openDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORES, 'readwrite');
        STORES.forEach(name => tx.objectStore(name).clear());
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    } catch (_) {}

    return new Promise(resolve => {
      try {
        const req = globalObj.indexedDB.deleteDatabase(DB_NAME);
        req.onsuccess = () => resolve({ ok: true });
        req.onerror = () => resolve({ ok: false, error: 'Could not delete IndexedDB.' });
        req.onblocked = () => resolve({ ok: true, note: 'Stores cleared; database handle cleanup deferred.' });
      } catch (e) {
        resolve({ ok: false, error: e.message });
      }
    });
  }

  // Strict, idempotent migration & sanitization for backup payloads (zero orphan/cross-profile/invalid-enum leaks)
  function migratePayload(rawObj) {
    if (!rawObj || typeof rawObj !== 'object' || Array.isArray(rawObj)) {
      return { ok: false, error: 'Backup must be a JSON object.' };
    }
    if (hasForbiddenKeysDeep(rawObj)) {
      return { ok: false, error: 'Backup rejected: disallowed prototype-modifying property detected.' };
    }
    const ver = rawObj.schemaVersion;
    if (ver !== '1.0.0') {
      return { ok: false, error: `Unsupported backup schemaVersion "${String(ver)}". Expected "1.0.0".` };
    }

    const cleaned = emptyDataset();
    cleaned.exportedAt = typeof rawObj.exportedAt === 'string' ? cleanStr(rawObj.exportedAt, 40) : null;
    const droppedNotes = [];
    const fallbackToday = todayIso();

    for (let i = 0; i < COLLECTIONS.length; i++) {
      const col = COLLECTIONS[i];
      if (rawObj[col] !== undefined && !Array.isArray(rawObj[col])) {
        return { ok: false, error: `Collection "${col}" must be an array.` };
      }
    }

    const profileMap = new Map();
    (rawObj.profiles || []).forEach(p => {
      if (!p || typeof p !== 'object' || Array.isArray(p)) return;
      const id = cleanStr(p.id, 80);
      const alias = cleanStr(p.alias, 80);
      if (!id || !alias || profileMap.has(id)) return;
      const item = {
        id,
        alias,
        grade: ['K–2', 'Grades 3–5', 'Grades 6–8', 'Grades 9–12'].includes(p.grade) ? p.grade : 'Grades 3–5',
        tutorLanguage: ['English', 'Spanish', 'Bilingual support', 'Let AI adapt'].includes(p.tutorLanguage) ? p.tutorLanguage : 'English',
        primaryLanguage: p.primaryLanguage === 'Spanish' ? 'Spanish' : 'English',
        interests: Array.isArray(p.interests) ? p.interests.map(x => cleanStr(x, 60)).filter(Boolean).slice(0, 12) : [],
        instructionalNotes: cleanStr(p.instructionalNotes, 300),
        misconceptions: Array.isArray(p.misconceptions) ? p.misconceptions.map(x => cleanStr(x, 180)).filter(Boolean).slice(0, 12) : [],
        createdAt: isValidIsoDate(p.createdAt) ? p.createdAt : fallbackToday
      };
      profileMap.set(id, item);
      cleaned.profiles.push(item);
    });

    const objProfileMap = new Map();
    (rawObj.objectives || []).forEach(o => {
      if (!o || typeof o !== 'object' || Array.isArray(o)) return;
      const id = cleanStr(o.id, 80);
      const profileId = cleanStr(o.profileId, 80);
      const title = cleanStr(o.title, 220);
      if (!id || !title || !profileId || !profileMap.has(profileId)) {
        droppedNotes.push('Dropped objective with missing or unknown profileId.');
        return;
      }
      if (objProfileMap.has(id)) return;
      objProfileMap.set(id, profileId);
      cleaned.objectives.push({
        id,
        profileId,
        subject: cleanStr(o.subject || 'General', 80) || 'General',
        title,
        state: VALID_STATES.has(o.state) ? o.state : 'not_assessed',
        notes: cleanStr(o.notes, 400),
        updatedAt: isValidIsoDate(o.updatedAt) ? o.updatedAt : fallbackToday
      });
    });

    function validSameProfileObjective(profileId, objectiveId) {
      if (!objectiveId) return null;
      const cid = cleanStr(objectiveId, 80);
      if (!cid || objProfileMap.get(cid) !== profileId) {
        droppedNotes.push('Cleared cross-profile objectiveId reference.');
        return null;
      }
      return cid;
    }

    (rawObj.receipts || []).forEach(r => {
      if (!r || typeof r !== 'object' || Array.isArray(r)) return;
      const id = cleanStr(r.id, 80);
      const profileId = cleanStr(r.profileId, 80);
      const learningObjective = cleanStr(r.learningObjective, 220);
      if (!id || !learningObjective || !profileId || !profileMap.has(profileId)) {
        droppedNotes.push('Dropped receipt with missing or unknown profileId.');
        return;
      }
      const dur = Math.round(Number(r.durationMinutes));
      const cleanObjId = validSameProfileObjective(profileId, r.objectiveId);
      cleaned.receipts.push({
        id,
        profileId,
        objectiveId: cleanObjId || undefined,
        schemaVersion: '1.0.0',
        sessionDate: isValidIsoDate(r.sessionDate) ? r.sessionDate : fallbackToday,
        learningObjective,
        durationMinutes: Number.isFinite(dur) && dur >= 1 && dur <= 180 ? dur : 15,
        conceptsCovered: Array.isArray(r.conceptsCovered) ? r.conceptsCovered.map(x => cleanStr(x, 180)).filter(Boolean).slice(0, 12) : [],
        observedDifficulties: Array.isArray(r.observedDifficulties) ? r.observedDifficulties.map(x => cleanStr(x, 180)).filter(Boolean).slice(0, 12) : [],
        misconceptions: Array.isArray(r.misconceptions) ? r.misconceptions.map(x => cleanStr(x, 180)).filter(Boolean).slice(0, 12) : [],
        assistanceLevel: VALID_ASSISTANCE.has(r.assistanceLevel) ? r.assistanceLevel : 'substantial',
        independentAttempts: Array.isArray(r.independentAttempts)
          ? r.independentAttempts
              .filter(a => a && typeof a === 'object' && typeof a.prompt === 'string')
              .slice(0, 12)
              .map(a => ({
                prompt: cleanStr(a.prompt, 180),
                outcome: ['independent', 'partial_hints', 'assisted', 'not_attempted'].includes(a.outcome) ? a.outcome : 'not_attempted'
              }))
          : [],
        aiUncertainty: cleanStr(r.aiUncertainty, 600),
        suggestedNextActivity: cleanStr(r.suggestedNextActivity, 600),
        recommendedReviewDays: Array.isArray(r.recommendedReviewDays)
          ? r.recommendedReviewDays.map(n => Math.round(Number(n))).filter(n => Number.isFinite(n) && n >= 1 && n <= 180).slice(0, 8)
          : [1, 3, 7],
        source: r.source === 'manual_parent_entry' ? 'manual_parent_entry' : 'ai_json_import',
        verificationStatus: VALID_RECEIPT_STATUS.has(r.verificationStatus) ? r.verificationStatus : 'ai_reported_unverified',
        parentNotes: cleanStr(r.parentNotes, 400)
      });
    });

    (rawObj.verifications || []).forEach(v => {
      if (!v || typeof v !== 'object' || Array.isArray(v)) return;
      const id = cleanStr(v.id, 80);
      const profileId = cleanStr(v.profileId, 80);
      if (!id || !profileId || !profileMap.has(profileId)) return;
      const cleanObjId = validSameProfileObjective(profileId, v.objectiveId);
      cleaned.verifications.push({
        id,
        profileId,
        objectiveId: cleanObjId || '',
        date: isValidIsoDate(v.date) ? v.date : fallbackToday,
        method: VALID_VERIFY_METHODS.has(v.method) ? v.method : 'comparable_problem',
        outcome: VALID_VERIFY_OUTCOMES.has(v.outcome) ? v.outcome : 'partial_hints',
        notes: cleanStr(v.notes, 300)
      });
    });

    (rawObj.reviews || []).forEach(rv => {
      if (!rv || typeof rv !== 'object' || Array.isArray(rv)) return;
      const id = cleanStr(rv.id, 80);
      const profileId = cleanStr(rv.profileId, 80);
      const title = cleanStr(rv.title, 220);
      if (!id || !title || !profileId || !profileMap.has(profileId) || !isValidIsoDate(rv.dueDate)) {
        droppedNotes.push('Dropped review with invalid date or missing profileId.');
        return;
      }
      const cleanObjId = validSameProfileObjective(profileId, rv.objectiveId);
      const stepIndex = Math.max(0, Math.min(20, Math.round(Number(rv.stepIndex) || 0)));
      const intervalDays = Math.max(1, Math.min(180, Math.round(Number(rv.intervalDays) || 1)));
      cleaned.reviews.push({
        id,
        profileId,
        objectiveId: cleanObjId || '',
        title,
        createdAt: isValidIsoDate(rv.createdAt) ? rv.createdAt : fallbackToday,
        dueDate: rv.dueDate,
        stepIndex,
        intervalDays,
        status: VALID_REVIEW_STATUS.has(rv.status) ? rv.status : 'upcoming',
        lastCompletedAt: isValidIsoDate(rv.lastCompletedAt) ? rv.lastCompletedAt : null
      });
    });

    (rawObj.projects || []).forEach(pr => {
      if (!pr || typeof pr !== 'object' || Array.isArray(pr)) return;
      const id = cleanStr(pr.id, 80);
      const profileId = cleanStr(pr.profileId, 80);
      const title = cleanStr(pr.title, 180);
      if (!id || !title || !profileId || !profileMap.has(profileId)) return;
      const stageIndex = Math.max(0, Math.min(4, Math.round(Number(pr.stageIndex) || 0)));
      cleaned.projects.push({
        id,
        profileId,
        title,
        stageIndex,
        notes: cleanStr(pr.notes, 300),
        updatedAt: isValidIsoDate(pr.updatedAt) ? pr.updatedAt : fallbackToday
      });
    });

    return { ok: true, data: cleaned, warnings: droppedNotes };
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

  function contentSignature(col, item) {
    if (col === 'profiles') return `${(item.alias || '').toLowerCase()}|${item.grade}`;
    if (col === 'objectives') return `${item.profileId}|${(item.title || '').toLowerCase()}|${item.state}`;
    if (col === 'receipts') return `${item.profileId}|${item.sessionDate}|${(item.learningObjective || '').toLowerCase()}|${item.durationMinutes}`;
    if (col === 'reviews') return `${item.profileId}|${(item.title || '').toLowerCase()}|${item.dueDate}`;
    if (col === 'verifications') return `${item.profileId}|${item.date}|${item.method}|${(item.notes || '').toLowerCase()}`;
    if (col === 'projects') return `${item.profileId}|${(item.title || '').toLowerCase()}`;
    return JSON.stringify(stripInternalFields(item));
  }

  function previewImport(existing, incoming) {
    const summary = {};
    let totalIncoming = 0;
    let totalDuplicates = 0;
    let totalConflicts = 0;

    COLLECTIONS.forEach(col => {
      const cur = Array.isArray(existing[col]) ? existing[col] : [];
      const inc = Array.isArray(incoming[col]) ? incoming[col] : [];
      const byId = new Map(cur.map(x => [x.id, x]));
      const existingSigs = new Set(cur.map(x => contentSignature(col, x)));
      let dupes = 0;
      let conflicts = 0;
      let additions = 0;

      inc.forEach(item => {
        const sig = contentSignature(col, item);
        if (byId.has(item.id)) {
          if (contentSignature(col, byId.get(item.id)) === sig) {
            dupes += 1;
          } else {
            conflicts += 1;
          }
        } else if (existingSigs.has(sig)) {
          dupes += 1;
        } else {
          additions += 1;
        }
      });

      summary[col] = { incoming: inc.length, additions, duplicates: dupes, conflicts };
      totalIncoming += inc.length;
      totalDuplicates += dupes;
      totalConflicts += conflicts;
    });

    return { summary, totalIncoming, totalDuplicates, totalConflicts };
  }

  function applyImport(existing, incoming, mode) {
    if (mode === 'replace') {
      return Object.assign(emptyDataset(), incoming, { schemaVersion: EXPORT_SCHEMA_VERSION });
    }
    const merged = emptyDataset();
    COLLECTIONS.forEach(col => {
      merged[col] = Array.isArray(existing[col]) ? existing[col].map(x => Object.assign({}, x)) : [];
    });

    const profileIdRemap = new Map();
    const objectiveIdRemap = new Map();

    const curProfById = new Map(merged.profiles.map(p => [p.id, p]));
    const curProfSigs = new Set(merged.profiles.map(p => contentSignature('profiles', p)));
    (incoming.profiles || []).forEach((p, idx) => {
      const sig = contentSignature('profiles', p);
      if (curProfById.has(p.id)) {
        if (contentSignature('profiles', curProfById.get(p.id)) === sig) {
          profileIdRemap.set(p.id, p.id);
        } else {
          const newId = `${p.id}_imp_${Date.now()}_${idx}`;
          profileIdRemap.set(p.id, newId);
          const copy = Object.assign({}, p, { id: newId });
          merged.profiles.push(copy);
          curProfById.set(newId, copy);
        }
      } else if (curProfSigs.has(sig)) {
        const match = merged.profiles.find(x => contentSignature('profiles', x) === sig);
        if (match) profileIdRemap.set(p.id, match.id);
      } else {
        profileIdRemap.set(p.id, p.id);
        const copy = Object.assign({}, p);
        merged.profiles.push(copy);
        curProfById.set(p.id, copy);
        curProfSigs.add(sig);
      }
    });

    const curObjById = new Map(merged.objectives.map(o => [o.id, o]));
    const curObjSigs = new Set(merged.objectives.map(o => contentSignature('objectives', o)));
    (incoming.objectives || []).forEach((o, idx) => {
      const mappedPid = profileIdRemap.get(o.profileId) || o.profileId;
      if (!curProfById.has(mappedPid)) return;
      const normalized = Object.assign({}, o, { profileId: mappedPid });
      const sig = contentSignature('objectives', normalized);
      if (curObjById.has(o.id)) {
        if (contentSignature('objectives', curObjById.get(o.id)) === sig) {
          objectiveIdRemap.set(o.id, o.id);
        } else {
          const newId = `${o.id}_imp_${Date.now()}_${idx}`;
          objectiveIdRemap.set(o.id, newId);
          const copy = Object.assign({}, normalized, { id: newId });
          merged.objectives.push(copy);
          curObjById.set(newId, copy);
        }
      } else if (curObjSigs.has(sig)) {
        const match = merged.objectives.find(x => contentSignature('objectives', x) === sig);
        if (match) objectiveIdRemap.set(o.id, match.id);
      } else {
        objectiveIdRemap.set(o.id, o.id);
        merged.objectives.push(normalized);
        curObjById.set(o.id, normalized);
        curObjSigs.add(sig);
      }
    });

    ['receipts', 'verifications', 'reviews', 'projects'].forEach(col => {
      const curById = new Map(merged[col].map(x => [x.id, x]));
      const curSigs = new Set(merged[col].map(x => contentSignature(col, x)));
      (incoming[col] || []).forEach((item, idx) => {
        const mappedPid = profileIdRemap.get(item.profileId) || item.profileId;
        if (!curProfById.has(mappedPid)) return;
        const copy = Object.assign({}, item, { profileId: mappedPid });
        if (copy.objectiveId) {
          copy.objectiveId = objectiveIdRemap.get(copy.objectiveId) || copy.objectiveId;
        }
        const sig = contentSignature(col, copy);
        if (curById.has(copy.id)) {
          if (contentSignature(col, curById.get(copy.id)) === sig) return;
          copy.id = `${copy.id}_imp_${Date.now()}_${idx}`;
        } else if (curSigs.has(sig)) {
          return;
        }
        merged[col].push(copy);
        curById.set(copy.id, copy);
        curSigs.add(sig);
      });
    });

    return merged;
  }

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
      profiles: (dataset.profiles || []).map(stripInternalFields),
      objectives: (dataset.objectives || []).map(stripInternalFields),
      receipts: (dataset.receipts || []).map(stripInternalFields),
      verifications: (dataset.verifications || []).map(stripInternalFields),
      reviews: (dataset.reviews || []).map(stripInternalFields),
      projects: (dataset.projects || []).map(stripInternalFields)
    }, null, 2);
  }

  return {
    DB_NAME,
    DB_VERSION,
    EXPORT_SCHEMA_VERSION,
    PREFS_KEY,
    STORES,
    COLLECTIONS,
    emptyDataset,
    stripInternalFields,
    safeReadPrefs,
    safeWritePrefs,
    removePrefs,
    probeStorage,
    loadAllFromIdb,
    commitRecordMutation,
    commitImportTransaction,
    enablePersistenceSafeMerge,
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
