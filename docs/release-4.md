# Builder Hall Release 4

## Audit and approach

At commit `3a22e20`, the editor loaded a single JavaScript bundle. The 954,408-byte runtime combined state, data migrations, rendering, slide commands, component authoring, exports and presentation controls. The bridge eagerly loaded even the 95,838-byte Theme Studio UI. CSS included seven encoded fonts. Vite copied reference media and an unused duplicate image library into every deployment. My Blocks could lose the distinction between empty and unreadable storage.

The work proceeded from a production baseline through per-mount module extraction, optional editor imports, asset separation, storage safeguards and browser regression tests. The existing React mount, native DOM editor, data formats and declarative component model remain in place. No packages or AI providers were added. React, Vite, Tailwind and the existing test stack remain. The template generator uses esbuild directly. Autoprefixer appears unused in repository configuration and remains a development dependency pending build tooling cleanup.

## Module map and file inventory

The following modules are new under `src/studio/`. Each editor instance owns its registry and history. Renderer factories receive narrow callbacks and getters for state that can be replaced on undo or deck switch.

| Files | Responsibility |
| --- | --- |
| `createRegistry.js`, `createDefaults.js` | Component definitions, registrations, catalog, type sets and default data |
| `createShowcase.js`, `createDeckValidator.js` | Starter deck, compatibility conversions, import limits and normalization |
| `createWidgetState.js`, `createInteractiveRenderers.js`, `createChartRenderers.js`, `createShapeRenderer.js` | Widget state, interactive blocks, charts, graphs and shapes |
| `createVisualRenderer.js`, `createInspectors.js` | Declarative rendering and interaction, built-in inspector controls |
| `mountMyBlocks.js`, `blockStorage.ts` | Library UI, validated registration, backup/import, guarded browser writes |
| `mountBuilder.js`, `compressImageFile.js` | Visual Builder UI and its styles, separate media compression helper |
| `mountPresenterTools.js` | Timer, laser, whiteboard and presenter shortcuts |
| `features.ts`, `createExportDialog.js`, `exportTools.ts` | Retryable feature loading, export dialog, preview and export implementation entry point |
| `history.ts` | Bounded undo and redo, copying plain data containers while sharing immutable strings |
| `release4.test.ts` | History, registration, feature loading and storage contracts |

Other new files include `tests/e2e/release4.spec.ts`, `scripts/measure.mjs`, this report and the seven WOFF2 faces in `public/fonts/` (Inter, Space Grotesk, Syne, JetBrains Mono normal and italic, Playfair Display normal and italic).

Modified files and integration points

- `src/studio/engine.ts` supplies editor imports. `runtime.js` coordinates the deck, edits, history, rendering, autosave and feature lifetimes. It still contains canvas interactions, shortcuts, slide commands, export preparation and legacy DOM setup. It is now 494,387 bytes in 9,031 lines. Further extraction should follow focused interaction tests.
- `src/studio/themeStudioUI.js` handles lifecycle and save errors. `themeStudio.ts` and `vendor/htmlToImage.js` document the font and image integration. `src/index.css` adjusts small-screen navigation, previews and dialogs.
- `scripts/sync-export-template.mjs` supplies static implementations to the standalone bundle and includes compact component sizing. The generated `public/assets/aistudio/presentation-v59_9d3051d9.html` is rebuilt via `npm run build`. Never patch the generated HTML directly.
- `public/fonts.css` references local WOFF2 assets with swap. Standalone HTML retains embedded fonts. Ten unreferenced files (eight PNGs, a video and a pasted file) moved from `public/assets/aistudio/` to `reference/aistudio/`. The spare `public/vendor/html-to-image.js` moved to `reference/html-to-image.js`. No source assets were deleted. Deployments no longer serve those old URLs.
- `src/studio/security.test.ts` extends checks across extracted JavaScript. `package.json` includes the new unit tests. `README.md` links this report.

## Behavior and safeguards

The editor defers Theme Studio UI, Visual Builder UI, export tools, export dialog and HTML-to-image. Shared theme resolution and visual primitives remain eager so existing slides render immediately. Each loader shares an in-flight promise and clears it on rejection. The UI guards repeated opens, shows a delayed loading message and permits retries. Disposal cancels managed listeners and timers. The editor avoids unchanged filmstrip metadata writes. No quantitative rerender or memory improvement is claimed.

Standalone packaging injects implementations at build time. The generated template contains zero dynamic import calls. Embedded declarative records pass validation and registration before slide normalization, so fresh offline players can keep custom blocks. Registry checks still reject built-in replacements. The browser suite caught a stale index-grid snapshot reference during extraction and verified the corrected state getter. An esbuild input graph traversal from the application entry found no runtime cycles among 45 local inputs. The reverse theme configuration dependency is a type-only import erased at build time.

Deck persistence keeps the existing IndexedDB transactions, queued saves, backup identity and localStorage fallback described in the README. My Blocks retains `kds_component_extensions_v1`. Unreadable storage locks writes, imports validate before merging, and saves check the previous bytes and commit one serialized array before publishing a successful edit. A quota failure leaves the previous data intact. Reload after a stale-write warning. Preserve damaged browser data before recovery. The stale check cannot make simultaneous tabs transactional. Legacy script records stay quarantined. No destructive migration runs.

## Production measurements

Run `npm run build`, then `npm run preview -- --host 127.0.0.1 --port 4173`. In another shell run `node scripts/measure.mjs` with Playwright Chromium available. Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` for a custom Chromium binary. The script checks a 950,000-byte initial JS budget, 285,000 gzip bytes for initial JS and 4,000,000 total output bytes. These ceilings leave room above this build while retaining meaningful reductions from baseline.

Each cell lists **raw / gzip / Brotli bytes**. Compression uses Node's default zlib settings. These are file sizes and estimates for compressed responses. Actual wire transfers also depend on hosting, caching and protocol overhead. Initial totals include the HTML, application JS, both stylesheets and requested fonts. WOFF2 is already compressed and counted unchanged. The production directory is measured separately as the sum of its files.

| Resource | Before | Release 4 |
| --- | ---: | ---: |
| Initial resources combined | 1,648,292 / 623,273 / 550,154 | 1,121,507 / 358,763 / 302,166 |
| Application JavaScript | 1,133,952 / 326,262 / 260,804 | 896,639 / 265,377 / 214,900 |
| Application CSS | 158,949 / 30,046 / 24,190 | 160,081 / 30,308 / 24,401 |
| Font CSS | 353,874 / 266,317 / 264,715 | 1,074 / 237 / 206 |
| Initial separate fonts | Embedded in CSS | 62,196 / 62,196 / 62,196 |
| Editor HTML | 1,517 / 648 / 445 | 1,517 / 645 / 463 |
| Theme Studio UI | In application JS | 71,420 / 17,388 / 14,851 |
| Visual Builder UI | In application JS | 78,959 / 21,025 / 18,093 |
| Export tools | In application JS | 62,470 / 20,230 / 17,904 |
| Export dialog | In application JS | 13,312 / 4,436 / 3,849 |
| HTML-to-image | In application JS | 19,966 / 6,530 / 5,801 |
| Unrequested spare vendor file | 20,520 / 6,672 / 5,877 | Moved to reference |
| Standalone template | 1,675,774 / 607,559 / 518,797 | 1,688,106 / 612,280 / 521,296 |

- Production output fell from 17,393,586 to 3,258,192 bytes (81.3%). The largest removed deployment asset was a 12,683,183-byte video that the editor never requested. These are unarchived output sizes. The reference assets still occupy repository space.
- Initial JS fell 20.9% raw and 18.7% gzipped. All application chunks combined grew from 1,133,952 to 1,142,766 bytes. There is still one startup script. Opening Theme Studio now adds exactly its UI chunk. Browser tests also observed one builder, export tools and dialog request each after opening those features. Image capture has its own chunk and was absent during startup.
- Initial CSS combined fell from 512,823 to 161,155 bytes. Browser requests including the document rose from four to six. Only normal Space Grotesk and JetBrains Mono loaded from the seven faces (264,648 total bytes). All seven binary faces were matched against embedded data in the generated template. The template grew 12,332 bytes.

Three fresh Chromium contexts per build, localhost production preview, no throttling. Times are milliseconds from navigation. Ready means Playwright first observed the Saved indicator. The paint observer sampled through 600 ms after that point.

| Signal | Before samples | Release 4 samples | Median before → after |
| --- | --- | --- | --- |
| First contentful paint | 456, 296, 236 | 272, 436, 252 | 296 → 272 |
| Largest contentful paint | 840, 684, 624 | 664, 944, 652 | 684 → 664 |
| Saved visible | 855.4, 696.4, 638.7 | 659.1, 955.9, 663.3 | 696.4 → 663.3 |

The medians improved modestly, with substantial variation and a slower worst-case LCP. The sample does not establish a reliable speedup on user devices. No field performance, CPU profile or feature-open latency target was measured.

## Verification and remaining work

**Implemented and verified**

| Command | Result |
| --- | --- |
| `npm run lint` | TypeScript check passed |
| `npm run build` | Passed, template regenerated, 28/28 parity and 12/12 security checks |
| `npm test` | 122 passed across 22 suites, zero failed or skipped |
| `npm run verify:csp` | Editor and standalone template passed |
| `npm run test:e2e -- --workers=1 --timeout=120000` | 33 passed in 1.6 minutes, no failures |
| `node scripts/measure.mjs` | All three size budgets passed |

The browser suite exercised slide creation and history, playback, deck switching and storage failures, Visual Builder creation, compact insertion, direct and instance export, duplication, standalone, portable and experimental Canva output, Theme Studio, offline player and editable HTML, CSP and legacy quarantine. The fresh offline regression creates and inserts a counter, exports the current slide, and verifies that its node is visible in an isolated offline context. Editor checks at 360, 390, 768, 1024 and 1440 pixels wide with 820 pixels of height covered the filmstrip, main document overflow, theme preview, builder window and export controls.

**Implemented with limited verification**

The responsive checks use Chromium viewports. Physical touch devices, Safari, Firefox, every inspector and mobile playback combination remain unverified. The loader retry and My Blocks failure contracts have unit coverage. Real multi-tab races, interruption during writes, prolonged mount/unmount memory usage and failed network imports across browsers remain unmeasured. Canva compatibility was checked against the generated target, without importing into the external service.

**Identified and deferred**

The runtime still needs smaller canvas, selection and slide command modules. The 92,706-byte markup and 96,153-byte Theme Studio UI remain sizable. Several extracted factories retain JavaScript and depend on injected callbacks. Additional typed contracts would improve maintainability. The main bundle still triggers Vite's 500 kB warning. Vite also warns about the runtime path for `./fonts.css`, which was present in dist and requested successfully. Splitting the standalone player further would require preserving offline completeness. No changes were made to the deck storage schema or to the browser-wide limits on local recovery.
