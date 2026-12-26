# Builder Hall · Iteration 3 implementation plan

**Desktop onboarding, Theme Studio, Component Builder and export**

Proposed · Baseline `e05e449` · Recommended effort **High**

## Outcome

A new user can start a presentation, give it a consistent look, create a working quiz or counter, and download the right file. At each step the interface explains what will change, where the work will be saved, and how to return without losing it.

The [Iteration 2 report](iteration-2.md) records 165 unit tests, 99 Chromium tests and a 279.90 kB compressed entry bundle. Use these as comparison points. Keep the seven desktop destinations and Help, the existing compact navigation and the [shared dialog stack](modal-architecture.md).

**Scope** covers the first desktop session and the three workspaces that open from the editor. Mobile and tablet redesign stay deferred. Iteration 4 owns the broad accessibility audit, cross-browser certification, bundle optimization and large-deck profiling. Test changed surfaces for regressions during this iteration.

## Implementation order

| Stage | Priority | Deliverable | Exit check |
| --- | --- | --- | --- |
| 0 | P0 | Baseline and regression cases | Reproduce risky transitions and capture existing output |
| 1 | P0 | Draft protection and clear save states | Closing, replacing or failing to save cannot silently lose edits |
| 2 | P1 | Guided Theme Studio | A user can change an accent and a background glow, preview and apply once |
| 3 | P1 | Component Builder and My components | Create, test, save, find, insert and edit a reusable counter |
| 4 | P1 | Component export and File menu | Choose the intended output and understand any limitation before downloading |
| 5 | P1 | First-use guidance and Help | A new user can reach the finished workflows without blocking returning users |
| 6 | P0 | Integrated verification and handoff | All release checks pass and results are documented |

Implement the workspaces before writing the walkthrough so its labels and links match the final controls. Keep each stage independently reviewable.

## 0. Establish the baseline

- Run `npm run verify` from the starting revision. Capture the production editor at 1280×720, 1366×768, 1440×900, 1920×1080 and 2560×1440. Include long names, a blank deck, the demo quiz, a custom theme, a populated component and a blocked export.
- Record visible preview rectangles, clipping, first-open times, initial JavaScript and lazy chunk sizes. Capture the existing desktop and compact header paths in editable HTML, where Decks is absent.
- Add regression cases before changing behavior. Cover Builder close after editing, Blank replacing a populated canvas, an unsaved theme versus a saved-but-unapplied theme, and a target switch while export is building. Record which cases fail at baseline.
- Inventory current IDs, keyboard shortcuts, help links and programmatic openers. Keep the model, persistence formats, public component APIs and target IDs stable. Reuse the existing feature loaders.

## 1. Protect drafts and clarify save states

### Component Builder

`src/studio/mountBuilder.js` currently routes Close and backdrop clicks directly to teardown. Escape can also reach teardown after deselection. The template replacement check exempts Blank.

- Capture an immutable opening snapshot after model normalization. Compare author edits to that snapshot, including name, dimensions, parts, positions, groups, variables and actions. Flush pending text and numeric inputs before comparison. Zoom, selection, guides and preview runtime values do not mark the draft dirty. Undo to the opening state clears the warning.
- Route user exits through one close request. Preserve the existing Escape order for nested dialogs and selection. For a changed draft, offer **Keep editing**, **Discard changes** and **Save component**. Default focus to Keep editing. Keep teardown separate for successful saves, explicit discard and runtime disposal.
- Protect every replacement that would overwrite work, including Blank and drafts containing variables but no parts. Cancel leaves the model unchanged. A confirmed replacement creates one undo entry.
- Reuse existing validation, install and update paths. On failure keep the draft, report the reason beside the relevant field or in an accessible status region, and allow retry. Never publish a library entry or close the workspace on failed persistence.

### Theme Studio

`src/studio/themeStudioUI.js` already compares the draft with saved and applied snapshots. Replace the ambiguous dot as the only persistent indicator with short, independent descriptions derived from those comparisons and the actual saved record.

| User action | Visible result | Deck history |
| --- | --- | --- |
| Edit the draft | Changes pending, with the affected destination identified | Unchanged |
| Save to My themes | Confirm library save and indicate whether the deck still differs | Unchanged |
| Apply to presentation | Confirm the deck change and indicate whether the library copy differs | One undo step for a changed theme |
| Save fails or another tab changes the record | Explain the conflict, retain the draft and offer the existing recovery path | Unchanged by the save |

Distinguish an opening theme without a library record from a saved one. Keep the existing meaningful close prompt when work would be lost. Test save-only, apply-only, both orders, undo, rename, duplicate, deletion, storage failure and divergent saved versions. Never label an applied theme as a successful disk save.

## 2. Make Theme Studio easier to learn

**Entry** — Design → Open Theme Studio.

**Primary files** — `themeStudioUI.js`, `theme-studio/panels/renderPanels.ts`, `theme-studio/core/themeCompatibility.ts` and scoped styles in `src/index.css`.

- Keep the current Simple and Advanced modes. Start first-time users in Simple with two clearly visible choices, **Choose a palette** and **Generate from one color**. Group style and light/dark options with Generate. Place shuffle, reset and saved palettes in secondary controls. Keep locks, manual overrides and advanced role editing available.
- Preserve the six Simple controls. Use the existing role mapping to show what each affects. An accent changes buttons and highlights, while Decorations affects linked artwork. If an object uses a fixed color or locked role, explain why it stayed the same. Avoid showing two indistinguishable “Primary color” fields by labeling the generator input **Starting color**.
- Make preview selection work in both directions. In Customize, selecting a supported region reveals its matching control. Focusing a control highlights affected regions with a label and outline. For overlapping glows expose the existing layer chooser, the chosen layer name, color and opacity. Never guess a role for unsupported content. Keep Interact available for testing widgets.
- Keep **My slides** and **Sample slides** visible. Group Original, Edited and Compare together. Put grid, animation and playback settings under preview options. Retain navigation, expanded preview, reduced motion and the true slide aspect ratio. Show a clear fallback if the current slide cannot be previewed.
- Keep the readability result near the palette. Separate verified issues from items needing manual review. Show the affected text and background, preview the suggested correction and apply only on request. Respect protected roles and make a correction undoable.

**Acceptance** — Starting from a light and a dark theme, change the call-to-action color and one glow independently. Compare on a real slide, interact with its quiz, then discard. The deck, quiz state, slide position and deck history must match the opening state. Repeat and apply, then undo once. Verify legacy themes and JSON round trips.

## 3. Streamline Component Builder

**Entry** — Components → My components → Create a component, or selection → More → Save as component.

**Primary files** — `mountBuilder.js`, `mountMyBlocks.js`, `visualBuilder.ts` and the relevant inspector styles.

- Keep the current templates and blank canvas. Make the empty state show a small set of useful starters, an explicit blank path and a way to browse all templates. Describe each template by what the audience can do.
- Keep name, undo/redo, Preview, Save and Close visible. Group dimensions, snap and zoom with the canvas. Show Group and Ungroup when relevant. Prioritize canvas space at laptop widths and allow side panels to collapse without losing selection or input focus.
- Organize the inspector around Content, Appearance and Actions. Show only relevant fields. Give actions readable summaries such as “When clicked, add 1 to score.” Keep advanced variables, conditions, layer order, exact sizes and keyboard controls reachable.
- Clearly distinguish editing from testing. Give Preview a visible **Return to editing** action. Keep test state isolated. Preserve the draft, selection, zoom and scroll on return.
- Explain whether Save creates a new library component or updates an existing definition. After success, make the saved item easy to locate in My components and expose Insert and Export. Preserve existing component identities, versioning, duplicate handling and deck-local definitions. Saving alone must never insert an extra slide or instance.

**Acceptance** — Build a Score Counter from a template, change a label and action, test it, save, reload, insert and export it. Repeat with a blank component and a converted slide selection. Check failed saves, nested confirmations, undo/redo and an existing component referenced by another deck.

## 4. Organize export around the intended use

**Entry** — Selection → More → Export component, or Export from My components.

**Primary files** — `createExportDialog.js`, `exportTargets.ts`, `exportPreview.ts`, `runtime.js` and existing File markup.

| Choice | Explain before download |
| --- | --- |
| Standalone HTML | Open in a browser. Show whether any assets need internet access. |
| Portable component | Embed at the component's intrinsic size in a compatible HTML host. |
| Canva HTML import | Experimental full-page Code content. Explain the limits on placement, resizing and editing. |

- Keep Standalone as the default. Place destination choices first, the interactive preview beside them, and a persistent footer with filename, measured size and Download. Use one compatibility summary. Put detailed asset counts, byte breakdown, dimensions, backdrop and target-specific settings behind labeled disclosures. Keep blocking errors and relevant warnings visible.
- Distinguish building, ready, warning, blocked and failed states. Clear stale filename, size and download state when the target changes. Only the latest valid build may download. A failed preview can retry independently of a valid file. Preserve the [preview security model](export-preview-security.md), sandbox, CSP and offline behavior.
- In File, group backup and restore separately from sharing a playable deck, editable deck, current slide or print output. Explain what recipients can edit and what data is included. Keep the existing backup fallback for oversized decks. Preserve the separate desktop Download backup action.

**Acceptance** — Exercise all three targets from both entry points, including a long filename, external asset, blocked component, rapid switching and preview timeout. Compare displayed and downloaded byte counts. Open playable and editable HTML offline. Confirm focus returns to a visible trigger and old builds cannot download after switching.

## 5. Guide the first desktop session

**Primary files** — `runtime.js`, `deckLibrary.ts`, `deckLibraryUI.js`, `ui/desktopEditor.js` and the Help content.

- Use a dismissible, non-blocking welcome card on a genuine first desktop visit. Offer **Start blank**, **Explore the example** and **Open a file**. Preserve the starter deck and existing creation and import transactions. Canceling a file chooser leaves the current deck untouched.
- Determine whether the visit is new during library restoration, before the initial autosave. A missing preference alone cannot identify a new user. Skip automatic guidance for existing or recovered libraries, saved legacy decks, deep links, unreadable storage, seeded editable HTML, players and standalone components.
- Offer a short optional checklist in Help. Link to adding a heading, trying an interactive component, changing the design and presenting. Use the same navigation handlers and visible labels as the desktop editor. Let users dismiss or reopen it at any time. Opening a hint cannot insert content or change deck history.
- Store dismissal as a local UI preference outside deck data. Handle blocked storage without interrupting startup. Update the manual and shortcut labels for all changed workflows, including the distinction between local saves and downloadable backups.

**Acceptance** — Check a fresh profile, returning profile, canceled import, restored deck, direct slide link, unavailable storage and offline editable file. Verify no welcome UI appears on slides, thumbnails, printed output or exported players.

## 6. Verification and release criteria

- Add focused unit tests for draft equality, close decisions, saved/applied messaging, first-visit eligibility and export state transitions. Register new files in the explicit `package.json` test list.
- Add Playwright journeys for the acceptance checks above. Retain existing assertions and use real controls whenever a path moves. Exercise keyboard-only navigation, Escape ordering, focus return, long labels, forced colors, reduced motion and compact-width smoke tests.
- At every baseline desktop size, keep primary actions visible, guard against clipped controls and verify preview aspect ratios. Check 100%, 125%, 150% and 200% equivalents and distinguish emulation from real browser zoom. Target 4.5 to 1 text contrast and 3 to 1 for essential boundaries and focus indicators.
- Run focused tests after each stage and finish with `npm run verify`. Rebuild the standalone template through the existing build. Review generated changes and CSP checks. Measure entry and lazy bundle changes, workspace opening times and repeated open/close behavior against stage 0.
- Record results, screenshots reviewed, trade-offs and unavailable manual checks in `docs/iteration-3.md` and `PROGRESS.md`. Keep the implementation local until publication is requested.

**Done** — A first-time desktop user can start blank, style a slide, build and test a counter, reopen it from the library, present and download a working file. A returning user can resume their deck without interruption. No tested exit path silently discards work, and the complete verification pipeline passes.
