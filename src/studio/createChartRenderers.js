export function createChartRenderers({
  buildElementContent, clamp, compileGraphExpr, displayText, ensureRuntime, escHtml, graphFmt,
  graphNiceStep, isComponentOnly, netLayout, netModel, netShortestPath, normalizeVizColorMode,
  paintCodeWalk, readable, resolveVizColor, runActions, sanitizeSafeColor, scheduleMountRaf,
  syncLiveBindings, state
}) {
  function renderChartBlockComponent(el, container, context = {}) {
    const d = el.data || {};
    const rt = ensureRuntime(el);
    container.innerHTML = '';
    {
      const rawItems = d.items || [];
      const items = rawItems.map((it, i) => {
        const resolved = parseFloat(displayText(it.value ?? 0));
        return {
          label: it.label || '',
          val: Number.isFinite(resolved) ? resolved : 0,
          pval: Number.isFinite(resolved) ? Math.max(0, resolved) : 0,
          note: it.note || '',
          color: it.color || '',
          colorMode: it.colorMode || '',
          resolvedColor: resolveVizColor(it.color, it.colorMode, i),
          hasCustomColor: normalizeVizColorMode(it.color, it.colorMode) !== 'auto'
        };
      });
      const mode = rt.chartType || d.chartType || 'bar';
      const activeIdx = clamp(rt.activeIdx ?? 0, 0, Math.max(0, items.length - 1));
      const maxVal = Math.max(1, ...items.map(i => i.val));
      const minVal = Math.min(0, ...items.map(i => i.val));
      const rangeVal = (maxVal - minVal) || 1;
      const sumVal = items.reduce((s, i) => s + i.pval, 0) || 1;
      const unit = d.unit ?? '';
      const showVals = d.showValues !== false;
      const seriesMode = normalizeVizColorMode(d.seriesColor, d.seriesColorMode);
      const highlightMode = normalizeVizColorMode(d.highlightColor, d.highlightColorMode);
      const seriesBaseCol = seriesMode !== 'auto' ? resolveVizColor(d.seriesColor, seriesMode, 1) : 'var(--ink-black)';
      const highlightCol = highlightMode !== 'auto' ? resolveVizColor(d.highlightColor, highlightMode, 0) : 'var(--viz-series-1)';
      const useItemCols = !!d.useItemColors;
      const W = 560, H = 220;

      let svgMarkup = '';
      if (!items.length) {
        svgMarkup = `<text x="280" y="110" text-anchor="middle" font-size="14" fill="var(--ink-muted)">Add data points in CONTENT</text>`;
      } else if (mode === 'bar') {
        const padL = 36, padR = 20, padT = 26, padB = 34;
        const plotW = W - padL - padR, plotH = H - padT - padB;
        const slot = plotW / items.length;
        const zeroY = padT + plotH * (maxVal / rangeVal);
        const barW = Math.min(72, slot * 0.62);
        const grid = [0.25, 0.5, 0.75, 1].map(f => {
          const gy = padT + plotH * (1 - f);
          return `<line x1="${padL}" y1="${gy.toFixed(1)}" x2="${W - padR}" y2="${gy.toFixed(1)}" stroke="var(--surface-border)" stroke-dasharray="4 4" stroke-width="1"/>`;
        }).join('');
        const bars = items.map((it, i) => {
          const bh = it.val === 0 ? 0 : Math.max(3, (Math.abs(it.val) / rangeVal) * plotH);
          const bx = padL + i * slot + (slot - barW) / 2;
          const by = it.val >= 0 ? zeroY - bh : zeroY;
          const isAct = i === activeIdx;
          const fillCol = (it.hasCustomColor || useItemCols) ? it.resolvedColor : (isAct ? highlightCol : seriesBaseCol);
          return `
            <g class="w-ch-pt cursor-pointer" data-cidx="${i}">
              <rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" rx="6"
                fill="${fillCol}" stroke="var(--ink-black)" stroke-width="${isAct ? 2.2 : 1.5}" opacity="${isAct ? 1 : 0.85}"/>
              ${showVals ? `<text x="${(bx + barW / 2).toFixed(1)}" y="${(it.val >= 0 ? by - 7 : by + bh + 14).toFixed(1)}" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="12" font-weight="700" fill="${isAct ? highlightCol : 'var(--ink-black)'}">${escHtml(it.val + unit)}</text>` : ''}
              <text x="${(bx + barW / 2).toFixed(1)}" y="${H - 10}" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="11" font-weight="700" fill="var(--ink-black)">${escHtml(it.label.slice(0, 14))}</text>
            </g>`;
        }).join('');
        svgMarkup = `${grid}<line x1="${padL}" y1="${zeroY}" x2="${W - padR}" y2="${zeroY}" stroke="var(--ink-black)" stroke-width="2"/>${bars}`;
      } else if (mode === 'hbar') {
        const padL = 104, padR = 64, padT = 14, padB = 14;
        const plotW = W - padL - padR, plotH = H - padT - padB;
        const slot = plotH / items.length;
        const barH = Math.min(30, slot * 0.64);
        const zeroX = padL + plotW * ((0 - minVal) / rangeVal);
        const rows = items.map((it, i) => {
          const bw = it.val === 0 ? 0 : Math.max(3, (Math.abs(it.val) / rangeVal) * plotW);
          const by = padT + i * slot + (slot - barH) / 2;
          const bx = it.val >= 0 ? zeroX : zeroX - bw;
          const isAct = i === activeIdx;
          const fillCol = (it.hasCustomColor || useItemCols) ? it.resolvedColor : (isAct ? highlightCol : seriesBaseCol);
          return `
            <g class="w-ch-pt cursor-pointer" data-cidx="${i}">
              <rect x="${padL - 100}" y="${(padT + i * slot).toFixed(1)}" width="${W - padL + 100 - 4}" height="${slot.toFixed(1)}" fill="transparent"/>
              <text x="${padL - 8}" y="${(by + barH / 2 + 4).toFixed(1)}" text-anchor="end" font-family="JetBrains Mono, monospace" font-size="11" font-weight="700" fill="var(--ink-black)">${escHtml(it.label.slice(0, 12))}</text>
              <rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${bw.toFixed(1)}" height="${barH.toFixed(1)}" rx="5"
                fill="${fillCol}" stroke="var(--ink-black)" stroke-width="${isAct ? 2.2 : 1.5}" opacity="${isAct ? 1 : 0.85}"/>
              ${showVals ? `<text x="${(it.val >= 0 ? bx + bw + 7 : bx - 7).toFixed(1)}" y="${(by + barH / 2 + 4).toFixed(1)}" text-anchor="${it.val >= 0 ? 'start' : 'end'}" font-family="JetBrains Mono, monospace" font-size="12" font-weight="700" fill="${isAct ? highlightCol : 'var(--ink-black)'}">${escHtml(it.val + unit)}</text>` : ''}
            </g>`;
        }).join('');
        svgMarkup = `<line x1="${zeroX.toFixed(1)}" y1="${padT - 4}" x2="${zeroX.toFixed(1)}" y2="${H - padB + 4}" stroke="var(--ink-black)" stroke-width="2"/>${rows}`;
      } else if (mode === 'line' || mode === 'area') {
        const padL = 44, padR = 44, padT = 30, padB = 34;
        const plotW = W - padL - padR, plotH = H - padT - padB;
        const pts = items.map((it, i) => {
          const px = items.length === 1 ? padL + plotW / 2 : padL + (i / (items.length - 1)) * plotW;
          const py = padT + plotH - ((it.val - minVal) / rangeVal) * plotH;
          return { ...it, px, py, i };
        });
        const polyPts = pts.map(p => `${p.px.toFixed(1)},${p.py.toFixed(1)}`).join(' ');
        const areaPts = `${pts[0].px.toFixed(1)},${padT + plotH} ${polyPts} ${pts[pts.length - 1].px.toFixed(1)},${padT + plotH}`;
        const grid = [0.25, 0.5, 0.75, 1].map(f => {
          const gy = padT + plotH * (1 - f);
          return `<line x1="${padL - 12}" y1="${gy.toFixed(1)}" x2="${W - padR + 12}" y2="${gy.toFixed(1)}" stroke="var(--surface-border)" stroke-dasharray="4 4" stroke-width="1"/>`;
        }).join('');
        const nodes = pts.map(p => {
          const isAct = p.i === activeIdx;
          const dotCol = (p.hasCustomColor || useItemCols) ? p.resolvedColor : (isAct ? highlightCol : 'var(--bg-cream)');
          return `
            <g class="w-ch-pt cursor-pointer" data-cidx="${p.i}">
              <circle cx="${p.px.toFixed(1)}" cy="${p.py.toFixed(1)}" r="16" fill="transparent"/>
              ${isAct ? `<circle cx="${p.px.toFixed(1)}" cy="${p.py.toFixed(1)}" r="11" fill="${highlightCol}" fill-opacity="0.25"/>` : ''}
              <circle cx="${p.px.toFixed(1)}" cy="${p.py.toFixed(1)}" r="${isAct ? 7 : 5.5}" fill="${dotCol}" stroke="var(--ink-black)" stroke-width="2.5"/>
              ${showVals ? `<text x="${p.px.toFixed(1)}" y="${(p.py - 12).toFixed(1)}" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="11" font-weight="700" fill="${isAct ? highlightCol : 'var(--ink-black)'}">${escHtml(p.val + unit)}</text>` : ''}
              <text x="${p.px.toFixed(1)}" y="${H - 10}" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="11" font-weight="700" fill="var(--ink-black)">${escHtml(p.label.slice(0, 14))}</text>
            </g>`;
        }).join('');
        svgMarkup = `${grid}<polygon points="${areaPts}" fill="${highlightCol}" fill-opacity="${mode === 'area' ? 0.36 : 0.14}"/><polyline points="${polyPts}" fill="none" stroke="${seriesBaseCol}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>${nodes}`;
      } else {
        const isPie = mode === 'pie';
        const cx = 148, cy = 110, r = isPie ? 37 : 74, sw = isPie ? 74 : 32, circ = 2 * Math.PI * r;
        let offset = 0;
        const slices = items.map((it, i) => {
          const len = (it.pval / sumVal) * circ;
          const sliceCol = it.hasCustomColor ? it.resolvedColor : (i === activeIdx ? highlightCol : it.resolvedColor);
          const seg = `<circle class="w-ch-pt cursor-pointer" data-cidx="${i}" cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${sliceCol}" stroke-width="${i === activeIdx && !isPie ? sw + 6 : sw}" stroke-dasharray="${Math.max(1, len - 2).toFixed(2)} ${circ.toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 ${cx} ${cy})" opacity="${i === activeIdx ? 1 : 0.82}"/>`;
          offset += len;
          return seg;
        }).join('');
        const act = items[activeIdx];
        const actPct = Math.round((act.pval / sumVal) * 100);
        const legend = items.slice(0, 8).map((it, i) => {
          const ly = 12 + i * 26;
          const isAct = i === activeIdx;
          const pct = Math.round((it.pval / sumVal) * 100);
          const dotCol = it.hasCustomColor ? it.resolvedColor : (isAct ? highlightCol : it.resolvedColor);
          return `
            <g class="w-ch-pt cursor-pointer" data-cidx="${i}">
              <rect x="278" y="${ly}" width="262" height="24" rx="5" fill="${isAct ? 'var(--ink-black)' : 'var(--surface-soft)'}" stroke="var(--ink-black)" stroke-width="1"/>
              <circle cx="293" cy="${ly + 12}" r="5" fill="${dotCol}"/>
              <text x="306" y="${ly + 16}" font-family="JetBrains Mono, monospace" font-size="11" font-weight="700" fill="${isAct ? 'var(--bg-cream)' : 'var(--ink-black)'}">${escHtml(it.label.slice(0, 18))}</text>
              <text x="530" y="${ly + 16}" text-anchor="end" font-family="JetBrains Mono, monospace" font-size="11" font-weight="700" fill="${isAct ? highlightCol : 'var(--ink-muted)'}">${escHtml(it.val + unit)} (${pct}%)</text>
            </g>`;
        }).join('');
        svgMarkup = `
          ${slices}
          ${isPie ? '' : `<text x="${cx}" y="${cy - 4}" text-anchor="middle" font-family="Space Grotesk, sans-serif" font-size="22" font-weight="700" fill="var(--ink-black)">${actPct}%</text>
          <text x="${cx}" y="${cy + 16}" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="10" font-weight="700" fill="var(--ink-muted)">${escHtml(act.label.slice(0, 14))}</text>`}
          ${legend}
        `;
      }

      const actItem = items[activeIdx];
      const actShare = actItem ? Math.round((actItem.pval / sumVal) * 100) : 0;
      container.innerHTML = `
        <div class="w-full h-full flex flex-col justify-between gap-2">
          <div class="flex items-center justify-between gap-2 border-b border-subtle pb-1.5">
            <div class="font-display text-sm font-bold truncate">${escHtml(d.title || 'Interactive Chart')}</div>
            ${d.allowSwitch !== false ? `
              <div class="flex gap-1 font-mono-code text-[10px] font-bold shrink-0">
                ${['bar', 'hbar', 'line', 'area', 'pie', 'donut'].map(t => `<button data-ctype="${t}" class="w-ch-mode px-2 py-0.5 rounded border border-obsidian cursor-pointer ${mode === t ? 'bg-obsidian text-orange' : 'bg-cream hover:bg-soft'}">${t.toUpperCase()}</button>`).join('')}
              </div>` : ''}
          </div>
          <div class="flex-1 min-h-0 flex items-center justify-center bg-soft/60 border border-obsidian rounded-xl p-2">
            <svg viewBox="0 0 ${W} ${H}" class="w-full h-full overflow-visible">${svgMarkup}</svg>
          </div>
          ${actItem ? `
            <div class="bg-obsidian text-cream rounded-lg px-3 py-2 flex items-center justify-between gap-3">
              <div class="min-w-0">
                <div class="font-mono-code text-[11px] font-bold text-orange truncate">${escHtml(actItem.label)} &mdash; ${escHtml(actItem.val + unit)} (${actShare}%)</div>
                <div class="font-display text-xs text-cream/90 truncate mt-0.5">${escHtml(actItem.note || 'Click any bar or point to inspect details.')}</div>
              </div>
            </div>` : ''}
        </div>
      `;
      container.querySelectorAll('.w-ch-mode').forEach(b => {
        b.addEventListener('click', () => { rt.chartType = b.dataset.ctype; buildElementContent(el, container); });
      });
      container.querySelectorAll('.w-ch-pt').forEach(pt => {
        pt.addEventListener('click', () => {
          const idx = Number(pt.dataset.cidx);
          rt.activeIdx = idx;
          if (d.selectedVar && items[idx]) {
            state.iRuntime.vars[d.selectedVar] = items[idx].val;
          }
          buildElementContent(el, container);
          if (!state.isEditMode) {
            if (d.selectedVar) syncLiveBindings();
            runActions(el, 'chart-select', 0, { preserveDom: true });
          }
        });
      });
      return;
    }
  }

  function renderDataGraphComponent(el, container, context = {}) {
    const d = el.data || {};
    const rt = ensureRuntime(el);
    container.innerHTML = '';
    {
      const fmt = n => Math.abs(n) >= 1e6 ? +(n / 1e6).toFixed(2) + 'M' : String(+n.toPrecision(7));
      const ok = v => String(v ?? '').trim() !== '' && Number.isFinite(Number(v));
      const series = (d.series || []).map((se, i) => ({
        name: se.name || '', color: resolveVizColor(se.color, se.colorMode, i),
        pts: (se.points || []).filter(q => ok(q.x) && ok(q.y)).map(q => ({ x: Number(q.x), y: Number(q.y) })).sort((a, b) => a.x - b.x)
      }));
      const all = series.flatMap(se => se.pts);
      const liveW = isComponentOnly && container.clientWidth > 60 ? container.clientWidth : el.w;
      const liveH = isComponentOnly && container.clientHeight > 60 ? container.clientHeight : el.h;
      const W = Math.max(220, Math.round(liveW - 34)), H = Math.max(120, Math.round(liveH - 100));
      const L = 62, R = 16, T = 12, B = 40;
      const range = key => {
        let lo = Math.min(...all.map(q => q[key])), hi = Math.max(...all.map(q => q[key]));
        if (!all.length) { lo = 0; hi = 10; }
        if (lo === hi) { lo -= 1; hi += 1; }
        const step = graphNiceStep(hi - lo, 6);
        return { lo: Math.floor(lo / step) * step, hi: Math.ceil(hi / step) * step, step };
      };
      const xr = range('x'), yr = range('y');
      const sx = v => L + (v - xr.lo) / (xr.hi - xr.lo) * (W - L - R);
      const sy = v => H - B - (v - yr.lo) / (yr.hi - yr.lo) * (H - T - B);
      const txt = (x, y, t, anchor = 'middle', extra = '') => `<text x="${x}" y="${y}" text-anchor="${anchor}" font-family="JetBrains Mono, monospace" font-size="10" font-weight="700" fill="var(--ink-black)" ${extra}>${escHtml(t)}</text>`;
      const line = (x1, y1, x2, y2, o) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="var(--ink-black)" stroke-opacity="${o}"/>`;
      let g = '';
      for (let i = 0; i <= Math.round((xr.hi - xr.lo) / xr.step); i++) { const v = xr.lo + i * xr.step; g += line(sx(v), T, sx(v), H - B, 0.1) + txt(sx(v), H - B + 14, fmt(v)); }
      for (let i = 0; i <= Math.round((yr.hi - yr.lo) / yr.step); i++) { const v = yr.lo + i * yr.step; g += line(L, sy(v), W - R, sy(v), 0.1) + txt(L - 6, sy(v) + 3, fmt(v), 'end'); }
      g += line(L, H - B, W - R, H - B, 1) + line(L, T, L, H - B, 1);
      g += txt((L + W - R) / 2, H - 6, d.xLabel || 'x') + txt(12, (T + H - B) / 2, d.yLabel || 'y', 'middle', `transform="rotate(-90 12 ${(T + H - B) / 2})"`);
      series.forEach(se => {
        if (d.plot !== 'points' && se.pts.length > 1) g += `<polyline points="${se.pts.map(q => sx(q.x) + ',' + sy(q.y)).join(' ')}" fill="none" stroke="${se.color}" stroke-width="2.5" stroke-linejoin="round"/>`;
        if (d.plot !== 'line' || se.pts.length === 1) se.pts.forEach(q => {
          const tip = `${se.name ? se.name + ': ' : ''}(${fmt(q.x)}, ${fmt(q.y)})`;
          g += `<circle class="w-dg-pt" data-tip="${escHtml(tip)}" cx="${sx(q.x)}" cy="${sy(q.y)}" r="5" fill="${se.color}" stroke="var(--ink-black)" stroke-width="1.5" style="cursor:pointer"><title>${escHtml(tip)}</title></circle>`;
        });
      });
      if (!all.length) g += txt((L + W - R) / 2, (T + H - B) / 2, 'Type x and y values in the panel on the right');
      container.innerHTML = `
        <div class="w-full h-full flex flex-col gap-1.5 min-h-0">
          <div class="flex items-center justify-between gap-2 border-b border-subtle pb-1 shrink-0">
            <div class="font-display text-sm font-bold truncate">${escHtml(d.title || 'Data Graph')}</div>
            <div class="font-mono-code text-[10px] font-bold truncate">${series.map(se => `<span style="margin-left:10px"><span style="color:${se.color}">&#9679;</span> ${escHtml(se.name)}</span>`).join('')}</div>
          </div>
          <svg viewBox="0 0 ${W} ${H}" class="flex-1 min-h-0 w-full">${g}</svg>
          <div class="w-dg-info font-mono-code text-[11px] font-bold text-center shrink-0" style="min-height:16px"></div>
        </div>`;
      const info = container.querySelector('.w-dg-info');
      container.querySelectorAll('.w-dg-pt').forEach(c => c.addEventListener('click', () => { info.textContent = c.dataset.tip; }));
      return;
    }
  }

  function renderGraphPlotComponent(el, container, context = {}) {
    const d = el.data || {};
    const rt = ensureRuntime(el);
    container.innerHTML = '';
    {
      const live = !state.isEditMode || state.testingId === el.id;   // true while presenting OR while the block is in TRY mode
      const curves = (d.curves || []).slice(0, 4);
      const params = (d.params || []).filter(p => p && p.name).slice(0, 6);
      const uid = String(el.id).replace(/[^\w-]/g, '');
      const initialView = () => {
        let xMin = Number(d.xMin), xMax = Number(d.xMax), yMin = Number(d.yMin), yMax = Number(d.yMax);
        if (!Number.isFinite(xMin)) xMin = -10; if (!Number.isFinite(xMax)) xMax = 10;
        if (!Number.isFinite(yMin)) yMin = -6; if (!Number.isFinite(yMax)) yMax = 6;
        if (xMax - xMin < 1e-6) xMax = xMin + 1;
        if (yMax - yMin < 1e-6) yMax = yMin + 1;
        return { xMin, xMax, yMin, yMax };
      };
      if (!rt.view || !live) rt.view = initialView();
      if (!rt.params || !live) rt.params = {};
      if (rt.tangent === undefined || !live) rt.tangent = !!d.showTangent;
      if (!live) { rt.traceX = null; rt.pinned = false; }
      const paramVal = (p) => {
        if (!live) return Number(p.value) || 0;
        if (p.bind && state.iRuntime.vars[p.bind] !== undefined && Number.isFinite(Number(state.iRuntime.vars[p.bind]))) return Number(state.iRuntime.vars[p.bind]);
        return rt.params[p.name] !== undefined ? rt.params[p.name] : (Number(p.value) || 0);
      };
      const paramsHtml = params.length ? `<div class="flex flex-wrap gap-x-4 gap-y-1 shrink-0">${params.map((p, i) => `
        <label class="flex items-center gap-1.5 font-mono-code text-[11px] font-bold" style="margin-right:16px">
          <span class="text-orange">${escHtml(p.name)}</span>=<span class="w-gp-pv inline-block text-left" style="min-width:38px" data-pi="${i}">${graphFmt(paramVal(p))}</span>
          <input type="range" class="w-gp-slider mini-range" style="width:112px" data-pi="${i}" min="${Number.isFinite(Number(p.min)) ? Number(p.min) : -5}" max="${Number.isFinite(Number(p.max)) ? Number(p.max) : 5}" step="${Number(p.step) > 0 ? Number(p.step) : 0.1}" value="${paramVal(p)}" aria-label="Parameter ${escHtml(p.name)}" />
        </label>`).join('')}</div>` : '';

      container.innerHTML = `
        <div class="w-full h-full flex flex-col gap-1.5 min-h-0">
          <div class="flex items-center justify-between gap-2 border-b border-subtle pb-1 shrink-0">
            <div class="font-display text-sm font-bold truncate">${escHtml(d.title || 'Function Graph')}</div>
            <div class="flex gap-1 font-mono-code text-[10px] font-bold shrink-0">
              <button type="button" class="w-gp-tan px-2 py-0.5 rounded border border-obsidian cursor-pointer">TANGENT</button>
              ${d.allowPanZoom !== false ? `
              <button type="button" class="w-gp-zoom px-2 py-0.5 rounded border border-obsidian bg-cream hover:bg-soft cursor-pointer" data-z="0.7" title="Zoom in">+</button>
              <button type="button" class="w-gp-zoom px-2 py-0.5 rounded border border-obsidian bg-cream hover:bg-soft cursor-pointer" data-z="1.43" title="Zoom out">&minus;</button>
              <button type="button" class="w-gp-reset px-2 py-0.5 rounded border border-obsidian bg-cream hover:bg-soft cursor-pointer" title="Reset view">RESET</button>` : ''}
            </div>
          </div>
          <div class="relative flex-1 min-h-0 bg-soft/60 border border-obsidian rounded-xl overflow-hidden">
            <svg class="w-gp-svg" style="position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:crosshair;user-select:none"></svg>
          </div>
          ${paramsHtml}
          <div class="w-gp-legend flex flex-wrap gap-x-3 gap-y-0.5 font-mono-code text-[10px] font-bold shrink-0"></div>
        </div>`;

      const svg = container.querySelector('.w-gp-svg');
      const legend = container.querySelector('.w-gp-legend');
      const tanBtn = container.querySelector('.w-gp-tan');
      const paintTan = () => { tanBtn.className = 'w-gp-tan px-2 py-0.5 rounded border border-obsidian cursor-pointer ' + (rt.tangent ? 'bg-obsidian text-orange' : 'bg-cream hover:bg-soft'); };
      paintTan();

      const scopeBase = () => {
        const s = {};
        Object.entries(state.iRuntime.vars).forEach(([k, v]) => {
          const n = Number(v);
          if (v !== '' && v !== null && Number.isFinite(n) && /^[A-Za-z_]\w*$/.test(k)) s[k] = n;
        });
        params.forEach(p => { s[p.name] = paramVal(p); });
        return s;
      };
      let scope = scopeBase();
      const compiled = curves.map((c, i) => {
        const r = compileGraphExpr(c.expr);
        const unknown = r.fn ? r.ids.filter(id => !(id === 'x' || Object.prototype.hasOwnProperty.call(scope, id) || Object.prototype.hasOwnProperty.call(state.GRAPH_CONSTS, id.toLowerCase()))) : [];
        const color = resolveVizColor(c.color, c.colorMode, i);
        return { r, color, expr: String(c.expr || ''), unknown };
      });
      legend.innerHTML = compiled.map(c => `<span class="inline-flex items-center gap-1" style="margin-right:12px"><span style="display:inline-block;width:10px;height:10px;border-radius:99px;background:${escHtml(sanitizeSafeColor(c.color) || 'var(--viz-series-1)')};border:1.5px solid var(--ink-black)"></span>${escHtml(c.expr || '(empty)')}${!c.r.fn ? ` <span style="color:var(--danger-ink,#D92626)">&#9888; ${escHtml(c.r.err)}</span>` : (c.unknown.length ? ` <span style="color:var(--danger-ink,#D92626)">&#9888; unknown: ${escHtml(c.unknown.join(', '))}</span>` : '')}</span>`).join('') || '<span class="text-muted">Add a curve in CONTENT</span>';

      let W = Math.max(240, el.w - 34), H = Math.max(140, el.h - 130);
      const evalC = (c, x) => { scope.x = x; try { return c.r.fn(scope); } catch (_) { return NaN; } };
      const xAt = (px) => rt.view.xMin + (px / W) * (rt.view.xMax - rt.view.xMin);

      function findCrossings(g, cap) {
        const v = rt.view, xr = v.xMax - v.xMin, M = 480, hits = [];
        let prevX = v.xMin, prevG = NaN;
        for (let k = 0; k <= M && hits.length < cap; k++) {
          const x = v.xMin + (k / M) * xr;
          const gv = g(x);
          if (Number.isFinite(gv) && gv === 0) { hits.push(x); }
          else if (Number.isFinite(gv) && Number.isFinite(prevG) && ((prevG < 0 && gv > 0) || (prevG > 0 && gv < 0))) {
            let lo = prevX, hi = x, glo = prevG;
            for (let it = 0; it < 40; it++) {
              const mid = (lo + hi) / 2, gm = g(mid);
              if ((glo < 0 && gm < 0) || (glo > 0 && gm > 0)) { lo = mid; glo = gm; } else hi = mid;
            }
            const rx = (lo + hi) / 2;
            if (Math.abs(g(rx)) < 1e-3 * Math.max(1, v.yMax - v.yMin)) hits.push(rx);
          }
          prevX = x; prevG = gv;
        }
        return hits;
      }

      function draw() {
        if (svg.clientWidth > 20 && svg.clientHeight > 20) { W = svg.clientWidth; H = svg.clientHeight; }
        svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
        scope = scopeBase();
        const v = rt.view, xr = v.xMax - v.xMin, yr = v.yMax - v.yMin;
        const sx = (x) => ((x - v.xMin) / xr) * W;
        const sy = (y) => H - ((y - v.yMin) / yr) * H;
        const mono = 'JetBrains Mono, monospace';
        let out = `<defs><clipPath id="gpc-${uid}"><rect x="0" y="0" width="${W}" height="${H}"/></clipPath></defs>`;

        const axX = clamp(sx(0), 0, W), axY = clamp(sy(0), 0, H);
        const xs = graphNiceStep(xr, W / 90), ys = graphNiceStep(yr, H / 55);
        if (d.showGrid !== false) {
          for (let k = Math.ceil(v.xMin / xs); k * xs <= v.xMax && k < 100000; k++) {
            const px = sx(k * xs);
            out += `<line x1="${px.toFixed(1)}" y1="0" x2="${px.toFixed(1)}" y2="${H}" stroke="var(--surface-border)" stroke-width="1"/>`;
          }
          for (let k = Math.ceil(v.yMin / ys); k * ys <= v.yMax && k < 100000; k++) {
            const py = sy(k * ys);
            out += `<line x1="0" y1="${py.toFixed(1)}" x2="${W}" y2="${py.toFixed(1)}" stroke="var(--surface-border)" stroke-width="1"/>`;
          }
        }
        out += `<line x1="0" y1="${axY.toFixed(1)}" x2="${W}" y2="${axY.toFixed(1)}" stroke="var(--ink-black)" stroke-width="1.8"/>`;
        out += `<line x1="${axX.toFixed(1)}" y1="0" x2="${axX.toFixed(1)}" y2="${H}" stroke="var(--ink-black)" stroke-width="1.8"/>`;
        for (let k = Math.ceil(v.xMin / xs); k * xs <= v.xMax && k < 100000; k++) {
          if (k === 0) continue;
          const px = sx(k * xs);
          if (px < 16 || px > W - 16) continue;
          out += `<text x="${px.toFixed(1)}" y="${(axY < H - 16 ? axY + 13 : axY - 5).toFixed(1)}" text-anchor="middle" font-family="${mono}" font-size="10" font-weight="700" fill="var(--ink-muted)">${graphFmt(Number((k * xs).toPrecision(12)))}</text>`;
        }
        for (let k = Math.ceil(v.yMin / ys); k * ys <= v.yMax && k < 100000; k++) {
          if (k === 0) continue;
          const py = sy(k * ys);
          if (py < 10 || py > H - 8) continue;
          const right = axX < W - 38;
          out += `<text x="${(right ? axX + 5 : axX - 5).toFixed(1)}" y="${(py + 3.5).toFixed(1)}" text-anchor="${right ? 'start' : 'end'}" font-family="${mono}" font-size="10" font-weight="700" fill="var(--ink-muted)">${graphFmt(Number((k * ys).toPrecision(12)))}</text>`;
        }

        // curves
        compiled.forEach(c => {
          if (!c.r.fn) return;
          let path = '', pen = false, prevPy = null;
          const N = Math.min(1400, Math.ceil(W));
          for (let k = 0; k <= N; k++) {
            const x = v.xMin + (k / N) * xr;
            const y = evalC(c, x);
            if (!Number.isFinite(y)) { pen = false; prevPy = null; continue; }
            const py = sy(y), px = (k / N) * W;
            if (Math.abs(py) > 1e5) { pen = false; prevPy = null; continue; }
            if (pen && prevPy !== null && ((py > H && prevPy < 0) || (py < 0 && prevPy > H))) pen = false; // vertical asymptote
            path += (pen ? 'L' : 'M') + px.toFixed(1) + ' ' + py.toFixed(1);
            pen = true; prevPy = py;
          }
          if (path) out += `<path d="${path}" fill="none" stroke="${c.color}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" clip-path="url(#gpc-${uid})"/>`;
        });

        // roots & intersections
        if (d.showKeyPoints !== false) {
          const pts = [];
          const okC = compiled.filter(c => c.r.fn);
          okC.forEach(c => findCrossings((x) => evalC(c, x), 6).forEach(x => pts.push({ x, y: 0, kind: 'root' })));
          for (let i = 0; i < okC.length; i++) for (let j = i + 1; j < okC.length; j++) {
            findCrossings((x) => evalC(okC[i], x) - evalC(okC[j], x), 6).forEach(x => pts.push({ x, y: evalC(okC[i], x), kind: 'cross' }));
          }
          const dedup = [];
          pts.forEach(p => { if (!dedup.some(q => Math.abs(q.x - p.x) < xr * 0.004 && Math.abs(q.y - p.y) < yr * 0.004)) dedup.push(p); });
          dedup.slice(0, 24).forEach(p => {
            if (!Number.isFinite(p.y)) return;
            const px = sx(p.x), py = sy(p.y);
            out += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${p.kind === 'cross' ? 5.5 : 4.5}" fill="${p.kind === 'cross' ? 'var(--viz-series-1)' : 'var(--bg-cream)'}" stroke="var(--ink-black)" stroke-width="2"/>`;
            if (dedup.length <= 6) out += `<text x="${(px + 8).toFixed(1)}" y="${(py - 8).toFixed(1)}" font-family="${mono}" font-size="10" font-weight="700" fill="var(--ink-black)" stroke="var(--bg-cream)" stroke-width="3" paint-order="stroke">(${graphFmt(p.x)}, ${graphFmt(p.y)})</text>`;
          });
        }

        // trace + tangent + readout
        if (rt.traceX !== null && rt.traceX !== undefined && Number.isFinite(rt.traceX)) {
          const tx = rt.traceX, px = sx(tx);
          out += `<line x1="${px.toFixed(1)}" y1="0" x2="${px.toFixed(1)}" y2="${H}" stroke="var(--ink-black)" stroke-width="1.2" stroke-dasharray="5 4"/>`;
          const rows = [{ color: 'var(--ink-black)', text: `x = ${graphFmt(tx)}${rt.pinned ? '  (pinned)' : ''}` }];
          compiled.forEach((c, ci) => {
            if (!c.r.fn) return;
            const y = evalC(c, tx);
            if (!Number.isFinite(y)) { rows.push({ color: c.color, text: `f${ci + 1} undefined` }); return; }
            const py = sy(y);
            let extra = '';
            if (rt.tangent) {
              const h = xr * 1e-5;
              const m = (evalC(c, tx + h) - evalC(c, tx - h)) / (2 * h);
              if (Number.isFinite(m)) {
                extra = `   slope ${graphFmt(m)}`;
                const yA = sy(y + m * (xAt(0) - tx)), yB = sy(y + m * (xAt(W) - tx));
                out += `<line x1="0" y1="${yA.toFixed(1)}" x2="${W}" y2="${yB.toFixed(1)}" stroke="${c.color}" stroke-width="2" stroke-dasharray="7 5" opacity="0.85" clip-path="url(#gpc-${uid})"/>`;
              }
            }
            out += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="6" fill="${c.color}" stroke="var(--ink-black)" stroke-width="2"/>`;
            rows.push({ color: c.color, text: `f${ci + 1} = ${graphFmt(y)}${extra}` });
          });
          const bw = Math.max(...rows.map(r => r.text.length)) * 6.6 + 20, bh = rows.length * 16 + 10;
          const bx = px < bw + 24 ? W - bw - 8 : 8;
          out += `<rect x="${bx}" y="8" width="${bw.toFixed(1)}" height="${bh}" rx="7" fill="var(--bg-cream)" stroke="var(--ink-black)" stroke-width="1.5"/>`;
          rows.forEach((r, i) => { out += `<text x="${bx + 10}" y="${8 + 17 + i * 16}" font-family="${mono}" font-size="11" font-weight="700" fill="${r.color}">${escHtml(r.text)}</text>`; });
        } else if (live) {
          out += `<text x="${W - 8}" y="${H - 8}" text-anchor="end" font-family="${mono}" font-size="10" font-weight="700" fill="var(--ink-muted)" opacity="0.8">${d.allowPanZoom !== false ? 'hover to trace · click to pin · drag to pan · scroll to zoom' : 'hover to trace · click to pin'}</text>`;
        }
        svg.innerHTML = out;
      }

      draw();
      scheduleMountRaf(() => { if (container.isConnected) draw(); });
      rt.redraw = () => {
        if (!container.isConnected) return;
        container.querySelectorAll('.w-gp-slider').forEach(inp => {
          const p = params[Number(inp.dataset.pi)];
          if (!p) return;
          const val = paramVal(p);
          if (Number(inp.value) !== val) inp.value = String(val);
          const lab = container.querySelector(`.w-gp-pv[data-pi="${inp.dataset.pi}"]`);
          if (lab) lab.textContent = graphFmt(val);
        });
        draw();
      };

      if (live) {
        const svgPoint = (e) => {
          const r = svg.getBoundingClientRect();
          return { px: ((e.clientX - r.left) / (r.width || 1)) * W, py: ((e.clientY - r.top) / (r.height || 1)) * H };
        };
        const setTrace = (x, pin) => {
          rt.traceX = x;
          if (pin !== undefined) rt.pinned = pin;
          if (d.traceVar) state.iRuntime.vars[d.traceVar] = Number(x.toFixed(3));
          if (d.traceYVar && compiled[0] && compiled[0].r.fn) {
            const y = evalC(compiled[0], x);
            if (Number.isFinite(y)) state.iRuntime.vars[d.traceYVar] = Number(y.toFixed(3));
          }
          if (d.traceVar || d.traceYVar) syncLiveBindings();
        };
        const zoomAt = (px, py, f) => {
          const v = rt.view;
          const nxr = (v.xMax - v.xMin) * f, nyr = (v.yMax - v.yMin) * f;
          if (nxr < 1e-6 || nxr > 1e7 || nyr < 1e-6 || nyr > 1e7) return;
          const cx = xAt(px), cy = v.yMin + ((H - py) / H) * (v.yMax - v.yMin);
          rt.view = { xMin: cx - (cx - v.xMin) * f, xMax: cx + (v.xMax - cx) * f, yMin: cy - (cy - v.yMin) * f, yMax: cy + (v.yMax - cy) * f };
          draw();
        };
        let drag = null;
        svg.addEventListener('pointerdown', (e) => {
          if (e.button !== 0) return;
          const q = svgPoint(e);
          drag = { sx: q.px, sy: q.py, view: { ...rt.view }, moved: false };
          try { svg.setPointerCapture(e.pointerId); } catch (_) {}
        });
        svg.addEventListener('pointermove', (e) => {
          const q = svgPoint(e);
          if (drag && d.allowPanZoom !== false) {
            const dx = q.px - drag.sx, dy = q.py - drag.sy;
            if (!drag.moved && Math.hypot(dx, dy) > 4) drag.moved = true;
            if (drag.moved) {
              const xr0 = drag.view.xMax - drag.view.xMin, yr0 = drag.view.yMax - drag.view.yMin;
              rt.view = { xMin: drag.view.xMin - (dx / W) * xr0, xMax: drag.view.xMax - (dx / W) * xr0, yMin: drag.view.yMin + (dy / H) * yr0, yMax: drag.view.yMax + (dy / H) * yr0 };
              svg.style.cursor = 'grabbing';
              draw();
              return;
            }
          }
          if (!rt.pinned) { setTrace(xAt(q.px)); draw(); }
        });
        svg.addEventListener('pointerup', (e) => {
          const q = svgPoint(e);
          const wasClick = drag && !drag.moved;
          drag = null;
          svg.style.cursor = 'crosshair';
          if (!wasClick) return;
          if (rt.pinned && rt.traceX !== null && Math.abs(((rt.traceX - rt.view.xMin) / (rt.view.xMax - rt.view.xMin)) * W - q.px) < 9) {
            rt.pinned = false;
            setTrace(xAt(q.px), false);
          } else {
            setTrace(xAt(q.px), true);
            if (!state.isEditMode) runActions(el, 'graph-trace', 0, { preserveDom: true });
          }
          draw();
        });
        svg.addEventListener('pointercancel', () => { drag = null; svg.style.cursor = 'crosshair'; });
        svg.addEventListener('pointerleave', () => { if (!rt.pinned && !drag) { rt.traceX = null; draw(); } });
        svg.addEventListener('wheel', (e) => {
          if (d.allowPanZoom === false) return;
          e.preventDefault();
          const q = svgPoint(e);
          zoomAt(q.px, q.py, e.deltaY < 0 ? 0.87 : 1 / 0.87);
        }, { passive: false });

        container.querySelectorAll('.w-gp-zoom').forEach(b => b.addEventListener('click', () => zoomAt(W / 2, H / 2, Number(b.dataset.z) || 1)));
        const resetBtn = container.querySelector('.w-gp-reset');
        if (resetBtn) resetBtn.addEventListener('click', () => { rt.view = initialView(); rt.traceX = null; rt.pinned = false; draw(); });
        tanBtn.addEventListener('click', () => { rt.tangent = !rt.tangent; paintTan(); draw(); });
        container.querySelectorAll('.w-gp-slider').forEach(inp => {
          inp.addEventListener('input', () => {
            const p = params[Number(inp.dataset.pi)];
            if (!p) return;
            const val = Number(inp.value);
            rt.params[p.name] = val;
            const lab = container.querySelector(`.w-gp-pv[data-pi="${inp.dataset.pi}"]`);
            if (lab) lab.textContent = graphFmt(val);
            if (p.bind) { state.iRuntime.vars[p.bind] = val; syncLiveBindings(); }
            draw();
            if (!state.isEditMode) runActions(el, 'graph-param', 0, { preserveDom: true });
          });
        });
      }
      return;
    }
  }

  function renderNetworkGraphComponent(el, container, context = {}) {
    const d = el.data || {};
    const rt = ensureRuntime(el);
    container.innerHTML = '';
    {
      const live = !state.isEditMode || state.testingId === el.id;
      const model = netModel(d);
      const n = model.nodes.length;
      const uid = String(el.id).replace(/[^\w-]/g, '');
      const aspect = (el.w - 34) / Math.max(100, el.h - 120);
      const layoutKey = `${d.layout || 'force'}|${d.seed || 0}|${aspect.toFixed(1)}|${model.nodes.map(x => x.label).join('\u0001')}|${model.edges.length}`;
      if (!live || !rt.pos || rt.pos.length !== n || rt.posKey !== layoutKey) {
        rt.pos = netLayout(model, d.layout || 'force', d.seed || 0, aspect).map(p => ({ ...p }));
        rt.posKey = layoutKey;
      }
      if (!live || !rt.mode) rt.mode = d.mode === 'path' ? 'path' : 'explore';
      if (!live) { rt.sel = null; rt.pathA = null; rt.pathB = null; rt.path = null; }
      if (rt.sel === undefined) rt.sel = null;
      const mode = rt.mode;
      const showW = d.showWeights !== false && model.edges.some(e => e.w !== 1);
      container.innerHTML = `
        <div class="w-full h-full flex flex-col gap-1.5 min-h-0">
          <div class="flex items-center justify-between gap-2 border-b border-subtle pb-1 shrink-0">
            <div class="font-display text-sm font-bold truncate">${escHtml(d.title || 'Network Graph')}</div>
            <div class="flex gap-1 font-mono-code text-[10px] font-bold shrink-0">
              ${d.allowModeSwitch !== false ? ['explore', 'path'].map(m => `<button type="button" data-m="${m}" class="w-nw-mode px-2 py-0.5 rounded border border-obsidian cursor-pointer ${mode === m ? 'bg-obsidian text-orange' : 'bg-cream hover:bg-soft'}">${m === 'explore' ? 'EXPLORE' : 'PATH'}</button>`).join('') : ''}
              <button type="button" class="w-nw-reset px-2 py-0.5 rounded border border-obsidian bg-cream hover:bg-soft cursor-pointer">RESET</button>
            </div>
          </div>
          <div class="relative flex-1 min-h-0 bg-soft/60 border border-obsidian rounded-xl overflow-hidden">
            <svg class="w-nw-svg" style="position:absolute;inset:0;width:100%;height:100%;touch-action:none;user-select:none"></svg>
          </div>
          <div class="w-nw-info bg-obsidian text-cream rounded-lg px-3 py-2 font-mono-code text-[11px] font-bold shrink-0" style="min-height:44px"></div>
        </div>`;
      const svg = container.querySelector('.w-nw-svg');
      const info = container.querySelector('.w-nw-info');
      let W = Math.max(240, el.w - 34), H = Math.max(140, el.h - 120);
      const R = 19;
      let pathNodes = new Set(), pathEdges = new Set();
      const computePathSets = () => {
        pathNodes = new Set(rt.path ? rt.path.path : []);
        pathEdges = new Set();
        if (rt.path) for (let i = 0; i < rt.path.path.length - 1; i++) { const a = rt.path.path[i], b = rt.path.path[i + 1]; pathEdges.add(a + '>' + b); pathEdges.add(b + '>' + a); }
      };
      computePathSets();
      const neighbors = (i) => {
        const s = new Set();
        model.edges.forEach(e => { if (e.a === i) s.add(e.b); if (e.b === i) s.add(e.a); });
        return s;
      };
      const nodeColor = (i) => (rt.sel === i || rt.pathA === i || rt.pathB === i || pathNodes.has(i)) ? 'orange' : 'normal';

      function drawInfo() {
        if (!n) { info.textContent = 'Add nodes or edges in CONTENT.'; return; }
        if (mode === 'explore') {
          if (rt.sel === null || rt.sel === undefined || !model.nodes[rt.sel]) {
            info.innerHTML = '<span class="text-cream/70">Click a node to see what it connects to. Drag nodes to rearrange.</span>';
          } else {
            const nb = [...neighbors(rt.sel)].map(i => model.nodes[i].label);
            info.innerHTML = `<div class="text-orange">${escHtml(model.nodes[rt.sel].label)} &mdash; ${nb.length} connection${nb.length === 1 ? '' : 's'}${nb.length ? ': ' + escHtml(nb.join(', ')) : ''}</div>${model.nodes[rt.sel].note ? `<div class="text-cream/90 font-display text-xs mt-0.5">${escHtml(displayText(model.nodes[rt.sel].note))}</div>` : ''}`;
          }
        } else if (rt.pathA === null || rt.pathA === undefined) {
          info.innerHTML = '<span class="text-cream/70">PATH MODE: click a start node, then a destination node.</span>';
        } else if (rt.pathB === null || rt.pathB === undefined) {
          info.innerHTML = `<span class="text-orange">Start: ${escHtml(model.nodes[rt.pathA].label)}</span> <span class="text-cream/70">&mdash; now click the destination.</span>`;
        } else if (rt.path) {
          const negWarn = rt.path.hasNegativeWeights ? ' <span style="color:#FBBF24">&middot; Negative edge weights treated as 0</span>' : '';
          info.innerHTML = `<div class="text-orange">${rt.path.path.map(i => escHtml(model.nodes[i].label)).join(' &rarr; ')}</div><div class="text-cream/90 mt-0.5">Total cost ${graphFmt(rt.path.cost)} &middot; ${rt.path.path.length - 1} hop${rt.path.path.length === 2 ? '' : 's'}${negWarn}</div>`;
        } else {
          info.innerHTML = `<span style="color:#FF8A80">No route from ${escHtml(model.nodes[rt.pathA].label)} to ${escHtml(model.nodes[rt.pathB].label)}.</span>`;
        }
      }

      function draw() {
        if (svg.clientWidth > 20 && svg.clientHeight > 20) { W = svg.clientWidth; H = svg.clientHeight; }
        svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
        computePathSets();
        const mono = 'JetBrains Mono, monospace';
        const P = (i) => ({ x: clamp(rt.pos[i].x, 0.03, 0.97) * W, y: clamp(rt.pos[i].y, 0.05, 0.86) * (H - 18) + 4 });
        const focusSet = (mode === 'explore' && rt.sel !== null && rt.sel !== undefined && model.nodes[rt.sel]) ? new Set([rt.sel, ...neighbors(rt.sel)]) : null;
        const pathActive = mode === 'path' && !!rt.path;
        const edgeMode = normalizeVizColorMode(d.edgeColor, d.edgeColorMode);
        const nodeMode = normalizeVizColorMode(d.nodeColor, d.nodeColorMode);
        const hotMode = normalizeVizColorMode(d.highlightColor, d.highlightColorMode);
        const edgeBaseCol = edgeMode !== 'auto' ? resolveVizColor(d.edgeColor, edgeMode, 1) : 'var(--ink-black)';
        const nodeBaseCol = nodeMode !== 'auto' ? resolveVizColor(d.nodeColor, nodeMode, 0) : 'var(--bg-cream)';
        const hotCol = hotMode !== 'auto' ? resolveVizColor(d.highlightColor, hotMode, 0) : 'var(--viz-series-1)';
        let out = `<defs>
          <marker id="nwa-${uid}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="${edgeBaseCol}"/></marker>
          <marker id="nwo-${uid}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="${hotCol}"/></marker>
        </defs>`;
        if (!n) { svg.innerHTML = `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" font-family="${mono}" font-size="13" fill="var(--ink-muted)">Add nodes or edges in CONTENT</text>`; drawInfo(); return; }
        model.edges.forEach(e => {
          const A = P(e.a), B = P(e.b);
          const dx = B.x - A.x, dy = B.y - A.y, len = Math.hypot(dx, dy) || 1;
          const ux = dx / len, uy = dy / len;
          const x1 = A.x + ux * (R + 1), y1 = A.y + uy * (R + 1);
          const x2 = B.x - ux * (R + (e.dir ? 4 : 1)), y2 = B.y - uy * (R + (e.dir ? 4 : 1));
          const onPath = pathEdges.has(e.a + '>' + e.b);
          const focus = focusSet ? (e.a === rt.sel || e.b === rt.sel) : true;
          const dim = (focusSet && !focus) || (pathActive && !onPath);
          out += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${onPath || (focusSet && focus) ? hotCol : edgeBaseCol}" stroke-width="${onPath ? 4 : (focusSet && focus ? 3 : 2)}" opacity="${dim ? 0.2 : 1}" ${e.dir ? `marker-end="url(#${onPath || (focusSet && focus) ? 'nwo' : 'nwa'}-${uid})"` : ''}/>`;
          if (showW) {
            const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2;
            out += `<g opacity="${dim ? 0.25 : 1}"><rect x="${(mx - 11).toFixed(1)}" y="${(my - 9).toFixed(1)}" width="22" height="18" rx="5" fill="var(--bg-cream)" stroke="var(--ink-black)" stroke-width="1.2"/><text x="${mx.toFixed(1)}" y="${(my + 4).toFixed(1)}" text-anchor="middle" font-family="${mono}" font-size="10" font-weight="700" fill="var(--ink-black)">${graphFmt(e.w)}</text></g>`;
          }
        });
        model.nodes.forEach((nd, i) => {
          const p = P(i);
          const hot = nodeColor(i) === 'orange';
          const nb = focusSet && focusSet.has(i) && !hot;
          const dim = (focusSet && !focusSet.has(i)) || (pathActive && !pathNodes.has(i));
          const customNode = nodeMode !== 'auto' ? nodeBaseCol : '';
          const fill = hot ? hotCol : nb ? 'var(--ink-black)' : (customNode || 'var(--bg-cream)');
          const hotTxt = hotMode !== 'auto' ? readable(state.deck.theme.black || '#121212', resolveVizColor(d.highlightColor, hotMode, 0, true)) : 'var(--on-accent, #FFFFFF)';
          const nodeTxt = customNode ? readable(state.deck.theme.black || '#121212', resolveVizColor(d.nodeColor, nodeMode, 0, true)) : 'var(--ink-black)';
          const txt = hot ? hotTxt : nb ? 'var(--bg-cream)' : nodeTxt;
          out += `<g class="w-nw-node" data-ni="${i}" style="cursor:pointer" opacity="${dim ? 0.3 : 1}">
            <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${R}" fill="${fill}" stroke="var(--ink-black)" stroke-width="2.5"/>
            <text x="${p.x.toFixed(1)}" y="${(p.y + 4.5).toFixed(1)}" text-anchor="middle" font-family="${mono}" font-size="13" font-weight="700" fill="${txt}" pointer-events="none">${escHtml(nd.label.charAt(0).toUpperCase())}</text>
            <text x="${p.x.toFixed(1)}" y="${(p.y + R + 14).toFixed(1)}" text-anchor="middle" font-family="${mono}" font-size="11" font-weight="700" fill="var(--ink-black)" stroke="var(--bg-cream)" stroke-width="3" paint-order="stroke" pointer-events="none">${escHtml(nd.label.length > 16 ? nd.label.slice(0, 15) + '\u2026' : nd.label)}</text>
          </g>`;
        });
        svg.innerHTML = out;
        drawInfo();
      }

      draw();
      scheduleMountRaf(() => { if (container.isConnected) draw(); });
      rt.redraw = () => { if (container.isConnected) draw(); };

      if (live) {
        const svgPoint = (e) => {
          const r = svg.getBoundingClientRect();
          return { px: ((e.clientX - r.left) / (r.width || 1)) * W, py: ((e.clientY - r.top) / (r.height || 1)) * H };
        };
        const clickNode = (i) => {
          if (mode === 'explore') {
            rt.sel = rt.sel === i ? null : i;
            if (d.selectedVar) { state.iRuntime.vars[d.selectedVar] = rt.sel === null ? '' : model.nodes[i].label; syncLiveBindings(); }
            draw();
            if (!state.isEditMode) runActions(el, 'node-select', 0, { preserveDom: true });
          } else {
            if (rt.pathA === null || rt.pathA === undefined || (rt.pathA !== null && rt.pathB !== null && rt.pathB !== undefined)) {
              rt.pathA = i; rt.pathB = null; rt.path = null;
              draw();
            } else if (i !== rt.pathA) {
              rt.pathB = i;
              rt.path = netShortestPath(model, rt.pathA, i);
              if (d.costVar) { state.iRuntime.vars[d.costVar] = rt.path ? Number(rt.path.cost.toFixed(3)) : -1; syncLiveBindings(); }
              draw();
              if (rt.path && !state.isEditMode) runActions(el, 'path-found', 0, { preserveDom: true });
            }
          }
        };
        let drag = null;
        svg.addEventListener('pointerdown', (e) => {
          const g = e.target.closest ? e.target.closest('.w-nw-node') : null;
          if (!g || e.button !== 0) return;
          const q = svgPoint(e);
          drag = { ni: Number(g.dataset.ni), sx: q.px, sy: q.py, moved: false };
          try { svg.setPointerCapture(e.pointerId); } catch (_) {}
        });
        svg.addEventListener('pointermove', (e) => {
          if (!drag) return;
          const q = svgPoint(e);
          if (!drag.moved && Math.hypot(q.px - drag.sx, q.py - drag.sy) > 5) drag.moved = d.allowDrag !== false;
          if (drag.moved) {
            rt.pos[drag.ni] = { x: clamp(q.px / W, 0.03, 0.97), y: clamp((q.py - 4) / (H - 18), 0.05, 0.86) };
            draw();
          }
        });
        const endDrag = (e) => {
          if (!drag) return;
          const wasClick = !drag.moved, ni = drag.ni;
          drag = null;
          if (wasClick) clickNode(ni);
        };
        svg.addEventListener('pointerup', endDrag);
        svg.addEventListener('pointercancel', () => { drag = null; });
        container.querySelectorAll('.w-nw-mode').forEach(b => b.addEventListener('click', () => {
          rt.mode = b.dataset.m; rt.sel = null; rt.pathA = null; rt.pathB = null; rt.path = null;
          buildElementContent(el, container);
        }));
        container.querySelector('.w-nw-reset').addEventListener('click', () => {
          rt.sel = null; rt.pathA = null; rt.pathB = null; rt.path = null;
          rt.pos = netLayout(model, d.layout || 'force', d.seed || 0, aspect).map(p => ({ ...p }));
          if (d.selectedVar) state.iRuntime.vars[d.selectedVar] = '';
          if (d.costVar) state.iRuntime.vars[d.costVar] = 0;
          if (d.selectedVar || d.costVar) syncLiveBindings();
          draw();
        });
      }
      return;
    }
  }

  function renderTableBlockComponent(el, container, context = {}) {
    const d = el.data || {};
    const rt = ensureRuntime(el);
    container.innerHTML = '';
    {
      const cols = d.columns || [];
      const rawRows = d.rows || [];
      const sortable = d.sortable !== false;
      const searchable = d.searchable !== false;

      container.innerHTML = `
        <div class="w-full h-full flex flex-col gap-2 min-h-0">
          <div class="flex items-center justify-between gap-2 border-b border-subtle pb-1.5">
            <div class="font-display text-sm font-bold truncate">${escHtml(d.title || 'Data Table')}</div>
            ${searchable ? `<input type="text" value="${escHtml(rt.query || '')}" placeholder="Filter rows..." class="w-tbl-search w-44 px-2.5 py-1 rounded-md border border-obsidian bg-cream font-mono-code text-[11px] focus:outline-none focus:border-orange" />` : ''}
          </div>
          <div class="flex-1 min-h-0 overflow-auto border border-obsidian rounded-lg bg-cream">
            <table class="w-full border-collapse text-left font-display text-xs">
              <thead class="sticky top-0 bg-obsidian text-cream font-mono-code text-[10px] uppercase z-10">
                <tr>
                  ${cols.map((col, ci) => {
                    const arrow = rt.sortCol === ci ? (rt.sortDir > 0 ? ' &uarr;' : ' &darr;') : '';
                    return `<th class="px-3 py-2 border-b border-obsidian whitespace-nowrap">${sortable ? `<button data-tcol="${ci}" class="w-tbl-sort font-bold hover:text-orange cursor-pointer text-left w-full">${escHtml(col)}${arrow}</button>` : escHtml(col)}</th>`;
                  }).join('')}
                </tr>
              </thead>
              <tbody class="w-tbl-body divide-y divide-subtle"></tbody>
            </table>
          </div>
        </div>
      `;

      const tbody = container.querySelector('.w-tbl-body');
      const parseSortable = (s) => {
        const clean = String(s).replace(/[$€£%,\s]/g, '');
        return (clean !== '' && !isNaN(clean)) ? Number(clean) : null;
      };
      const renderTableRows = () => {
        const q = String(rt.query || '').trim().toLowerCase();
        let list = rawRows.map((cells, origIdx) => ({
          origIdx,
          cells: cols.map((_, ci) => displayText(cells[ci] ?? ''))
        }));
        if (q) {
          list = list.filter(r => r.cells.some(c => c.toLowerCase().includes(q)));
        }
        if (sortable && rt.sortCol >= 0 && rt.sortCol < cols.length) {
          const colIdx = rt.sortCol, dir = rt.sortDir || 1;
          list.sort((a, b) => {
            const va = a.cells[colIdx] ?? '', vb = b.cells[colIdx] ?? '';
            const na = parseSortable(va), nb = parseSortable(vb);
            if (na !== null && nb !== null) return (na - nb) * dir;
            return va.localeCompare(vb) * dir;
          });
        }
        if (!list.length) {
          tbody.innerHTML = `<tr><td colspan="${Math.max(1, cols.length)}" class="px-3 py-5 text-center font-mono-code text-[11px] text-muted">No matching rows found.</td></tr>`;
          return;
        }
        tbody.innerHTML = list.map((r, ri) => {
          const isSel = rt.selectedRow === r.origIdx;
          return `
            <tr data-ridx="${r.origIdx}" class="w-tbl-row cursor-pointer transition-colors ${isSel ? 'bg-orange/20 font-bold' : (ri % 2 === 1 ? 'bg-soft/60 hover:bg-soft' : 'hover:bg-soft')}">
              ${r.cells.map(c => `<td class="px-3 py-2">${escHtml(c)}</td>`).join('')}
            </tr>`;
        }).join('');
        tbody.querySelectorAll('.w-tbl-row').forEach(tr => {
          tr.addEventListener('click', () => {
            const rIdx = Number(tr.dataset.ridx);
            rt.selectedRow = rt.selectedRow === rIdx ? -1 : rIdx;
            renderTableRows();
          });
        });
      };
      renderTableRows();

      const searchInp = container.querySelector('.w-tbl-search');
      if (searchInp) {
        searchInp.addEventListener('input', () => {
          rt.query = searchInp.value;
          renderTableRows();
        });
      }
      container.querySelectorAll('.w-tbl-sort').forEach(btn => {
        btn.addEventListener('click', () => {
          const cIdx = Number(btn.dataset.tcol);
          if (rt.sortCol === cIdx) {
            if (rt.sortDir === 1) rt.sortDir = -1;
            else { rt.sortCol = -1; rt.sortDir = 1; }
          } else {
            rt.sortCol = cIdx;
            rt.sortDir = 1;
          }
          buildElementContent(el, container);
        });
      });
      return;
    }
  }

  function renderCodeWalkComponent(el, container, context = {}) {
    const d = el.data || {};
    const rt = ensureRuntime(el);
    container.innerHTML = '';
    { paintCodeWalk(el, container); return; }
  }
  return { renderChartBlockComponent, renderCodeWalkComponent, renderDataGraphComponent, renderGraphPlotComponent, renderNetworkGraphComponent, renderTableBlockComponent };
}
