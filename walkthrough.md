# Security Summary

Kinetic Deck Studio's unsafe JavaScript component execution paths, dynamic script loaders, unvalidated HTML/CSS/embed sinks, and permissive standalone export CSPs have been remediated.

## Confirmed Vulnerabilities Fixed

1. **Unrestricted custom JavaScript execution** — Removed `executeVisualBundle()`, all `new Function()` validation calls, dynamic `<script>` injection of user-provided code, startup JS auto-execution from `localStorage` (`kds_component_extensions_v1`), and `sourceForModel()` JS code generation.
2. **Untrusted runtime component registration** — Restricted `window.KineticComponents.register()` so external callers cannot register arbitrary JS functions for custom component types; custom components must go through the internal declarative JSON model pipeline.
3. **Unsafe standalone HTML exports** — Removed raw custom JS component bundle injection (`data-custom-component-bundle` / `data-kinetic-component-bundle`) from both `src/studio/exportStandalone.ts` and `scripts/sync-export-template.mjs`. Exported decks now carry only schema-validated declarative JSON definitions (`payload.declarativeComponents`).
4. **Permissive Content Security Policies & dynamic loader conflict** — Bundled `html-to-image` directly into the trusted runtime (`src/studio/vendor/htmlToImage.js`) and removed the legacy `#vendor-html-to-image` tag and dynamic `<script src="./vendor/html-to-image.js">` loader. Both `edit` and `play`/`present` standalone exports now emit SHA-256 hash-locked `script-src` computed over the exact final executable `<script>` content (zero `'unsafe-inline'`, zero `'unsafe-eval'`). Production builds of the main editor (`dist/index.html`) enforce `script-src 'self'`.
5. **Weak component data validation & prototype pollution risk** — Added `src/studio/declarativeComponents.ts` enforcing strict unknown-property rejection (`additionalProperties: false` equivalent), explicit part/action/condition/role/shape/orientation allowlists, unsafe key rejection (`__proto__`, `constructor`, `prototype`, etc. including own JSON-parsed `__proto__`), color/URL/numeric bounds, cross-reference checks, and caps on record bytes (250 KB), elements (120), variables (40), actions per part (10), string lengths, and nesting depth (10).
6. **Legacy JS component handling without execution** — Legacy JS records stored in `localStorage` or imported from `.kds-components.json` libraries are quarantined as `kind: 'legacy-disabled'` with `enabled: false`. They are never evaluated or generally parsed; recovery is attempted only for an exact `JSON.parse()`-able literal `defaultData: () => ({...}), fields:` structure emitted by prior versions of `sourceForModel()`. Unrecoverable legacy entries remain downloadable as inactive `.js.txt` backups with clear guidance to rebuild visually.
7. **Rich-text, CSS, URL, SVG, and iframe embed hardening** —
   - Replaced regex fallback in `sanitizeRichHtml()` with a character-level state-machine tokenizer that drops forbidden subtrees (`script`, `style`, `iframe`, `object`, `embed`, `svg`, `math`, `form`, etc.), decodes entities before checking `href`/`style`, balances allowed tags, and escapes all text.
   - Tightened `sanitizeSafeHref()` against whitespace/control-char obfuscated `javascript:`/`vbscript:`/`data:` schemes.
   - Added `sanitizeSafeCssFilter()` and `sanitizeSafeObjectPos()` for media block inline styles and sanitized function-graph legend colors with `sanitizeSafeColor()`.
   - Enforced `safeImgSrc()` (blocking `data:image/svg+xml`) in Visual Builder `normalizeModel()` and declarative image rendering.
   - Added `classifyEmbedUrl()` allowlisting only **YouTube** (`youtube-nocookie.com/embed/...`) and **Vimeo** (`player.vimeo.com/video/...`) inline inside sandboxed iframes (`allow-scripts allow-presentation`, never `allow-same-origin`). Other HTTPS URLs render as a safe external link card instead of framing untrusted origins.

## Remaining HTML Sink Inventory & Notes

- Built-in static chrome templates (`innerHTML` in `runtime.js` for modals, shortcut cheat sheet, and SVG previews) use constant markup or `escHtml()` / `sanitizeSafeColor()`-validated values.
- Rich-text slide rendering passes through `sanitizeRichHtml()` (both DOMParser in browsers and deterministic state-machine tokenizer in non-DOM environments).
- Standalone HTML exports include `style-src 'unsafe-inline'` because dynamic slide layouts and theme colors rely on inline style attributes; `script-src` has **no** `'unsafe-inline'` or `'unsafe-eval'`.
- GitHub Pages static hosting cannot emit HTTP response headers (`frame-ancestors`, HSTS, `X-Content-Type-Options`); the main editor CSP is delivered via `<meta http-equiv="Content-Security-Policy">` in `dist/index.html`.

## Release 2.1 Standalone Component Export Hardening

In addition to presentation-level security fixes, single-component standalone HTML exports enforce:

- **Shared export-time and boot-time asset validation (`src/studio/componentExport.ts`)** — `collectAndValidateComponentAssets()` runs identically during export analysis and inside `validateStandaloneComponentPayload()` at standalone boot, enforcing exact decoded base64 byte lengths (1.50 MB per raster image, 3.50 MB combined decoded budget across element and declarative images, 200,000-character declarative URL cap, 5.50 MB UTF-8 payload cap), canonical duplicate accounting (ignoring base64 whitespace and `jpg`/`jpeg` aliases), and strict rejection of untrusted SVG/script/blob schemes. Payload-supplied asset size metadata is never trusted.
- **Explicit category-specific compatibility enforcement at both export time and standalone boot** — Both `analyzeComponentExport()` and `validateStandaloneComponentPayload()` reuse `COMPONENT_EXPORT_COMPAT` (via own-property lookup to block prototype keys such as `constructor`) and `BASIC_STATIC_TYPES` as the single source of truth:
  - `interactive` payloads must match an explicit entry in `COMPONENT_EXPORT_COMPAT` and must not carry a `declarativeComponent`.
  - `basic` payloads must match one of the 8 `BASIC_STATIC_TYPES` and must not carry a `declarativeComponent`.
  - `declarative` payloads must carry a schema-validated `declarativeComponent` whose `type` (and `visualModel.type`) exactly matches both `meta.type` and `element.type`.
  - Unknown, unverified, legacy-quarantined, and mismatched category/type combinations are rejected cleanly with non-sensitive messages.
- **Fail-closed standalone initialization (`src/studio/runtime.js`)** — `initStandaloneComponent()` requires `validateStandaloneComponentPayload()`, catches unexpected errors, rejects malformed validator return shapes, hides the Reset button, registers zero lifecycle hooks on failure, and displays only safe generic alert messages without leaking raw payloads or stack traces.
- **Recursive `public/` freshness & CI artifact reuse** — `scripts/ensure-dist.mjs` checks recursive modification times across `src`, `public`, `index.html`, `package.json`, `vite.config.ts`, and `scripts/sync-export-template.mjs` before E2E runs. `.github/workflows/deploy.yml` runs `build` (`npm run lint`, `npm run build`, `npm test`, `npm run verify:csp`, uploads `./dist` as `dist-build`), `security-e2e` (downloads `dist-build`, installs Playwright Chromium, runs `npm run test:e2e`), and `deploy` (GitHub Pages on non-PR runs).

## Verification

### Dependency Audit
- `package-lock.json` is maintained alongside `package.json`; prior `npm audit --omit=dev` audited **62 packages, 0 vulnerabilities found**.

### Automated Checks Executed Locally (Current Verified State)
- `npm run lint` (`tsc --noEmit`): **Passed** (0 errors).
- `npm run sync:export`: **Passed** (`public/assets/aistudio/presentation-v59_9d3051d9.html`, `1648.5 KB`, `sha256:qdrGlEX/F0Xs...`, **28/28 parity & 12/12 security checks passed**).
- `npm run build` (`scripts/sync-export-template.mjs && vite build`): **Passed**.
- `npm run test:unit:export`: **19/19 passed across 2 suites** (`src/studio/componentExport.test.ts`, including tampered component type/category compatibility checks and fail-closed standalone boot tests).
- `npm test`: **122/122 passed across 22 suites** (`logic.test.ts`, `security.test.ts`, `theme.test.ts`, `themeStudio.test.ts`, `componentExport.test.ts`, `exportTargets.test.ts`, `exportOptimizer.test.ts`, `exportPreview.test.ts`, `ensureDist.test.ts`, `deckLibrary.test.ts`, `release4.test.ts`).
- `npm run verify:csp`: **Passed** (`dist/index.html` enforces `script-src 'self'`; standalone template enforces SHA-256 hash-locked `script-src` with zero `'unsafe-inline'` or `'unsafe-eval'`).

### Browser-Based Verification (Playwright Chromium)
- `npm run test:e2e:export` (`tests/e2e/component-export.spec.ts`): **18/18 passed (51.5s)**, covering all 16 built-in interactive types, 8 static primitives, baked arrows, declarative custom components, defense-in-depth blocking, tampered 3.5 MB combined-asset standalone boot fail-closed behavior, blocked export modal UX for both unverified interactive components and exceeded 3.5 MB combined decoded asset budgets, Release 3 portability/preview tests, single-slide export, and Release 3.1 My Blocks tests.
- `npm run test:e2e:security` (`tests/e2e/security.spec.ts`): **3/3 passed (5.4s)**, verifying strict CSP boot, legacy JS quarantine, untrusted iframe/JS registration blocking, and standalone template CSP hash-locking.
- `npm run test:e2e:theme` (`tests/e2e/theme-studio.spec.ts`): **2/2 passed (12.1s)**, verifying Theme Studio workflows, persistence, undo/redo, and offline playable/editable HTML exports.
- `npm run test:e2e` (full suite): **33/33 passed (1.2m)** across `component-export.spec.ts` (18), `security.spec.ts` (3), `theme-studio.spec.ts` (2), `deck-library.spec.ts` (3), and `release4.spec.ts` (7). The same `npm run test:e2e` command runs in `.github/workflows/deploy.yml` after reusing the uploaded `dist-build` artifact.

## Release 3 — Portability

Release 3 adds component-first portable exports, an honest Canva HTML import profile, container-responsive runtime behavior, an interactive sandboxed preview modal with nonce-gated diagnostics, and deterministic font/CSS trimming without forking the single-source `#studio-engine-script` engine.

### Export Targets (`src/studio/exportTargets.ts`)
- **`standalone-html` (Verified)** — Preserves the existing centered browser-viewing shell (`body.kds-component-only`, theme background default, Reset button inside `#kds-component-host`, unchanged filenames).
- **`portable-component` (Verified)** — Uses intrinsic authored/rotated dimensions (`data-intrinsic-width`/`data-intrinsic-height`, `--kds-comp-w`/`--kds-comp-h`), zero `100vh`/`100vw`, zero outer padding, transparent outer `body` by default, optional component-scoped Reset (`position: absolute` inside `#kds-component-frame`), and `-portable.html` suffix.
- **`canva-html-import` (Full-Page Only)** — Verified in Canva Desktop (`flashcard-3d-flip.html`): JavaScript interactivity works (3D flip executes), **but** Canva wraps uploaded `.html` files as a full-page **"Code content"** slide (`Ask Cora | Edit | Code`). You cannot resize, align, or drop normal Canva shapes/text onto it. This profile centers the component cleanly inside Canva's full-page frame (transparent outer body, Reset off by default, `-canva.html` suffix). Controlled PoC fixtures and findings live in `tests/fixtures/canva-poc/README.md`.

### Responsive Component Runtime
- Uses browser-native Grid, Flexbox, `clamp()`, and `@container kds-comp` rules (`container-type: inline-size` by default; `container-type: size` only for definite-dimension chart/graph/diff/media/declarative boxes).
- Portable/Canva targets disable viewport `transform: scale()` and attach a single scoped, `rAF`-debounced `ResizeObserver` inside `activeMountScope` (disconnected on Reset/unmount). State and active tooltips survive repeated shrink/expand cycles; `data-graph` redraws SVG geometry in place without resetting state.

### Sandboxed Live Preview & Diagnostics (`src/studio/exportPreview.ts`)
- Preview `iframe` uses `sandbox="allow-scripts"` (**never** `allow-same-origin`).
- Supports `Original` / `Compact` / `Medium` / `Wide` presets, manual W/H inputs with aspect-ratio lock, `Transparent` (checkerboard) / `Light` / `Dark` backdrop toggles, min-size warnings, and a single cached clean build per `(target, outerBackground, includeReset)` tuple.
- The read-only layout diagnostics probe (`kds-layout-req` / `kds-layout-report`) is injected **only** into the ephemeral preview `srcdoc` with a 128-bit random nonce and strict `event.source`, message type, key allowlist, and numeric/boolean checks. Downloaded `.html` files and the standalone export template contain **zero** preview probe code (enforced by `scripts/sync-export-template.mjs` security checks).

### Deterministic Asset Optimization (`src/studio/exportOptimizer.ts`)
- Keeps the single-source `#studio-engine-script` engine (`979.1 KB`).
- Parses `@font-face` blocks with a brace-balanced scanner, keeping only families referenced by theme/element/declarative/component defaults (always keeping `Space Grotesk` and unknown families defensively) and italic faces when referenced.
- Conservatively drops **253** exclusively editor-only CSS rules (`29.6 KB` saved) while preserving `:root`, all at-rules (`@keyframes`, `@media`, `@container`, `@property`, `@font-face`), mixed selector lists, and all runtime/component selectors.
- Measured savings (engine + fonts + CSS):
  - `text`, `declarative`: **1540.6 KB → 1194.7 KB** (**346.0 KB / 22.5% saved**)
  - `diff-slider`, `quiz-poll`, `chart-block`, `graph-plot`: **1540.6 KB → 1246.8 KB** (**293.9 KB / 19.1% saved**)

### Release 3 Verification Results
- `npm run lint` (`tsc --noEmit`): **Passed** (0 errors).
- `npm test`: **105/105 passed across 20 suites** (includes `exportTargets.test.ts`, `exportOptimizer.test.ts`, `exportPreview.test.ts`).
- `npm run build`: **Passed** (`public/assets/aistudio/presentation-v59_9d3051d9.html`, `1621.8 KB`, `sha256:PLEy51XESDDn...`, **28/28 parity & 12/12 security checks passed**).
- `npm run verify:csp`: **Passed**.
- `npx playwright test --reporter=line`: **19/19 passed (52.5s)** across `component-export.spec.ts` (14), `security.spec.ts` (3), and `theme-studio.spec.ts` (2).

## Release 3.1 — My Blocks Insertion & Component Export

Release 3.1 fixes compact slide insertion and proportional scaling for saved My Blocks declarative components, and adds direct library HTML export reusing the existing Release 3 export modal pipeline.

### Root Causes Fixed
- **Full-page insertion sizing** — `createRegisteredComponentElement()` and `appendRegisteredComponentToCatalog()` previously inserted `visualTemplate` components at raw authored dimensions (`800×450`) with `padding: 14`, making them behave like full-page overlays on `1280×720` slides. Now `computeCompactComponentInsertionSize()` (`src/studio/declarativeComponents.ts`) fits instances within `560×360` max (preserving aspect ratio, never upscaling smaller models, clamping to stage margins) and sets `padding: 0` while keeping the saved `visualModel.width`/`height` untouched.
- **Missing / mismatched proportional scaling** — `renderDeclarativeVisualBlock()` now marks `[data-kds-decl-root="1"]` and sets `--kds-decl-scale` (clamped `[0.4, 2.2]`) from instance vs authored dimensions, scaling heading, part padding, font size, border width, and non-pill corner radii cleanly. `initStandaloneComponent()` now computes `--kds-decl-scale` from authored `currentEl.data.width/height` instead of instance `currentEl.w/h` so compact exported instances scale proportionally.
- **Direct My Blocks export & strict record resolution** — Added `resolveDeclarativeRecordForExport()` (checking raw `visualModel.type` **before** `validateDeclarativeRecord()` to prevent silent type overwrite), `buildLibraryComponentElement()`, and `analyzeLibraryComponentExport()` in `src/studio/componentExport.ts`. Every declarative My Blocks card now renders an **EXPORT HTML** action (`data-export-component`) that stays enabled even when the component is hidden from the Blocks catalog, opens `#component-export-modal` directly without inserting onto a slide (Standalone HTML, Portable Component, Canva HTML Import with `Full-Page Only` warning), and returns focus on close. Quarantined legacy JS components never show **EXPORT HTML** and remain blocked. `COMPONENT_EXPORT_COMPAT` is never auto-mutated.

### Release 3.1 Verification Results
- `npm run lint` (`tsc --noEmit`): **Passed** (0 errors).
- `npm run build` (`scripts/sync-export-template.mjs && vite build`): **Passed** (`public/assets/aistudio/presentation-v59_9d3051d9.html`, `1634.4 KB`, `sha256:ODjHV0KQJaXl...`, **28/28 parity & 12/12 security checks passed**; `dist/index.html` `1.51 kB`, `dist/assets/index-5lgmYZ1x.css` `158.94 kB`, `dist/assets/index-BIGW7jvk.js` `1,339.43 kB`).
- `npm run verify:csp`: **Passed**.
- `npm test`: **108/108 passed across 21 suites** (`src/studio/componentExport.test.ts` includes Release 3.1 tests for compact sizing, strict resolution/type-mismatch blocking, and direct library export).
- `npx playwright test --reporter=line`: **23/23 passed (1.1m)** across `component-export.spec.ts` (18, including Single-slide HTML export and Release 3.1 Tests A–F), `security.spec.ts` (3), and `theme-studio.spec.ts` (2).
