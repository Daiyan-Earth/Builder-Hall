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

## PoC Verification

### Dependency Audit
- Generated `package-lock.json` via `npm install --package-lock-only`.
- Ran `npm audit --omit=dev`: **62 packages audited, 0 vulnerabilities found**.

### Automated Checks Executed Locally
- `npm run sync:export`: **Passed** (`public/assets/aistudio/presentation-v59_9d3051d9.html`, 1575.2 KB, 11/11 parity & 9/9 security checks passed, SHA-256 hash `sha256:fKO/0yGDm/K7...`).
- `npm test` (`tsx --test src/studio/logic.test.ts src/studio/security.test.ts`): **41/41 passed, 0 failed**.
- `npm run build`: **Passed** (`dist/index.html` contains `script-src 'self'`; `dist/assets/aistudio/presentation-v59_9d3051d9.html` contains exact matching `script-src 'sha256-...'`).
- `node --check src/studio/runtime.js`: **Passed** (zero syntax errors).
- Source scan across `src/` (excluding tests/comments): zero `eval(`, `new Function(`, `executeVisualBundle`, or `sourceForModel`.

### Browser-Based Security Testing Status
- No headless browser binary (`chromium`, `google-chrome`, `firefox`, or `playwright`) is installed in this local container (`which` returned `NO_LOCAL_BROWSER`).
- Full Playwright browser security tests are authored at `tests/e2e/security.spec.ts` (with `playwright.config.ts`) and wired into the `security-e2e` job of `.github/workflows/deploy.yml`, which installs Playwright Chromium and runs the suite before deploying to GitHub Pages.
