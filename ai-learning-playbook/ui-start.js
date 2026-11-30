/* AI Learning Playbook — Start Learning View (30s Quick Start + Advanced Session Builder) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(
      require('./i18n.js'),
      require('./catalog.js'),
      require('./content-research.js'),
      require('./prompt-engine.js'),
      require('./dom-utils.js')
    );
  } else {
    root.AIP = root.AIP || {};
    root.AIP.UI_START = factory(
      root.AIP.I18N,
      root.AIP.CATALOG,
      root.AIP.CONTENT,
      root.AIP.PROMPT_ENGINE,
      root.AIP.DOM
    );
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (I18N, CATALOG, CONTENT, ENGINE, DOM) {
  'use strict';

  const { esc } = DOM;

  function buildActivePrompt(state) {
    if (state.promptOverride !== null) return state.promptOverride;

    const activeProfile = state.passport.profiles.find(p => p.id === (state.builder.selectedProfileId || state.activeProfileId));
    const learnerContext = activeProfile ? {
      interests: activeProfile.interests || [],
      prefs: activeProfile.instructionalNotes || '',
      misconceptions: activeProfile.misconceptions || []
    } : null;

    if (state.startMode === 'quick') {
      const sc = CATALOG.QUICK_SCENARIOS.find(s => s.id === state.quickStart.scenarioId) || CATALOG.QUICK_SCENARIOS[0];
      return ENGINE.generateTutorPrompt({
        interfaceLanguage: state.interfaceLanguage,
        grade: state.quickStart.grade,
        topic: state.quickStart.topic,
        subject: '',
        goal: sc.defaults.goal,
        approach: sc.defaults.approach,
        assistance: sc.defaults.assistance,
        intensity: sc.defaults.intensity,
        duration: state.quickStart.duration,
        modes: sc.defaults.modes,
        tutorLanguage: state.quickStart.tutorLanguage,
        primaryLanguage: state.quickStart.tutorLanguage === 'Spanish' ? 'Spanish' : 'English',
        supportLanguage: state.quickStart.tutorLanguage === 'Spanish' ? 'English' : 'Spanish',
        supervision: 'auto',
        includeReceipt: state.quickStart.includeReceipt,
        learnerContext
      });
    }

    return ENGINE.generateTutorPrompt(Object.assign({}, state.builder, {
      interfaceLanguage: state.interfaceLanguage,
      learnerContext
    }));
  }

  function renderPromptPane(state, lang) {
    const t = (k, v) => I18N.get(lang, k, v);
    const promptText = buildActivePrompt(state);
    const tutorLang = state.startMode === 'quick' ? state.quickStart.tutorLanguage : state.builder.tutorLanguage;
    const tutorLangLabel = (ENGINE.TUTOR_LANGUAGES.find(x => x.value === tutorLang)?.[lang]?.[0]) || tutorLang;
    const uiLangLabel = lang === 'es' ? 'Español' : 'English';
    const isEdited = state.promptOverride !== null;

    const providerLinks = CONTENT.PROVIDERS.map(p => (
      `<a class="provider-pill" href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">${esc(p.name)} ↗</a>`
    )).join('');

    return `
      <aside class="result-pane" aria-label="${esc(t('promptBox.title'))}">
        <div>
          <span class="eyebrow">${esc(t('promptBox.eyebrow'))}</span>
          <h3 style="margin-top:6px">${esc(t('promptBox.title'))}</h3>
        </div>
        <div class="prompt-meta-bar">
          <span class="badge badge-mint">${esc(t('promptBox.tutorLangBadge'))} ${esc(tutorLangLabel)}</span>
          <span class="badge badge-dark">${esc(t('promptBox.uiLangBadge'))} ${esc(uiLangLabel)}</span>
          ${isEdited ? `<span class="badge badge-warn">${esc(t('promptBox.editedBadge'))}</span>` : ''}
        </div>
        <label class="sr-only" for="generatedPromptEditor">${esc(t('promptBox.title'))}</label>
        <textarea id="generatedPromptEditor" class="prompt-editor" spellcheck="false">${esc(promptText)}</textarea>
        <p class="hint" style="margin:0">${esc(t('promptBox.editableHint'))}</p>
        <div class="actions">
          <button type="button" class="copy-btn" id="copyGeneratedBtn">${esc(t('common.copyPrompt'))}</button>
          ${isEdited ? `<button type="button" class="secondary" id="regeneratePromptBtn">${esc(t('promptBox.regenerate'))}</button>` : ''}
          <button type="button" class="secondary" id="resetStartBtn">${esc(t('common.reset'))}</button>
        </div>
        <div id="builderStatus" class="status-line" role="status" aria-live="polite"></div>
        <div class="provider-launch">
          <span class="hint" style="margin:0;font-weight:700">${esc(t('promptBox.launchLabel'))}</span>
          <div class="provider-links">${providerLinks}</div>
          <p class="hint" style="margin:0;font-size:0.78rem">${esc(t('promptBox.launchNote'))}</p>
          <p class="hint" style="margin:0;font-size:0.8rem">✓ ${esc(t('promptBox.saveCheckTip'))}</p>
        </div>
      </aside>
    `;
  }

  function renderQuickStartForm(state, lang) {
    const t = (k, v) => I18N.get(lang, k, v);
    const qs = state.quickStart;
    const isYounger = qs.grade === 'K–2' || qs.grade === 'Grades 3–5';

    const scenariosHtml = CATALOG.QUICK_SCENARIOS.map(sc => `
      <button type="button" class="scenario-btn" data-quick-scenario="${esc(sc.id)}" aria-pressed="${qs.scenarioId === sc.id}">
        <span class="scenario-tag">${esc(lang === 'es' ? sc.tagEs : sc.tagEn)}</span>
        <span>${esc(lang === 'es' ? sc.es : sc.en)}</span>
      </button>
    `).join('');

    const gradeOptions = ENGINE.GRADES.map(g => {
      const label = lang === 'es' ? g.replace('Grades ', 'Grados ') : g;
      return `<option value="${esc(g)}" ${qs.grade === g ? 'selected' : ''}>${esc(label)}</option>`;
    }).join('');

    const durOptions = ENGINE.DURATIONS.map(d => (
      `<option value="${esc(d.value)}" ${qs.duration === d.value ? 'selected' : ''}>${esc(d[lang])}</option>`
    )).join('');

    const langOptions = ENGINE.TUTOR_LANGUAGES.map(l => (
      `<option value="${esc(l.value)}" ${qs.tutorLanguage === l.value ? 'selected' : ''}>${esc(l[lang][0])}</option>`
    )).join('');

    return `
      <div class="form-stack">
        <div class="card stack">
          <div>
            <span class="eyebrow">${esc(t('startModes.quickEyebrow'))}</span>
            <h2 style="margin-top:6px">${esc(t('startModes.quickTitle'))}</h2>
            <p class="lede" style="margin-top:6px">${esc(t('startModes.quickLede'))}</p>
          </div>
          <div class="stack" style="gap:10px">
            <strong>${esc(t('startModes.quickStep1'))}</strong>
            <div class="scenario-grid">${scenariosHtml}</div>
          </div>
        </div>

        <fieldset class="form-group">
          <legend>${esc(t('startModes.quickStep2'))}</legend>
          <div class="form-grid" style="margin-top:10px">
            <div class="field">
              <label for="qsGrade">${esc(t('startModes.quickGrade'))}</label>
              <select id="qsGrade" data-qs="grade">${gradeOptions}</select>
            </div>
            <div class="field">
              <label for="qsDuration">${esc(t('startModes.quickTime'))}</label>
              <select id="qsDuration" data-qs="duration">${durOptions}</select>
            </div>
            <div class="field full">
              <label for="qsTopic">${esc(t('startModes.quickTopic'))}</label>
              <input id="qsTopic" type="text" data-qs="topic" value="${esc(qs.topic)}" placeholder="${esc(t('startModes.quickTopicPlaceholder'))}">
            </div>
            <div class="field full">
              <label for="qsTutorLang">${esc(t('startModes.quickTutorLang'))}</label>
              <select id="qsTutorLang" data-qs="tutorLanguage">${langOptions}</select>
            </div>
            <div class="field full">
              <label class="checkbox-row">
                <input type="checkbox" id="qsIncludeReceipt" data-qs="includeReceipt" ${qs.includeReceipt ? 'checked' : ''}>
                <span>${esc(t('startModes.quickReceiptToggle'))}</span>
              </label>
            </div>
          </div>
          ${isYounger ? `<div class="notice notice-info" style="margin-top:14px">${esc(t('startModes.quickAdultNote'))}</div>` : ''}
          <div style="margin-top:14px">
            <button type="button" class="ghost-btn btn-sm" data-start-mode="advanced">${esc(t('startModes.quickSwitchAdvanced'))}</button>
          </div>
        </fieldset>
      </div>
    `;
  }

  function renderAdvancedBuilderForm(state, lang) {
    const t = (k, v) => I18N.get(lang, k, v);
    const b = state.builder;
    const ageCheck = ENGINE.validateAge(b.age);
    const piiFlag = ENGINE.detectPossiblePII(b.materials);
    const showBilingual = b.tutorLanguage === 'Bilingual support';
    const noBilingualSelected = showBilingual && (!b.bilingualHelps || !b.bilingualHelps.length);

    const profileSelect = state.passport.profiles.length ? `
      <div class="field full">
        <label for="bProfile">${esc(t('builder.profilePrefill'))}</label>
        <select id="bProfile" data-b="selectedProfileId">
          <option value="">${esc(t('builder.profileNone'))}</option>
          ${state.passport.profiles.map(p => `<option value="${esc(p.id)}" ${b.selectedProfileId === p.id ? 'selected' : ''}>${esc(p.alias)} (${esc(p.grade)})</option>`).join('')}
        </select>
      </div>
    ` : '';

    return `
      <form class="form-stack" id="advancedBuilderForm" novalidate>
        <div class="card">
          <span class="eyebrow">${esc(t('builder.eyebrow'))}</span>
          <h2 style="margin-top:6px">${esc(t('builder.title'))}</h2>
          <p class="lede" style="margin-top:6px">${esc(t('builder.lede'))}</p>
        </div>

        <fieldset class="form-group">
          <legend>${esc(t('builder.sec1'))}</legend>
          <div class="form-grid" style="margin-top:10px">
            ${profileSelect}
            <div class="field">
              <label for="bGrade">${esc(t('builder.grade'))}</label>
              <select id="bGrade" data-b="grade">
                ${ENGINE.GRADES.map(g => `<option value="${esc(g)}" ${b.grade === g ? 'selected' : ''}>${esc(lang === 'es' ? g.replace('Grades ', 'Grados ') : g)}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label for="bAge">${esc(t('builder.age'))} <span class="hint">${esc(t('common.optional'))}</span></label>
              <input id="bAge" type="text" inputmode="numeric" maxlength="2" data-b="age" value="${esc(b.age)}" placeholder="${esc(t('builder.agePlaceholder'))}" aria-invalid="${!ageCheck.valid}">
              ${!ageCheck.valid ? `<span class="field-error" role="alert">${esc(t('builder.ageInvalid'))}</span>` : ''}
            </div>
            <div class="field">
              <label for="bSubject">${esc(t('builder.subject'))}</label>
              <input id="bSubject" type="text" data-b="subject" value="${esc(b.subject)}" placeholder="${esc(t('builder.subjectPlaceholder'))}">
            </div>
            <div class="field">
              <label for="bTopic">${esc(t('builder.topic'))}</label>
              <input id="bTopic" type="text" data-b="topic" value="${esc(b.topic)}" placeholder="${esc(t('builder.topicPlaceholder'))}">
            </div>
            <div class="field">
              <label for="bConfidence">${esc(t('builder.confidence'))}</label>
              <select id="bConfidence" data-b="confidence">
                ${ENGINE.CONFIDENCES.map(c => `<option value="${esc(c.value)}" ${b.confidence === c.value ? 'selected' : ''}>${esc(c[lang])}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label for="bDifficulty">${esc(t('builder.difficulty'))} <span class="hint">${esc(t('common.optional'))}</span></label>
              <input id="bDifficulty" type="text" data-b="difficulty" value="${esc(b.difficulty)}" placeholder="${esc(t('builder.difficultyPlaceholder'))}">
            </div>
            <div class="field full">
              <label for="bSupervision">${esc(t('builder.supervision'))}</label>
              <select id="bSupervision" data-b="supervision">
                <option value="auto" ${b.supervision === 'auto' ? 'selected' : ''}>${esc(t('builder.supervisionAuto'))}</option>
                <option value="adult" ${b.supervision === 'adult' ? 'selected' : ''}>${esc(t('builder.supervisionAdult'))}</option>
                <option value="copilot" ${b.supervision === 'copilot' ? 'selected' : ''}>${esc(t('builder.supervisionCoPilot'))}</option>
                <option value="guided_teen" ${b.supervision === 'guided_teen' ? 'selected' : ''}>${esc(t('builder.supervisionGuidedTeen'))}</option>
              </select>
            </div>
          </div>
        </fieldset>

        <fieldset class="form-group">
          <legend>${esc(t('builder.sec2'))}</legend>
          <div class="choice-grid" style="margin-top:10px">
            ${ENGINE.GOALS.map((g, i) => `
              <div class="choice">
                <input type="radio" name="bGoal" id="bGoal${i}" value="${esc(g.value)}" ${b.goal === g.value ? 'checked' : ''}>
                <label for="bGoal${i}">${esc(g[lang])}</label>
              </div>
            `).join('')}
          </div>
        </fieldset>

        <fieldset class="form-group">
          <legend>${esc(t('builder.sec3'))}</legend>
          <div class="approach-grid" style="margin-top:10px">
            ${ENGINE.APPROACHES.map((a, i) => `
              <div class="choice">
                <input type="radio" name="bApproach" id="bApproach${i}" value="${esc(a.value)}" ${b.approach === a.value ? 'checked' : ''}>
                <label for="bApproach${i}">
                  <span class="choice-content">
                    <span class="choice-title">${esc(lang === 'es' ? a.esTitle : a.enTitle)}</span>
                    <span class="choice-desc">${esc(lang === 'es' ? a.esDesc : a.enDesc)}</span>
                  </span>
                </label>
              </div>
            `).join('')}
          </div>
          <p class="hint" style="margin:10px 0 0">${esc(t('builder.approachHint'))}</p>
        </fieldset>

        <fieldset class="form-group">
          <legend>${esc(t('builder.sec4'))}</legend>
          <div class="choice-grid" style="margin-top:10px">
            ${ENGINE.MODES.map((m, i) => `
              <div class="choice">
                <input type="checkbox" name="bMode" id="bMode${i}" value="${esc(m.value)}" ${b.modes.includes(m.value) ? 'checked' : ''}>
                <label for="bMode${i}">${esc(m[lang])}</label>
              </div>
            `).join('')}
          </div>
          <p class="hint" style="margin:10px 0 0">${esc(t('builder.modesHint'))}</p>
        </fieldset>

        <fieldset class="form-group">
          <legend>${esc(t('builder.sec5'))}</legend>
          <div class="lang-grid" style="margin-top:10px">
            ${ENGINE.TUTOR_LANGUAGES.map((l, i) => `
              <div class="choice">
                <input type="radio" name="bTutorLang" id="bTutorLang${i}" value="${esc(l.value)}" ${b.tutorLanguage === l.value ? 'checked' : ''}>
                <label for="bTutorLang${i}">
                  <span class="choice-content">
                    <span class="choice-title">${esc(l[lang][0])}</span>
                    <span class="choice-desc">${esc(l[lang][1])}</span>
                  </span>
                </label>
              </div>
            `).join('')}
          </div>
          ${showBilingual ? `
            <div class="stack" style="margin-top:16px;padding-top:16px;border-top:1px solid var(--line)">
              <h4>${esc(t('builder.bilingualHeading'))}</h4>
              <div class="choice-grid">
                ${ENGINE.BILINGUAL_HELPS.map((h, i) => `
                  <div class="choice">
                    <input type="checkbox" name="bBilingualHelp" id="bBiHelp${i}" value="${esc(h.value)}" ${b.bilingualHelps.includes(h.value) ? 'checked' : ''}>
                    <label for="bBiHelp${i}">${esc(h[lang])}</label>
                  </div>
                `).join('')}
              </div>
              ${noBilingualSelected ? `<div class="notice">${esc(t('builder.bilingualFallbackWarn'))}</div>` : ''}
              <div class="form-grid">
                <div class="field">
                  <label for="bPrimaryLang">${esc(t('builder.primaryLang'))}</label>
                  <select id="bPrimaryLang" data-b="primaryLanguage">
                    <option value="English" ${b.primaryLanguage === 'English' ? 'selected' : ''}>${lang === 'es' ? 'Inglés' : 'English'}</option>
                    <option value="Spanish" ${b.primaryLanguage === 'Spanish' ? 'selected' : ''}>${lang === 'es' ? 'Español' : 'Spanish'}</option>
                  </select>
                </div>
                <div class="field">
                  <label for="bSupportLang">${esc(t('builder.supportLang'))}</label>
                  <select id="bSupportLang" data-b="supportLanguage">
                    <option value="Spanish" ${b.supportLanguage === 'Spanish' ? 'selected' : ''}>${lang === 'es' ? 'Español' : 'Spanish'}</option>
                    <option value="English" ${b.supportLanguage === 'English' ? 'selected' : ''}>${lang === 'es' ? 'Inglés' : 'English'}</option>
                  </select>
                </div>
              </div>
              <p class="hint" style="margin:0">${esc(t('builder.bilingualHint'))}</p>
            </div>
          ` : ''}
        </fieldset>

        <fieldset class="form-group">
          <legend>${esc(t('builder.sec6'))}</legend>
          <div class="form-grid" style="margin-top:10px">
            <div class="field">
              <label for="bDuration">${esc(t('builder.duration'))}</label>
              <select id="bDuration" data-b="duration">
                ${ENGINE.DURATIONS.map(d => `<option value="${esc(d.value)}" ${b.duration === d.value ? 'selected' : ''}>${esc(d[lang])}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label for="bIntensity">${esc(t('builder.intensity'))}</label>
              <select id="bIntensity" data-b="intensity">
                ${ENGINE.INTENSITIES.map(x => `<option value="${esc(x.value)}" ${b.intensity === x.value ? 'selected' : ''}>${esc(x[lang])}</option>`).join('')}
              </select>
            </div>
            <div class="field full">
              <label for="bMaterials">${esc(t('builder.materials'))} <span class="hint">${esc(t('common.optional'))}</span></label>
              <textarea id="bMaterials" data-b="materials" placeholder="${esc(t('builder.materialsPlaceholder'))}">${esc(b.materials)}</textarea>
              ${piiFlag ? `<div class="notice notice-danger" role="alert">${esc(t('builder.piiWarning'))}</div>` : ''}
            </div>
          </div>
        </fieldset>

        <fieldset class="form-group">
          <legend>${esc(t('builder.sec7'))}</legend>
          <div class="assist-grid" style="margin-top:10px">
            ${ENGINE.ASSISTANCE.map((a, i) => `
              <div class="choice">
                <input type="radio" name="bAssist" id="bAssist${i}" value="${esc(a.value)}" ${b.assistance === a.value ? 'checked' : ''}>
                <label for="bAssist${i}">
                  <span class="choice-content">
                    <span class="choice-title">${esc(lang === 'es' ? a.esTitle : a.enTitle)}</span>
                    <span class="choice-desc">${esc(lang === 'es' ? a.esDesc : a.enDesc)}</span>
                  </span>
                </label>
              </div>
            `).join('')}
          </div>
          <p class="hint" style="margin:10px 0 12px">${esc(t('builder.assistHint'))}</p>
          <label class="checkbox-row">
            <input type="checkbox" id="bIncludeReceipt" data-b="includeReceipt" ${b.includeReceipt ? 'checked' : ''}>
            <span>
              <strong>${esc(t('builder.includeReceipt'))}</strong><br>
              <span class="hint">${esc(t('builder.includeReceiptHint'))}</span>
            </span>
          </label>
        </fieldset>
      </form>
    `;
  }

  function render(state) {
    const lang = state.interfaceLanguage;
    const t = (k, v) => I18N.get(lang, k, v);
    const five = t('hero.fiveThings') || [];

    return `
      <div class="hero">
        <div class="hero-copy">
          <span class="eyebrow">${esc(t('hero.eyebrow'))}</span>
          <h1>${esc(t('hero.titlePrefix'))}<em>${esc(t('hero.titleEmphasis'))}</em></h1>
          <p class="lede"><strong>${esc(t('hero.lede1'))}</strong></p>
          <p class="lede">${esc(t('hero.lede2'))}</p>
          <div class="actions">
            <button type="button" class="primary" data-scroll-workspace="quick">${esc(t('hero.btnQuick'))}</button>
            <button type="button" class="secondary" data-scroll-workspace="advanced">${esc(t('hero.btnAdvanced'))}</button>
            <button type="button" class="ghost-btn" data-jump-grandparent="1">${esc(t('hero.btnGrandparent'))}</button>
          </div>
          <p class="hint" style="margin:0">${esc(t('hero.portabilityNote'))}</p>
        </div>
        <aside class="hero-card" aria-label="${esc(t('hero.fiveThingsEyebrow'))}">
          <span class="eyebrow">${esc(t('hero.fiveThingsEyebrow'))}</span>
          <ol>${five.map(item => `<li>${esc(item)}</li>`).join('')}</ol>
        </aside>
      </div>

      <div id="sessionWorkspace" class="stack" style="padding-top:10px">
        <div class="subnav" role="group" aria-label="${esc(t('startModes.tabQuick'))}">
          <button type="button" class="subtab" data-start-mode="quick" aria-pressed="${state.startMode === 'quick'}">${esc(t('startModes.tabQuick'))}</button>
          <button type="button" class="subtab" data-start-mode="advanced" aria-pressed="${state.startMode === 'advanced'}">${esc(t('startModes.tabAdvanced'))}</button>
        </div>

        <div class="workspace-grid">
          <div>
            ${state.startMode === 'quick' ? renderQuickStartForm(state, lang) : renderAdvancedBuilderForm(state, lang)}
          </div>
          ${renderPromptPane(state, lang)}
        </div>
      </div>
    `;
  }

  return {
    render,
    buildActivePrompt
  };
});
