# AI Learning Playbook (Project Renaissance) — Release Notes, Privacy Review & Deployment Guide

**Version:** `2026.11.30.3` (supersedes `2026.11.30.2`)  
**Branch:** `main`  
**Public URL (preserved):** `https://hmarquardt.github.io/junkdrawer/ai-learning-playbook.html`

---

## 1. Release Summary (Phases 1–4)

### Phase 1 — Modular Foundation, Defect Remediation, Safety & Research Refresh
- Refactored the monolithic 420-line dual-script page into 16 cohesive, UMD-compatible vanilla JS & CSS modules under `ai-learning-playbook/` with zero build step and zero frameworks (runs identically on GitHub Pages, `file://`, and Node.js unit tests).
- Eliminated duplicate script blocks, duplicate datasets, duplicate event listeners, and the fragile DOM `TreeWalker` / `MutationObserver` translation layer in favor of key-based EN/ES localization (`i18n.js`) with verified 100% key parity.
- Fixed the Prompt Library grade filter so generic (`All`) prompts remain visible whenever a specific grade band (`K–2`, `3–5`, `6–8`, `9–12`) is selected.
- Replaced deceptive clipboard fallback logic with honest success/failure detection (`dom-utils.js`) and accessible live-region feedback.
- Added form validation for learner age (4–19), PII detection warning on pasted schoolwork notes, bilingual support fallback when checkboxes are cleared, `<fieldset>`/`<legend>` accessibility semantics, WCAG AA+ contrast (fixing `.policy.right` link contrast), and canonical / Open Graph / Twitter Card metadata.
- Embedded age-appropriate supervision (automatic adult-operated prompt instructions for K–5 / age < 13), school academic-integrity rules, verification prompts, and human-escalation guidance directly into generated prompts.
- Added a verified multi-provider age & supervision matrix (ChatGPT 13+ / Parental Controls, Claude 18+ consumer minimum, Google Gemini 13+ / Family Link with EEA/UK/Switzerland caveats — reviewed Nov. 2026) and refreshed research citations distinguishing **Peer-reviewed studies** (Bastani et al. 2025 PNAS, Kestin et al. 2025 Scientific Reports, 2025 npj Science of Learning K–12 ITS systematic review, Gerlich 2025 Societies, Roediger & Karpicke 2006, Cepeda et al. 2006, Dunlosky et al. 2013, Renkl 2014, Black & Wiliam 1998), **Preliminary/Preprints** (Kosmyna et al. 2025 arXiv), and **Policy/Program Reports** (El Salvador pilot, NYCPS 2026–27 moratorium).

### Phase 2 — Everyday Usability
- **30-Second Quick Start:** Six real-life parent scenarios (stuck on homework, test coming up, falling behind, too easy, curiosity spark, review previous learning) requiring only grade band, topic, time, and tutoring language.
- **Parent Intervention Toolkit:** Searchable, categorized collection of 15 short copyable mid-session commands across all 10 required categories (too much info, persistent misunderstanding, giving away answers, too easy, frustration, suspected factual error, excessive praise, wrong difficulty, verify independence, wrap up & summarize / request JSON receipt).
- **Prompt Usability & Decoupled Languages:** Directly editable prompt box with manual-edit badge and Regenerate button, clean base-URL provider launch links (ChatGPT, Claude, Gemini — zero student data in URLs), and explicit decoupling of Interface Language from Tutoring Language.
- **Hybrid Tutoring Cost Calculator:** Configurable human-only, AI-only, and hybrid plans supporting free AI tiers ($0/mo), standard plans ($20/mo), custom monthly pricing, human hourly rates, session frequency/duration, 9/10/12-month schedules, all-year AI toggle, and an explicit educational-outcome disclaimer.
- Preserved all 16 voice uses, 9 voice scripts, 10 learning modes, 34 original prompts (+2 new independence/fact-checking prompts = 36 total), and legacy URL hash routes (`#builder`, `#modes`, `#voice`, `#cost`, `#evidence`, `#terms`, `#guide`).

### Phase 3 — Learning Passport
- **6-Step Learning Loop:** Diagnose → Teach → Fade help → Verify alone → Observe → Revisit.
- **Opt-In Local Persistence:** Defaults to OFF (100% in-memory). When opted in, persists record-oriented stores in IndexedDB (`ai-learning-playbook`, schema v1) and tiny UI preferences in guarded `localStorage` (`aip.prefs.v1` via `JDStorage`), registered in `storage-manager.html`. Clearly explains shared-device limitations and non-encryption of browser storage.
- **Alias-Only Profiles & Qualitative Objectives:** Supports multiple learner profiles (aliases, grade band, tutoring language, interests, instructional notes, observed misconceptions — no fixed learning styles or diagnoses) and 7 qualitative evidence states (`not_assessed`, `needs_instruction`, `substantial_assistance`, `occasional_hints`, `independently_demonstrated`, `retention_verified`, `review_due`) with full support for regression/forgetting.
- **Versioned Session Receipts (`v1.0.0`):** Standalone documented schema (`docs/ai-learning-playbook-receipt-schema.json`), strict untrusted JSON validator rejecting unexpected properties, prototype-pollution keys, invalid dates, and out-of-range values; XSS-safe text rendering; imported AI receipts are ALWAYS marked `AI-reported · Unverified` and NEVER automatically promote objective mastery. Supports parent confirm, inline correction notes, reject, and manual entry.
- **Independent Verification & Spaced Reviews:** Unassisted off-AI check workflow (6 methods, 4 outcomes) that drives objective evidence updates and deterministic spaced reviews (default `[1, 3, 7, 14, 30]`-day configurable heuristic; supports `due_today`, `overdue`, `upcoming`, `rescheduled`, `completed`, `archived`) surfaced in a calm, non-punitive **Today's Activities** view.
- **Portability & Recovery:** JSON backup export/import with preview before import, duplicate detection, safe merge vs. replace, idempotent migration hook, cascading profile deletion (zero orphan records), complete data reset, and graceful in-memory degradation when browser storage is blocked.

### Phase 4 — Learning Beyond School
- **Explore & Discover:** Curated EN/ES guided activities across **Grandparent Mode** (complete 10-, 20-, and 30-minute shared conversation activities with zero tech assumptions), **Curiosity Lab**, **Critical Thinking Lab**, **Real-World Learning** (budgeting, garden/nature, everyday engineering, cooking), **Project-Based Learning** (5-stage multi-session projects tracked inside Learning Passport / Today view), **AI Literacy**, and **Summer & Enrichment**.

### Patch Release — Transactional Record-Level Concurrency Control (`2026.11.30.3`)
- Replaced whole-dataset `clear()` + rewrite during ordinary edits with transactional record-level IndexedDB mutations (`commitRecordMutation`) guarded by database `meta.epoch`, monotonic `meta.revision`, and per-record `_rev` optimistic concurrency checks inside single `readwrite` transactions.
- Prevented silent lost updates when two tabs write independently before receiving `BroadcastChannel` notifications; explicitly surface same-record write conflicts (`CONFLICT`) and refresh to the latest committed record.
- Prevented stale tabs from resurrecting deleted profiles (`PARENT_DELETED` / `RECORD_DELETED`) or reset/replaced datasets (`EPOCH_MISMATCH` / `PERSISTENCE_PAUSED_OR_RESET`).
- Hardened pausing/re-enabling persistence so paused tabs never clobber in-memory guest edits or overwrite previously saved IndexedDB records (re-enabling merges safely inside a single transaction).
- Guaranteed atomic rollback on mid-transaction failures (`QuotaExceededError` / abort), consistent multi-store `readonly` snapshot exports (stripping internal `_rev`), and zero-migration backward compatibility with `v2026.11.30.2` IndexedDB records.

### Phase 5 — Adversarial Release Hardening (`2026.11.30.2`)
- Hardened backup migration (`storage.js`) to reject prototype-pollution payloads recursively, drop orphaned records with missing `profileId`, strip cross-profile `objectiveId` mismatches, validate review calendar dates & objective enums, clamp project stages, and surface/remap conflicting IDs on merge while preserving child links.
- Added cross-tab synchronization (`BroadcastChannel` + `storage` event) and visible UI surfacing of storage write/quota errors (`#storageErrorBanner` + toast).
- Clarified pausing-persistence semantics so users are explicitly informed when previously saved records remain in IndexedDB until erased, and explicitly documented same-origin shared-storage limits on GitHub Pages.
- Fixed a live HTTP 404 link (`https://support.google.com/gemini/` → `https://support.google.com/gemini/answer/13594961`), clarified that parental supervision does not override provider minimum-age terms, removed subtle prompt contradictions (`Get me unstuck` parallel-example wording, adult-operated greeting, monolingual language note), replaced raw enum strings with localized human labels, added `<h1>` landmarks on all 7 views, localized the synthetic demo dataset, and restored baseline bilingual-family, three-check-habit, worked-answer FAQ, Learning Modes continuum, and Study Mode glossary content.

---

## 2. Privacy & Security Review

| Control | Implementation & Verification |
|---|---|
| **XSS / Untrusted Markup** | All user-supplied and imported strings pass through `DOM.esc()` or `.value`/`.textContent`. Playwright E2E verified `<img src=x onerror=...>` in profile alias and `<script>...</script>` in imported Session Receipt JSON do not execute. |
| **Strict Receipt Validation** | `receipt-schema.js` enforces `schemaVersion === "1.0.0"`, rejects unexpected keys and `__proto__`/`constructor`/`prototype`, bounds string/array lengths and numeric ranges, validates real calendar dates, and clamps payload size (24 KB). |
| **Zero Learner Data Transmission** | Playwright intercepted all outbound requests and `analytics-lite.js` payloads during a full Learning Passport session; verified zero learner aliases, topics, objectives, or receipts appeared in `window.location`, `document.title`, analytics payloads, or external URLs. |
| **External Link Safety** | Provider launch buttons open only clean base URLs (`https://chatgpt.com/`, `https://claude.ai/`, `https://gemini.google.com/`) with `target="_blank" rel="noopener noreferrer"` and zero query parameters. |
| **Storage Transparency & Defaults** | Zero IndexedDB writes occur before explicit user opt-in. Storage caveat honestly states browser storage is unencrypted on shared devices and cleared with site data. Tested with `localStorage` and `indexedDB` throwing `SecurityError` — app remains fully functional in memory. |
| **Epistemic Integrity** | Imported AI receipts start `ai_reported_unverified` and cannot auto-promote objectives to `independently_demonstrated` or `retention_verified`. |

---

## 3. Automated Test & Audit Results

- **Node Unit & Integration Suite (`node tests/ai-learning-playbook.cjs`):** `14/14` passed.
- **Playwright Browser E2E Suite (`npx playwright test tests/ai-learning-playbook.spec.js --reporter=line`):** `7/7` passed in Chrome (covering Quick Start, clipboard success & failure, EN/ES language switching without data loss, interface vs. tutoring language decoupling, library grade filter, toolkit interventions, hybrid calculator, full Passport lifecycle with IndexedDB reload + XSS + export/import + dedupe + cascade delete + reset, storage-disabled operation, Grandparent Mode 10/20/30 min, keyboard nav, legacy hashes, network privacy, and zero horizontal overflow at `375px`, `768px`, `1024px`, and `1440px` in EN and ES).
- **Storage Manager Regression (`npx playwright test tests/storage-manager.spec.js --reporter=line`):** `13/13` passed.
- **Junkdrawer Compliance Audits:**
  - `.agents/skills/junkdrawer-compliance-audit/scripts/audit.sh ai-learning-playbook.html` → `0 error(s), 0 warning(s)`.
  - `.agents/skills/junkdrawer-compliance-audit/scripts/audit.sh storage-manager.html` → `0 error(s), 0 warning(s)`.
  - `bash tests/audit-storage-heuristics.sh` → `9 passed, 0 failed`.
- **Visual Verification:** Inspected desktop (`1440×900`) and mobile (`375×812`) screenshots in both EN and ES after fixing initial panel fade-in flicker, 375px header wrapping, and Spanish grade badge wording.

---

## 4. Known Limitations

1. **No External Link Liveness Guarantee:** Provider URLs and peer-reviewed DOI/publisher links were verified during development (Nov. 2026), but third-party pages and provider age policies can change over time; periodic manual review is recommended.
2. **Client-Side Backup Responsibility:** Because there is intentionally no server or cloud account, families using opt-in persistence across devices or browser resets must use the built-in JSON Export/Import feature.
3. **File Import Testing Hook:** Browser file-picker dialog automation uses the deterministic `window.__AI_PLAYBOOK_TEST__.importBackupText()` hook alongside the identical `STORAGE.parseBackupJson` → `previewImport` → `applyImport` pipeline used by `<input type="file">`.
4. **Heuristic Spaced Review:** The default `[1, 3, 7, 14, 30]`-day schedule is an adjustable starting heuristic rather than an individualized cognitive-decay model.

---

## 5. Deployment & Rollback Instructions

### Deploying (Only After Explicit Release Authorization)
```bash
# 1. Switch to main and synchronize with origin/main (Overhead bot may have committed)
git checkout main
.agents/skills/junkdrawer-git-sync/scripts/git-sync.sh sync

# 2. Merge the verified release branch into main
git merge --no-ff feat/ai-learning-playbook-renaissance -m "Release AI Learning Playbook Project Renaissance (v2026.11.30.1)"

# 3. Re-run release checks on main
node tests/ai-learning-playbook.cjs
npx playwright test tests/ai-learning-playbook.spec.js tests/storage-manager.spec.js --reporter=line
.agents/skills/junkdrawer-compliance-audit/scripts/audit.sh ai-learning-playbook.html
.agents/skills/junkdrawer-compliance-audit/scripts/audit.sh storage-manager.html

# 4. Pre-push gate, push, and verify
.agents/skills/junkdrawer-git-sync/scripts/git-sync.sh pre-push
git push origin main
.agents/skills/junkdrawer-git-sync/scripts/git-sync.sh verify
```

### Rollback
If an issue is discovered after deployment to `main`, revert cleanly without rewriting history:
```bash
git checkout main
.agents/skills/junkdrawer-git-sync/scripts/git-sync.sh sync
git revert -m 1 <merge-commit-sha>
.agents/skills/junkdrawer-git-sync/scripts/git-sync.sh pre-push
git push origin main
.agents/skills/junkdrawer-git-sync/scripts/git-sync.sh verify
```
Because the pre-existing single-file `ai-learning-playbook.html` (`2026.09.06.3`) is preserved intact in Git history and `ai-learning-playbook/` is additive, reverting restores the prior production page immediately with zero impact on other Junkdrawer pages.

---

## 6. Production Readiness Assessment

**Verdict: Ready for production release upon owner authorization.**

All non-negotiable constraints, all four implementation phases, all baseline defect remediations, EN/ES feature parity, privacy and security invariants, Junkdrawer compliance audits, and automated unit + browser E2E checks pass cleanly with zero console/page errors and zero horizontal overflow across 375–1440px.
