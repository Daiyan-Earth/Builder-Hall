export function createExportDialog({
  COMPONENT_REGISTRY, escHtml, finishInlineTextEdit, getComponentDefinition, getCurrentSlide,
  iRuntime, resolveConnectorPts, showToast, state, tools
}) {
  let activeComponentExportAnalysis = null;
  let activeComponentExportBuild = null;
  let activeComponentExportTriggerEl = null;
  let activeComponentExportSeq = 0;
  let activeComponentExportController = null;

  function fmtExportKb(bytes) {
    const n = Math.max(0, Number(bytes) || 0);
    if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(2)} MB`;
    if (n >= 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${n} B`;
  }

  function closeComponentExportModal() {
    if (activeComponentExportController) {
      try { activeComponentExportController.dispose(); } catch {}
      activeComponentExportController = null;
    }
    const modal = document.getElementById('component-export-modal');
    if (modal) {
      modal.classList.remove('open');
      modal.querySelector('.kds-modal-card')?.classList.remove('has-preview');
    }
    activeComponentExportAnalysis = null;
    activeComponentExportBuild = null;
    activeComponentExportSeq++;
    const trigger = activeComponentExportTriggerEl;
    activeComponentExportTriggerEl = null;
    if (trigger && trigger.isConnected && typeof trigger.focus === 'function') {
      requestAnimationFrame(() => { try { trigger.focus(); } catch {} });
    }
  }

  function ensureComponentExportModal() {
    let modal = document.getElementById('component-export-modal');
    if (modal) return modal;
    modal = document.createElement('div');
    modal.id = 'component-export-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'component-export-title');
    modal.innerHTML = `
      <div class="kds-modal-card">
        <div class="kds-modal-head">
          <span id="component-export-title">EXPORT COMPONENT</span>
          <button type="button" data-cexp-close aria-label="Close export dialog">Close</button>
        </div>
        <div class="kds-modal-body">
          <div id="component-export-body"></div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    modal.addEventListener('click', (e) => { if (e.target === modal) closeComponentExportModal(); });
    modal.querySelector('[data-cexp-close]')?.addEventListener('click', closeComponentExportModal);
    modal.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); closeComponentExportModal(); return; }
      if (e.key === 'Tab') {
        const focusables = Array.from(modal.querySelectorAll('button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])')).filter(el => el.offsetParent !== null);
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
    return modal;
  }

  async function downloadActiveComponentExport() {
    const analysis = activeComponentExportAnalysis;
    if (!analysis || analysis.blocked || !analysis.payload || typeof tools.buildStandaloneComponentHtml !== 'function') return;
    const btn = document.getElementById('btn-component-export-download');
    if (btn) { btn.disabled = true; btn.textContent = 'Exporting...'; }
    try {
      const opts = activeComponentExportController?.getOptions?.() || {};
      const out = activeComponentExportBuild || activeComponentExportController?.getCachedBuild?.() || (await tools.buildStandaloneComponentHtml({
        filename: analysis.filename,
        title: analysis.componentName,
        payload: analysis.payload,
        target: opts.target,
        outerBackground: opts.outerBackground,
        includeReset: opts.includeReset,
        assetDecodedBytes: analysis.assetSummary?.embeddedDecodedBytes || 0,
      }));
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([out.html], { type: 'text/html;charset=utf-8' }));
      link.download = out.filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 1500);
      closeComponentExportModal();
      showToast(`EXPORTED ${out.filename.toUpperCase()}`);
    } catch (err) {
      console.error(err);
      showToast('EXPORT FAILED: ' + (err?.message || 'Unable to export component'), 5000);
      if (btn) { btn.disabled = false; btn.textContent = 'Download HTML'; }
    }
  }

  function openLibraryComponentExportModal(type, triggerEl = null) {
    const compHelpers = tools.componentExportHelpers;
    if (!compHelpers || typeof compHelpers.analyzeLibraryComponentExport !== 'function') return;
    const cleanType = String(type || '').trim().toLowerCase();
    const def = getComponentDefinition(cleanType);
    const declRecords = window.KineticComponentManager?.getDeclarativeRecords?.() || [];
    const legacyRecords = window.KineticComponentManager?.getLegacyRecords?.() || [];
    const isLegacyQuarantined = legacyRecords.some(r => r && String(r.type || '').trim().toLowerCase() === cleanType);
    const libRes = compHelpers.analyzeLibraryComponentExport({
      type: cleanType,
      records: declRecords,
      getVisualModel: (t) => window.KineticComponentManager?.getVisualModel?.(t),
      deck: state.deck,
      componentMeta: def ? { type: def.type, name: def.name, category: def.category, version: def.version } : undefined,
      isLegacyQuarantined,
    });
    openComponentExportModal(
      libRes.element || { id: `lib-${cleanType}`, type: cleanType, w: 600, h: 360, data: {} },
      {
        fromLibrary: true,
        triggerEl: triggerEl || document.activeElement,
        precomputedAnalysis: libRes.analysis,
        resolvedDeclarativeRecord: libRes.declarativeRecord,
      },
    );
  }

  function openComponentExportModal(el, opts = {}) {
    if (!el || typeof tools.componentExportHelpers?.analyzeComponentExport !== 'function') return;
    if (state.editingTextId) finishInlineTextEdit();
    activeComponentExportTriggerEl = opts.triggerEl || document.querySelector('#sel-pill button[data-act="export"]') || document.activeElement;
    activeComponentExportBuild = null;
    const seq = ++activeComponentExportSeq;

    const slide = getCurrentSlide();
    const def = getComponentDefinition(el.type);
    const elTypeNorm = String(el.type || '').trim().toLowerCase();
    const declRecords = window.KineticComponentManager?.getDeclarativeRecords?.() || [];
    const legacyRecords = window.KineticComponentManager?.getLegacyRecords?.() || [];
    const isLegacyQuarantined = legacyRecords.some(r => r && String(r.type || '').trim().toLowerCase() === elTypeNorm);

    let declRecord = opts.resolvedDeclarativeRecord || null;
    let invalidDeclError = null;
    if (!opts.precomputedAnalysis && !declRecord && typeof tools.componentExportHelpers?.resolveDeclarativeRecordForExport === 'function') {
      const resolved = tools.componentExportHelpers.resolveDeclarativeRecordForExport({
        type: elTypeNorm,
        records: declRecords,
        getVisualModel: (t) => window.KineticComponentManager?.getVisualModel?.(t),
        componentMeta: def ? { name: def.name, version: def.version } : undefined,
        isLegacyQuarantined,
      });
      if (resolved.status === 'found') declRecord = resolved.record;
      else if (resolved.status === 'invalid') invalidDeclError = resolved.error;
    } else if (!opts.precomputedAnalysis && !declRecord) {
      declRecord = declRecords.find(r => r && String(r.type || '').trim().toLowerCase() === elTypeNorm) || null;
    }

    // Identify variables written by other elements on the deck so we warn honestly.
    const externalVarWriters = [];
    if (!opts.fromLibrary) {
      (state.deck.slides || []).forEach(sl => {
        (sl.elements || []).forEach(other => {
          if (!other || other.id === el.id) return;
          const d = other.data || {};
          if (d.varName) externalVarWriters.push(String(d.varName));
          if (d.scoreVar) externalVarWriters.push(String(d.scoreVar));
          if (d.selectedVar) externalVarWriters.push(String(d.selectedVar));
          if (d.traceVar) externalVarWriters.push(String(d.traceVar));
          if (d.traceYVar) externalVarWriters.push(String(d.traceYVar));
          if (d.costVar) externalVarWriters.push(String(d.costVar));
          if (Array.isArray(other.actions)) {
            other.actions.forEach(a => {
              if (a && (a.type === 'setvar' || a.type === 'addvar') && a.name) externalVarWriters.push(String(a.name));
            });
          }
        });
      });
    }

    const bakedArrowPts = !opts.fromLibrary && el.type === 'arrow' && (el.data?.fromId || el.data?.toId)
      ? resolveConnectorPts(el, slide)
      : null;

    const analysis = opts.precomputedAnalysis || (invalidDeclError
      ? {
          filename: `${elTypeNorm || 'component'}.html`,
          componentName: def?.name || elTypeNorm || 'Custom Component',
          componentType: elTypeNorm || 'unknown',
          format: 'HTML',
          blocked: true,
          blockReason: `Custom declarative component failed strict validation: ${invalidDeclError}`,
          dimensions: { width: Math.max(24, Math.round(Number(el.w) || 600)), height: Math.max(24, Math.round(Number(el.h) || 360)) },
          interactionStatus: { code: 'blocked', label: 'Blocked', detail: `Custom declarative component failed strict validation: ${invalidDeclError}` },
          assetStatus: { code: 'none', label: 'N/A', detail: 'Export blocked before bundling.' },
          assetSummary: { embeddedCount: 0, embeddedDecodedBytes: 0, duplicateCount: 0, externalCount: 0, missingCount: 0, strippedCount: 0 },
          externalDependencies: { hasExternal: false, label: 'None', items: [] },
          unavailableFeatures: [`Custom declarative component failed strict validation: ${invalidDeclError}`],
          warnings: [{ code: 'unknown-component', severity: 'error', message: `Custom declarative component failed strict validation: ${invalidDeclError}` }],
          referencedVars: [],
          payload: null,
        }
      : tools.componentExportHelpers.analyzeComponentExport({
          element: el,
          deck: state.deck,
          currentVars: opts.fromLibrary ? {} : iRuntime.vars,
          componentMeta: def ? { type: def.type, name: def.name, category: def.category, version: def.version } : undefined,
          registeredTypes: Array.from(COMPONENT_REGISTRY.keys()),
          bakedArrowPts,
          declarativeRecord: declRecord,
          isLegacyQuarantined,
          externalVarWriters,
        }));
    activeComponentExportAnalysis = analysis;

    const modal = ensureComponentExportModal();
    const body = modal.querySelector('#component-export-body');
    const badgeCode = analysis.interactionStatus.code || 'preserved';
    const as = analysis.assetSummary || { embeddedCount: 0, embeddedDecodedBytes: 0, externalCount: 0, missingCount: 0, strippedCount: 0, duplicateCount: 0 };
    const assetCountsLine = `${as.embeddedCount} embedded · ${as.externalCount} external${as.missingCount ? ` · ${as.missingCount} missing` : ''}${as.strippedCount ? ` · ${as.strippedCount} stripped` : ''}`;

    const warningsHtml = analysis.warnings.length
      ? `<div class="kds-export-warnings">${analysis.warnings.map(w => `
          <div class="kds-export-warning ${w.severity === 'error' ? 'error' : w.severity === 'info' ? 'info' : ''}">
            <strong>${w.severity === 'error' ? 'BLOCKED' : w.severity === 'info' ? 'INFO' : 'NOTE'}:</strong>
            <span>${escHtml(w.message)}</span>
          </div>
        `).join('')}</div>`
      : '';

    const unavailableHtml = analysis.unavailableFeatures?.length && !analysis.blocked
      ? `<div class="kds-export-unavailable">
          <div class="kds-export-unavailable-title">Unavailable when standalone</div>
          <ul>${analysis.unavailableFeatures.map(item => `<li>${escHtml(item)}</li>`).join('')}</ul>
        </div>`
      : '';

    if (activeComponentExportController) {
      try { activeComponentExportController.dispose(); } catch {}
      activeComponentExportController = null;
    }
    const canPreview = Boolean(!analysis.blocked && analysis.payload && tools.exportPreviewHelpers?.mountComponentExportPreviewController && typeof tools.buildPreviewHtmlWithProbe === 'function');
    const card = modal.querySelector('.kds-modal-card');
    if (card) card.classList.toggle('has-preview', canPreview);

    const controlsBlock = `
      <div class="kds-export-head-row">
        <div style="min-width:0">
          <div style="font-size:18px;font-weight:800;line-height:1.2;overflow-wrap:anywhere">${escHtml(analysis.componentName)}</div>
          <div style="font-family:var(--font-mono);font-size:11px;color:var(--ink-muted);margin-top:3px">${escHtml(analysis.componentType)} · ${analysis.dimensions.width} × ${analysis.dimensions.height}px</div>
        </div>
        <span class="kds-export-badge ${escHtml(badgeCode)}">${escHtml(analysis.interactionStatus.label)}</span>
      </div>
      <div id="kds-exp-target-controls"></div>
      <div class="kds-export-meta-grid">
        <div class="kds-export-stat">
          <div class="kds-export-stat-label">Format &amp; File Size</div>
          <div class="kds-export-stat-val" id="kds-export-size-val">${analysis.blocked ? 'Blocked' : 'Measuring...'}</div>
          <div class="kds-export-stat-detail" id="kds-export-format-detail">Standalone ${escHtml(analysis.format)} · Reset included</div>
        </div>
        <div class="kds-export-stat">
          <div class="kds-export-stat-label">Compatibility</div>
          <div class="kds-export-stat-val">${escHtml(analysis.interactionStatus.label)}</div>
          <div class="kds-export-stat-detail">${escHtml(analysis.interactionStatus.detail)}</div>
        </div>
        <div class="kds-export-stat">
          <div class="kds-export-stat-label">Assets</div>
          <div class="kds-export-stat-val">${escHtml(analysis.assetStatus.label)}</div>
          <div class="kds-export-stat-detail">${escHtml(assetCountsLine)}</div>
        </div>
        <div class="kds-export-stat">
          <div class="kds-export-stat-label">External Dependencies</div>
          <div class="kds-export-stat-val">${escHtml(analysis.externalDependencies.label)}</div>
          <div class="kds-export-stat-detail">${analysis.externalDependencies.hasExternal ? 'Internet needed when opened' : 'Fully offline-capable'}</div>
        </div>
      </div>
      <div class="kds-export-breakdown" id="kds-export-breakdown" style="display:none"></div>
      ${unavailableHtml}
      ${warningsHtml}
    `;

    const actionsBlock = `
      <div class="kds-export-actions">
        <span class="kds-export-filename" id="kds-export-filename" title="${escHtml(analysis.filename)}">${escHtml(analysis.filename)}</span>
        <button type="button" id="btn-component-export-download" class="brutal-btn-orange px-4 py-2 rounded-lg font-mono-code text-xs font-bold" ${analysis.blocked ? 'disabled aria-disabled="true"' : ''}>${analysis.blocked ? 'Export Blocked' : 'Download HTML'}</button>
      </div>
    `;

    body.innerHTML = canPreview
      ? `<div class="kds-exp-layout"><div class="kds-exp-col-controls">${controlsBlock}</div><div class="kds-exp-col-preview" id="kds-exp-preview-host"></div></div>${actionsBlock}`
      : `${controlsBlock}${actionsBlock}`;

    const dlBtn = body.querySelector('#btn-component-export-download');
    dlBtn?.addEventListener('click', downloadActiveComponentExport);
    modal.classList.add('open');
    if (analysis.blocked) modal.querySelector('[data-cexp-close]')?.focus();
    else dlBtn?.focus();

    const renderBuildSummary = (built, targetOpts) => {
      activeComponentExportBuild = built;
      const sizeVal = body.querySelector('#kds-export-size-val');
      const fmtDetail = body.querySelector('#kds-export-format-detail');
      const fileEl = body.querySelector('#kds-export-filename');
      const bdEl = body.querySelector('#kds-export-breakdown');
      const b = built.sizeBreakdown;
      if (sizeVal) sizeVal.textContent = fmtExportKb(b.totalBytes);
      if (fileEl) {
        fileEl.textContent = built.filename;
        fileEl.title = built.filename;
      }
      if (fmtDetail && targetOpts) {
        const prof = tools.exportTargetsHelpers?.getExportTargetProfile?.(targetOpts.target);
        fmtDetail.textContent = `${prof ? prof.label : 'Standalone HTML'} · Reset ${targetOpts.includeReset ? 'included' : 'omitted'}`;
      }
      if (bdEl) {
        const savedBytes =
          Math.max(0, (b.fontBytesBefore || b.fontBytes) - b.fontBytes) +
          Math.max(0, (b.cssBytesBefore || b.cssBytes) - b.cssBytes);
        bdEl.style.display = 'flex';
        bdEl.innerHTML = [
          `<span>Engine <strong>${fmtExportKb(b.engineBytes)}</strong></span>`,
          `<span>Fonts <strong>${fmtExportKb(b.fontBytes)}</strong></span>`,
          `<span>CSS <strong>${fmtExportKb(b.cssBytes)}</strong></span>`,
          `<span>Payload <strong>${fmtExportKb(b.payloadBytes)}</strong></span>`,
          b.assetDecodedBytes ? `<span>Assets <strong>${fmtExportKb(b.assetDecodedBytes)}</strong></span>` : '',
          `<span>Shell/CSP <strong>${fmtExportKb(b.overheadBytes)}</strong></span>`,
          savedBytes > 0 ? `<span>Saved <strong>${fmtExportKb(savedBytes)}</strong></span>` : '',
        ].filter(Boolean).join('');
      }
      if (dlBtn) { dlBtn.disabled = false; dlBtn.textContent = 'Download HTML'; }
    };

    const handleBuildError = (err) => {
      const sizeVal = body.querySelector('#kds-export-size-val');
      if (sizeVal) sizeVal.textContent = 'Unavailable';
      if (dlBtn) { dlBtn.disabled = true; dlBtn.textContent = 'Export Blocked'; }
      showToast('EXPORT PRECHECK FAILED: ' + (err?.message || 'Unable to build HTML'), 4000);
    };

    // Mount interactive preview + target switcher (single cached build per target/options).
    if (canPreview) {
      const controlsHost = body.querySelector('#kds-exp-target-controls');
      const previewHost = body.querySelector('#kds-exp-preview-host');
      const intrinsic = tools.exportPreviewHelpers.computeIntrinsicForPayloadElement(
        { type: el.type, w: el.w, h: el.h, rot: el.rot },
        Boolean(declRecord && declRecord.visualModel),
        Number(declRecord?.visualModel?.width) || undefined,
        Number(declRecord?.visualModel?.height) || undefined,
      );
      activeComponentExportController = tools.exportPreviewHelpers.mountComponentExportPreviewController(
        controlsHost,
        previewHost,
        {
          elementType: String(el.type || 'component'),
          isDeclarative: Boolean(declRecord && declRecord.visualModel),
          intrinsic,
          initialOptions: { target: 'standalone-html' },
          buildCleanHtml: (targetOpts) => tools.buildStandaloneComponentHtml({
            filename: analysis.filename,
            title: analysis.componentName,
            payload: analysis.payload,
            target: targetOpts.target,
            outerBackground: targetOpts.outerBackground,
            includeReset: targetOpts.includeReset,
            assetDecodedBytes: as.embeddedDecodedBytes || 0,
          }),
          buildPreviewSrcdoc: (cleanHtml, nonce) => tools.buildPreviewHtmlWithProbe(cleanHtml, nonce),
          onBuildReady: (built, targetOpts) => {
            if (seq !== activeComponentExportSeq || !modal.classList.contains('open')) return;
            renderBuildSummary(built, targetOpts);
          },
          onBuildError: (err) => {
            if (seq !== activeComponentExportSeq || !modal.classList.contains('open')) return;
            handleBuildError(err);
          },
          formatBytes: fmtExportKb,
        },
      );
    } else if (!analysis.blocked && analysis.payload && typeof tools.buildStandaloneComponentHtml === 'function') {
      tools.buildStandaloneComponentHtml({
        filename: analysis.filename,
        title: analysis.componentName,
        payload: analysis.payload,
        assetDecodedBytes: as.embeddedDecodedBytes || 0,
      }).then((built) => {
        if (seq !== activeComponentExportSeq || !modal.classList.contains('open')) return;
        renderBuildSummary(built, { target: 'standalone-html', includeReset: true });
      }).catch((err) => {
        if (seq !== activeComponentExportSeq || !modal.classList.contains('open')) return;
        handleBuildError(err);
      });
    }
  }
  return { closeComponentExportModal, openComponentExportModal, openLibraryComponentExportModal };
}
