/* AI Learning Playbook — Today's Activities & Learning Passport Views (Phase 3) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(
      require('./i18n.js'),
      require('./scheduler.js'),
      require('./prompt-engine.js'),
      require('./explore-data.js'),
      require('./dom-utils.js')
    );
  } else {
    root.AIP = root.AIP || {};
    root.AIP.UI_PASSPORT = factory(
      root.AIP.I18N,
      root.AIP.SCHEDULER,
      root.AIP.PROMPT_ENGINE,
      root.AIP.EXPLORE,
      root.AIP.DOM
    );
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (I18N, SCHEDULER, ENGINE, EXPLORE, DOM) {
  'use strict';

  const { esc } = DOM;

  const OBJECTIVE_STATES = [
    'not_assessed',
    'needs_instruction',
    'substantial_assistance',
    'occasional_hints',
    'independently_demonstrated',
    'retention_verified',
    'review_due'
  ];

  const VERIFY_METHODS = [
    'comparable_problem',
    'own_words',
    'unfamiliar_application',
    'delayed_retrieval',
    'parent_demonstration',
    'offline_check'
  ];

  const VERIFY_OUTCOMES = [
    'independent',
    'partial_hints',
    'assisted',
    'forgotten'
  ];

  function renderProfileSelector(state, lang) {
    const t = k => I18N.get(lang, k);
    const profiles = state.passport.profiles || [];
    if (!profiles.length) return '';
    return `
      <div class="field" style="max-width:340px">
        <label for="activeProfileSelect">${esc(t('today.activeLearner'))}</label>
        <select id="activeProfileSelect" data-active-profile="1">
          ${profiles.map(p => `<option value="${esc(p.id)}" ${p.id === state.activeProfileId ? 'selected' : ''}>${esc(p.alias)} · ${esc(p.grade)}</option>`).join('')}
        </select>
      </div>
    `;
  }

  function renderToday(state) {
    const lang = state.interfaceLanguage;
    const t = k => I18N.get(lang, k);
    const profiles = state.passport.profiles || [];
    const activeId = state.activeProfileId || (profiles[0] ? profiles[0].id : '');
    const todayIso = SCHEDULER.toIsoDate(new Date());

    const reviews = (state.passport.reviews || []).filter(r => !activeId || r.profileId === activeId);
    const buckets = SCHEDULER.bucketReviews(reviews, todayIso);
    const projects = (state.passport.projects || []).filter(p => !activeId || p.profileId === activeId);
    const gpIdeas = EXPLORE.ACTIVITIES.filter(a => a.category === 'grandparent' || a.category === 'curiosity').slice(0, 3);
    const stages = t('explore.projectStages') || [];

    const renderReviewCard = r => `
      <article class="record-row">
        <div class="record-head">
          <div>
            <strong>${esc(r.title)}</strong>
            <div class="hint">${esc(r.dueDate)} · ${esc(t('passport.reviewStatuses.' + r.computedStatus))}</div>
          </div>
          <span class="badge ${r.computedStatus === 'overdue' ? 'badge-warn' : 'badge-mint'}">${esc(r.intervalDays)}d</span>
        </div>
        <div class="actions">
          <button type="button" class="copy-btn btn-sm" data-launch-review="${esc(r.id)}">${esc(t('today.startReviewPrompt'))}</button>
          <button type="button" class="secondary btn-sm" data-goto-verify="${esc(r.objectiveId || '')}">${esc(t('today.runCheckBtn'))}</button>
          <button type="button" class="ghost-btn btn-sm" data-review-done="${esc(r.id)}">${esc(t('today.markDoneBtn'))}</button>
          <button type="button" class="ghost-btn btn-sm" data-review-snooze="${esc(r.id)}">${esc(t('today.snoozeBtn'))}</button>
        </div>
      </article>
    `;

    const dueList = [...buckets.due_today, ...buckets.overdue];
    const upcomingList = [...buckets.upcoming, ...buckets.rescheduled].slice(0, 5);

    return `
      <div class="section-head">
        <span class="eyebrow">${esc(t('today.eyebrow'))}</span>
        <h1 class="section-title">${esc(t('today.title'))}</h1>
        <p class="lede">${esc(t('today.lede'))}</p>
      </div>

      ${!profiles.length ? `
        <div class="card-soft stack" style="margin-bottom:24px">
          <h3>${esc(t('today.guestNoticeTitle'))}</h3>
          <p style="margin:0">${esc(t('today.guestNoticeBody'))}</p>
          <div class="actions">
            <button type="button" class="primary btn-sm" data-go-section="passport">${esc(t('today.enablePassportBtn'))}</button>
            <button type="button" class="secondary btn-sm" data-load-demo="1">${esc(t('today.loadDemoBtn'))}</button>
          </div>
        </div>
      ` : `<div style="margin-bottom:20px">${renderProfileSelector(state, lang)}</div>`}

      <div class="passport-grid">
        <div class="stack">
          <div class="card stack">
            <h3>${esc(t('today.dueTodayTitle'))} (${dueList.length})</h3>
            ${dueList.length ? dueList.map(renderReviewCard).join('') : `<p class="hint" style="margin:0">${esc(t('today.noDue'))}</p>`}
          </div>

          <div class="card stack">
            <h3>${esc(t('today.upcomingTitle'))} (${upcomingList.length})</h3>
            ${upcomingList.length ? upcomingList.map(renderReviewCard).join('') : `<p class="hint" style="margin:0">—</p>`}
          </div>
        </div>

        <div class="stack">
          <div class="card stack">
            <h3>${esc(t('today.activeProjectsTitle'))}</h3>
            ${projects.length ? projects.map(pr => `
              <article class="record-row">
                <div class="record-head">
                  <strong>${esc(pr.title)}</strong>
                  <span class="badge">${esc(stages[pr.stageIndex] || stages[0] || '')}</span>
                </div>
                ${pr.notes ? `<p class="hint" style="margin:0">${esc(pr.notes)}</p>` : ''}
                <div class="stage-track">
                  ${stages.map((st, idx) => `<span class="stage-pill ${idx < pr.stageIndex ? 'done' : idx === pr.stageIndex ? 'current' : ''}">${esc(st)}</span>`).join('')}
                </div>
                <div class="actions">
                  <button type="button" class="ghost-btn btn-sm" data-advance-project="${esc(pr.id)}">${lang === 'es' ? 'Avanzar etapa →' : 'Advance stage →'}</button>
                </div>
              </article>
            `).join('') : `<p class="hint" style="margin:0">${esc(t('today.noProjects'))}</p>`}
          </div>

          <div class="card stack">
            <h3>${esc(t('today.quickIdeasTitle'))}</h3>
            ${gpIdeas.map(act => `
              <article class="record-row">
                <div class="record-head">
                  <strong>${esc(act[lang].title)}</strong>
                  <span class="tag">${esc(act.duration)} ${esc(t('common.minutes'))}</span>
                </div>
                <p class="hint" style="margin:0">${esc(act[lang].subtitle)}</p>
                <div class="actions">
                  <button type="button" class="secondary btn-sm" data-use-explore="${esc(act.id)}">${esc(t('explore.useActivityBtn'))}</button>
                </div>
              </article>
            `).join('')}
          </div>
        </div>
      </div>
    `;
  }

  function renderPassport(state) {
    const lang = state.interfaceLanguage;
    const t = k => I18N.get(lang, k);
    const loopSteps = t('passport.loopSteps') || [];
    const profiles = state.passport.profiles || [];
    const activeId = state.activeProfileId || (profiles[0] ? profiles[0].id : '');
    const activeProfile = profiles.find(p => p.id === activeId) || null;

    const objectives = (state.passport.objectives || []).filter(o => o.profileId === activeId);
    const receipts = (state.passport.receipts || []).filter(r => r.profileId === activeId);
    const verifications = (state.passport.verifications || []).filter(v => v.profileId === activeId);
    const reviews = (state.passport.reviews || []).filter(r => r.profileId === activeId);
    const todayIso = SCHEDULER.toIsoDate(new Date());

    const st = state.storage;
    const storageBanner = !st.available
      ? `<div class="notice notice-danger" id="storageStatusBanner"><strong>${esc(t('passport.storageUnavailableTitle'))}</strong><p style="margin:6px 0 0">${esc(t('passport.storageUnavailableDesc'))}</p></div>`
      : st.optIn
        ? `<div class="notice notice-info" id="storageStatusBanner"><strong>${esc(t('passport.storageOnTitle'))}</strong><p style="margin:6px 0 0">${esc(t('passport.storageOnDesc'))}</p></div>`
        : `<div class="notice" id="storageStatusBanner"><strong>${esc(t('passport.storageOffTitle'))}</strong><p style="margin:6px 0 0">${esc(t('passport.storageOffDesc'))}</p>${st.hasSavedSnapshot ? `<p style="margin:6px 0 0;font-weight:700">${esc(t('passport.storagePausedNote'))}</p>` : ''}</div>`;
    const localizedErr = st.lastErrorCode && t('passport.conflictMessages.' + st.lastErrorCode)
      ? t('passport.conflictMessages.' + st.lastErrorCode)
      : st.lastError;
    const storageErrorBanner = localizedErr
      ? `<div class="notice notice-danger" id="storageErrorBanner" role="alert" data-error-code="${esc(st.lastErrorCode || '')}">${esc(localizedErr)}</div>`
      : '';

    const formatGrade = g => (lang === 'es' ? String(g || '').replace('Grades ', 'Grados ') : g);
    const formatAssist = code => t('passport.assistanceLabels.' + code) || code;

    const importPreviewHtml = state.pendingImport ? `
      <div class="card stack" id="importPreviewBox" style="border:2px solid var(--forest)">
        <h4>${esc(t('passport.importPreviewTitle'))}</h4>
        <div class="tags">
          ${Object.keys(state.pendingImport.preview.summary).map(col => {
            const s = state.pendingImport.preview.summary[col];
            const colLabel = t('passport.collections.' + col) || col;
            const conflictTxt = s.conflicts ? `, ${s.conflicts} ${t('passport.importConflictLabel')}` : '';
            return `<span class="badge">${esc(colLabel)}: +${s.additions} (${s.duplicates} ${esc(t('passport.importDupLabel'))}${esc(conflictTxt)})</span>`;
          }).join('')}
        </div>
        <div class="actions">
          <button type="button" class="primary btn-sm" id="confirmImportMerge">${esc(t('passport.importMergeBtn'))}</button>
          <button type="button" class="danger-btn btn-sm" id="confirmImportReplace">${esc(t('passport.importReplaceBtn'))}</button>
          <button type="button" class="ghost-btn btn-sm" id="cancelImportBtn">${esc(t('common.cancel'))}</button>
        </div>
      </div>
    ` : '';

    return `
      <div class="section-head">
        <span class="eyebrow">${esc(t('passport.eyebrow'))}</span>
        <h1 class="section-title">${esc(t('passport.title'))}</h1>
        <p class="lede">${esc(t('passport.lede'))}</p>
      </div>

      <div class="stack-lg">
        <!-- 6-Step Learning Loop -->
        <div class="stack" style="gap:10px">
          <h3>${esc(t('passport.loopTitle'))}</h3>
          <div class="loop-grid">
            ${loopSteps.map((step, idx) => `
              <div class="loop-step ${idx === 3 ? 'is-verify' : ''}">
                <span class="loop-num">${esc(step.num)}</span>
                <strong>${esc(step.title)}</strong>
                <span class="hint" style="font-size:0.82rem">${esc(step.desc)}</span>
              </div>
            `).join('')}
          </div>
        </div>

        <!-- Optional Storage & Portability Card -->
        <div class="card stack">
          <h3>${esc(t('passport.storageHeading'))}</h3>
          ${storageBanner}
          ${storageErrorBanner}
          <p class="hint" style="margin:0">${esc(t('passport.storageCaveat'))}</p>
          <div class="actions">
            ${st.available && !st.optIn ? `<button type="button" class="primary btn-sm" id="optInStorageBtn">${esc(t('passport.optInBtn'))}</button>` : ''}
            ${st.available && st.optIn ? `<button type="button" class="secondary btn-sm" id="optOutStorageBtn">${esc(t('passport.optOutBtn'))}</button>` : ''}
            <button type="button" class="secondary btn-sm" data-load-demo="1">${esc(t('passport.demoBtn'))}</button>
            <button type="button" class="secondary btn-sm" id="exportPassportBtn">${esc(t('passport.exportBtn'))}</button>
            <label class="secondary btn-sm" style="cursor:pointer">
              ${esc(t('passport.importBtn'))}
              <input type="file" id="importPassportFile" accept="application/json,.json" class="sr-only">
            </label>
            <button type="button" class="danger-btn btn-sm" id="resetAllDataBtn">${esc(t('passport.resetAllBtn'))}</button>
          </div>
          ${importPreviewHtml}
          <div id="passportStatus" class="hint" role="status" aria-live="polite" style="font-weight:700;color:var(--forest)"></div>
        </div>

        <!-- Profiles + Objectives -->
        <div class="passport-grid">
          <div class="card stack">
            <h3>${esc(t('passport.profilesTitle'))}</h3>
            <p class="hint" style="margin:0">${esc(t('passport.profilesHint'))}</p>

            ${profiles.length ? `
              <div class="stack" style="gap:10px">
                ${profiles.map(p => `
                  <article class="record-row" style="${p.id === activeId ? 'border-color:var(--forest);background:var(--surface-soft)' : ''}">
                    <div class="record-head">
                      <div>
                        <strong>${esc(p.alias)}</strong>
                        <div class="hint">${esc(formatGrade(p.grade))} · ${esc((ENGINE.TUTOR_LANGUAGES.find(x => x.value === (p.tutorLanguage || 'English'))?.[lang]?.[0]) || p.tutorLanguage || 'English')}</div>
                      </div>
                      <div class="actions">
                        <button type="button" class="secondary btn-sm" data-select-profile="${esc(p.id)}" aria-pressed="${p.id === activeId}">${p.id === activeId ? (lang === 'es' ? 'Activo' : 'Active') : (lang === 'es' ? 'Seleccionar' : 'Select')}</button>
                        <button type="button" class="danger-btn btn-sm" data-delete-profile="${esc(p.id)}">${esc(t('passport.deleteProfileBtn'))}</button>
                      </div>
                    </div>
                    ${p.interests && p.interests.length ? `<div class="tags">${p.interests.map(x => `<span class="tag">${esc(x)}</span>`).join('')}</div>` : ''}
                    ${p.instructionalNotes ? `<p class="hint" style="margin:0">${esc(p.instructionalNotes)}</p>` : ''}
                    ${p.misconceptions && p.misconceptions.length ? `<p class="hint" style="margin:0;color:var(--warn-ink)"><strong>${lang === 'es' ? 'Vigilar:' : 'Watch:'}</strong> ${esc(p.misconceptions.join('; '))}</p>` : ''}
                  </article>
                `).join('')}
              </div>
            ` : ''}

            <form id="addProfileForm" class="stack" style="gap:10px;border-top:1px solid var(--line);padding-top:14px">
              <div class="form-grid">
                <div class="field">
                  <label for="profAlias">${esc(t('passport.aliasLabel'))}</label>
                  <input id="profAlias" name="alias" type="text" required maxlength="60" placeholder="${esc(t('passport.aliasPlaceholder'))}">
                </div>
                <div class="field">
                  <label for="profGrade">${esc(t('builder.grade'))}</label>
                  <select id="profGrade" name="grade">
                    ${ENGINE.GRADES.map(g => `<option value="${esc(g)}">${esc(lang === 'es' ? g.replace('Grades ', 'Grados ') : g)}</option>`).join('')}
                  </select>
                </div>
                <div class="field">
                  <label for="profLang">${esc(t('startModes.quickTutorLang'))}</label>
                  <select id="profLang" name="tutorLanguage">
                    ${ENGINE.TUTOR_LANGUAGES.map(l => `<option value="${esc(l.value)}">${esc(l[lang][0])}</option>`).join('')}
                  </select>
                </div>
                <div class="field">
                  <label for="profInterests">${esc(t('passport.interestsLabel'))}</label>
                  <input id="profInterests" name="interests" type="text" maxlength="160" placeholder="${esc(t('passport.interestsPlaceholder'))}">
                </div>
                <div class="field full">
                  <label for="profNotes">${esc(t('passport.prefsLabel'))}</label>
                  <input id="profNotes" name="notes" type="text" maxlength="240" placeholder="${esc(t('passport.prefsPlaceholder'))}">
                </div>
                <div class="field full">
                  <label for="profMisconceptions">${esc(t('passport.misconceptionsLabel'))}</label>
                  <input id="profMisconceptions" name="misconceptions" type="text" maxlength="240" placeholder="${esc(t('passport.misconceptionsPlaceholder'))}">
                </div>
              </div>
              <div>
                <button type="submit" class="primary btn-sm">${esc(t('passport.addProfileBtn'))}</button>
              </div>
            </form>
          </div>

          <div class="card stack">
            <h3>${esc(t('passport.objectivesTitle'))}</h3>
            <p class="hint" style="margin:0">${esc(t('passport.objectivesHint'))}</p>
            ${!activeProfile ? `<p class="hint">${lang === 'es' ? 'Crea o selecciona un perfil de estudiante para añadir objetivos.' : 'Create or select a learner profile first to manage objectives.'}</p>` : `
              <div class="stack" style="gap:10px">
                ${objectives.map(obj => `
                  <article class="record-row">
                    <div class="record-head">
                      <div>
                        <span class="tag">${esc(obj.subject || 'General')}</span>
                        <strong style="display:block;margin-top:4px">${esc(obj.title)}</strong>
                      </div>
                      <span class="state-pill state-${esc(obj.state)}">${esc(t('passport.states.' + obj.state))}</span>
                    </div>
                    ${obj.notes ? `<p class="hint" style="margin:0">${esc(obj.notes)}</p>` : ''}
                    <div class="actions">
                      <label class="sr-only" for="objState-${esc(obj.id)}">${esc(t('passport.objState'))}</label>
                      <select id="objState-${esc(obj.id)}" data-obj-state="${esc(obj.id)}" style="min-height:36px;padding:4px 10px;border-radius:10px;border:1px solid var(--line-strong)">
                        ${OBJECTIVE_STATES.map(s => `<option value="${esc(s)}" ${obj.state === s ? 'selected' : ''}>${esc(t('passport.states.' + s))}</option>`).join('')}
                      </select>
                      <button type="button" class="ghost-btn btn-sm" data-schedule-obj="${esc(obj.id)}">${esc(t('passport.scheduleReviewBtn'))}</button>
                      <button type="button" class="danger-btn btn-sm" data-delete-obj="${esc(obj.id)}">${esc(t('common.delete'))}</button>
                    </div>
                  </article>
                `).join('')}
              </div>

              <form id="addObjectiveForm" class="stack" style="gap:10px;border-top:1px solid var(--line);padding-top:14px">
                <div class="form-grid">
                  <div class="field">
                    <label for="objSubject">${esc(t('passport.objSubject'))}</label>
                    <input id="objSubject" name="subject" type="text" maxlength="60" placeholder="${esc(t('builder.subjectPlaceholder'))}">
                  </div>
                  <div class="field">
                    <label for="objInitialState">${esc(t('passport.objState'))}</label>
                    <select id="objInitialState" name="state">
                      ${OBJECTIVE_STATES.map(s => `<option value="${esc(s)}">${esc(t('passport.states.' + s))}</option>`).join('')}
                    </select>
                  </div>
                  <div class="field full">
                    <label for="objTitle">${esc(t('passport.objTitle'))}</label>
                    <input id="objTitle" name="title" type="text" required maxlength="180" placeholder="${esc(t('passport.objTitlePlaceholder'))}">
                  </div>
                  <div class="field full">
                    <label for="objNotes">${esc(t('passport.objNotes'))}</label>
                    <input id="objNotes" name="notes" type="text" maxlength="260">
                  </div>
                </div>
                <div>
                  <button type="submit" class="primary btn-sm">${esc(t('passport.addObjectiveBtn'))}</button>
                </div>
              </form>
            `}
          </div>
        </div>

        <!-- Session Receipts + Independent Verification -->
        ${activeProfile ? `
          <div class="passport-grid">
            <div class="card stack" id="receiptsPanel">
              <h3>${esc(t('passport.receiptsTitle'))}</h3>
              <p class="hint" style="margin:0">${esc(t('passport.receiptsHint'))}</p>

              <form id="importReceiptForm" class="stack" style="gap:10px">
                <div class="field">
                  <label for="receiptJsonInput">${esc(t('passport.receiptPasteLabel'))}</label>
                  <textarea id="receiptJsonInput" rows="6" spellcheck="false" placeholder='{"schemaVersion":"1.0.0",...}'></textarea>
                </div>
                <div class="actions">
                  <button type="submit" class="primary btn-sm" id="validateReceiptBtn">${esc(t('passport.receiptValidateBtn'))}</button>
                  <button type="button" class="secondary btn-sm" id="loadSampleReceiptBtn">${esc(t('passport.receiptLoadSampleBtn'))}</button>
                </div>
                <div id="receiptValidationMsg" role="alert" aria-live="polite"></div>
              </form>

              <details style="border-top:1px solid var(--line);padding-top:12px">
                <summary style="font-weight:700;cursor:pointer">${esc(t('passport.manualReceiptTab'))}</summary>
                <form id="manualReceiptForm" class="stack" style="gap:10px;margin-top:12px">
                  <div class="form-grid">
                    <div class="field full">
                      <label for="manObj">${esc(t('passport.objTitle'))}</label>
                      <input id="manObj" name="learningObjective" type="text" required maxlength="180">
                    </div>
                    <div class="field">
                      <label for="manDur">${lang === 'es' ? 'Duración (min)' : 'Duration (min)'}</label>
                      <input id="manDur" name="durationMinutes" type="number" min="1" max="180" value="15">
                    </div>
                    <div class="field">
                      <label for="manAssist">${lang === 'es' ? 'Nivel de ayuda' : 'Assistance level'}</label>
                      <select id="manAssist" name="assistanceLevel">
                        <option value="none">${esc(formatAssist('none'))}</option>
                        <option value="occasional_hints" selected>${esc(formatAssist('occasional_hints'))}</option>
                        <option value="substantial">${esc(formatAssist('substantial'))}</option>
                        <option value="full_demo">${esc(formatAssist('full_demo'))}</option>
                      </select>
                    </div>
                    <div class="field full">
                      <label for="manConcepts">${lang === 'es' ? 'Conceptos trabajados (separados por coma)' : 'Concepts covered (comma-separated)'}</label>
                      <input id="manConcepts" name="conceptsCovered" type="text" required>
                    </div>
                    <div class="field full">
                      <label for="manNotes">${lang === 'es' ? 'Observaciones o dificultades' : 'Observations or difficulties'}</label>
                      <input id="manNotes" name="observedDifficulties" type="text">
                    </div>
                  </div>
                  <div><button type="submit" class="secondary btn-sm">${esc(t('common.save'))}</button></div>
                </form>
              </details>

              <div class="stack" style="gap:10px">
                ${receipts.map(r => {
                  const statusBadge = r.verificationStatus === 'parent_confirmed'
                    ? `<span class="badge badge-mint">${esc(t('passport.receiptStatusConfirmed'))}</span>`
                    : r.verificationStatus === 'parent_corrected'
                      ? `<span class="badge">${esc(t('passport.receiptStatusCorrected'))}</span>`
                      : r.verificationStatus === 'rejected'
                        ? `<span class="badge badge-danger">${esc(t('passport.receiptStatusRejected'))}</span>`
                        : `<span class="badge badge-warn">${esc(t('passport.receiptStatusUnverified'))}</span>`;
                  return `
                    <article class="record-row" data-receipt-id="${esc(r.id)}">
                      <div class="record-head">
                        <div>
                          <strong>${esc(r.learningObjective)}</strong>
                          <div class="hint">${esc(r.sessionDate)} · ${esc(r.durationMinutes)} ${esc(t('common.minutes'))} · ${esc(formatAssist(r.assistanceLevel))}</div>
                        </div>
                        ${statusBadge}
                      </div>
                      ${r.conceptsCovered && r.conceptsCovered.length ? `<div class="tags">${r.conceptsCovered.map(c => `<span class="tag">${esc(c)}</span>`).join('')}</div>` : ''}
                      ${r.misconceptions && r.misconceptions.length ? `<p class="hint" style="margin:0"><strong>${lang === 'es' ? 'Ideas equivocadas:' : 'Misconceptions:'}</strong> ${esc(r.misconceptions.join('; '))}</p>` : ''}
                      ${r.aiUncertainty ? `<p class="hint" style="margin:0"><strong>${lang === 'es' ? 'Incertidumbre IA:' : 'AI uncertainty:'}</strong> ${esc(r.aiUncertainty)}</p>` : ''}
                      ${r.parentNotes ? `<p class="hint" style="margin:0;color:var(--forest)"><strong>${lang === 'es' ? 'Nota del adulto:' : 'Parent note:'}</strong> ${esc(r.parentNotes)}</p>` : ''}
                      <div class="actions">
                        <button type="button" class="secondary btn-sm" data-receipt-action="confirm" data-receipt-id="${esc(r.id)}">${esc(t('common.confirm'))}</button>
                        <button type="button" class="ghost-btn btn-sm" data-receipt-action="correct" data-receipt-id="${esc(r.id)}">${lang === 'es' ? 'Corregir nota' : 'Correct note'}</button>
                        <button type="button" class="danger-btn btn-sm" data-receipt-action="reject" data-receipt-id="${esc(r.id)}">${lang === 'es' ? 'Rechazar' : 'Reject'}</button>
                      </div>
                    </article>
                  `;
                }).join('')}
              </div>
            </div>

            <!-- Independent Verification & Spaced Reviews -->
            <div class="stack">
              <div class="card stack" id="verifyPanel">
                <h3>${esc(t('passport.verifyTitle'))}</h3>
                <p class="hint" style="margin:0">${esc(t('passport.verifyHint'))}</p>

                <form id="independentVerifyForm" class="stack" style="gap:10px">
                  <div class="form-grid">
                    <div class="field full">
                      <label for="verObj">${esc(t('passport.objTitle'))}</label>
                      <select id="verObj" name="objectiveId">
                        ${objectives.length
                          ? objectives.map(o => `<option value="${esc(o.id)}">${esc(o.title)}</option>`).join('')
                          : `<option value="">${lang === 'es' ? '(Primero agrega un objetivo)' : '(Add an objective first)'}</option>`}
                      </select>
                    </div>
                    <div class="field">
                      <label for="verMethod">${lang === 'es' ? 'Tipo de comprobación sin IA' : 'Unassisted check method'}</label>
                      <select id="verMethod" name="method">
                        ${VERIFY_METHODS.map(m => `<option value="${esc(m)}">${esc(t('passport.verifyMethods.' + m))}</option>`).join('')}
                      </select>
                    </div>
                    <div class="field">
                      <label for="verOutcome">${lang === 'es' ? 'Resultado observado' : 'Observed outcome'}</label>
                      <select id="verOutcome" name="outcome">
                        ${VERIFY_OUTCOMES.map(o => `<option value="${esc(o)}">${esc(t('passport.verifyOutcomes.' + o))}</option>`).join('')}
                      </select>
                    </div>
                    <div class="field full">
                      <label for="verNotes">${lang === 'es' ? '¿Qué hizo o explicó el estudiante?' : 'What did the learner do or explain?'}</label>
                      <input id="verNotes" name="notes" type="text" maxlength="260" required placeholder="${lang === 'es' ? 'p. ej., Resolvió 3/4 + 1/6 en papel y explicó por qué usó 12.' : 'e.g. Solved 3/4 + 1/6 on paper and explained why 12 works.'}">
                    </div>
                  </div>
                  <div>
                    <button type="submit" class="primary btn-sm" ${!objectives.length ? 'disabled' : ''}>${esc(t('passport.verifySubmitBtn'))}</button>
                  </div>
                </form>

                ${verifications.length ? `
                  <div class="stack" style="gap:8px">
                    ${verifications.slice().reverse().slice(0, 5).map(v => `
                      <article class="record-row">
                        <div class="record-head">
                          <strong>${esc(t('passport.verifyMethods.' + v.method))}</strong>
                          <span class="badge ${v.outcome === 'independent' ? 'badge-mint' : 'badge-warn'}">${esc(t('passport.verifyOutcomes.' + v.outcome))}</span>
                        </div>
                        <div class="hint">${esc(v.date)} · ${esc(v.notes)}</div>
                      </article>
                    `).join('')}
                  </div>
                ` : ''}
              </div>

              <div class="card stack">
                <h3>${esc(t('passport.reviewsTitle'))}</h3>
                <p class="hint" style="margin:0">${esc(t('passport.reviewsHint'))}</p>
                <div class="form-grid" style="align-items:end">
                  <div class="field">
                    <label for="reviewIntervalsInput">${esc(t('passport.intervalsLabel'))}</label>
                    <input id="reviewIntervalsInput" type="text" value="${esc(state.reviewIntervals.join(', '))}">
                  </div>
                  <div>
                    <button type="button" class="secondary btn-sm" id="saveIntervalsBtn">${esc(t('common.save'))}</button>
                  </div>
                </div>

                <div class="stack" style="gap:8px">
                  ${reviews.map(r => {
                    const cStatus = SCHEDULER.classifyReview(r, todayIso);
                    return `
                      <article class="record-row">
                        <div class="record-head">
                          <div>
                            <strong>${esc(r.title)}</strong>
                            <div class="hint">${esc(r.dueDate)} · ${esc(t('passport.reviewStatuses.' + cStatus))} (${esc(r.intervalDays)}d)</div>
                          </div>
                          <div class="actions">
                            ${cStatus !== 'archived' ? `<button type="button" class="ghost-btn btn-sm" data-review-done="${esc(r.id)}">${esc(t('today.markDoneBtn'))}</button>` : ''}
                            ${cStatus !== 'archived' ? `<button type="button" class="ghost-btn btn-sm" data-review-snooze="${esc(r.id)}">${esc(t('today.snoozeBtn'))}</button>` : ''}
                            ${cStatus !== 'archived' ? `<button type="button" class="ghost-btn btn-sm" data-review-archive="${esc(r.id)}">${lang === 'es' ? 'Archivar' : 'Archive'}</button>` : ''}
                          </div>
                        </div>
                      </article>
                    `;
                  }).join('')}
                </div>
              </div>
            </div>
          </div>
        ` : ''}
      </div>
    `;
  }

  return {
    OBJECTIVE_STATES,
    renderToday,
    renderPassport
  };
});
