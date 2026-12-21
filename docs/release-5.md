# Builder Hall Release 5 — Theme Studio Redesign

Authoritative specification: `implementation.md`
Tracking log: `PROGRESS.md`
Previous release baseline: `docs/release-4.md`

## Overview

Release 5 redesigns Theme Studio for both beginners and experienced designers while preserving the existing theme engine, offline standalone exports, lazy-loading boundary, and security protections. No AI services, external API keys, online font providers, or extra npm dependencies were added.

## Architecture & Module Map

All new Release 5 modules live under `src/studio/theme-studio/` and are imported exclusively from `src/studio/themeStudioUI.js` so startup loads zero Theme Studio code:

| Module | Responsibility |
| --- | --- |
| `core/themeCompatibility.ts` | Legacy normalization, 8-category nav, 6 Simple controls, 16 Advanced role groups, separate editor prefs (`kds-theme-studio-prefs:v1`) |
| `core/themeDraft.ts` | Isolated draft snapshot, independent saved vs. applied dirty flags, manual override tracking |
| `core/themeHistory.ts` | Atomic undo/redo stack with gesture coalescing (no entries on mode switch/navigation/selection) |
| `colors/oklchPalette.ts` | Pure offline sRGB ↔ OKLCH math, binary-search gamut mapping, deterministic seed PRNG, 7 styles, shuffle, light/dark conversion, linked edits, locked conflict detection |
| `colors/contrastGuard.ts` | WCAG 2.1 checks (`4.5:1` text/buttons, `3:1` boundaries/focus), alpha compositing, uncertain-contrast flagging, auto-fix respecting locks |
| `colors/palettePresets.ts` | 24 curated palettes across 9 categories + partial style apply (`all | colors | fonts | background | decorations | shapes | animation`) |
| `preview/previewBindings.ts` | Real binding registry, ambient glow/gradient/halo detector (never guesses by hex), reverse highlight selectors, fixed-color slide scanner |
| `panels/renderPanels.ts` | Modular panel renderers for Styles, Colors (Simple/Advanced), Fonts, Background, Decorations (incl. focused glow editor), Shapes & Cards, Animation, My Themes |

Additive, strictly validated optional fields (`paletteConfig`, `manualOverrides`) were added to `ThemeConfig` in `src/studio/theme.ts` and `exportThemeToJson`/`validateThemeImportJson` in `src/studio/themeStudio.ts`. Older themes and players remain compatible.

`src/studio/runtime.js` exposes read-only `getDeckSlidesSnapshot`, `getCurrentSlideIndex`, and `renderSlideSnapshot` helpers so **My Slides** renders an isolated deep-cloned snapshot without mutating live `deck`, `iRuntime.vars`, history, or autosave.

## Key Capabilities Delivered

- **Three-panel shell & overflow menu**: Theme name, Undo, Redo, Preview, Save, Apply Theme, overflow menu (`New from Active`, `Blank`, `Duplicate`, `Rename`, `Reset`, `Import JSON`, `Export JSON`, eligible `Delete`), Close, unsaved-changes confirmation (`Discard` / `Keep editing` / `Save Theme`), and failed-save recovery.
- **Simple & Advanced color modes**: Simple exposes 6 understandable controls, swatches, Generate/Shuffle/Browse, Light/Dark, Match related colors, Protect readability, readability summary, Fix automatically/Review, Reset colors, and Restore automatic. Advanced exposes all 16 semantic roles grouped with hex inputs, locks, manual/auto indicators, contrast readouts, and reverse highlighting. Switching modes never regenerates colors or adds history entries.
- **Direct visual customization**: Customize vs. Interact modes, hover/focus outlines and labels, click-to-customize elements, overlapping layer chooser, targeted glow/layer editor (Visible, Color, Follow theme/Custom color toggle, Opacity, Blur, Size, Position, Reset, Hide, Remove), reverse highlighting by real binding, and Escape deselection.
- **Real presentation preview**: My Slides + Sample Slides (Title, Content, Image, Charts, Data Viz, Cards, Table), Prev/Next, slide counter, Original/Edited/Compare views (single-pane fallback on narrow screens), fixed-color slide notice, and resource disposal on slide change/close.
- **Responsive shell**: Tested across all 8 required viewports (`360×800`, `390×844`, `430×932`, `768×1024`, `1024×768`, `1366×768`, `1440×900`, `1920×1080`) with expandable mobile bottom sheet and bottom navigation below `768px`.

## Verification Results

| Check | Result |
| --- | --- |
| `npm run lint` (`tsc --noEmit`) | Passed (0 errors) |
| `npm run build` | Passed; regenerated `public/assets/aistudio/presentation-v59_9d3051d9.html` (1735.5 KB, `sha256:EkMEB3wpbXVd...`, 28/28 parity & 12/12 security checks) |
| `npm test` | **136 passed**, 0 failed, 0 skipped (25 suites, 2.15s) |
| `npm run verify:csp` | Passed for `dist/index.html` and standalone export template |
| `tests/e2e/release4.spec.ts` | **7 passed** (startup lazy-loading, 5 viewports, history, offline My Blocks export) |
| `tests/e2e/theme-studio.spec.ts` | **2 passed** (full editor workflow, isolation, atomic undo, offline playable & editable HTML exports with `prefers-reduced-motion: reduce`) |
| `tests/e2e/theme-studio-v5.spec.ts` | **6 passed** (Scenarios A, B, C, D, F across 8 viewports, G storage failure & invalid import recovery) |
| Initial full E2E run (before 4 minor test/CSS/contrast fixes) | 31 passed; the 8 failures (`release4.spec.ts` duplicate `.ts-preview-stage` class, Scenario A `borderStrong` contrast, Scenario C redundant discard click after save, Scenario D initial deck hydration wait) were fixed and re-verified (`release4`: 7/7, `theme-studio`: 2/2, `theme-studio-v5`: 6/6) |

## Performance & Bundle Measurements

Measured against `vite preview --host 127.0.0.1 --port 4173` using Playwright Chromium headless shell:

| Metric | Target | Measured | Status |
| --- | --- | --- | --- |
| Startup JS requests | 1 (`0` studio chunks) | 1 (`/assets/index-2y-NIhjV.js`) | Pass |
| Theme Studio JS combined (raw / gzip) | ≤ 160,000 / ≤ 55,000 B | 131,164 / 33,768 B | Pass |
| Total `dist/` output | ≤ 4,000,000 B | 3,658,433 B (3.66 MB) | Pass |
| Cold Theme Studio open | — | 304 ms | Recorded |
| Warm/cached Theme Studio reopen | ≤ 300 ms | 88, 98, 99 ms (median 98 ms) | Pass |
| Pure OKLCH `generateSmartPalette()` | ≤ 100 ms | 0.275–2.197 ms (median 0.905 ms, 20 runs) | Pass |
| Full click + double-`rAF` palette generation | — | 106, 107, 107, 119, 122 ms (median 107 ms) | Recorded |
| Color edit + double-`rAF` preview paint | ≤ 50 ms target | 66, 66, 67, 67, 101 ms (median 67 ms) | Slight dev/IPC overhead over 50 ms |
| Initial `index-*.js` (raw / gzip) | ≤ 950,000 / ≤ 285,000 B | 1,106,999 / 326,969 B | **Deviation** (zero Theme Studio code leaked into `index-*.js`; verified via bundle scan) |

## Remaining Unverified Items

- Safari, Firefox, and physical mobile/touch devices (tests ran on Chromium headless viewports).
- Assistive technology / real screen-reader audits beyond ARIA labels, roles, focus return, and keyboard controls.
- Human first-time user usability sessions for timing goals in `implementation.md` §23.
- Full re-run of `component-export.spec.ts` and `security.spec.ts` after the final CSS/contrast micro-patch (both passed earlier in the same session and were untouched by the patch).
