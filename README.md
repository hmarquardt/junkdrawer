# Hank's Junk Drawer

A GitHub Pages collection of standalone, single-file browser apps and experiments.

Most pages in this repo are intentionally self-contained: one `.html` file with inline HTML, CSS, and JavaScript. There is no build step and no backend for the base apps. The homepage discovers pages in the repository and uses `junk-drawer.json` to curate the Showcase and enrich the searchable catalog.

## Current Apps

**EditBench:** `editbench.html` is a standalone, local-first optical workbench for evaluating AI-generated image edits against a reference image and instruction. It supports SingleFile HTML, RFC 2557 MHTML, and manual multi-image imports (detached `DOMParser`, scripts stripped, remote URLs and active SVGs blocked), runs deterministic computer vision locally in a Web Worker (`$0.00`), and offers optional bring-your-own-key OpenRouter hybrid multimodal scoring defaulting to `openai/gpt-5.6-luna` (pairwise, `reasoning.max_tokens = 512`, RAM-only API key). Run `npx playwright test tests/editbench.spec.js` for browser tests, and rebuild its 1200×630 social card with `python3 tools/generate-editbench-card.py`.

**The AI Footprint Is Not Fixed:** `ai-data-center-footprint.html` is a standalone, source-linked editorial and scenario lab covering data-center environmental impacts, community agreements, and operator efficiency. All scenario inputs remain in the browser tab; no API key, persistence or new service is required. Run `node tests/ai-data-center-footprint.cjs` for model and DOM-stub checks, and `npx playwright test tests/ai-data-center-footprint.spec.js` for browser checks. Rebuild its 1200×630 social card with `python tools/generate-ai-data-center-footprint-card.py` (Pillow and DejaVu fonts). It follows the existing GitHub Pages release/rollback procedure; Pages does not permit custom response headers.

| App | File | Purpose |
|---|---|---|
| RWS Time Block Timer | `rwstime.html` | Countdown helper for timesheet blocks. |
| Collection of Absurdities | `collectionofabsurdities.html` | A collection of odd stories and absurd links. |
| Bookmarklet Collection | `bookmarklets.html` | Local bookmarklet shelf with drag-to-bookmarks links and highlighted source. |
| Signal Drawer | `signal-drawer.html` | Local RSS/topic tracker with configurable feeds, key terms, source diagnostics, and cached results. |
| Pontifex Daily Desk | `pontifex-daily-desk.html` | Educational Solitaire/Pontifex cipher notebook with daily public seed keying. |
| Manual Party Line | `manual-party-line.html` | One-to-one WebRTC video/audio chat using manual copy/paste signaling. |
| Crypto Mood Ring | `crypto-mood-ring.html` | Local-first crypto dashboard with market data, RSS news, IndexedDB retention, and optional OpenAI commentary. |
| Waypoint Route Builder | `waypoint-route-builder.html` | Build ordered map routes from latitude/longitude pairs with Google Maps exports. |

`private-test.html` is intentionally hidden by metadata.

## How The Homepage Works

`index.html` features selected projects in the Showcase and lists all discoverable projects in the Complete Drawer. It discovers HTML files through the GitHub repository tree, falls back to directory traversal if GitHub truncates the tree, and merges discovered paths with the deployed manifest. During an API outage, the homepage uses the most recent cached discovery for up to seven days or falls back to manifest entries. Refresh skips the ten-minute freshness window.

The homepage then reads `junk-drawer.json` for display metadata:

```json
{
  "pages": {
    "crypto-mood-ring.html": {
      "title": "Crypto Mood Ring",
      "description": "Local-first crypto dashboard for market ticks, RSS news, and optional LLM vibes.",
      "emoji": "₿",
      "categories": ["Data & Research", "AI & Agents"]
    },
    "private-test.html": {
      "hide": true
    }
  }
}
```

Supported metadata fields:

| Field | Purpose |
|---|---|
| `title` | Display name for the page card. |
| `description` | Short explanation shown under the title. |
| `emoji`, `accent` | Existing display metadata retained for compatibility. |
| `version` | Deployment footer version in `YYYY.MM.DD.N` format, used for Recently updated. |
| `categories` | Array of catalog category labels. The first label is primary. Multiple selected categories match any of those labels. |
| `featured` | Set to `true` to include a public entry in the Showcase. |
| `featuredOrder` | Numeric order, from lowest to highest. Ties and unordered projects sort by title. |
| `artwork`, `artworkAlt` | Repository-relative raster artwork below `assets/` and its alt text. |
| `hide`, `hidden`, `private` | Set any of these to `true` to keep an entry out of the locked catalog. The Showcase and Surprise me always use public entries. Anyone with a GitHub Pages URL can still open its page. |

Automatically discovered pages can appear without a manifest entry. They use a title generated from the filename and appear under Unsorted until categorized. Favorites retain their existing browser storage key. Run the homepage regression suite with `npx playwright test tests/homepage.spec.js` after installing `@playwright/test` and Chrome.

## Project Direction

This started as a simple GitHub Pages index for random standalone HTML pages. Over time it has become a small local-first app shelf:

- The homepage now auto-discovers pages and uses `junk-drawer.json` for clean cards.
- Favicons and web app manifest assets were added.
- Several tools now use `localStorage` or IndexedDB for local-only persistence.
- RSS apps include proxy settings because browser RSS fetches often fail due to CORS.
- Crypto Mood Ring added optional OpenAI analysis, Coinbase/Kraken WebSocket options, REST fallback, dashboard help, and safer LLM JSON parsing.
- Manual Party Line added a backend-free WebRTC proof of concept with copy/paste signaling.
- Pontifex Daily Desk added an educational cipher notebook with daily public seed support.

## App Notes

### Signal Drawer

Signal Drawer is a personal RSS/topic tracker. It stores sources, key terms, article cache, hidden/saved state, settings, and diagnostics in browser storage. It supports RSS proxy configuration because many feeds do not allow direct browser fetches.

### Crypto Mood Ring

Crypto Mood Ring is a research dashboard, not a trading tool. It does not place trades, connect to wallets, or connect to exchange accounts.

It uses:

- Dexie/IndexedDB for coins, price ticks, snapshots, news articles, logs, and LLM analysis history.
- `localStorage` for settings and an optional remembered OpenAI API key.
- CoinGecko REST polling as the reliable default market data path.
- Optional Coinbase, Kraken, or Binance WebSocket feeds for live market data.
- RSS feeds plus a configurable proxy for crypto news.
- Optional OpenAI Responses API calls for educational “market vibes,” clearly labeled as not financial advice.

### Manual Party Line

Manual Party Line is a v1 WebRTC demo. It has no signaling server. Offer/answer JSON must be manually copied between users. Public STUN servers are included, but restrictive networks may require TURN.

### Pontifex Daily Desk

Pontifex Daily Desk implements Bruce Schneier’s Solitaire/Pontifex cipher for education. It clearly warns that this is not modern secure encryption. It can derive a reproducible daily public seed from NASA APOD and optionally combine it with a private phrase.

## Adding A New Page

1. Add a standalone `.html` file to the repository root.
2. Commit and push it.
3. Add an entry to `junk-drawer.json` if you want a custom title, description, or emoji.
4. GitHub Pages will serve it after deployment.

Example metadata:

```json
{
  "pages": {
    "new-tool.html": {
      "title": "New Tool",
      "description": "Short description of what it does.",
      "emoji": "🧰"
    }
  }
}
```

## Local-First Storage

Several apps store data only in the browser. All pages share one browser storage budget
(they live on the same origin), so storage is a shared resource across the whole collection:

- `localStorage` holds small, bounded settings and preferences (kilobytes, not megabytes).
- IndexedDB holds larger or growing data — histories, imported documents, corpora, cached
  responses, images and audio blobs — ideally as individual records with a retention policy
  (a record cap, age limit, or an explicit clear option in the app).
- Clearing browser site data will remove locally stored app data.
- `localStorage` is not secure storage. Do not store sensitive secrets on shared machines.

To inspect what's stored — usage vs. quota, per-key sizes, owning app, IndexedDB databases,
and safe cleanup candidates — open **`storage-manager.html`**. Details and per-app risk
classifications: `docs/storage-audit-2026-08.md`.

## Network And CORS Limitations

These apps run from static hosting, so there is no private backend by default.

Important limitations:

- RSS feeds may fail because many sites block browser cross-origin requests.
- Proxy settings are included in RSS-heavy apps, but public proxies can be slow or unreliable.
- WebSocket market feeds can fail because of region, network, VPN, firewall, or browser policy.
- OpenAI API keys used in the browser are visible to that browser session and should be treated carefully.

## Analytics

The homepage uses the registered CFLab Analytics site on the production GitHub Pages origin and honors Do Not Track and Global Privacy Control.

`analytics-lite.js` is the optional JunkStats browser tracking helper for standalone pages. It sends privacy-conscious pageview payloads to `https://lab.aismallbizguru.com/api/analytics/collect` without cookies, tokens, build tooling, or external dependencies.

See [`docs/analytics-lite-js.md`](docs/analytics-lite-js.md) for usage and configuration.

The hidden [`analytics-dashboard.html`](analytics-dashboard.html) page provides a token-protected multi-site JunkStats dashboard for pageviews, visitors, sessions, pages, referrers, and recent visits. See [`docs/analytics-dashboard.md`](docs/analytics-dashboard.md) for usage and token handling.

## GitHub Pages

This repo is intended to be deployed directly through GitHub Pages from `main`.

Typical URL format:

```text
https://hmarquardt.github.io/junkdrawer/
```

Because this is a repo-based Pages site, app links and assets should use relative paths where possible.

## Development Style

The default pattern is:

- Single-file app.
- Inline CSS and JavaScript.
- No build system.
- No backend unless a future app explicitly introduces one.
- Vanilla JavaScript unless a CDN library is clearly useful.
- Local-first data storage where practical.

External CDN libraries currently used where useful include Dexie and Chart.js in Crypto Mood Ring.

## Favicons And PWA Assets

The repo includes favicon and manifest assets:

```text
favicon.ico
favicon.svg
favicon-96x96.png
apple-touch-icon.png
site.webmanifest
web-app-manifest-192x192.png
web-app-manifest-512x512.png
```

Standalone pages can reference these with relative paths.

## Git Workflow

`main` is shared: local development and the Overhead data workflow both commit to it, so `origin/main`
can advance while a checkout sits idle. The policy lives in [`AGENTS.md`](AGENTS.md) under **Git
Synchronization**, with a helper for the mechanical parts:

```bash
.agents/skills/junkdrawer-git-sync/scripts/git-sync.sh check      # fetch + report; sync if behind
.agents/skills/junkdrawer-git-sync/scripts/git-sync.sh sync       # fast-forward when unambiguously safe
.agents/skills/junkdrawer-git-sync/scripts/git-sync.sh pre-push   # gate a push (exit 0 = safe)
.agents/skills/junkdrawer-git-sync/scripts/git-sync.sh verify     # confirm origin/main has HEAD
```

The helper never pushes, resets, cleans, stashes, rebases or force-updates, and never deletes
untracked files. A non-fast-forward push rejection means the remote moved — fetch, reconcile, and push
again rather than forcing. Behaviour is covered by `bash tests/git-sync.sh` (disposable repositories).

## Agent Skills

The `skills/` directory contains reusable agent workflows for common tasks. Skills are loaded by an agent when a task matches their description.

### Available Skills

| Skill | Purpose |
|---|---|
| `skills/new-page-workflow.md` | Guide for creating a new single-file HTML tool |
| `skills/version-bump-workflow.md` | Guide for safely incrementing version numbers |
| `.agents/skills/junkdrawer-new-page/` | Auto-discovered SKILL.md: full new-page creation and registration workflow |
| `.agents/skills/junkdrawer-version-bump/` | Auto-discovered SKILL.md + `scripts/bump-version.sh` helper |
| `.agents/skills/openrouter-model-selector/` | Auto-discovered SKILL.md: provider-grouped OpenRouter model selector pattern |
| `.agents/skills/junkdrawer-compliance-audit/` | Auto-discovered SKILL.md + `scripts/audit.sh` repo convention checker |
| `.agents/skills/junkdrawer-page-testing/` | Auto-discovered SKILL.md: Playwright testing pattern for file:// pages |
| `.agents/skills/junkdrawer-git-sync/` | Auto-discovered SKILL.md + `scripts/git-sync.sh`: fetch/report, safe fast-forward, pre-push gate, push verification |

Canonical skill location is `.agents/skills/` (the vendor-neutral Agent Skills path read by Codex, opencode, Cursor, Copilot, Gemini CLI, and others). `.claude/skills/` holds symlinks to each skill for Claude Code compatibility.

## Limitations

- The homepage works best when the repository is public because it uses the GitHub public contents API.
- GitHub API responses may be cached briefly.
- Browser storage is per-browser and per-device.
- Static apps cannot hide API keys from the user's browser.
- Public proxies and public market APIs can rate-limit, time out, or change behavior.
