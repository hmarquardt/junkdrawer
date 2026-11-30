/* AI Learning Playbook — Application Coordinator & Event Layer */
(function (root) {
  'use strict';

  const AIP = root.AIP;
  const { I18N, CATALOG, CONTENT, EXPLORE, DEMO, PROMPT_ENGINE, CALCULATOR, RECEIPT, SCHEDULER, STORAGE, STATE, DOM, UI_START, UI_TOOLKIT, UI_PASSPORT, UI_EXPLORE_GUIDANCE } = AIP;

  const SECTIONS = ['start', 'today', 'passport', 'toolkit', 'explore', 'library', 'guidance'];
  const LEGACY_ROUTES = {
    builder: { section: 'start', startMode: 'advanced' },
    modes: { section: 'guidance', guidanceTab: 'modes' },
    voice: { section: 'toolkit', toolkitTab: 'voice' },
    cost: { section: 'toolkit', toolkitTab: 'calculator' },
    evidence: { section: 'guidance', guidanceTab: 'research' },
    terms: { section: 'guidance', guidanceTab: 'glossary' },
    guide: { section: 'guidance', guidanceTab: 'safety' }
  };

  const store = STATE.createStore();
  const { state } = store;

  let editingReceiptId = null;

  function t(key, vars) {
    return I18N.get(state.interfaceLanguage, key, vars);
  }

  function updateUrlSafe() {
    try {
      const u = new URL(location.href);
      u.searchParams.set('lang', state.interfaceLanguage);
      u.hash = state.activeSection;
      // Privacy invariant: NEVER place any learner info, topic, alias, or prompt in URL!
      history.replaceState(null, '', u.pathname + u.search + u.hash);
    } catch (_) {}
  }

  function updateDocumentMeta() {
    document.documentElement.lang = state.interfaceLanguage;
    document.title = t('meta.title');
    const desc = document.querySelector('meta[name="description"]');
    if (desc) desc.setAttribute('content', t('meta.description'));
    const skip = document.getElementById('skipLink');
    if (skip) skip.textContent = t('skip');
    const brandTitle = document.getElementById('brandTitle');
    if (brandTitle) brandTitle.textContent = t('brandTitle');
    const navWrap = document.getElementById('mainNavWrap');
    if (navWrap) navWrap.setAttribute('aria-label', t('navLabel'));
    const tabList = document.getElementById('mainTabList');
    if (tabList) tabList.setAttribute('aria-label', t('navLabel'));
    const langGroup = document.getElementById('langSwitchGroup');
    if (langGroup) langGroup.setAttribute('aria-label', t('langLabel'));

    document.querySelectorAll('[data-lang]').forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn.dataset.lang === state.interfaceLanguage));
    });

    const footer = document.querySelector('footer[data-junkdrawer-deploy-footer]');
    if (footer) {
      const ver = footer.getAttribute('data-deploy-version') || '';
      footer.textContent = state.interfaceLanguage === 'es'
        ? `© 2026 Hank Marquardt · Guía de Aprendizaje con IA · versión ${ver}`
        : `© 2026 Hank Marquardt · AI Learning Playbook · version ${ver}`;
    }
  }

  function renderTabs() {
    const tabList = document.getElementById('mainTabList');
    if (!tabList) return;
    tabList.innerHTML = SECTIONS.map(id => {
      const active = state.activeSection === id;
      return `<button type="button" class="tab" role="tab" id="tab-${id}" aria-controls="panel-${id}" aria-selected="${active}" tabindex="${active ? 0 : -1}" data-nav-tab="${id}">${DOM.esc(t('nav.' + id))}</button>`;
    }).join('');
  }

  function renderActivePanel() {
    const container = document.getElementById('appRoot');
    if (!container) return;

    // Preserve focus if re-rendering while an input is focused
    const activeEl = document.activeElement;
    const focusId = activeEl && activeEl.id && container.contains(activeEl) ? activeEl.id : null;
    const selStart = activeEl && typeof activeEl.selectionStart === 'number' ? activeEl.selectionStart : null;
    const selEnd = activeEl && typeof activeEl.selectionEnd === 'number' ? activeEl.selectionEnd : null;

    let html = '';
    const sec = state.activeSection;
    if (sec === 'start') html = UI_START.render(state);
    else if (sec === 'today') html = UI_PASSPORT.renderToday(state);
    else if (sec === 'passport') html = UI_PASSPORT.renderPassport(state);
    else if (sec === 'toolkit') html = UI_TOOLKIT.render(state);
    else if (sec === 'explore') html = UI_EXPLORE_GUIDANCE.renderExplore(state);
    else if (sec === 'library') html = UI_EXPLORE_GUIDANCE.renderLibrary(state);
    else if (sec === 'guidance') html = UI_EXPLORE_GUIDANCE.renderGuidance(state);

    container.innerHTML = `<section class="panel active" id="panel-${sec}" role="tabpanel" aria-labelledby="tab-${sec}">${html}</section>`;

    if (sec === 'passport' && editingReceiptId) {
      injectInlineReceiptCorrection(editingReceiptId);
    }

    if (focusId) {
      const next = document.getElementById(focusId);
      if (next && typeof next.focus === 'function') {
        next.focus({ preventScroll: true });
        if (selStart !== null && typeof next.setSelectionRange === 'function' && (next.type === 'text' || next.type === 'search' || next.tagName === 'TEXTAREA')) {
          try { next.setSelectionRange(selStart, selEnd); } catch (_) {}
        }
      }
    }
  }

  function injectInlineReceiptCorrection(receiptId) {
    const card = document.querySelector(`[data-receipt-id="${CSS.escape(receiptId)}"]`);
    const rec = state.passport.receipts.find(r => r.id === receiptId);
    if (!card || !rec) return;
    const lang = state.interfaceLanguage;
    const wrap = document.createElement('form');
    wrap.className = 'stack';
    wrap.style.gap = '8px';
    wrap.style.marginTop = '8px';
    wrap.dataset.receiptCorrectForm = receiptId;
    wrap.innerHTML = `
      <label for="corrInput-${DOM.esc(receiptId)}" style="font-size:0.84rem;font-weight:700">${lang === 'es' ? 'Corrección u observación del adulto:' : 'Parent correction or observation:'}</label>
      <input id="corrInput-${DOM.esc(receiptId)}" type="text" name="parentNotes" maxlength="300" value="${DOM.esc(rec.parentNotes || '')}" style="min-height:40px;padding:8px 10px;border-radius:10px;border:1.5px solid var(--forest)">
      <div class="actions">
        <button type="submit" class="primary btn-sm">${DOM.esc(t('common.save'))}</button>
        <button type="button" class="ghost-btn btn-sm" data-cancel-correct="1">${DOM.esc(t('common.cancel'))}</button>
      </div>
    `;
    card.appendChild(wrap);
  }

  function renderAll() {
    updateDocumentMeta();
    renderTabs();
    renderActivePanel();
  }

  function syncPromptTextareaOnly() {
    if (state.promptOverride !== null) return;
    const editor = document.getElementById('generatedPromptEditor');
    if (editor) {
      editor.value = UI_START.buildActivePrompt(state);
    }
  }

  function navigate(targetId, opts) {
    const options = opts || {};
    let sec = targetId;
    if (LEGACY_ROUTES[targetId]) {
      const mapped = LEGACY_ROUTES[targetId];
      sec = mapped.section;
      if (mapped.startMode) state.startMode = mapped.startMode;
      if (mapped.toolkitTab) state.toolkitTab = mapped.toolkitTab;
      if (mapped.guidanceTab) state.guidanceTab = mapped.guidanceTab;
    }
    if (!SECTIONS.includes(sec)) sec = 'start';
    state.activeSection = sec;
    renderAll();
    if (options.updateUrl !== false) updateUrlSafe();
    if (options.focusTab) {
      const tabEl = document.getElementById(`tab-${sec}`);
      if (tabEl) tabEl.focus();
    }
    if (options.scrollToId) {
      const target = document.getElementById(options.scrollToId);
      if (target) target.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    } else if (options.scrollTop !== false) {
      window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
  }

  function describeMutationError(res) {
    if (!res) return t('passport.storageUnavailableTitle');
    if (res.code) {
      const msg = t('passport.conflictMessages.' + res.code);
      if (msg && typeof msg === 'string') return msg;
    }
    return res.error || t('passport.storageUnavailableTitle');
  }

  async function runMutation(ops, extraOpts) {
    const res = await store.mutateRecords(ops, extraOpts);
    if (!res.ok) {
      DOM.showToast(describeMutationError(res), true);
    }
    return res;
  }

  function setInterfaceLanguage(lang, opts) {
    const options = opts || {};
    state.interfaceLanguage = lang === 'es' ? 'es' : 'en';
    store.savePrefsOnly();
    renderAll();
    if (options.update !== false) updateUrlSafe();
  }

  async function handleCopy(text, btn, statusEl) {
    const res = await DOM.copyText(text);
    const msg = res.ok ? t('common.copied') : t('common.copyFailed');
    if (statusEl) {
      statusEl.textContent = msg;
      statusEl.classList.toggle('is-error', !res.ok);
    }
    DOM.showToast(msg, !res.ok);
    if (res.ok && btn) {
      DOM.flashButton(btn, t('common.copiedShort'));
    }
    return res;
  }

  function downloadTextFile(filename, content) {
    const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function wireEvents() {
    // Language switcher
    document.addEventListener('click', async e => {
      const langBtn = e.target.closest('[data-lang]');
      if (langBtn) {
        setInterfaceLanguage(langBtn.dataset.lang);
        return;
      }

      // Main navigation tabs
      const navTab = e.target.closest('[data-nav-tab]');
      if (navTab) {
        navigate(navTab.dataset.navTab, { focusTab: false });
        return;
      }

      // Hero workspace jump
      const scrollWs = e.target.closest('[data-scroll-workspace]');
      if (scrollWs) {
        state.startMode = scrollWs.dataset.scrollWorkspace;
        state.promptOverride = null;
        renderActivePanel();
        const ws = document.getElementById('sessionWorkspace');
        if (ws) ws.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
        return;
      }

      // Jump straight to Grandparent Mode
      if (e.target.closest('[data-jump-grandparent]')) {
        state.exploreCategory = 'grandparent';
        state.gpDuration = '';
        navigate('explore');
        return;
      }

      // Section navigation button
      const goSec = e.target.closest('[data-go-section]');
      if (goSec) {
        navigate(goSec.dataset.goSection);
        return;
      }

      // Start mode toggle (Quick Start vs Advanced)
      const startModeBtn = e.target.closest('[data-start-mode]');
      if (startModeBtn) {
        state.startMode = startModeBtn.dataset.startMode;
        state.promptOverride = null;
        renderActivePanel();
        return;
      }

      // Quick Start scenario selection
      const scBtn = e.target.closest('[data-quick-scenario]');
      if (scBtn) {
        state.quickStart.scenarioId = scBtn.dataset.quickScenario;
        const sc = CATALOG.QUICK_SCENARIOS.find(s => s.id === state.quickStart.scenarioId);
        if (sc) state.quickStart.duration = sc.defaults.duration;
        state.promptOverride = null;
        renderActivePanel();
        return;
      }

      // Copy generated prompt
      if (e.target.id === 'copyGeneratedBtn') {
        const editor = document.getElementById('generatedPromptEditor');
        const statusEl = document.getElementById('builderStatus');
        await handleCopy(editor ? editor.value : UI_START.buildActivePrompt(state), e.target, statusEl);
        return;
      }

      // Regenerate prompt from form
      if (e.target.id === 'regeneratePromptBtn') {
        state.promptOverride = null;
        renderActivePanel();
        return;
      }

      // Reset Quick Start / Builder
      if (e.target.id === 'resetStartBtn') {
        if (state.startMode === 'quick') state.quickStart = STATE.createInitialQuickStart();
        else state.builder = STATE.createInitialBuilder();
        state.promptOverride = null;
        renderActivePanel();
        const st = document.getElementById('builderStatus');
        if (st) st.textContent = t('common.resetDone');
        DOM.showToast(t('common.resetDone'));
        return;
      }

      // Generic copy buttons across Toolkit, Library, Explore, Guidance
      const copyBtn = e.target.closest('[data-copy-text]');
      if (copyBtn) {
        await handleCopy(decodeURIComponent(copyBtn.dataset.copyText), copyBtn);
        return;
      }

      // Open Library prompt inside editable Start pane
      const openPrompt = e.target.closest('[data-open-prompt]');
      if (openPrompt) {
        const p = CATALOG.PROMPTS.find(x => x.id === openPrompt.dataset.openPrompt);
        if (p) {
          state.startMode = 'advanced';
          state.promptOverride = state.interfaceLanguage === 'es' ? p.esBody : p.enBody;
          navigate('start', { scrollToId: 'sessionWorkspace' });
        }
        return;
      }

      // Use Explore activity prompt inside Start pane
      const useExplore = e.target.closest('[data-use-explore]');
      if (useExplore) {
        const act = EXPLORE.ACTIVITIES.find(a => a.id === useExplore.dataset.useExplore);
        if (act) {
          state.startMode = 'quick';
          state.promptOverride = act[state.interfaceLanguage].prompt;
          navigate('start', { scrollToId: 'sessionWorkspace' });
        }
        return;
      }

      // Start Project in Learning Passport from Explore
      const startProj = e.target.closest('[data-start-project]');
      if (startProj) {
        const act = EXPLORE.ACTIVITIES.find(a => a.id === startProj.dataset.startProject);
        if (act) {
          const ops = [];
          let pid = store.ensureActiveProfile();
          if (!pid) {
            const p = {
              id: `prof_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              alias: state.interfaceLanguage === 'es' ? 'Explorador 1' : 'Explorer 1',
              grade: 'Grades 3–5',
              tutorLanguage: state.interfaceLanguage === 'es' ? 'Spanish' : 'English',
              primaryLanguage: state.interfaceLanguage === 'es' ? 'Spanish' : 'English',
              interests: [],
              instructionalNotes: '',
              misconceptions: [],
              createdAt: SCHEDULER.toIsoDate(new Date())
            };
            pid = p.id;
            state.activeProfileId = pid;
            ops.push({ type: 'create', store: 'profiles', record: p });
          }
          ops.push({
            type: 'create',
            store: 'projects',
            requireParentProfileId: pid,
            record: {
              id: `proj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              profileId: pid,
              title: act[state.interfaceLanguage].title,
              stageIndex: 0,
              notes: act[state.interfaceLanguage].subtitle,
              updatedAt: SCHEDULER.toIsoDate(new Date())
            }
          });
          const res = await runMutation(ops);
          if (res.ok) {
            DOM.showToast(state.interfaceLanguage === 'es' ? 'Proyecto añadido a Actividades de hoy.' : 'Project added to Today\'s Activities.');
            navigate('today');
          } else {
            renderActivePanel();
          }
        }
        return;
      }

      // Advance project stage
      const advProj = e.target.closest('[data-advance-project]');
      if (advProj) {
        const pr = state.passport.projects.find(p => p.id === advProj.dataset.advanceProject);
        if (pr) {
          await runMutation([{
            type: 'update',
            store: 'projects',
            id: pr.id,
            expectedRev: pr._rev || 0,
            patch: {
              stageIndex: Math.min(4, (pr.stageIndex || 0) + 1),
              updatedAt: SCHEDULER.toIsoDate(new Date())
            }
          }]);
          renderActivePanel();
        }
        return;
      }

      // Toolkit & Guidance & Explore subtabs
      const tkTab = e.target.closest('[data-toolkit-tab]');
      if (tkTab) {
        state.toolkitTab = tkTab.dataset.toolkitTab;
        renderActivePanel();
        return;
      }
      const gTab = e.target.closest('[data-guidance-tab]');
      if (gTab) {
        state.guidanceTab = gTab.dataset.guidanceTab;
        renderActivePanel();
        return;
      }
      const exCat = e.target.closest('[data-explore-cat]');
      if (exCat) {
        state.exploreCategory = exCat.dataset.exploreCat;
        state.gpDuration = '';
        renderActivePanel();
        return;
      }
      const gpDur = e.target.closest('[data-gp-dur]');
      if (gpDur) {
        state.gpDuration = gpDur.dataset.gpDur;
        renderActivePanel();
        return;
      }

      // Passport Storage Opt-In / Opt-Out / Demo / Export / Reset
      if (e.target.id === 'optInStorageBtn') {
        const res = await store.setPersistenceOptIn(true);
        renderActivePanel();
        DOM.showToast(res.ok ? t('passport.storageOnTitle') : (res.error || t('passport.storageUnavailableTitle')), !res.ok);
        return;
      }
      if (e.target.id === 'optOutStorageBtn') {
        await store.setPersistenceOptIn(false);
        renderActivePanel();
        DOM.showToast(t('passport.storageOffTitle'));
        return;
      }
      if (e.target.closest('[data-load-demo]')) {
        const demo = DEMO.createDemoDataset(state.interfaceLanguage);
        const saveRes = await store.commitImport(demo, 'merge');
        renderActivePanel();
        if (saveRes.ok) DOM.showToast(state.interfaceLanguage === 'es' ? 'Datos sintéticos cargados (solo alias).' : 'Synthetic demo data loaded (aliases only).');
        else DOM.showToast(describeMutationError(saveRes), true);
        return;
      }
      if (e.target.id === 'exportPassportBtn') {
        const json = await store.exportConsistentSnapshot();
        downloadTextFile(`ai-learning-playbook-passport-${SCHEDULER.toIsoDate(new Date())}.json`, json);
        DOM.showToast(state.interfaceLanguage === 'es' ? 'Respaldo JSON exportado.' : 'JSON backup exported.');
        return;
      }
      if (e.target.id === 'confirmImportMerge' && state.pendingImport) {
        const incoming = state.pendingImport.data;
        state.pendingImport = null;
        const res = await store.commitImport(incoming, 'merge');
        renderActivePanel();
        if (res.ok) DOM.showToast(state.interfaceLanguage === 'es' ? 'Respaldo combinado sin duplicados.' : 'Backup merged safely (duplicates skipped).');
        else DOM.showToast(describeMutationError(res), true);
        return;
      }
      if (e.target.id === 'confirmImportReplace' && state.pendingImport) {
        const incoming = state.pendingImport.data;
        state.pendingImport = null;
        const res = await store.commitImport(incoming, 'replace');
        renderActivePanel();
        if (res.ok) DOM.showToast(state.interfaceLanguage === 'es' ? 'Datos reemplazados con el respaldo.' : 'Existing data replaced with backup.');
        else DOM.showToast(describeMutationError(res), true);
        return;
      }
      if (e.target.id === 'cancelImportBtn') {
        state.pendingImport = null;
        renderActivePanel();
        return;
      }
      if (e.target.id === 'resetAllDataBtn') {
        await store.resetAllData();
        renderActivePanel();
        DOM.showToast(state.interfaceLanguage === 'es' ? 'Todos los datos locales fueron borrados.' : 'All saved local data erased.');
        return;
      }

      // Select or Cascade Delete Profile
      const selProf = e.target.closest('[data-select-profile]');
      if (selProf) {
        state.activeProfileId = selProf.dataset.selectProfile;
        renderActivePanel();
        return;
      }
      const delProf = e.target.closest('[data-delete-profile]');
      if (delProf) {
        const pid = delProf.dataset.deleteProfile;
        if (state.builder.selectedProfileId === pid) state.builder.selectedProfileId = '';
        const res = await runMutation([{ type: 'deleteProfileCascade', profileId: pid }]);
        renderActivePanel();
        if (res.ok) DOM.showToast(state.interfaceLanguage === 'es' ? 'Perfil y registros asociados eliminados.' : 'Profile and all linked records deleted.');
        return;
      }

      // Delete Objective
      const delObj = e.target.closest('[data-delete-obj]');
      if (delObj) {
        const oid = delObj.dataset.deleteObj;
        await runMutation([{ type: 'delete', store: 'objectives', id: oid }]);
        renderActivePanel();
        return;
      }

      // Schedule Review from Objective
      const schedObj = e.target.closest('[data-schedule-obj]');
      if (schedObj) {
        const obj = state.passport.objectives.find(o => o.id === schedObj.dataset.scheduleObj);
        if (obj) {
          const rev = SCHEDULER.createReviewItem({
            profileId: obj.profileId,
            objectiveId: obj.id,
            title: obj.title,
            todayIso: SCHEDULER.toIsoDate(new Date()),
            intervals: state.reviewIntervals,
            stepIndex: 0
          });
          const res = await runMutation([{
            type: 'create',
            store: 'reviews',
            record: rev,
            requireParentProfileId: obj.profileId,
            requireObjectiveId: obj.id
          }]);
          renderActivePanel();
          if (res.ok) DOM.showToast(`${state.interfaceLanguage === 'es' ? 'Repaso programado:' : 'Review scheduled:'} ${rev.dueDate}`);
        }
        return;
      }

      // Receipt sample button
      if (e.target.id === 'loadSampleReceiptBtn') {
        const ta = document.getElementById('receiptJsonInput');
        if (ta) ta.value = RECEIPT.getSampleReceiptJson(state.interfaceLanguage);
        return;
      }

      // Receipt parent actions (confirm / correct / reject)
      const recBtn = e.target.closest('[data-receipt-action]');
      if (recBtn) {
        const rid = recBtn.dataset.receiptId;
        const action = recBtn.dataset.receiptAction;
        const rec = state.passport.receipts.find(r => r.id === rid);
        if (!rec) return;
        if (action === 'confirm' || action === 'reject') {
          editingReceiptId = null;
          const nextStatus = action === 'confirm' ? 'parent_confirmed' : 'rejected';
          const res = await runMutation([{
            type: 'update',
            store: 'receipts',
            id: rec.id,
            expectedRev: rec._rev || 0,
            patch: { verificationStatus: nextStatus }
          }]);
          renderActivePanel();
          if (res.ok) DOM.showToast(t(action === 'confirm' ? 'passport.receiptStatusConfirmed' : 'passport.receiptStatusRejected'));
        } else if (action === 'correct') {
          editingReceiptId = rid;
          renderActivePanel();
        }
        return;
      }
      if (e.target.closest('[data-cancel-correct]')) {
        editingReceiptId = null;
        renderActivePanel();
        return;
      }

      // Save review intervals (pref only — never rewrites IndexedDB!)
      if (e.target.id === 'saveIntervalsBtn') {
        const inp = document.getElementById('reviewIntervalsInput');
        if (inp) {
          state.reviewIntervals = SCHEDULER.parseIntervals(inp.value);
          store.savePrefsOnly();
          renderActivePanel();
          DOM.showToast(`${state.interfaceLanguage === 'es' ? 'Intervalos guardados:' : 'Intervals saved:'} ${state.reviewIntervals.join(', ')}d`);
        }
        return;
      }

      // Review item actions (Launch prompt / Goto Verify / Done / Snooze / Archive)
      const launchRev = e.target.closest('[data-launch-review]');
      if (launchRev) {
        const rev = state.passport.reviews.find(r => r.id === launchRev.dataset.launchReview);
        if (rev) {
          state.startMode = 'quick';
          state.quickStart.scenarioId = 'review-previous';
          state.quickStart.topic = rev.title;
          state.quickStart.duration = '10 minutes';
          state.promptOverride = null;
          navigate('start', { scrollToId: 'sessionWorkspace' });
        }
        return;
      }
      const gotoVer = e.target.closest('[data-goto-verify]');
      if (gotoVer) {
        navigate('passport', { scrollToId: 'verifyPanel' });
        return;
      }
      const doneRev = e.target.closest('[data-review-done]');
      if (doneRev) {
        const rev = state.passport.reviews.find(r => r.id === doneRev.dataset.reviewDone);
        if (rev) {
          const todayIso = SCHEDULER.toIsoDate(new Date());
          const next = SCHEDULER.computeNextReview({
            intervals: state.reviewIntervals,
            todayIso,
            stepIndex: rev.stepIndex,
            outcome: 'independent'
          });
          const res = await runMutation([{
            type: 'update',
            store: 'reviews',
            id: rev.id,
            expectedRev: rev._rev || 0,
            patch: {
              lastCompletedAt: todayIso,
              stepIndex: next.stepIndex,
              intervalDays: next.intervalDays,
              dueDate: next.dueDate,
              status: 'upcoming'
            }
          }]);
          renderActivePanel();
          if (res.ok) DOM.showToast(`${state.interfaceLanguage === 'es' ? 'Próximo repaso:' : 'Next review:'} ${next.dueDate}`);
        }
        return;
      }
      const snoozeRev = e.target.closest('[data-review-snooze]');
      if (snoozeRev) {
        const rev = state.passport.reviews.find(r => r.id === snoozeRev.dataset.reviewSnooze);
        if (rev) {
          const todayIso = SCHEDULER.toIsoDate(new Date());
          const nextDate = SCHEDULER.addDays(todayIso, 2);
          await runMutation([{
            type: 'update',
            store: 'reviews',
            id: rev.id,
            expectedRev: rev._rev || 0,
            patch: { dueDate: nextDate, status: 'rescheduled' }
          }]);
          renderActivePanel();
        }
        return;
      }
      const archRev = e.target.closest('[data-review-archive]');
      if (archRev) {
        const rev = state.passport.reviews.find(r => r.id === archRev.dataset.reviewArchive);
        if (rev) {
          await runMutation([{
            type: 'update',
            store: 'reviews',
            id: rev.id,
            expectedRev: rev._rev || 0,
            patch: { status: 'archived' }
          }]);
          renderActivePanel();
        }
        return;
      }
    });

    // Keyboard navigation on main tablist (ArrowRight / ArrowLeft / Home / End)
    document.addEventListener('keydown', e => {
      const tab = e.target.closest('[data-nav-tab]');
      if (!tab) return;
      if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
      e.preventDefault();
      const idx = SECTIONS.indexOf(tab.dataset.navTab);
      const nextIdx = e.key === 'Home' ? 0
        : e.key === 'End' ? SECTIONS.length - 1
          : (idx + (e.key === 'ArrowRight' ? 1 : -1) + SECTIONS.length) % SECTIONS.length;
      navigate(SECTIONS[nextIdx], { focusTab: true });
    });

    // Input & change listeners
    document.addEventListener('input', e => {
      const target = e.target;

      // Prompt manual edits
      if (target.id === 'generatedPromptEditor') {
        const auto = (() => {
          const prev = state.promptOverride;
          state.promptOverride = null;
          const generated = UI_START.buildActivePrompt(state);
          state.promptOverride = prev;
          return generated;
        })();
        state.promptOverride = target.value === auto ? null : target.value;
        return;
      }

      // Quick Start inputs
      if (target.dataset.qs) {
        const key = target.dataset.qs;
        state.quickStart[key] = target.type === 'checkbox' ? target.checked : target.value;
        state.promptOverride = null;
        if (target.tagName === 'INPUT' && target.type === 'text') {
          syncPromptTextareaOnly();
        } else {
          renderActivePanel();
        }
        return;
      }

      // Advanced Builder inputs
      if (target.dataset.b) {
        const key = target.dataset.b;
        state.builder[key] = target.type === 'checkbox' ? target.checked : target.value;
        if (key === 'primaryLanguage') {
          state.builder.supportLanguage = target.value === 'English' ? 'Spanish' : 'English';
        } else if (key === 'supportLanguage') {
          state.builder.primaryLanguage = target.value === 'English' ? 'Spanish' : 'English';
        } else if (key === 'selectedProfileId' && target.value) {
          const prof = state.passport.profiles.find(p => p.id === target.value);
          if (prof) {
            state.builder.grade = prof.grade || state.builder.grade;
            state.builder.tutorLanguage = prof.tutorLanguage || state.builder.tutorLanguage;
            state.builder.primaryLanguage = prof.primaryLanguage || state.builder.primaryLanguage;
            state.activeProfileId = prof.id;
          }
        }
        state.promptOverride = null;
        if (target.tagName === 'INPUT' && target.type === 'text' && key !== 'age') {
          syncPromptTextareaOnly();
        } else if (target.tagName === 'TEXTAREA' && key === 'materials') {
          syncPromptTextareaOnly();
          // Re-render only if PII warning visibility needs to change
          const hasWarn = Boolean(document.querySelector('#advancedBuilderForm .notice-danger'));
          if (hasWarn !== PROMPT_ENGINE.detectPossiblePII(state.builder.materials)) renderActivePanel();
        } else {
          renderActivePanel();
        }
        return;
      }

      // Calculator inputs
      if (target.dataset.calc) {
        const key = target.dataset.calc;
        state.calculator[key] = target.type === 'checkbox' ? target.checked : (target.type === 'number' ? Number(target.value) : target.value);
        if (key === 'aiTier' || key === 'activeMonths' || key === 'aiAllYear') {
          renderActivePanel();
        } else {
          // Update numeric totals smoothly without resetting focus
          const res = CALCULATOR.calculate(state.calculator);
          const fmt = n => CALCULATOR.formatCurrency(n, state.interfaceLanguage);
          const set = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
          set('calcHumanAnnual', fmt(res.humanOnly.annual));
          set('calcAiAnnual', fmt(res.aiOnly.annual));
          set('calcHybridAnnual', fmt(res.hybrid.annual));
          set('calcHybridDiff', fmt(res.savingsHybridVsHuman));
          set('calcAiDiff', fmt(res.savingsAiVsHuman));
        }
        return;
      }

      // Library filters
      if (target.dataset.libFilter) {
        state.libraryFilters[target.dataset.libFilter] = target.value;
        renderActivePanel();
        return;
      }

      // Intervention filters
      if (target.dataset.intFilter) {
        state.interventionFilters[target.dataset.intFilter] = target.value;
        renderActivePanel();
        return;
      }
    });

    document.addEventListener('change', async e => {
      const target = e.target;

      // Builder radios & checkboxes
      if (target.name === 'bGoal') {
        state.builder.goal = target.value;
        state.promptOverride = null;
        syncPromptTextareaOnly();
        return;
      }
      if (target.name === 'bApproach') {
        state.builder.approach = target.value;
        state.promptOverride = null;
        syncPromptTextareaOnly();
        return;
      }
      if (target.name === 'bAssist') {
        state.builder.assistance = target.value;
        state.promptOverride = null;
        syncPromptTextareaOnly();
        return;
      }
      if (target.name === 'bTutorLang') {
        state.builder.tutorLanguage = target.value;
        state.promptOverride = null;
        renderActivePanel();
        return;
      }
      if (target.name === 'bMode') {
        if (target.value === 'Let AI choose/adapt' && target.checked) {
          state.builder.modes = ['Let AI choose/adapt'];
        } else {
          const checked = [...document.querySelectorAll('input[name="bMode"]:checked')]
            .map(el => el.value)
            .filter(v => v !== 'Let AI choose/adapt');
          state.builder.modes = checked.length ? checked : ['Let AI choose/adapt'];
        }
        state.promptOverride = null;
        renderActivePanel();
        return;
      }
      if (target.name === 'bBilingualHelp') {
        state.builder.bilingualHelps = [...document.querySelectorAll('input[name="bBilingualHelp"]:checked')].map(el => el.value);
        state.promptOverride = null;
        renderActivePanel();
        return;
      }

      // Active profile switcher (Today view)
      if (target.dataset.activeProfile) {
        state.activeProfileId = target.value;
        renderActivePanel();
        return;
      }

      // Objective state change (transactional optimistic concurrency check!)
      if (target.dataset.objState) {
        const obj = state.passport.objectives.find(o => o.id === target.dataset.objState);
        if (obj) {
          await runMutation([{
            type: 'update',
            store: 'objectives',
            id: obj.id,
            expectedRev: obj._rev || 0,
            patch: { state: target.value, updatedAt: SCHEDULER.toIsoDate(new Date()) }
          }]);
          renderActivePanel();
        }
        return;
      }

      // Import JSON backup file
      if (target.id === 'importPassportFile' && target.files && target.files[0]) {
        const file = target.files[0];
        try {
          const text = await file.text();
          const parsed = STORAGE.parseBackupJson(text);
          if (!parsed.ok) {
            DOM.showToast(parsed.error, true);
            const st = document.getElementById('passportStatus');
            if (st) st.textContent = parsed.error;
          } else {
            state.pendingImport = {
              data: parsed.data,
              preview: STORAGE.previewImport(state.passport, parsed.data)
            };
            renderActivePanel();
          }
        } catch (err) {
          DOM.showToast(err.message || 'Could not read file.', true);
        }
        target.value = '';
        return;
      }
    });

    // Form submissions (Passport profiles, objectives, receipts, verifications)
    document.addEventListener('submit', async e => {
      const form = e.target;

      if (form.id === 'addProfileForm') {
        e.preventDefault();
        const fd = new FormData(form);
        const alias = String(fd.get('alias') || '').trim();
        if (!alias) return;
        const profile = {
          id: `prof_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          alias,
          grade: String(fd.get('grade') || 'Grades 3–5'),
          tutorLanguage: String(fd.get('tutorLanguage') || 'English'),
          primaryLanguage: String(fd.get('tutorLanguage')) === 'Spanish' ? 'Spanish' : 'English',
          interests: String(fd.get('interests') || '').split(',').map(s => s.trim()).filter(Boolean),
          instructionalNotes: String(fd.get('notes') || '').trim(),
          misconceptions: String(fd.get('misconceptions') || '').split(/[,;]+/).map(s => s.trim()).filter(Boolean),
          createdAt: SCHEDULER.toIsoDate(new Date())
        };
        const saveRes = await runMutation([{ type: 'create', store: 'profiles', record: profile }]);
        if (saveRes.ok) state.activeProfileId = profile.id;
        renderActivePanel();
        if (saveRes.ok) DOM.showToast(state.interfaceLanguage === 'es' ? `Perfil creado: ${alias}` : `Profile created: ${alias}`);
        return;
      }

      if (form.id === 'addObjectiveForm') {
        e.preventDefault();
        const pid = store.ensureActiveProfile();
        if (!pid) return;
        const fd = new FormData(form);
        const title = String(fd.get('title') || '').trim();
        if (!title) return;
        const obj = {
          id: `obj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          profileId: pid,
          subject: String(fd.get('subject') || 'General').trim() || 'General',
          title,
          state: String(fd.get('state') || 'not_assessed'),
          notes: String(fd.get('notes') || '').trim(),
          updatedAt: SCHEDULER.toIsoDate(new Date())
        };
        await runMutation([{ type: 'create', store: 'objectives', record: obj, requireParentProfileId: pid }]);
        renderActivePanel();
        return;
      }

      if (form.id === 'importReceiptForm') {
        e.preventDefault();
        const pid = store.ensureActiveProfile();
        if (!pid) return;
        const ta = document.getElementById('receiptJsonInput');
        const msgEl = document.getElementById('receiptValidationMsg');
        const res = RECEIPT.validateReceiptInput(ta ? ta.value : '');
        if (!res.ok) {
          if (msgEl) {
            msgEl.className = 'notice notice-danger';
            msgEl.textContent = res.errors.join(' ');
          }
          DOM.showToast(res.errors[0], true);
          return;
        }
        const saved = Object.assign({}, res.receipt, {
          id: `rec_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          profileId: pid
        });
        // NOTE: Intentionally NEVER auto-promotes objective mastery! Always stays ai_reported_unverified.
        const mutRes = await runMutation([{ type: 'create', store: 'receipts', record: saved, requireParentProfileId: pid }]);
        renderActivePanel();
        if (mutRes.ok) {
          DOM.showToast(
            res.warnings.length
              ? `${t('passport.receiptStatusUnverified')} (${res.warnings[0]})`
              : t('passport.receiptStatusUnverified')
          );
        }
        return;
      }

      if (form.id === 'manualReceiptForm') {
        e.preventDefault();
        const pid = store.ensureActiveProfile();
        if (!pid) return;
        const fd = new FormData(form);
        const raw = {
          schemaVersion: '1.0.0',
          sessionDate: SCHEDULER.toIsoDate(new Date()),
          learningObjective: String(fd.get('learningObjective') || '').trim(),
          durationMinutes: Math.max(1, Math.min(180, Math.round(Number(fd.get('durationMinutes')) || 15))),
          conceptsCovered: String(fd.get('conceptsCovered') || '').split(',').map(s => s.trim()).filter(Boolean),
          observedDifficulties: String(fd.get('observedDifficulties') || '').trim() ? [String(fd.get('observedDifficulties')).trim()] : [],
          misconceptions: [],
          assistanceLevel: String(fd.get('assistanceLevel') || 'occasional_hints'),
          independentAttempts: [],
          aiUncertainty: '',
          suggestedNextActivity: '',
          recommendedReviewDays: [1, 3, 7]
        };
        const res = RECEIPT.validateReceiptInput(raw);
        if (!res.ok) {
          DOM.showToast(res.errors[0], true);
          return;
        }
        const saved = Object.assign({}, res.receipt, {
          id: `rec_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          profileId: pid,
          source: 'manual_parent_entry',
          verificationStatus: 'parent_confirmed'
        });
        await runMutation([{ type: 'create', store: 'receipts', record: saved, requireParentProfileId: pid }]);
        renderActivePanel();
        return;
      }

      if (form.dataset.receiptCorrectForm) {
        e.preventDefault();
        const rid = form.dataset.receiptCorrectForm;
        const rec = state.passport.receipts.find(r => r.id === rid);
        const fd = new FormData(form);
        if (rec) {
          editingReceiptId = null;
          const res = await runMutation([{
            type: 'update',
            store: 'receipts',
            id: rec.id,
            expectedRev: rec._rev || 0,
            patch: {
              parentNotes: String(fd.get('parentNotes') || '').trim(),
              verificationStatus: 'parent_corrected'
            }
          }]);
          renderActivePanel();
          if (res.ok) DOM.showToast(t('passport.receiptStatusCorrected'));
        }
        return;
      }

      if (form.id === 'independentVerifyForm') {
        e.preventDefault();
        const pid = store.ensureActiveProfile();
        const fd = new FormData(form);
        const objectiveId = String(fd.get('objectiveId') || '');
        const method = String(fd.get('method') || 'comparable_problem');
        const outcome = String(fd.get('outcome') || 'independent');
        const notes = String(fd.get('notes') || '').trim();
        if (!pid || !objectiveId || !notes) return;

        const obj = state.passport.objectives.find(o => o.id === objectiveId);
        if (!obj) return;

        const todayIso = SCHEDULER.toIsoDate(new Date());
        const verRecord = {
          id: `ver_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          profileId: pid,
          objectiveId,
          date: todayIso,
          method,
          outcome,
          notes
        };

        const computeObjState = currentObj => {
          if (outcome === 'independent') {
            return (method === 'delayed_retrieval' || currentObj.state === 'independently_demonstrated' || currentObj.state === 'review_due')
              ? 'retention_verified'
              : 'independently_demonstrated';
          }
          if (outcome === 'partial_hints') return 'occasional_hints';
          if (outcome === 'assisted') return 'substantial_assistance';
          return 'needs_instruction';
        };

        const ops = [
          {
            type: 'create',
            store: 'verifications',
            record: verRecord,
            requireParentProfileId: pid,
            requireObjectiveId: objectiveId
          },
          {
            type: 'update',
            store: 'objectives',
            id: objectiveId,
            expectedRev: obj._rev || 0,
            transform: currentObj => Object.assign({}, currentObj, {
              state: computeObjState(currentObj),
              updatedAt: todayIso
            })
          },
          {
            type: 'upsertReviewForObjective',
            profileId: pid,
            objectiveId,
            buildReview: (existingRev, liveObj) => {
              const next = SCHEDULER.computeNextReview({
                intervals: state.reviewIntervals,
                todayIso,
                stepIndex: existingRev ? existingRev.stepIndex : 0,
                outcome
              });
              if (existingRev) {
                return Object.assign({}, existingRev, {
                  stepIndex: next.stepIndex,
                  intervalDays: next.intervalDays,
                  dueDate: next.dueDate,
                  lastCompletedAt: todayIso,
                  status: 'upcoming'
                });
              }
              return {
                id: `rev_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                profileId: pid,
                objectiveId,
                title: liveObj.title,
                createdAt: todayIso,
                dueDate: next.dueDate,
                stepIndex: next.stepIndex,
                intervalDays: next.intervalDays,
                status: 'upcoming',
                lastCompletedAt: todayIso
              };
            }
          }
        ];

        const mutRes = await runMutation(ops);
        renderActivePanel();
        if (mutRes.ok) {
          DOM.showToast(state.interfaceLanguage === 'es' ? 'Verificación independiente registrada.' : 'Independent verification recorded.');
        }
      }
    });
  }

  async function boot() {
    const params = new URLSearchParams(location.search || '');
    const urlLang = params.get('lang') === 'es' ? 'es' : (params.get('lang') === 'en' ? 'en' : null);
    await store.init(urlLang);

    const hash = (location.hash || '').replace(/^#/, '');
    if (hash) {
      if (LEGACY_ROUTES[hash]) {
        const mapped = LEGACY_ROUTES[hash];
        state.activeSection = mapped.section;
        if (mapped.startMode) state.startMode = mapped.startMode;
        if (mapped.toolkitTab) state.toolkitTab = mapped.toolkitTab;
        if (mapped.guidanceTab) state.guidanceTab = mapped.guidanceTab;
      } else if (SECTIONS.includes(hash)) {
        state.activeSection = hash;
      }
    }

    wireEvents();
    store.subscribe((_, reason) => {
      if (reason === 'sync' || reason === 'conflict') renderActivePanel();
    });
    renderAll();

    // Expose deterministic test hooks (per Junkdrawer testing convention)
    root.__AI_PLAYBOOK_TEST__ = {
      go: (id, focusTab) => navigate(id, { focusTab: Boolean(focusTab), scrollTop: false }),
      setInterfaceLanguage,
      getInterfaceLanguage: () => state.interfaceLanguage,
      generate: () => UI_START.buildActivePrompt(state),
      promptCount: CATALOG.PROMPTS.length,
      state,
      store,
      modules: { I18N, CATALOG, CONTENT, EXPLORE, PROMPT_ENGINE, CALCULATOR, RECEIPT, SCHEDULER, STORAGE, DOM },
      importBackupText: raw => {
        const parsed = STORAGE.parseBackupJson(raw);
        if (!parsed.ok) return parsed;
        state.pendingImport = { data: parsed.data, preview: STORAGE.previewImport(state.passport, parsed.data) };
        renderActivePanel();
        return { ok: true, preview: state.pendingImport.preview };
      },
      exportBackupText: () => STORAGE.buildExportPayload(state.passport),
      exportBackupTextAsync: () => store.exportConsistentSnapshot(),
      renderAll
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})(window);
