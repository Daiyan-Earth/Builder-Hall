# Component preview security

The export dialog builds a clean download first. The preview uses a separate copy in an iframe with only `allow-scripts`. It has an opaque origin. The copy includes a diagnostic script before the synchronized component engine. No preview script or channel is injected into the download.

## Production policy

A srcdoc frame also inherits the editor's content security policy. Its own hashes alone cannot authorize the runtime. During production builds, Vite pins the exact synchronized engine and the static probe from `src/studio/previewProbe.js` alongside the editor's existing self source. The random channel ID is passed as data on the probe script, keeping the script bytes stable. The preview copy also has its own hash policy. Template changes require rebuilding and deploying the editor and template together.

Run `npm run build` before `npm run verify:csp`. The verifier checks the editor's script directive against both computed hashes. No unrestricted inline scripts, eval, extra frame origins or additional sandbox privileges are necessary.

## Lifecycle

- Every change clears the previous build and report, disables stale downloads and invalidates the previous channel. Late async results are ignored. Cached clean artifacts are keyed by export options.
- A clean build enables download independently of the preview. Rendering requires a mounted supported element, a positive layout, content checks for text and images, and a matching layout report. A reset button or empty shell cannot satisfy these conditions.
- The parent checks the source window, channel, message shape and measurement types. The probe only accepts requests from its parent on the correct channel. Escape from the focused iframe uses a separate two-field message.
- The initial deadline is 15 seconds. After load or a resize the report deadline is 8 seconds. A timeout offers a retry and keeps a successful download available. Closing releases timers, listeners, the preview document and cache.

A successful report verifies local mounting and measured bounds. It cannot guarantee that external video providers play, or that a third-party import service preserves every component. Layout diagnostics inspect at most 120 descendants. Test external media separately when changing renderer behavior.
