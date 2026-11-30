/* AI Learning Playbook — Hybrid Tutoring Cost Calculator (Pure Logic) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.AIP = root.AIP || {};
    root.AIP.CALCULATOR = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const WEEKS_PER_MONTH = 4.33;

  function clampNum(val, min, max, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    if (n < min) return min;
    if (max != null && n > max) return max;
    return n;
  }

  function resolveAiMonthlyPrice(input) {
    const tier = input.aiTier || 'standard';
    if (tier === 'free') return 0;
    if (tier === 'custom') return clampNum(input.aiCustomMonthly, 0, 500, 0);
    return 20;
  }

  function calculate(raw) {
    const input = raw || {};
    const hourlyRate = clampNum(input.hourlyRate, 0, 1000, 40);
    const humanSessionsPerWeek = clampNum(input.humanSessionsPerWeek, 0, 21, 2);
    const hybridHumanSessionsPerWeek = clampNum(input.hybridHumanSessionsPerWeek, 0, 21, 0.5);
    const hoursPerSession = clampNum(input.hoursPerSession, 0, 8, 1);
    const activeMonths = clampNum(input.activeMonths, 1, 12, 9);
    const aiMonthly = resolveAiMonthlyPrice(input);
    const aiAllYear = Boolean(input.aiAllYear);
    const aiBillingMonths = aiAllYear ? 12 : activeMonths;

    const humanMonthly = hourlyRate * humanSessionsPerWeek * hoursPerSession * WEEKS_PER_MONTH;
    const humanAnnual = humanMonthly * activeMonths;

    const aiAnnual = aiMonthly * aiBillingMonths;

    const hybridHumanMonthly = hourlyRate * hybridHumanSessionsPerWeek * hoursPerSession * WEEKS_PER_MONTH;
    const hybridMonthlyActive = hybridHumanMonthly + aiMonthly;
    const hybridAnnual = (hybridHumanMonthly * activeMonths) + aiAnnual;

    return {
      inputs: {
        hourlyRate,
        humanSessionsPerWeek,
        hybridHumanSessionsPerWeek,
        hoursPerSession,
        activeMonths,
        aiMonthly,
        aiBillingMonths,
        aiAllYear
      },
      humanOnly: {
        monthly: Math.round(humanMonthly),
        annual: Math.round(humanAnnual)
      },
      aiOnly: {
        monthly: Math.round(aiMonthly),
        annual: Math.round(aiAnnual)
      },
      hybrid: {
        monthly: Math.round(hybridMonthlyActive),
        annual: Math.round(hybridAnnual)
      },
      savingsAiVsHuman: Math.round(humanAnnual - aiAnnual),
      savingsHybridVsHuman: Math.round(humanAnnual - hybridAnnual)
    };
  }

  function formatCurrency(amount, lang) {
    const locale = lang === 'es' ? 'es-US' : 'en-US';
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: 0
    }).format(Number.isFinite(amount) ? amount : 0);
  }

  return {
    WEEKS_PER_MONTH,
    calculate,
    formatCurrency
  };
});
