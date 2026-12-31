// Thin loader for the shared `agent-procs` Playwright adapter (v0.2.0 compatible).
// Falls back cleanly to explicit degraded local cleanup when `agent-procs` is absent.
// Never silently represents a timed-out browser.close() as confirmed termination,
// never deletes a profile that may still be in use, and never uses broad process matching.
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

async function closeServerBounded(server, timeoutMs = 2000) {
  if (!server) return true;
  try { server.closeAllConnections?.(); } catch {}
  try { server.closeIdleConnections?.(); } catch {}
  let timer;
  let closed = false;
  await Promise.race([
    new Promise((res) => {
      try {
        if (server.listening === false) { closed = true; return res(); }
        server.close(() => { closed = true; res(); });
      } catch { res(); }
    }),
    new Promise((res) => { timer = setTimeout(res, timeoutMs); }),
  ]);
  clearTimeout(timer);
  return closed || server.listening === false;
}

async function fallbackLaunch(browserType, opts = {}) {
  const {
    launchOptions = {},
    persistent = false,
    userDataDir,
    closeTimeoutMs = 5000,
    timeoutSeconds = 300,
    tag = 'playwright',
    warnOnDegraded = true,
  } = opts;

  const supervision = {
    mode: 'degraded',
    degradedReason: 'adapter_not_found',
    ready: false,
    pinnedCount: 0,
    warnings: ['agent-procs adapter not found; using explicit degraded fallback mode.'],
  };
  if (warnOnDegraded) {
    process.stderr.write(`[managed-playwright:${tag}] DEGRADED mode (adapter_not_found)\n`);
  }

  const servers = new Set();
  let effectiveProfileDir = userDataDir || null;
  let ownsProfile = false;
  if (persistent && !effectiveProfileDir) {
    const tmpRoot = fs.realpathSync(os.tmpdir());
    effectiveProfileDir = fs.mkdtempSync(path.join(tmpRoot, 'jd-mp-prof-'));
    fs.chmodSync(effectiveProfileDir, 0o700);
    ownsProfile = true;
  }
  let browserOrContext;
  let cleanupPromise = null;
  let cancelled = false;
  let cancelReason = null;
  let deadlineExpired = false;
  let launchCompleted = false;

  const cleanup = (reason = 'explicit_close') => {
    if (reason === 'deadline_exceeded') deadlineExpired = true;
    if (cleanupPromise) return cleanupPromise;
    cleanupPromise = (async () => {
      if (timer) clearTimeout(timer);
      process.removeListener('SIGINT', sigInt);
      process.removeListener('SIGTERM', sigTerm);

      const unresolvedReasons = [];
      let serversClosed = true;
      for (const s of servers) {
        const ok = await closeServerBounded(s);
        if (!ok) {
          serversClosed = false;
          unresolvedReasons.push('server_close_timeout');
        }
      }

      let browserClosed = !browserOrContext;
      let browserTerminationConfirmed = !browserOrContext;
      if (browserOrContext) {
        let closedInTime = false;
        let t;
        await Promise.race([
          Promise.resolve().then(() => browserOrContext.close()).then(() => { closedInTime = true; }).catch(() => {}),
          new Promise((r) => { t = setTimeout(r, closeTimeoutMs); }),
        ]);
        clearTimeout(t);
        browserClosed = closedInTime;
        browserTerminationConfirmed = closedInTime;
        if (!closedInTime) {
          unresolvedReasons.push('browser_close_timeout_no_pid_access');
        }
      }

      // Never delete a caller-supplied profile or any profile when termination is unconfirmed.
      let profileRemoved = false;
      if (effectiveProfileDir) {
        if (!browserTerminationConfirmed) {
          unresolvedReasons.push('profile_preserved_termination_unconfirmed');
        } else if (ownsProfile) {
          try {
            const tmpRoot = fs.realpathSync(os.tmpdir());
            const parentReal = fs.realpathSync(path.dirname(effectiveProfileDir));
            const st = fs.lstatSync(effectiveProfileDir);
            if (
              parentReal === tmpRoot
              && st.isDirectory()
              && !st.isSymbolicLink()
              && path.basename(effectiveProfileDir).startsWith('jd-mp-prof-')
            ) {
              fs.rmSync(effectiveProfileDir, { recursive: true, force: true });
              profileRemoved = !fs.existsSync(effectiveProfileDir);
            }
          } catch {}
        }
      }

      const cleanupState = unresolvedReasons.length > 0 ? 'unresolved' : 'best_effort';
      const ok = cleanupState !== 'unresolved';
      if (!ok) {
        process.stderr.write(
          `[managed-playwright:${tag}] UNRESOLVED cleanup (${unresolvedReasons.join(', ')})`
          + (effectiveProfileDir ? `; preserved profile ${effectiveProfileDir}` : '')
          + '\n'
        );
      }

      return {
        ok,
        mode: 'degraded',
        cleanupState,
        deadlineExpired,
        browserClosed,
        browserTerminationConfirmed,
        serversClosed,
        profileRemoved,
        profileDir: effectiveProfileDir,
        unresolvedReasons,
      };
    })();
    return cleanupPromise;
  };

  const timer = timeoutSeconds > 0
    ? setTimeout(() => {
        deadlineExpired = true;
        cancelled = true;
        cancelReason = cancelReason || 'deadline_exceeded';
        process.exitCode = 124;
        if (launchCompleted) cleanup('deadline_exceeded');
      }, timeoutSeconds * 1000)
    : null;
  if (timer && timer.unref) timer.unref();

  const onSig = (code, sig) => () => {
    cancelled = true;
    cancelReason = cancelReason || `signal_${sig}`;
    if (launchCompleted) {
      cleanup(cancelReason).finally(() => process.exit(code));
    }
  };
  const sigInt = onSig(130, 'SIGINT');
  const sigTerm = onSig(143, 'SIGTERM');
  process.once('SIGINT', sigInt);
  process.once('SIGTERM', sigTerm);

  try {
    if (persistent) {
      browserOrContext = await browserType.launchPersistentContext(effectiveProfileDir, launchOptions);
    } else {
      browserOrContext = await browserType.launch(launchOptions);
    }
    launchCompleted = true;
    if (cancelled) {
      await cleanup(cancelReason || 'cancelled_during_launch');
      throw new Error(`Managed browser launch aborted: ${cancelReason}`);
    }
  } catch (err) {
    launchCompleted = true;
    await cleanup('launch_error');
    throw err;
  }

  return {
    browser: persistent ? null : browserOrContext,
    context: persistent ? browserOrContext : null,
    target: browserOrContext,
    mode: 'degraded',
    supervision,
    profileDir: effectiveProfileDir,
    supervisorPid: null,
    trackServer(s) { if (s) servers.add(s); return s; },
    close: () => cleanup('explicit_close'),
  };
}

async function launchManagedPlaywright(browserType, opts = {}) {
  const shared = loadAdapter();
  if (shared) return shared.launchManagedPlaywright(browserType, opts);
  return fallbackLaunch(browserType, opts);
}

module.exports = { launchManagedPlaywright };
