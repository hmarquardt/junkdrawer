/* AI Learning Playbook — Safe DOM Helpers, Honest Clipboard & Toast Announcements */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.AIP = root.AIP || {};
    root.AIP.DOM = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  async function copyText(text) {
    const payload = String(text == null ? '' : text);
    if (!payload) return { ok: false, method: 'empty' };
    if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(payload);
        return { ok: true, method: 'clipboard-api' };
      } catch (_) {
        // Fall through to execCommand fallback
      }
    }
    if (typeof document !== 'undefined' && typeof document.execCommand === 'function') {
      const ta = document.createElement('textarea');
      ta.value = payload;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      ta.style.top = '0';
      document.body.appendChild(ta);
      try {
        ta.focus();
        ta.select();
        const ok = Boolean(document.execCommand('copy'));
        return { ok, method: 'execCommand' };
      } catch (_) {
        return { ok: false, method: 'execCommand-error' };
      } finally {
        ta.remove();
      }
    }
    return { ok: false, method: 'unsupported' };
  }

  let toastTimer = null;
  function showToast(message, isError) {
    if (typeof document === 'undefined') return;
    const el = document.getElementById('globalToast');
    if (!el) return;
    el.textContent = String(message || '');
    el.classList.toggle('is-error', Boolean(isError));
    el.hidden = !message;
    if (toastTimer) clearTimeout(toastTimer);
    if (message) {
      toastTimer = setTimeout(() => {
        el.hidden = true;
      }, isError ? 4200 : 2400);
    }
  }

  function flashButton(btn, successText, originalText) {
    if (!btn) return;
    const orig = originalText || btn.dataset.origLabel || btn.textContent;
    btn.dataset.origLabel = orig;
    btn.textContent = successText;
    setTimeout(() => {
      if (btn.isConnected) btn.textContent = orig;
    }, 1500);
  }

  return {
    esc,
    copyText,
    showToast,
    flashButton
  };
});
