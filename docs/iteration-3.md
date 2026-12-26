# Desktop UI iteration 3

The [implementation plan](iteration-3-plan.md) covers the first desktop session, Theme Studio, Component Builder and export. The comparison build was `e05e449` on main. Both builds used the same local Chromium and production Vite preview.

## What changed

- A new desktop library offers **Start blank**, **Explore the example** and **Open a file** in the drawer. The starter deck remains available. Dismissal is a browser preference and the library restore result determines eligibility. Returning users, deep links, seeded editors and failed restores skip the card. The optional Help checklist focuses controls without adding content.
- In **Design → Theme Studio**, choose a palette or generate one from a starting color. Simple mode retains six color roles, and Advanced retains individual controls. In Customize, select a linked region to find its settings. Focus a color control to highlight linked regions. For overlapping glows, use the layer chooser. Preview proposed contrast corrections before applying them. Open **Preview options** for grid, animation and playback controls.
- **Save to My themes** stores a reusable copy. **Apply to deck** changes the presentation. Separate header messages show which destination matches the draft. Saving after applying preserves the applied status even when the library assigns a new ID. Existing conflict checks still govern library writes.
- In **Components → My components**, open the builder and choose a starter or add parts. Fold the side panels for more room. Dimensions, snap and zoom sit with the canvas. The inspector summarizes actions. During Preview, authoring controls are unavailable and interactions use a separate runtime. **Return to editing** restores the edit view.
- Closing a changed component asks whether to keep editing, discard or save. A template can replace existing parts or variables only after confirmation. Undo restores the previous model. When validation or storage fails, the draft stays open for correction or retry. A successful save reveals the item in My components if that panel is open. Insert and export remain separate actions.
- **File** groups deck commands, backups and sharing. A JSON backup reopens in the editor. Playable HTML includes speaker notes, while Present only omits them. Editable HTML includes editing tools. The separate desktop Download backup action remains available.
- Export a component from its library entry or from **More** on a selected component. Compare Standalone, Portable and experimental Canva HTML. Check compatibility and warnings, expand file or preview settings if needed, then confirm the filename and size before downloading. Changing target clears the previous file. The preview scales to its available area while preserving its configured viewport. Closing releases the preview and reuses the dialog footer.

## Regression checks

The baseline passed `npm run verify` with 165 unit and 99 Chromium tests. Four new cases failed on that revision. Closing an edited component lost the draft, Blank could replace populated content without confirmation, theme destinations lacked independent feedback, and changing export target briefly retained the previous filename.

The new tests cover both theme save orders, linked color controls, nested Escape handling, canceling replacement, variable-only drafts, a failed storage write and retry, and undo back to the opening state. The Score Counter journey changes a label and increment, tests it, saves, reloads, inserts and opens library export. Other scenarios cover new and returning visits, canceled import, Help, File across breakpoints, stale export metadata and preview bounds. Existing export tests open the new disclosures through their visible summaries.

## Production layout

The table gives measured preview bounds in CSS pixels, rounded to the nearest pixel. The Theme Studio sample kept its 16∶9 proportions at all sizes. Builder used the 680×360 Score Counter with both panels open. Export used the demo quiz. The original export frame could extend beyond its stage, and Download was below the fold on laptops.

| Viewport | Theme, both builds | Builder before → after | Export frame before → after |
| --- | --- | --- | --- |
| 1280×720 | 662×372 | 648×343 → 648×343 | 578×458 → 501×397 |
| 1366×768 | 748×421 | 648×343 → 730×386 | 578×458 → 557×442 |
| 1440×900 | 822×462 | 648×343 → 804×426 | 578×458 → 580×460 |
| 1920×1080 | 894×503 | 648×343 → 910×482 | 578×458 → 580×460 |
| 2560×1440 | 894×503 | 648×343 → 910×482 | 578×458 → 580×460 |

Reviewed screenshots of all three workspaces at these sizes, plus the first-use card, File with a long deck name and a compact Theme Studio. The export preview fits by scaling down on smaller screens. Scroll within the controls column to see the full breakdown. At 960×540, the editor uses its existing compact drawer. The export footer and preview bounds have a regression check at that size.

Chromium device metrics simulated 100%, 125%, 150% and 200% of a 1920×1080 screen. The smoke checks exercised primary controls, a long theme name, reduced motion and forced colors. At 200%, the first pass found the export footer below the fold. The revised two-column layout extends to 900 CSS pixels. Compact navigation still uses its original breakpoint.

Sampled contrast ratios from the CSS colors were 6.37∶1 for Start blank, 6.09∶1 for the primary Builder and export actions, 7.02∶1 for the theme destination text, 5.37∶1 for the theme apply action, 5.17∶1 for the blue color-role outline on white, and 4.01∶1 for the dimension field border on the light panel. Authored slide colors vary by design.

## Load and size

Single first-open samples in milliseconds include automated clicks, lazy loading and waiting for a visible surface. They vary with server load. The export sample stops when the iframe appears and does not measure download readiness.

| Surface | Baseline | Iteration 3 |
| --- | ---: | ---: |
| Theme Studio | 409 | 307 |
| Builder | 214 | 151 |
| Component export | 1515 | 828 |

After warm-up, five open/close cycles in each workspace showed stable live element and listener counts in Chromium. A development pass retained a detached footer per export. Reusing the footer and clearing preview content kept the samples after exports 1, 3 and 5 at four documents, 6,421 DOM nodes and 951 listeners after forced garbage collection. This is a short diagnostic on a demo deck.

| Asset | Baseline kB gzip | Iteration 3 kB gzip |
| --- | ---: | ---: |
| Entry JavaScript | 279.90 | 281.42 |
| CSS | 34.90 | 36.58 |
| Builder | 21.09 | 22.48 |
| Theme Studio | 36.36 | 37.16 |
| Export tools | 21.17 | 21.28 |
| Export dialog | 4.30 | 4.27 |

The entry grew by 1.52 kB gzip. The standalone generator reported 1,826.4 KB, up from 1,805.3 KB. The Vite warnings for runtime resolution of `fonts.css` and the large entry chunk remain. Bundle work and profiling with large media decks remain for iteration 4.

## Integrated workflow

A separate production Chromium smoke run started blank from the welcome card, added a heading, generated a dark theme from a green starting color, saved and applied it, and created a Score Counter with a long name. The test clicked the increment in Preview, returned to editing, saved, inserted the component and entered presentation mode. It then downloaded Standalone, Portable and Canva HTML from My components.

All three downloads had the displayed filenames and rounded sizes (1.38 MB each). Each opened in a fresh offline Chromium context and incremented from 2 / 5 to 3 / 5. This checks the generated HTML only. Import into Canva itself remains unverified.

## Verification and limits

The final `npm run verify` passed TypeScript, production build, 171 unit tests, CSP checks for the application and standalone template, and 115 Chromium tests. The build regenerated the standalone template with 28/28 parity and 12/12 security checks. Six unit tests and sixteen browser scenarios were added. One 1024 px startup assertion timed out in an earlier run. It passed in isolation and in the final full run with the existing timeout. The final emulated zoom pass kept the primary actions and the quiz preview within the viewport at all four settings.

Physical browser zoom, Safari, Firefox, physical touch devices, screen readers and human usability sessions remain unverified. Compact layouts received regression checks only. The color samples and keyboard journeys cover specific controls and do not establish accessibility conformance.
