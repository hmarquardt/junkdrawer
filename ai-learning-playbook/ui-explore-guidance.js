/* AI Learning Playbook — Explore & Discover, Prompt Library, and Research & Guidance Views */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(
      require('./i18n.js'),
      require('./catalog.js'),
      require('./content-research.js'),
      require('./explore-data.js'),
      require('./dom-utils.js')
    );
  } else {
    root.AIP = root.AIP || {};
    root.AIP.UI_EXPLORE_GUIDANCE = factory(
      root.AIP.I18N,
      root.AIP.CATALOG,
      root.AIP.CONTENT,
      root.AIP.EXPLORE,
      root.AIP.DOM
    );
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (I18N, CATALOG, CONTENT, EXPLORE, DOM) {
  'use strict';

  const { esc } = DOM;

  function localLabel(kind, value, lang) {
    if (!value) return '';
    return String(value).split(',').map(part => {
      const p = part.trim();
      const entry = CATALOG.LABEL_MAPS[kind] && CATALOG.LABEL_MAPS[kind][p];
      return entry ? entry[lang] : p;
    }).join(', ');
  }

  function renderLibrary(state) {
    const lang = state.interfaceLanguage;
    const t = (k, v) => I18N.get(lang, k, v);
    const f = state.libraryFilters;
    const list = CATALOG.filterPrompts(f, lang);

    const subjectSet = new Set();
    const goalSet = new Set();
    const modeSet = new Set();
    CATALOG.PROMPTS.forEach(p => {
      p.subjects.forEach(s => { if (s !== 'All') subjectSet.add(s); });
      goalSet.add(p.goal);
      modeSet.add(p.mode);
    });

    const cards = list.length ? list.map(p => {
      const title = lang === 'es' ? p.esTitle : p.enTitle;
      const body = lang === 'es' ? p.esBody : p.enBody;
      const gradeTag = p.grades.includes('All') ? (lang === 'es' ? 'Todos' : 'All grades') : p.grades.join(', ');
      return `
        <article class="item-card">
          <div class="tags">
            <span class="tag">${esc(gradeTag)}</span>
            <span class="tag">${esc(p.subjects.map(s => localLabel('subject', s, lang)).join(', '))}</span>
            <span class="tag">${esc(p.time)}</span>
            <span class="tag">${esc(localLabel('mode', p.mode, lang))}</span>
          </div>
          <h3>${esc(title)}</h3>
          <p>${esc(body)}</p>
          <div class="card-foot">
            <button type="button" class="copy-btn btn-sm" data-copy-text="${encodeURIComponent(body)}">${esc(t('common.copyPrompt'))}</button>
            <button type="button" class="secondary btn-sm" data-open-prompt="${esc(p.id)}">${esc(t('library.loadBuilder'))}</button>
          </div>
        </article>
      `;
    }).join('') : `<div class="card" style="grid-column:1/-1;text-align:center">${esc(t('common.noResults'))}</div>`;

    return `
      <div class="section-head">
        <span class="eyebrow">${esc(t('library.eyebrow'))}</span>
        <h1 class="section-title">${esc(t('library.title'))}</h1>
        <p class="lede">${esc(t('library.lede'))}</p>
      </div>

      <div class="filter-bar" role="search" aria-label="${esc(t('library.eyebrow'))}">
        <input id="libQuery" type="search" data-lib-filter="query" value="${esc(f.query)}" placeholder="${esc(t('library.searchPlaceholder'))}" aria-label="${esc(t('library.searchPlaceholder'))}">
        <select id="libGrade" data-lib-filter="grade" aria-label="${esc(t('library.allGrades'))}">
          <option value="">${esc(t('library.allGrades'))}</option>
          ${['K–2', '3–5', '6–8', '9–12'].map(g => `<option value="${esc(g)}" ${f.grade === g ? 'selected' : ''}>${esc(g)}</option>`).join('')}
        </select>
        <select id="libSubject" data-lib-filter="subject" aria-label="${esc(t('library.allSubjects'))}">
          <option value="">${esc(t('library.allSubjects'))}</option>
          ${[...subjectSet].sort().map(s => `<option value="${esc(s)}" ${f.subject === s ? 'selected' : ''}>${esc(localLabel('subject', s, lang))}</option>`).join('')}
        </select>
        <select id="libGoal" data-lib-filter="goal" aria-label="${esc(t('library.allGoals'))}">
          <option value="">${esc(t('library.allGoals'))}</option>
          ${[...goalSet].sort().map(g => `<option value="${esc(g)}" ${f.goal === g ? 'selected' : ''}>${esc(localLabel('goal', g, lang))}</option>`).join('')}
        </select>
        <select id="libMode" data-lib-filter="mode" aria-label="${esc(t('library.allModes'))}">
          <option value="">${esc(t('library.allModes'))}</option>
          ${[...modeSet].sort().map(m => `<option value="${esc(m)}" ${f.mode === m ? 'selected' : ''}>${esc(localLabel('mode', m, lang))}</option>`).join('')}
        </select>
        <select id="libTime" data-lib-filter="time" aria-label="${esc(t('library.anyTime'))}">
          <option value="">${esc(t('library.anyTime'))}</option>
          ${['5 min', '10 min', '15 min', '20+ min'].map(tm => `<option value="${esc(tm)}" ${f.time === tm ? 'selected' : ''}>${esc(tm)}</option>`).join('')}
        </select>
      </div>

      <p class="hint" id="libraryCount" role="status" style="font-family:var(--font-mono);margin:6px 0 16px">${esc(t('library.showing', { n: list.length, total: CATALOG.PROMPTS.length }))}</p>
      <div class="grid-3" id="promptGrid">${cards}</div>
    `;
  }

  function renderExplore(state) {
    const lang = state.interfaceLanguage;
    const t = k => I18N.get(lang, k);
    const cat = state.exploreCategory || 'all';
    const gpDur = state.gpDuration || '';
    const cats = ['all', 'grandparent', 'curiosity', 'critical', 'realworld', 'projects', 'ailiteracy', 'enrichment'];
    const list = EXPLORE.filterActivities(cat, gpDur);

    return `
      <div class="section-head">
        <span class="eyebrow">${esc(t('explore.eyebrow'))}</span>
        <h1 class="section-title">${esc(t('explore.title'))}</h1>
        <p class="lede">${esc(t('explore.lede'))}</p>
      </div>

      <div class="subnav" role="group" aria-label="${esc(t('explore.eyebrow'))}">
        ${cats.map(c => `
          <button type="button" class="subtab" data-explore-cat="${esc(c)}" aria-pressed="${cat === c}">${esc(t('explore.cats.' + c))}</button>
        `).join('')}
      </div>

      ${cat === 'grandparent' || cat === 'all' ? `
        <div class="gp-banner" style="margin-bottom:22px">
          <span class="eyebrow">${esc(t('explore.cats.grandparent'))}</span>
          <h3>${esc(t('explore.grandparentBannerTitle'))}</h3>
          <p style="margin:0;max-width:74ch">${esc(t('explore.grandparentBannerBody'))}</p>
          ${cat === 'grandparent' ? `
            <div class="actions">
              <button type="button" class="subtab btn-sm" data-gp-dur="" aria-pressed="${gpDur === ''}">${esc(t('explore.gpFilterAll'))}</button>
              <button type="button" class="subtab btn-sm" data-gp-dur="10" aria-pressed="${gpDur === '10'}">${esc(t('explore.gpFilter10'))}</button>
              <button type="button" class="subtab btn-sm" data-gp-dur="20" aria-pressed="${gpDur === '20'}">${esc(t('explore.gpFilter20'))}</button>
              <button type="button" class="subtab btn-sm" data-gp-dur="30" aria-pressed="${gpDur === '30'}">${esc(t('explore.gpFilter30'))}</button>
            </div>
          ` : `
            <div><button type="button" class="primary btn-sm" data-explore-cat="grandparent">${esc(t('explore.cats.grandparent'))} (10 / 20 / 30 min) →</button></div>
          `}
        </div>
      ` : ''}

      <div class="grid-2">
        ${list.map(act => {
          const loc = act[lang];
          return `
            <article class="card stack" style="gap:12px">
              <div class="tags">
                <span class="badge badge-mint">${esc(t('explore.cats.' + act.category))}</span>
                <span class="tag">${esc(act.duration)} ${esc(t('common.minutes'))}</span>
                <span class="tag">${esc(act.grades.map(g => lang === 'es' ? g.replace('Grades ', 'Grados ') : g).join(', '))}</span>
              </div>
              <div>
                <h3>${esc(loc.title)}</h3>
                <p class="hint" style="margin:4px 0 0">${esc(loc.subtitle)}</p>
              </div>
              <ol style="margin:0;padding-left:20px;display:grid;gap:6px;font-size:0.93rem">
                ${loc.steps.map(s => `<li>${esc(s)}</li>`).join('')}
              </ol>
              <div class="actions" style="margin-top:auto">
                <button type="button" class="copy-btn btn-sm" data-copy-text="${encodeURIComponent(loc.prompt)}">${esc(t('common.copyPrompt'))}</button>
                <button type="button" class="secondary btn-sm" data-use-explore="${esc(act.id)}">${esc(t('explore.useActivityBtn'))}</button>
                ${act.isProject ? `<button type="button" class="ghost-btn btn-sm" data-start-project="${esc(act.id)}">${esc(t('explore.startProjectBtn'))}</button>` : ''}
              </div>
            </article>
          `;
        }).join('')}
      </div>
    `;
  }

  function renderGuidance(state) {
    const lang = state.interfaceLanguage;
    const t = k => I18N.get(lang, k);
    const tab = state.guidanceTab || 'research';

    let body = '';

    if (tab === 'research') {
      const esPolicy = CONTENT.POLICY_BETS.elSalvador[lang];
      const nycPolicy = CONTENT.POLICY_BETS.nyc[lang];
      body = `
        <div class="stack-lg" id="guidanceResearch">
          <div class="card-soft">
            <strong>${esc(t('guidance.evidenceLegendTitle'))}:</strong>
            <span class="badge badge-mint" style="margin-left:8px">${esc(t('guidance.tierPeerReviewed'))}</span>
            <span class="badge badge-warn" style="margin-left:6px">${esc(t('guidance.tierPreprint'))}</span>
            <span class="badge" style="margin-left:6px">${esc(t('guidance.tierPolicy'))}</span>
          </div>

          <div class="stack">
            <h3>${esc(t('guidance.principlesTitle'))}</h3>
            <div class="grid-3">
              ${CONTENT.LEARNING_PRINCIPLES.map(p => `
                <article class="card" style="padding:18px">
                  <h4>${esc(p[lang][0])}</h4>
                  <p class="hint" style="margin:6px 0 0">${esc(p[lang][1])}</p>
                </article>
              `).join('')}
            </div>
          </div>

          <div class="stack">
            <h3>${esc(t('guidance.studiesTitle'))}</h3>
            <div class="grid-2">
              ${CONTENT.RESEARCH_STUDIES.map(s => {
                const loc = s[lang];
                const tierBadge = s.tier === 'peer_reviewed'
                  ? `<span class="badge badge-mint">${esc(t('guidance.tierPeerReviewed'))}</span>`
                  : `<span class="badge badge-warn">${esc(t('guidance.tierPreprint'))}</span>`;
                return `
                  <article class="study-card">
                    <div class="tags">${tierBadge}<span class="tag">${esc(s.year)}</span></div>
                    <h4>${esc(loc.headline)}</h4>
                    <p style="margin:0;font-size:0.92rem">${esc(loc.summary)}</p>
                    <div class="notice notice-info" style="font-size:0.86rem"><strong>${lang === 'es' ? 'Conclusión:' : 'Takeaway:'}</strong> ${esc(loc.takeaway)}</div>
                    <div class="hint"><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(loc.citation)} ↗</a></div>
                  </article>
                `;
              }).join('')}
            </div>
          </div>

          <div class="stack">
            <h3>${esc(t('guidance.policyCompareTitle'))}</h3>
            <div class="policy-grid">
              <article class="policy-box left">
                <span class="eyebrow" style="color:var(--mint)">${esc(esPolicy.place)}</span>
                <h3>${esc(esPolicy.title)}</h3>
                <span class="badge badge-dark">${esc(esPolicy.stamp)}</span>
                <ul style="margin:0;padding-left:20px">${esPolicy.bullets.map(b => `<li>${esc(b)}</li>`).join('')}</ul>
                <p style="margin:0;font-size:0.9rem"><strong>${esc(esPolicy.caution)}</strong></p>
                <div class="actions">
                  ${esPolicy.links.map(l => `<a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.label)} ↗</a>`).join(' · ')}
                </div>
              </article>
              <article class="policy-box right">
                <span class="eyebrow" style="color:#6e2112">${esc(nycPolicy.place)}</span>
                <h3>${esc(nycPolicy.title)}</h3>
                <span class="badge badge-danger">${esc(nycPolicy.stamp)}</span>
                <ul style="margin:0;padding-left:20px">${nycPolicy.bullets.map(b => `<li>${esc(b)}</li>`).join('')}</ul>
                <p style="margin:0;font-size:0.9rem">${esc(nycPolicy.caution)}</p>
                <div>
                  ${nycPolicy.links.map(l => `<a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.label)} ↗</a>`).join('')}
                </div>
              </article>
            </div>
          </div>

          <div class="editorial-box">
            ${esc(t('guidance.editorialQuote'))}<br><br>
            <em>${esc(t('guidance.editorialSub'))}</em>
          </div>

          <div class="card">
            <h4>${lang === 'es' ? 'Referencias verificadas adicionales' : 'Additional verified references'}</h4>
            <ul style="margin:10px 0 0;padding-left:20px;display:grid;gap:6px">
              ${CONTENT.EXTRA_CITATIONS.map(c => `<li><a href="${esc(c.url)}" target="_blank" rel="noopener noreferrer">${esc(c.label)} ↗</a></li>`).join('')}
            </ul>
          </div>
        </div>
      `;
    } else if (tab === 'safety') {
      body = `
        <div class="stack-lg" id="guidanceSafety">
          <div>
            <h3>${esc(t('guidance.safetyTitle'))}</h3>
            <p class="lede" style="margin-top:6px">${esc(t('guidance.safetyLede'))}</p>
          </div>

          <div class="stack">
            <h4>${esc(t('guidance.safetyProviderHeading'))}</h4>
            <div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>${lang === 'es' ? 'Proveedor' : 'Provider'}</th>
                    <th>${lang === 'es' ? 'Edad mínima' : 'Minimum age'}</th>
                    <th>${lang === 'es' ? 'Menores de 13 años' : 'Under 13 guidance'}</th>
                    <th>${lang === 'es' ? 'Controles parentales' : 'Parental controls'}</th>
                  </tr>
                </thead>
                <tbody>
                  ${CONTENT.PROVIDERS.map(p => {
                    const loc = p[lang];
                    return `
                      <tr>
                        <td>
                          <strong>${esc(p.name)}</strong><br>
                          <a href="${esc(p.policyUrl)}" target="_blank" rel="noopener noreferrer">${lang === 'es' ? 'Política oficial' : 'Official policy'} ↗</a><br>
                          <span class="hint" style="font-size:0.78rem">${esc(loc.reviewed)}</span>
                        </td>
                        <td>${esc(loc.minAge)}</td>
                        <td>${esc(loc.under13)}</td>
                        <td>${esc(loc.controls)}</td>
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            </div>
          </div>

          <div class="stack">
            <h4>${esc(t('guidance.safetyAgeHeading'))}</h4>
            <div class="grid-3">
              ${CONTENT.AGE_SUPERVISION.map(a => `
                <article class="card stack" style="gap:8px">
                  <span class="eyebrow">${esc(a.band)}</span>
                  <h4>${esc(a[lang].title)}</h4>
                  <p class="hint" style="margin:0">${esc(a[lang].body)}</p>
                </article>
              `).join('')}
            </div>
          </div>

          <!-- Preserved baseline guidance: For bilingual families -->
          <div class="card-soft stack" style="gap:10px">
            <span class="eyebrow">${lang === 'es' ? 'Para familias bilingües' : 'For bilingual families'}</span>
            <h3>${lang === 'es' ? 'Comprender el concepto importa más que demostrar qué idioma usa primero el estudiante.' : 'Understanding the concept matters more than proving which language the child can use first.'}</h3>
            <p style="margin:0">${lang === 'es' ? 'La IA puede ayudar a separar dos preguntas útiles:' : 'AI can help separate two distinct questions:'}</p>
            <ol style="margin:0;padding-left:20px;display:grid;gap:6px">
              <li>${lang === 'es' ? '¿El estudiante entiende el concepto de fondo?' : 'Does the child understand the underlying concept?'}</li>
              <li>${lang === 'es' ? '¿Puede expresar esa comprensión en el idioma que exige la escuela?' : 'Can the child express that understanding in the language required by school?'}</li>
            </ol>
            <p class="hint" style="margin:0">${lang === 'es' ? 'Permite que la comprensión aparezca en cualquiera de los dos idiomas y luego practica el vocabulario académico escolar. Una sesión no puede diagnosticar una dificultad del lenguaje ni un trastorno educativo; lleva inquietudes persistentes a un profesional calificado.' : 'Let understanding surface in either language, then practice the academic vocabulary school expects. One session cannot diagnose a language-learning disability or educational disorder; bring persistent concerns to a qualified professional.'}</p>
          </div>

          <!-- Preserved baseline guidance: The Three-Check Habit -->
          <div class="calc-panel">
            <span class="eyebrow" style="color:var(--mint)">${lang === 'es' ? 'El hábito de las tres verificaciones' : 'The three-check habit'}</span>
            <h3>${lang === 'es' ? 'La IA puede equivocarse con total seguridad.' : 'AI can be confidently wrong.'}</h3>
            <div class="grid-3">
              <div style="border-top:1px solid rgba(255,255,255,0.25);padding-top:12px">
                <div class="eyebrow" style="color:var(--mint)">01</div>
                <strong>${lang === 'es' ? '¿Dato importante?' : 'Important fact?'}</strong>
                <div style="color:#c4d6cc;font-size:0.9rem">${lang === 'es' ? 'Pregunta de dónde salió y compruébalo en una fuente primaria.' : 'Ask where it came from and verify against a primary source.'}</div>
              </div>
              <div style="border-top:1px solid rgba(255,255,255,0.25);padding-top:12px">
                <div class="eyebrow" style="color:var(--mint)">02</div>
                <strong>${lang === 'es' ? '¿Cálculo importante?' : 'Important calculation?'}</strong>
                <div style="color:#c4d6cc;font-size:0.9rem">${lang === 'es' ? 'Compruébalo a mano o con calculadora.' : 'Check it by hand or with a calculator.'}</div>
              </div>
              <div style="border-top:1px solid rgba(255,255,255,0.25);padding-top:12px">
                <div class="eyebrow" style="color:var(--mint)">03</div>
                <strong>${lang === 'es' ? '¿Trabajo importante?' : 'Important assignment?'}</strong>
                <div style="color:#c4d6cc;font-size:0.9rem">${lang === 'es' ? 'Asegúrate de entender cada paso que entregas.' : 'Understand every step you are submitting.'}</div>
              </div>
            </div>
          </div>

          <div class="stack">
            <h4>${esc(t('guidance.safetyIntegrityHeading'))}</h4>
            <div class="accordion">
              ${CONTENT.SAFETY_FAQ.map((item, i) => `
                <details ${i === 0 ? 'open' : ''}>
                  <summary>${esc(item[lang].q)}</summary>
                  <p>${esc(item[lang].a)}</p>
                </details>
              `).join('')}
            </div>
          </div>
        </div>
      `;
    } else if (tab === 'modes') {
      body = `
        <div class="stack-lg" id="guidanceModes">
          <div>
            <h3>${esc(t('guidance.modesTitle'))}</h3>
            <p class="lede" style="margin-top:6px">${esc(t('guidance.modesLede'))}</p>
          </div>
          <div class="grid-3">
            <div class="card" style="background:#b84b31;color:#fff;border-color:#b84b31">
              <strong style="font-family:var(--font-mono)">${lang === 'es' ? 'MUÉSTRAME' : 'SHOW ME'}</strong>
              <p style="margin:6px 0 0;color:#fff">${lang === 'es' ? 'Ver un modelo correcto y por qué funciona cada paso.' : 'See a correct model and how every step works.'}</p>
            </div>
            <div class="card" style="background:#26564b;color:#fff;border-color:#26564b">
              <strong style="font-family:var(--font-mono)">${lang === 'es' ? 'HAZLO CONMIGO' : 'DO IT WITH ME'}</strong>
              <p style="margin:6px 0 0;color:#fff">${lang === 'es' ? 'Compartir el razonamiento, las pistas y las decisiones.' : 'Share the thinking, hints, and decisions together.'}</p>
            </div>
            <div class="card" style="background:var(--ink);color:#fff;border-color:var(--ink)">
              <strong style="font-family:var(--font-mono)">${lang === 'es' ? 'DÉJAME INTENTAR' : 'LET ME TRY'}</strong>
              <p style="margin:6px 0 0;color:#fff">${lang === 'es' ? 'Practicar de forma independiente con comentarios precisos.' : 'Practice independently with precise feedback.'}</p>
            </div>
          </div>
          <div class="grid-3">
            ${CONTENT.LEARNING_MODES.map(m => {
              const loc = m[lang];
              return `
                <article class="item-card">
                  <div style="font-size:1.7rem" aria-hidden="true">${m.icon}</div>
                  <h3>${esc(loc[0])}</h3>
                  <p><strong>${lang === 'es' ? 'Ideal para:' : 'Good for:'}</strong> ${esc(loc[1])}</p>
                  <p><strong>${lang === 'es' ? 'Cómo funciona:' : 'How it works:'}</strong> ${esc(loc[2])}</p>
                  <p><strong>${lang === 'es' ? 'Ejemplo:' : 'Example:'}</strong> ${esc(loc[3])}</p>
                  <div class="card-foot">
                    <button type="button" class="copy-btn btn-sm" data-copy-text="${encodeURIComponent(loc[4])}">${esc(t('common.copyPrompt'))}</button>
                  </div>
                </article>
              `;
            }).join('')}
          </div>
        </div>
      `;
    } else {
      body = `
        <div class="stack" id="guidanceGlossary">
          <h3>${esc(t('guidance.glossaryTitle'))}</h3>
          <dl class="glossary-grid" style="margin:0">
            ${CONTENT.GLOSSARY.map(g => `
              <div class="term-card ${g.featured ? 'featured' : ''}">
                <dt>${esc(g[lang][0])}</dt>
                <dd>${esc(g[lang][1])}</dd>
              </div>
            `).join('')}
          </dl>
        </div>
      `;
    }

    return `
      <div class="section-head">
        <span class="eyebrow">${esc(t('guidance.eyebrow'))}</span>
        <h1 class="section-title">${esc(t('guidance.title'))}</h1>
        <p class="lede">${esc(t('guidance.lede'))}</p>
      </div>

      <div class="subnav" role="group" aria-label="${esc(t('guidance.eyebrow'))}">
        <button type="button" class="subtab" data-guidance-tab="research" aria-pressed="${tab === 'research'}">${esc(t('guidance.subResearch'))}</button>
        <button type="button" class="subtab" data-guidance-tab="safety" aria-pressed="${tab === 'safety'}">${esc(t('guidance.subSafety'))}</button>
        <button type="button" class="subtab" data-guidance-tab="modes" aria-pressed="${tab === 'modes'}">${esc(t('guidance.subModes'))}</button>
        <button type="button" class="subtab" data-guidance-tab="glossary" aria-pressed="${tab === 'glossary'}">${esc(t('guidance.subGlossary'))}</button>
      </div>

      ${body}
    `;
  }

  return {
    renderLibrary,
    renderExplore,
    renderGuidance
  };
});
