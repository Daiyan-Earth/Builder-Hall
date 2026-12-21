export function createInteractiveRenderers({
  addWidgetTimer, buildElementContent, clamp, classifyEmbedUrl, clearWidgetTimers, deepClone,
  embedSandbox, ensureRuntime, escHtml, evalSafeFormula, goToSlideById, isComponentOnly,
  recordHistory, renderRightBlockInspector, runActions, safeImgSrcOrStarter,
  sanitizeSafeCssFilter, sanitizeSafeObjectPos, showComponentToast, shuffleIndices,
  syncLiveBindings, state, getPreviewIsolation = () => null
}) {
  function renderQuizPollComponent(el, container, context = {}) {
    const d = el.data || {};
    const rt = ensureRuntime(el);
    const previewIso = getPreviewIsolation(el);
    container.innerHTML = '';
    {
      const opts = d.options || [];
      const isPoll = d.mode === 'poll';
      if (!Array.isArray(rt.votes) || rt.votes.length !== opts.length) {
        rt.votes = opts.map(o => Number(o.votes) || 0);
      }
      const totalVotes = rt.votes.reduce((s, v) => s + v, 0);
      const answered = rt.picked !== null && rt.picked !== undefined;
      const pickedOpt = answered ? opts[rt.picked] : null;

      container.innerHTML = `
        <div class="w-full h-full flex flex-col justify-between gap-2.5">
          <div class="flex items-center justify-between gap-2 border-b border-subtle pb-2 font-mono-code text-[10px]">
            <span class="px-2 py-0.5 rounded bg-obsidian text-orange font-bold uppercase">${isPoll ? 'LIVE POLL' : 'INTERACTIVE QUIZ'}</span>
            <div class="flex items-center gap-2">
              ${isPoll ? `<span class="text-muted font-bold">${totalVotes} vote${totalVotes === 1 ? '' : 's'}</span>` : ''}
              ${d.scoreVar && !isPoll ? `<span class="var-tag text-muted font-bold">+${Number(d.points || 1)} &rarr; {{${escHtml(d.scoreVar)}}}</span>` : ''}
              ${d.allowReset !== false ? `<button class="w-qp-rst text-orange font-bold hover:underline cursor-pointer">RESET</button>` : ''}
            </div>
          </div>
          <div class="font-display text-lg font-bold leading-snug">${escHtml(d.question)}</div>
          <div class="flex-1 min-h-0 overflow-auto space-y-2 pr-0.5">
            ${opts.map((opt, idx) => {
              const pct = totalVotes ? Math.round((rt.votes[idx] / totalVotes) * 100) : 0;
              const isPicked = rt.picked === idx;
              let borderCls = 'border-obsidian bg-cream hover:bg-soft';
              let badge = '';
              if (!isPoll && answered) {
                if (opt.correct) {
                  borderCls = 'border-[#16A34A] bg-[#16A34A]/15';
                  badge = '<span class="text-[#16A34A] font-bold">CORRECT</span>';
                } else if (isPicked) {
                  borderCls = 'border-[#D92626] bg-[#D92626]/12';
                  badge = '<span class="text-[#D92626] font-bold">TRY AGAIN</span>';
                } else {
                  borderCls = 'border-subtle bg-soft/60 opacity-65';
                }
              } else if (isPoll && isPicked) {
                borderCls = 'border-orange bg-soft shadow-[2px_2px_0_#FF5500]';
              }
              return `
                <button data-oidx="${idx}" class="w-qp-opt relative w-full text-left border-[1.5px] ${borderCls} rounded-lg px-3 py-2.5 overflow-hidden cursor-pointer transition-all">
                  ${isPoll ? `<div class="absolute inset-y-0 left-0 bg-orange/18 transition-all duration-300" style="width:${pct}%"></div>` : ''}
                  <div class="relative flex items-center justify-between gap-2">
                    <div class="flex items-center gap-2.5 min-w-0">
                      <span class="w-6 h-6 rounded-md border border-obsidian bg-obsidian text-cream font-mono-code text-[11px] font-bold flex items-center justify-center shrink-0">${String.fromCharCode(65 + idx)}</span>
                      <span class="font-display text-sm font-bold truncate">${escHtml(opt.label)}</span>
                    </div>
                    <div class="font-mono-code text-[11px] shrink-0">
                      ${isPoll ? `<span class="font-bold text-orange">${pct}%</span> <span class="text-muted">(${rt.votes[idx]})</span>` : badge}
                    </div>
                  </div>
                </button>`;
            }).join('')}
          </div>
          ${(!isPoll && answered && d.explanation) ? `
            <div class="px-3 py-2 rounded-lg font-mono-code text-[11px] ${pickedOpt?.correct ? 'bg-obsidian text-cream border border-[#16A34A]' : 'bg-soft border border-obsidian text-obsidian'}">
              <span class="text-orange font-bold">${pickedOpt?.correct ? 'NICE! ' : 'NOTE: '}</span>${escHtml(d.explanation)}
            </div>` : `
            <div class="font-mono-code text-[10px] text-muted">
              ${isPoll ? 'Click any option to tally live votes.' : 'Select an answer to check immediately.'}
            </div>`}
        </div>
      `;

      container.querySelectorAll('.w-qp-opt').forEach(btn => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.oidx);
          if (isPoll) {
            rt.votes[idx] = (rt.votes[idx] || 0) + 1;
            rt.picked = idx;
            buildElementContent(el, container);
            if (previewIso) runActions(el, 'poll-vote', 0, { preserveDom: true });
            else if (!state.isEditMode) runActions(el, 'poll-vote', 0, { preserveDom: true });
          } else {
            rt.picked = idx;
            const ok = !!opts[idx]?.correct;
            if (ok && d.scoreVar && !rt.scored) {
              rt.scored = true;
              const vars = previewIso ? previewIso.vars : state.iRuntime.vars;
              vars[d.scoreVar] = (Number(vars[d.scoreVar]) || 0) + Number(d.points || 1);
              if (!previewIso) syncLiveBindings();
            }
            buildElementContent(el, container);
            if (previewIso) runActions(el, ok ? 'quiz-correct' : 'quiz-wrong', 0, { preserveDom: true });
            else if (!state.isEditMode) runActions(el, ok ? 'quiz-correct' : 'quiz-wrong', 0, { preserveDom: true });
          }
        });
      });
      const rst = container.querySelector('.w-qp-rst');
      if (rst) rst.addEventListener('click', () => {
        rt.picked = null;
        rt.scored = false;
        rt.votes = opts.map(o => Number(o.votes) || 0);
        buildElementContent(el, container);
      });
      return;
    }
  }

  function renderSliderCalcComponent(el, container, context = {}) {
    const d = el.data || {};
    const rt = ensureRuntime(el);
    const previewIso = getPreviewIsolation(el);
    const activeVars = previewIso ? previewIso.vars : state.iRuntime.vars;
    container.innerHTML = '';
    {
      const min = Number(d.min ?? 0);
      const max = Number(d.max ?? 100);
      const step = Math.max(0.01, Number(d.step ?? 1));
      const curVal = clamp(
        Number(d.varName && activeVars[d.varName] !== undefined ? activeVars[d.varName] : rt.val),
        min, max
      );
      rt.val = curVal;
      const rangeId = `rng_${el.id}`;
      const calcVal = d.formulaEnabled ? evalSafeFormula(d.formula, curVal, activeVars) : null;
      const formattedCalc = calcVal === null ? '—' : `${d.resultPrefix || ''}${Number(calcVal.toFixed(2))}${d.resultUnit || ''}`;

      container.innerHTML = `
        <div class="w-full h-full flex flex-col justify-between gap-2.5">
          <div class="flex items-center justify-between gap-2 border-b border-subtle pb-2">
            <span class="font-display text-base font-bold truncate">${escHtml(d.title)}</span>
            ${d.varName ? `<span class="var-tag font-mono-code text-[10px] px-2 py-0.5 rounded bg-obsidian text-orange font-bold shrink-0">{{${escHtml(d.varName)}}}</span>` : ''}
          </div>
          <div class="space-y-1.5 my-auto">
            <div class="flex items-baseline justify-between gap-2">
              <label for="${rangeId}" class="font-mono-code text-xs font-bold text-muted uppercase">${escHtml(d.label)}</label>
              <span class="w-sc-val font-display text-2xl font-bold text-orange">${escHtml(d.prefix || '')}${curVal}${escHtml(d.unit || '')}</span>
            </div>
            <input id="${rangeId}" type="range" min="${min}" max="${max}" step="${step}" value="${curVal}"
              aria-valuetext="${escHtml(d.prefix || '')}${curVal}${escHtml(d.unit || '')}"
              class="w-sc-range kinetic-range"
              style="--attr-min:${min}; --attr-max:${max}; --control-value:${curVal};" />
            <div class="flex justify-between font-mono-code text-[10px] text-muted">
              <span>${escHtml(d.prefix || '')}${min}${escHtml(d.unit || '')}</span>
              <span>${escHtml(d.prefix || '')}${max}${escHtml(d.unit || '')}</span>
            </div>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div class="flex flex-wrap gap-1.5">
              ${(d.presets || []).map(p => `
                <button data-pval="${Number(p.value)}" class="w-sc-preset brutal-btn bg-soft px-2.5 py-1 rounded font-mono-code text-[10px] font-bold">${escHtml(p.label)}</button>
              `).join('')}
            </div>
            ${d.formulaEnabled ? `
              <div class="bg-obsidian text-cream px-3.5 py-2 rounded-lg flex items-center gap-2.5 ml-auto">
                <span class="font-mono-code text-[10px] text-cream/70 uppercase">${escHtml(d.resultLabel)}</span>
                <span class="w-sc-result font-display text-xl font-bold text-orange">${escHtml(formattedCalc)}</span>
              </div>` : ''}
          </div>
        </div>
      `;

      const rangeEl = container.querySelector('.w-sc-range');
      const applySliderVal = (next) => {
        const num = clamp(Number(next), min, max);
        rt.val = num;
        if (d.varName) activeVars[d.varName] = num;
        rangeEl.value = String(num);
        rangeEl.setAttribute('aria-valuetext', `${d.prefix || ''}${num}${d.unit || ''}`);
        rangeEl.style.setProperty('--attr-min', String(min));
        rangeEl.style.setProperty('--attr-max', String(max));
        rangeEl.style.setProperty('--control-value', String(num));
        if (!previewIso) syncLiveBindings();
        if (previewIso) runActions(el, 'slider-change', 0, { preserveDom: true });
        else if (!state.isEditMode) runActions(el, 'slider-change', 0, { preserveDom: true });
      };
      rangeEl.addEventListener('input', () => applySliderVal(rangeEl.value));
      container.querySelectorAll('.w-sc-preset').forEach(b => {
        b.addEventListener('click', () => applySliderVal(b.dataset.pval));
      });
      return;
    }
  }

  function renderHotspotRevealComponent(el, container, context = {}) {
    const d = el.data || {};
    const rt = ensureRuntime(el);
    container.innerHTML = '';
    {
      const pins = d.pins || [];
      const activeIdx = clamp(rt.activePin ?? 0, -1, pins.length - 1);
      const activePin = activeIdx >= 0 ? pins[activeIdx] : null;
      const visited = new Set(rt.visited || []);
      const imgUrl = safeImgSrcOrStarter(d.imageUrl);

      container.innerHTML = `
        <div class="w-full h-full flex flex-col justify-between gap-2">
          <div class="flex items-center justify-between gap-2 font-mono-code text-[10px]">
            <span class="font-display text-sm font-bold truncate">${escHtml(d.title)}</span>
            <div class="flex items-center gap-1.5 shrink-0">
              ${(state.isEditMode && state.testingId === el.id) ? `<span class="px-2 py-0.5 rounded bg-orange text-cream font-bold">DRAG PINS TO PLACE</span>` : ''}
              <span class="px-2 py-0.5 rounded bg-soft border border-obsidian font-bold">${visited.size} / ${pins.length} EXPLORED</span>
            </div>
          </div>
          <div class="w-hs-stage relative flex-1 min-h-0 border-[1.5px] border-obsidian rounded-xl overflow-hidden bg-soft">
            ${imgUrl
              ? `<img src="${escHtml(imgUrl)}" alt="${escHtml(d.title)}" class="w-full h-full object-contain pointer-events-none select-none" />`
              : `<div class="w-full h-full pattern-lines flex items-center justify-center font-mono-code text-xs text-muted">Upload an image in CONTENT to place hotspots over your diagram</div>`}
            ${pins.map((pin, idx) => {
              const isOpen = idx === activeIdx;
              const seen = visited.has(idx);
              return `
                <button data-pidx="${idx}" aria-label="${escHtml(pin.title || `Hotspot ${idx + 1}`)}" aria-pressed="${isOpen}"
                  class="w-hs-pin hotspot-pin ${isOpen ? 'is-open bg-obsidian text-cream border-orange' : seen ? 'bg-orange text-cream border-obsidian' : 'bg-cream text-obsidian border-obsidian'} absolute w-8 h-8 rounded-full border-2 font-mono-code text-xs font-bold flex items-center justify-center shadow-[2px_2px_0_#121212] cursor-pointer z-10"
                  style="left:${clamp(Number(pin.x ?? 50), 4, 96)}%; top:${clamp(Number(pin.y ?? 50), 6, 94)}%;">
                  ${idx + 1}
                </button>`;
            }).join('')}
          </div>
          <div class="bg-obsidian text-cream rounded-lg px-3.5 py-2.5 flex items-center justify-between gap-3">
            <div class="min-w-0">
              <div class="font-mono-code text-[11px] font-bold text-orange truncate">${escHtml(activePin ? activePin.title : 'Select a pin')}</div>
              <div class="font-display text-xs text-cream/90 mt-0.5 line-clamp-2">${escHtml(activePin ? activePin.body : (d.hint || 'Click any numbered marker above.'))}</div>
            </div>
            ${pins.length > 1 ? `
              <div class="flex gap-1 shrink-0 font-mono-code text-[10px]">
                <button class="w-hs-prev brutal-btn bg-cream text-obsidian px-2 py-1 rounded font-bold">&larr;</button>
                <button class="w-hs-next brutal-btn-orange px-2 py-1 rounded font-bold">&rarr;</button>
              </div>` : ''}
          </div>
        </div>
      `;

      const selectPin = (idx) => {
        if (!pins.length) return;
        const i = (idx + pins.length) % pins.length;
        rt.activePin = i;
        if (!Array.isArray(rt.visited)) rt.visited = [];
        if (!rt.visited.includes(i)) rt.visited.push(i);
        buildElementContent(el, container);
        if (!state.isEditMode) {
          runActions(el, 'hotspot-pin', 0, { preserveDom: true });
          if (rt.visited.length >= pins.length) runActions(el, 'hotspot-all', 0, { preserveDom: true });
        }
      };
      const canDragPins = state.isEditMode && state.testingId === el.id;
      container.querySelectorAll('.w-hs-pin').forEach(b => {
        let suppressClick = false;
        if (canDragPins) {
          b.style.cursor = 'grab';
          b.addEventListener('pointerdown', (ev) => {
            if (ev.button !== 0) return;
            ev.stopPropagation();
            ev.preventDefault();
            const pIdx = Number(b.dataset.pidx);
            const pin = pins[pIdx];
            const stage = container.querySelector('.w-hs-stage');
            if (!pin || !stage) return;
            const rect = stage.getBoundingClientRect();
            const snap = deepClone(state.deck);
            const startX = ev.clientX, startY = ev.clientY;
            let moved = false;
            b.style.cursor = 'grabbing';
            const onMove = (mv) => {
              if (Math.hypot(mv.clientX - startX, mv.clientY - startY) > 3) moved = true;
              const nx = clamp(((mv.clientX - rect.left) / Math.max(1, rect.width)) * 100, 4, 96);
              const ny = clamp(((mv.clientY - rect.top) / Math.max(1, rect.height)) * 100, 6, 94);
              pin.x = Math.round(nx);
              pin.y = Math.round(ny);
              b.style.left = `${pin.x}%`;
              b.style.top = `${pin.y}%`;
            };
            const onUp = () => {
              window.removeEventListener('pointermove', onMove);
              window.removeEventListener('pointerup', onUp);
              b.style.cursor = 'grab';
              if (moved) {
                suppressClick = true;
                rt.activePin = pIdx;
                recordHistory('Move Hotspot Pin', snap);
                if (!state.rightInspector.classList.contains('hidden')) renderRightBlockInspector();
                buildElementContent(el, container);
              }
            };
            window.addEventListener('pointermove', onMove);
            window.addEventListener('pointerup', onUp);
          });
        }
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          if (suppressClick) { suppressClick = false; return; }
          selectPin(Number(b.dataset.pidx));
        });
      });
      const prevB = container.querySelector('.w-hs-prev');
      const nextB = container.querySelector('.w-hs-next');
      if (prevB) prevB.addEventListener('click', () => selectPin((activeIdx < 0 ? 0 : activeIdx) - 1));
      if (nextB) nextB.addEventListener('click', () => selectPin((activeIdx < 0 ? -1 : activeIdx) + 1));
      return;
    }
  }

  function renderFlipCardComponent(el, container, context = {}) {
    const d = el.data || {};
    const rt = ensureRuntime(el);
    container.innerHTML = '';
    {
      const points = d.points || d.steps || [];
      container.innerHTML = `
        <div class="w-full h-full flex flex-col gap-2">
          <div class="flex items-center justify-between">
            <span class="w-flip-side font-mono-code text-[10px] font-bold text-muted">${rt.flipped ? 'BACK // ANSWER' : 'FRONT // PROMPT'}</span>
            <button class="w-flip-btn brutal-btn bg-obsidian text-cream px-3 py-1 rounded-md font-mono-code text-[11px] font-bold">
              ${rt.flipped ? 'FLIP TO FRONT' : 'FLIP CARD'}
            </button>
          </div>
          <div class="flip-scene flex-1 min-h-0">
            <div class="w-flip-inner flip-card-inner cursor-pointer ${rt.flipped ? 'is-flipped' : ''}">
              <div class="flip-face brutal-card bg-cream p-5 flex flex-col justify-between">
                <div class="flex justify-between border-b border-subtle pb-2 font-mono-code text-[10px]">
                  <span class="font-bold text-orange">${escHtml(d.frontTag || 'FLASHCARD')}</span>
                  <span class="text-muted">CLICK TO FLIP</span>
                </div>
                <div class="my-auto space-y-2.5 text-center px-2">
                  <div class="font-display text-3xl font-bold leading-tight">${escHtml(d.frontTitle || d.frontBtn || 'Concept')}</div>
                  <div class="font-display text-base text-muted leading-relaxed">${escHtml(d.frontPrompt || '')}</div>
                </div>
                <div class="font-mono-code text-[10px] text-orange font-bold text-center">${escHtml(d.frontHint || 'Click anywhere to reveal answer')}</div>
              </div>

              <div class="flip-face flip-face-back brutal-card bg-obsidian text-cream p-5 flex flex-col justify-between">
                <div class="flex items-center justify-between border-b border-cream/20 pb-2 font-mono-code text-[10px]">
                  <span class="font-bold text-orange">${escHtml(d.backTag || 'ANSWER')}</span>
                  <span class="text-cream/60">CLICK TO FLIP BACK</span>
                </div>
                <div class="space-y-3 my-auto overflow-auto py-1">
                  <div class="font-display text-lg font-bold leading-snug text-cream">${escHtml(d.backAnswer || '')}</div>
                  ${points.length ? `
                    <div class="grid grid-cols-1 gap-2 font-mono-code text-xs">
                      ${points.map(pt => `
                        <div class="border border-cream/25 bg-cream/5 p-2.5 rounded-lg">
                          <div class="text-orange font-bold text-[11px]">${escHtml(pt.title)}</div>
                          <div class="text-cream/80 text-[11px] mt-0.5">${escHtml(pt.desc)}</div>
                        </div>`).join('')}
                    </div>` : ''}
                </div>
                <div class="font-mono-code text-[10px] text-cream/60 text-center">${escHtml(d.frontTitle || '')}</div>
              </div>
            </div>
          </div>
        </div>
      `;
      const doFlip = () => {
        rt.flipped = !rt.flipped;
        const inner = container.querySelector('.w-flip-inner');
        const btn = container.querySelector('.w-flip-btn');
        const side = container.querySelector('.w-flip-side');
        if (inner) inner.classList.toggle('is-flipped', rt.flipped);
        if (btn) btn.textContent = rt.flipped ? 'FLIP TO FRONT' : 'FLIP CARD';
        if (side) side.textContent = rt.flipped ? 'BACK // ANSWER' : 'FRONT // PROMPT';
        if (!state.isEditMode) runActions(el, 'card-flip', 0, { preserveDom: true });
      };
      container.querySelector('.w-flip-btn').addEventListener('click', (e) => { e.stopPropagation(); doFlip(); });
      container.querySelector('.w-flip-inner').addEventListener('click', doFlip);
      return;
    }
  }

  function renderDragMatchComponent(el, container, context = {}) {
    const d = el.data || {};
    const rt = ensureRuntime(el);
    container.innerHTML = '';
    {
      const pairs = d.pairs || [];
      if (!Array.isArray(rt.order) || rt.order.length !== pairs.length) {
        rt.order = shuffleIndices(pairs.length);
        rt.matches = {};
        rt.checked = false;
      }
      const matchedTargets = new Set(Object.values(rt.matches || {}));
      let correctCount = 0;
      pairs.forEach((_, li) => { if (rt.matches[li] === li) correctCount++; });

      container.innerHTML = `
        <div class="w-full h-full flex flex-col justify-between gap-2">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-subtle pb-1.5">
            <span class="font-display text-sm font-bold">${escHtml(d.title)}</span>
            <div class="flex items-center gap-1.5 font-mono-code text-[10px]">
              <span class="text-muted hidden sm:inline">DRAG OR TAP TO PAIR</span>
              <button class="w-dm-check brutal-btn-orange px-2.5 py-1 rounded font-bold">CHECK${rt.checked ? ` (${correctCount}/${pairs.length})` : ''}</button>
              <button class="w-dm-rst brutal-btn bg-cream px-2 py-1 rounded font-bold">RESET</button>
            </div>
          </div>
          <div class="grid grid-cols-2 gap-3 flex-1 min-h-0 overflow-auto py-0.5">
            <div class="space-y-1.5">
              <div class="font-mono-code text-[9px] font-bold text-orange uppercase">${escHtml(d.leftHeader || 'ITEMS')}</div>
              ${pairs.map((p, li) => {
                const isPicked = rt.pickedLeft === li;
                const pairedTo = rt.matches[li];
                const hasPair = pairedTo !== undefined;
                let cls = isPicked ? 'border-orange bg-orange text-cream' : hasPair ? 'border-obsidian bg-soft' : 'border-obsidian bg-cream hover:bg-soft';
                if (rt.checked && hasPair) cls = pairedTo === li ? 'border-[#16A34A] bg-[#16A34A]/15' : 'border-[#D92626] bg-[#D92626]/12';
                return `
                  <div draggable="true" data-lidx="${li}" class="w-dm-left border-[1.5px] ${cls} rounded-lg px-2.5 py-2 font-display text-xs font-bold flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing select-none">
                    <span class="truncate">${escHtml(p.prompt)}</span>
                    <span class="font-mono-code text-[10px] px-1.5 py-0.5 rounded bg-obsidian text-cream shrink-0">${hasPair ? `#${rt.order.indexOf(pairedTo) + 1}` : (isPicked ? 'PICKED' : '::')}</span>
                  </div>`;
              }).join('')}
            </div>
            <div class="space-y-1.5">
              <div class="font-mono-code text-[9px] font-bold text-orange uppercase">${escHtml(d.rightHeader || 'MATCHES')}</div>
              ${rt.order.map((origIdx, slotPos) => {
                const target = pairs[origIdx];
                const pairedLeft = Object.keys(rt.matches).find(k => rt.matches[k] === origIdx);
                const hasPair = pairedLeft !== undefined;
                const leftIdxNum = hasPair ? Number(pairedLeft) : -1;
                let cls = hasPair ? 'border-obsidian bg-soft' : 'border-dashed border-obsidian/60 bg-cream';
                if (rt.checked && hasPair) cls = leftIdxNum === origIdx ? 'border-[#16A34A] bg-[#16A34A]/15' : 'border-[#D92626] bg-[#D92626]/12';
                return `
                  <div data-tidx="${origIdx}" class="w-dm-right border-[1.5px] ${cls} rounded-lg px-2.5 py-2 font-mono-code text-[11px] flex items-center justify-between gap-2 cursor-pointer transition-colors">
                    <span class="truncate font-bold"><span class="text-orange">#${slotPos + 1}</span> ${escHtml(target.match)}</span>
                    ${hasPair ? `<span class="px-1.5 py-0.5 rounded bg-orange text-cream text-[10px] font-bold shrink-0 truncate max-w-[110px]">${escHtml(pairs[leftIdxNum].prompt)}</span>` : `<span class="text-[10px] text-muted shrink-0">Drop here</span>`}
                  </div>`;
              }).join('')}
            </div>
          </div>
        </div>
      `;

      const assignPair = (lIdx, tIdx) => {
        // Remove any previous assignment to tIdx so pairing stays 1-to-1
        Object.keys(rt.matches).forEach(k => { if (rt.matches[k] === tIdx) delete rt.matches[k]; });
        rt.matches[lIdx] = tIdx;
        rt.pickedLeft = null;
        rt.checked = false;
        buildElementContent(el, container);
      };

      container.querySelectorAll('.w-dm-left').forEach(node => {
        const li = Number(node.dataset.lidx);
        node.addEventListener('click', () => {
          rt.pickedLeft = rt.pickedLeft === li ? null : li;
          buildElementContent(el, container);
        });
        node.addEventListener('dragstart', (e) => {
          rt.pickedLeft = li;
          try { e.dataTransfer.setData('text/plain', String(li)); } catch (_) {}
        });
      });

      container.querySelectorAll('.w-dm-right').forEach(slot => {
        const ti = Number(slot.dataset.tidx);
        slot.addEventListener('click', () => {
          if (rt.pickedLeft !== null && rt.pickedLeft !== undefined) {
            assignPair(rt.pickedLeft, ti);
          } else {
            const owner = Object.keys(rt.matches).find(k => rt.matches[k] === ti);
            if (owner !== undefined) { delete rt.matches[owner]; rt.checked = false; buildElementContent(el, container); }
          }
        });
        slot.addEventListener('dragover', (e) => { e.preventDefault(); slot.classList.add('border-orange'); });
        slot.addEventListener('dragleave', () => slot.classList.remove('border-orange'));
        slot.addEventListener('drop', (e) => {
          e.preventDefault();
          let li = rt.pickedLeft;
          try { const dt = e.dataTransfer.getData('text/plain'); if (dt !== '') li = Number(dt); } catch (_) {}
          if (li !== null && li !== undefined && !isNaN(li)) assignPair(li, ti);
        });
      });

      container.querySelector('.w-dm-check').addEventListener('click', () => {
        rt.checked = true;
        let matched = 0;
        pairs.forEach((_, li) => { if (rt.matches[li] === li) matched += 1; });
        const newMatches = matched - (rt.awardedMatches || 0);   // only pay for matches not yet scored
        if (d.scoreVar && newMatches > 0) {
          rt.awardedMatches = matched;
          const previewIso = getPreviewIsolation(el);
          const vars = previewIso ? previewIso.vars : state.iRuntime.vars;
          vars[d.scoreVar] = (Number(vars[d.scoreVar]) || 0) + newMatches * Number(d.pointsPerMatch || 1);
          if (!previewIso) syncLiveBindings();
        }
        buildElementContent(el, container);
        const previewIso = getPreviewIsolation(el);
        if (previewIso || !state.isEditMode) {
          runActions(el, 'match-checked', 0, { preserveDom: true });
          if (pairs.length > 0 && matched === pairs.length) runActions(el, 'match-complete', 0, { preserveDom: true });
        }
      });
      container.querySelector('.w-dm-rst').addEventListener('click', () => {
        rt.order = shuffleIndices(pairs.length);
        rt.matches = {};
        rt.pickedLeft = null;
        rt.checked = false;
        rt.scored = false;
        rt.awardedMatches = 0;
        buildElementContent(el, container);
      });
      return;
    }
  }

  function renderTimelineStepperComponent(el, container, context = {}) {
    const d = el.data || {};
    const rt = ensureRuntime(el);
    container.innerHTML = '';
    {
      const steps = d.steps || [];
      const active = clamp(rt.activeIdx ?? 0, 0, Math.max(0, steps.length - 1));
      const cur = steps[active] || { badge: 'STEP', title: '', sub: '', detail: '' };
      const layout = d.layout || 'flow';

      container.innerHTML = `
        <div class="w-full h-full flex flex-col justify-between gap-2">
          <div class="flex items-center justify-between gap-2">
            <span class="font-display text-sm font-bold truncate">${escHtml(d.title || 'Interactive Timeline')}</span>
            <div class="flex items-center gap-1.5 shrink-0 font-mono-code text-[10px]">
              <button class="w-ts-prev brutal-btn bg-cream px-2 py-1 rounded font-bold">&larr;</button>
              <button class="w-ts-next brutal-btn bg-cream px-2 py-1 rounded font-bold">&rarr;</button>
              <button class="w-ts-play brutal-btn-orange px-2.5 py-1 rounded font-bold">${escHtml(d.playLabel || 'AUTO-PLAY')}</button>
            </div>
          </div>
          ${layout === 'timeline' ? `
            <div class="grid grid-cols-12 gap-3 flex-1 min-h-0">
              <div class="col-span-5 overflow-auto pr-1 space-y-1.5 border-l-2 border-orange pl-3">
                ${steps.map((st, idx) => `
                  <button data-sidx="${idx}" class="w-ts-node w-full text-left border-[1.5px] ${active === idx ? 'border-orange bg-obsidian text-cream' : 'border-obsidian bg-cream hover:bg-soft'} rounded-lg px-2.5 py-1.5 cursor-pointer transition-colors">
                    <div class="font-mono-code text-[9px] font-bold text-orange">${escHtml(st.badge || `0${idx + 1}`)} &middot; ${escHtml(st.sub)}</div>
                    <div class="font-display text-xs font-bold truncate">${escHtml(st.title)}</div>
                  </button>`).join('')}
              </div>
              <div class="col-span-7 bg-obsidian text-cream rounded-xl p-4 flex flex-col justify-between">
                <div class="font-mono-code text-[10px] text-orange font-bold">${escHtml(cur.badge)} // ${escHtml(cur.sub)}</div>
                <div class="my-auto space-y-1.5">
                  <div class="font-display text-2xl font-bold">${escHtml(cur.title)}</div>
                  <div class="font-display text-sm text-cream/85 leading-relaxed">${escHtml(cur.detail)}</div>
                </div>
                <div class="font-mono-code text-[10px] text-cream/60">STEP ${active + 1} OF ${steps.length}</div>
              </div>
            </div>
          ` : `
            <div class="flex items-center gap-1.5 flex-1 min-h-0 overflow-x-auto py-0.5">
              ${steps.map((st, idx) => `
                ${idx > 0 && layout === 'flow' ? '<div class="text-orange font-bold text-lg shrink-0">&rarr;</div>' : ''}
                <button data-sidx="${idx}" class="w-ts-node flex-1 min-w-[110px] h-full border-2 ${active === idx ? 'border-orange bg-soft -translate-y-0.5 shadow-[3px_3px_0_#FF5500]' : 'border-obsidian bg-cream hover:bg-soft'} rounded-lg px-2.5 py-2 text-center cursor-pointer transition-all flex flex-col justify-center">
                  <div class="font-mono-code text-[9px] font-bold text-orange">${escHtml(st.badge || `0${idx + 1}`)}</div>
                  <div class="font-display text-sm font-bold mt-0.5 truncate w-full">${escHtml(st.title)}</div>
                  <div class="font-mono-code text-[10px] text-muted mt-0.5 truncate w-full">${escHtml(st.sub)}</div>
                </button>`).join('')}
            </div>
            <div class="bg-obsidian text-cream rounded-lg px-3.5 py-2 flex items-center justify-between gap-3">
              <span class="font-display text-xs sm:text-sm truncate"><span class="font-mono-code text-orange font-bold mr-1.5">${escHtml(cur.title)}:</span>${escHtml(cur.detail)}</span>
              <span class="font-mono-code text-[10px] text-cream/65 shrink-0">${active + 1}/${steps.length}</span>
            </div>
          `}
        </div>
      `;

      const previewIso = getPreviewIsolation(el);
      const clearScopedTimers = () => {
        if (previewIso) {
          previewIso.timers.forEach(clearTimeout);
          previewIso.timers.length = 0;
        } else {
          clearWidgetTimers();
        }
      };
      const addScopedTimer = (fn, ms) => {
        if (previewIso) {
          const id = setTimeout(fn, ms);
          previewIso.timers.push(id);
          return id;
        }
        return addWidgetTimer(fn, ms);
      };
      const goStep = (idx) => {
        if (!steps.length) return;
        rt.activeIdx = (idx + steps.length) % steps.length;
        buildElementContent(el, container);
        if ((previewIso || !state.isEditMode) && rt.activeIdx === steps.length - 1) runActions(el, 'step-end', 0, { preserveDom: true });
      };
      container.querySelectorAll('.w-ts-node').forEach(b => {
        b.addEventListener('click', () => { clearScopedTimers(); goStep(Number(b.dataset.sidx)); });
      });
      container.querySelector('.w-ts-prev').addEventListener('click', () => { clearScopedTimers(); goStep(active - 1); });
      container.querySelector('.w-ts-next').addEventListener('click', () => { clearScopedTimers(); goStep(active + 1); });
      container.querySelector('.w-ts-play').addEventListener('click', () => {
        clearScopedTimers();
        steps.forEach((_, idx) => {
          addScopedTimer(() => {
            rt.activeIdx = idx;
            buildElementContent(el, container);
            if ((previewIso || !state.isEditMode) && idx === steps.length - 1) runActions(el, 'step-end', 0, { preserveDom: true });
          }, idx * 950);
        });
      });
      return;
    }
  }

  // A sandboxed frame that has BOTH allow-scripts and allow-same-origin AND shares our origin can remove its own sandbox.

  function renderMediaBlockComponent(el, container, context = {}) {
    const d = el.data || {};
    const rt = ensureRuntime(el);
    container.innerHTML = '';
    {
      const isEmbed = d.mediaType === 'embed';
      const libraryAsset = d.libraryAssetId ? (state.deck.mediaLibrary || []).find(asset => asset.id === d.libraryAssetId) : null;
      const imgSrc = safeImgSrcOrStarter(d.src || libraryAsset?.src);
      const embedInfo = isEmbed ? classifyEmbedUrl(d.embedUrl) : { allowed: false, provider: 'blocked', embedUrl: '', safeLink: '' };
      const interactiveIframe = !state.isEditMode || state.testingId === el.id;
      const safeFilter = sanitizeSafeCssFilter(d.filter);
      const safePos = sanitizeSafeObjectPos(d.pos);
      const safeZoom = Math.max(0.2, Math.min(6, Number(d.zoom) || 1));

      const embedHtml = embedInfo.allowed && embedInfo.embedUrl
        ? `<iframe src="${escHtml(embedInfo.embedUrl)}" class="w-full h-full border-0 ${interactiveIframe ? '' : 'pointer-events-none'}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen sandbox="${escHtml(embedSandbox(embedInfo.embedUrl))}" referrerpolicy="strict-origin-when-cross-origin"></iframe>`
        : embedInfo.provider === 'external' && embedInfo.safeLink
          ? `<div class="p-5 text-center flex flex-col items-center justify-center gap-2 max-w-md"><div class="font-mono-code text-[10px] font-bold uppercase tracking-wider text-muted">External website link</div><div class="text-xs font-bold break-all">${escHtml(embedInfo.safeLink)}</div><div class="text-[11px] text-muted">Only YouTube and Vimeo videos embed inline for security. Open this link in a new tab instead.</div><a href="${escHtml(embedInfo.safeLink)}" target="_blank" rel="noopener noreferrer" class="brutal-btn-orange px-3 py-1.5 rounded text-[11px] font-bold no-underline mt-1">Open link</a></div>`
          : `<div class="p-4 text-center font-mono-code text-xs text-muted">Paste a YouTube or Vimeo URL to embed inline, or an HTTPS link</div>`;

      container.innerHTML = `
        <div class="w-full h-full flex flex-col justify-between gap-2">
          <div class="relative flex-1 min-h-0 rounded-lg overflow-hidden border border-obsidian/20 bg-soft flex items-center justify-center">
            ${isEmbed ? embedHtml : (
              imgSrc
                ? `<div class="w-full h-full overflow-hidden"><img src="${escHtml(imgSrc)}" alt="${escHtml(d.alt || d.caption || 'Slide media')}" class="w-full h-full ${d.fit === 'cover' ? 'object-cover' : 'object-contain'} select-none" style="filter:${escHtml(safeFilter)};transform:scale(${safeZoom});transform-origin:${escHtml(safePos)};object-position:${escHtml(safePos)}" /></div>`
                : `<div class="p-4 text-center font-mono-code text-xs text-muted">Upload an image in CONTENT, or paste/drop an image onto the slide</div>`
            )}
          </div>
          ${d.caption ? `<div class="font-mono-code text-[11px] text-muted text-center truncate">${escHtml(d.caption)}</div>` : ''}
        </div>
      `;
      return;
    }
  }

  function renderDiffSliderComponent(el, container, context = {}) {
    const d = el.data || {};
    const rt = ensureRuntime(el);
    container.innerHTML = '';
    {
      const split = clamp(Number(rt.split ?? d.split ?? 50), 0, 100);
      const isImg = d.mode === 'image';
      const lBody = d.leftBody ?? d.leftCode ?? '';
      const rBody = d.rightBody ?? d.rightCode ?? '';
      const lImg = safeImgSrcOrStarter(d.leftImage);
      const rImg = safeImgSrcOrStarter(d.rightImage);
      container.innerHTML = `
        <div class="w-full h-full flex flex-col gap-2">
          <div class="flex items-center justify-between gap-2 font-mono-code text-[11px]">
            <span class="text-muted font-bold">DRAG TO COMPARE</span>
            <div class="flex gap-1">
              <button data-snap="0" class="w-snap brutal-btn bg-cream px-2 py-0.5 rounded text-[10px] font-bold">BEFORE</button>
              <button data-snap="50" class="w-snap brutal-btn bg-soft px-2 py-0.5 rounded text-[10px] font-bold">50/50</button>
              <button data-snap="100" class="w-snap brutal-btn-orange px-2 py-0.5 rounded text-[10px] font-bold">AFTER</button>
            </div>
          </div>
          <div class="relative flex-1 min-h-0 border-[1.5px] border-obsidian rounded-lg overflow-hidden select-none">
            <div class="absolute inset-0 bg-cream p-4 flex flex-col justify-between gap-2">
              <div class="flex justify-between font-mono-code text-[10px] shrink-0">
                <span class="bg-[#D92626] text-cream px-2 py-0.5 rounded font-bold">${escHtml(d.leftBadge)}</span>
                <span class="text-muted">${escHtml(d.leftSub)}</span>
              </div>
              ${isImg && lImg
                ? `<img src="${escHtml(lImg)}" alt="${escHtml(d.leftBadge)}" class="flex-1 min-h-0 w-full object-contain" />`
                : `<div class="font-display text-sm leading-relaxed whitespace-pre-wrap overflow-auto my-auto">${escHtml(lBody)}</div>`}
              <div class="font-mono-code text-[10px] text-[#D92626] font-bold shrink-0 max-w-[46%]" style="max-width:46%">${escHtml(d.leftNote)}</div>
            </div>
            <div class="w-diff-overlay absolute inset-0 bg-obsidian text-cream p-4 flex flex-col justify-between gap-2" style="clip-path: inset(0 0 0 ${100 - split}%);">
              <div class="flex justify-between font-mono-code text-[10px] shrink-0">
                <span class="bg-orange text-cream px-2 py-0.5 rounded font-bold">${escHtml(d.rightBadge)}</span>
                <span class="text-cream/70">${escHtml(d.rightSub)}</span>
              </div>
              ${isImg && rImg
                ? `<img src="${escHtml(rImg)}" alt="${escHtml(d.rightBadge)}" class="flex-1 min-h-0 w-full object-contain" />`
                : `<div class="font-display text-sm leading-relaxed whitespace-pre-wrap overflow-auto my-auto text-orange font-bold">${escHtml(rBody)}</div>`}
              <div class="font-mono-code text-[10px] text-orange font-bold text-right shrink-0" style="max-width:46%;margin-left:auto">${escHtml(d.rightNote)}</div>
            </div>
            <div class="w-diff-line pointer-events-none absolute top-0 bottom-0 w-[3px] bg-orange" style="left: ${100 - split}%;"></div>
          </div>
          <input type="range" min="0" max="100" value="${split}" aria-label="Before and after split" class="w-diff-range diff-range w-full h-6" />
        </div>
      `;
      const range = container.querySelector('.w-diff-range');
      const overlay = container.querySelector('.w-diff-overlay');
      const line = container.querySelector('.w-diff-line');
      const setSplit = (val) => {
        rt.split = Number(val);
        range.value = rt.split;
        overlay.style.clipPath = `inset(0 0 0 ${100 - rt.split}%)`;
        line.style.left = `${100 - rt.split}%`;
      };
      range.addEventListener('input', (e) => setSplit(e.target.value));
      container.querySelectorAll('.w-snap').forEach(btn => {
        btn.addEventListener('click', () => setSplit(btn.dataset.snap));
      });
      return;
    }
  }

  function renderTabbedViewComponent(el, container, context = {}) {
    const d = el.data || {};
    const rt = ensureRuntime(el);
    container.innerHTML = '';
    {
      const tabs = d.tabs || [];
      const idx = clamp(rt.tabIdx || 0, 0, Math.max(0, tabs.length - 1));
      const cur = tabs[idx] || { label: 'TAB', title: '', body: '' };
      container.innerHTML = `
        <div class="w-full h-full flex flex-col justify-between gap-2.5">
          <div class="flex items-center justify-between border-b border-subtle pb-2">
            <span class="font-mono-code text-[10px] text-orange font-bold uppercase">MULTI-VIEW [V]</span>
            <div class="inline-flex border-[1.5px] border-obsidian rounded-md overflow-hidden font-mono-code text-[10px] font-bold">
              ${tabs.map((t, k) => `
                <button data-tidx="${k}" class="w-tv-tab px-2.5 py-1 cursor-pointer ${k > 0 ? 'border-l border-obsidian' : ''} ${k === idx ? 'bg-obsidian text-cream' : 'bg-cream text-obsidian'}">${escHtml(t.label)}</button>
              `).join('')}
            </div>
          </div>
          <div class="flex-1 bg-soft border border-subtle rounded-lg p-4 overflow-auto space-y-2">
            <div class="font-display text-xl font-bold">${escHtml(cur.title)}</div>
            <div class="font-mono-code text-xs leading-relaxed whitespace-pre-wrap text-muted">${escHtml(cur.body)}</div>
          </div>
        </div>
      `;
      container.querySelectorAll('.w-tv-tab').forEach(b => {
        b.addEventListener('click', () => { rt.tabIdx = Number(b.dataset.tidx); buildElementContent(el, container); });
      });
      return;
    }
  }

  function renderIndexGridComponent(el, container, context = {}) {
    const d = el.data || {};
    const rt = ensureRuntime(el);
    const previewIso = getPreviewIsolation(el);
    container.innerHTML = '';
    {
      const list = previewIso && Array.isArray(previewIso.slides)
        ? previewIso.slides
        : (isComponentOnly && Array.isArray(state.standaloneSnapshotSlides) ? state.standaloneSnapshotSlides : state.deck.slides);
      const activeSlideId = previewIso ? previewIso.activeSlideId : state.deck.currentSlideId;
      container.innerHTML = `
        <div class="w-full h-full grid grid-cols-3 gap-3 content-start overflow-auto p-1">
          ${list.map((s, idx) => `
            <div class="brutal-card ${!isComponentOnly && s.id === activeSlideId ? 'bg-obsidian text-cream' : 'bg-cream'} p-3.5 flex items-center justify-between gap-2">
              <div class="min-w-0">
                <div class="font-mono-code text-[10px] text-orange font-bold">${String(idx + 1).padStart(2, '0')} // SLIDE</div>
                <div class="font-display font-bold text-base truncate mt-0.5">${escHtml(s.title)}</div>
              </div>
              <button type="button" data-jump-id="${escHtml(s.id)}" class="w-idx-go ${!isComponentOnly && s.id === activeSlideId ? 'brutal-btn-orange' : 'brutal-btn bg-obsidian text-cream'} px-2.5 py-1 rounded font-mono-code text-[10px] font-bold shrink-0 cursor-pointer">${escHtml(isComponentOnly ? 'LOCKED' : (d.buttonLabel || 'GO ->'))}</button>
            </div>
          `).join('')}
        </div>
      `;
      container.querySelectorAll('.w-idx-go').forEach(b => {
        b.addEventListener('click', (e) => {
          if (previewIso) {
            e.stopPropagation();
            if (typeof previewIso.onNavigate === 'function') previewIso.onNavigate(b.dataset.jumpId);
            return;
          }
          if (isComponentOnly) showComponentToast('Slide navigation requires the full presentation.');
          else goToSlideById(b.dataset.jumpId);
        });
      });
      return;
    }
  }

  return { renderDiffSliderComponent, renderDragMatchComponent, renderFlipCardComponent, renderHotspotRevealComponent, renderIndexGridComponent, renderMediaBlockComponent, renderQuizPollComponent, renderSliderCalcComponent, renderTabbedViewComponent, renderTimelineStepperComponent };
}
