const { test, expect } = require("@playwright/test");
const { createServer } = require("node:http");
const { createHash } = require("node:crypto");
const { readFile } = require("node:fs/promises");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const manifest = require("../junk-drawer.json");
const treeUrl = "https://api.github.com/repos/hmarquardt/junkdrawer/git/trees/main?recursive=1";
const cacheKey = "junkDrawer:hmarquardt/junkdrawer/main/root";
const rootTitle = "New Page";
const tree = {
  tree: [
    { type: "blob", path: "index.html" },
    { type: "blob", path: "new page.html" },
    { type: "blob", path: "notes/one/two/index.html" },
    { type: "blob", path: "notes/one/two/three/off-limits.html" },
    { type: "blob", path: "assets/ignored.html" },
    { type: "blob", path: ".github/ignored.html" },
    { type: "blob", path: ".hidden.html" },
    { type: "blob", path: "quack_drawer_v2.html" },
    { type: "blob", mode: "120000", path: "symlink.html" }
  ]
};
const contentTypes = {
  ".html": "text/html", ".js": "text/javascript", ".css": "text/css",
  ".json": "application/json", ".webp": "image/webp", ".woff2": "font/woff2"
};
let server, origin;

test.use({ channel: "chrome" });

test.beforeAll(async () => {
  server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    const file = path.join(root, decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname));
    try {
      if (!file.startsWith(root + path.sep)) throw new Error("Path outside repository");
      const body = await readFile(file);
      res.writeHead(200, { "Content-Type": contentTypes[path.extname(file)] || "application/octet-stream" });
      res.end(body);
    } catch {
      res.writeHead(404);
      res.end();
    }
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  origin = "http://127.0.0.1:" + server.address().port;
});

test.afterAll(async () => {
  await new Promise(resolve => server.close(resolve));
});

function watchErrors(page) {
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => {
    if (message.type() === "error") errors.push(message.text());
  });
  return errors;
}

function project(page, title) {
  return page.locator("#entries").getByRole("link", { name: title, exact: true });
}

async function open(page, response = tree) {
  await page.route(treeUrl, route => route.fulfill({ json: response }));
  await page.goto(origin);
  await expect(page.getByRole("button", { name: "Refresh", exact: true })).toBeEnabled();
}

test("discovers files and manifest-only entries, with original directory boundaries", async ({ page }) => {
  const errors = watchErrors(page);
  const origins = new Set();
  page.on("request", request => origins.add(new URL(request.url()).origin));
  await open(page);
  await expect(project(page, rootTitle)).toHaveAttribute("href", "./new%20page.html");
  await expect(project(page, "Index")).toHaveAttribute("href", "./notes/one/two/index.html");
  await expect(project(page, "SongForge AI")).toHaveAttribute("href", "./ai_song_factory.html");
  await expect(project(page, "Quack Drawer v2")).toHaveCount(1);
  await expect(page.locator("#entries")).not.toContainText(/off-limits|ignored|symlink|\.hidden/i);
  await expect(page.locator("a button, a input")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "What the heck is an OpenRouter key?" }).last()).toHaveAttribute("href", "openrouter.html");
  expect([...origins].sort()).toEqual([origin, "https://api.github.com"].sort());
  expect(errors).toEqual([]);
});

test("showcase follows manifest order, artwork and visibility", async ({ page }) => {
  const errors = watchErrors(page);
  const updated = structuredClone(manifest);
  updated.pages["quack_drawer_v2.html"].featuredOrder = -1;
  updated.pages["404.html"].featured = true;
  updated.pages["404.html"].featuredOrder = -2;
  updated.pages["gem-safari.html"].featured = true;
  updated.pages["gem-safari.html"].featuredOrder = 10;
  await page.route("**/junk-drawer.json", route => route.fulfill({ json: updated }));
  await open(page);
  const featured = page.locator("#featured");
  await expect(featured.locator("h3").first()).toHaveText(/Quack Drawer v2/);
  await expect(featured.locator("h3").last()).toHaveText(/Gem Safari/);
  await expect(featured.locator("article").first()).toContainText(manifest.pages["quack_drawer_v2.html"].description);
  await expect(featured.getByAltText(manifest.pages["quack_drawer_v2.html"].artworkAlt)).toHaveAttribute("src", "./assets/home/quack.webp");
  await expect(featured.getByText("Sample Not Found")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("search intersects the union of selected categories and all sorts work", async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  const search = page.getByRole("searchbox", { name: "Search projects" });
  await search.fill("quack drawer");
  await expect(page.locator("#entries li")).toHaveCount(2);
  await page.getByRole("checkbox", { name: "Nature & Outdoors" }).check();
  await expect(page.locator("#empty-message")).toBeVisible();
  await page.getByRole("checkbox", { name: "Data & Research" }).check();
  await expect(page.locator("#entries li")).toHaveCount(2);
  await expect(page.locator("#entries h3").first()).toHaveText("Quack Drawer");
  const sort = page.getByRole("combobox", { name: "Sort projects" });
  await sort.selectOption("recent");
  await expect(page.locator("#entries h3").first()).toHaveText("Quack Drawer v2");
  await sort.selectOption("path");
  const byPath = await page.locator("#entries a").evaluateAll(links => links.map(link => link.getAttribute("href")));
  expect(byPath).toEqual(["./quack_drawer_v2.html", "./quack_drawer.html"]);
  await sort.selectOption("random");
  const shuffled = await page.locator("#entries h3").allTextContents();
  await search.fill("quack");
  expect(await page.locator("#entries h3").allTextContents()).toEqual(shuffled);
  await search.fill("no match");
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(search).toBeFocused();
  await page.getByRole("checkbox", { name: "Unsorted" }).check();
  await expect(project(page, rootTitle)).toBeVisible();
  await expect(project(page, "Quack Drawer v2")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("restores legacy favorites and persists changes and the compact view", async ({ page }) => {
  const errors = watchErrors(page);
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("seeded")) {
      localStorage.setItem("junkDrawer:favorites", '["song_forge_not_present.html","quack_drawer_v2.html"]');
      sessionStorage.setItem("seeded", "true");
    }
  });
  await open(page);
  const favorite = page.getByRole("button", { name: "Favorite Quack Drawer v2" });
  await expect(favorite).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Favorites", exact: true }).click();
  await expect(page.locator("#entries li")).toHaveCount(1);
  await favorite.click();
  await expect(page.getByRole("button", { name: "Favorites", exact: true })).toBeFocused();
  await expect(page.locator("#empty-message")).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await favorite.click();
  await expect(favorite).toBeFocused();
  await page.getByRole("button", { name: "List view" }).click();
  await expect(page.locator("#entries")).toHaveAttribute("data-view", "list");
  await page.reload();
  await expect(favorite).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "List view" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Grid view" }).click();
  await expect(page.locator("#entries")).toHaveAttribute("data-view", "grid");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("junkDrawer:favorites"))))
    .toContain("song_forge_not_present.html");
  expect(errors).toEqual([]);
});

test("favorites keep working in the tab when browser storage is full", async ({ page }) => {
  const errors = watchErrors(page);
  await page.addInitScript(() => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "junkDrawer:favorites") throw new DOMException("Storage is full", "QuotaExceededError");
      return setItem.call(this, key, value);
    };
  });
  await open(page);
  const favorite = page.getByRole("button", { name: "Favorite Quack Drawer v2" });
  await favorite.click();
  await expect(favorite).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#preference-status")).toContainText("The change applies to this tab");
  await page.getByRole("button", { name: "Favorites", exact: true }).click();
  await expect(project(page, "Quack Drawer v2")).toBeVisible();
  expect(errors).toEqual([]);
});

test("unlocking reconstructs visibility in place and locking removes hidden results", async ({ page }) => {
  const errors = watchErrors(page);
  // Serve a fixture verifier using a known test password without changing the production verifier.
  const script = await readFile(path.join(root, "assets/home/catalog.js"), "utf8");
  const fixtureHash = createHash("sha256").update("fixture password").digest("hex");
  await page.route("**/assets/home/catalog.js", route => route.fulfill({
    contentType: "text/javascript",
    body: script.replace(/(const PRIVATE_HASH = ")[a-f0-9]{64}/, "$1" + fixtureHash)
  }));
  await open(page);
  const initialCount = await page.locator("#count").textContent();
  const lock = page.getByRole("button", { name: "Unlock hidden entries" });
  await expect(project(page, "Sample Not Found")).toHaveCount(0);
  await expect(project(page, "OLAF · Benchmark Review")).toHaveCount(0);
  await page.getByRole("searchbox").fill("Sample Not Found");
  await expect(page.locator("#empty-message")).toBeVisible();
  await lock.click();
  await expect(page.getByLabel("Password", { exact: true })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(lock).toBeFocused();
  await lock.click();
  await page.getByLabel("Password", { exact: true }).fill("wrong");
  await page.getByRole("button", { name: "Unlock", exact: true }).click();
  await expect(page.locator("#lock-error")).toHaveText("Incorrect password. Try again.");
  await page.getByLabel("Password", { exact: true }).fill("fixture password");
  await page.getByRole("button", { name: "Unlock", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(project(page, "Sample Not Found")).toBeVisible();
  await expect(page.locator("#count")).toContainText("1 hidden shown");
  await page.getByRole("searchbox").fill("");
  await expect(page.locator("#count")).toContainText(initialCount);
  await page.reload();
  await expect(project(page, "Sample Not Found")).toBeVisible();
  await page.getByRole("button", { name: "Hide hidden entries" }).click();
  await expect(project(page, "Sample Not Found")).toHaveCount(0);
  await expect(page.locator("#count")).toHaveText(initialCount);
  expect(errors).toEqual([]);
});

test("surprise opens a public project even with private entries unlocked", async ({ page }) => {
  const errors = watchErrors(page);
  await page.addInitScript(() => {
    localStorage.setItem("junkDrawer:privateUnlocked", "true");
    Math.random = () => 0;
  });
  await page.route("**/junk-drawer.json", route => route.fulfill({
    json: { pages: { "404.html": { private: true, featured: true }, "openrouter.html": manifest.pages["openrouter.html"] } }
  }));
  await page.route("**/openrouter.html", route => route.fulfill({ body: "Opened public project" }));
  await open(page, { tree: [] });
  await expect(project(page, "404")).toBeVisible();
  await page.getByRole("button", { name: "Surprise me" }).click();
  await expect(page).toHaveURL(origin + "/openrouter.html");
  expect(errors).toEqual([]);
});

test("uses manifest fallback and refreshes through versions of the discovery cache", async ({ page }) => {
  const errors = watchErrors(page);
  let response = { status: 403, json: {} };
  let discoveryCalls = 0;
  await page.route(treeUrl, route => {
    discoveryCalls++;
    return route.fulfill(response);
  });
  await page.goto(origin);
  await expect(page.locator("#status")).toContainText("Showing projects from the manifest");
  await expect(project(page, "SongForge AI")).toBeVisible();
  response = { json: tree };
  await page.getByRole("button", { name: "Refresh", exact: true }).click();
  await expect(project(page, rootTitle)).toBeVisible();
  await expect(page.locator("#status")).toBeHidden();
  await page.reload();
  await expect(page.locator("#status")).toContainText("Showing cached discovery");
  expect(discoveryCalls).toBe(2);
  response = { status: 429, json: {} };
  await page.getByRole("button", { name: "Refresh", exact: true }).click();
  await expect(page.locator("#status")).toContainText("Showing the last saved catalog");
  await expect(project(page, rootTitle)).toBeVisible();
  await page.evaluate(key => {
    localStorage.setItem(key, JSON.stringify({
      savedAt: Date.now() - 60 * 60 * 1000,
      data: { rawPages: [{ path: "stale-evidence.html" }] }
    }));
  }, cacheKey);
  await page.reload();
  await expect(project(page, "Stale Evidence")).toBeVisible();
  await expect(page.locator("#status")).toContainText("Showing the last saved catalog");
  expect(errors.filter(message => !/status of (403|429)/.test(message))).toEqual([]);
});

test("a truncated tree uses the classic Contents traversal", async ({ page }) => {
  const errors = watchErrors(page);
  const visited = [];
  await page.route("https://api.github.com/repos/**/contents**", route => {
    const pathname = new URL(route.request().url()).pathname.split("/contents")[1];
    visited.push(pathname);
    return route.fulfill({ json: pathname === "/notes"
      ? [{ type: "file", name: "old flow.html", path: "notes/old flow.html" }]
      : [
        { type: "dir", name: "notes", path: "notes" },
        { type: "dir", name: "scripts", path: "scripts" }
      ] });
  });
  await open(page, { tree: [], truncated: true });
  await expect(project(page, "Old Flow")).toHaveAttribute("href", "./notes/old%20flow.html");
  expect(visited).toEqual(["", "/notes"]);
  expect(errors).toEqual([]);
});

test("missing manifest fails closed, and an arriving manifest recovers without a reload", async ({ page }) => {
  const errors = watchErrors(page);
  let available = false;
  await page.route("**/junk-drawer.json", route => route.fulfill({ json: available ? manifest : {} }));
  await open(page, { tree: [{ type: "blob", path: "404.html" }] });
  await expect(page.locator("#status")).toContainText("manifest could not be loaded");
  await expect(project(page, "404")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Surprise me" })).toBeDisabled();
  available = true;
  await page.getByRole("button", { name: "Refresh", exact: true }).click();
  await expect(project(page, "SongForge AI")).toBeVisible();
  await expect(project(page, "Sample Not Found")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("production analytics loads only for visitors who allow tracking", async ({ browser }) => {
  const homepage = await readFile(path.join(root, "index.html"), "utf8");
  const production = "https://hmarquardt.github.io/junkdrawer/";
  for (const privacy of [null, ["doNotTrack", "1"], ["globalPrivacyControl", true]]) {
    const page = await browser.newPage();
    let collectorLoads = 0;
    await page.route(production, route => route.fulfill({ contentType: "text/html", body: homepage }));
    await page.route(production + "assets/home/**", route => route.fulfill({ status: 204 }));
    await page.route("https://analytics.aismallbizguru.com/script.js", route => {
      collectorLoads++;
      return route.fulfill({ contentType: "text/javascript", body: "" });
    });
    if (privacy) {
      await page.addInitScript(([key, value]) => Object.defineProperty(navigator, key, { value }), privacy);
    }
    await page.goto(production, { waitUntil: "networkidle" });
    expect(collectorLoads).toBe(privacy ? 0 : 1);
    if (!privacy) {
      await expect(page.locator('script[data-site="as_i5CfW5DyIwS3Zd0prGvRkF"]')).toHaveCount(1);
    }
    await page.close();
  }
});

for (const width of [1440, 1024, 768, 390, 320]) {
  test(`homepage fits grid and list at ${width}px`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.setViewportSize({ width, height: 850 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page);
    await page.evaluate(() => document.fonts.ready);
    const categories = page.locator("#category-panel");
    if (width <= 760) {
      await expect(categories).not.toHaveAttribute("open");
      await page.locator("#category-summary").click();
      await expect(page.getByRole("checkbox", { name: "Nature & Outdoors" })).toBeVisible();
    }
    for (const view of ["Grid view", "List view"]) {
      await page.getByRole("button", { name: view }).click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle)).toBe("solid");
    expect(errors).toEqual([]);
  });
}
