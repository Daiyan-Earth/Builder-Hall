export function createInspectors({
  addInspCheck, addInspField, addInspImageUpload, addInspNumber, addInspSelect, addInspVizColor,
  blockInspBody, blockInspTitle, clamp, cleanName, deepClone, inspButton, inspEdit, netModel,
  netParseEdges, recordHistory, renderActionsEditor, renderArtboard, renderRightBlockInspector,
  showToast, widgetRuntime, state
}) {
  function inspectQuizPollComponent(el, api) {
    const d = el.data || (el.data = {});
    const refreshRuntimeAndArtboard = () => { delete widgetRuntime[el.id]; renderArtboard(); };
    {
      addInspSelect(blockInspBody, 'Mode', [['quiz', 'Quiz (Right / Wrong + Explanation)'], ['poll', 'Live Poll (Audience Vote Bars)']], d.mode || 'quiz', v => { d.mode = v; delete widgetRuntime[el.id]; });
      addInspField(blockInspBody, 'Question', d.question, v => d.question = v, true);
      if (d.mode !== 'poll') {
        addInspField(blockInspBody, 'Explanation (shown after answer)', d.explanation || '', v => d.explanation = v, true);
        const row = document.createElement('div');
        row.className = 'grid grid-cols-2 gap-2';
        addInspField(row, 'Score Variable', d.scoreVar || '', v => d.scoreVar = cleanName(v));
        addInspNumber(row, 'Points', d.points ?? 1, v => d.points = v, '1');
        blockInspBody.appendChild(row);
      }
      addInspCheck(blockInspBody, 'Show Reset Button', d.allowReset !== false, v => d.allowReset = v);

      const hdr = document.createElement('div');
      hdr.className = 'flex items-center justify-between pt-2 border-t border-subtle';
      hdr.innerHTML = '<span class="text-[10px] font-bold text-orange">OPTIONS</span><button class="brutal-btn-orange px-2 py-0.5 rounded text-[10px] font-bold">+ OPTION</button>';
      hdr.querySelector('button').addEventListener('click', () => {
        const snap = deepClone(state.deck);
        d.options.push({ label: `Option ${d.options.length + 1}`, votes: 0, correct: false });
        recordHistory('Add Quiz Option', snap);
        delete widgetRuntime[el.id];
        renderRightBlockInspector();
        renderArtboard();
      });
      blockInspBody.appendChild(hdr);

      (d.options || []).forEach((opt, idx) => {
        const box = document.createElement('div');
        box.className = 'p-2.5 border border-obsidian rounded-lg bg-soft/60 space-y-1.5';
        const top = document.createElement('div');
        top.className = 'flex justify-between items-center text-[10px] font-bold';
        top.innerHTML = `<span>OPTION ${String.fromCharCode(65 + idx)}</span>${d.options.length > 2 ? '<button class="text-[#D92626] cursor-pointer">REMOVE</button>' : ''}`;
        const rm = top.querySelector('button');
        if (rm) rm.addEventListener('click', () => {
          const snap = deepClone(state.deck);
          d.options.splice(idx, 1);
          recordHistory('Remove Option', snap);
          delete widgetRuntime[el.id];
          renderRightBlockInspector();
          renderArtboard();
        });
        box.appendChild(top);
        addInspField(box, 'Label', opt.label, v => opt.label = v);
        if (d.mode !== 'poll') {
          addInspCheck(box, 'Correct Answer', !!opt.correct, v => opt.correct = v);
        } else {
          addInspNumber(box, 'Initial Votes', opt.votes ?? 0, v => { opt.votes = Math.max(0, v); delete widgetRuntime[el.id]; }, '1');
        }
        blockInspBody.appendChild(box);
      });
    }
  }

  function inspectSliderCalcComponent(el, api) {
    const d = el.data || (el.data = {});
    const refreshRuntimeAndArtboard = () => { delete widgetRuntime[el.id]; renderArtboard(); };
    {
      addInspField(blockInspBody, 'Card Title', d.title, v => d.title = v);
      addInspField(blockInspBody, 'Slider Label', d.label, v => d.label = v);
      addInspField(blockInspBody, 'Variable Name (use {{name}} anywhere)', d.varName || '', v => { d.varName = cleanName(v); delete widgetRuntime[el.id]; });
      const g1 = document.createElement('div'); g1.className = 'grid grid-cols-2 gap-2';
      addInspNumber(g1, 'Min', d.min ?? 0, v => { d.min = v; delete widgetRuntime[el.id]; });
      addInspNumber(g1, 'Max', d.max ?? 100, v => { d.max = v; delete widgetRuntime[el.id]; });
      addInspNumber(g1, 'Step', d.step ?? 1, v => { d.step = Math.max(0.01, v); });
      addInspNumber(g1, 'Default', d.defaultValue ?? 50, v => { d.defaultValue = v; delete widgetRuntime[el.id]; });
      blockInspBody.appendChild(g1);
      const g2 = document.createElement('div'); g2.className = 'grid grid-cols-2 gap-2';
      addInspField(g2, 'Prefix (e.g. $)', d.prefix || '', v => d.prefix = v);
      addInspField(g2, 'Unit (e.g. %)', d.unit || '', v => d.unit = v);
      blockInspBody.appendChild(g2);

      addInspCheck(blockInspBody, 'Show Live Formula Result', !!d.formulaEnabled, v => d.formulaEnabled = v);
      if (d.formulaEnabled) {
        addInspField(blockInspBody, 'Result Label', d.resultLabel || 'Result', v => d.resultLabel = v);
        addInspField(blockInspBody, 'Formula (use val or var names)', d.formula || 'val * 2', v => d.formula = v);
        const g3 = document.createElement('div'); g3.className = 'grid grid-cols-2 gap-2';
        addInspField(g3, 'Result Prefix', d.resultPrefix || '', v => d.resultPrefix = v);
        addInspField(g3, 'Result Unit', d.resultUnit || '', v => d.resultUnit = v);
        blockInspBody.appendChild(g3);
      }

      const hdr = document.createElement('div');
      hdr.className = 'flex items-center justify-between pt-2 border-t border-subtle';
      hdr.innerHTML = '<span class="text-[10px] font-bold text-orange">QUICK PRESETS</span><button class="brutal-btn-orange px-2 py-0.5 rounded text-[10px] font-bold">+ PRESET</button>';
      hdr.querySelector('button').addEventListener('click', () => {
        const snap = deepClone(state.deck);
        (d.presets = d.presets || []).push({ label: 'Preset', value: d.defaultValue ?? 50 });
        recordHistory('Add Slider Preset', snap);
        renderRightBlockInspector();
        renderArtboard();
      });
      blockInspBody.appendChild(hdr);
      (d.presets || []).forEach((pr, idx) => {
        const box = document.createElement('div');
        box.className = 'p-2 border border-obsidian rounded-lg bg-soft/60 space-y-1';
        const top = document.createElement('div');
        top.className = 'flex justify-between text-[10px] font-bold';
        top.innerHTML = `<span>PRESET ${idx + 1}</span><button class="text-[#D92626] cursor-pointer">REMOVE</button>`;
        top.querySelector('button').addEventListener('click', () => {
          const snap = deepClone(state.deck);
          d.presets.splice(idx, 1);
          recordHistory('Remove Preset', snap);
          renderRightBlockInspector();
          renderArtboard();
        });
        box.appendChild(top);
        const row = document.createElement('div'); row.className = 'grid grid-cols-2 gap-1.5';
        addInspField(row, 'Label', pr.label, v => pr.label = v);
        addInspNumber(row, 'Value', pr.value, v => pr.value = v);
        box.appendChild(row);
        blockInspBody.appendChild(box);
      });
    }
  }

  function inspectHotspotRevealComponent(el, api) {
    const d = el.data || (el.data = {});
    const refreshRuntimeAndArtboard = () => { delete widgetRuntime[el.id]; renderArtboard(); };
    {
      addInspField(blockInspBody, 'Diagram Title', d.title, v => d.title = v);
      addInspImageUpload(blockInspBody, 'Background Diagram / Photo', d.imageUrl, v => d.imageUrl = v);

      const hdr = document.createElement('div');
      hdr.className = 'flex items-center justify-between pt-2 border-t border-subtle';
      hdr.innerHTML = '<span class="text-[10px] font-bold text-orange">HOTSPOT PINS</span><button class="brutal-btn-orange px-2 py-0.5 rounded text-[10px] font-bold">+ PIN</button>';
      const tip = document.createElement('div');
      tip.className = 'p-2 rounded bg-soft border border-subtle text-[10px] text-muted';
      tip.textContent = 'Tip: Click TRY / INTERACT on the canvas pill to drag numbered pins directly onto your diagram.';
      blockInspBody.appendChild(tip);
      hdr.querySelector('button').addEventListener('click', () => {
        const snap = deepClone(state.deck);
        (d.pins = d.pins || []).push({ x: 50, y: 50, title: `Pin ${(d.pins || []).length + 1}`, body: 'Explain what this part does.' });
        recordHistory('Add Hotspot Pin', snap);
        delete widgetRuntime[el.id];
        renderRightBlockInspector();
        renderArtboard();
      });
      blockInspBody.appendChild(hdr);

      (d.pins || []).forEach((pin, idx) => {
        const box = document.createElement('div');
        box.className = 'p-2.5 border border-obsidian rounded-lg bg-soft/60 space-y-1.5';
        const top = document.createElement('div');
        top.className = 'flex justify-between text-[10px] font-bold';
        top.innerHTML = `<span>PIN #${idx + 1}</span>${d.pins.length > 1 ? '<button class="text-[#D92626] cursor-pointer">REMOVE</button>' : ''}`;
        const rm = top.querySelector('button');
        if (rm) rm.addEventListener('click', () => {
          const snap = deepClone(state.deck);
          d.pins.splice(idx, 1);
          recordHistory('Remove Pin', snap);
          delete widgetRuntime[el.id];
          renderRightBlockInspector();
          renderArtboard();
        });
        box.appendChild(top);
        addInspField(box, 'Pin Title', pin.title, v => pin.title = v);
        addInspField(box, 'Description', pin.body, v => pin.body = v, true);
        const coords = document.createElement('div'); coords.className = 'grid grid-cols-2 gap-1.5';
        addInspNumber(coords, 'X % (4–96)', pin.x ?? 50, v => pin.x = clamp(v, 4, 96), '1');
        addInspNumber(coords, 'Y % (6–94)', pin.y ?? 50, v => pin.y = clamp(v, 6, 94), '1');
        box.appendChild(coords);
        blockInspBody.appendChild(box);
      });
    }
  }

  function inspectFlipCardComponent(el, api) {
    const d = el.data || (el.data = {});
    const refreshRuntimeAndArtboard = () => { delete widgetRuntime[el.id]; renderArtboard(); };
    {
      addInspField(blockInspBody, 'Front Tag', d.frontTag || '', v => d.frontTag = v);
      addInspField(blockInspBody, 'Front Headline / Term', d.frontTitle || '', v => d.frontTitle = v);
      addInspField(blockInspBody, 'Front Prompt / Question', d.frontPrompt || '', v => d.frontPrompt = v, true);
      addInspField(blockInspBody, 'Front Hint', d.frontHint || '', v => d.frontHint = v);
      addInspField(blockInspBody, 'Back Tag', d.backTag || '', v => d.backTag = v);
      addInspField(blockInspBody, 'Back Answer', d.backAnswer || '', v => d.backAnswer = v, true);

      const list = d.points || (d.points = []);
      const hdr = document.createElement('div');
      hdr.className = 'flex items-center justify-between pt-2 border-t border-subtle';
      hdr.innerHTML = '<span class="text-[10px] font-bold text-orange">BACK KEY POINTS</span><button class="brutal-btn-orange px-2 py-0.5 rounded text-[10px] font-bold">+ POINT</button>';
      hdr.querySelector('button').addEventListener('click', () => {
        const snap = deepClone(state.deck);
        list.push({ title: `Key Point ${list.length + 1}`, desc: 'Supporting detail' });
        recordHistory('Add Flashcard Point', snap);
        renderRightBlockInspector();
        renderArtboard();
      });
      blockInspBody.appendChild(hdr);

      list.forEach((pt, idx) => {
        const box = document.createElement('div');
        box.className = 'p-2.5 border border-obsidian rounded-lg bg-soft/60 space-y-1.5';
        const top = document.createElement('div');
        top.className = 'flex justify-between text-[10px] font-bold';
        top.innerHTML = `<span>POINT ${idx + 1}</span><button class="text-[#D92626] cursor-pointer">REMOVE</button>`;
        top.querySelector('button').addEventListener('click', () => {
          const snap = deepClone(state.deck);
          list.splice(idx, 1);
          recordHistory('Remove Point', snap);
          renderRightBlockInspector();
          renderArtboard();
        });
        box.appendChild(top);
        addInspField(box, 'Title', pt.title, v => pt.title = v);
        addInspField(box, 'Detail', pt.desc, v => pt.desc = v);
        blockInspBody.appendChild(box);
      });
    }
  }

  function inspectDragMatchComponent(el, api) {
    const d = el.data || (el.data = {});
    const refreshRuntimeAndArtboard = () => { delete widgetRuntime[el.id]; renderArtboard(); };
    {
      addInspField(blockInspBody, 'Activity Title', d.title, v => d.title = v);
      const hRow = document.createElement('div'); hRow.className = 'grid grid-cols-2 gap-2';
      addInspField(hRow, 'Left Header', d.leftHeader || 'ITEMS', v => d.leftHeader = v);
      addInspField(hRow, 'Right Header', d.rightHeader || 'MATCHES', v => d.rightHeader = v);
      blockInspBody.appendChild(hRow);
      const sRow = document.createElement('div'); sRow.className = 'grid grid-cols-2 gap-2';
      addInspField(sRow, 'Score Variable', d.scoreVar || '', v => d.scoreVar = cleanName(v));
      addInspNumber(sRow, 'Pts / Match', d.pointsPerMatch ?? 1, v => d.pointsPerMatch = v, '1');
      blockInspBody.appendChild(sRow);

      const hdr = document.createElement('div');
      hdr.className = 'flex items-center justify-between pt-2 border-t border-subtle';
      hdr.innerHTML = '<span class="text-[10px] font-bold text-orange">MATCHING PAIRS</span><button class="brutal-btn-orange px-2 py-0.5 rounded text-[10px] font-bold">+ PAIR</button>';
      hdr.querySelector('button').addEventListener('click', () => {
        const snap = deepClone(state.deck);
        d.pairs.push({ prompt: `Item ${d.pairs.length + 1}`, match: `Match ${d.pairs.length + 1}` });
        recordHistory('Add Match Pair', snap);
        delete widgetRuntime[el.id];
        renderRightBlockInspector();
        renderArtboard();
      });
      blockInspBody.appendChild(hdr);

      (d.pairs || []).forEach((pr, idx) => {
        const box = document.createElement('div');
        box.className = 'p-2.5 border border-obsidian rounded-lg bg-soft/60 space-y-1.5';
        const top = document.createElement('div');
        top.className = 'flex justify-between text-[10px] font-bold';
        top.innerHTML = `<span>PAIR ${idx + 1}</span>${d.pairs.length > 2 ? '<button class="text-[#D92626] cursor-pointer">REMOVE</button>' : ''}`;
        const rm = top.querySelector('button');
        if (rm) rm.addEventListener('click', () => {
          const snap = deepClone(state.deck);
          d.pairs.splice(idx, 1);
          recordHistory('Remove Pair', snap);
          delete widgetRuntime[el.id];
          renderRightBlockInspector();
          renderArtboard();
        });
        box.appendChild(top);
        addInspField(box, 'Left Prompt', pr.prompt, v => pr.prompt = v);
        addInspField(box, 'Correct Match', pr.match, v => pr.match = v);
        blockInspBody.appendChild(box);
      });
    }
  }

  function inspectTimelineStepperComponent(el, api) {
    const d = el.data || (el.data = {});
    const refreshRuntimeAndArtboard = () => { delete widgetRuntime[el.id]; renderArtboard(); };
    {
      addInspSelect(blockInspBody, 'Visual Layout', [['flow', 'Horizontal Arrow Flow'], ['timeline', 'Vertical Timeline + Detail'], ['cards', 'Step Cards']], d.layout || 'flow', v => d.layout = v);
      addInspField(blockInspBody, 'Title', d.title || '', v => d.title = v);
      addInspField(blockInspBody, 'Auto-Play Button', d.playLabel || 'AUTO-PLAY', v => d.playLabel = v);

      const hdr = document.createElement('div');
      hdr.className = 'flex items-center justify-between pt-2 border-t border-subtle';
      hdr.innerHTML = '<span class="text-[10px] font-bold text-orange">STEPS</span><button class="brutal-btn-orange px-2 py-0.5 rounded text-[10px] font-bold">+ STEP</button>';
      hdr.querySelector('button').addEventListener('click', () => {
        const snap = deepClone(state.deck);
        d.steps.push({ badge: `STEP 0${d.steps.length + 1}`, title: 'New Step', sub: 'Subtitle', detail: 'Describe what happens in this stage.' });
        recordHistory('Add Step', snap);
        renderRightBlockInspector();
        renderArtboard();
      });
      blockInspBody.appendChild(hdr);

      (d.steps || []).forEach((st, idx) => {
        const box = document.createElement('div');
        box.className = 'p-2.5 border border-obsidian rounded-lg bg-soft/60 space-y-1.5';
        const top = document.createElement('div');
        top.className = 'flex justify-between text-[10px] font-bold';
        top.innerHTML = `<span>STEP 0${idx + 1}</span>${d.steps.length > 2 ? '<button class="text-[#D92626] cursor-pointer">REMOVE</button>' : ''}`;
        const rm = top.querySelector('button');
        if (rm) rm.addEventListener('click', () => {
          const snap = deepClone(state.deck);
          d.steps.splice(idx, 1);
          recordHistory('Remove Step', snap);
          refreshRuntimeAndArtboard();
          renderRightBlockInspector();
        });
        box.appendChild(top);
        addInspField(box, 'Badge / Date', st.badge || '', v => st.badge = v);
        addInspField(box, 'Title', st.title || '', v => st.title = v);
        addInspField(box, 'Subtitle', st.sub || '', v => st.sub = v);
        addInspField(box, 'Details', st.detail || '', v => st.detail = v, true);
        blockInspBody.appendChild(box);
      });
    }
  }

  function inspectMediaBlockComponent(el, api) {
    const d = el.data || (el.data = {});
    const refreshRuntimeAndArtboard = () => { delete widgetRuntime[el.id]; renderArtboard(); };
    {
      addInspSelect(blockInspBody, 'Media Type', [['image', 'Image (Upload or URL)'], ['embed', 'Video / Web Embed (YouTube, Vimeo, HTTPS)']], d.mediaType || 'image', v => d.mediaType = v);
      if ((d.mediaType || 'image') === 'image') {
        addInspImageUpload(blockInspBody, 'Image File', d.src, v => d.src = v);
        addInspSelect(blockInspBody, 'Image Fit', [['contain', 'Fit Whole Image (Contain)'], ['cover', 'Fill Frame (Cover)']], d.fit || 'contain', v => d.fit = v);
        addInspSelect(blockInspBody, 'Filter', [['none','None'],['grayscale(1)','Black & white'],['sepia(.8)','Sepia'],['brightness(1.25)','Brighter'],['brightness(.7)','Darker'],['contrast(1.35)','More contrast'],['saturate(1.6)','Vivid'],['blur(4px)','Blur']], d.filter || 'none', v => d.filter = v);
        addInspSelect(blockInspBody, 'Crop Zoom', [['1','None'],['1.25','125%'],['1.5','150%'],['2','200%'],['3','300%']], String(d.zoom || 1), v => d.zoom = v);
        addInspSelect(blockInspBody, 'Crop Focus', ['0% 0%','50% 0%','100% 0%','0% 50%','50% 50%','100% 50%','0% 100%','50% 100%','100% 100%'].map((p, n) => [p, ['Top left','Top','Top right','Left','Centre','Right','Bottom left','Bottom','Bottom right'][n]]), d.pos || '50% 50%', v => d.pos = v);
        addInspField(blockInspBody, 'Alt Description', d.alt || '', v => d.alt = v);
      } else {
        addInspField(blockInspBody, 'YouTube / Vimeo / HTTPS URL', d.embedUrl || '', v => d.embedUrl = v.trim());
      }
      addInspField(blockInspBody, 'Caption', d.caption || '', v => d.caption = v);
    }
  }

  function inspectDiffSliderComponent(el, api) {
    const d = el.data || (el.data = {});
    const refreshRuntimeAndArtboard = () => { delete widgetRuntime[el.id]; renderArtboard(); };
    {
      addInspSelect(blockInspBody, 'Comparison Mode', [['text', 'Text Cards'], ['image', 'Side-by-Side Images']], d.mode || 'text', v => d.mode = v);
      addInspField(blockInspBody, 'Before Badge', d.leftBadge, v => d.leftBadge = v);
      addInspField(blockInspBody, 'Before Subtitle', d.leftSub, v => d.leftSub = v);
      if (d.mode === 'image') {
        addInspImageUpload(blockInspBody, 'Before Image', d.leftImage, v => d.leftImage = v);
      } else {
        addInspField(blockInspBody, 'Before Content', d.leftBody ?? d.leftCode ?? '', v => { d.leftBody = v; delete d.leftCode; }, true);
      }
      addInspField(blockInspBody, 'Before Footer Note', d.leftNote, v => d.leftNote = v);

      addInspField(blockInspBody, 'After Badge', d.rightBadge, v => d.rightBadge = v);
      addInspField(blockInspBody, 'After Subtitle', d.rightSub, v => d.rightSub = v);
      if (d.mode === 'image') {
        addInspImageUpload(blockInspBody, 'After Image', d.rightImage, v => d.rightImage = v);
      } else {
        addInspField(blockInspBody, 'After Content', d.rightBody ?? d.rightCode ?? '', v => { d.rightBody = v; delete d.rightCode; }, true);
      }
      addInspField(blockInspBody, 'After Footer Note', d.rightNote, v => d.rightNote = v);
    }
  }

  function inspectTabbedViewComponent(el, api) {
    const d = el.data || (el.data = {});
    const refreshRuntimeAndArtboard = () => { delete widgetRuntime[el.id]; renderArtboard(); };
    {
      const hdr = document.createElement('div');
      hdr.className = 'flex items-center justify-between';
      hdr.innerHTML = '<span class="text-[10px] font-bold text-orange">VIEW TABS</span><button class="brutal-btn-orange px-2 py-0.5 rounded text-[10px] font-bold">+ TAB</button>';
      hdr.querySelector('button').addEventListener('click', () => {
        const snap = deepClone(state.deck);
        d.tabs.push({ label: `TAB ${d.tabs.length + 1}`, title: 'New View', body: 'Add content for this tab.' });
        recordHistory('Add View Tab', snap);
        renderRightBlockInspector();
        renderArtboard();
      });
      blockInspBody.appendChild(hdr);

      (d.tabs || []).forEach((tb, idx) => {
        const box = document.createElement('div');
        box.className = 'p-2.5 border border-obsidian rounded-lg bg-soft/60 space-y-1.5';
        const top = document.createElement('div');
        top.className = 'flex justify-between text-[10px] font-bold';
        top.innerHTML = `<span>TAB ${idx + 1}</span>${d.tabs.length > 1 ? '<button class="text-[#D92626] cursor-pointer">REMOVE</button>' : ''}`;
        const rm = top.querySelector('button');
        if (rm) rm.addEventListener('click', () => {
          const snap = deepClone(state.deck);
          d.tabs.splice(idx, 1);
          recordHistory('Remove Tab', snap);
          renderRightBlockInspector();
          refreshRuntimeAndArtboard();
        });
        box.appendChild(top);
        addInspField(box, 'Tab Label', tb.label, v => tb.label = v);
        addInspField(box, 'Headline', tb.title, v => tb.title = v);
        addInspField(box, 'Body Text', tb.body, v => tb.body = v, true);
        blockInspBody.appendChild(box);
      });
    }
  }

  function inspectIndexGridComponent(el, api) {
    const d = el.data || (el.data = {});
    const refreshRuntimeAndArtboard = () => { delete widgetRuntime[el.id]; renderArtboard(); };
    {
      addInspField(blockInspBody, 'Jump Button Text', d.buttonLabel || 'GO ->', v => d.buttonLabel = v);
      const note = document.createElement('div');
      note.className = 'p-2.5 bg-soft border border-subtle rounded text-[10px] text-muted';
      note.textContent = 'This block automatically lists every slide in your deck and lets presenters jump directly to any slide.';
      blockInspBody.appendChild(note);
    }
  }

  function inspectChartBlockComponent(el, api) {
    const d = el.data || (el.data = {});
    const refreshRuntimeAndArtboard = () => { delete widgetRuntime[el.id]; renderArtboard(); };
    {
      addInspField(blockInspBody, 'Chart Title', d.title || '', v => d.title = v);
      addInspSelect(blockInspBody, 'Default Chart Type', [['bar', 'Bar Chart'], ['hbar', 'Horizontal Bars'], ['line', 'Line Chart'], ['area', 'Area Chart'], ['pie', 'Pie Chart'], ['donut', 'Donut Chart']], d.chartType || 'bar', v => {
        d.chartType = v;
        if (widgetRuntime[el.id]) widgetRuntime[el.id].chartType = v;
      });
      const row = document.createElement('div'); row.className = 'grid grid-cols-2 gap-1.5';
      addInspField(row, 'Unit Suffix (e.g. %)', d.unit ?? '', v => d.unit = v);
      addInspField(row, 'Save Clicked Var', d.selectedVar || '', v => d.selectedVar = cleanName(v));
      blockInspBody.appendChild(row);
      addInspCheck(blockInspBody, 'Show Numeric Labels', d.showValues !== false, v => d.showValues = v);
      addInspCheck(blockInspBody, 'Show Chart-Type Switcher Buttons', d.allowSwitch !== false, v => d.allowSwitch = v);

      const colHdr = document.createElement('div');
      colHdr.className = 'pt-2 border-t border-subtle text-[10px] font-bold text-orange';
      colHdr.textContent = 'COLORS';
      blockInspBody.appendChild(colHdr);
      addInspCheck(blockInspBody, 'Use Multi-Color Series Palette', !!d.useItemColors, v => d.useItemColors = v);
      addInspVizColor(blockInspBody, 'Primary Series Color', d.seriesColor || '', d.seriesColorMode || '', 1, next => { d.seriesColor = next.color; d.seriesColorMode = next.colorMode; });
      addInspVizColor(blockInspBody, 'Active Highlight Color', d.highlightColor || '', d.highlightColorMode || '', 0, next => { d.highlightColor = next.color; d.highlightColorMode = next.colorMode; });

      const hdr = document.createElement('div');
      hdr.className = 'flex items-center justify-between pt-2 border-t border-subtle';
      hdr.innerHTML = '<span class="text-[10px] font-bold text-orange">DATA POINTS (supports {{var}})</span><button class="brutal-btn-orange px-2 py-0.5 rounded text-[10px] font-bold">+ POINT</button>';
      hdr.querySelector('button').addEventListener('click', () => {
        const snap = deepClone(state.deck);
        (d.items = d.items || []).push({ label: `Item ${d.items.length + 1}`, value: '50', note: 'Key insight for this item.', color: '', colorMode: 'auto' });
        recordHistory('Add Chart Point', snap);
        renderRightBlockInspector();
        renderArtboard();
      });
      blockInspBody.appendChild(hdr);

      (d.items || []).forEach((it, idx) => {
        const box = document.createElement('div');
        box.className = 'p-2.5 border border-obsidian rounded-lg bg-soft/60 space-y-1.5';
        const top = document.createElement('div');
        top.className = 'flex justify-between text-[10px] font-bold';
        top.innerHTML = `<span>POINT ${idx + 1}</span>${d.items.length > 1 ? '<button class="text-[#D92626] cursor-pointer">REMOVE</button>' : ''}`;
        const rm = top.querySelector('button');
        if (rm) rm.addEventListener('click', () => {
          const snap = deepClone(state.deck);
          d.items.splice(idx, 1);
          recordHistory('Remove Chart Point', snap);
          delete widgetRuntime[el.id];
          renderRightBlockInspector();
          renderArtboard();
        });
        box.appendChild(top);
        const ptRow = document.createElement('div'); ptRow.className = 'grid grid-cols-2 gap-1.5';
        addInspField(ptRow, 'Label', it.label, v => it.label = v);
        addInspField(ptRow, 'Value / {{var}}', String(it.value ?? ''), v => it.value = v);
        box.appendChild(ptRow);
        addInspField(box, 'Insight Note', it.note || '', v => it.note = v);
        addInspVizColor(box, 'Slice / Item Color', it.color || '', it.colorMode || '', idx, next => { it.color = next.color; it.colorMode = next.colorMode; });
        blockInspBody.appendChild(box);
      });
    }
  }

  function inspectGraphPlotComponent(el, api) {
    const d = el.data || (el.data = {});
    const refreshRuntimeAndArtboard = () => { delete widgetRuntime[el.id]; renderArtboard(); };
    {
      const resetView = () => { if (widgetRuntime[el.id]) widgetRuntime[el.id].view = null; };
      const numField = (parent, label, key, afterSet) => addInspField(parent, label, String(d[key] ?? ''), v => {
        const nv = Number(v);
        if (v !== '' && Number.isFinite(nv)) { d[key] = nv; if (afterSet) afterSet(); }
      });
      addInspField(blockInspBody, 'Graph Title', d.title || '', v => d.title = v);
      const hint = document.createElement('div');
      hint.className = 'p-2 bg-soft border border-subtle rounded text-[10px] text-muted leading-snug';
      hint.textContent = 'Type formulas in x, e.g. a*sin(b*x) or x^2 - 4. Supported: + - * / ^, brackets, pi, e, sin cos tan sqrt abs ln log exp pow min max. Parameters (a, b...) and deck variables can be used too. 2x and 3(x+1) work.';
      blockInspBody.appendChild(hint);

      const cHdr = document.createElement('div');
      cHdr.className = 'flex items-center justify-between pt-2 border-t border-subtle';
      cHdr.innerHTML = '<span class="text-[10px] font-bold text-orange">CURVES (max 4)</span><button class="brutal-btn-orange px-2 py-0.5 rounded text-[10px] font-bold">+ CURVE</button>';
      cHdr.querySelector('button').addEventListener('click', () => {
        if ((d.curves || []).length >= 4) return;
        const snap = deepClone(state.deck);
        (d.curves = d.curves || []).push({ expr: 'x', color: '', colorMode: 'auto' });
        recordHistory('Add Curve', snap);
        renderRightBlockInspector();
        renderArtboard();
      });
      blockInspBody.appendChild(cHdr);
      (d.curves || []).forEach((c, idx) => {
        const box = document.createElement('div');
        box.className = 'p-2.5 border border-obsidian rounded-lg bg-soft/60 space-y-1.5';
        const top = document.createElement('div');
        top.className = 'flex justify-between text-[10px] font-bold';
        top.innerHTML = `<span>f${idx + 1}(x)</span>${d.curves.length > 1 ? '<button class="text-[#D92626] cursor-pointer">REMOVE</button>' : ''}`;
        const rm = top.querySelector('button');
        if (rm) rm.addEventListener('click', () => {
          const snap = deepClone(state.deck);
          d.curves.splice(idx, 1);
          recordHistory('Remove Curve', snap);
          renderRightBlockInspector();
          renderArtboard();
        });
        box.appendChild(top);
        addInspField(box, 'y =', c.expr || '', v => c.expr = v);
        addInspVizColor(box, 'Curve Color', c.color || '', c.colorMode || '', idx, next => { c.color = next.color; c.colorMode = next.colorMode; });
        blockInspBody.appendChild(box);
      });

      const vHdr = document.createElement('div');
      vHdr.className = 'pt-2 border-t border-subtle text-[10px] font-bold text-orange';
      vHdr.textContent = 'VISIBLE RANGE';
      blockInspBody.appendChild(vHdr);
      const vRow = document.createElement('div');
      vRow.className = 'grid grid-cols-2 gap-1.5';
      numField(vRow, 'X min', 'xMin', resetView); numField(vRow, 'X max', 'xMax', resetView);
      numField(vRow, 'Y min', 'yMin', resetView); numField(vRow, 'Y max', 'yMax', resetView);
      blockInspBody.appendChild(vRow);
      addInspCheck(blockInspBody, 'Show Grid & Tick Labels', d.showGrid !== false, v => d.showGrid = v);
      addInspCheck(blockInspBody, 'Mark Roots & Intersections', d.showKeyPoints !== false, v => d.showKeyPoints = v);
      addInspCheck(blockInspBody, 'Allow Pan / Zoom (drag, scroll)', d.allowPanZoom !== false, v => d.allowPanZoom = v);
      addInspCheck(blockInspBody, 'Start With Tangent Line On', !!d.showTangent, v => { d.showTangent = v; if (widgetRuntime[el.id]) widgetRuntime[el.id].tangent = v; });
      const tRow = document.createElement('div');
      tRow.className = 'grid grid-cols-2 gap-1.5';
      addInspField(tRow, 'Save Trace X Var', d.traceVar || '', v => d.traceVar = cleanName(v));
      addInspField(tRow, 'Save f1(x) Var', d.traceYVar || '', v => d.traceYVar = cleanName(v));
      blockInspBody.appendChild(tRow);

      const pHdr = document.createElement('div');
      pHdr.className = 'flex items-center justify-between pt-2 border-t border-subtle';
      pHdr.innerHTML = '<span class="text-[10px] font-bold text-orange">PARAMETER SLIDERS (max 6)</span><button class="brutal-btn-orange px-2 py-0.5 rounded text-[10px] font-bold">+ PARAM</button>';
      pHdr.querySelector('button').addEventListener('click', () => {
        if ((d.params || []).length >= 6) return;
        const snap = deepClone(state.deck);
        const used = new Set((d.params || []).map(p => p.name));
        const nm = 'abcdefghijklmnop'.split('').find(ch => !used.has(ch)) || 'k';
        (d.params = d.params || []).push({ name: nm, value: 1, min: -5, max: 5, step: 0.1, bind: '' });
        recordHistory('Add Parameter', snap);
        renderRightBlockInspector();
        renderArtboard();
      });
      blockInspBody.appendChild(pHdr);
      (d.params || []).forEach((p, idx) => {
        const box = document.createElement('div');
        box.className = 'p-2.5 border border-obsidian rounded-lg bg-soft/60 space-y-1.5';
        const top = document.createElement('div');
        top.className = 'flex justify-between text-[10px] font-bold';
        top.innerHTML = `<span>PARAM ${idx + 1}</span><button class="text-[#D92626] cursor-pointer">REMOVE</button>`;
        top.querySelector('button').addEventListener('click', () => {
          const snap = deepClone(state.deck);
          d.params.splice(idx, 1);
          recordHistory('Remove Parameter', snap);
          renderRightBlockInspector();
          renderArtboard();
        });
        box.appendChild(top);
        const r1 = document.createElement('div'); r1.className = 'grid grid-cols-2 gap-1.5';
        addInspField(r1, 'Name (letter)', p.name || '', v => p.name = cleanName(v));
        addInspField(r1, 'Linked Var (optional)', p.bind || '', v => p.bind = cleanName(v));
        box.appendChild(r1);
        const r2 = document.createElement('div'); r2.className = 'grid grid-cols-4 gap-1.5';
        [['Start', 'value'], ['Min', 'min'], ['Max', 'max'], ['Step', 'step']].forEach(([lab, key]) => {
          addInspField(r2, lab, String(p[key] ?? ''), v => { const nv = Number(v); if (v !== '' && Number.isFinite(nv)) p[key] = nv; });
        });
        box.appendChild(r2);
        blockInspBody.appendChild(box);
      });
    }
  }

  function inspectDataGraphComponent(el, api) {
    const d = el.data || (el.data = {});
    const refreshRuntimeAndArtboard = () => { delete widgetRuntime[el.id]; renderArtboard(); };
    {
      addInspField(blockInspBody, 'Graph Title', d.title || '', v => d.title = v);
      const lr = document.createElement('div');
      lr.className = 'grid grid-cols-2 gap-1.5';
      addInspField(lr, 'X axis name', d.xLabel || '', v => d.xLabel = v);
      addInspField(lr, 'Y axis name', d.yLabel || '', v => d.yLabel = v);
      blockInspBody.appendChild(lr);
      addInspSelect(blockInspBody, 'Draw As', [['both', 'Line and points'], ['line', 'Line only'], ['points', 'Points only (scatter)']], d.plot || 'both', v => d.plot = v);
      d.series = d.series || [];
      d.series.forEach((se, si) => {
        const box = document.createElement('div');
        box.className = 'p-2 border border-obsidian rounded space-y-1.5';
        addInspField(box, `Series ${si + 1} name`, se.name, v => se.name = v);
        addInspVizColor(box, 'Series Color', se.color || '', se.colorMode || '', si, next => { se.color = next.color; se.colorMode = next.colorMode; });
        se.points = se.points || [];
        const addRow = () => { inspEdit('Add Point', () => se.points.push({ x: '', y: '' })); blockInspBody.querySelector(`[data-x="${si}-${se.points.length - 1}"]`)?.focus(); };
        se.points.forEach((q, pi) => {
          const row = document.createElement('div');
          row.className = 'flex gap-1 items-center';
          ['x', 'y'].forEach(k => {
            addInspField(row, k, q[k], v => q[k] = v.trim());
            const input = row.lastChild.querySelector('input');
            row.lastChild.style.flex = '1';
            row.lastChild.style.minWidth = '0';
            input.inputMode = 'decimal';
            if (k === 'x') input.dataset.x = `${si}-${pi}`;
            else input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); input.blur(); addRow(); } });
          });
          row.appendChild(inspButton('×', () => inspEdit('Remove Point', () => se.points.splice(pi, 1))));
          box.appendChild(row);
        });
        box.appendChild(inspButton('+ ADD POINT', addRow));
        const paste = document.createElement('details');
        paste.innerHTML = '<summary class="cursor-pointer text-[10px] font-bold">PASTE MANY POINTS</summary>';
        addInspField(paste, 'One "x, y" per line', se.points.map(q => `${q.x}, ${q.y}`).join('\n'), v => {
          se.points = v.split('\n').filter(l => l.trim()).map(l => { const [x = '', y = ''] = l.trim().split(/[\s,;]+/); return { x, y }; });
        }, true);
        paste.querySelector('textarea').addEventListener('change', () => setTimeout(renderRightBlockInspector, 0));
        box.appendChild(paste);
        if (d.series.length > 1) box.appendChild(inspButton('REMOVE SERIES', () => inspEdit('Remove Series', () => d.series.splice(si, 1))));
        blockInspBody.appendChild(box);
      });
      blockInspBody.appendChild(inspButton('+ ADD SERIES', () => inspEdit('Add Series', () => d.series.push({ name: `Series ${d.series.length + 1}`, color: '', colorMode: 'auto', points: [{ x: '', y: '' }] }))));
    }
  }

  function inspectNetworkGraphComponent(el, api) {
    const d = el.data || (el.data = {});
    const refreshRuntimeAndArtboard = () => { delete widgetRuntime[el.id]; renderArtboard(); };
    {
      addInspField(blockInspBody, 'Graph Title', d.title || '', v => d.title = v);
      addInspSelect(blockInspBody, 'Starts In Mode', [['explore', 'Explore connections'], ['path', 'Shortest path']], d.mode || 'explore', v => { d.mode = v; });
      addInspSelect(blockInspBody, 'Auto Layout', [['force', 'Force-directed'], ['circle', 'Circle'], ['grid', 'Grid']], d.layout || 'force', v => { d.layout = v; });
      const shuffle = document.createElement('button');
      shuffle.className = 'w-full brutal-btn bg-cream py-1.5 rounded text-[10px] font-bold';
      shuffle.textContent = 'SHUFFLE LAYOUT';
      shuffle.addEventListener('click', () => {
        const snap = deepClone(state.deck);
        d.seed = (Number(d.seed) || 0) + 1;
        recordHistory('Shuffle Layout', snap);
        renderArtboard();
      });
      blockInspBody.appendChild(shuffle);
      addInspCheck(blockInspBody, 'Drag Nodes While Presenting', d.allowDrag !== false, v => d.allowDrag = v);
      addInspCheck(blockInspBody, 'Show Explore / Path Switch', d.allowModeSwitch !== false, v => d.allowModeSwitch = v);
      addInspCheck(blockInspBody, 'Show Edge Weights', d.showWeights !== false, v => d.showWeights = v);
      const vRow = document.createElement('div');
      vRow.className = 'grid grid-cols-2 gap-1.5';
      addInspField(vRow, 'Save Selected Node Var', d.selectedVar || '', v => d.selectedVar = cleanName(v));
      addInspField(vRow, 'Save Path Cost Var', d.costVar || '', v => d.costVar = cleanName(v));
      blockInspBody.appendChild(vRow);

      const nwColHdr = document.createElement('div');
      nwColHdr.className = 'pt-2 border-t border-subtle text-[10px] font-bold text-orange';
      nwColHdr.textContent = 'VISUAL COLORS';
      blockInspBody.appendChild(nwColHdr);
      addInspVizColor(blockInspBody, 'Node Fill', d.nodeColor || '', d.nodeColorMode || '', 0, next => { d.nodeColor = next.color; d.nodeColorMode = next.colorMode; });
      addInspVizColor(blockInspBody, 'Edge Line', d.edgeColor || '', d.edgeColorMode || '', 1, next => { d.edgeColor = next.color; d.edgeColorMode = next.colorMode; });
      addInspVizColor(blockInspBody, 'Highlight / Path', d.highlightColor || '', d.highlightColorMode || '', 0, next => { d.highlightColor = next.color; d.highlightColorMode = next.colorMode; });

      // Node-by-node builder
      const model = netModel(d);
      // Make auto-created nodes explicit so every node can be renamed or deleted
      d.nodes = model.nodes.map(nd => ({ label: nd.label, note: nd.note }));
      d.edges = model.edges.map(e => ({ a: model.nodes[e.a].label, b: model.nodes[e.b].label, w: e.w, dir: e.dir }));
      const same = (x, y) => String(x).trim().toLowerCase() === String(y).trim().toLowerCase();
      const opts = d.nodes.map(nd => [nd.label, nd.label]);
      const section = title => {
        const box = document.createElement('div');
        box.className = 'p-2 border border-obsidian rounded space-y-1.5';
        box.innerHTML = `<div class="text-[10px] font-bold text-orange">${title}</div>`;
        blockInspBody.appendChild(box);
        return box;
      };
      const control = (box, label, tag, options) => {
        const wrap = document.createElement('label');
        wrap.className = 'block space-y-1';
        wrap.innerHTML = `<span class="text-[10px] font-bold uppercase text-muted">${label}</span>`;
        const c = document.createElement(tag);
        c.className = 'w-full bg-soft border border-obsidian rounded px-2 py-1.5 font-mono-code text-[11px]';
        (options || []).forEach(([v, l]) => c.add(new Option(l, v)));
        wrap.appendChild(c);
        box.appendChild(wrap);
        return c;
      };

      const addBox = section('ADD A NODE');
      const nName = control(addBox, 'Name', 'input');
      const nNote = control(addBox, 'Note (optional)', 'input');
      const nLink = control(addBox, 'Connect to (optional)', 'select', [['', 'Nothing yet'], ...opts]);
      nName.dataset.newNode = '1';
      const addNode = () => {
        const label = nName.value.trim();
        if (!label) return showToast('TYPE A NODE NAME');
        if (d.nodes.some(nd => same(nd.label, label))) return showToast('THAT NODE ALREADY EXISTS');
        if (d.nodes.length >= 40) return showToast('LIMIT IS 40 NODES');
        const from = nLink.value;
        inspEdit('Add Node', () => {
          d.nodes.push({ label, note: nNote.value.trim() });
          if (from) d.edges.push({ a: from, b: label, w: 1, dir: false });
        });
        blockInspBody.querySelector('[data-new-node]')?.focus();
      };
      nName.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addNode(); } });
      addBox.appendChild(inspButton('+ ADD NODE', addNode));

      if (d.nodes.length > 1) {
        const linkBox = section('CONNECT TWO NODES');
        const from = control(linkBox, 'From', 'select', opts);
        const to = control(linkBox, 'To', 'select', opts);
        to.selectedIndex = 1;
        const weight = control(linkBox, 'Weight (distance or cost)', 'input');
        weight.value = '1';
        const dir = control(linkBox, 'Direction', 'select', [['', 'Both ways'], ['1', 'One way (From → To)']]);
        linkBox.appendChild(inspButton('+ CONNECT', () => {
          if (from.value === to.value) return showToast('PICK TWO DIFFERENT NODES');
          const w = Number(weight.value);
          inspEdit('Connect Nodes', () => d.edges.push({ a: from.value, b: to.value, w: Number.isFinite(w) ? w : 1, dir: !!dir.value }));
        }));
      }

      if (d.nodes.length) {
        const list = section(`NODES (${d.nodes.length})`);
        d.nodes.forEach((nd, i) => {
          const row = document.createElement('div');
          row.className = 'flex gap-1 items-center';
          const input = document.createElement('input');
          input.value = nd.label;
          input.className = 'flex-1 min-w-0 bg-soft border border-obsidian rounded px-2 py-1 text-[11px]';
          input.addEventListener('change', () => {
            const label = input.value.trim(), old = nd.label;
            if (!label || d.nodes.some((o, j) => j !== i && same(o.label, label))) { input.value = old; return showToast('USE A UNIQUE NAME'); }
            inspEdit('Rename Node', () => {
              d.edges.forEach(e => { if (same(e.a, old)) e.a = label; if (same(e.b, old)) e.b = label; });
              nd.label = label;
            });
          });
          row.append(input, inspButton('×', () => inspEdit('Delete Node', () => {
            d.nodes.splice(i, 1);
            d.edges = d.edges.filter(e => !same(e.a, nd.label) && !same(e.b, nd.label));
          })));
          list.appendChild(row);
        });
      }
      if (d.edges.length) {
        const list = section(`CONNECTIONS (${d.edges.length})`);
        d.edges.forEach((e, i) => {
          const row = document.createElement('div');
          row.className = 'flex gap-1 items-center justify-between text-[11px]';
          const t = document.createElement('span');
          t.textContent = `${e.a} ${e.dir ? '→' : '—'} ${e.b} (${e.w})`;
          row.append(t, inspButton('×', () => inspEdit('Delete Connection', () => d.edges.splice(i, 1))));
          list.appendChild(row);
        });
      }

      const bulk = document.createElement('details');
      bulk.innerHTML = '<summary class="cursor-pointer text-[10px] font-bold py-1">EDIT ALL AS TEXT</summary>';
      blockInspBody.appendChild(bulk);
      const nHdr = document.createElement('div');
      nHdr.className = 'pt-2 border-t border-subtle text-[10px] font-bold text-orange';
      nHdr.textContent = 'NODES (one per line: Label | optional note)';
      bulk.appendChild(nHdr);
      addInspField(bulk, 'Nodes', (d.nodes || []).map(nd => nd.note ? `${nd.label} | ${nd.note}` : nd.label).join('\n'), v => {
        d.nodes = v.split('\n').map(l => l.trim()).filter(Boolean).map(l => {
          const i = l.indexOf('|');
          return i < 0 ? { label: l, note: '' } : { label: l.slice(0, i).trim(), note: l.slice(i + 1).trim() };
        }).filter(nd => nd.label);
      }, true);
      const eHdr = document.createElement('div');
      eHdr.className = 'text-[10px] font-bold text-orange';
      eHdr.textContent = 'EDGES (one per line: A -> B : weight)';
      bulk.appendChild(eHdr);
      addInspField(bulk, 'Edges  ( -> directed,  -- or - undirected )', (d.edges || []).map(e => `${e.a} ${e.dir ? '->' : '--'} ${e.b}${Number(e.w) !== 1 && e.w !== undefined ? ' : ' + e.w : ''}`).join('\n'), v => {
        d.edges = netParseEdges(v);
      }, true);
      const note = document.createElement('div');
      note.className = 'p-2 bg-soft border border-subtle rounded text-[10px] text-muted leading-snug';
      note.textContent = 'Unknown names in edges are added as nodes automatically. Path mode uses edge weights as costs (lowest total wins) and respects arrow direction.';
      bulk.appendChild(note);
      bulk.querySelectorAll('textarea').forEach(t => t.addEventListener('change', () => setTimeout(renderRightBlockInspector, 0)));
    }
  }

  function inspectTableBlockComponent(el, api) {
    const d = el.data || (el.data = {});
    const refreshRuntimeAndArtboard = () => { delete widgetRuntime[el.id]; renderArtboard(); };
    {
      addInspField(blockInspBody, 'Table Title', d.title || '', v => d.title = v);
      addInspCheck(blockInspBody, 'Show Search / Filter Input', d.searchable !== false, v => d.searchable = v);
      addInspCheck(blockInspBody, 'Click Column Headers to Sort', d.sortable !== false, v => d.sortable = v);

      const colHdr = document.createElement('div');
      colHdr.className = 'flex items-center justify-between pt-2 border-t border-subtle';
      colHdr.innerHTML = '<span class="text-[10px] font-bold text-orange">COLUMNS</span><button class="brutal-btn-orange px-2 py-0.5 rounded text-[10px] font-bold">+ COL</button>';
      colHdr.querySelector('button').addEventListener('click', () => {
        const snap = deepClone(state.deck);
        d.columns.push(`Col ${d.columns.length + 1}`);
        (d.rows || []).forEach(r => r.push('—'));
        recordHistory('Add Table Column', snap);
        renderRightBlockInspector();
        renderArtboard();
      });
      blockInspBody.appendChild(colHdr);

      (d.columns || []).forEach((colName, ci) => {
        const cRow = document.createElement('div');
        cRow.className = 'flex items-end gap-1.5';
        const fldWrap = document.createElement('div');
        fldWrap.className = 'flex-1 min-w-0';
        addInspField(fldWrap, `Column ${ci + 1}`, colName, v => d.columns[ci] = v);
        cRow.appendChild(fldWrap);
        if (d.columns.length > 1) {
          const rm = document.createElement('button');
          rm.className = 'px-2 py-1.5 rounded border border-obsidian text-[10px] font-bold text-[#D92626] bg-cream cursor-pointer';
          rm.textContent = 'DEL';
          rm.addEventListener('click', () => {
            const snap = deepClone(state.deck);
            d.columns.splice(ci, 1);
            (d.rows || []).forEach(r => r.splice(ci, 1));
            recordHistory('Remove Table Column', snap);
            delete widgetRuntime[el.id];
            renderRightBlockInspector();
            renderArtboard();
          });
          cRow.appendChild(rm);
        }
        blockInspBody.appendChild(cRow);
      });

      const rowHdr = document.createElement('div');
      rowHdr.className = 'flex items-center justify-between pt-2 border-t border-subtle';
      rowHdr.innerHTML = '<span class="text-[10px] font-bold text-orange">ROWS (supports {{var}})</span><button class="brutal-btn-orange px-2 py-0.5 rounded text-[10px] font-bold">+ ROW</button>';
      rowHdr.querySelector('button').addEventListener('click', () => {
        const snap = deepClone(state.deck);
        (d.rows = d.rows || []).push((d.columns || ['A']).map((_, ci) => ci === 0 ? `Row ${d.rows.length + 1}` : '—'));
        recordHistory('Add Table Row', snap);
        renderRightBlockInspector();
        renderArtboard();
      });
      blockInspBody.appendChild(rowHdr);

      (d.rows || []).forEach((cells, ri) => {
        const box = document.createElement('div');
        box.className = 'p-2 border border-obsidian rounded-lg bg-soft/60 space-y-1.5';
        const top = document.createElement('div');
        top.className = 'flex justify-between text-[10px] font-bold';
        top.innerHTML = `<span>ROW ${ri + 1}</span>${d.rows.length > 1 ? '<button class="text-[#D92626] cursor-pointer">REMOVE</button>' : ''}`;
        const rm = top.querySelector('button');
        if (rm) rm.addEventListener('click', () => {
          const snap = deepClone(state.deck);
          d.rows.splice(ri, 1);
          recordHistory('Remove Table Row', snap);
          delete widgetRuntime[el.id];
          renderRightBlockInspector();
          renderArtboard();
        });
        box.appendChild(top);
        (d.columns || []).forEach((colLabel, ci) => {
          addInspField(box, colLabel || `Col ${ci + 1}`, cells[ci] ?? '', v => { cells[ci] = v; });
        });
        blockInspBody.appendChild(box);
      });
    }
  }

  function inspectCodeWalkComponent(el, api) {
    const d = el.data || (el.data = {});
    const refreshRuntimeAndArtboard = () => { delete widgetRuntime[el.id]; renderArtboard(); };
    {
      const redo = () => { delete widgetRuntime[el.id]; };
      addInspField(blockInspBody, 'File name', d.title || '', v => d.title = v);
      addInspField(blockInspBody, 'Code (paste here)', d.code || '', v => { d.code = v; redo(); }, true);
      addInspField(blockInspBody, 'Steps, one per line (1-5: Label | Explanation)', d.steps || '', v => { d.steps = v; redo(); }, true);
      addInspNumber(blockInspBody, 'Text size', d.fontSize ?? 18, v => { d.fontSize = v; }, '1');
      blockInspBody.querySelectorAll('textarea').forEach(t => { t.rows = 10; t.wrap = 'off'; });
    }
  }

  const BUILTIN_COMPONENT_INSPECTORS = Object.freeze({
    'quiz-poll': inspectQuizPollComponent,
    'slider-calc': inspectSliderCalcComponent,
    'hotspot-reveal': inspectHotspotRevealComponent,
    'flip-card': inspectFlipCardComponent,
    'drag-match': inspectDragMatchComponent,
    'timeline-stepper': inspectTimelineStepperComponent,
    'media-block': inspectMediaBlockComponent,
    'diff-slider': inspectDiffSliderComponent,
    'tabbed-view': inspectTabbedViewComponent,
    'index-grid': inspectIndexGridComponent,
    'chart-block': inspectChartBlockComponent,
    'graph-plot': inspectGraphPlotComponent,
    'data-graph': inspectDataGraphComponent,
    'network-graph': inspectNetworkGraphComponent,
    'table-block': inspectTableBlockComponent,
    'code-walk': inspectCodeWalkComponent
  });

  function renderBuiltinComponentInspector(type, name, el, api) {
    blockInspTitle.textContent = name || type;
    blockInspBody.innerHTML = '';
    const inspector = BUILTIN_COMPONENT_INSPECTORS[type];
    if (inspector) inspector(el, api);
    renderActionsEditor(el);
  }
  return { renderBuiltinComponentInspector };
}
