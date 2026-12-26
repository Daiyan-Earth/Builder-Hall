# Desktop iteration 2

The [implementation plan](iteration-2-plan.md) covers the editor above 1050 CSS pixels. The compact layout retains the original tabs. The editor uses one set of panels in both layouts.

## Finding a tool

| Desktop location | Existing panel keys | Purpose |
| --- | --- | --- |
| Insert | `text`, `elements`, `media`, `flowchart` | Add text, shapes, pictures and flowcharts |
| Components | `blocks`, `components` | Choose a built-in activity or build and reuse a component |
| Data | `charts`, `graphs` | Compare categories or plot values and functions |
| Design | `theme` | Choose a preset or open Theme Studio |
| Slides | `templates` | Insert a layout or blank slide |
| Layers | `layers` | Inspect selections and stacking |
| Variables | `vars` | Edit variables and bindings |
| Help | `help` | Search the manual and open keyboard shortcuts |

- The live panels keep their input values. A map remembers the last section and scroll position for each tool during the session. Section changes use the original button handlers so Media, Layers and Variables still refresh. Adding an item closes the drawer except when reusing a saved component.
- File, the title, local save status and undo history are together. Download backup is a separate action. A failed save takes precedence over queued work. Editable HTML lacks the Decks button, so both header layouts anchor the backup action to Tools.
- Slide settings appear when the selection is empty. Common type controls sit in the formatting row. Text options opens the other formatting tools. More holds the trailing groups that do not fit. Resizing preserves the active control and text range.
- Edit text, Edit shape, Edit connector, Customize and Test follow the selection. Arrange provides stacking commands. More contains eligible reuse and export commands. Component locking and deletion also live in More. Escape returns focus to the relevant trigger. Existing editing, grouping, layer and clipboard shortcuts still work.
- The sidebar makes room for Properties below 1400 px and closes on entering the 960 px overlay layout. Automatic closures reverse when space returns. Manual collapse stays in effect. Hide thumbnails keeps slide navigation, Overview and Check slides available. Pan, zoom and Fit share a separate group.
- Desktop controls use warm neutral surfaces and a darker orange for primary actions. Editor styles are scoped away from the authored slide. The selection toolbar uses workspace pixels outside the scaled slide. Layout state stays out of deck JSON and undo history.

## Measurements

Production builds used the same local Chromium installation and demo deck. Baseline commit `621e713` passed 159 unit and 88 browser tests. Values below are rounded Fit rectangles in CSS pixels with the filmstrip visible. Each cell gives the baseline followed by iteration 2. The first two columns use slide 1. The inspector columns use the quiz on slide 3.

| Viewport | Both closed | Left only | Inspector only | Both open |
| --- | --- | --- | --- | --- |
| 1280×720 | 818×460 → 841×473 | 818×460 → 841×473 | 818×460 → 841×473 | 663×373 → 667×375 |
| 1366×768 | 903×508 → 926×521 | 903×508 → 926×521 | 903×508 → 926×521 | 749×421 → 753×424 |
| 1440×900 | 1138×640 → 1161×653 | 1111×625 → 1115×627 | 1055×593 → 1035×582 | 823×463 → 827×465 |
| 1920×1080 | 1458×820 → 1481×833 | 1458×820 → 1481×833 | 1458×820 → 1481×833 | 1303×733 → 1247×701 |
| 2560×1440 | 2098×1180 → 2121×1193 | 2098×1180 → 2121×1193 | 2098×1180 → 2121×1193 | 1943×1093 → 1887×1061 |

The wider rail and large-screen drawer trade some width for readable labels. With both panels open at 1920 and 2560 the slide is 56 px narrower. With only the inspector open at 1440 it is 20 px narrower. Closing either panel preserves or increases slide area. Temporary screenshots covered all five resolutions, open and closed panels, selected text, the quiz inspector, both More menus, inline editing, Insert, Data and the 1051 and 960 px boundaries.

| Production output | Baseline | Iteration 2 |
| --- | ---: | ---: |
| Entry JavaScript, kB | 919.24 | 932.07 |
| Entry JavaScript, gzip kB | 275.15 | 279.90 |
| Standalone template, KB reported by build | 1777.5 | 1805.3 |

Three fresh-page smoke runs per build measured median navigation to a visible demo element (628 → 650 ms), import of a JSON deck with 120 empty slides through creation of the last thumbnail (160 → 181 ms), and 40 switches between Design, Slides, Layers and Help with layout reads (148 → 220 ms). These shared-machine timings include browser automation overhead and varied between runs. Profile panel switching with content-heavy decks in the performance pass. After garbage collection, three checkpoints during repeated Insert, Data and Components switches each showed 7,698 DOM nodes and 1,063 listeners.

## Verification and limits

The final `npm run verify` passed TypeScript, production build, 165 unit tests, CSP verification and 99 Chromium tests. The standalone template passed 28 parity and 12 security checks.

- Unit coverage includes navigation, save priority, panel transitions, overflow, selection eligibility and placement. Browser coverage includes all 13 panels, insertion, styling, chart creation, grouping, lock, duplicate, deletion, component testing, keyboard focus, forced colors, resizing, Pan, zoom, thumbnail visibility and undo. Existing tests follow the visible paths to backup, reusable components and exports.
- Chromium viewport and device-scale emulation covered 100%, 125%, 150% and 200% equivalents on a 1920×1080 screen. Overview opened by keyboard and returned focus at every step. The drawer collapsed at 960×540 and returned at 1920×1080.
- Computed foreground and background samples on eight controls across the default, Dim Room and Projector presets gave at least 5.78 to 1 contrast. Custom theme isolation and offline HTML have separate browser tests. Full contrast and assistive technology audits, physical browser zoom, Firefox and Safari remain unverified.
- The build still reports the existing runtime fonts.css reference and large chunk warning. The entry bundle grew by 4.75 kB gzip. The generated HTML is rebuilt by the standard build and checked for CSP and template parity.
- Theme Studio internals, onboarding, Component Builder and export dialog redesign remain separate work. Mobile redesign stays deferred.
