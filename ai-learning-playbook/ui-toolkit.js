/* AI Learning Playbook — Parent Toolkit View (Interventions, Voice Learning, Hybrid Cost Calculator) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(
      require('./i18n.js'),
      require('./catalog.js'),
      require('./content-research.js'),
      require('./calculator.js'),
      require('./dom-utils.js')
    );
  } else {
    root.AIP = root.AIP || {};
    root.AIP.UI_TOOLKIT = factory(
      root.AIP.I18N,
      root.AIP.CATALOG,
      root.AIP.CONTENT,
      root.AIP.CALCULATOR,
      root.AIP.DOM
    );
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (I18N, CATALOG, CONTENT, CALCULATOR, DOM) {
  'use strict';

  const { esc } = DOM;

  function renderInterventions(state, lang) {
    const t = k => I18N.get(lang, k);
    const f = state.interventionFilters;
    const list = CATALOG.filterInterventions(f, lang);

    const catOptions = CATALOG.INTERVENTION_CATEGORIES.map(c => (
      `<option value="${esc(c.id)}" ${f.category === c.id ? 'selected' : ''}>${esc(c[lang])}</option>`
    )).join('');

    const cards = list.length ? list.map(item => {
      const loc = item[lang];
      const cat = CATALOG.INTERVENTION_CATEGORIES.find(c => c.id === item.category);
      return `
        <article class="item-card">
          <div class="tags"><span class="tag">${esc(cat ? cat[lang] : item.category)}</span></div>
          <h3>${esc(loc.title)}</h3>
          <p>${esc(loc.prompt)}</p>
          <div class="card-foot">
            <button type="button" class="copy-btn btn-sm" data-copy-text="${encodeURIComponent(loc.prompt)}">${esc(t('common.copyCommand'))}</button>
          </div>
        </article>
      `;
    }).join('') : `<div class="card" style="grid-column:1/-1;text-align:center">${esc(t('common.noResults'))}</div>`;

    return `
      <div class="stack" id="toolkitInterventions">
        <div>
          <h3>${esc(t('toolkit.interventionsTitle'))}</h3>
          <p class="lede" style="margin-top:6px">${esc(t('toolkit.interventionsLede'))}</p>
        </div>
        <div class="grid-2">
          <div class="field">
            <label class="sr-only" for="interventionSearch">${esc(t('toolkit.interventionsSearch'))}</label>
            <input id="interventionSearch" type="search" data-int-filter="query" value="${esc(f.query)}" placeholder="${esc(t('toolkit.interventionsSearch'))}">
          </div>
          <div class="field">
            <label class="sr-only" for="interventionCat">${esc(t('toolkit.interventionsAllCats'))}</label>
            <select id="interventionCat" data-int-filter="category">
              <option value="">${esc(t('toolkit.interventionsAllCats'))}</option>
              ${catOptions}
            </select>
          </div>
        </div>
        <div class="grid-3">${cards}</div>
      </div>
    `;
  }

  function renderVoice(lang) {
    const t = k => I18N.get(lang, k);
    const uses = CONTENT.VOICE_USES[lang] || CONTENT.VOICE_USES.en;
    const scripts = CONTENT.VOICE_SCRIPTS[lang] || CONTENT.VOICE_SCRIPTS.en;

    return `
      <div class="stack-lg" id="toolkitVoice">
        <div class="voice-hero">
          <span class="eyebrow" style="color:var(--mint)">${esc(t('toolkit.voiceEyebrow'))}</span>
          <h2>${esc(t('toolkit.voiceTitle'))}</h2>
          <p class="lede">${esc(t('toolkit.voiceLede'))}</p>
        </div>

        <div class="stack">
          <h3>${esc(t('toolkit.voiceUsesTitle'))}</h3>
          <div class="voice-chip-grid">
            ${uses.map(u => `<div class="voice-chip">${esc(u)}</div>`).join('')}
          </div>
        </div>

        <div class="stack">
          <h3>${esc(t('toolkit.voiceScriptsTitle'))}</h3>
          <div class="grid-3">
            ${scripts.map(s => `
              <article class="item-card">
                <h3>${esc(s[0])}</h3>
                <p>“${esc(s[1])}”</p>
                <div class="card-foot">
                  <button type="button" class="copy-btn btn-sm" data-copy-text="${encodeURIComponent(s[1])}">${esc(t('common.copyStarter'))}</button>
                </div>
              </article>
            `).join('')}
          </div>
        </div>

        <div class="notice">
          <strong>${esc(t('toolkit.voiceNoteTitle'))}</strong> ${esc(t('toolkit.voiceNoteBody'))}
        </div>
      </div>
    `;
  }

  function renderCalculator(state, lang) {
    const t = k => I18N.get(lang, k);
    const c = state.calculator;
    const res = CALCULATOR.calculate(c);
    const fmt = n => CALCULATOR.formatCurrency(n, lang);
    const reasons = CONTENT.HUMAN_REASONS[lang] || CONTENT.HUMAN_REASONS.en;

    return `
      <div class="stack-lg" id="toolkitCalculator">
        <div>
          <span class="eyebrow">${esc(t('toolkit.calcEyebrow'))}</span>
          <h2 style="margin-top:6px">${esc(t('toolkit.calcTitle'))}</h2>
          <p class="lede" style="margin-top:6px">${esc(t('toolkit.calcLede'))}</p>
        </div>

        <div class="notice" role="note">
          <strong>${esc(t('toolkit.calcOutcomeDisclaimer'))}</strong>
        </div>

        <div class="calc-layout">
          <div class="calc-panel">
            <h3>${esc(t('toolkit.calcModeLabel'))}</h3>
            <div class="form-grid">
              <div class="field">
                <label for="calcRate">${esc(t('toolkit.calcHumanRate'))}</label>
                <input id="calcRate" type="number" min="0" max="1000" step="1" data-calc="hourlyRate" value="${esc(c.hourlyRate)}">
              </div>
              <div class="field">
                <label for="calcHours">${esc(t('toolkit.calcSessionHours'))}</label>
                <input id="calcHours" type="number" min="0" max="8" step="0.25" data-calc="hoursPerSession" value="${esc(c.hoursPerSession)}">
              </div>
              <div class="field">
                <label for="calcHumanSess">${esc(t('toolkit.calcHumanSessions'))}</label>
                <input id="calcHumanSess" type="number" min="0" max="21" step="0.5" data-calc="humanSessionsPerWeek" value="${esc(c.humanSessionsPerWeek)}">
              </div>
              <div class="field">
                <label for="calcHybridSess">${esc(t('toolkit.calcHybridHumanSessions'))}</label>
                <input id="calcHybridSess" type="number" min="0" max="21" step="0.25" data-calc="hybridHumanSessionsPerWeek" value="${esc(c.hybridHumanSessionsPerWeek)}">
              </div>
              <div class="field">
                <label for="calcAiTier">${esc(t('toolkit.calcAiTier'))}</label>
                <select id="calcAiTier" data-calc="aiTier">
                  <option value="free" ${c.aiTier === 'free' ? 'selected' : ''}>${esc(t('toolkit.calcAiFree'))}</option>
                  <option value="standard" ${c.aiTier === 'standard' ? 'selected' : ''}>${esc(t('toolkit.calcAiStandard'))}</option>
                  <option value="custom" ${c.aiTier === 'custom' ? 'selected' : ''}>${esc(t('toolkit.calcAiCustom'))}</option>
                </select>
              </div>
              ${c.aiTier === 'custom' ? `
                <div class="field">
                  <label for="calcAiCustom">${esc(t('toolkit.calcAiCustomPrice'))}</label>
                  <input id="calcAiCustom" type="number" min="0" max="500" step="1" data-calc="aiCustomMonthly" value="${esc(c.aiCustomMonthly)}">
                </div>
              ` : ''}
              <div class="field">
                <label for="calcMonths">${esc(t('toolkit.calcMonths'))}</label>
                <select id="calcMonths" data-calc="activeMonths">
                  <option value="9" ${Number(c.activeMonths) === 9 ? 'selected' : ''}>${esc(t('toolkit.calcMonths9'))}</option>
                  <option value="10" ${Number(c.activeMonths) === 10 ? 'selected' : ''}>${esc(t('toolkit.calcMonths10'))}</option>
                  <option value="12" ${Number(c.activeMonths) === 12 ? 'selected' : ''}>${esc(t('toolkit.calcMonths12'))}</option>
                </select>
              </div>
              <div class="field full">
                <label class="checkbox-row">
                  <input type="checkbox" id="calcAiAllYear" data-calc="aiAllYear" ${c.aiAllYear ? 'checked' : ''}>
                  <span>${esc(t('toolkit.calcAiAllYear'))}</span>
                </label>
              </div>
            </div>
          </div>

          <div class="stack">
            <div class="grid-3">
              <div class="cost-card">
                <span class="eyebrow">${esc(t('toolkit.calcHumanOnly'))}</span>
                <div class="cost-big" id="calcHumanAnnual">${esc(fmt(res.humanOnly.annual))}</div>
                <span class="hint">${esc(t('toolkit.calcPerYear'))} · ${esc(fmt(res.humanOnly.monthly))} ${esc(t('toolkit.calcPerMonth'))}</span>
              </div>
              <div class="cost-card">
                <span class="eyebrow">${esc(t('toolkit.calcAiOnly'))}</span>
                <div class="cost-big" id="calcAiAnnual">${esc(fmt(res.aiOnly.annual))}</div>
                <span class="hint">${esc(t('toolkit.calcPerYear'))} · ${esc(fmt(res.aiOnly.monthly))} ${esc(t('toolkit.calcPerMonth'))}</span>
              </div>
              <div class="cost-card featured">
                <span class="eyebrow">${esc(t('toolkit.calcHybrid'))}</span>
                <div class="cost-big" id="calcHybridAnnual">${esc(fmt(res.hybrid.annual))}</div>
                <span class="hint">${esc(t('toolkit.calcPerYear'))} · ${esc(fmt(res.hybrid.monthly))} ${esc(t('toolkit.calcPerMonth'))}</span>
              </div>
            </div>
            <div class="card-soft">
              <strong>${esc(t('toolkit.calcSavingsVsHuman'))}:</strong>
              <span id="calcHybridDiff">${esc(fmt(res.savingsHybridVsHuman))}</span> (${esc(t('toolkit.calcHybrid'))}) ·
              <span id="calcAiDiff">${esc(fmt(res.savingsAiVsHuman))}</span> (${esc(t('toolkit.calcAiOnly'))})
            </div>
            <p class="hint" style="margin:0">${esc(t('toolkit.calcSources'))}</p>
          </div>
        </div>

        <div class="card">
          <h3>${esc(t('toolkit.calcHybridHeading'))}</h3>
          <p class="lede" style="margin:8px 0 14px">${esc(t('toolkit.calcHybridLede'))}</p>
          <ul class="grid-2" style="padding-left:20px;margin:0">
            ${reasons.map(r => `<li>${esc(r)}</li>`).join('')}
          </ul>
        </div>
      </div>
    `;
  }

  function render(state) {
    const lang = state.interfaceLanguage;
    const t = k => I18N.get(lang, k);
    const tab = state.toolkitTab;

    return `
      <div class="section-head">
        <span class="eyebrow">${esc(t('toolkit.eyebrow'))}</span>
        <h1 class="section-title">${esc(t('toolkit.title'))}</h1>
        <p class="lede">${esc(t('toolkit.lede'))}</p>
      </div>

      <div class="subnav" role="group" aria-label="${esc(t('toolkit.eyebrow'))}">
        <button type="button" class="subtab" data-toolkit-tab="interventions" aria-pressed="${tab === 'interventions'}">${esc(t('toolkit.subInterventions'))}</button>
        <button type="button" class="subtab" data-toolkit-tab="voice" aria-pressed="${tab === 'voice'}">${esc(t('toolkit.subVoice'))}</button>
        <button type="button" class="subtab" data-toolkit-tab="calculator" aria-pressed="${tab === 'calculator'}">${esc(t('toolkit.subCalculator'))}</button>
      </div>

      ${tab === 'interventions' ? renderInterventions(state, lang) : ''}
      ${tab === 'voice' ? renderVoice(lang) : ''}
      ${tab === 'calculator' ? renderCalculator(state, lang) : ''}
    `;
  }

  return { render };
});
