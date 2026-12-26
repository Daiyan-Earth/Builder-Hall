import { openBlockStorage } from './blockStorage.ts';
export function mountMyBlocks({
  BLOCK_CATALOG, BUILTIN_COMPONENT_TYPES, COMPONENT_DISABLED_TYPES, COMPONENT_REGISTRY,
  INTERACTIVE_TYPES, INTERNAL_DECLARATIVE_TOKEN, LEGACY_TYPES,
  appendRegisteredComponentToCatalog, createDeclarativeRuntime, declarativeHelpers, deepClone,
  disposeComponentRuntime, getComponentDefinition, openConfirm,
  openLibraryComponentExportModal, recordHistory, renderAll, renderDeclarativeVisualBlock,
  safeImgSrc, showToast, registerComponent, state
}) {
  const storage = openBlockStorage();
  const listHost = document.getElementById('kds-visual-components-list');
  const countHost = document.getElementById('kds-components-count');
  const statusHost = document.getElementById('kds-components-status');
  const searchInput = document.getElementById('kds-components-search');
  const importInput = document.getElementById('kds-visual-import-file');
  if (!listHost || !window.KineticComponents) return;

  const cloneVisualPart = (part) => {
    if (!part || typeof part !== 'object') return part;
    const copy = { ...part };
    if (Array.isArray(part.actions)) copy.actions = part.actions.map(a => ({ ...a }));
    return copy;
  };
  const cloneVisualModel = (m) => {
    if (!m || typeof m !== 'object') return null;
    return {
      ...m,
      variables: Array.isArray(m.variables) ? m.variables.map(v => ({ ...v })) : [],
      elements: Array.isArray(m.elements) ? m.elements.map(cloneVisualPart) : [],
    };
  };

  function safeType(type) { return /^[a-z][a-z0-9-]{1,63}$/.test(String(type || '')); }
  function isBuiltin(type) { return BUILTIN_COMPONENT_TYPES.has(String(type || '').toLowerCase()); }

  function readStoredLibrary() {
    const declarative = [];
    const legacy = [];
    let migrated = false;
    try {
      const parsed = storage.items;
      if (!Array.isArray(parsed)) return { declarative, legacy, migrated };
      for (const item of parsed.slice(0, 100)) {
        if (!item || typeof item !== 'object' || Array.isArray(item)) { migrated = true; continue; }
        if (item.kind === 'declarative') {
          const res = declarativeHelpers?.validateDeclarativeRecord?.(item);
          if (res?.ok && !isBuiltin(res.value.type)) declarative.push(res.value);
          else migrated = true;
        } else if (item.kind === 'legacy-disabled' || typeof item.source === 'string' || typeof item.legacySource === 'string') {
          const q = declarativeHelpers?.quarantineLegacyRecord?.(item);
          if (q && !isBuiltin(q.type)) {
            legacy.push(q);
            if (item.kind !== 'legacy-disabled' || typeof item.source === 'string') migrated = true;
          } else {
            migrated = true;
          }
        } else if (item.visualModel !== undefined && safeType(item.type) && !isBuiltin(item.type)) {
          const res = declarativeHelpers?.validateDeclarativeRecord?.({
            type: item.type,
            name: item.name,
            version: item.version ?? 1,
            enabled: item.enabled ?? true,
            kind: 'declarative',
            schemaVersion: 1,
            installedAt: item.installedAt || new Date().toISOString(),
            visualModel: item.visualModel,
          });
          if (res?.ok) { declarative.push(res.value); migrated = true; }
        }
      }
    } catch (_) {
      return { declarative: [], legacy: [], migrated: false };
    }
    return { declarative, legacy, migrated };
  }

  const initial = readStoredLibrary();
  // Editing a deck-only block creates a new record, explicitly promoting it
  // to My Blocks. Unrelated library edits must leave imported records local.
  const deckOnly = new WeakSet();
  let records = initial.declarative;
  let legacyRecords = initial.legacy;

  if (records.length + legacyRecords.length !== storage.items.length) storage.protect();

  function commitRecords(next, legacy = legacyRecords) {
    storage.commit([...next.filter(record => !deckOnly.has(record)), ...legacy]);
    records = next;
    legacyRecords = legacy;
  }

  function attemptWrite(action) {
    try { action(); return true; }
    catch (error) { setStatus(error.message, true); return false; }
  }

  function setStatus(message, isError = false) {
    statusHost.textContent = String(message || '');
    statusHost.style.color = isError ? 'var(--danger-ink, #D92626)' : 'var(--ink-muted)';
  }
  function downloadBlob(filename, content, mime) {
    const blob = new Blob([content], { type: mime || 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1200);
  }
  function componentInUse(type) {
    return (state.deck.slides || []).some(slide => (slide.elements || []).some(el => el.type === type));
  }
  function updateEnabledCatalog(type, enabled) {
    const definition = getComponentDefinition(type);
    if (!definition) return false;
    if (enabled) COMPONENT_DISABLED_TYPES.delete(type);
    else COMPONENT_DISABLED_TYPES.add(type);
    const host = document.getElementById('blocks-catalog');
    Array.from(host?.querySelectorAll('[data-component-type]') || []).filter(node => node.dataset.componentType === type).forEach(node => node.remove());
    if (enabled) appendRegisteredComponentToCatalog(definition);
    return true;
  }
  function unregisterCustom(type, switchingDeck = false) {
    type = String(type || '').toLowerCase();
    if (!safeType(type) || isBuiltin(type)) throw new Error('Built-in components cannot be removed.');
    if (!switchingDeck && componentInUse(type)) throw new Error('This component is used on a slide. Remove its instances from all slides before deleting it.');
    if (!COMPONENT_REGISTRY.has(type)) return false;
    COMPONENT_REGISTRY.delete(type); INTERACTIVE_TYPES.delete(type); LEGACY_TYPES.delete(type);
    COMPONENT_DISABLED_TYPES.delete(type);
    const index = BLOCK_CATALOG.findIndex(item => item.type === type); if (index >= 0) BLOCK_CATALOG.splice(index, 1);
    const host = document.getElementById('blocks-catalog');
    Array.from(host?.querySelectorAll('[data-component-type]') || []).find(node => node.dataset.componentType === type)?.remove();
    return true;
  }

  function registerDeclarativeModel(rawModel, options = {}) {
    const validated = declarativeHelpers.validateDeclarativeVisualModel(rawModel, {
      requireType: true,
      defaultType: options.expectedType || rawModel?.type,
    });
    if (!validated.ok) throw new Error(validated.error);
    const m = validated.value;
    if (isBuiltin(m.type)) throw new Error(`Custom components cannot replace built-in component: ${m.type}`);
    if (options.expectedType && m.type !== options.expectedType) {
      throw new Error(`Component mismatch: expected ${options.expectedType}, received ${m.type}.`);
    }
    if (!options.allowReplace && COMPONENT_REGISTRY.has(m.type)) {
      throw new Error(`Component “${m.type}” is already installed.`);
    }
    const cleanSnapshot = cloneVisualModel(m);
    const definition = {
      type: m.type,
      name: m.name,
      description: 'Declarative theme-aware visual component',
      category: 'interactive',
      visualTemplate: true,
      version: m.version || 1,
      width: m.width,
      height: m.height,
      defaultData: () => cloneVisualModel(cleanSnapshot),
      fields: declarativeHelpers.buildDeclarativeFields(cleanSnapshot),
      createRuntime: createDeclarativeRuntime,
      render: renderDeclarativeVisualBlock,
      normalizeData(data, context) {
        const base = cloneVisualModel(cleanSnapshot);
        const incoming = (data && typeof data === 'object' && !Array.isArray(data)) ? data : {};
        const oldParts = new Map((Array.isArray(incoming.elements) ? incoming.elements : []).filter(Boolean).map(p => [p.id, p]));
        const oldVars = new Map((Array.isArray(incoming.variables) ? incoming.variables : []).filter(Boolean).map(v => [v.name, v]));
        const mergedElements = base.elements.map(part => {
          const prev = oldParts.get(part.id);
          if (!prev || typeof prev !== 'object') return part;
          const candidate = { ...part };
          if (typeof prev.text === 'string') candidate.text = prev.text;
          if (typeof prev.placeholder === 'string') candidate.placeholder = prev.placeholder;
          if (typeof prev.alt === 'string') candidate.alt = prev.alt;
          if (typeof prev.src === 'string') candidate.src = safeImgSrc(prev.src);
          if (typeof prev.hidden === 'boolean') candidate.hidden = prev.hidden;
          if (typeof prev.min === 'number' && Number.isFinite(prev.min)) candidate.min = prev.min;
          if (typeof prev.max === 'number' && Number.isFinite(prev.max)) candidate.max = prev.max;
          if (typeof prev.value === 'string' || typeof prev.value === 'number' || typeof prev.value === 'boolean') candidate.value = prev.value;
          return candidate;
        });
        const mergedVariables = base.variables.map(v => {
          const prev = oldVars.get(v.name);
          if (!prev || typeof prev !== 'object') return v;
          if (typeof prev.value === 'string' || typeof prev.value === 'number' || typeof prev.value === 'boolean') {
            return { name: v.name, value: prev.value };
          }
          return v;
        });
        const outModel = {
          ...base,
          title: typeof incoming.title === 'string' ? incoming.title.slice(0, 160) : base.title,
          subtitle: typeof incoming.subtitle === 'string' ? incoming.subtitle.slice(0, 4000) : base.subtitle,
          elements: mergedElements,
          variables: mergedVariables,
        };
        const checked = declarativeHelpers.validateDeclarativeVisualModel(outModel, { requireType: true, defaultType: base.type });
        const finalData = checked.ok ? checked.value : base;
        return {
          ...finalData,
          __visualOverrides: Array.isArray(incoming.__visualOverrides)
            ? incoming.__visualOverrides.filter(k => typeof k === 'string' && k.length <= 128).slice(0, 500)
            : [],
        };
      },
      serialize(element) {
        return { data: deepClone(element.data || {}) };
      },
    };
    // Prepare imported definitions without mutating the live registry or catalog.
    if (options.prepareOnly) return registerComponent(definition, { replace: true, prepareOnly: true });
    if (options.activate) return registerComponent(definition);
    options.beforeRegister?.(cleanSnapshot);
    window.KineticComponents.register(definition, {
      replace: !!options.allowReplace,
      __internalToken: INTERNAL_DECLARATIVE_TOKEN,
    });
    return { model: cleanSnapshot, definition: window.KineticComponents.get(m.type) };
  }

  function getUsedComponentTypes() {
    const used = new Set();
    (state.deck.slides || []).forEach(slide => (slide.elements || []).forEach(el => { if (el?.type) used.add(el.type); }));
    return used;
  }

  function upsertDeclarativeRecord(model, enabled = true, legacy = legacyRecords) {
    const old = records.find(item => item.type === model.type);
    const recRes = declarativeHelpers.validateDeclarativeRecord({
      type: model.type,
      name: model.name,
      version: model.version || 1,
      enabled: !!enabled,
      kind: 'declarative',
      schemaVersion: declarativeHelpers.DECLARATIVE_SCHEMA_VERSION,
      installedAt: old?.installedAt || new Date().toISOString(),
      visualModel: cloneVisualModel(model),
    });
    if (!recRes.ok) throw new Error(recRes.error);
    commitRecords([...records.filter(item => item.type !== model.type), recRes.value], legacy);
    return recRes.value;
  }

  function definitions() { return window.KineticComponents.list().filter(item => !isBuiltin(item.type)); }

  function renderComponentList() {
    if (!listHost) return;
    const query = String(searchInput?.value || '').trim().toLowerCase();
    const all = definitions();
    const shown = all.filter(item => !query || `${item.name} ${item.type} ${item.description || ''}`.toLowerCase().includes(query));
    const shownLegacy = legacyRecords.filter(item => !query || `${item.name} ${item.type} legacy`.toLowerCase().includes(query));
    countHost.textContent = String(all.length + legacyRecords.length);
    if (!shown.length && !shownLegacy.length) {
      const empty = document.createElement('div'); empty.className = 'rounded-lg border border-dashed border-subtle p-4 text-center text-[10px] text-muted';
      empty.textContent = (all.length || legacyRecords.length) ? 'No components match your search.' : 'No custom components yet. Create your first reusable block above.';
      listHost.replaceChildren(empty); return;
    }
    const usedTypes = getUsedComponentTypes();
    const recordMap = new Map(records.map(item => [item.type, item]));
    const frag = document.createDocumentFragment();
    shown.forEach(definition => {
      const record = recordMap.get(definition.type);
      const enabled = record ? record.enabled !== false : !COMPONENT_DISABLED_TYPES.has(definition.type);
      const inUse = usedTypes.has(definition.type);
      const row = document.createElement('article');
      row.className = 'rounded-lg border border-subtle bg-soft p-2.5 grid gap-2';
      const head = document.createElement('div'); head.className = 'flex items-start gap-2';
      const icon = document.createElement('div'); icon.className = 'w-8 h-8 rounded-md bg-cream border border-subtle flex items-center justify-center text-lg'; icon.textContent = '▦';
      const meta = document.createElement('div'); meta.className = 'min-w-0 flex-1';
      const name = document.createElement('div'); name.className = 'font-bold text-[11px] break-words'; name.textContent = definition.name;
      const detail = document.createElement('div'); detail.className = 'text-[9px] text-muted mt-0.5 break-all'; detail.textContent = `${definition.type} · v${definition.version}${inUse ? ' · Used in this deck' : ''}`;
      meta.append(name, detail);
      const state = document.createElement('span'); state.className = 'text-[8px] font-bold'; state.style.color = enabled ? 'var(--success-ink, #15803D)' : 'var(--accent-orange-ink, #9a6700)'; state.textContent = enabled ? 'READY' : 'HIDDEN';
      head.append(icon, meta, state);
      const actions = document.createElement('div'); actions.className = 'grid grid-cols-2 gap-1.5';
      const edit = document.createElement('button'); edit.type = 'button'; edit.className = 'brutal-btn bg-cream rounded px-2 py-1.5 text-[9px] font-bold'; edit.textContent = 'EDIT DESIGN';
      const editable = !!(record?.visualModel && Array.isArray(record.visualModel.elements));
      edit.disabled = !editable; edit.title = editable ? 'Reopen this component in the visual builder' : 'This component cannot be edited visually';
      edit.addEventListener('click', () => { try { window.KineticVisualBuilder?.edit(definition.type); } catch (error) { setStatus(error.message || String(error), true); } });
      const insert = document.createElement('button'); insert.type = 'button'; insert.className = 'brutal-btn-orange rounded px-2 py-1.5 text-[9px] font-bold'; insert.textContent = '＋ INSERT'; insert.disabled = !enabled;
      insert.addEventListener('click', () => { try { window.KineticComponents.add(definition.type); showToast(`${definition.name.toUpperCase()} ADDED`); } catch (error) { setStatus(error.message || String(error), true); } });
      const toggle = document.createElement('button'); toggle.type = 'button'; toggle.className = 'brutal-btn bg-cream rounded px-2 py-1.5 text-[9px] font-bold'; toggle.textContent = enabled ? 'HIDE FROM BLOCKS' : 'SHOW IN BLOCKS';
      toggle.addEventListener('click', () => {
        const next = !enabled;
        if (record?.visualModel && !attemptWrite(() => upsertDeclarativeRecord(record.visualModel, next))) return;
        updateEnabledCatalog(definition.type, next);
        renderComponentList();
        setStatus(`${definition.name} ${next ? 'is available in' : 'is hidden from'} the Blocks catalog.`);
      });
      const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'brutal-btn bg-cream rounded px-2 py-1.5 text-[9px] font-bold text-[#D92626]'; remove.textContent = 'DELETE'; remove.disabled = inUse;
      remove.title = inUse ? 'Remove this component from all slides before deleting it' : 'Delete this reusable component';
      remove.addEventListener('click', () => {
        try {
          if (componentInUse(definition.type)) throw new Error('Remove slide instances first.');
          commitRecords(records.filter(item => item.type !== definition.type));
          unregisterCustom(definition.type);
          renderComponentList(); setStatus(`${definition.name} deleted from your component library.`);
        } catch (error) { setStatus(error.message || String(error), true); }
      });
      const duplicate = document.createElement('button'); duplicate.type = 'button'; duplicate.className = 'brutal-btn bg-cream rounded px-2 py-1.5 text-[9px] font-bold'; duplicate.textContent = 'DUPLICATE';
      duplicate.disabled = !editable; duplicate.title = editable ? 'Create an editable copy of this component' : 'This component cannot be duplicated visually';
      duplicate.addEventListener('click', () => { try { window.KineticVisualBuilder?.duplicate(definition.type); } catch (error) { setStatus(error.message || String(error), true); } });
      const exportBtn = document.createElement('button'); exportBtn.type = 'button'; exportBtn.className = 'brutal-btn bg-cream rounded px-2 py-1.5 text-[9px] font-bold'; exportBtn.textContent = 'EXPORT HTML';
      exportBtn.dataset.exportComponent = definition.type;
      exportBtn.title = 'Export this saved component as standalone, portable, or Canva HTML without inserting it';
      exportBtn.addEventListener('click', () => {
        try { openLibraryComponentExportModal(definition.type, exportBtn); }
        catch (error) { setStatus(error?.message || String(error), true); }
      });
      const useNote = document.createElement('div'); useNote.className = 'text-[8px] text-muted'; useNote.textContent = inUse ? 'This component is currently used by one or more slides.' : 'Declarative JSON component — reusable on any slide.';
      actions.append(edit, insert, duplicate, exportBtn, toggle, remove);
      row.append(head, actions, useNote); frag.appendChild(row);
    });

    shownLegacy.forEach(legacy => {
      const row = document.createElement('article');
      row.className = 'rounded-lg border border-dashed border-[#D92626]/60 bg-soft p-2.5 grid gap-2';
      row.dataset.legacyComponent = legacy.type;
      const head = document.createElement('div'); head.className = 'flex items-start gap-2';
      const icon = document.createElement('div'); icon.className = 'w-8 h-8 rounded-md bg-cream border border-subtle flex items-center justify-center text-sm font-bold'; icon.textContent = '!';
      const meta = document.createElement('div'); meta.className = 'min-w-0 flex-1';
      const name = document.createElement('div'); name.className = 'font-bold text-[11px] break-words'; name.textContent = legacy.name;
      const detail = document.createElement('div'); detail.className = 'text-[9px] text-muted mt-0.5 break-all'; detail.textContent = `${legacy.type} · Legacy JS disabled`;
      meta.append(name, detail);
      const state = document.createElement('span'); state.className = 'text-[8px] font-bold'; state.style.color = 'var(--danger-ink, #D92626)'; state.textContent = 'DISABLED';
      head.append(icon, meta, state);
      const reason = document.createElement('div'); reason.className = 'text-[9px] text-muted leading-snug'; reason.textContent = legacy.reason;
      const actions = document.createElement('div'); actions.className = 'grid grid-cols-2 gap-1.5';
      if (legacy.recoverable && legacy.recoveredModel) {
        const recover = document.createElement('button'); recover.type = 'button'; recover.className = 'brutal-btn-orange rounded px-2 py-1.5 text-[9px] font-bold col-span-2'; recover.textContent = 'RECOVER VISUAL DESIGN';
        recover.addEventListener('click', () => {
          try {
            const modelToInstall = { ...legacy.recoveredModel, type: legacy.type, name: legacy.name, version: legacy.version || 1 };
            const { model } = registerDeclarativeModel(modelToInstall, {
              expectedType: legacy.type, allowReplace: true,
              beforeRegister: m => upsertDeclarativeRecord(m, true, legacyRecords.filter(x => x.type !== legacy.type)),
            });
            updateEnabledCatalog(model.type, true);
            renderComponentList();
            setStatus(`Recovered “${model.name}” as a safe declarative component.`);
          } catch (error) { setStatus(error?.message || String(error), true); }
        });
        actions.append(recover);
      }
      const backup = document.createElement('button'); backup.type = 'button'; backup.className = 'brutal-btn bg-cream rounded px-2 py-1.5 text-[9px] font-bold'; backup.textContent = 'DOWNLOAD BACKUP';
      backup.addEventListener('click', () => {
        downloadBlob(`${legacy.type}-legacy-backup.js.txt`, legacy.legacySource || '', 'text/plain;charset=utf-8');
        setStatus(`Downloaded inactive backup for “${legacy.name}”.`);
      });
      const del = document.createElement('button'); del.type = 'button'; del.className = 'brutal-btn bg-cream rounded px-2 py-1.5 text-[9px] font-bold text-[#D92626]'; del.textContent = 'DELETE';
      del.addEventListener('click', () => {
        if (!attemptWrite(() => commitRecords(records, legacyRecords.filter(x => x.type !== legacy.type)))) return;
        renderComponentList();
        setStatus(`Removed quarantined legacy component “${legacy.name}”.`);
      });
      actions.append(backup, del);
      row.append(head, reason, actions);
      frag.appendChild(row);
    });

    listHost.replaceChildren(frag);
  }

  function exportLibrary() {
    const components = records.map(rec => ({
      type: rec.type,
      name: rec.name,
      version: rec.version,
      enabled: rec.enabled !== false,
      kind: 'declarative',
      schemaVersion: declarativeHelpers.DECLARATIVE_SCHEMA_VERSION,
      installedAt: rec.installedAt,
      visualModel: cloneVisualModel(rec.visualModel),
    }));
    if (!components.length) { setStatus('Create a declarative component before exporting your library.', true); return; }
    const pack = {
      format: declarativeHelpers.DECLARATIVE_LIBRARY_FORMAT,
      packageVersion: declarativeHelpers.DECLARATIVE_LIBRARY_VERSION,
      createdAt: new Date().toISOString(),
      components,
    };
    downloadBlob('kinetic-visual-components.kds-components.json', JSON.stringify(pack, null, 2), 'application/json;charset=utf-8');
    setStatus(`Exported ${components.length} declarative component${components.length === 1 ? '' : 's'}.`);
  }

  function importLibraryFile(file) {
    const reader = new FileReader();
    reader.onerror = () => setStatus('Could not read the selected component library.', true);
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '').replace(/^\uFEFF/, ''));
        const checked = declarativeHelpers.validateComponentLibraryImport(parsed);
        if (!checked.ok) throw new Error(checked.error);
        const { declarative, legacy } = checked.value;
        let installedCount = 0;
        let quarantinedCount = 0;
        const skipped = [];
        const used = new Set([...COMPONENT_REGISTRY.keys(), ...records.map(r => r.type), ...legacyRecords.map(r => r.type)]);
        const available = item => {
          if (isBuiltin(item.type) || used.has(item.type)) {
            skipped.push(item.type);
            return false;
          }
          used.add(item.type);
          return true;
        };
        const additions = declarative.filter(available);
        const quarantined = legacy.filter(available);
        if (additions.length || quarantined.length) {
          commitRecords([...records, ...additions], [...legacyRecords, ...quarantined]);
        }
        for (const item of additions) {
          registerDeclarativeModel(item.visualModel, { expectedType: item.type });
          updateEnabledCatalog(item.type, item.enabled !== false);
          installedCount++;
        }
        quarantinedCount = quarantined.length;
        renderComponentList();
        const parts = [];
        if (installedCount) parts.push(`Imported ${installedCount} declarative component${installedCount === 1 ? '' : 's'}`);
        if (quarantinedCount) parts.push(`Quarantined ${quarantinedCount} legacy JS component${quarantinedCount === 1 ? '' : 's'} (execution disabled)`);
        if (skipped.length) parts.push(`Skipped ${skipped.join(', ')}`);
        setStatus(parts.join('. ') || 'No new components were imported.', !installedCount && quarantinedCount > 0);
      } catch (error) { setStatus(error?.message || String(error), true); }
      importInput.value = '';
    };
    reader.readAsText(file);
  }

  function getVisualModel(type) {
    const record = records.find(item => item.type === type);
    if (record?.visualModel && Array.isArray(record.visualModel.elements)) return cloneVisualModel(record.visualModel);
    return null;
  }

  function reconcileVisualInstances(type, nextModel, nextVersion, previousModel = null) {
    const overridesFor = (oldData) => new Set(Array.isArray(oldData.__visualOverrides) ? oldData.__visualOverrides : []);
    const previousParts = new Map((previousModel?.elements || []).map(part => [part.id, part]));
    const previousVars = new Map((previousModel?.variables || []).map(variable => [variable.name, variable]));
    const sameValue = (a, b) => {
      if (Object.is(a, b)) return true;
      if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
      if (Array.isArray(a) || Array.isArray(b)) {
        if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
        for (let i = 0; i < a.length; i++) if (!sameValue(a[i], b[i])) return false;
        return true;
      }
      const ak = Object.keys(a), bk = Object.keys(b);
      if (ak.length !== bk.length) return false;
      for (let i = 0; i < ak.length; i++) {
        const k = ak[i];
        if (!Object.prototype.hasOwnProperty.call(b, k) || !sameValue(a[k], b[k])) return false;
      }
      return true;
    };
    let changed = 0;
    (state.deck.slides || []).forEach(slide => (slide.elements || []).forEach(el => {
      if (el.type !== type) return;
      const oldData = el.data || {};
      const oldOverrides = overridesFor(oldData);
      const oldParts = new Map((oldData.elements || []).map(part => [part.id, part]));
      const oldVars = new Map((oldData.variables || []).map(variable => [variable.name, variable]));
      const nextElements = (nextModel.elements || []).map(template => {
        const part = cloneVisualPart(template);
        const oldPart = oldParts.get(template.id);
        const previousPart = previousParts.get(template.id);
        if (oldPart) Object.keys(template).forEach(key => {
          const overrideKey = `part:${template.id}:${key}`;
          const explicitlyOverridden = oldOverrides.has(overrideKey);
          const differsFromPreviousTemplate = previousPart && Object.prototype.hasOwnProperty.call(oldPart, key) && Object.prototype.hasOwnProperty.call(previousPart, key) && !sameValue(oldPart[key], previousPart[key]);
          if ((explicitlyOverridden || differsFromPreviousTemplate) && Object.prototype.hasOwnProperty.call(oldPart, key)) {
            const val = oldPart[key];
            part[key] = (val && typeof val === 'object') ? deepClone(val) : val;
            oldOverrides.add(overrideKey);
          }
        });
        return part;
      });
      const nextVariables = (nextModel.variables || []).map(template => {
        const variable = { ...template };
        const oldVariable = oldVars.get(template.name);
        const previousVariable = previousVars.get(template.name);
        if (oldVariable && (oldOverrides.has(`variable:${template.name}:value`) || (previousVariable && !sameValue(oldVariable.value, previousVariable.value)))) {
          const val = oldVariable.value;
          variable.value = (val && typeof val === 'object') ? deepClone(val) : val;
          oldOverrides.add(`variable:${template.name}:value`);
        }
        return variable;
      });
      const titleIsCustom = oldOverrides.has('meta:title') || (previousModel && oldData.title !== undefined && oldData.title !== previousModel.title);
      const subtitleIsCustom = oldOverrides.has('meta:subtitle') || (previousModel && oldData.subtitle !== undefined && oldData.subtitle !== previousModel.subtitle);
      const nextData = { ...deepClone(oldData), ...deepClone(nextModel), width: nextModel.width, height: nextModel.height, elements: nextElements, variables: nextVariables };
      if (titleIsCustom) { nextData.title = oldData.title; oldOverrides.add('meta:title'); }
      if (subtitleIsCustom) { nextData.subtitle = oldData.subtitle; oldOverrides.add('meta:subtitle'); }
      nextData.__visualOverrides = Array.from(oldOverrides);
      el.data = nextData;
      el.componentVersion = nextVersion;
      disposeComponentRuntime(el.id, 'component-template-updated');
      changed++;
    }));
    return changed;
  }

  function loadStoredComponents() {
    let loaded = 0;
    const failed = [];
    records.forEach(record => {
      if (!record?.visualModel || COMPONENT_REGISTRY.has(record.type) || isBuiltin(record.type)) return;
      try {
        registerDeclarativeModel(record.visualModel, { expectedType: record.type });
        updateEnabledCatalog(record.type, record.enabled !== false);
        loaded++;
      } catch (error) { failed.push(`${record.name || record.type}: ${error.message}`); }
    });
    renderComponentList();
    if (storage.locked) setStatus('Some saved records could not be read. The component library is read-only to preserve your data.', true);
    else if (failed.length) setStatus(`Loaded ${loaded}; ${failed.length} component(s) failed validation: ${failed.join(' · ')}`, true);
    else if (legacyRecords.length) setStatus(`Loaded ${loaded} declarative component${loaded === 1 ? '' : 's'}. ${legacyRecords.length} legacy JS component${legacyRecords.length === 1 ? ' is' : 's are'} disabled until recovered or rebuilt.`, true);
    else if (loaded) setStatus(`Restored ${loaded} reusable component${loaded === 1 ? '' : 's'} from this browser.`);
    else setStatus('Your component library is ready. Create your first component.');
  }

  document.getElementById('kds-open-visual-builder')?.addEventListener('click', () => window.KineticVisualBuilder?.create());
  document.getElementById('kds-visual-export')?.addEventListener('click', exportLibrary);
  document.getElementById('kds-visual-import')?.addEventListener('click', () => importInput.click());
  importInput?.addEventListener('change', () => {
    const file = importInput.files?.[0]; if (!file) return;
    openConfirm('Import Visual Component Library?', `Validate and import declarative components from “${file.name}”. Legacy JavaScript execution is disabled.`, () => importLibraryFile(file));
  });
  searchInput?.addEventListener('input', renderComponentList);

  loadStoredComponents();
  window.KineticComponentManager = Object.freeze({
    refresh: renderComponentList,
    exportPackage: exportLibrary,
    getVisualModel,
    getDeclarativeRecords: types => records.filter(r => !types || types.has(r.type)).map(r => deepClone(r)),
    getLegacyRecords: () => legacyRecords.map(r => deepClone(r)),
    installVisualModel(visualModel) {
      const { model, definition } = registerDeclarativeModel(visualModel, { beforeRegister: m => upsertDeclarativeRecord(m, true) });
      updateEnabledCatalog(model.type, true);
      renderComponentList();
      setStatus(`Saved “${definition.name}” to your component library and the interactive catalog.`);
      return model.type;
    },
    installVisualSource(_source, visualModel = null) {
      if (!visualModel) throw new Error('Legacy JavaScript component execution is disabled. Provide a declarative visual model.');
      return this.installVisualModel(visualModel);
    },
    restoreVisualSnapshot(type, snapshot) {
      if (!snapshot || !snapshot.model) throw new Error('The component history snapshot is missing a declarative visual model.');
      const { definition } = registerDeclarativeModel(snapshot.model, {
        expectedType: type, allowReplace: true, beforeRegister: m => upsertDeclarativeRecord(m, snapshot.enabled !== false),
      });
      updateEnabledCatalog(type, snapshot.enabled !== false);
      renderComponentList();
      return definition;
    },
    updateVisualModel(type, visualModel) {
      const existing = records.find(item => item.type === type);
      if (!existing) throw new Error('This saved visual component could not be found in your library.');
      const previousModel = existing.visualModel ? cloneVisualModel(existing.visualModel) : null;
      const inUse = componentInUse(type);
      const deckBefore = inUse ? deepClone(state.deck) : null;
      const { model: nextModel, definition } = registerDeclarativeModel(visualModel, {
        expectedType: type, allowReplace: true, beforeRegister: m => upsertDeclarativeRecord(m, existing.enabled !== false),
      });
      const changed = inUse ? reconcileVisualInstances(type, nextModel, definition.version, previousModel) : 0;
      if (changed) recordHistory('Update Component Template', deckBefore, {
        componentChange: {
          type,
          before: { model: previousModel, enabled: existing.enabled !== false },
          after: { model: nextModel, enabled: existing.enabled !== false }
        }
      });
      updateEnabledCatalog(type, existing.enabled !== false);
      renderComponentList();
      if (changed) { try { renderAll(); } catch (error) { console.warn('Component update rendered with a warning:', error); } }
      setStatus(`Updated “${definition.name}”. ${changed} existing instance${changed === 1 ? '' : 's'} synchronized; per-instance customizations preserved.`);
      return type;
    },
    updateVisualSource(type, _source, visualModel) {
      if (!visualModel) throw new Error('Legacy JavaScript component execution is disabled. Provide a declarative visual model.');
      return this.updateVisualModel(type, visualModel);
    },
  });

  // Library reads (including rename and duplicate) must not change the active deck.
  function prepare(components, referenced) {
    const definitions = new Map();
    const embedded = [];
    const installed = new Map();
    const outgoing = new Set();
    for (const record of records) {
      if (deckOnly.has(record)) outgoing.add(record.type);
      else installed.set(record.type, record);
    }
    const reserved = new Set([...installed.keys(), ...referenced, ...legacyRecords.map(r => r.type)]);
    for (const record of components) {
      const original = record.type;
      if (isBuiltin(original) || !referenced.has(original)) continue;
      if (definitions.has(original)) throw new Error('Duplicate embedded block: ' + original);
      const existing = installed.get(original);
      if (existing && JSON.stringify(existing.visualModel) === JSON.stringify(record.visualModel)) {
        definitions.set(original, getComponentDefinition(original));
        embedded.push(record);
        continue;
      }
      // A divergent library definition stays installed. Give the embedded
      // design a stable, collision-free type and remap its instances together.
      let local = record;
      if (existing || legacyRecords.some(r => r.type === original)) {
        let suffix = 1, type;
        do { type = original.slice(0, 46) + '-deck-' + suffix++; }
        while (reserved.has(type) || isBuiltin(type));
        reserved.add(type);
        local = { ...record, type, visualModel: { ...record.visualModel, type } };
      }
      const descriptor = registerDeclarativeModel(local.visualModel, {
        expectedType: local.type, allowReplace: true, prepareOnly: true,
      });
      definitions.set(original, descriptor);
      embedded.push(local);
    }
    return { definitions, embedded, outgoing };
  }

  function activate(components = []) {
    const previous = records.filter(record => deckOnly.has(record));
    if (!previous.length && !components.length) return;
    for (const record of previous) unregisterCustom(record.type, true);
    records = records.filter(record => !deckOnly.has(record));
    for (const record of components) {
      if (COMPONENT_REGISTRY.has(record.type) || isBuiltin(record.type)) continue;
      registerDeclarativeModel(record.visualModel, { expectedType: record.type, activate: true });
      deckOnly.add(record);
      records.push(record);
      updateEnabledCatalog(record.type, record.enabled !== false);
    }
    renderComponentList();
  }

  return { prepare, activate };
}
