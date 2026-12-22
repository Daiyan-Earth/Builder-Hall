# Builder Hall

Builder Hall is the repository for Kinetic Deck Studio, a browser-based interactive presentation editor. You can build a deck, present it, or export it as a standalone HTML file.

## Develop locally

Use Node.js 22 as in CI. From the repository root, run

```sh
npm ci
npm run dev
```

Open the Vite URL on port 3000. The editor uses browser storage and needs no application server or API key. Use **File → Save editable (.json)** to keep a portable copy before clearing browser data or moving to a different origin. The development and production preview ports have separate libraries.

## Verify changes

```sh
npm exec -- playwright install chromium
npm run verify
```

Verification runs the TypeScript check, production build, unit tests, content security policy checks, and Playwright suite. The build regenerates the tracked standalone template in `public/assets/aistudio/` from source. Include the regenerated file when changing the embedded runtime. Edit its source modules and run `npm run sync:export` to regenerate just the template.

For focused checks, run

```sh
npm exec -- tsx --test src/studio/deckLibrary.test.ts
npm run test:e2e -- tests/e2e/deck-library.spec.ts
```

Playwright serves the production build on port 4173. Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to use a compatible installed Chromium executable. Standalone export tests require a browser that can open local HTML files. On a slower machine, append `--workers=1 --timeout=180000` to the focused browser command.

## How the editor saves a deck

React mounts the editor through `src/studio/engine.ts`. The editor and standalone HTML share the runtime. See the [Release 4 architecture and measurements](docs/release-4.md) for module boundaries, storage safeguards and verification.

| Module under `src/studio/` | Responsibility |
| --- | --- |
| `runtime.js` | Owns the live editor model, edit tracking and autosave timer. |
| `serializeDeck.js` | Serializes slide elements and the custom block definitions they use for autosave and export. |
| `history.ts` | Keeps bounded snapshots and coordinates undo and redo with template changes. |
| `deckLibraryUI.js` | Renders the deck manager and waits for outgoing edits to save before changing decks. |
| `deckLibrary.ts` | Queues snapshots and library mutations, verifies deck identity, and restores backup status. |
| `deckStorage.ts` | Commits changes in an IndexedDB transaction and provides a localStorage fallback. |

A save captures the deck ID, contents, and backup state before asynchronous work starts. The active snapshot, named deck, and library index share a commit. The index records the active ID. The older localStorage pointer remains available for compatibility.

A hidden page attempts a synchronous localStorage snapshot for pending edits. On reload the editor checks identity and timestamps before choosing between the active snapshot and named record. A storage quota error can prevent recovery. The localStorage fallback attempts to roll back failed writes but cannot guarantee atomicity across a browser crash.

Backup status follows the deck and its edits. Earlier versions used one browser-wide backup time, so old decks need a fresh export to show **Backed up**. The indicator records that the editor requested a download. Verify the file on disk before deleting the original deck.

If another tab changes the deck library, the editor pauses stale saves to protect newer work. Download a JSON backup of the open edits before reloading. The editor does not merge concurrent edits. IndexedDB checks the library index within the write transaction. The localStorage fallback uses Web Locks where available and otherwise checks the index on a best-effort basis.

New JSON backups include the custom block definitions used by the slides. Imported blocks remain available through the deck without being permanently installed by unrelated My Blocks edits. The editor validates each embedded design before saving and registers it only when its deck becomes active. If an installed block has the same ID but a different design, the incoming block receives a separate ID. Pasting a custom block requires the matching design in the destination deck. For older backups that omit definitions, restore the original My Blocks library before importing.

Theme Studio opens the theme applied to the deck. If My Themes has a different version with the same ID, saving prompts before replacing it. Cancel and choose Duplicate to keep both versions.

### Creating and sharing decks

File → New blank deck, Open file (.json), and Restore demo deck each create a separate library entry. Pending uploads are canceled when you switch decks. An upload to a specific slide also stops if you move to a different slide.

The editor supports 500 slides per deck, 2,000 elements per slide and 20 actions per element. JSON imports above these limits are rejected as a whole. Older local decks can still reopen with all their slides. If a JSON backup exceeds these limits, 100 custom definitions, or 40 MiB, the editor offers an editable HTML backup instead. Open that HTML in a browser to continue editing. Editable HTML includes all referenced block definitions, even when there are more than 100.

Playable, present-only and single-slide HTML omit the media library. Images used on slides stay embedded. Editable HTML and JSON backups retain library assets, including unused uploads. Treat those backups as private working files.
