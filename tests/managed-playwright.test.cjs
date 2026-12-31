// Self-contained tests for tests/helpers/managed-playwright.cjs (no real browser launched).
// Run: node --test tests/managed-playwright.test.cjs
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

const HELPER_PATH = path.resolve(__dirname, 'helpers', 'managed-playwright.cjs');

function freshLoad(envOverrides) {
  const saved = {};
  for (const [k, v] of Object.entries(envOverrides)) {
    saved[k] = process.env[k];
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  delete require.cache[require.resolve(HELPER_PATH)];
  try {
    return require(HELPER_PATH);
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
}

test('fallback mode works cleanly when agent-procs is absent and closes browser + server', async () => {
  const emptyHome = fs.mkdtempSync(path.join(os.tmpdir(), 'jd-mp-empty-'));
  const prevHome = process.env.HOME;
  try {
    process.env.HOME = emptyHome;
    const { launchManagedPlaywright } = freshLoad({
      AGENT_PROCS_ADAPTER_DIR: '/nonexistent/adapters',
      AGENT_PROCS_HOME: '/nonexistent/agent-procs',
    });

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
    });
    handle.trackServer(server);
    await handle.close();

    assert.equal(browserClosed, true);
    assert.equal(server.listening, false);
  } finally {
    process.env.HOME = prevHome;
    fs.rmSync(emptyHome, { recursive: true, force: true });
  }
});

test('fallback mode bounds hanging browser.close() without hanging caller', async () => {
  const emptyHome = fs.mkdtempSync(path.join(os.tmpdir(), 'jd-mp-hang-'));
  const prevHome = process.env.HOME;
  try {
    process.env.HOME = emptyHome;
    const { launchManagedPlaywright } = freshLoad({
      AGENT_PROCS_ADAPTER_DIR: '/nonexistent/adapters',
      AGENT_PROCS_HOME: '/nonexistent/agent-procs',
    });
    const fakeBrowserType = {
      launch: async () => ({
        close: () => new Promise(() => {}),
      }),
    };
    const start = Date.now();
    const handle = await launchManagedPlaywright(fakeBrowserType, {
      closeTimeoutMs: 250,
      timeoutSeconds: 15,
    });
    await handle.close();
    const elapsed = Date.now() - start;
    assert.ok(elapsed >= 200 && elapsed < 3000, `Unexpected bounded close time: ${elapsed}ms`);
  } finally {
    process.env.HOME = prevHome;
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
          tag: opts.tag,
          browser: await bt.launch(opts.launchOptions || {}),
          trackServer: (s) => s,
          close: async () => {},
        }),
      };\n`
    );
    const { launchManagedPlaywright } = freshLoad({
      AGENT_PROCS_ADAPTER_DIR: adapterDir,
      AGENT_PROCS_HOME: undefined,
    });
    const handle = await launchManagedPlaywright(
      { launch: async () => ({ close: async () => {} }) },
      { tag: 'delegation-check' }
    );
    assert.equal(handle.delegated, true);
    assert.equal(handle.tag, 'delegation-check');
    await handle.close();
  } finally {
    fs.rmSync(adapterDir, { recursive: true, force: true });
  }
});
