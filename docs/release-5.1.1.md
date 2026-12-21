# Builder Hall — Release 5.1.1 Bug Fix Report

Release 5.1.1 fixes three confirmed bugs discovered after the 191-test Release 5.1 baseline, adds 9 new independent regression tests (5 unit + 4 Playwright E2E), and regenerates the hash-locked offline standalone export template.

## 1. Fixed Bugs

### BUG 1 — Duplicate Legacy Theme IDs Caused Both Themes to Be Deleted
- **Root Cause**: `loadCustomThemes()` in `src/studio/runtime.js` returned raw parsed records from `localStorage['kinetic-deck-custom-themes:v1']` without repairing duplicate legacy IDs (e.g. two records sharing `id: "custom-legacy"`). All four delete handlers (`runtime.js` rail delete and `themeStudioUI.js` sidebar, My Themes panel, and overflow Delete Saved Theme) used `.filter(item => item.id !== targetId)`, which removed **every** record sharing that ID.
- **Files Changed**:
  - `src/studio/theme.ts`: made `normalizeSavedThemeEntries()` generate deterministic unique IDs for duplicate and missing legacy entries; added `deleteSavedThemeEntry(list, target)` to remove **at most one** record (strict unique-ID match when unique, index + name disambiguation when duplicates exist).
  - `src/studio/engine.ts`: exposed `deleteSavedThemeEntry` on `themeHelpers`.
  - `src/studio/runtime.js`: updated `loadCustomThemes()` to safely normalize legacy duplicate/missing/reserved IDs (persisting repairs only when storage is writable and returning the repaired list in memory without dropping records if writes fail); updated `renderCustomThemes()` delete handler to call `themeHelpers.deleteSavedThemeEntry`.
  - `src/studio/themeStudioUI.js`: updated `renderSavedThemesList()`, `data-mytheme-del`, and `btnDeleteSaved` delete handlers to call `TH.deleteSavedThemeEntry`.
- **Verification**:
  - Unit (`src/studio/themeStudioV511.test.ts`): deterministic legacy duplicate & missing-ID repair, single-record deletion on raw un-normalized duplicates, unique-ID deletion ignoring stale indices, no-op on unmatched target.
  - E2E (`tests/e2e/theme-studio-v511.spec.ts`): seeded exact `[{"name":"Theme A","id":"custom-legacy"},{"name":"Theme B","id":"custom-legacy"}]`, reloaded, verified IDs repaired uniquely in `localStorage`, deleted Theme B on rail (Theme A intact), re-seeded duplicates and verified Theme Studio sidebar deletion handles simulated `QuotaExceededError` without data loss and then deletes strictly Theme B.

### BUG 2 — Broken Offline Editable HTML (`TH.generateUniqueThemeId is not a function`)
- **Root Cause**: `scripts/sync-export-template.mjs` builds the standalone editable template's `themeHelpers` object independently of `src/studio/engine.ts` and was missing `RESERVED_BUILTIN_THEME_IDS`, `generateUniqueThemeId`, `normalizeSavedThemeEntries`, and `upsertSavedThemeById`.
- **Files Changed**:
  - `scripts/sync-export-template.mjs`: imported and exposed `RESERVED_BUILTIN_THEME_IDS`, `generateUniqueThemeId`, `normalizeSavedThemeEntries`, `deleteSavedThemeEntry`, and `upsertSavedThemeById` in `themeHelpers` (now 100% parity with `engine.ts`).
  - Regenerated `public/assets/aistudio/presentation-v59_9d3051d9.html` (`1753.9 KB`, `sha256:EDmlR8iEFch1...`, 28/28 parity & 12/12 security checks passed).
- **Verification**:
  - Unit (`src/studio/themeStudioV511.test.ts`): asserts every `themeHelpers` key in `src/studio/engine.ts` exists in `scripts/sync-export-template.mjs`.
  - E2E (`tests/e2e/theme-studio-v511.spec.ts`): exports a real editable HTML presentation via `#file-export-edit-html`, opens it strictly offline via `file://` (aborting all external requests), opens Theme Studio, creates & saves `"Offline Ocean"`, duplicates & saves `"Offline Ocean Copy"`, verifies 2 distinct saved IDs, deletes the copy, confirms `"Offline Ocean"` remains intact, and asserts zero `pageerror`s.

### BUG 3 — Preview Interactivity Modified the Live Presentation & Wrapper Intercepted Clicks
- **Root Cause**:
  1. `renderIndexGridComponent` read `state.deck.slides`, highlighted `state.deck.currentSlideId`, and called live `goToSlideById()` when clicking `.w-idx-go` after `renderSlideSnapshot`'s `finally` block had already cleared `renderPreviewIsolation`.
  2. Other interactive widgets (`quiz-poll`, `slider-calc`, `drag-match`, `timeline-stepper`) and `runActions()` read/wrote live `iRuntime.vars`/`iRuntime.shown`, `widgetTimers`, `stepForward()`, `syncLiveBindings()`, and `renderArtboard()`.
  3. `body.edit-mode .el-node:not(.is-testing):not(.is-editing-text) .el-content { pointer-events: none; }` blocked direct mouse/touch clicks inside My Slides `.el-content`, and `.ts-myslide-el` retained `role="button"` / `tabIndex="0"` / `aria-label` in Interact mode.
- **Files Changed**:
  - `src/studio/runtime.js`: added `previewElementIsolation` `WeakMap` keyed per cloned preview element; populated full isolation context (`vars`, `shown`, `timers`, `runtimeIds`, `theme`, `slide`, `slideIndex`, `slides`, `activeSlideId`, `onNavigate`); passed `getPreviewIsolation` into `createInteractiveRenderers`; isolated `buildElementContent()` (re-renders keep preview context) and `runActions()` (routes `goto`/`next`/`prev` strictly to `previewIso.onNavigate` and mutates only `previewIso.vars`/`shown`); wired isolated click actions for preview elements in Interact mode.
  - `src/studio/createInteractiveRenderers.js`: isolated `renderIndexGridComponent` (uses `previewIso.slides`, `previewIso.activeSlideId`, and `previewIso.onNavigate`), `renderQuizPollComponent`, `renderSliderCalcComponent`, `renderDragMatchComponent`, and `renderTimelineStepperComponent` (scoped vars and timers).
  - `src/studio/themeStudioUI.js`: passed `slides: state.mySlidesSnap`, `interactiveBindings: !isOriginal && !state.interactMode`, and isolated `onNavigate` callback into `renderSlideSnapshot`; updated `syncPreviewChrome()` to toggle `.is-interact-mode` and strip/restore wrapper `role`/`aria-label`/`tabindex` in place without losing widget state.
  - `src/index.css`: overridden `body.edit-mode` `pointer-events: none` (forcing `pointer-events: auto` on `.el-content` inside `.is-interact-mode .ts-myslide-canvas`), `cursor: move`, hover outlines, `touch-action: manipulation`, and edit-mode action badges inside `.ts-myslide-canvas`.
- **Verification**:
  - E2E (`tests/e2e/theme-studio-v511.spec.ts`):
    - Opens slide 2 → Theme Studio → My Slides → Interact.
    - Verifies `.el-content` and `.w-idx-go` compute `pointer-events: auto`, `document.elementFromPoint` hits `.w-idx-go` directly (not `.el-node.ts-myslide-el`), and wrapper `role` is `null`.
    - Verifies **real mouse click** on `.w-idx-go` for slide 3 advances preview to `"Slide 3 of"` while live `#slide-counter` stays on `"2 /"`.
    - Verifies **keyboard `Enter`** activation on focused `.w-idx-go` for slide 3 advances preview to `"Slide 3 of"` while live stays on `"2 /"`.
    - Verifies **touch input** (`hasTouch: true`, `390×844`, `.tap()`) on `.w-idx-go` advances preview to `"Slide 3 of"` while live stays on `"2 /"`.

## 2. Test Counts (Old 191 Baseline vs. New Release 5.1.1 Tests)

| Suite | Existing R5.1 Baseline | New R5.1.1 Regression Tests | Total | Result |
|-------|------------------------|-----------------------------|-------|--------|
| Unit (`tsx --test`) | 144 | **5** (`src/studio/themeStudioV511.test.ts`) | **149** | **149/149 passed** (2.51s) |
| Playwright E2E | 47 | **4** (`tests/e2e/theme-studio-v511.spec.ts`) | **51** | **51/51 passed** (1.7m, `--workers=2`) |
| **Combined** | **191** | **9** | **200** | **200/200 passed** |

## 3. Verification Checks
- `npm run lint` (`tsc --noEmit`): **0 errors**
- `npm run build`: succeeded (`presentation-v59_9d3051d9.html` **1753.9 KB**, `sha256:EDmlR8iEFch1...`, 28/28 parity & 12/12 security checks passed)
- `npm run verify:csp`: **passed**
- Production chunks (`npm run build`): `index-DHHcqFfx.js` `1,114.13 kB` (`331.81 kB` gzip), `themeStudioUI-CG3zM3zS.js` `134.66 kB` (`35.05 kB` gzip), `index-3m7BxaXf.css` `169.35 kB` (`32.26 kB` gzip).
