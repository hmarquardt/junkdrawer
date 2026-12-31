// Thin loader for the shared `agent-procs` Playwright adapter.
// Falls back cleanly to local exception/signal-safe cleanup if `agent-procs` is not installed.
'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

function loadAdapter() {
  const candidates = [
    process.env.AGENT_PROCS_ADAPTER_DIR && path.join(process.env.AGENT_PROCS_ADAPTER_DIR, 'playwright.cjs'),
    process.env.AGENT_PROCS_HOME && path.join(process.env.AGENT_PROCS_HOME, 'adapters', 'playwright.cjs'),
    path.join(os.homedir(), '.local', 'share', 'agent-procs', 'adapters', 'playwright.cjs'),
  ].filter(Boolean);
  for (const c of candidates) {
    if (fs.existsSync(c)) return require(c);
  }
  return null;
}

const shared = loadAdapter();

async function closeServerBounded(server, timeoutMs = 2000) {
  if (!server) return;
  try { server.closeAllConnections?.(); } catch {}
  let timer;
  await Promise.race([
    new Promise((res) => { try { server.close(() => res()); } catch { res(); } }),
    new Promise((res) => { timer = setTimeout(res, timeoutMs); }),
  ]);
  clearTimeout(timer);
}

async function fallbackLaunch(browserType, opts = {}) {
  const { launchOptions = {}, closeTimeoutMs = 5000, timeoutSeconds = 300 } = opts;
  const servers = new Set();
  let browser;
  let cleanupPromise = null;
  const cleanup = () => {
    if (cleanupPromise) return cleanupPromise;
    cleanupPromise = (async () => {
      if (timer) clearTimeout(timer);
      for (const s of servers) await closeServerBounded(s);
      if (browser) {
        let t;
        await Promise.race([
          Promise.resolve().then(() => browser.close()).catch(() => {}),
          new Promise((r) => { t = setTimeout(r, closeTimeoutMs); }),
        ]);
        clearTimeout(t);
      }
    })();
    return cleanupPromise;
  };
  const timer = timeoutSeconds > 0 ? setTimeout(() => { cleanup().finally(() => { process.exitCode = 124; }); }, timeoutSeconds * 1000) : null;
  if (timer && timer.unref) timer.unref();
  const onSig = (code) => () => cleanup().finally(() => process.exit(code));
  const sigInt = onSig(130);
  const sigTerm = onSig(143);
  process.once('SIGINT', sigInt);
  process.once('SIGTERM', sigTerm);
  try {
    browser = await browserType.launch(launchOptions);
  } catch (err) {
    process.removeListener('SIGINT', sigInt);
    process.removeListener('SIGTERM', sigTerm);
    await cleanup();
    throw err;
  }
  return {
    browser,
    trackServer(s) { if (s) servers.add(s); return s; },
    close: async () => {
      process.removeListener('SIGINT', sigInt);
      process.removeListener('SIGTERM', sigTerm);
      await cleanup();
    },
  };
}

async function launchManagedPlaywright(browserType, opts = {}) {
  if (shared) return shared.launchManagedPlaywright(browserType, opts);
  return fallbackLaunch(browserType, opts);
}

module.exports = { launchManagedPlaywright };
