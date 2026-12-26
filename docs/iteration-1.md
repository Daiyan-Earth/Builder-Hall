# Desktop iteration 1

The baseline is commit `6e91315`. This iteration addresses the export preview, keyboard containment and overview scaling defects from the desktop review. The editor layout, onboarding and mobile redesign are outside this change.

## Implementation

- UI-01 and UI-02. The production editor permits the exact preview scripts by hash. Success needs an authenticated report from a mounted component. Failed previews can retry independently of a valid download. See [preview security](export-preview-security.md).
- UI-03, UI-04 and UI-39. The shared [dialog stack](modal-architecture.md) manages Theme Studio, Deck Library, Component Builder, component export, overview, diagnostics, links and confirmations, including nested prompts.
- UI-11. One resize observer fits overview thumbnails to each preview's content box using the limiting axis. Closing or rebuilding the overview disconnects the observer. Existing editor render hooks update the overview after slide changes.
- UI-35, UI-40, UI-41, UI-42 and UI-44. Shared dialog styles, keyboard handling, status regions, group selection and focused regression tests establish the [accessibility foundation](accessibility.md). The comprehensive review remains scheduled for iteration 4.

## Measurements

| Production build | Baseline | Iteration 1 |
|---|---:|---:|
| Entry JavaScript, kB | 915.23 | 919.24 |
| Entry JavaScript, gzip kB | 273.63 | 275.15 |
| Synchronized template, KB reported by build | 1770.5 | 1777.5 |
| Unit tests | 155 | 159 |
| Playwright tests | 70 | 88 |

The entry bundle grew by 1.52 kB compressed, including the shared dialog stack, keyboard handling and thumbnail observer. The existing Vite large chunk and fonts.css warnings remain. The synchronized template SHA-256 changed from `c334ce9b0748348c1d90ceddf0c26373f960a4b7d5b1a4288cee3ad9c8796b88` to `7a170e9ada71be65ac23ec0e87cf84b1406f34af686d8801c94c8564d37c1d69`.

## Verification notes

Run `npm run verify` from the repository root. The script type-checks, synchronizes the export template, builds, runs unit tests, verifies CSP and runs Playwright against the production assets. For focused browser checks use `npm run test:e2e -- desktop-foundations`.

- A one-time visual comparison covered editor, overview, diagnostics, library, confirmation, Theme Studio, builder, export and presentation at 1280×720, 1366×768, 1440×900, 1920×1080 and 2560×1440. The baseline logged two blocked preview script errors per viewport. The comparison run logged none. Screenshots were temporary. The automated overview comparison attaches before and after images on mismatch.
- In a Chromium smoke test cycling Deck Library and Slide Overview, the post-collection counts at cycles 2, 6 and 12 stayed at 7,703 DOM nodes and 1,049 event listeners. Each checkpoint returned focus to Overview and released the background lock. This covers the demo deck and these two dialogs only.
- Viewport and device-scale emulation covered the equivalents of 100%, 125%, 150% and 200% on a 1920×1080 display. When resizing with an open sidebar to 960×540 CSS pixels, the drawer covers Overview until collapsed. After collapse the button and thumbnails worked. Real browser zoom, physical devices, screen readers and cross-browser behavior still need independent checks.
- Startup latency and large-deck performance have no controlled benchmark in this pass. The visual tests do not validate third-party embeds or certify accessibility conformance.
