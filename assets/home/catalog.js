(() => {
  "use strict";

  const CONFIG = {
    owner: "hmarquardt",
    repo: "junkdrawer",
    branch: "main",
    rootPath: "",
    maxDepth: 3
  };
  const CATEGORIES = [
    "Tools & Utilities", "Games & Oddities", "AI & Agents", "Data & Research",
    "Nature & Outdoors", "Civic & Community", "Developer Workbenches",
    "Creative & Music", "Guides & Learning", "Unsorted"
  ];
  const IGNORED_DIRS = new Set(["node_modules", "vendor", "assets", "images", "img", "css", "js", "scripts", "styles"]);
  const PRIVATE_HASH = "7891bf445994c20082d7797cb15084864b9f3a76da9b01b76c04eb8393de65dd";
  const UNLOCK_KEY = "junkDrawer:privateUnlocked";
  const FAVORITES_KEY = "junkDrawer:favorites";
  const VIEW_KEY = "junkDrawer:view";
  const FRESH_AGE = 10 * 60 * 1000;
  const MAX_CACHE_AGE = 7 * 24 * 60 * 60 * 1000;
  const STORAGE_LIMIT = 12 * 1024;

  const $ = id => document.getElementById(id);
  const entries = $("entries");
  const dialog = $("lock-dialog");
  const password = $("password");
  const repoInfo = inferRepoInfo();
  const repo = [repoInfo.owner, repoInfo.repo].map(encodeURIComponent).join("/");
  const api = `https://api.github.com/repos/${repo}`;
  const cacheKey = `junkDrawer:${repo}/${CONFIG.branch}/${CONFIG.rootPath || "root"}`;
  const alphabetical = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

  let pages = [];
  let manifest;
  let discovery;
  let loading = false;
  let favoritesOnly = false;
  let showPrivate = readPreference(UNLOCK_KEY) === "true";
  let view = readPreference(VIEW_KEY) === "list" ? "list" : "grid";
  let favorites = new Set(readFavorites());
  let favoritesPersisted = true;
  const selectedCategories = new Set();
  let shuffleRanks = new Map();

  const smallScreen = matchMedia("(max-width: 760px)");
  $("category-panel").open = !smallScreen.matches;
  smallScreen.addEventListener("change", event => {
    $("category-panel").open = !event.matches;
  });

  for (const category of CATEGORIES) {
    const label = document.createElement("label");
    label.className = "category-option";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.value = category;
    label.append(input, category);
    $("category-options").append(label);
  }

  $("search").addEventListener("input", renderCatalog);
  $("sort").addEventListener("change", () => {
    shuffleRanks = new Map();
    renderCatalog();
  });
  $("categories").addEventListener("change", ({ target }) => {
    if (target.checked) selectedCategories.add(target.value);
    else selectedCategories.delete(target.value);
    updateCategorySummary();
    renderCatalog();
  });
  $("favorites").addEventListener("click", () => {
    favoritesOnly = !favoritesOnly;
    renderCatalog();
  });
  $("clear").addEventListener("click", () => {
    $("search").value = "";
    selectedCategories.clear();
    updateCategorySummary();
    for (const input of $("categories").querySelectorAll("input")) input.checked = false;
    favoritesOnly = false;
    renderCatalog();
    $("search").focus();
  });
  for (const button of document.querySelectorAll("[data-view][aria-pressed]")) {
    button.addEventListener("click", () => {
      view = button.dataset.view;
      if (!writePreference(VIEW_KEY, view)) showPreferenceError();
      updateView();
    });
  }
  entries.addEventListener("click", event => {
    const button = event.target.closest(".favorite");
    if (!button) return;
    const path = button.dataset.path;
    if (favoritesPersisted) favorites = new Set(readFavorites());
    if (favorites.has(path)) favorites.delete(path);
    else favorites.add(path);
    const encoded = JSON.stringify([...favorites]);
    favoritesPersisted = encoded.length * 2 <= STORAGE_LIMIT && writePreference(FAVORITES_KEY, encoded);
    if (!favoritesPersisted) showPreferenceError();
    renderCatalog();
    const replacement = entries.querySelector(`[data-path="${CSS.escape(path)}"]`);
    (replacement || $("favorites")).focus();
  });
  window.addEventListener("storage", event => {
    if (event.key !== FAVORITES_KEY || !favoritesPersisted) return;
    favorites = new Set(readFavorites());
    renderCatalog();
  });
  $("surprise").addEventListener("click", () => {
    const eligible = pages.filter(page => !page.isPrivate);
    if (eligible.length) location.assign(eligible[Math.floor(Math.random() * eligible.length)].url);
  });
  $("refresh").addEventListener("click", () => loadCatalog(true));
  $("lock").addEventListener("click", () => {
    if (showPrivate) {
      showPrivate = false;
      if (!writePreference(UNLOCK_KEY, null)) showPreferenceError();
      updateLock();
      renderCatalog();
    } else {
      dialog.showModal();
    }
  });
  $("cancel").addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => {
    password.value = "";
    password.removeAttribute("aria-invalid");
    $("lock-error").textContent = "";
    $("lock").focus();
  });
  $("lock-form").addEventListener("submit", verifyPassword);

  updateLock();
  updateView();
  loadCatalog(false);

  function inferRepoInfo() {
    if (CONFIG.owner && CONFIG.repo) return CONFIG;
    if (location.hostname.endsWith(".github.io")) {
      const owner = location.hostname.slice(0, -".github.io".length);
      return { owner, repo: location.pathname.split("/").filter(Boolean)[0] || location.hostname };
    }
    return CONFIG;
  }

  function readPreference(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }

  function writePreference(key, value) {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  }

  function readFavorites() {
    try {
      const saved = JSON.parse(readPreference(FAVORITES_KEY));
      return Array.isArray(saved) ? saved.filter(path => typeof path === "string") : [];
    } catch {
      return [];
    }
  }

  function showPreferenceError() {
    $("preference-status").hidden = false;
    $("preference-status").textContent = "The change applies to this tab. Browser storage could not save it for your next visit.";
  }

  function readCache() {
    try {
      const raw = readPreference(cacheKey);
      if (!raw || raw.length > 512 * 1024) return;
      const { savedAt, data } = JSON.parse(raw);
      const age = Date.now() - savedAt;
      const items = data?.paths ?? data?.rawPages ?? data?.pages;
      if (!Array.isArray(items) || !Number.isFinite(age) || age < 0 || age > MAX_CACHE_AGE) return;
      return { savedAt, items };
    } catch {
      return;
    }
  }

  function saveCache(snapshot) {
    const paths = snapshot.items.map(item => item.path);
    const value = JSON.stringify({ savedAt: snapshot.savedAt, data: { paths } });
    if (value.length * 2 <= STORAGE_LIMIT) writePreference(cacheKey, value);
  }

  function encodePath(path) {
    return "./" + path.split("/").map(encodeURIComponent).join("/");
  }

  function stripRoot(path) {
    const prefix = CONFIG.rootPath + "/";
    return CONFIG.rootPath && path.startsWith(prefix) ? path.slice(prefix.length) : path;
  }

  function isPagePath(path) {
    return typeof path === "string" && /\.html$/i.test(path) && path.toLowerCase() !== "index.html" &&
      path.split("/").every(segment => segment && segment !== "." && segment !== ".." && !segment.includes("\\"));
  }

  function allowedDirectory(name) {
    return !name.startsWith(".") && !IGNORED_DIRS.has(name.toLowerCase());
  }

  function discoverable(path) {
    const relative = stripRoot(path);
    if (!isPagePath(relative)) return false;
    const parts = relative.split("/");
    const name = parts.pop();
    return !name.startsWith(".") && parts.length <= CONFIG.maxDepth && parts.every(allowedDirectory);
  }

  async function requestJson(url, options = {}) {
    const response = await fetch(url, { ...options, signal: AbortSignal.timeout(7000) });
    if (!response.ok) {
      const error = new Error(`Catalog request returned HTTP ${response.status}.`);
      error.status = response.status;
      throw error;
    }
    return response.json();
  }

  async function loadManifest() {
    const relative = "junk-drawer.json";
    const rawPath = [CONFIG.rootPath, relative].filter(Boolean).map(part => encodePath(part).slice(2)).join("/");
    for (const url of [
      `./${relative}`,
      `https://raw.githubusercontent.com/${repo}/${encodeURIComponent(CONFIG.branch)}/${rawPath}`
    ]) {
      try {
        const data = await requestJson(url, { cache: "no-cache" });
        if (data.pages && typeof data.pages === "object" && !Array.isArray(data.pages)) return data;
      } catch {
        // Try the repository copy when the deployed manifest is unavailable.
      }
    }
    return null;
  }

  async function discoverPages() {
    const headers = { Accept: "application/vnd.github+json" };
    const branch = encodeURIComponent(CONFIG.branch);
    const result = await requestJson(`${api}/git/trees/${branch}?recursive=1`, { headers });
    if (result.truncated) return scanDirectory(CONFIG.rootPath, 0, headers);
    if (!Array.isArray(result.tree)) throw new Error("GitHub did not return a repository tree.");
    const prefix = CONFIG.rootPath ? CONFIG.rootPath + "/" : "";
    return result.tree.filter(item =>
      item.type === "blob" && item.mode !== "120000" && typeof item.path === "string" &&
      item.path.startsWith(prefix) && discoverable(item.path)
    );
  }

  async function scanDirectory(path, depth, headers) {
    const suffix = path ? "/" + encodePath(path).slice(2) : "";
    let items;
    try {
      items = await requestJson(`${api}/contents${suffix}?ref=${encodeURIComponent(CONFIG.branch)}`, { headers });
    } catch (error) {
      if (depth > 0 && error.status === 404) return [];
      throw error;
    }
    if (!Array.isArray(items)) throw new Error("GitHub did not return a directory listing.");
    const found = [];
    for (const item of items) {
      if (item.type === "file" && discoverable(item.path)) found.push(item);
      if (item.type === "dir" && depth < CONFIG.maxDepth && allowedDirectory(item.name)) {
        found.push(...await scanDirectory(item.path, depth + 1, headers));
      }
    }
    return found;
  }

  async function loadCatalog(forceRefresh) {
    if (loading) return;
    loading = true;
    $("refresh").disabled = true;
    $("status").textContent = pages.length ? "Checking GitHub for updates…" : "Opening the drawer…";
    const cached = readCache();
    const fresh = cached && Date.now() - cached.savedAt <= FRESH_AGE;
    const useCache = !forceRefresh && fresh;
    const discoveryRequest = useCache ? null : discoverPages().catch(() => null);

    try {
      const latestManifest = await loadManifest();
      if (!latestManifest && !manifest) {
        $("featured-empty").textContent = "No featured projects are available right now.";
        $("status").textContent = "The catalog manifest could not be loaded. Use Refresh to try again.";
        return;
      }
      if (!latestManifest) {
        $("status").textContent = "The manifest could not be refreshed. Keeping the last loaded catalog.";
        return;
      }
      manifest = latestManifest;
      const cachedItems = discovery?.items ?? cached?.items;
      applyCatalog(cachedItems ?? []);
      if (useCache) {
        $("status").textContent = "Showing cached discovery. Refresh checks GitHub again.";
        return;
      }

      $("status").textContent = "Checking GitHub for more projects…";
      const found = await discoveryRequest;
      if (found) {
        discovery = { items: found, savedAt: Date.now() };
        saveCache(discovery);
        applyCatalog(found);
        $("status").textContent = "";
      } else {
        $("status").textContent = (cachedItems
          ? "GitHub discovery is unavailable. Showing the last saved catalog."
          : "GitHub discovery is unavailable. Showing projects from the manifest.");
      }
    } finally {
      loading = false;
      $("refresh").disabled = false;
    }
  }

  function applyCatalog(items) {
    const byPath = new Map();
    for (const item of items) {
      const entry = typeof item === "string" ? { path: item } : item;
      if (typeof entry?.path !== "string") continue;
      const relative = stripRoot(entry.path);
      if (discoverable(entry.path)) byPath.set(relative, entry);
    }
    for (const [path, metadata] of Object.entries(manifest.pages)) {
      const relative = stripRoot(path);
      if (isPagePath(relative)) byPath.set(relative, { ...byPath.get(relative), ...metadata });
    }

    pages = Array.from(byPath, ([path, metadata]) => {
      const name = path.split("/").pop().replace(/\.html$/i, "");
      const categories = Array.isArray(metadata.categories)
        ? [...new Set(metadata.categories.filter(category => CATEGORIES.includes(category)))]
        : [];
      return {
        ...metadata,
        path,
        url: encodePath(path),
        title: metadata.title || name.replace(/[-_]+/g, " ").replace(/\b\w/g, char => char.toUpperCase()),
        description: metadata.description || "",
        categories: categories.length ? categories : ["Unsorted"],
        isPrivate: Boolean(metadata.hide || metadata.hidden || metadata.private || metadata.isPrivate)
      };
    });
    renderShowcase();
    renderCatalog();
    $("surprise").disabled = !pages.some(page => !page.isPrivate);
  }

  function versionCompare(a, b) {
    const version = /^(\d{4})\.(\d{2})\.(\d{2})\.(\d+)$/;
    const left = version.exec(a.version)?.slice(1).map(Number) ?? [0, 0, 0, 0];
    const right = version.exec(b.version)?.slice(1).map(Number) ?? [0, 0, 0, 0];
    for (let i = 0; i < left.length; i++) {
      if (left[i] !== right[i]) return right[i] - left[i];
    }
    return compareByTitle(a, b);
  }

  function compareByTitle(a, b) {
    return alphabetical.compare(a.title, b.title) || alphabetical.compare(a.path, b.path);
  }

  function displayedPages() {
    const query = $("search").value.trim().toLowerCase();
    const visible = pages.filter(page =>
      (showPrivate || !page.isPrivate) &&
      (!favoritesOnly || favorites.has(page.path)) &&
      (!selectedCategories.size || page.categories.some(category => selectedCategories.has(category))) &&
      [page.title, page.path, page.description, ...page.categories].some(value => String(value).toLowerCase().includes(query))
    );

    switch ($("sort").value) {
      case "recent": return visible.sort(versionCompare);
      case "path": return visible.sort((a, b) => alphabetical.compare(a.path, b.path));
      case "random":
        for (const page of visible) {
          if (!shuffleRanks.has(page.path)) shuffleRanks.set(page.path, Math.random());
        }
        return visible.sort((a, b) => shuffleRanks.get(a.path) - shuffleRanks.get(b.path));
      default: return visible.sort(compareByTitle);
    }
  }

  function renderShowcase() {
    const featured = pages.filter(page => !page.isPrivate && page.featured === true);
    const order = page => Number.isFinite(page.featuredOrder) ? page.featuredOrder : Infinity;
    featured.sort((a, b) => order(a) - order(b) || compareByTitle(a, b));

    $("featured").innerHTML = featured.map(page => {
      const art = typeof page.artwork === "string" && /^assets\/[\w/-]+\.(?:avif|webp|jpe?g|png)$/i.test(page.artwork)
        ? `<img src="${encodePath(page.artwork)}" alt="${escapeHtml(page.artworkAlt)}" loading="lazy" decoding="async">`
        : "";
      return `<article class="feature">
        <a href="${page.url}" aria-labelledby="feature-${encodeURIComponent(page.path)}">
          <div class="feature-art${art ? "" : " no-art"}" data-initial="${escapeHtml(String(page.title).charAt(0))}">${art}</div>
          <div class="feature-caption">
            <p class="project-category feature-category">${escapeHtml(page.categories[0])}</p>
            <h3 class="feature-title" id="feature-${encodeURIComponent(page.path)}">${escapeHtml(page.title)} <span aria-hidden="true">↗</span></h3>
            <p>${escapeHtml(page.description)}</p>
          </div>
        </a>
      </article>`;
    }).join("");
    for (const image of $("featured").querySelectorAll("img")) {
      image.addEventListener("error", () => {
        image.parentElement.classList.add("no-art");
        image.remove();
      }, { once: true });
    }
    $("featured-empty").hidden = featured.length > 0;
    $("featured-empty").textContent = featured.length ? "" : "No featured projects are available right now.";
  }

  function renderCatalog() {
    const active = document.activeElement;
    const focusPath = entries.contains(active) ? active.closest("[data-entry]")?.dataset.entry : null;
    const focusSelector = active.matches(".favorite") ? ".favorite" : ".entry-link";
    const visible = displayedPages();
    const publicCount = pages.filter(page => !page.isPrivate).length;
    const hiddenCount = showPrivate ? visible.filter(page => page.isPrivate).length : 0;
    const shown = visible.length - hiddenCount;
    $("count").textContent = manifest
      ? `${shown === publicCount ? shown : `${shown} of ${publicCount}`} public ${publicCount === 1 ? "project" : "projects"}${hiddenCount ? ` · ${hiddenCount} hidden shown` : ""}`
      : "";
    $("favorites").setAttribute("aria-pressed", String(favoritesOnly));
    $("empty").hidden = !manifest || visible.length > 0;
    $("empty-message").textContent = favoritesOnly ? "No favorites match this view." : "No projects match this view.";
    $("clear").hidden = !$("search").value && !selectedCategories.size && !favoritesOnly;
    entries.innerHTML = visible.map(page => {
      const favorite = favorites.has(page.path);
      const category = page.categories[0];
      const title = escapeHtml(page.title);
      return `<li class="entry" data-entry="${escapeHtml(page.path)}" data-category="${escapeHtml(category)}">
        <a class="entry-link" href="${page.url}" aria-labelledby="entry-${encodeURIComponent(page.path)}">
          <p class="project-category">${escapeHtml(page.categories.join(" · "))}${page.isPrivate ? " · Hidden" : ""}</p>
          <h3 id="entry-${encodeURIComponent(page.path)}">${title}</h3>
          ${page.description ? `<p class="entry-description">${escapeHtml(page.description)}</p>` : ""}
          <p class="entry-meta${page.description ? "" : " has-path"}"><span class="entry-path">${escapeHtml(page.path)}${page.version ? " · " : ""}</span>${escapeHtml(page.version)}</p>
        </a>
        <button type="button" class="favorite" data-path="${escapeHtml(page.path)}" aria-label="Favorite ${title}" aria-pressed="${favorite}"><span aria-hidden="true">${favorite ? "★" : "☆"}</span></button>
      </li>`;
    }).join("");
    if (focusPath) {
      const replacement = entries.querySelector(`[data-entry="${CSS.escape(focusPath)}"] ${focusSelector}`);
      replacement?.focus({ preventScroll: true });
    }
  }

  function updateCategorySummary() {
    $("category-summary").textContent = selectedCategories.size
      ? `Categories (${selectedCategories.size})`
      : "Categories";
  }

  function updateView() {
    entries.dataset.view = view;
    for (const button of document.querySelectorAll("[data-view][aria-pressed]")) {
      button.setAttribute("aria-pressed", String(button.dataset.view === view));
    }
  }

  function updateLock() {
    $("lock").textContent = showPrivate ? "Hide hidden entries" : "Unlock hidden entries";
    if (showPrivate) $("lock").removeAttribute("aria-haspopup");
    else $("lock").setAttribute("aria-haspopup", "dialog");
  }

  async function verifyPassword(event) {
    event.preventDefault();
    const raw = password.value.trim();
    if (!raw || $("unlock").disabled) return;
    $("unlock").disabled = true;
    try {
      const data = new TextEncoder().encode(raw);
      const hash = await crypto.subtle.digest("SHA-256", data);
      const hex = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
      if (!dialog.open || password.value.trim() !== raw) return;
      if (hex === PRIVATE_HASH) {
        showPrivate = true;
        if (!writePreference(UNLOCK_KEY, "true")) showPreferenceError();
        updateLock();
        dialog.close();
        renderCatalog();
      } else {
        $("lock-error").textContent = "Incorrect password. Try again.";
        password.setAttribute("aria-invalid", "true");
        password.select();
      }
    } catch {
      $("lock-error").textContent = "This browser could not verify the password.";
    } finally {
      $("unlock").disabled = false;
    }
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[char]);
  }
})();
