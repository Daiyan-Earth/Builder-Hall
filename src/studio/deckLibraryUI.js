// Deck manager interactions. Only the editor owns the live deck and undo stack.
export function mountDeckLibraryUI({
  library, lifecycle, playerOnly, ready, getDeck, saveCurrent, activateDeckModel,
  onRename, buildBlankDeck, createStarterDeck, showToast, openConfirm, fmtStamp,
}) {
  let libraryBusy = false;
  let deckLibraryModal = null;
  let deckLibrarySearch = '';
  let renamingDeckId = null;

  // Block overlapping clicks and edits while the selection changes. The
  // outgoing snapshot must commit before any operation reads or replaces it.
  async function runLibraryAction(action, failure) {
    if (libraryBusy || !ready()) return;
    libraryBusy = true;
    const wasInert = document.body.inert;
    document.body.inert = true;
    try {
      if (!await saveCurrent()) return;
      await action();
    } catch (error) {
      console.warn(failure, error);
      showToast(failure, 5000);
    } finally {
      document.body.inert = wasInert;
      libraryBusy = false;
      if (deckLibraryModal?.classList.contains('open')) renderDeckLibrary();
    }
  }

  function switchToDeck(id) {
    if (!id || id === library.activeId) { closeDeckLibrary(); return; }
    return runLibraryAction(async () => {
      activateDeckModel(await library.open(id));
      closeDeckLibrary();
      showToast(`OPENED: ${getDeck().title || 'Untitled Deck'}`);
    }, 'COULD NOT OPEN SAVED DECK');
  }

  function createNewDeckInLibrary(kind = 'blank') {
    return runLibraryAction(async () => {
      const next = kind === 'starter' ? createStarterDeck()
        : buildBlankDeck(`Untitled Deck ${library.entries.length + 1}`, getDeck()?.theme);
      activateDeckModel(await library.create(next));
      closeDeckLibrary();
      showToast(kind === 'starter' ? 'NEW STARTER DEMO CREATED' : 'NEW BLANK DECK CREATED');
    }, 'COULD NOT CREATE DECK');
  }

  function duplicateDeckInLibrary(id) {
    return runLibraryAction(async () => {
      await library.duplicate(id);
      showToast('DECK DUPLICATED');
    }, 'COULD NOT DUPLICATE DECK');
  }

  function commitDeckRename(id, nextTitleRaw) {
    const nextTitle = String(nextTitleRaw || '').trim();
    const entry = library.entries.find(d => d.id === id);
    renamingDeckId = null;
    if (!entry || !nextTitle || nextTitle === (id === library.activeId ? getDeck().title : entry.title)) { renderDeckLibrary(); return; }
    return runLibraryAction(async () => {
      const renamed = await library.rename(id, nextTitle);
      if (id === library.activeId) onRename(renamed);
      showToast('DECK RENAMED');
    }, 'COULD NOT RENAME DECK');
  }

  function requestDeleteDeck(id) {
    const entry = library.entries.find(d => d.id === id);
    if (!entry) return;
    const msg = library.entries.length <= 1
      ? `Delete "${entry.title}"? A fresh blank deck will be created in its place.`
      : `Permanently delete "${entry.title}" from this browser?`;
    openConfirm('Delete Saved Deck?', msg, () => runLibraryAction(async () => {
      const next = await library.remove(id, () => buildBlankDeck());
      if (next) activateDeckModel(next);
      showToast('DECK DELETED');
    }, 'COULD NOT DELETE DECK. CHECK STORAGE AND RELOAD'));
  }
  function ensureDeckLibraryModal() {
    if (deckLibraryModal) return deckLibraryModal;
    const modal = document.createElement('div');
    modal.id = 'deck-library-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'deck-library-title');
    modal.innerHTML = `
      <div class="kds-modal-card">
        <div class="kds-modal-head">
          <div style="display:flex;align-items:center;gap:10px;min-width:0">
            <span id="deck-library-title">ALL SAVED DECKS</span>
            <span id="deck-library-count" class="text-xs text-muted font-bold"></span>
          </div>
          <button type="button" data-decks-close aria-label="Close decks manager">CLOSE</button>
        </div>
        <div class="kds-modal-body">
          <div id="deck-library-toolbar">
            <input id="deck-library-search" type="search" placeholder="Search saved decks…" aria-label="Search saved decks" />
            <button type="button" id="btn-deck-new-blank" class="brutal-btn-orange px-3 py-1.5 rounded text-xs font-bold">+ New blank deck</button>
            <button type="button" id="btn-deck-new-starter" class="brutal-btn bg-cream px-3 py-1.5 rounded text-xs font-bold">+ Starter demo deck</button>
          </div>
          <div id="deck-library-grid"></div>
        </div>
      </div>`;
    document.body.appendChild(modal);
    modal.addEventListener('click', (e) => { if (e.target === modal) closeDeckLibrary(); });
    modal.querySelector('[data-decks-close]').addEventListener('click', closeDeckLibrary);
    modal.querySelector('#deck-library-search').addEventListener('input', (e) => {
      deckLibrarySearch = e.target.value || '';
      renderDeckLibrary();
    });
    modal.querySelector('#btn-deck-new-blank').addEventListener('click', () => createNewDeckInLibrary('blank'));
    modal.querySelector('#btn-deck-new-starter').addEventListener('click', () => createNewDeckInLibrary('starter'));
    modal.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (renamingDeckId) {
          e.preventDefault();
          e.stopPropagation();
          renamingDeckId = null;
          renderDeckLibrary();
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        closeDeckLibrary();
      }
    });
    deckLibraryModal = modal;
    return modal;
  }
  function renderDeckLibrary() {
    const deck = getDeck();
    const modal = ensureDeckLibraryModal();
    const grid = modal.querySelector('#deck-library-grid');
    const countEl = modal.querySelector('#deck-library-count');
    const q = deckLibrarySearch.trim().toLowerCase();
    const sorted = library.entries.map(entry => entry.id === library.activeId
      ? { ...entry, title: deck.title, slideCount: deck.slides.length } : entry).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    const filtered = q ? sorted.filter(d => String(d.title || '').toLowerCase().includes(q)) : sorted;
    countEl.textContent = `${library.entries.length} local deck${library.entries.length === 1 ? '' : 's'}`;
    grid.replaceChildren();
    if (!filtered.length) {
      const empty = document.createElement('div');
      empty.className = 'text-sm text-muted py-8 text-center';
      empty.style.gridColumn = '1 / -1';
      empty.textContent = q ? `No decks match “${deckLibrarySearch.trim()}”.` : 'No saved decks yet.';
      grid.appendChild(empty);
      return;
    }
    filtered.forEach(entry => {
      const isActive = entry.id === library.activeId;
      const card = document.createElement('div');
      card.className = 'kds-deck-card' + (isActive ? ' active' : '');
      card.dataset.deckId = entry.id;

      const meta = document.createElement('div');
      meta.className = 'kds-deck-meta';
      const countSpan = document.createElement('span');
      countSpan.textContent = `${entry.slideCount || 1} slide${entry.slideCount === 1 ? '' : 's'} · ${entry.updatedAt ? fmtStamp(entry.updatedAt) : 'Saved'}`;
      meta.appendChild(countSpan);
      if (isActive) {
        const badge = document.createElement('span');
        badge.className = 'kds-deck-badge';
        badge.textContent = 'OPEN';
        meta.appendChild(badge);
      }
      card.appendChild(meta);

      if (renamingDeckId === entry.id) {
        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'kds-deck-rename-input';
        input.value = entry.title || 'Untitled Deck';
        input.setAttribute('aria-label', 'Rename deck');
        input.addEventListener('click', (e) => e.stopPropagation());
        input.addEventListener('keydown', (e) => {
          e.stopPropagation();
          if (e.key === 'Enter') { e.preventDefault(); commitDeckRename(entry.id, input.value); }
          else if (e.key === 'Escape') { e.preventDefault(); renamingDeckId = null; renderDeckLibrary(); }
        });
        card.appendChild(input);
        const actions = document.createElement('div');
        actions.className = 'kds-deck-actions';
        const saveBtn = document.createElement('button');
        saveBtn.type = 'button'; saveBtn.textContent = 'Save name';
        saveBtn.addEventListener('click', (e) => { e.stopPropagation(); commitDeckRename(entry.id, input.value); });
        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button'; cancelBtn.textContent = 'Cancel';
        cancelBtn.addEventListener('click', (e) => { e.stopPropagation(); renamingDeckId = null; renderDeckLibrary(); });
        actions.append(saveBtn, cancelBtn);
        card.appendChild(actions);
        lifecycle.setTimeout(() => { input.focus(); input.select(); }, 0);
      } else {
        const titleEl = document.createElement('div');
        titleEl.className = 'kds-deck-title';
        titleEl.textContent = entry.title || 'Untitled Deck';
        titleEl.title = entry.title || 'Untitled Deck';
        card.appendChild(titleEl);

        const actions = document.createElement('div');
        actions.className = 'kds-deck-actions';
        const openBtn = document.createElement('button');
        openBtn.type = 'button'; openBtn.dataset.dact = 'open';
        openBtn.textContent = isActive ? 'Current' : 'Open';
        openBtn.addEventListener('click', (e) => { e.stopPropagation(); switchToDeck(entry.id); });
        const renBtn = document.createElement('button');
        renBtn.type = 'button'; renBtn.dataset.dact = 'rename'; renBtn.textContent = 'Rename';
        renBtn.addEventListener('click', (e) => { e.stopPropagation(); renamingDeckId = entry.id; renderDeckLibrary(); });
        const dupBtn = document.createElement('button');
        dupBtn.type = 'button'; dupBtn.dataset.dact = 'duplicate'; dupBtn.textContent = 'Duplicate';
        dupBtn.addEventListener('click', (e) => { e.stopPropagation(); duplicateDeckInLibrary(entry.id); });
        const delBtn = document.createElement('button');
        delBtn.type = 'button'; delBtn.dataset.dact = 'delete'; delBtn.textContent = 'Delete';
        delBtn.addEventListener('click', (e) => { e.stopPropagation(); requestDeleteDeck(entry.id); });
        actions.append(openBtn, renBtn, dupBtn, delBtn);
        card.appendChild(actions);
        card.addEventListener('click', () => { switchToDeck(entry.id); });
      }
      grid.appendChild(card);
    });
  }
  function openDeckLibrary() {
    if (playerOnly) return;
    document.getElementById('file-dropdown')?.classList.add('hidden');
    if (!ready()) { showToast('DECK LIBRARY UNAVAILABLE'); return; }
    deckLibrarySearch = '';
    renamingDeckId = null;
    const modal = ensureDeckLibraryModal();
    const searchEl = modal.querySelector('#deck-library-search');
    if (searchEl) searchEl.value = '';
    renderDeckLibrary();
    modal.classList.add('open');
    lifecycle.setTimeout(() => { modal.querySelector('[data-decks-close]')?.focus(); }, 0);
  }
  function closeDeckLibrary() {
    renamingDeckId = null;
    deckLibraryModal?.classList.remove('open');
  }
  lifecycle.on(document.getElementById('btn-deck-library'), 'click', openDeckLibrary);
  lifecycle.on(document.getElementById('file-deck-library'), 'click', openDeckLibrary);

  lifecycle.add(() => deckLibraryModal?.remove());

  return {
    get busy() { return libraryBusy; },
    createNewDeckInLibrary,
    importDeck(model, skipped) {
      return runLibraryAction(async () => {
        const record = await library.create(model);
        activateDeckModel(record);
        closeDeckLibrary();
        showToast(skipped ? 'DECK IMPORTED. ' + skipped + ' UNSUPPORTED ELEMENT(S) SKIPPED' : 'DECK IMPORTED', 5000);
      }, 'COULD NOT IMPORT DECK. CHECK BROWSER STORAGE');
    },
    handleEscape(event) {
      if (!deckLibraryModal?.classList.contains('open')) return;
      event.stopPropagation();
      if (renamingDeckId) {
        renamingDeckId = null;
        renderDeckLibrary();
      } else closeDeckLibrary();
    },
  };
}
