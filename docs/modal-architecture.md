# Dialog ownership

The editor shares one stack in `src/studio/ui/modalManager.ts`. The existing native shortcuts dialog uses browser modality. The editor also checks its open state before handling shortcuts.

## Opening a dialog

1. Render the contents and make the root visible. Give the dialog an accessible name, preferably through a visible heading and `aria-labelledby`.
2. Call `openDialog(root, { escape, initial, opener })`. The Escape callback should use the same close request as the Cancel button, including dirty-state checks. Pass a stable opener explicitly when an async operation or a menu changes focus. Pick a safe initial action, especially for destructive confirmations.
3. Keep dialog-specific shortcuts local. Check that `activeDialog()` is the correct root before using any document-level shortcuts.

The manager makes siblings along the path to the active dialog inert. It preserves previously inert elements and leaves the status toast available. Opening another dialog rebuilds that path. A child can live inside its parent, as with Builder templates, or in another editor subtree, as with deck deletion. Dialogs must be attached before they register.

## Closing and cleanup

Call `closeDialog(root)` on all exit paths. The manager removes that stack entry and any child entries, restores isolation for the next layer, then returns focus to a usable opener. If it has disappeared, focus falls back to a parent control or the Deck Library button. A deck transaction owns the separate body-level inert flag until its finally block runs. Restore after that transaction when necessary.

Each feature still owns draft handling, drag cancellation, disposal and DOM visibility. Close children before removing their parent. The last close removes the two global listeners. Runtime teardown calls `disposeDialogs()`.

## Checks

Run `npm run test:e2e -- desktop-foundations`. Cover nested dismissal, lost openers, keyboard-only activation, regenerated controls, repeated open and close, and failed saves whenever adding a dialog. Existing desktop styles use the shared card, header and body classes where applicable. The two full workspace dialogs retain their own layout.
