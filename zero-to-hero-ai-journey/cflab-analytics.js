/* Junk Drawer CFLab Analytics client for Zero to Hero: An AI Journey.
   Collector: existing Elastic Banana CFLab Analytics Worker (https://analytics.aismallbizguru.com/collect).
   Privacy: cookieless, zero localStorage, anonymous sessionStorage ID rotating after 30 minutes,
   honors Do Not Track (DNT) and Global Privacy Control (GPC), strictly inert off hmarquardt.github.io
   or on any noindex page. Reads pathname (never arbitrary query strings) plus the 5 standard UTM keys. */
(() => {
  'use strict';

  const COLLECT_URL = 'https://analytics.aismallbizguru.com/collect';
  const ALLOWED_HOSTS = new Set(['hmarquardt.github.io']);
  const SESSION_KEY = 'junkdrawer.cflab.session';
  const SESSION_IDLE_MS = 30 * 60 * 1000;
  const UTM_FIELDS = ['source', 'medium', 'campaign', 'content', 'term'];

  const scriptEl = document.currentScript;
  const siteId = scriptEl && scriptEl.getAttribute ? (scriptEl.getAttribute('data-site') || '').trim() : '';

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
    try {
      if (window.location.protocol !== 'https:') return false;
      if (!ALLOWED_HOSTS.has(window.location.hostname.toLowerCase())) return false;
      if (isDraftOrNoindex()) return false;
      return true;
    } catch {
      return false;
    }
  }

  function randomToken(prefix) {
    try {
      const bytes = new Uint8Array(16);
      window.crypto.getRandomValues(bytes);
      let hex = '';
      for (let i = 0; i < bytes.length; i += 1) {
        hex += bytes[i].toString(16).padStart(2, '0');
      }
      return prefix + hex;
    } catch {
      return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
    }
  }

  function getSessionId() {
    try {
      const raw = window.sessionStorage.getItem(SESSION_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.id && typeof parsed.at === 'number' && (Date.now() - parsed.at) < SESSION_IDLE_MS) {
          window.sessionStorage.setItem(SESSION_KEY, JSON.stringify({ id: parsed.id, at: Date.now() }));
          return parsed.id;
        }
      }
      const next = randomToken('s_');
      window.sessionStorage.setItem(SESSION_KEY, JSON.stringify({ id: next, at: Date.now() }));
      return next;
    } catch {
      return null;
    }
  }

  function parseUtm(search) {
    const out = {};
    try {
      const params = new URLSearchParams(search !== undefined ? search : (window.location.search || ''));
      for (const field of UTM_FIELDS) {
        const value = params.get('utm_' + field);
        if (value && value.trim()) {
          out[field] = value.trim().slice(0, 200);
        }
      }
    } catch {
      // Ignore malformed query strings
    }
    return out;
  }

  function buildPayload(searchOverride) {
    const session = getSessionId() || randomToken('s_');
    return {
      site: siteId,
      kind: 'pageview',
      name: 'pageview',
      path: window.location.pathname || '/',
      session,
      event_uid: randomToken('e_'),
      referrer: document.referrer || undefined,
      utm: parseUtm(searchOverride),
    };
  }

  let sent = false;

  function sendPageview() {
    if (sent || document.visibilityState === 'prerender') return false;
    if (!/^as_[A-Za-z0-9]{8,64}$/.test(siteId)) return false;
    if (isOptedOut()) return false;
    if (!isAllowedEnvironment()) return false;
    if (typeof window.fetch !== 'function') return false;

    sent = true;
    const payload = buildPayload();
    try {
      window.fetch(COLLECT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        credentials: 'omit',
        mode: 'cors',
        keepalive: true,
      }).catch(() => {});
      return true;
    } catch {
      return false;
    }
  }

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
