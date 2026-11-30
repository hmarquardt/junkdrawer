/* AI Learning Playbook — Versioned Session Receipt Schema v1.0.0 & Strict Untrusted Input Validator */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.AIP = root.AIP || {};
    root.AIP.RECEIPT = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const SCHEMA_VERSION = '1.0.0';
  const SUPPORTED_VERSIONS = ['1.0.0'];
  const ALLOWED_ASSISTANCE = ['none', 'occasional_hints', 'substantial', 'full_demo'];
  const ALLOWED_OUTCOMES = ['independent', 'partial_hints', 'assisted', 'not_attempted'];
  const ALLOWED_TOP_KEYS = new Set([
    'schemaVersion',
    'sessionDate',
    'learningObjective',
    'durationMinutes',
    'conceptsCovered',
    'observedDifficulties',
    'misconceptions',
    'assistanceLevel',
    'independentAttempts',
    'aiUncertainty',
    'suggestedNextActivity',
    'recommendedReviewDays'
  ]);
  const ALLOWED_ATTEMPT_KEYS = new Set(['prompt', 'outcome']);
  const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

  const LIMITS = {
    maxRawBytes: 24576,
    maxObjectiveLen: 220,
    maxShortItemLen: 180,
    maxListItems: 12,
    maxLongTextLen: 600,
    minDuration: 1,
    maxDuration: 180,
    maxReviewDaysItems: 8,
    minReviewDay: 1,
    maxReviewDay: 180
  };

  function stripControlChars(str) {
    return String(str).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
  }

  function isValidIsoDate(val) {
    if (typeof val !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(val)) return false;
    const parts = val.split('-').map(Number);
    const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    return d.getUTCFullYear() === parts[0] && (d.getUTCMonth() + 1) === parts[1] && d.getUTCDate() === parts[2];
  }

  function extractJsonCandidate(rawText) {
    const s = String(rawText || '').trim();
    if (!s) return '';
    // Allow users who copied a ```json ... ``` markdown fence directly from a chatbot
    const fenced = s.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
    return fenced ? fenced[1].trim() : s;
  }

  function validateStringArray(val, fieldName, errors, required) {
    if (val === undefined) {
      if (required) errors.push(`Missing required field "${fieldName}".`);
      return [];
    }
    if (!Array.isArray(val)) {
      errors.push(`Field "${fieldName}" must be an array of strings.`);
      return [];
    }
    if (val.length > LIMITS.maxListItems) {
      errors.push(`Field "${fieldName}" exceeds maximum of ${LIMITS.maxListItems} items.`);
      return [];
    }
    const clean = [];
    for (let i = 0; i < val.length; i++) {
      if (typeof val[i] !== 'string') {
        errors.push(`Item ${i + 1} in "${fieldName}" must be a string.`);
        continue;
      }
      const item = stripControlChars(val[i]);
      if (!item) continue;
      if (item.length > LIMITS.maxShortItemLen) {
        errors.push(`Item ${i + 1} in "${fieldName}" exceeds ${LIMITS.maxShortItemLen} characters.`);
        continue;
      }
      clean.push(item);
    }
    return clean;
  }

  function validateReceiptInput(rawOrObj) {
    const errors = [];
    const warnings = [];
    let parsed = rawOrObj;

    if (typeof rawOrObj === 'string') {
      if (rawOrObj.length > LIMITS.maxRawBytes) {
        return { ok: false, errors: [`Input exceeds maximum allowed size (${LIMITS.maxRawBytes} characters).`], warnings: [], receipt: null };
      }
      const candidate = extractJsonCandidate(rawOrObj);
      if (!candidate) {
        return { ok: false, errors: ['Please paste a JSON Session Receipt before validating.'], warnings: [], receipt: null };
      }
      try {
        parsed = JSON.parse(candidate);
      } catch (e) {
        return { ok: false, errors: [`Malformed JSON: ${e.message}`], warnings: [], receipt: null };
      }
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, errors: ['Session Receipt must be a JSON object.'], warnings: [], receipt: null };
    }

    // Reject prototype pollution & unexpected properties strictly
    const keys = Object.keys(parsed);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (FORBIDDEN_KEYS.has(k)) {
        errors.push(`Disallowed property "${k}".`);
      } else if (!ALLOWED_TOP_KEYS.has(k)) {
        errors.push(`Unexpected property "${k}" is not part of schema v${SCHEMA_VERSION}.`);
      }
    }

    // schemaVersion
    if (typeof parsed.schemaVersion !== 'string' || !SUPPORTED_VERSIONS.includes(parsed.schemaVersion)) {
      errors.push(`Unsupported or missing "schemaVersion" (expected "${SCHEMA_VERSION}").`);
    }

    // sessionDate
    const todayIso = new Date().toISOString().slice(0, 10);
    let sessionDate = todayIso;
    if (parsed.sessionDate !== undefined) {
      if (!isValidIsoDate(parsed.sessionDate)) {
        errors.push('Field "sessionDate" must be a valid YYYY-MM-DD calendar date.');
      } else {
        sessionDate = parsed.sessionDate;
      }
    }

    // learningObjective
    let learningObjective = '';
    if (typeof parsed.learningObjective !== 'string' || !stripControlChars(parsed.learningObjective)) {
      errors.push('Missing required string field "learningObjective".');
    } else {
      learningObjective = stripControlChars(parsed.learningObjective);
      if (learningObjective.length > LIMITS.maxObjectiveLen) {
        errors.push(`Field "learningObjective" exceeds ${LIMITS.maxObjectiveLen} characters.`);
      }
    }

    // durationMinutes
    let durationMinutes = 15;
    if (typeof parsed.durationMinutes !== 'number' || !Number.isFinite(parsed.durationMinutes) || !Number.isInteger(parsed.durationMinutes)) {
      errors.push('Field "durationMinutes" must be an integer.');
    } else if (parsed.durationMinutes < LIMITS.minDuration || parsed.durationMinutes > LIMITS.maxDuration) {
      errors.push(`Field "durationMinutes" must be between ${LIMITS.minDuration} and ${LIMITS.maxDuration}.`);
    } else {
      durationMinutes = parsed.durationMinutes;
    }

    // Lists
    const conceptsCovered = validateStringArray(parsed.conceptsCovered, 'conceptsCovered', errors, true);
    const observedDifficulties = validateStringArray(parsed.observedDifficulties, 'observedDifficulties', errors, false);
    const misconceptions = validateStringArray(parsed.misconceptions, 'misconceptions', errors, false);

    // assistanceLevel
    let assistanceLevel = 'substantial';
    if (typeof parsed.assistanceLevel !== 'string' || !ALLOWED_ASSISTANCE.includes(parsed.assistanceLevel)) {
      errors.push(`Field "assistanceLevel" must be one of: ${ALLOWED_ASSISTANCE.join(', ')}.`);
    } else {
      assistanceLevel = parsed.assistanceLevel;
    }

    // independentAttempts
    const independentAttempts = [];
    if (parsed.independentAttempts !== undefined) {
      if (!Array.isArray(parsed.independentAttempts)) {
        errors.push('Field "independentAttempts" must be an array.');
      } else if (parsed.independentAttempts.length > LIMITS.maxListItems) {
        errors.push(`Field "independentAttempts" exceeds maximum of ${LIMITS.maxListItems} entries.`);
      } else {
        parsed.independentAttempts.forEach((item, idx) => {
          if (!item || typeof item !== 'object' || Array.isArray(item)) {
            errors.push(`independentAttempts[${idx}] must be an object.`);
            return;
          }
          const aKeys = Object.keys(item);
          for (let j = 0; j < aKeys.length; j++) {
            if (FORBIDDEN_KEYS.has(aKeys[j]) || !ALLOWED_ATTEMPT_KEYS.has(aKeys[j])) {
              errors.push(`Unexpected property "${aKeys[j]}" in independentAttempts[${idx}].`);
            }
          }
          const prompt = typeof item.prompt === 'string' ? stripControlChars(item.prompt) : '';
          const outcome = typeof item.outcome === 'string' ? item.outcome : '';
          if (!prompt || prompt.length > LIMITS.maxShortItemLen) {
            errors.push(`independentAttempts[${idx}].prompt must be a non-empty string (<= ${LIMITS.maxShortItemLen} chars).`);
          }
          if (!ALLOWED_OUTCOMES.includes(outcome)) {
            errors.push(`independentAttempts[${idx}].outcome must be one of: ${ALLOWED_OUTCOMES.join(', ')}.`);
          }
          if (prompt && ALLOWED_OUTCOMES.includes(outcome)) {
            independentAttempts.push({ prompt, outcome });
          }
        });
      }
    }

    // aiUncertainty & suggestedNextActivity
    let aiUncertainty = '';
    if (parsed.aiUncertainty !== undefined) {
      if (typeof parsed.aiUncertainty !== 'string') {
        errors.push('Field "aiUncertainty" must be a string.');
      } else {
        aiUncertainty = stripControlChars(parsed.aiUncertainty);
        if (aiUncertainty.length > LIMITS.maxLongTextLen) {
          errors.push(`Field "aiUncertainty" exceeds ${LIMITS.maxLongTextLen} characters.`);
        }
      }
    }

    let suggestedNextActivity = '';
    if (parsed.suggestedNextActivity !== undefined) {
      if (typeof parsed.suggestedNextActivity !== 'string') {
        errors.push('Field "suggestedNextActivity" must be a string.');
      } else {
        suggestedNextActivity = stripControlChars(parsed.suggestedNextActivity);
        if (suggestedNextActivity.length > LIMITS.maxLongTextLen) {
          errors.push(`Field "suggestedNextActivity" exceeds ${LIMITS.maxLongTextLen} characters.`);
        }
      }
    }

    // recommendedReviewDays
    const recommendedReviewDays = [];
    if (parsed.recommendedReviewDays !== undefined) {
      if (!Array.isArray(parsed.recommendedReviewDays)) {
        errors.push('Field "recommendedReviewDays" must be an array of positive integers.');
      } else if (parsed.recommendedReviewDays.length > LIMITS.maxReviewDaysItems) {
        errors.push(`Field "recommendedReviewDays" exceeds maximum of ${LIMITS.maxReviewDaysItems} entries.`);
      } else {
        parsed.recommendedReviewDays.forEach((d, idx) => {
          if (typeof d !== 'number' || !Number.isInteger(d) || d < LIMITS.minReviewDay || d > LIMITS.maxReviewDay) {
            errors.push(`recommendedReviewDays[${idx}] must be an integer between ${LIMITS.minReviewDay} and ${LIMITS.maxReviewDay}.`);
          } else {
            recommendedReviewDays.push(d);
          }
        });
      }
    }

    // Suspicious HTML/script warning (never executed anyway, always rendered via textContent, but warn parent)
    const allText = [
      learningObjective,
      aiUncertainty,
      suggestedNextActivity,
      ...conceptsCovered,
      ...observedDifficulties,
      ...misconceptions,
      ...independentAttempts.map(a => a.prompt)
    ].join(' ');
    if (/<script|javascript:|onerror=|onload=/i.test(allText)) {
      warnings.push('Markup-like text was detected and will be displayed strictly as inert plain text.');
    }

    if (errors.length) {
      return { ok: false, errors, warnings, receipt: null };
    }

    // CRITICAL EPISTEMIC INVARIANT:
    // Imported AI receipts are ALWAYS initially marked ai_reported_unverified and NEVER grant verified mastery.
    const receipt = {
      schemaVersion: parsed.schemaVersion,
      sessionDate,
      learningObjective,
      durationMinutes,
      conceptsCovered,
      observedDifficulties,
      misconceptions,
      assistanceLevel,
      independentAttempts,
      aiUncertainty,
      suggestedNextActivity,
      recommendedReviewDays: recommendedReviewDays.length ? recommendedReviewDays : [1, 3, 7],
      source: 'ai_json_import',
      verificationStatus: 'ai_reported_unverified',
      parentNotes: ''
    };

    return { ok: true, errors: [], warnings, receipt };
  }

  function getSampleReceiptJson(lang) {
    const today = new Date().toISOString().slice(0, 10);
    const sample = lang === 'es'
      ? {
          schemaVersion: '1.0.0',
          sessionDate: today,
          learningObjective: 'Sumar fracciones con denominadores distintos',
          durationMinutes: 15,
          conceptsCovered: ['Fracciones equivalentes', 'Mínimo común denominador', 'Simplificar resultados'],
          observedDifficulties: ['Encontrar un denominador común cuando los denominadores no son múltiplos directos'],
          misconceptions: ['Sumó numerador con numerador y denominador con denominador en el primer intento'],
          assistanceLevel: 'occasional_hints',
          independentAttempts: [
            { prompt: 'Calcular 1/4 + 2/3 sin pistas', outcome: 'partial_hints' },
            { prompt: 'Explicar por qué 1/2 + 1/3 no es 2/5', outcome: 'independent' }
          ],
          aiUncertainty: 'Solo se probaron dos ejercicios; conviene comprobar un problema nuevo en papel mañana sin IA.',
          suggestedNextActivity: 'Resolver 2 sumas de fracciones en papel mañana y explicar el paso del denominador común.',
          recommendedReviewDays: [1, 3, 7]
        }
      : {
          schemaVersion: '1.0.0',
          sessionDate: today,
          learningObjective: 'Add fractions with unlike denominators',
          durationMinutes: 15,
          conceptsCovered: ['Equivalent fractions', 'Common denominator', 'Simplifying results'],
          observedDifficulties: ['Finding a common denominator when one denominator is not a multiple of the other'],
          misconceptions: ['Initially added both numerators and denominators straight across'],
          assistanceLevel: 'occasional_hints',
          independentAttempts: [
            { prompt: 'Solve 1/4 + 2/3 without hints', outcome: 'partial_hints' },
            { prompt: 'Explain why 1/2 + 1/3 cannot equal 2/5', outcome: 'independent' }
          ],
          aiUncertainty: 'Only two items were attempted; confirm with a fresh paper problem tomorrow away from the AI.',
          suggestedNextActivity: 'Try 2 fresh fraction additions on paper tomorrow and explain how the common denominator works.',
          recommendedReviewDays: [1, 3, 7]
        };
    return JSON.stringify(sample, null, 2);
  }

  return {
    SCHEMA_VERSION,
    SUPPORTED_VERSIONS,
    ALLOWED_ASSISTANCE,
    ALLOWED_OUTCOMES,
    LIMITS,
    isValidIsoDate,
    validateReceiptInput,
    getSampleReceiptJson
  };
});
