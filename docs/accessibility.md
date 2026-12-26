# Desktop accessibility checks

Use the production build for preview tests. The development server does not inject the production content security policy.

## Keyboard behavior

- Tab and Shift+Tab stay inside the active dialog. Escape closes one layer or handles the current selection or popover first. Native editing commands remain available in text fields.
- Use Left, Right, Home and End on Theme Studio preview tabs and export target radios. The radio group also supports Up and Down. Each group has one selected tab stop.
- Check that a destructive prompt starts on Cancel. Canceling a deck deletion should focus its Delete button again. Dismissing the unsaved theme prompt should keep the draft intact.
- In Slide Overview, duplicate and delete should leave focus on a remaining slide action. Close the dialog to return to the Overview button.
- Test Escape with a control focused inside the sandboxed export preview. HTML download must still work if preview diagnostics fail.

## Styles and announcements

Editor controls use a two-color keyboard focus indicator with a system highlight in forced colors. Dialog spacing, header stacking, disabled opacity, motion and toast layering are scoped to the open editor. Reduced motion disables preview opacity transitions and toast motion. Authored presentation playback retains its own behavior.

The editor toast, theme draft status, component builder status and preview messages provide status regions. Check programmatic names, states, focus visibility and announcement frequency when replacing controls or rendering new panels.

## Further verification

Run the desktop tests with `npm run test:e2e -- desktop-foundations`. The suite exercises forced colors and reduced motion in Chromium and compares overview images across a resize and reopen cycle. This is partial coverage. Manual checks still include real browser zoom at 100%, 125%, 150% and 200%, keyboard operation in Firefox and Safari, custom theme contrast, screen reader announcements with NVDA and VoiceOver, and usability sessions.
