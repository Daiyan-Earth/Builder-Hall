# Builder Hall — Release 5
## Theme Studio redesign and intelligent theme customization

**Implementation plan · Proposed release**

Make Theme Studio easy enough for a beginner to create a coordinated presentation in under 30 seconds while preserving precise control for experienced designers. Keep the existing theme engine, offline functionality and presentation formats.

> Users choose what they want to change. Builder Hall figures out which related colors and styles should change with it.

## 1. Product vision

| User | Shortest useful path |
| --- | --- |
| Beginner | Choose a style, change one color and apply the theme. |
| Regular user | Select a heading, background or decoration in the preview and adjust it visually. |
| Professional designer | Edit individual color roles, typography, geometry, motion and accessibility settings. |

Prioritize three capabilities across the release.

1. **Click to customize.** Let people select what they see, including a background glow.
2. **Generate a coordinated palette from one color.** Protect readability and preserve deliberate choices.
3. **Default to Simple mode.** Keep the full set of controls available in Advanced mode.

Keep the experience local, responsive and predictable. No external AI services, API keys or online font providers are required.

## 2. Proposed interface

Keep the three-panel desktop layout. Give the slide preview the largest share of the window.

~~~text
Theme Studio   Matcha Paper ▾     Undo  Redo   Preview   Save   Apply Theme   ⋯   ×
───────────────────────────────────────────────────────────────────────────────────
Styles          │    [ My Slides ]   [ Sample Slides ]     │ Colors
Colors          │                                          │ [ Simple ] Advanced
Fonts           │    ┌────────────────────────────────┐    │
Background      │    │                                │    │ Color palette
Decorations     │    │   Create something             │    │ ■  ■  ■  ■  ■  ■
Shapes & Cards  │    │   extraordinary.               │    │ Generate    Browse
Animation       │    │                                │    │
                │    │   Select an element to edit    │    │ Background       ■
                │    │   [ Get Started ]              │    │ Main text        ■
                │    └────────────────────────────────┘    │ Secondary text   ■
                │                                          │ Primary color    ■
My Themes       │             ←  Slide 3 of 12  →           │ Cards & panels   ■
                │         [ Customize ]  Interact          │ Decorations      ■
                │                                          │
                │   Draft changes stay here until applied. │ ✓ Text is readable
~~~

The toolbar manages the theme, the left sidebar chooses a design category, and the right inspector shows controls relevant to the current selection. The preview footer communicates the active slide and whether edits have reached the presentation.

## 3. Phase 1 — Audit and compatibility planning

**P0 · Low risk**

Follow a theme from preset selection through editing, saving, reloading, application and offline export.

| Area | Files to inspect |
| --- | --- |
| Theme data, resolution and UI | `src/studio/theme.ts`, `src/studio/themeStudio.ts`, `src/studio/themeStudioUI.js` |
| Mounting, editor state and history | `src/studio/engine.ts`, `src/studio/runtime.js`, `src/studio/history.ts` |
| Components and graphics | `src/studio/visualBuilder.ts`, `src/studio/createVisualRenderer.js`, `src/studio/patterns.ts` |
| Layout | `src/studio/markup.ts`, `src/index.css` |
| Offline packaging | `src/studio/exportStandalone.ts`, `scripts/sync-export-template.mjs` |
| Regression coverage | Existing theme, export, storage and Playwright tests |

- Trace all 16 semantic colors to their consumers, including backgrounds, interactive states and charts.
- Record which text, shapes and decorations inherit theme values and which have fixed overrides.
- Determine whether the green effect in the Matcha Paper example comes from a gradient, a decoration layer or several overlapping effects.
- Document typography inheritance, theme validation, serialization, legacy imports and undo behavior.
- Capture representative desktop and mobile screenshots. Measure opening time, preview updates, bundle sizes and requests.
- Save fixtures for light, dark, legacy, imported and heavily customized themes.

**Exit criteria.** Produce a dependency map, color-to-element table, compatibility matrix and regression baseline. Every editable property should have an identified owner and a preservation strategy.

## 4. Phase 2 — Theme Studio architecture

**P0 · Medium risk**

Keep the existing theme resolver authoritative. Extract responsibilities incrementally from the roughly 96 KB Theme Studio UI module. Use the following layout as a guide and combine small files where a separate abstraction adds little value.

~~~text
src/studio/
├── theme.ts
├── themeStudio.ts
├── themeStudioUI.js
└── theme-studio/
    ├── core/
    │   ├── themeDraft.ts
    │   ├── themeHistory.ts
    │   ├── themeCompatibility.ts
    │   └── themeSelectors.ts
    ├── colors/
    │   ├── simpleColors.ts
    │   ├── paletteGenerator.ts
    │   ├── palettePresets.ts
    │   ├── colorRelationships.ts
    │   └── contrastGuard.ts
    ├── preview/
    │   ├── previewController.ts
    │   ├── previewSelection.ts
    │   ├── previewBindings.ts
    │   └── slidePreview.ts
    ├── panels/
    │   ├── stylesPanel.ts
    │   ├── colorsPanel.ts
    │   ├── fontsPanel.ts
    │   ├── backgroundPanel.ts
    │   ├── decorationsPanel.ts
    │   ├── shapesPanel.ts
    │   └── animationPanel.ts
    └── ui/
        ├── themeToolbar.ts
        ├── themeNavigation.ts
        ├── colorPicker.ts
        └── themeStudio.css
~~~

### State ownership

| Owner | Responsibilities |
| --- | --- |
| Theme engine | Resolve semantic values, validate input and serialize compatible themes |
| Studio draft | Opening snapshot, edited values, palette source, overrides, locks and draft history |
| Studio UI | Mode, category, selection, preview slide and interaction state |
| Preview | Isolated slide snapshot, temporary component state, timers and disposal |
| Presentation editor | Live deck, persistence and one undoable theme application |

A user edit updates the draft, resolves affected values, runs validation and refreshes the affected preview elements. Commit one history entry when the gesture finishes. Save writes the theme library. Apply updates the presentation.

Reuse existing contrast, history, rendering and lifecycle utilities. Keep palette calculations independent of browser DOM state. Preserve lazy loading, avoid circular imports and introduce no unnecessary dependencies.

**Exit criteria.** Opening, editing and closing a draft leaves the live deck unchanged. Reopening the studio produces one working instance with no duplicate listeners.

## 5. Phase 3 — Simple and Advanced modes

**P0 · Medium risk**

### Simple mode

Show six controls. Verify the proposed relationships against the audit before wiring them into the resolver.

| Control | User intent | Proposed relationship |
| --- | --- | --- |
| Background | Change the main slide color | Edit `surface`. Coordinate the outer `background` only when linked. |
| Main text | Change titles and primary text | Edit `ink`. |
| Secondary text | Change descriptions and captions | Edit `muted`. |
| Primary color | Change buttons and highlights | Edit `accent`. Derive linked hover, foreground, selection and focus colors. |
| Cards & panels | Change supporting surfaces | Coordinate `surfaceSoft` and `surfaceElevated` while preserving their distinction. |
| Decorations | Change related glows and artwork | Update linked decoration colors. Keep fixed colors intact. |

Place swatches, **Generate** and **Browse** above the controls. Below them, offer **Match related colors**, **Protect readability**, a contrast summary and **Reset colors**. Show a mixed-value indicator when a control represents multiple customized values.

### Advanced mode

| Group | Existing values |
| --- | --- |
| Backgrounds | `background`, `surface`, `surfaceSoft`, `surfaceElevated` |
| Text | `ink`, `muted` |
| Primary & interactive | `accent`, `accentHover`, `onAccent` |
| Borders | `border`, `borderStrong` |
| Status colors | `success`, `warning`, `danger` |
| Accessibility | `selection`, `focusRing` |

Give each setting a plain-language description, color swatch, hex input, affected-element highlight, reset action and automatic or manual indicator. Show contrast information where the foreground and background are known.

### Switching modes

Switching views must never regenerate colors, discard a manual edit or create a history entry. A user who customizes hover color in Advanced mode must retain that choice after switching to Simple mode and generating another palette. Provide **Restore automatic colors** with a clear description of the affected overrides.

**Exit criteria.** Existing themes open unchanged. All 16 roles remain accessible. Repeated mode switching preserves resolved values, locks and overrides.

## 6. Phase 4 — Intelligent color generation

**P0 · Medium–high risk**

Let the user choose one primary color and generate related surfaces, text, decoration, button, border and interaction colors locally.

### Illustrative palette

| Role | Example |
| --- | --- |
| Primary | `#7C3AED` |
| Background | `#F8F5FF` |
| Main text | `#251442` |
| Secondary text | `#625477` |
| Cards | `#FFFFFF` |
| Decorations | `#DDD0FF` |
| Button text | `#FFFFFF` |
| Hover | `#6D28D9` |
| Border | `#E5D9F5` |

Validate actual generated combinations. These values illustrate the intended relationship.

### Generation sequence

1. Read the primary color, style, light or dark preference, seed, manual overrides and locks.
2. Create perceptually balanced variations in OKLCH. Adjust lightness and chroma for each role.
3. Map colors into the supported display gamut and convert to the format expected by the existing engine.
4. Preserve protected values. Resolve linked colors and evaluate foreground/background pairs.
5. Adjust eligible automatic colors to improve readability. Show unresolved conflicts.
6. Preview the complete result and record the operation as one undoable change.

Offer Minimal, Professional, Vibrant, Pastel, Dark, Monochrome and Editorial styles. **Generate** produces a coordinated set. **Shuffle** varies the seed. **Lock** preserves specific values. **Light/Dark** converts the palette while respecting locks.

The same inputs and seed should produce identical output. If a locked foreground and background conflict, explain which lock must change. Never silently discard either choice.

### Readability protection

| Pair | Proposed minimum contrast |
| --- | ---: |
| Normal text, including button labels | 4.5:1 |
| Large text | 3:1 |
| Essential control boundaries | 3:1 |
| Focus indicators against adjacent colors where applicable | 3:1 |

Offer **Fix automatically** and **Review**. Adjust automatic colors first. Require explicit approval before changing locked or manually protected values. Mark text over images, complex gradients or overlapping translucent layers as requiring review when a reliable ratio cannot be calculated.

**Exit criteria.** Generation works offline, preserves locks, produces valid values, reports conflicts and undoes in one step.

## 7. Phase 5 — Interactive click-to-customize preview

**P0 · High risk**

Make the preview the quickest way to find a setting. Hover or keyboard focus outlines an editable item and names it. Click, tap or keyboard activation opens the corresponding inspector.

| Selected item | Open these controls |
| --- | --- |
| Heading | Font, size, weight and main text color |
| Paragraph or caption | Body typography and relevant text color |
| Background | Solid color, gradient and pattern |
| Pattern | Type, density and opacity |
| Glow | Color, opacity, blur, size and position |
| Decorative shape | Shape, size, rotation and color |
| Button | Fill, label color, radius and border |
| Card | Surface, shadow, border and radius |
| Chart | Visualization palette |
| Divider | Border and line styling |

### Reference interaction — the green glow in Matcha Paper

A user wants to recolor the green glow behind the title without changing the title or button. They select the exposed part of the glow. The inspector identifies its source and shows only the controls supported by that source.

~~~text
← Decorations
Background glow

Visible                      On
Color                         ■
Follow theme color           On
Opacity                     55%
Blur                        65%
Size                        75%
Position               Top left

Reset       Hide       Remove
~~~

If the effect belongs to a canvas gradient, open the relevant gradient stop. If multiple layers overlap, offer a short list of candidates. Never assume the visible green matches the primary color just because the swatches look similar.

**Acceptance test.** Select the glow, change only its color, adjust opacity, undo each change and reset the effect. Verify that unrelated elements retain their colors. Repeat through the keyboard-accessible layer list and on a touch viewport.

### Reverse highlighting and interaction modes

- Hovering over or focusing a control highlights every visible element using that setting. Match by actual binding, not by equal hex values.
- In **Customize**, selecting a button edits its design. In **Interact**, pressing it performs its preview action.
- Support predictable selection order, layer cycling, Escape to deselect and a visible selection list.
- Keep outlines, labels and editing metadata out of saved presentations and exports.

## 8. Phase 6 — Navigation and toolbar

**P1 · Low–medium risk**

| Category | Contents |
| --- | --- |
| Styles | Complete theme presets and starting designs |
| Colors | Palette generation and detailed color controls |
| Fonts | Font pairings and typography |
| Background | Solid colors, gradients, patterns and grids |
| Decorations | Glows, shapes and layered artwork |
| Shapes & Cards | Borders, shadows, corners and containers |
| Animation | Motion presets and detailed timing |
| My Themes | Saved, duplicated and imported themes |

Use labeled icons, shallow navigation and expandable detail groups. Remember the active category during the session.

Keep the theme name, Undo, Redo, Preview, Save, Apply Theme, overflow menu and Close visible at desktop widths. Put New, Blank, Duplicate, Rename, Reset, Import, Export and eligible Delete actions in the overflow menu.

| Action | Effect |
| --- | --- |
| Save Theme | Write the current design to My Themes. Keep the presentation unchanged. |
| Apply Theme | Apply the validated draft to the presentation in one undoable operation. |
| Preview | Temporarily display the draft. |
| Reset | State the affected scope and restore its opening values. |
| Close | Protect unsaved changes and dispose preview resources. |

## 9. Phase 7 — Styles and curated palettes

**P1 · Low–medium risk**

Start with existing presets. Render small previews that show typography, background, buttons and cards. Filter by All, Light, Dark, Professional and Creative.

Offer approximately 24 curated palettes across Professional, Education, Technology, Nature, Pastel, Minimal, High contrast, Dark and Creative categories. Display a name, swatches, light/dark classification, visual example and measured readability status where available.

Default to previewing the complete style. An optional menu lets users adopt only colors, fonts, background, decorations, shapes or animation. Keep unrelated values intact. A partial style application should create one draft history entry.

## 10. Phase 8 — Typography

**P1 · Medium risk**

Simple controls include a font pairing, heading family, body family, Small/Normal/Large text scale and Regular/Bold/Extra Bold heading style. Show each pairing in a realistic heading and paragraph.

Advanced typography preserves numeric weights, letter spacing, line height, heading scale, body scale, code fonts and text transformation. Use existing local faces and system fallbacks. Check long headings, captions, tables and code samples for clipping after changes.

## 11. Phase 9 — Backgrounds and decorations

**P1 · Medium–high risk**

Separate the base background from layers drawn above it. Background offers solid color, gradient direction and intensity, patterns, density and grids. Decorations offers an ordered list of named layers with visibility toggles.

Give each layer a stable identity across edits, undo and reload. Where supported, offer color, theme linking, opacity, size, position, rotation, blur, duplicate, remove and reset.

- **Follow theme** updates a layer when its linked palette role changes.
- **Custom color** preserves a fixed value until the user explicitly reconnects it.

Existing fixed decorations remain fixed on import. Avoid rebuilding SVG layers for simple color updates. Limit costly blur work, pause unnecessary animations during editing and respect reduced-motion preferences.

## 12. Phase 10 — Real presentation preview

**P1 · High risk**

Offer **My Slides** and **Sample Slides** with previous/next controls, a slide counter and Customize/Interact modes. Preserve Title, Content, Image, Charts, Data Viz, Cards and Table samples.

My Slides starts on the current slide. Load the preview renderer on demand, use an isolated snapshot and render the active slide first. Provide Original, Edited and Compare views. On narrow screens, switch between versions instead of squeezing two previews together.

- Reuse existing component rendering and validation.
- Prevent preview quizzes, variables, buttons and navigation from changing actual deck state.
- Avoid autoplaying external media. Dispose timers, listeners and widget state on navigation or close.
- Explain when an item uses a fixed color. If **Use theme color** would edit a real slide element, require explicit confirmation and keep that operation independently undoable.

**Exit criteria.** After editing, navigating, interacting and closing without applying, the deck, component state, autosave revision and presentation history remain unchanged.

## 13. Phase 11 — Undo, redo and draft management

**P0 · Medium risk**

Implement the history contract in the foundation milestone. Extend coverage as each feature arrives.

| Action | History behavior |
| --- | --- |
| Edit a color | One entry per completed edit |
| Drag a slider or decoration | Live updates, one entry on gesture completion |
| Generate, shuffle or convert a palette | One entry for the complete result |
| Apply a preset, change a font pairing or reset a section | One entry per action |
| Switch mode, change selection or navigate previews | No theme history entry |
| Apply Theme | One presentation history entry |

Track whether the current draft matches the saved library copy and the applied presentation separately. On close with unsaved work, offer **Discard**, **Keep editing** and **Save Theme**. If a save fails, keep the draft open and offer retry. Never report success before storage confirms it.

## 14. Phase 12 — Mobile and responsive design

**P0 · Medium–high risk**

| Width | Layout |
| --- | --- |
| 1200 px and above | Persistent sidebar and inspector around a large preview |
| 768–1199 px | Collapsible navigation, adjustable inspector and compact toolbar |
| Below 768 px | Preview above an expandable inspector sheet with bottom navigation |

~~~text
← Theme Studio             Undo  Redo  ⋯
┌──────────────────────────────────────┐
│             Live preview             │
└──────────────────────────────────────┘
             ←  3 / 12  →
────────────────── ━━━ ─────────────────
Colors                 Simple   Advanced
Background                             ■
Main text                              ■
Primary color                          ■
────────────────────────────────────────
Styles       Colors       Fonts     More
[ Save ]                   [ Apply Theme ]
~~~

Keep the selected item visible when the sheet opens. Account for virtual keyboards and safe areas. Provide touch targets, a scrollable inspector, accessible color input, visible focus and a persistent route to Apply. Ensure every hover interaction has a touch and keyboard equivalent.

Test **360 × 800, 390 × 844, 430 × 932, 768 × 1024, 1024 × 768, 1366 × 768, 1440 × 900 and 1920 × 1080**. Check overflow, clipped dialogs, preview visibility and action reachability.

## 15. Data compatibility and storage

| Data | Persistence rule |
| --- | --- |
| Resolved theme | Preserve the existing player-compatible colors, typography, geometry, decorations and motion. |
| Palette configuration | Store optional generation style, seed and primary color for future editing. |
| Manual overrides and locks | Preserve deliberate choices across save and reload. |
| Editor preferences | Keep mode and panel preferences separate from the presentation. |
| Selection and temporary preview state | Discard on close. |

Accept older themes without generation metadata. Preserve their resolved values on first open. Validate additive metadata, imported fields and layer references. Avoid destructive migrations. Preserve the previous valid theme on quota, parse or validation failure. Surface an actionable recovery message.

Playable standalone presentations receive validated resolved values and remain independent of the palette generator. Editable exports must retain the information needed for supported customization and work offline.

## 16. Performance requirements

Use the recorded Release 4 measurements as a reference. Recheck the baseline on the target branch and record browser, hardware, deck size, cache state and sample count. The Release 5 budgets are proposed targets.

| Metric | Release 4 reference | Release 5 target |
| --- | ---: | ---: |
| Initial JavaScript | 896,639 bytes | ≤ 950,000 bytes |
| Initial JavaScript, gzip | 265,377 bytes | ≤ 285,000 bytes |
| Theme Studio UI / total feature-specific JS | 71,420 bytes for UI chunk | ≤ 160,000 bytes combined |
| Same, gzip | 17,388 bytes for UI chunk | ≤ 55,000 bytes combined |
| Production output | 3.26 MB | ≤ 4 MB |
| Studio-specific requests during startup | 0 | 0 |
| Typical color change to painted preview | Measure | ≤ 50 ms |
| Typical palette generation | Measure | ≤ 100 ms |
| Cached studio opening | Measure | ≤ 300 ms |

Measure cold and warm openings separately. Report median and slow samples. Include all feature-specific chunks when evaluating the new budget. Use CSS variables for frequent edits, batch pointer updates by animation frame, cache deterministic work where beneficial and avoid full remounts. Check repeated open/close cycles for growing listener and timer counts.

## 17. Security and accessibility

Preserve CSP, safe CSS handling, color validation, image restrictions, SVG safeguards, safe object keys and standalone boot validation. Accept declarative theme data only. Never execute imported scripts. Regenerate the template through the existing build process.

Support keyboard navigation, focus return, labeled color controls, readable hex values, screen-reader feedback, reduced motion and alternatives to color-only messages. Check dialogs with keyboard-only navigation and a screen reader. Explain uncertain contrast results in plain language.

## 18. Testing and verification

The Release 4 reference suite passed 122 unit tests and 33 Playwright tests. Preserve existing coverage. Record actual Release 5 results separately.

### Unit and integration coverage

- Deterministic palettes, gamut limits, style variations, locks and conflicting inputs.
- Contrast thresholds, alpha compositing, unresolved image backgrounds and suggested corrections.
- Simple/Advanced round trips, legacy normalization and override preservation.
- Atomic history, gesture grouping, undo branching and failed saves.
- Preview bindings, layer identity, fixed-color behavior and isolated component state.
- Import/export round trips, invalid metadata and safe recovery.
- Repeated mounting, dismissal during loading and cleanup.

### Playwright scenarios

| Scenario | Steps and expected result |
| --- | --- |
| A. Beginner | Choose a preset, change primary color, generate, inspect readability, apply and undo. The original deck appearance returns. |
| B. Green glow | Select the effect, change color and opacity, reset it and verify unrelated colors remain unchanged. |
| C. Advanced | Override the hover color, lock a surface, switch modes, generate, save and reload. Both values survive. |
| D. Real slides | Navigate, interact and close without applying. Compare deck data and history with the original. |
| E. Offline exports | Apply a custom theme, export playable and editable HTML and individual components, then open in isolated offline contexts. Check fonts, colors, layers and interactions. |
| F. Mobile | At every target viewport, navigate categories, edit a color and decoration, generate, save and apply. Verify reachability and overflow. |
| G. Recovery | Simulate unavailable storage, verify draft preservation, retry successfully, then import an invalid theme. Existing themes remain intact. |

### Required checks

Run the existing checks from the repository root. Use the production build for browser and performance measurements.

~~~sh
npm run lint
npm run build
npm test
npm run verify:csp
npm run test:e2e
~~~

The build runs `scripts/sync-export-template.mjs`. Regenerate the tracked standalone template when relevant sources change. Never hand-edit the generated output. Run `node scripts/measure.mjs` against the production preview on port 4173. Supplement it with the new interaction timings.

Record exact pass, failure and skip counts, observed browser coverage, before/after sizes, timing samples and unresolved issues. Keep automated results distinct from user research.

## 19. Delivery milestones

The phases describe work areas. Use these milestones for implementation order. Begin compatibility, accessibility, mobile and history work in the foundation milestone and verify them throughout.

| Milestone | Scope | Exit gate |
| --- | --- | --- |
| **5.0 — Foundation** | Audit, module boundaries, isolated draft, six controls, Advanced groups, toolbar, navigation, history and responsive shell | Legacy themes render unchanged. Mode switching, saving, applying and undo work independently. |
| **5.1 — Intelligent colors** | Generation, relationships, locking, contrast, curated palettes and light/dark conversion | A single color generates a coordinated theme offline. Protected edits survive. |
| **5.2 — Visual customization** | Selection, reverse highlighting, backgrounds, layers, typography, shapes and interaction modes | The green-glow scenario works with pointer, touch and keyboard. |
| **5.3 — Complete experience** | Real slides, comparison, gallery, font pairings, responsive refinements, accessibility and performance | Full regression, offline export checks, usability review and documentation complete. |

Use focused commits or pull requests. Include tests with each change. Keep a known-good path for opening existing themes until the replacement has passed compatibility checks.

## 20. Risk management

| Risk | Severity | Prevention and verification |
| --- | --- | --- |
| Existing themes change on open | Critical | Compare resolved values and screenshots against saved fixtures. |
| Generation overwrites customization | Critical | Apply explicit ownership and lock rules. Test conflicting locks. |
| Preview changes the live deck | Critical | Isolate snapshots and compare deck state before and after dismissal. |
| Offline exports lose styling | Critical | Export resolved values and test in a new offline context. |
| Overlapping decorations select incorrectly | High | Use stable identities, predictable priority and a layer chooser. |
| Preview consumes excessive resources | High | Load on demand, render one slide and verify cleanup. |
| UI grows into one oversized module | High | Separate draft, palette, preview and panel responsibilities. |
| Mobile settings become unreachable | High | Test bottom sheet, keyboard and scrolling at all supported sizes. |
| Text becomes difficult to read | High | Check actual foreground/background pairs and disclose uncertainty. |
| History becomes unpredictable | Medium | Group complete user gestures and test undo/redo boundaries. |
| Startup costs increase | Medium | Check network requests, lazy imports and size budgets. |

## 21. Deferred features

Keep AI generation, external AI integration, cloud marketplaces, collaborative theme editing, gradient mesh tools, full vector illustration, image-based palette extraction, brand asset management, custom font uploads and third-party design-system imports outside Release 5.

## 22. Definition of done

- [ ] A beginner can generate a coordinated theme using one primary color.
- [ ] Simple mode exposes six understandable color controls.
- [ ] Advanced mode preserves all 16 semantic roles and manual settings.
- [ ] Selecting a preview element opens its relevant controls.
- [ ] Users can identify and edit a glow or its underlying gradient.
- [ ] Hovering or focusing a setting highlights affected elements.
- [ ] Generation respects locks, overrides and fixed decoration colors.
- [ ] Users can identify and correct readability problems.
- [ ] Existing themes load without unintended visual changes.
- [ ] Real-slide previews stay isolated from the presentation.
- [ ] Applying a theme is one undoable presentation edit.
- [ ] Failed saves preserve the draft and previous valid storage.
- [ ] Keyboard, touch, small-screen and reduced-motion flows are verified.
- [ ] Playable, editable and individual component exports work offline.
- [ ] Security protections and CSP verification remain intact.
- [ ] Performance budgets are measured and deviations documented.
- [ ] Existing and new regression tests pass with results recorded.
- [ ] Architecture documentation and user guidance reflect the shipped behavior.

## 23. Usability success measures

Observe first-time users completing tasks without instruction. Record completion time, wrong selections, requests for help and whether the result matches their intent. Use the results to refine labels and visual feedback.

| Task | Proposed target |
| --- | ---: |
| Apply a preset | Under 10 seconds |
| Generate a coordinated custom theme | Under 30 seconds |
| Find and change the heading color | Under 5 seconds |
| Identify and change a background glow | Under 10 seconds |
| Switch to a dark variation | Under 5 seconds |
| Restore an accidental change | One undo action |
| Identify what a color controls | Visible feedback on focus, hover or selection |

Automated browser tests establish functional behavior. First-time user sessions establish whether the design is understandable.

**Release principle — Easy to design. Easy to customize. Beautiful by default.**
