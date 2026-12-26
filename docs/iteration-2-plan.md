# Builder Hall · Iteration 2 implementation plan

**Desktop editor overhaul** | Proposed | Baseline `621e713` | High effort

## Outcome

A first-time user can add a heading, insert an interactive component, change the slide design, and present without learning the internal panel names. A returning user can still edit precisely, reuse components, navigate by keyboard and export existing decks. The slide stays the visual center of the workspace.

| Audit items | Planned result |
| --- | --- |
| UI-05, UI-09 | Seven task-based destinations and a separate Help utility |
| UI-06, UI-10 | One purpose per toolbar, more usable space and predictable panel behavior |
| UI-07 | Contextual selection actions with advanced commands in More |
| UI-08, UI-34, UI-37, UI-38 | Consistent language, shortcuts and accessible explanations |
| UI-31, UI-32, UI-33, UI-35, UI-36 | Shared desktop sizing, typography, borders, dialog framing and spacing |
| UI-15, UI-30, UI-40–42 | Editor styling boundaries, accurate save feedback, keyboard and visual regression coverage for changed surfaces |

UI-15 and UI-30 are partial. Theme Studio internals, onboarding, Component Builder and export dialog redesign stay in Iteration 3. The broader accessibility, performance and cross-browser audit stays in Iteration 4. Mobile and tablet redesign remain deferred. Keep the existing compact layout and test it for regressions.

## Proposed layout

```text
 File   Deck title   Saved locally  Undo  Redo      Decks  Tools  Preview  Present
 ───────────────────────────────────────────────────────────────────────────────
 Slide settings when nothing is selected  /  Formatting for the current selection
 ───────────────────────────────────────────────────────────────────────────────
 Insert      │ Open panel  │                                 │ Properties
 Components  │             │        ┌─────────────────┐      │ when requested
 Data        │             │        │                 │      │
 Design      │             │        │      Slide      │      │
 Slides      │             │        │                 │      │
 Layers      │             │        └─────────────────┘      │
 Variables   │             │                                 │
 Help        │             │  1 / 10  Overview  Check slides       Pan  − Fit +
 ───────────────────────────────────────────────────────────────────────────────
 Add slide   [ 1 ] [ 2 ] [ 3 ] [ 4 ] ...                    Collapse thumbnails
```

This sketch shows the surface hierarchy. Both side panels may remain open when the workspace has room. A narrower editor should prioritize the active task. Retain the warm surfaces, bold type and existing accent color. Use the strongest persistent action emphasis for Present.

## 1. Record the baseline and map every entry point

Start from the current branch tip. Run `npm run verify` and record any changes from the last green run of 159 unit and 88 Chromium tests. Record the production entry bundle size, previously 275.15 kB gzip. Capture matched screenshots and actual fitted slide rectangles for the same deck, zoom and selection at 1280×720, 1366×768, 1440×900, 1920×1080 and 2560×1440.

Inventory visible controls, keyboard shortcuts, contextual actions, help references, disabled states and programmatic panel opens. Map each old action to its new location before moving it. Include actions built at runtime. Nine browser spec files currently reference sidebar or selection controls. Record their affected journeys.

**Exit check** — Every existing tool has a destination and at least one way to exercise it. Record baseline geometry with both panels closed, each open individually and both open where supported.

## 2. Build the desktop style foundation

Extend the Iteration 1 dialog and focus styles in `src/index.css`. Scope new tokens to editor controls, with explicit boundaries for mounted dialogs. Keep presentation surfaces, thumbnails, rendered components, Theme Studio samples and print output independent. Avoid broad selectors that target every button inside the app root.

| Area | Proposed starting values |
| --- | --- |
| Spacing | 4, 8, 12, 16, 24 and 32 px |
| Controls | 32 px compact, 36 px standard, 40 px prominent |
| Typography | 14 px primary controls, 13 px supporting text, 12 px metadata |
| Borders | 1 px neutral separators, stronger edges for selected and important controls |
| Interaction | Default, hover, pressed, selected, focus-visible, disabled, busy and error |

Use one clear heading and one primary action per standard dialog. Reuse the existing header, scrollable content and footer patterns. Keep workspace-specific layouts in the large editors. Use sentence case and visible labels for primary commands. Tooltips appear on keyboard focus and hover, dismiss with Escape, stay within the viewport, and display only implemented shortcuts. Provide accessible names independent of tooltips.

**Exit check** — Normal text meets 4.5:1 contrast and essential control boundaries and focus indicators meet 3:1 against adjacent surfaces. Check default, light, dark and custom deck themes, forced colors and reduced motion. A theme change cannot make editor controls unreadable. Compare slide and export output with the baseline.

## 3. Consolidate navigation before regrouping the sidebar

In `src/studio/runtime.js`, replace the parallel general and dynamically created Text switching paths with a single panel activation function. Route rail clicks, shortcuts, internal links and inspector requests through it. Preserve existing panel IDs, data attributes and lazy initialization wherever possible. Preserve one live instance of each tool.

| Desktop destination | Visible choices | Existing panel keys |
| --- | --- | --- |
| Insert | Text, Shapes, Media, Flowchart | `text`, `elements`, `media`, `flowchart` |
| Components | Interactive components, My components | `blocks`, `components` |
| Data | Charts, Graphs | `charts`, `graphs` |
| Design | Theme presets and Open Theme Studio | `theme` |
| Slides | Blank slide and layouts | `templates` |
| Layers | Stacking order and selection | `layers` |
| Variables | Deck variables and bindings | `vars` |
| Help, pinned utility | Manual and keyboard shortcuts | `help` |

Flowchart creates shapes and connectors. Keep it with Insert. Describe Charts as comparing values and Graphs as plotting points or functions. Use short examples to distinguish interactive components from saved components.

- Show the selected destination and section. Single-panel groups open directly. Multi-panel groups show their sections immediately, with the last section remembered in memory for the session.
- Provide Text as the first Insert section. Preserve search text, scroll position, component library actions and the existing My components stay-open behavior. Do not persist editor navigation in deck JSON or undo history.
- Retain refresh behavior for Layers, Variables and Media. Check the special Text initialization, insertion auto-collapse and direct links from other tools.
- Keep keyboard focus on a visible control after closing or switching panels. Use labeled buttons and appropriate expanded or selected states.

**Exit check** — Each original panel is reachable in at most two navigation actions before choosing content. Test all 13 destinations, including Help, using real keyboard and pointer paths. One click inserts one element and produces one undo step.

## 4. Simplify the header, formatting row and canvas controls

- **Header** — Keep File, editable title, local save state, undo, redo, Decks, Tools, Preview and Present. Let the title shrink and move lower-priority actions into a labeled overflow menu before any control is clipped. Preserve focus and an accessible full title.
- **Save feedback** — Separate status from Download backup. Use Saving, Saved locally, Unsaved changes or Save failed only when the storage state supports that message. Keep backup and recovery actions visible during a failure. Preserve the existing backup format and storage behavior.
- **Formatting row** — With no selection show slide title, background and relevant slide options. With a selection show relevant formatting. Keep advanced properties in the inspector. Preserve live inputs and text ranges when `fitContextBar` responds to resizing.
- **Canvas controls** — Group slide navigation, Overview and Check slides together. Keep Pan, zoom and Fit together. Put thumbnail collapse and Add slide near the filmstrip. Preserve drag reorder, notes, timer and presenter tools.

Use the available container width and actual control measurements. Prioritize the active field, unsaved warning and Present. When a menu is open, Escape returns focus to its trigger without clearing selection. Reuse Iteration 1 keyboard isolation and modal handling.

**Exit check** — No overlapping or unreachable commands at the desktop test widths, including long titles, storage failures, expanded panels and repeated resizing. Preview and Present remain distinct and operable.

## 5. Rework selection actions and language

Use the existing action handlers and permissions in `runtime.js`. Keep the selection toolbar compact and position it within the visible workspace. Flip above or below the selection as space allows. Use overflow for secondary commands. Prevent the toolbar from covering resize handles or an active text caret.

| Selection | First actions | Additional requirements |
| --- | --- | --- |
| Text | Edit text, Duplicate, Arrange, Lock, Delete, More | Preserve double-click editing and text selection |
| Shape or connector | Edit shape or connector, Duplicate, Arrange, Lock, Delete, More | Preserve endpoints and styling |
| Interactive component | Customize, Test or Stop testing, Duplicate, More | Keep lock, arrange and delete reachable |
| Multiple elements | Align, Arrange, Group or Ungroup, More | Preserve distribution and eligible batch operations |
| Locked item | Unlock and allowed actions | Respect existing mutation restrictions |

Expose Save as component and Export component in More for eligible selections. Preserve disabled and unsupported explanations. Update tests to open More before using moved actions. Restore focus to a visible trigger when the export dialog closes. Keep existing My components export entry points.

Use **Duplicate** for Clone, **Delete** for Del, **Background** for Slide BG, **Variables** for Vars, **My components** for My Blocks, and **Check slides** for Check. Review help text, hints, accessible names and menu labels together. Preserve filenames, serialization keys, imported user content and public APIs.

**Exit check** — Every supported command works via pointer and keyboard, including edge selections, rotated elements, multiple selections, locked content and undo or redo. Hidden controls never enter the tab order.

## 6. Improve workspace sizing and high-zoom behavior

Keep manual collapse choices separate from temporary auto-collapse. Restore a temporarily hidden panel when space returns unless the user changed the layout. Preserve the active tool, selection, explicit zoom and pan. Recompute Fit after the layout settles. Reuse existing observers, batch measurements, and disconnect observers on disposal.

Add a keyboard-accessible way to hide and restore the filmstrip. Keep slide navigation available when it is hidden. At the existing 960 CSS px drawer boundary, reproduce the Iteration 1 case by resizing a desktop with the sidebar open. When the layout transitions into overlay mode, provide an unobstructed collapse or dismiss control and a predictable path back to Overview. Keep the established compact layout.

**Exit check** — At matched Fit settings, the slide is at least as large as the baseline at 1280×720 and 1366×768. Collapsing panels increases or preserves the fitted slide area. At 100%, 125%, 150% and 200% zoom, a keyboard user can reach the active controls, dismiss overlays and open Overview. Record actual browser zoom separately from viewport emulation.

## 7. Verify, document and hand off

| Suite | Required checks |
| --- | --- |
| Unit | Navigation mapping, overflow priority, action availability, collapse and restoration logic |
| Navigation | All original panels, search, direct opens, repeated switching, insertion and one-step undo |
| Editing | Text caret, selection, inspector, zoom, pan, filmstrip, shortcuts, save failure and recovery |
| Accessibility | Tab and Shift+Tab, Escape, visible focus, accessible names, contrast, forced colors and reduced motion |
| Visual | Matched desktop views, long titles, overflow, selected items at each edge, no clipping or accidental slide restyling |
| Compatibility | Existing deck imports, editable and playable HTML, component exports, strict CSP, offline use and compact-layout smoke tests |
| Performance | Bundle delta, startup, repeated panel switches, observer cleanup and a large deck with at least 100 slides |

Add focused cases to `tests/e2e/` and register new unit files in the explicit `package.json` test list. Use real user paths when selectors move. Preserve existing assertions about exports, storage and keyboard behavior. Run focused checks after each stage and finish with `npm run verify`. Build regenerates the standalone template. Review the generated diff and any CSP changes.

Record measured results, screenshots reviewed, outstanding issues and any unavailable manual checks in `docs/iteration-2.md` and `PROGRESS.md`. Keep each stage independently reviewable. Publish only when requested.

**Done** — A user can create a slide, insert and style a heading, add a chart, customize and test an interactive component, reopen a saved component, export it, inspect layers, apply a theme, present and return to editing. No feature disappears, editor layout changes never dirty the deck, and the production verification pipeline passes.
