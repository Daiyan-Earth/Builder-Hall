# Canva Desktop Feasibility PoC (Milestone 3.0)

Status: **Partially verified in Canva Desktop (Test D: `flashcard-3d-flip.html` & `before-after-comparison`)** — JavaScript interactivity **PASSES**, but Canva imports uploaded `.html` files as a **full-page "Code content" slide** that **cannot** be resized, aligned as a canvas element, or combined with ordinary Canva text/shapes/graphics dragged on top of it.

## Verified Canva Desktop Findings (Test D)

| Checklist Item | Result | Observed Behavior |
| --- | --- | --- |
| 1. HTML import succeeds | **PASS** | Uploaded `flashcard-3d-flip.html` and `before-after-comparison` appear under Designs / Code |
| 2. JavaScript executes | **PASS** | Clicking the 3D Flip Card flips cleanly between front and back faces |
| 3. Result type | **Code content (full page)** | Toolbar shows `Ask Cora \| Edit \| Code`; blank area shows tooltip `"Code content"` |
| 4. Independent element in existing slide | **FAIL (platform limit)** | Occupies the entire page rather than acting as a freeform slide object |
| 5. Resize independently | **FAIL (platform limit)** | No resize handles |
| 6. Reposition / align | **FAIL (platform limit)** | No drag/align handles (previously pinned top-left; `canva-html-import` now centers inside the page) |
| 8. Add normal Canva elements on top/around | **FAIL (platform limit)** | Dragging a bracket graphic from Elements onto the slide snaps it back out (`"Code content"`) |
| 7, 9–12 | **Not yet tested** | Transparency, Preview/Present, Published View, and isolated Tests A/B/C remain unverified |

## Controlled Test Artifacts

| Artifact | Variable Isolated | What It Proves |
| --- | --- | --- |
| `test-a-static-no-csp.html` | Baseline static HTML/CSS | Whether Canva imports a `360×220` transparent-outer-body static HTML file as a compact object or full Code design page |
| `test-b-interactive-no-csp.html` | Inline JavaScript (no CSP) | Whether Canva preserves or strips simple inline `<script>` interactivity without any CSP meta tag |
| `test-c-interactive-with-csp.html` | Strict SHA-256 CSP `<meta>` | Identical to Test B except for a SHA-256 hash-locked CSP tag — isolates whether CSP blocks or interferes with Canva's importer |
| **Test D (generate from Builder Hall)** | Full production runtime | Export an actual `quiz-poll` or `diff-slider` via **Export Component → Canva HTML Import** (and compare against **Standalone HTML**) to test embedded fonts, CSS, JSON payload, and production runtime behavior |

## Manual Canva Desktop Checklist (12 Items)

For each artifact (A, B, C, D), record `PASS`, `PARTIAL`, `FAIL`, or `NOT SUPPORTED` in `walkthrough.md`:

1. HTML import succeeds without error.
2. JavaScript executes (`Count: 0` → `Count: 1` for B/C; quiz choice or diff slider works for D).
3. Record exact result type: full **Code design** page vs. independent **interactive element** vs. flattened blocks.
4. Attempt placing the imported result into an existing 2-slide Canva presentation (e.g., *Use in a design* or copy/paste).
5. Attempt resizing independently (smaller and larger than initial dimensions).
6. Attempt repositioning to a corner of the slide.
7. Verify whether internal layout adapts when resized (no clipping/fixed overflow).
8. Place ordinary text, shapes, and images around it and confirm they remain selectable and editable (no invisible overlay).
9. Set the Canva slide background to a solid color or gradient and verify whether outer transparency survives.
10. Verify inline CSS, embedded fonts, embedded images, and CSP meta tag behavior.
11. Verify interaction behavior in **Canva Preview / Present**.
12. Verify interaction behavior in a **Published View** (and note that static PDF/PNG/PPTX exports flatten interactivity).

## Interpreting Results

- Do **not** label **Canva HTML Import** as a native independent Canva widget unless items 2–8 pass on an actual Canva presentation slide.
- If Test B passes and Test C fails, Canva's importer conflicts with strict hash-locked `<meta http-equiv="Content-Security-Policy">`.
- If Test A works as a Code design but Test B fails to execute JS, Canva strips external JS on upload.
- If Tests A–C pass but Test D fails, isolate payload size, JSON `<script>` blocks, or embedded fonts.
- If raw HTML import cannot coexist with normal slide elements, retain **Portable Component HTML** for supported HTML/iframe environments and evaluate a separate future **Canva App** (`@canva/design`) integration.
