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

### Automated Checks Executed Locally (Release 2.1 Final Hardening)
- `npm run lint` (`tsc --noEmit`): **Passed** (0 errors).
- `npm run build` (`scripts/sync-export-template.mjs && vite build`): **Passed** (`public/assets/aistudio/presentation-v59_9d3051d9.html`, 1583.0 KB, `sha256:A3GyhGxcQyt2...`, 23/23 parity & 9/9 security checks passed; `dist/index.html` built cleanly).
- `npm run test:unit:export`: **16/16 passed** (`src/studio/componentExport.test.ts`, including tampered component type/category compatibility checks and fail-closed standalone boot tests).
- `npm test`: **88/88 passed across 19 suites** (`logic.test.ts`, `security.test.ts`, `theme.test.ts`, `themeStudio.test.ts`, `componentExport.test.ts`, `ensureDist.test.ts`).
- `npm run verify:csp`: **Passed** (`dist/index.html` enforces `script-src 'self'`; standalone template enforces SHA-256 hash-locked `script-src` with zero `'unsafe-inline'` or `'unsafe-eval'`).

### Browser-Based Verification (Playwright Chromium)
- `npm run test:e2e:export` (`tests/e2e/component-export.spec.ts`): **9/9 passed**, covering all 16 built-in interactive types, 8 static primitives, baked arrows, declarative custom components, defense-in-depth blocking, tampered 3.5 MB combined-asset standalone boot fail-closed behavior, and blocked export modal UX for both unverified interactive components and exceeded 3.5 MB combined decoded asset budgets.
- `npm run test:e2e:security` (`tests/e2e/security.spec.ts`): **3/3 passed**, verifying strict CSP boot, legacy JS quarantine, untrusted iframe/JS registration blocking, and standalone template CSP hash-locking.
- `npm run test:e2e:theme` (`tests/e2e/theme-studio.spec.ts`): **2/2 passed**, verifying Theme Studio workflows, persistence, undo/redo, and offline playable/editable HTML exports.
- The full `npm run test:e2e` suite runs all 14 Chromium specs via `.github/workflows/deploy.yml` before GitHub Pages deployment.
