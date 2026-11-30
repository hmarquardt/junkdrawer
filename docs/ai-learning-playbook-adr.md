# Architectural Decision Record — AI Learning Playbook (Project Renaissance)

**Date:** 2026-11-30  
**Target Artifact:** `ai-learning-playbook.html` (Public URL preserved: `https://hmarquardt.github.io/junkdrawer/ai-learning-playbook.html`)  
**Baseline Version:** `2026.09.06.3`  
**Status:** Accepted — Guiding Phases 1–4 Implementation

---

## 1. Phase 0 Discovery & Baseline Inventory

### 1.1 Existing Artifact Summary
`ai-learning-playbook.html` (420 lines, ~142 KB single file) currently delivers:
- **9 tabs:** Start (`#start`), Build a Session (`#builder`), Learning Modes (`#modes`), Voice (`#voice`), Prompt Library (`#library`), Cost (`#cost`), Evidence (`#evidence`), Terms (`#terms`), Parent Guide (`#guide`).
- **Start page:** Hero with 5-item checklist and 8 scenario quick-jump buttons.
- **Session Builder:** 7 form cards (Learner, Goal [12 options], Approach [Show me / Work with me / Let me try], Learning Modes [13 checkboxes], Language of Instruction [English / Spanish / Bilingual support / Let AI adapt + 7 bilingual helps + primary/support direction], Session [duration, intensity, optional materials], Schoolwork Assistance [Learning-first / Balanced / Get me unstuck]) generating a live prompt.
- **Learning Modes:** 3-stage continuum + 10 mode cards with starter prompts.
- **Voice Guide:** 16 voice uses + 9 spoken starter scripts (including bilingual scripts) + ChatGPT voice/parental-controls note.
- **Prompt Library:** 34 prompts (28 core + 6 bilingual) with search and grade/subject/goal/mode/time filters.
- **Cost Calculator:** Fixed $20/mo ChatGPT Plus vs. configurable human tutor rate, sessions/week, hours/session, and months/year, plus 9 reasons to use human expertise.
- **Evidence:** 11 learning-science principles, Harvard 2025 college physics AI tutor RCT callout, 2025 K–12 ITS systematic review note, El Salvador vs. NYC policy comparison, editorial stance, and IES/EEF links.
- **Terms & Parent Guide:** 25 bilingual glossary terms (highlighting Learning Styles myth), 3 age-band supervision cards, bilingual family guidance, 3-check verification habit, and 3 FAQ disclosures.

### 1.2 Verified Defects in Baseline (`2026.09.06.3`)
All findings below were verified directly against `ai-learning-playbook.html` and live Playwright browser checks (`375px` and `1440px`, EN & ES):

1. **Duplicate / Superseded JavaScript Implementations:** Two separate inline `<script>` blocks (lines 60–155 and 156–418) define competing datasets (`promptData` [28] vs `prompts` [34], `voiceUses` [12] vs [16], `scripts` [4] vs [9]), duplicate `generate()`/`generateLocalized()` and `renderPrompts()` functions, duplicate DOM event listeners, and a `MutationObserver` hack to translate Script 1's status strings. Every keystroke generates the prompt twice and every filter change renders the library twice.
2. **Grade Filter Excludes Generic Prompts:** `(!vals[0]||p[4].includes(vals[0]))` omits all 10 prompts tagged `'All'` when a specific grade band (e.g., `K–2`) is selected (verified: `K–2` returned 4 prompts instead of 14 and excluded `"Teach this from scratch"`).
3. **Clipboard Fallback Falsely Reports Success:** `document.execCommand('copy')` return value is ignored and errors are uncaught; button labels unconditionally flash English `'Copied ✓'` even in Spanish or on failure, and copies from non-builder tabs silently update the hidden `#builderStatus` element.
4. **Fragile DOM TreeWalker Localization & Coupled Languages:** Spanish localization walks DOM text nodes matching trimmed strings against a lookup map, leaving multiple strings untranslated (`Copied ✓`, external link labels, `ChatGPT Plus`) and coupling prompt language directly to interface language instead of cleanly separating UI language from tutoring language.
5. **Form Validation & Calculator Gaps:** `#age` accepts arbitrary non-numeric strings; calculator inputs accept negative values; AI cost is hardcoded at `$240/year` regardless of months selected or free/custom tiers; unchecking all bilingual support checkboxes yields an empty clause (`Selected supports: .`).
6. **Accessibility & Contrast Issues:** `.result-card` sets `aria-live="polite"` on the entire prompt container (causing screen readers to re-read ~2,000 characters on every keystroke); radio/checkbox groups lack `<fieldset>`/`<legend>`; links in `.policy.right` use `#174f3d` on `#d95d50` (~1.7:1 contrast, failing WCAG AA); copy feedback outside the builder lacks a visible live region.
7. **Missing Metadata & Unloaded Fonts:** Missing `<link rel="canonical">`, Open Graph, and Twitter Card tags; CSS references `Fraunces`, `DM Mono`, and `Manrope` without loading them.
8. **Safety & Research Gaps:** Prompts omit age-appropriate supervision/adult-operator instructions for younger learners, academic-integrity reminders, and verification prompts; provider policies only mention ChatGPT without documenting Anthropic (18+) and Google Gemini (13+ / Family Link) differences; research section lacks cognitive offloading / AI dependency evidence (e.g., Bastani et al., 2025 PNAS) and explicit distinction between peer-reviewed research, preprints, and program reports.

### 1.3 Analytics & Privacy Review
- `analytics-lite.js` (required on public Junkdrawer pages per `AGENTS.md`) sends pageview metadata (`window.location.href`, `pathname`, `search`, `document.title`, viewport, referrer, and random `visitor_id`/`session_id`) while respecting Do Not Track.
- **Privacy Architecture Rule:** The playbook MUST NEVER encode any learner alias, topic, profile ID, objective, receipt, or prompt text into `window.location` (query or hash), `document.title`, external provider launch URLs, or `JunkStats.trackEvent` calls. Only `?lang=en|es` and `#section` navigation hashes are permitted in URLs.

### 1.4 Baseline Screenshots
Captured in Chrome headless via Playwright at `1440×900` and `375×812` for both `en` and `es` (saved in the session artifact directory under `screenshots/baseline/`).

---

## 2. Architectural Decisions

### ADR-001: Modular Vanilla JS Under `ai-learning-playbook/` (Zero Build Step, Zero Framework)
- **Decision:** Keep `ai-learning-playbook.html` at the repository root (preserving the public URL) and load cohesive vanilla UMD modules from `ai-learning-playbook/`:
  - `styles.css` — Design system, responsive layouts (375–1440px), print/reduced-motion support.
  - `i18n.js` — Canonical key-based EN/ES localization dictionary (replaces DOM TreeWalker).
  - `content-research.js` — Verified research citations (tagged by evidence tier), multi-provider age/supervision matrix, learning modes, voice scripts, parent guide, glossary.
  - `catalog.js` — Quick Start scenarios, 34+ prompt library entries (preserving all baseline prompts), and categorized Parent Intervention Toolkit.
  - `explore-data.js` — Phase 4 modules (Curiosity Lab, Critical Thinking Lab, Real-World Learning, Grandparent Mode, Project-Based Learning, AI Literacy, Summer & Enrichment).
  - `prompt-engine.js` — Pure deterministic prompt generation (Quick Start, Advanced Builder, Explore activities, optional Session Receipt block, age-appropriate supervision, explicit interface vs. tutoring language separation).
  - `calculator.js` — Pure hybrid tutoring cost calculation (Human-only, AI-only, Hybrid, Free tier, custom subscription, hourly rates, frequency/duration, 9/10/12 months).
  - `receipt-schema.js` — Versioned Session Receipt schema (`v1.0.0`) validator, strict untrusted-input sanitizer, safe-display normalizer.
  - `scheduler.js` — Deterministic spaced-review scheduler (`[1, 3, 7, 14, 30]` configurable day intervals, status classification, regression handling).
  - `storage.js` — Opt-in versioned persistence (IndexedDB `ai-learning-playbook` + guarded small prefs in `localStorage` via `JDStorage`), export/import with preview & duplicate detection, idempotent migrations, profile deletion, complete reset, graceful degradation when storage is disabled.
  - `state.js` — In-memory reactive store (works 100% with persistence disabled).
  - `app.js` — View rendering, event delegation, strict text-safe DOM rendering (no untrusted `innerHTML`), accessible tabs/dialogs/live regions, reliable clipboard handling, provider launch links without PII, `window.__AI_PLAYBOOK_TEST__` test hooks.
- **Rationale:** Matches existing Junkdrawer modular apps (`andi-the-rat-slayer.html`), requires zero build pipeline for GitHub Pages, runs directly over `file://` for offline use and Playwright tests, and allows direct Node `require()` unit testing of every logic module.

### ADR-002: Intention-Based Navigation with Full Legacy Hash Compatibility
- **Decision:** Organize top-level navigation into 7 clear family-centered sections:
  1. `start` — **Start Learning** (30-second Quick Start + expandable/tabbed Advanced Session Builder)
  2. `today` — **Today's Activities** (Due reviews, gentle overdue prompts, independent checks, active projects, everyday suggestions)
  3. `passport` — **Learning Passport** (6-step Learning Loop, opt-in local persistence, alias profiles, qualitative objectives, Session Receipt import/verification, Independent Verification checks, spaced-review management, JSON export/import)
  4. `toolkit` — **Parent Toolkit** (Searchable mid-session Intervention Commands, Voice Learning Guide & Scripts, Hybrid Tutoring Cost Calculator)
  5. `explore` — **Explore & Discover** (Curiosity Lab, Critical Thinking Lab, Real-World Learning, Grandparent Mode, Project-Based Learning, AI Literacy, Summer & Enrichment)
  6. `library` — **Prompt Library** (Searchable, properly filtered catalog with Copy and Load-into-Builder actions)
  7. `guidance` — **Research & Guidance** (Evidence & Citations, Learning Modes, Provider Age & Safety Matrix, Bilingual Guidance, Three-Check Habit, Parent-Language Glossary)
- **Legacy Compatibility:** Deep links `#builder`, `#modes`, `#voice`, `#cost`, `#evidence`, `#terms`, `#guide` automatically route to the appropriate new section and anchor.

### ADR-003: Privacy-First Opt-In Storage Architecture
- **Decision:** Comply strictly with `AGENTS.md` Browser Storage Architecture and Project Renaissance privacy rules:
  - **Default mode:** Zero learner data persisted. All features operate fully in memory until the parent explicitly enables **Local Learning Passport Storage**.
  - **`localStorage` (`aip.prefs.v1` via `JDStorage`):** Only tiny non-PII UI preferences (interface language, persistence opt-in boolean, default review intervals). Never learner histories or receipts.
  - **IndexedDB (`ai-learning-playbook`, schema v1):** Record-oriented stores (`meta`, `profiles`, `objectives`, `receipts`, `verifications`, `reviews`, `projects`) written only after explicit opt-in.
  - **Transparency:** Clear bilingual explanation that browser storage is local to this device/browser, is NOT encrypted against other users of a shared device, and can be cleared by browser settings; provide one-click JSON export backup, per-profile deletion, and full reset.
  - **Registration:** Register `aip.prefs.v1` and `ai-learning-playbook` in `storage-manager.html` (`APP_MAP` and `APP_HEALTH`).

### ADR-004: Epistemic Integrity — Assisted Performance ≠ Independent Mastery
- **Decision:** Model learning progress with 7 qualitative states (`not_assessed`, `needs_instruction`, `substantial_assistance`, `occasional_hints`, `independently_demonstrated`, `retention_verified`, `review_due`) rather than numeric percentages.
- **Enforcement:** Imported AI session receipts are strictly marked `verificationStatus: "ai_reported_unverified"` and can NEVER automatically promote an objective to `independently_demonstrated` or `retention_verified`. Only explicit parent-recorded confirmation or an unassisted Independent Verification workflow can record independent competence or verified retention.

---

## 3. Phased Execution Plan

- **Phase 0 (Complete):** Baseline inventory, defect validation, research/policy primary-source verification, baseline screenshots, ADR commit.
- **Phase 1:** Modular foundation (`ai-learning-playbook/`), defect remediation, key-based EN/ES i18n, educational safety in prompts & guidance, refreshed verified research & citations, canonical/OG metadata, unit & E2E verification, Git checkpoint.
- **Phase 2:** 30-second Quick Start workflow, Parent Intervention Toolkit (10 categories), editable prompts + accurate clipboard + safe provider launch links + interface/tutoring language separation, Hybrid Tutoring Cost Calculator, unit & E2E verification, Git checkpoint.
- **Phase 3:** Learning Passport (6-step loop, opt-in IndexedDB persistence, alias profiles, qualitative objectives, versioned Session Receipt schema v1.0.0 with strict untrusted validation, Independent Verification workflow, deterministic Spaced-Review Scheduler + Today view, JSON export/import with preview/dedupe/merge/replace, profile delete, full reset, storage-disabled graceful degradation), `storage-manager.html` registration, unit & E2E verification, Git checkpoint.
- **Phase 4:** Explore & Discover (Curiosity Lab, Critical Thinking Lab, Real-World Learning, Grandparent Mode 10/20/30-min activities, Project-Based Learning linked to Passport, AI Literacy, Summer & Enrichment), full responsive visual verification (375/768/1024/1440px, EN & ES), final screenshots, release notes, privacy/security review, and production readiness assessment, Git checkpoint (NO push to production branch).
