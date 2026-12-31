// Self-contained tests for tests/helpers/managed-playwright.cjs (no real browser launched).
// Run: node --test tests/managed-playwright.test.cjs
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

const HELPER_PATH = path.resolve(__dirname, 'helpers', 'managed-playwright.cjs');

function withIsolatedEnv(overrides, fn) {
  const saved = {};
  for (const [k, v] of Object.entries(overrides)) {
    saved[k] = process.env[k];
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  delete require.cache[require.resolve(HELPER_PATH)];
  return Promise.resolve()
    .then(() => fn(require(HELPER_PATH)))
    .finally(() => {
      for (const [k, v] of Object.entries(saved)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    });
}

test('fallback mode reports degraded best_effort cleanup and closes browser + server', async () => {
  const emptyHome = fs.mkdtempSync(path.join(os.tmpdir(), 'jd-mp-empty-'));
  try {
    await withIsolatedEnv({
      HOME: emptyHome,
      AGENT_PROCS_ADAPTER_DIR: '/nonexistent/adapters',
      AGENT_PROCS_HOME: '/nonexistent/agent-procs',
    }, async ({ launchManagedPlaywright }) => {
      let browserClosed = false;
      const fakeBrowserType = {
        launch: async () => ({
          close: async () => { browserClosed = true; },
        }),
      };
      const server = http.createServer((_req, res) => res.end('ok'));
      await new Promise((r) => server.listen(0, '127.0.0.1', r));

      const handle = await launchManagedPlaywright(fakeBrowserType, {
        launchOptions: { headless: true },
        timeoutSeconds: 15,
        warnOnDegraded: false,
      });
      assert.equal(handle.mode, 'degraded');
      handle.trackServer(server);
      const res1 = await handle.close();
      const res2 = await handle.close();

      assert.equal(browserClosed, true);
      assert.equal(server.listening, false);
      assert.equal(res1.ok, true);
      assert.equal(res1.cleanupState, 'best_effort');
      assert.equal(res1.browserTerminationConfirmed, true);
      assert.deepEqual(res1, res2);
    });
  } finally {
    fs.rmSync(emptyHome, { recursive: true, force: true });
  }
});

test('fallback mode with surviving child and hanging close reports unresolved and preserves profile', async () => {
  const emptyHome = fs.mkdtempSync(path.join(os.tmpdir(), 'jd-mp-hang-'));
  const profDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jd-mp-prof-'));
  let child;
  try {
    await withIsolatedEnv({
      HOME: emptyHome,
      AGENT_PROCS_ADAPTER_DIR: '/nonexistent/adapters',
      AGENT_PROCS_HOME: '/nonexistent/agent-procs',
    }, async ({ launchManagedPlaywright }) => {
      const fakeBrowserType = {
        launchPersistentContext: async () => {
          child = spawn(process.execPath, ['-e', 'setInterval(()=>{}, 1000)'], { stdio: 'ignore' });
          return { close: () => new Promise(() => {}) };
        },
      };
      const start = Date.now();
      const handle = await launchManagedPlaywright(fakeBrowserType, {
        persistent: true,
        userDataDir: profDir,
        closeTimeoutMs: 250,
        timeoutSeconds: 15,
        warnOnDegraded: false,
      });
      const res = await handle.close();
      const elapsed = Date.now() - start;

      assert.ok(elapsed >= 200 && elapsed < 3000, `Unexpected bounded close time: ${elapsed}ms`);
      assert.equal(res.ok, false);
      assert.equal(res.cleanupState, 'unresolved');
      assert.equal(res.browserTerminationConfirmed, false);
      assert.equal(res.profileRemoved, false);
      assert.equal(fs.existsSync(profDir), true, 'Profile must be preserved when termination is unconfirmed');
    });
  } finally {
    if (child && child.pid) {
      try { child.kill('SIGKILL'); } catch {}
    }
    fs.rmSync(profDir, { recursive: true, force: true });
    fs.rmSync(emptyHome, { recursive: true, force: true });
  }
});

test('fallback mode closes late-arriving browser if deadline fires during launch', async () => {
  const emptyHome = fs.mkdtempSync(path.join(os.tmpdir(), 'jd-mp-late-'));
  const savedExit = process.exitCode;
  try {
    await withIsolatedEnv({
      HOME: emptyHome,
      AGENT_PROCS_ADAPTER_DIR: '/nonexistent/adapters',
      AGENT_PROCS_HOME: '/nonexistent/agent-procs',
    }, async ({ launchManagedPlaywright }) => {
      let lateClosed = false;
      await assert.rejects(
        () => launchManagedPlaywright(
          {
            launch: async () => {
              await new Promise((r) => setTimeout(r, 500));
              return { close: async () => { lateClosed = true; } };
            },
          },
          { timeoutSeconds: 0.15, warnOnDegraded: false }
        ),
        /aborted/
      );
      assert.equal(lateClosed, true);
    });
  } finally {
    process.exitCode = savedExit;
    fs.rmSync(emptyHome, { recursive: true, force: true });
  }
});

test('delegates to AGENT_PROCS_ADAPTER_DIR when configured', async () => {
  const adapterDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jd-mp-adapter-'));
  try {
    fs.writeFileSync(
      path.join(adapterDir, 'playwright.cjs'),
      `module.exports = {
        launchManagedPlaywright: async (bt, opts) => ({
          delegated: true,
          mode: 'supervised',
          tag: opts.tag,
          browser: await bt.launch(opts.launchOptions || {}),
          trackServer: (s) => s,
          close: async () => ({ ok: true, cleanupState: 'verified' }),
        }),
      };\n`
    );
    await withIsolatedEnv({
      AGENT_PROCS_ADAPTER_DIR: adapterDir,
      AGENT_PROCS_HOME: undefined,
    }, async ({ launchManagedPlaywright }) => {
      const handle = await launchManagedPlaywright(
        { launch: async () => ({ close: async () => {} }) },
        { tag: 'delegation-check' }
      );
      assert.equal(handle.delegated, true);
      assert.equal(handle.mode, 'supervised');
      const res = await handle.close();
      assert.equal(res.cleanupState, 'verified');
    });
  } finally {
    fs.rmSync(adapterDir, { recursive: true, force: true });
  }
});

test('fallback mode auto-creates temp profile when persistent has no userDataDir and cleans up only when confirmed', async () => {
  const emptyHome = fs.mkdtempSync(path.join(os.tmpdir(), 'jd-mp-autoprof-'));
  let hangProfDir = null;
  let child = null;
  try {
    await withIsolatedEnv({
      HOME: emptyHome,
      AGENT_PROCS_ADAPTER_DIR: '/nonexistent/adapters',
      AGENT_PROCS_HOME: '/nonexistent/agent-procs',
    }, async ({ launchManagedPlaywright }) => {
      // (a) Clean close removes auto-created owned temp profile.
      const hClean = await launchManagedPlaywright(
        {
          launchPersistentContext: async (dir) => {
            assert.equal(typeof dir, 'string');
            assert.equal(fs.existsSync(dir), true);
            return { close: async () => {} };
          },
        },
        { persistent: true, timeoutSeconds: 15, warnOnDegraded: false }
      );
      assert.equal(hClean.mode, 'degraded');
      assert.ok(hClean.profileDir);
      const rClean = await hClean.close();
      assert.equal(rClean.ok, true);
      assert.equal(rClean.cleanupState, 'best_effort');
      assert.equal(rClean.profileRemoved, true);
      assert.equal(fs.existsSync(hClean.profileDir), false);

      // (b) Hanging close preserves auto-created owned temp profile and reports unresolved.
      const hHang = await launchManagedPlaywright(
        {
          launchPersistentContext: async (dir) => {
            hangProfDir = dir;
            child = spawn(process.execPath, ['-e', 'setInterval(()=>{}, 1000)'], { stdio: 'ignore' });
            return { close: () => new Promise(() => {}) };
          },
        },
        { persistent: true, closeTimeoutMs: 250, timeoutSeconds: 15, warnOnDegraded: false }
      );
      const rHang = await hHang.close();
      assert.equal(rHang.ok, false);
      assert.equal(rHang.cleanupState, 'unresolved');
      assert.equal(rHang.browserTerminationConfirmed, false);
      assert.equal(rHang.profileRemoved, false);
      assert.equal(fs.existsSync(hangProfDir), true);
    });
  } finally {
    if (child && child.pid) {
      try { child.kill('SIGKILL'); } catch {}
    }
    if (hangProfDir) fs.rmSync(hangProfDir, { recursive: true, force: true });
    fs.rmSync(emptyHome, { recursive: true, force: true });
  }
});
