(() => {
  'use strict';

  const COLLECT_URL = 'https://analytics.aismallbizguru.com/collect';
  const ALLOWED_HOSTS = new Set(['hmarquardt.github.io']);
  const SESSION_KEY = 'cflab_zth_sid';
  const SESSION_TS_KEY = 'cflab_zth_ts';
  const SESSION_TTL_MS = 30 * 60 * 1000;
  const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];

  const scriptEl = document.currentScript;
  const siteId = scriptEl && scriptEl.dataset ? (scriptEl.dataset.site || '').trim() : '';

  function isOptedOut() {
    try {
      if (navigator.doNotTrack === '1' || window.doNotTrack === '1' || navigator.msDoNotTrack === '1') {
        return true;
      }
      if (navigator.globalPrivacyControl === true) {
        return true;
      }
    } catch {
      return true;
    }
    return false;
  }

  function isDraftOrNoindex() {
    const robots = document.querySelector('meta[name="robots"]');
    if (!robots) return false;
    return /\bnoindex\b/i.test(robots.getAttribute('content') || '');
  }

  function isAllowedEnvironment() {
    if (window.location.protocol !== 'https:') return false;
    if (!ALLOWED_HOSTS.has(window.location.hostname)) return false;
    if (isDraftOrNoindex()) return false;
    return true;
  }

  function parseUtm(search) {
    const out = {};
    try {
      const params = new URLSearchParams(search || window.location.search || '');
      for (const key of UTM_KEYS) {
        const val = params.get(key);
        if (val && val.trim()) {
          out[key.replace(/^utm_/, '')] = val.trim().slice(0, 120);
        }
      }
    } catch {
      // Ignore malformed query strings
    }
    return out;
  }

  function getSessionId() {
    try {
      const now = Date.now();
      const existing = window.sessionStorage.getItem(SESSION_KEY);
      const lastTs = Number(window.sessionStorage.getItem(SESSION_TS_KEY) || 0);
      if (existing && lastTs && (now - lastTs) < SESSION_TTL_MS) {
        window.sessionStorage.setItem(SESSION_TS_KEY, String(now));
        return existing;
      }
      let id = '';
      if (window.crypto && typeof window.crypto.randomUUID === 'function') {
        id = 's_' + window.crypto.randomUUID().replace(/-/g, '');
      } else {
        id = 's_' + String(now) + '_' + Math.random().toString(36).slice(2, 12);
      }
      window.sessionStorage.setItem(SESSION_KEY, id);
      window.sessionStorage.setItem(SESSION_TS_KEY, String(now));
      return id;
    } catch {
      return 's_ephemeral';
    }
  }

  function buildPayload(searchOverride) {
    const utm = parseUtm(searchOverride);
    return {
      site: siteId,
      type: 'pageview',
      session_id: getSessionId(),
      pathname: window.location.pathname || '/',
      referrer: document.referrer || '',
      utm: {
        source: utm.source || null,
        medium: utm.medium || null,
        campaign: utm.campaign || null,
        content: utm.content || null,
        term: utm.term || null,
      },
      viewport_width: window.innerWidth || null,
    };
  }

  function sendPageview() {
    if (!/^as_[A-Za-z0-9]{8,64}$/.test(siteId)) return false;
    if (isOptedOut()) return false;
    if (!isAllowedEnvironment()) return false;

    const payload = buildPayload();
    try {
      if (typeof window.fetch === 'function') {
        window.fetch(COLLECT_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          credentials: 'omit',
          mode: 'cors',
          keepalive: true,
        }).catch(() => {});
        return true;
      }
    } catch {
      // Never impact page UX
    }
    return false;
  }

  // Expose read-only diagnostic hook for automated testing (no side effects, no PII)
  window.__ZTH_ANALYTICS__ = {
    endpoint: COLLECT_URL,
    siteId,
    isDraftOrNoindex,
    isAllowedEnvironment,
    isOptedOut,
    parseUtm,
    buildPayload,
  };

  if (document.readyState === 'complete') {
    window.setTimeout(sendPageview, 0);
  } else {
    window.addEventListener('load', sendPageview, { once: true });
  }
})();
