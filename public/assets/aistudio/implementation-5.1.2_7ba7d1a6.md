# Builder Hall 5.1.2 — Theme storage integrity

Implement two data-loss fixes found on `main` at `7cbed09`. Keep newer work. Release 5.1.1 already passed 149 unit and 51 browser tests. Both failures below escaped that suite.

**Scope** — Start with `src/studio/runtime.js` (loadCustomThemes, saveCustomThemes, rail), `src/studio/theme.ts` (normalizeSavedThemeEntries, deleteSavedThemeEntry), and `src/studio/themeStudioUI.js` (sidebar, My Themes, overflow and save handlers). Preserve the existing localStorage key `kinetic-deck-custom-themes:v1`, array format, offline editing and preview behavior.

## 1. Prevent silent loss during ID repair

Seed the key once before page load with this JSON and reload.

~~~json
[{"name":"A","id":"dupe"},{"name":"B","id":"dupe"},{"id":"recoverable","tokens":{"accent":"#abcdef"}}]
~~~

The current loader filters out the nameless record and writes the remaining two during ID repair. The third record disappears without user action.

- Validate the entire original payload before writing. Never persist a filtered display list.
- For malformed JSON, unexpected shapes, mixed invalid records or failed reads, leave the original bytes untouched. Block library mutations, explain why and keep the draft available. Allow retry once storage is healthy.
- For otherwise valid legacy arrays, preserve every entry, its fields and order. Reserve all existing valid IDs before assigning missing or conflicting IDs. Persist only a complete, validated repair. IDs must remain stable after reload.
- On quota or repair failure, preserve storage and the draft. Suppress success messages and prevent edits against uncommitted identities.

## 2. Reject stale actions across tabs

Use two pages sharing one browser context. Tab 1 displays A and B. Tab 2 replaces B with a different ID but the same name and position. In tab 1, click the old B delete button. The current fallback deletes the replacement.

- Capture the stable ID and library snapshot when displaying a row or opening a draft. Never reconstruct the target from the latest array index.
- Route all library mutations through a shared guard. Re-read immediately before writing. Reject stale snapshots, missing targets and ambiguous IDs. Never fall back to a name or index. Distinguish intentional creation from updating a deleted record.
- On conflict, cancel the write, refresh the list, retain unsaved edits and ask the user to review before retrying. A deletion succeeds only when exactly one intended record is removed.
- Apply this to every deletion path and stale saves or renames. Storage events can refresh the UI but cannot replace the write guard. Document any remaining race between simultaneous writes.

## Acceptance and delivery

1. Add focused regression tests for both reproductions. Demonstrate failure before and success after where possible. Assert raw storage contents after reload, not just visible rows.
2. Cover valid duplicate repair, failed writes, reordered lists, replaced IDs, stale saves, and ordinary deletion. Verify the replacement survives in both tabs. Keep existing tests meaningful.
3. Run focused tests first, then `npm run verify` once. Use the existing build generator for the tracked standalone template. If runtime dependencies change, keep the offline editor bridge in sync.
4. Update `PROGRESS.md` briefly. Report changed files, before/after evidence for each bug, new tests, actual totals and anything unverified. No unrelated redesign, dependencies, deployment or push.
