export function mountPresenterTools({ HEX6, TIMER_LIMIT_KEY, WB_SIZE_KEY, __lc, clamp, fileDropdown, hexToRgba, showToast, timerPopover }) {
  /* ----------------------------------------------------------------------
     15. LIVE PRESENTER TOOLKIT (TIMER, LASER, WHITEBOARD, BLACKOUT)
     ---------------------------------------------------------------------- */
  const btnTimer = document.getElementById('btn-timer');
  const timerText = document.getElementById('timer-text');
  const fvTimer = document.getElementById('fv-timer');
  const timerCustomMin = document.getElementById('timer-custom-min');
  let timerElapsed = 0;
  let timerStartedAt = 0;
  let timerRunning = false;
  let timerLimitMin = 0;
  try { timerLimitMin = Number(localStorage.getItem(TIMER_LIMIT_KEY)) || 0; } catch (_) {}
  timerCustomMin.value = timerLimitMin;

  function formatClock(totalSec) {
    const neg = totalSec < 0;
    const s = Math.abs(totalSec);
    const mm = Math.floor(s / 60);
    const ss = s % 60;
    return `${neg ? '-' : ''}${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
  }

  function renderTimer() {
    const elapsed = timerElapsed + (timerRunning ? Date.now() - timerStartedAt : 0);
    const limitMs = timerLimitMin * 60000;
    let label = '';
    let state = '';
    if (limitMs > 0) {
      const rem = limitMs - elapsed;
      label = formatClock(rem >= 0 ? Math.ceil(rem / 1000) : -Math.floor(-rem / 1000));
      if (rem < 0) state = 'timer-over';
      else if (rem <= limitMs * 0.2) state = 'timer-warn';
    } else {
      label = formatClock(Math.floor(elapsed / 1000));
    }
    const prefix = !timerRunning && elapsed > 0 ? '⏸ ' : '';
    timerText.textContent = prefix + label;
    fvTimer.textContent = prefix + label;
    [timerText, fvTimer].forEach(el => {
      el.classList.toggle('timer-warn', state === 'timer-warn');
      el.classList.toggle('timer-over', state === 'timer-over');
    });
  }

  let timerIntervalId = null;
  function syncTimerInterval() {
    if (timerRunning && !timerIntervalId) {
      timerIntervalId = __lc.setInterval(renderTimer, 250);
    } else if (!timerRunning && timerIntervalId) {
      __lc.clearInterval(timerIntervalId);
      timerIntervalId = null;
    }
  }

  function toggleTimer() {
    if (timerRunning) {
      timerElapsed += Date.now() - timerStartedAt;
      timerRunning = false;
    } else {
      timerStartedAt = Date.now();
      timerRunning = true;
    }
    syncTimerInterval();
    renderTimer();
  }

  function resetTimer() {
    timerRunning = false;
    timerElapsed = 0;
    syncTimerInterval();
    renderTimer();
  }

  function setTimerLimit(mins) {
    timerLimitMin = clamp(Number(mins) || 0, 0, 180);
    timerCustomMin.value = timerLimitMin;
    try { localStorage.setItem(TIMER_LIMIT_KEY, String(timerLimitMin)); } catch (_) {}
    renderTimer();
  }

  btnTimer.addEventListener('click', (e) => (e.shiftKey ? resetTimer() : toggleTimer()));
  fvTimer.addEventListener('click', (e) => (e.shiftKey ? resetTimer() : toggleTimer()));
  document.getElementById('btn-timer-limit').addEventListener('click', (e) => {
    e.stopPropagation();
    fileDropdown.classList.add('hidden');
    timerPopover.classList.toggle('hidden');
  });
  btnTimer.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    fileDropdown.classList.add('hidden');
    timerPopover.classList.toggle('hidden');
  });
  document.querySelectorAll('.tlimit-btn').forEach(b => {
    b.addEventListener('click', () => {
      setTimerLimit(b.dataset.tlimit);
      timerPopover.classList.add('hidden');
    });
  });
  document.getElementById('btn-timer-set').addEventListener('click', () => {
    setTimerLimit(timerCustomMin.value);
    timerPopover.classList.add('hidden');
  });
  document.getElementById('btn-timer-reset').addEventListener('click', () => {
    resetTimer();
    timerPopover.classList.add('hidden');
  });
  syncTimerInterval();
  renderTimer();

  // Fading Laser Pointer (L): Click-through POINT mode + DRAW TRAIL mode + Live Cursor Dot
  const laserCanvas = document.getElementById('laser-canvas');
  const laserCtx = laserCanvas.getContext('2d');
  const laserHud = document.getElementById('laser-hud');
  const btnLaser = document.getElementById('btn-laser-toggle');
  const btnLaserFv = document.getElementById('fv-laser');
  const btnLaserModePoint = document.getElementById('laser-mode-point');
  const btnLaserModeDraw = document.getElementById('laser-mode-draw');
  const LASER_HOLD = 700;
  const LASER_FADE = 1100;
  const LASER_TAIL_MS = 280;
  const LASER_PULSE_MS = 420;
  let laserActive = false;
  let laserMode = 'point'; // 'point' (click-through live laser) | 'draw' (freehand fading trails)
  let laserColor = '#FF2D2D';
  let laserStrokes = [];
  let laserTailPts = [];
  let laserPulses = [];
  let laserCursor = { x: -100, y: -100, visible: false };
  let laserCurrent = null;
  let laserRaf = 0;

  function resizeLaser() {
    const dpr = window.devicePixelRatio || 1;
    laserCanvas.width = Math.round(window.innerWidth * dpr);
    laserCanvas.height = Math.round(window.innerHeight * dpr);
    laserCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  __lc.on(window, 'resize', resizeLaser);
  resizeLaser();


  function syncLaserHud() {
    if (btnLaserModePoint) {
      const isPt = laserMode === 'point';
      btnLaserModePoint.classList.toggle('bg-orange', isPt);
      btnLaserModePoint.classList.toggle('text-cream', isPt);
    }
    if (btnLaserModeDraw) {
      const isDr = laserMode === 'draw';
      btnLaserModeDraw.classList.toggle('bg-orange', isDr);
      btnLaserModeDraw.classList.toggle('text-cream', isDr);
    }
    laserCanvas.classList.toggle('laser-passthrough', laserMode === 'point');
    document.querySelectorAll('.lcol-btn').forEach(b => {
      b.style.outline = b.dataset.lcol === laserColor ? '2px solid #fff' : 'none';
      b.style.outlineOffset = '1px';
    });
  }
  syncLaserHud();

  function drawLaserDot(x, y, radius, alpha, colorHex) {
    if (alpha <= 0) return;
    laserCtx.save();
    laserCtx.beginPath();
    laserCtx.arc(x, y, radius * 2.1, 0, Math.PI * 2);
    laserCtx.fillStyle = hexToRgba(colorHex, Math.round(28 * alpha));
    laserCtx.fill();
    laserCtx.beginPath();
    laserCtx.arc(x, y, radius, 0, Math.PI * 2);
    laserCtx.fillStyle = hexToRgba(colorHex, Math.round(95 * alpha));
    laserCtx.fill();
    laserCtx.beginPath();
    laserCtx.arc(x, y, Math.max(1.8, radius * 0.42), 0, Math.PI * 2);
    laserCtx.fillStyle = `rgba(255,255,255,${alpha})`;
    laserCtx.fill();
    laserCtx.restore();
  }

  // One path per layer, so the trail is a single continuous line with no overlapping segment caps
  function drawGlowingSegment(pts, maxAge, holdMs, fadeMs, baseW, colorHex, now) {
    if (!pts.length) return;
    const age = now - pts[pts.length - 1].t;   // the whole trail fades together
    const a = age <= holdMs ? 1 : Math.max(0, 1 - (age - holdMs) / fadeMs);
    if (a <= 0) return;
    if (pts.length === 1) return drawLaserDot(pts[0].x, pts[0].y, baseW * 0.85, a, colorHex);
    const w = 0.5 + 0.5 * a, path = new Path2D();
    path.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length - 1; i++) {   // curve through midpoints to smooth fast movements
      path.quadraticCurveTo(pts[i].x, pts[i].y, (pts[i].x + pts[i + 1].x) / 2, (pts[i].y + pts[i + 1].y) / 2);
    }
    path.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
    [[hexToRgba(colorHex, Math.round(30 * a)), baseW * 2.4 * w],
     [hexToRgba(colorHex, Math.round(92 * a)), baseW * w],
     [`rgba(255,245,245,${a})`, Math.max(1.5, baseW * 0.34 * w)]].forEach(([color, width]) => {
      laserCtx.strokeStyle = color;
      laserCtx.lineWidth = width;
      laserCtx.stroke(path);
    });
  }

  function renderLaserFrame() {
    const now = performance.now();
    laserCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    laserCtx.lineCap = 'round';
    laserCtx.lineJoin = 'round';

    laserStrokes = laserStrokes.filter(s => s === laserCurrent || now - s.pts[s.pts.length - 1].t < LASER_HOLD + LASER_FADE);
    laserTailPts = laserTailPts.filter(p => now - p.t < LASER_TAIL_MS);
    laserPulses = laserPulses.filter(p => now - p.t < LASER_PULSE_MS);

    if (laserTailPts.length > 1) {
      drawGlowingSegment(laserTailPts, LASER_TAIL_MS, 0, LASER_TAIL_MS, 5, laserColor, now);
    }
    laserStrokes.forEach(s => {
      drawGlowingSegment(s.pts, LASER_HOLD + LASER_FADE, s === laserCurrent ? Infinity : LASER_HOLD, LASER_FADE, 6.5, s.color || laserColor, now);
    });
    laserPulses.forEach(p => {
      const frac = clamp((now - p.t) / LASER_PULSE_MS, 0, 1);
      const r = 8 + frac * 26;
      laserCtx.beginPath();
      laserCtx.arc(p.x, p.y, r, 0, Math.PI * 2);
      laserCtx.strokeStyle = hexToRgba(p.color || laserColor, Math.round(85 * (1 - frac)));
      laserCtx.lineWidth = 2.5 * (1 - frac) + 0.5;
      laserCtx.stroke();
    });
    if (laserActive && laserCursor.visible) {
      drawLaserDot(laserCursor.x, laserCursor.y, 6.5, 1, laserColor);
    }

    if (laserActive || laserStrokes.length || laserTailPts.length || laserPulses.length) {
      laserRaf = __lc.raf(renderLaserFrame);
    } else {
      laserRaf = 0;
    }
  }

  function setLaser(on) {
    laserActive = !!on;
    if (laserActive) resizeLaser();
    laserCanvas.classList.toggle('on', laserActive);
    laserHud?.classList.toggle('on', laserActive);
    btnLaser.classList.toggle('laser-on', laserActive);
    btnLaserFv.classList.toggle('text-orange', laserActive);
    syncLaserHud();
    if (!laserActive) {
      laserCurrent = null;
      laserStrokes = [];
      laserTailPts = [];
      laserPulses = [];
      laserCursor.visible = false;
    }
    if (!laserRaf) laserRaf = __lc.raf(renderLaserFrame);
  }

  __lc.on(window, 'pointermove', (e) => {
    if (!laserActive) return;
    laserCursor = { x: e.clientX, y: e.clientY, visible: true };
    if (laserMode === 'point' && !laserCurrent) {
      laserTailPts.push({ x: e.clientX, y: e.clientY, t: performance.now() });
      if (laserTailPts.length > 24) laserTailPts.shift();
    }
    if (!laserRaf) laserRaf = __lc.raf(renderLaserFrame);
  });
  __lc.on(window, 'pointerdown', (e) => {
    if (!laserActive || laserMode !== 'point') return;
    if (e.target.closest('#laser-hud')) return;
    laserPulses.push({ x: e.clientX, y: e.clientY, t: performance.now(), color: laserColor });
    if (!laserRaf) laserRaf = __lc.raf(renderLaserFrame);
  });
  laserCanvas.addEventListener('pointerdown', (e) => {
    if (!laserActive || laserMode !== 'draw') return;
    e.preventDefault();
    try { laserCanvas.setPointerCapture(e.pointerId); } catch (_) {}
    laserCurrent = { color: laserColor, pts: [{ x: e.clientX, y: e.clientY, t: performance.now() }] };
    laserStrokes.push(laserCurrent);
    if (!laserRaf) laserRaf = __lc.raf(renderLaserFrame);
  });
  laserCanvas.addEventListener('pointermove', (e) => {
    if (!laserCurrent) return;
    laserCurrent.pts.push({ x: e.clientX, y: e.clientY, t: performance.now() });
    if (!laserRaf) laserRaf = __lc.raf(renderLaserFrame);
  });
  laserCanvas.addEventListener('pointerup', () => { if (laserCurrent) laserCurrent.pts[laserCurrent.pts.length - 1].t = performance.now(); laserCurrent = null; });
  laserCanvas.addEventListener('pointercancel', () => { if (laserCurrent) laserCurrent.pts[laserCurrent.pts.length - 1].t = performance.now(); laserCurrent = null; });
  btnLaserModePoint?.addEventListener('click', () => { laserMode = 'point'; laserCurrent = null; syncLaserHud(); });
  btnLaserModeDraw?.addEventListener('click', () => { laserMode = 'draw'; laserTailPts = []; syncLaserHud(); });
  document.querySelectorAll('.lcol-btn').forEach(b => {
    b.addEventListener('click', () => { laserColor = b.dataset.lcol || '#FF2D2D'; syncLaserHud(); });
  });
  document.getElementById('laser-close')?.addEventListener('click', () => setLaser(false));
  btnLaser.addEventListener('click', () => setLaser(!laserActive));
  btnLaserFv.addEventListener('click', () => setLaser(!laserActive));

  // Instant Whiteboard (D): Multi-tool, Colors, Backgrounds, Undo/Redo, PNG & Add-to-Slide
  const wbEl = document.getElementById('whiteboard');
  const wbCanvas = document.getElementById('wb-canvas');
  const wbCtx = wbCanvas.getContext('2d');
  const wbSizeInput = document.getElementById('wb-size');
  const wbSizeDot = document.getElementById('wb-size-dot');
  const wbColorPicker = document.getElementById('wb-color-picker');
  const wbTextInput = document.getElementById('wb-text-input');
  let wbOpen = false;
  let wbStrokes = [];
  let wbLastCleared = null;
  let wbRedoStack = [];
  let wbCurrent = null;
  let wbTool = 'pen'; // 'pen' | 'highlighter' | 'line' | 'arrow' | 'rect' | 'circle' | 'text' | 'eraser'
  let wbColor = '#111111';
  let wbBg = 'white'; // 'white' | 'grid' | 'dark'
  let wbWidth = 4;
  let wbTextPos = null;
  try { wbWidth = clamp(Number(localStorage.getItem(WB_SIZE_KEY)) || 4, 1, 40); } catch (_) {}

  function syncWbDot() {
    wbSizeInput.value = String(wbWidth);
    const dotPx = wbTool === 'highlighter' ? Math.min(30, Math.max(10, wbWidth * 1.4)) : Math.min(30, wbWidth);
    wbSizeDot.style.width = `${dotPx}px`;
    wbSizeDot.style.height = `${dotPx}px`;
    wbSizeDot.style.backgroundColor = wbTool === 'eraser' ? '#9CA3AF' : wbColor;
    wbSizeDot.style.opacity = wbTool === 'highlighter' ? '0.45' : '1';
    if (wbColorPicker) wbColorPicker.value = HEX6.test(wbColor) ? wbColor : '#111111';
  }

  function syncWbToolbarUI() {
    document.querySelectorAll('.wb-tool-btn').forEach(b => {
      b.classList.toggle('wb-tool-active', b.dataset.wbTool === wbTool);
    });
    document.querySelectorAll('.wb-color-btn').forEach(b => {
      b.classList.toggle('wb-swatch-active', (b.dataset.wbColor || '').toUpperCase() === wbColor.toUpperCase());
    });
    document.querySelectorAll('.wb-bg-btn').forEach(b => {
      b.classList.toggle('wb-tool-active', b.dataset.wbBg === wbBg);
    });
    wbEl.classList.remove('wb-bg-grid', 'wb-bg-dark');
    if (wbBg === 'grid') wbEl.classList.add('wb-bg-grid');
    else if (wbBg === 'dark') wbEl.classList.add('wb-bg-dark');
    const undoB = document.getElementById('wb-undo');
    const redoB = document.getElementById('wb-redo');
    if (undoB) undoB.style.opacity = wbStrokes.length ? '1' : '0.4';
    if (redoB) redoB.style.opacity = wbRedoStack.length ? '1' : '0.4';
    syncWbDot();
  }

  function drawSmoothCurve(ctx, pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    if (pts.length === 2) {
      ctx.lineTo(pts[1].x, pts[1].y);
    } else {
      for (let i = 1; i < pts.length - 1; i++) {
        const mx = (pts[i].x + pts[i + 1].x) / 2;
        const my = (pts[i].y + pts[i + 1].y) / 2;
        ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
      }
      ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
    }
    ctx.stroke();
  }

  function renderWbStroke(ctx, s) {
    if (!s || !s.pts || !s.pts.length) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (s.tool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.strokeStyle = 'rgba(0,0,0,1)';
      ctx.fillStyle = 'rgba(0,0,0,1)';
      const ew = Math.max(10, s.size * 2.2);
      if (s.pts.length === 1) {
        ctx.beginPath(); ctx.arc(s.pts[0].x, s.pts[0].y, ew / 2, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.lineWidth = ew;
        drawSmoothCurve(ctx, s.pts);
      }
      ctx.restore();
      return;
    }
    const col = s.color || '#111111';
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    if (s.tool === 'highlighter') {
      ctx.globalAlpha = 0.34;
      const hw = Math.max(12, s.size * 2.4);
      if (s.pts.length === 1) {
        ctx.beginPath(); ctx.arc(s.pts[0].x, s.pts[0].y, hw / 2, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.lineWidth = hw;
        drawSmoothCurve(ctx, s.pts);
      }
    } else if (s.tool === 'pen' || !s.tool) {
      if (s.pts.length === 1) {
        ctx.beginPath(); ctx.arc(s.pts[0].x, s.pts[0].y, s.size / 2, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.lineWidth = s.size;
        drawSmoothCurve(ctx, s.pts);
      }
    } else if (s.tool === 'line' || s.tool === 'arrow') {
      const p0 = s.pts[0], p1 = s.pts[s.pts.length - 1];
      ctx.lineWidth = s.size;
      ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
      if (s.tool === 'arrow') {
        const ang = Math.atan2(p1.y - p0.y, p1.x - p0.x);
        const hl = Math.max(12, s.size * 3.4);
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p1.x - hl * Math.cos(ang - 0.45), p1.y - hl * Math.sin(ang - 0.45));
        ctx.lineTo(p1.x - hl * Math.cos(ang + 0.45), p1.y - hl * Math.sin(ang + 0.45));
        ctx.closePath();
        ctx.fill();
      }
    } else if (s.tool === 'rect') {
      const p0 = s.pts[0], p1 = s.pts[s.pts.length - 1];
      ctx.lineWidth = s.size;
      ctx.strokeRect(Math.min(p0.x, p1.x), Math.min(p0.y, p1.y), Math.abs(p1.x - p0.x), Math.abs(p1.y - p0.y));
    } else if (s.tool === 'circle') {
      const p0 = s.pts[0], p1 = s.pts[s.pts.length - 1];
      ctx.lineWidth = s.size;
      ctx.beginPath();
      ctx.ellipse((p0.x + p1.x) / 2, (p0.y + p1.y) / 2, Math.abs(p1.x - p0.x) / 2, Math.abs(p1.y - p0.y) / 2, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (s.tool === 'text' && s.text) {
      const p0 = s.pts[0];
      const fs = Math.max(18, s.size * 2.2);
      ctx.font = `700 ${fs}px 'Space Grotesk', system-ui, sans-serif`;
      ctx.textBaseline = 'top';
      ctx.fillText(s.text, p0.x, p0.y);
    }
    ctx.restore();
  }

  function redrawWb() {
    wbCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    wbStrokes.forEach(s => renderWbStroke(wbCtx, s));
  }

  function clearWbBoard() {
    if (!wbStrokes.length) return;
    wbLastCleared = wbStrokes;
    wbRedoStack = []; wbStrokes = []; wbCurrent = null;
    redrawWb(); syncWbToolbarUI();
    showToast('BOARD CLEARED. CTRL+Z TO UNDO');
  }
  function undoWb() {
    if (!wbStrokes.length) {
      if (wbLastCleared) { wbStrokes = wbLastCleared; wbLastCleared = null; wbCurrent = null; redrawWb(); syncWbToolbarUI(); }
      return;
    }
    wbRedoStack.push(wbStrokes.pop());
    wbCurrent = null;
    redrawWb();
    syncWbToolbarUI();
  }
  function redoWb() {
    if (!wbRedoStack.length) return;
    wbStrokes.push(wbRedoStack.pop());
    wbCurrent = null;
    redrawWb();
    syncWbToolbarUI();
  }

  function setWbBackground(bgMode) {
    const wasDark = wbBg === 'dark';
    wbBg = bgMode;
    if (wbBg === 'dark' && wbColor.toUpperCase() === '#111111') wbColor = '#FFFFFF';
    else if (wasDark && wbBg !== 'dark' && wbColor.toUpperCase() === '#FFFFFF') wbColor = '#111111';
    syncWbToolbarUI();
  }

  function buildWbExportCanvas() {
    const w = window.innerWidth, h = window.innerHeight;
    const out = document.createElement('canvas');
    out.width = w; out.height = h;
    const octx = out.getContext('2d');
    if (wbBg === 'dark') {
      octx.fillStyle = '#14161A';
      octx.fillRect(0, 0, w, h);
    } else {
      octx.fillStyle = '#FFFFFF';
      octx.fillRect(0, 0, w, h);
      if (wbBg === 'grid') {
        octx.strokeStyle = 'rgba(18,18,18,0.08)';
        octx.lineWidth = 1;
        for (let x = 0; x < w; x += 28) { octx.beginPath(); octx.moveTo(x, 0); octx.lineTo(x, h); octx.stroke(); }
        for (let y = 0; y < h; y += 28) { octx.beginPath(); octx.moveTo(0, y); octx.lineTo(w, y); octx.stroke(); }
      }
    }
    wbStrokes.forEach(s => renderWbStroke(octx, s));
    return out;
  }

  function resizeWb() {
    const dpr = window.devicePixelRatio || 1;
    wbCanvas.width = Math.round(window.innerWidth * dpr);
    wbCanvas.height = Math.round(window.innerHeight * dpr);
    wbCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    redrawWb();
  }
  __lc.on(window, 'resize', resizeWb);
  resizeWb();
  syncWbToolbarUI();

  function commitWbText(save) {
    if (!wbTextInput) return;
    const txt = wbTextInput.value.trim();
    wbTextInput.classList.add('hidden');
    wbTextInput.value = '';
    if (save && txt && wbTextPos) {
      wbStrokes.push({ tool: 'text', color: wbColor, size: wbWidth, pts: [wbTextPos], text: txt });
      wbRedoStack = [];
      redrawWb();
      syncWbToolbarUI();
    }
    wbTextPos = null;
  }

  function setWhiteboard(on) {
    if (!on && wbTextPos) commitWbText(false);
    wbOpen = !!on;
    wbEl.classList.toggle('on', wbOpen);
    if (wbOpen) {
      if (laserActive) setLaser(false);
      resizeWb();
      syncWbToolbarUI();
    } else {
      wbCurrent = null;
    }
  }

  wbTextInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); commitWbText(true); }
    else if (e.key === 'Escape') { e.preventDefault(); commitWbText(false); }
  });
  wbTextInput?.addEventListener('blur', () => { if (wbTextPos) commitWbText(true); });

  const SHAPE_TOOLS = new Set(['line', 'arrow', 'rect', 'circle']);
  wbCanvas.addEventListener('pointerdown', (e) => {
    if (!wbOpen) return;
    if (wbTextPos) commitWbText(true);
    if (wbTool === 'text') {
      e.preventDefault();
      wbTextPos = { x: e.clientX, y: e.clientY };
      if (wbTextInput) {
        wbTextInput.style.left = `${clamp(e.clientX, 12, window.innerWidth - 220)}px`;
        wbTextInput.style.top = `${clamp(e.clientY - 14, 68, window.innerHeight - 50)}px`;
        wbTextInput.classList.remove('hidden');
        setTimeout(() => wbTextInput.focus(), 0);
      }
      return;
    }
    e.preventDefault();
    try { wbCanvas.setPointerCapture(e.pointerId); } catch (_) {}
    const p0 = { x: e.clientX, y: e.clientY };
    wbCurrent = { tool: wbTool, color: wbColor, size: wbWidth, pts: SHAPE_TOOLS.has(wbTool) ? [p0, { ...p0 }] : [p0] };
    wbStrokes.push(wbCurrent);
    wbRedoStack = [];
    redrawWb();
    syncWbToolbarUI();
  });
  wbCanvas.addEventListener('pointermove', (e) => {
    if (!wbCurrent) return;
    if (SHAPE_TOOLS.has(wbCurrent.tool)) {
      wbCurrent.pts[1] = { x: e.clientX, y: e.clientY };
    } else {
      wbCurrent.pts.push({ x: e.clientX, y: e.clientY });
    }
    redrawWb();
  });
  wbCanvas.addEventListener('pointerup', () => { wbCurrent = null; syncWbToolbarUI(); });
  wbCanvas.addEventListener('pointercancel', () => { wbCurrent = null; });

  document.querySelectorAll('.wb-tool-btn').forEach(b => {
    b.addEventListener('click', () => { wbTool = b.dataset.wbTool || 'pen'; syncWbToolbarUI(); });
  });
  document.querySelectorAll('.wb-color-btn').forEach(b => {
    b.addEventListener('click', () => { wbColor = b.dataset.wbColor || '#111111'; if (wbTool === 'eraser') wbTool = 'pen'; syncWbToolbarUI(); });
  });
  wbColorPicker?.addEventListener('input', () => {
    wbColor = wbColorPicker.value;
    if (wbTool === 'eraser') wbTool = 'pen';
    syncWbToolbarUI();
  });
  document.querySelectorAll('.wb-bg-btn').forEach(b => {
    b.addEventListener('click', () => setWbBackground(b.dataset.wbBg || 'white'));
  });
  wbSizeInput.addEventListener('input', () => {
    wbWidth = Number(wbSizeInput.value) || 4;
    syncWbDot();
    try { localStorage.setItem(WB_SIZE_KEY, String(wbWidth)); } catch (_) {}
  });
  wbSizeInput.addEventListener('change', () => wbSizeInput.blur());
  document.getElementById('wb-undo')?.addEventListener('click', undoWb);
  document.getElementById('wb-redo')?.addEventListener('click', redoWb);
  document.getElementById('wb-clear').addEventListener('click', () => {
    clearWbBoard();
  });
  document.getElementById('wb-save-png')?.addEventListener('click', () => {
    const exp = buildWbExportCanvas();
    const a = document.createElement('a');
    a.href = exp.toDataURL('image/png');
    a.download = `whiteboard-${Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    showToast('WHITEBOARD SAVED AS PNG');
  });
  document.getElementById('wb-close').addEventListener('click', () => setWhiteboard(false));
  document.getElementById('btn-board-toggle').addEventListener('click', () => setWhiteboard(!wbOpen));
  document.getElementById('fv-board').addEventListener('click', () => setWhiteboard(!wbOpen));

  // Blackout / Whiteout Overlay (B / . and W / ,)
  const blackoutEl = document.getElementById('blackout');
  function setBlackout(color) {
    if (!color) { blackoutEl.classList.remove('on'); return; }
    blackoutEl.style.background = color;
    blackoutEl.classList.add('on');
  }
  blackoutEl.addEventListener('click', () => setBlackout(null));
  __lc.on(document, 'keydown', (e) => {
    if (!blackoutEl.classList.contains('on')) return;
    if (['Shift', 'Control', 'Alt', 'Meta'].includes(e.key) || /^F\d+$/.test(e.key) || e.ctrlKey || e.metaKey) return;   // keep F5/F11 and browser shortcuts working
    e.preventDefault();
    e.stopImmediatePropagation();
    setBlackout(null);
  }, true);


  function handleBoardKey(e, active) {
    if (wbOpen) {
      if (active === wbTextInput) return;
      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        const ck = e.key.toLowerCase();
        if (ck === 'z' && !e.shiftKey) { e.preventDefault(); undoWb(); }
        else if (ck === 'y' || (ck === 'z' && e.shiftKey)) { e.preventDefault(); redoWb(); }
        return;
      }
      if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        const k = e.key.toLowerCase();
        const cMap = { '1': '#111111', '2': '#E11D2E', '3': '#FF5500', '4': '#2563EB', '5': '#16A34A', '6': '#FACC15' };
        if (k === 'd' || e.key === 'Escape') { e.preventDefault(); setWhiteboard(false); }
        else if (k === 'c') { e.preventDefault(); clearWbBoard(); }
        else if (k === 'p') { e.preventDefault(); wbTool = 'pen'; syncWbToolbarUI(); }
        else if (k === 'h') { e.preventDefault(); wbTool = 'highlighter'; syncWbToolbarUI(); }
        else if (k === 'e') { e.preventDefault(); wbTool = 'eraser'; syncWbToolbarUI(); }
        else if (k === 't') { e.preventDefault(); wbTool = 'text'; syncWbToolbarUI(); }
        else if (k === 'g') { e.preventDefault(); setWbBackground(wbBg === 'grid' ? 'white' : 'grid'); }
        else if (cMap[k]) { e.preventDefault(); wbColor = cMap[k]; if (wbTool === 'eraser') wbTool = 'pen'; syncWbToolbarUI(); }
      }
      return;
    }
  }
  return {
    handleBoardKey, setLaser, setWhiteboard, setBlackout, toggleTimer,
    get wbOpen() { return wbOpen; },
    get laserActive() { return laserActive; },
    get timerRunning() { return timerRunning; },
    get timerElapsed() { return timerElapsed; },
  };
}
