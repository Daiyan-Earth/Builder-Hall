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

## Unverified (Follow-up)

- Safari, Firefox, physical touch devices, screen readers, and human usability sessions.
- Splitting editor-only Theme Studio presets (e.g., `DECOR_COMPOSITIONS`) out of `index-*.js` if returning to the Release 4 initial JS byte budget.

