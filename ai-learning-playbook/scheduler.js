/* AI Learning Playbook — Deterministic Spaced-Review Scheduler (Configurable Starting Heuristic) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.AIP = root.AIP || {};
    root.AIP.SCHEDULER = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DEFAULT_INTERVALS = [1, 3, 7, 14, 30];

  function toIsoDate(date) {
    const d = date instanceof Date ? date : new Date(date);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function parseLocalIso(iso) {
    if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
    const [y, m, d] = iso.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
    return dt;
  }

  function addDays(isoDate, days) {
    const base = parseLocalIso(isoDate);
    if (!base) return null;
    const next = new Date(base.getFullYear(), base.getMonth(), base.getDate() + Math.round(days));
    return toIsoDate(next);
  }

  function diffDays(fromIso, toIso) {
    const a = parseLocalIso(fromIso);
    const b = parseLocalIso(toIso);
    if (!a || !b) return 0;
    const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
    const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
    return Math.round((utcB - utcA) / 86400000);
  }

  function parseIntervals(raw) {
    if (Array.isArray(raw)) {
      const clean = raw.map(n => Math.round(Number(n))).filter(n => Number.isFinite(n) && n >= 1 && n <= 180);
      return clean.length ? [...new Set(clean)].sort((a, b) => a - b) : DEFAULT_INTERVALS.slice();
    }
    if (typeof raw === 'string') {
      const parts = raw.split(/[\s,]+/).filter(Boolean).map(n => Math.round(Number(n))).filter(n => Number.isFinite(n) && n >= 1 && n <= 180);
      return parts.length ? [...new Set(parts)].sort((a, b) => a - b) : DEFAULT_INTERVALS.slice();
    }
    return DEFAULT_INTERVALS.slice();
  }

  function classifyReview(review, todayIso) {
    if (!review) return 'archived';
    if (review.status === 'archived') return 'archived';
    if (review.status === 'completed') return 'completed';
    const today = todayIso || toIsoDate(new Date());
    const delta = diffDays(today, review.dueDate);
    if (delta < 0) return 'overdue';
    if (delta === 0) return 'due_today';
    return review.status === 'rescheduled' ? 'rescheduled' : 'upcoming';
  }

  // Deterministic next-step calculation based on observed independent performance.
  // Supports regression/forgetting cleanly without shame or punitive mechanics.
  function computeNextReview(params) {
    const intervals = parseIntervals(params.intervals);
    const today = params.todayIso || toIsoDate(new Date());
    const currentStep = Number.isInteger(params.stepIndex) ? Math.max(0, params.stepIndex) : 0;
    const outcome = params.outcome || 'independent';

    let nextStep = currentStep;
    if (outcome === 'independent') {
      nextStep = Math.min(currentStep + 1, intervals.length - 1);
    } else if (outcome === 'partial_hints') {
      nextStep = currentStep; // hold steady at same interval
    } else if (outcome === 'assisted' || outcome === 'forgotten') {
      nextStep = 0; // calmly restart from first interval (e.g., 1 day)
    }

    const days = intervals[nextStep];
    return {
      stepIndex: nextStep,
      intervalDays: days,
      dueDate: addDays(today, days)
    };
  }

  function createReviewItem({ id, profileId, objectiveId, title, todayIso, intervals, stepIndex = 0 }) {
    const list = parseIntervals(intervals);
    const idx = Math.max(0, Math.min(stepIndex, list.length - 1));
    const base = todayIso || toIsoDate(new Date());
    return {
      id: id || `rev_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      profileId,
      objectiveId,
      title: String(title || '').trim(),
      createdAt: base,
      dueDate: addDays(base, list[idx]),
      stepIndex: idx,
      intervalDays: list[idx],
      status: 'upcoming',
      lastCompletedAt: null
    };
  }

  function rescheduleReview(review, newDueDate) {
    if (!parseLocalIso(newDueDate)) return review;
    return Object.assign({}, review, {
      dueDate: newDueDate,
      status: 'rescheduled'
    });
  }

  function bucketReviews(reviews, todayIso) {
    const today = todayIso || toIsoDate(new Date());
    const buckets = { due_today: [], overdue: [], upcoming: [], rescheduled: [], completed: [], archived: [] };
    (reviews || []).forEach(r => {
      const c = classifyReview(r, today);
      if (buckets[c]) buckets[c].push(Object.assign({}, r, { computedStatus: c, daysDelta: diffDays(today, r.dueDate) }));
    });
    buckets.overdue.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    buckets.due_today.sort((a, b) => a.title.localeCompare(b.title));
    buckets.upcoming.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    buckets.rescheduled.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    return buckets;
  }

  return {
    DEFAULT_INTERVALS,
    toIsoDate,
    parseLocalIso,
    addDays,
    diffDays,
    parseIntervals,
    classifyReview,
    computeNextReview,
    createReviewItem,
    rescheduleReview,
    bucketReviews
  };
});
