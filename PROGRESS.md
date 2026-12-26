# Builder Hall — Release 5 Progress

Authoritative specification: `implementation.md`
Release summary & measurements: `docs/release-5.md`
Previous release baseline: `docs/release-4.md`

## Status Summary

All four Release 5 milestones (**5.0 Foundation**, **5.1 Intelligent Color System**, **5.2 Direct Visual Customization**, **5.3 Complete Design Experience**) are **implemented and verified**.

## Milestones

- [x] **Phase 1 — Audit & Compatibility Map**
- [x] **Milestone 5.0 — Theme Studio Foundation**
  - [x] Additive validated `paletteConfig` & `manualOverrides` in `src/studio/theme.ts` and `src/studio/themeStudio.ts`
  - [x] `src/studio/theme-studio/core/themeCompatibility.ts`, `themeDraft.ts`, `themeHistory.ts`
  - [x] Release 5 3-panel shell (toolbar + overflow menu, 8-category left nav, Simple 6-control / Advanced 16-role right inspector, unsaved-changes close dialog, failed-save recovery)
  - [x] Responsive shell (`>=1200px`, `768–1199px`, `<768px` expandable bottom sheet + bottom nav)
  - [x] Unit tests (`src/studio/themeStudioV5.test.ts`)
- [x] **Milestone 5.1 — Intelligent Color System**
  - [x] `src/studio/theme-studio/colors/oklchPalette.ts` (OKLCH math, gamut mapping, deterministic seeds, 7 styles, shuffle, light/dark conversion, linked edits, lock preservation, `borderStrong` readability enforcement)
  - [x] `src/studio/theme-studio/colors/contrastGuard.ts` (WCAG 2.1 checks, alpha compositing, uncertain-contrast flagging, locked conflicts, Fix automatically / Review)
  - [x] `src/studio/theme-studio/colors/palettePresets.ts` (24 curated palettes, category filters, partial style apply)
  - [x] Unit tests
- [x] **Milestone 5.2 — Direct Visual Customization**
  - [x] `src/studio/theme-studio/preview/previewBindings.ts` (real binding registry, ambient glow/gradient/halo detector, reverse highlight selectors, fixed-color slide scanner)
  - [x] Customize vs. Interact modes, hover/focus outlines, click-to-customize preview, overlapping layer chooser, targeted glow editor, Escape deselection
  - [x] `Follow theme` / `Custom color` toggle, Fonts Simple/Advanced + realistic pairing specimens, Background (Canvas + Patterns + Grid), Shapes & Cards, Animation
  - [x] Unit tests
- [x] **Milestone 5.3 — Complete Design Experience**
  - [x] `My Slides` isolated read-only snapshot preview (`runtime.js` helpers) + `Sample Slides` (7 tabs), Prev/Next, counter, Original/Edited/Compare views, fixed-color notice
  - [x] Styles gallery filters, mobile bottom sheet refinements, focus return
  - [x] Playwright Scenarios A, B, C, D, F (8 viewports), G (`tests/e2e/theme-studio-v5.spec.ts`)
  - [x] Updated `tests/e2e/theme-studio.spec.ts` preserving all original assertions & offline export checks
  - [x] Regenerated standalone template & verified CSP
  - [x] Recorded measurements & unverified items in `docs/release-5.md`

## Final Verification Snapshot

- `npm run lint`: 0 errors
- `npm test`: **136/136 passed** (`0` failed, `0` skipped, 2.99s)
- `npm run build`: succeeded (`presentation-v59_9d3051d9.html` 1735.9 KB, `sha256:5Fq1gApD7kAJ...`, 28/28 parity & 12/12 security checks)
- `npm run verify:csp`: passed
- Playwright (full suite, all 6 specs): **39/39 passed** (`component-export.spec.ts`, `deck-library.spec.ts`, `release4.spec.ts`, `security.spec.ts`, `theme-studio-v5.spec.ts`, `theme-studio.spec.ts`; 1.5m, `--workers=2`)
- Performance & sizes: startup JS requests `1` (`0` studio chunks), `themeStudioUI` chunk `131,164 B` raw / `33,768 B` gzip (`<= 160 KB / 55 KB`), `dist/` `3,658,433 B` (`<= 4 MB`), warm reopen median `98 ms`, pure OKLCH palette gen median `0.905 ms`, `index-*.js` `1,106,999 B` raw / `326,969 B` gzip (documented deviation from R4 reference; zero studio code leaked).

## Release 5.1 Stabilization

Detailed report: `docs/release-5.1.md`

- [x] Fixed all 14 review defects (saved theme ID collision/overwrite & `engine.ts` `themeHelpers` export fix, duplicate ID prevention, My Slides absolute positioning & connector resolution, draft color remapping & typography override, real `data-bind-*` bindings & camelCase/kebab-case/`data-decor-role` selectors, heading → Fonts navigation, `iRuntime.vars` & timer/runtime cleanup isolation, rotated/overlapping decoration hit-testing, `Enter`/`Space` keyboard activation, mobile `390×844` tap-to-Fonts bottom sheet test, deletion of redundant `public/assets/aistudio/implementation__1__c0e7ab4c.md`, and production bundle/performance investigation).
- [x] Added **16 new independent Release 5.1 regression tests** (separate from the 175-test R5 baseline):
  - Unit (`src/studio/themeStudioV51.test.ts`): **8/8 passed** (total `npm test`: **144/144 passed**, 2.41s)
  - E2E (`tests/e2e/theme-studio-v51.spec.ts`): **8/8 passed** covering `TEST 1–5`, decorative layer selection, preview cleanup/isolation, and mobile `390×844` interaction (total Playwright: **47/47 passed**, 1.6m)
- [x] Verification: `npm run lint` (0 errors), `npm run build` (`presentation-v59_9d3051d9.html` 1746.0 KB, `sha256:YDDUY+ZM+Di+...`, 28/28 parity & 12/12 security checks), `npm run verify:csp` (passed).
- [x] Measured minified production `dist/` via `scripts/measure.mjs`: total **3,643,792 B** (−14,641 B vs R5), `index-DA00wL6p.js` **1,110,927 B** raw / **328,520 B** gzip / **263,020 B** Brotli, lazy `themeStudioUI-CDQPv7Jo.js` **134,146 B** raw / **34,769 B** gzip / **29,641 B** Brotli, FCP median **428 ms**, LCP median **896 ms**. Documented `compile_applet` unminified dev-build discrepancy and R4 `index-*.js` budget delta (`scripts/measure.mjs` exits 1 strictly on the R4 initial JS budget).

## Release 5.1.1 Bug Fixes

Detailed report: `docs/release-5.1.1.md`

- [x] **BUG 1 (duplicate legacy theme IDs & data loss)**: Deterministic repair in `normalizeSavedThemeEntries`, safe repair-on-load in `loadCustomThemes()` (preserving all records on read-only/quota errors), and single-record `deleteSavedThemeEntry` wired across `runtime.js` rail and all 3 `themeStudioUI.js` delete paths.
- [x] **BUG 2 (broken offline editable HTML)**: Restored `RESERVED_BUILTIN_THEME_IDS`, `generateUniqueThemeId`, `normalizeSavedThemeEntries`, `deleteSavedThemeEntry`, and `upsertSavedThemeById` in `scripts/sync-export-template.mjs`, added parity unit lock, and regenerated `presentation-v59_9d3051d9.html` (`1753.9 KB`, `sha256:EDmlR8iEFch1...`, 28/28 parity & 12/12 security checks).
- [x] **BUG 3 (preview modifies live deck & wrapper intercepts clicks)**: Added `previewElementIsolation` `WeakMap` in `runtime.js`, isolated `runActions`, `buildElementContent`, and interactive renderers (`index-grid`, `quiz-poll`, `slider-calc`, `drag-match`, `timeline-stepper`), wired isolated `onNavigate` in `themeStudioUI.js`, toggled `.is-interact-mode` / stripped wrapper `role="button"` in Interact mode, and overrode `body.edit-mode` `pointer-events: none` inside `.ts-myslide-canvas` in `src/index.css`.
- [x] Added **9 new Release 5.1.1 regression tests** (separate from the 191-test R5.1 baseline):
  - Unit (`src/studio/themeStudioV511.test.ts`): **5/5 passed** (total `npm test`: **149/149 passed**, 2.51s)
  - E2E (`tests/e2e/theme-studio-v511.spec.ts`): **4/4 passed** — Bug 1 duplicate legacy IDs & storage failure, Bug 2 offline `file://` editable HTML create/save/duplicate/delete, Bug 3 mouse + keyboard `Enter` + touch `390×844` isolated navigation & pointer routing (total Playwright: **51/51 passed**, 1.7m)
- [x] Verification: `npm run lint` (0 errors), `npm run build` (succeeded), `npm run verify:csp` (passed).

## Release 5.1.2 — Theme Storage Integrity

- [x] **BUG 1 (malformed/mixed records dropped during ID repair)**:
  - Before: seeding `[{"name":"A","id":"dupe"},{"name":"B","id":"dupe"},{"id":"recoverable","tokens":{"accent":"#abcdef"}}]` filtered out the nameless record during load/repair (`written len: 2, hasRecoverable: false`).
  - After: `parseAndValidateCustomThemesRaw` validates the full raw JSON payload before any repair/write; malformed JSON, non-array shapes, invalid/nameless records, and failed reads leave original bytes untouched, pause mutations with an inline retry banner, and keep the Theme Studio draft available. Valid legacy arrays run two-pass `normalizeSavedThemeEntries` (reserving all existing valid IDs first), preserving every entry, field, and order; quota/repair write failures leave original bytes untouched and block edits against uncommitted identities.
- [x] **BUG 2 (stale cross-tab deletes and saves overwrite/delete replacements)**:
  - Before: clicking old B's delete button after another tab replaced B with a new ID (same name & position) fell back and removed the replacement (`replacement survived?: false`).
  - After: removed all name/index deletion fallbacks (`deleteSavedThemeEntry` deletes strictly by unique ID and rejects `'missing-id'`, `'not-found'`, `'ambiguous-id'`). Added `applyGuardedThemeMutation` across `runtime.js` rail and all `themeStudioUI.js` save/delete paths (`savedOrigin`, per-render captured `expectedRaw`, closure-captured `capturedMyThemesRaw`), distinguishing intentional `'create'` from `'update'` on a deleted record, cancelling stale/reordered/replaced writes, refreshing lists via `storage` events (UI only), and retaining unsaved drafts for review.
- [x] Changed files: `src/studio/theme.ts`, `src/studio/engine.ts`, `scripts/sync-export-template.mjs`, `src/studio/runtime.js`, `src/studio/theme-studio/panels/renderPanels.ts`, `src/studio/themeStudioUI.js`, `src/studio/themeStudioV511.test.ts` (1 assertion updated to enforce strict no-fallback rule), `src/studio/themeStudioV512.test.ts`, `tests/e2e/theme-studio-v512.spec.ts`, `package.json`, `public/assets/aistudio/presentation-v59_9d3051d9.html`.
- [x] Added **7 new Release 5.1.2 regression tests** (separate from the 200-test R5.1.1 baseline):
  - Unit (`src/studio/themeStudioV512.test.ts`): **4/4 passed** (total `npm test`: **153/153 passed**, 2.27s)
  - E2E (`tests/e2e/theme-studio-v512.spec.ts`): **3/3 passed** — mixed invalid payload preserves exact raw bytes + retry recovery, valid two-pass duplicate repair + quota failure recovery + reload stability, and two-tab stale rail/sidebar/My Themes/reordered delete + stale save cancellation with ordinary deletion succeeding (total Playwright: **54/54 passed**, 1.5m)
- [x] Verification: `npm run verify` exited 0 (`lint`, `build` `presentation-v59_9d3051d9.html` 1764.6 KB `sha256:qeEh8KVRFNvD...` 28/28 parity & 12/12 security checks, `npm test` 153/153, `verify:csp` passed, `test:e2e` 54/54).

## Unverified (Follow-up)

- `localStorage` lacks atomic compare-and-swap (CAS); two tabs executing read-modify-write in the exact same microsecond can still race despite pre-write re-read, snapshot validation, and `storage` event refresh.
- Safari, Firefox, physical touch devices, screen readers, and human usability sessions.
- Splitting editor-only Theme Studio presets (e.g., `DECOR_COMPOSITIONS`) out of `index-*.js` if returning to the Release 4 initial JS byte budget.


## Desktop UI iteration 1

- [x] Recorded a production baseline at `6e91315` and reproduced the desktop defects.
- [x] Added CSP-pinned preview scripts, mounted-content diagnostics, timeout and retry, and independent download readiness in the export controller and dialog.
- [x] Integrated shared modal behavior in the editor, Theme Studio, Deck Library, Component Builder and export dialog. Added keyboard navigation, status announcements and shared focus styles.
- [x] Replaced fixed thumbnail scaling with container measurements and removed redundant overview renders.
- [x] Added unit, keyboard, preview and visual regression tests. The final `npm run verify` passed type checking, build, 159 unit tests, CSP checks and 88 Chromium tests.
- [ ] Follow up on the narrow drawer at high zoom, real browser zoom, screen readers, custom theme contrast, Firefox, Safari and representative large-deck measurements. Mobile and tablet redesign remain deferred.
- Next planned work is iteration 2, focused on the desktop editor layout and controls. See [measurements and limitations](docs/iteration-1.md), [modal architecture](docs/modal-architecture.md), [preview security](docs/export-preview-security.md) and [accessibility](docs/accessibility.md).

## Desktop UI iteration 2

- [x] Grouped the 13 original desktop panels under seven destinations plus Help. Retained compact navigation and the live panel instances.
- [x] Separated autosave feedback and backup, reorganized formatting and selection commands, added a thumbnail toggle and restored temporarily collapsed panels.
- [x] Fixed editable HTML startup when Decks is absent. Exercised offline reload with 101 component definitions and tested the 960 px drawer transition.
- [x] Recorded Fit geometry, editor contrast samples, browser zoom emulation, switch timings and a 120-slide import in [the iteration report](docs/iteration-2.md).
- [x] Passed `npm run verify` with 165 unit tests and 99 Chromium tests, including six new unit tests and eleven new editor scenarios.
- [ ] Profile panel switching and bundle size on larger decks with media. Complete physical zoom, assistive technology and cross-browser checks.

## Desktop UI iteration 3

- [x] Added first-visit desktop guidance and a Help checklist. Grouped File commands and retained compact navigation and the separate backup action.
- [x] Clarified Theme Studio color roles, preview controls, readability suggestions and independent library and deck status.
- [x] Protected edited components on exit and replacement, including variable-only drafts. Isolated test interactions, retained failed saves and made the saved component easier to find.
- [x] Kept export file metadata synchronized with the active target, fitted the sandboxed preview to the available area and released preview resources on close.
- [x] Compared screenshots and workspace geometry across five desktop sizes and checked emulated zoom. See the [iteration report](docs/iteration-3.md).
- [x] Passed `npm run verify` with 171 unit and 115 Chromium tests. Tested the counter offline in all three HTML formats. Actual Canva import remains unverified.
- [ ] Continue with real browser zoom, assistive technology, cross-browser checks, bundle reduction and large-deck profiling. Mobile and tablet redesign remain deferred.
