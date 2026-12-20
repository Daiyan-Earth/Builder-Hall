/* eslint-disable */
// @ts-nocheck
export function mountStudioRuntime(deps) {
  'use strict';
  const __lc = deps.lifecycle || {
    on(target, type, fn, opts) { if (target?.addEventListener) target.addEventListener(type, fn, opts); return () => {}; },
    setInterval: (fn, ms) => window.setInterval(fn, ms),
    clearInterval: (id) => window.clearInterval(id),
    setTimeout: (fn, ms) => window.setTimeout(fn, ms),
    clearTimeout: (id) => window.clearTimeout(id),
    raf: (fn) => requestAnimationFrame(fn),
    cancelRaf: (id) => cancelAnimationFrame(id),
    observe: (obs) => obs,
    add: () => () => {},
    dispose: () => {},
  };
  const __intervals = [];
  const __trackedSetInterval = (fn, ms, ...rest) => {
    const id = __lc.setInterval(() => fn(...rest), ms);
    __intervals.push(id);
    return id;
  };
  let __disposed = false;
  const embeddedComponentEl = document.getElementById('kinetic-embedded-component');
  const isComponentOnly = !!embeddedComponentEl;
  let standaloneSnapshotSlides = null;
  let activeMountScope = null;
  function createMountScope() {
    const cleanups = [];
    const rafIds = new Set();
    let disposed = false;
    return {
      on(target, type, fn, opts) {
        if (disposed || !target?.addEventListener) return () => {};
        target.addEventListener(type, fn, opts);
        const off = () => {
          try { target.removeEventListener(type, fn, opts); } catch {}
        };
        cleanups.push(off);
        return off;
      },
      raf(fn) {
        if (disposed) return 0;
        let id = 0;
        id = requestAnimationFrame((ts) => {
          rafIds.delete(id);
          if (!disposed) fn(ts);
        });
        rafIds.add(id);
        return id;
      },
      add(fn) {
        if (typeof fn !== 'function') return;
        if (disposed) { try { fn(); } catch {} return; }
        cleanups.push(fn);
      },
      dispose() {
        if (disposed) return;
        disposed = true;
        rafIds.forEach((id) => { try { cancelAnimationFrame(id); } catch {} });
        rafIds.clear();
        while (cleanups.length) {
          const fn = cleanups.pop();
          try { fn(); } catch {}
        }
      },
    };
  }
  function scheduleMountRaf(fn) {
    if (activeMountScope) return activeMountScope.raf(fn);
    return __lc.raf(fn);
  }
  let __componentToastTimer = null;
  function showComponentToast(msg, ms = 2400) {
    let el = document.getElementById('kds-component-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'kds-component-toast';
      el.className = 'kds-component-toast';
      el.setAttribute('role', 'status');
      document.body.appendChild(el);
    }
    el.textContent = String(msg || '');
    el.classList.add('show');
    if (__componentToastTimer) __lc.clearTimeout(__componentToastTimer);
    __componentToastTimer = __lc.setTimeout(() => el?.classList.remove('show'), ms);
  }
  const isStudioModalOpen = () => !!(
    document.getElementById('kds-visual-builder-modal')?.classList.contains('open') ||
    document.getElementById('kds-theme-studio-modal')?.classList.contains('open') ||
    document.getElementById('deck-library-modal')?.classList.contains('open') ||
    document.getElementById('component-export-modal')?.classList.contains('open')
  );
  let filmstripThumbsDirty = true;
  let layersDirty = true;
  const invalidateFilmstripThumbs = () => { filmstripThumbsDirty = true; };
  const loadHtmlToImage = () => {
    if (deps.htmlToImage && typeof deps.htmlToImage.toPng === 'function') return Promise.resolve(deps.htmlToImage);
    return Promise.reject(new Error('PNG export library is unavailable in this build'));
  };
  const {
    evalSafeFormula,
    compileGraphExpr,
    netParseEdges,
    netShortestPath,
    sanitizeSafeHref,
    sanitizeSafeColor,
    sanitizeSafeFontSize,
    sanitizeSafeCssFilter,
    sanitizeSafeObjectPos,
    sanitizeRichHtml,
    safeImgSrc,
    classifyEmbedUrl,
    toEmbedUrl,
    embedSandbox,
    hexToRgba,
    edgePointForBox,
    computeConnectorPts,
    syncArrowBoxFromPts,
    normalizeCustomPattern,
    buildCustomPatternCss,
    patternHelpers,
    themeStudioHelpers,
    mountThemeStudioUI,
    graphNiceStep,
    graphFmt,
    mulberry32,
    highlightCodeLine,
    declarativeHelpers,
    visualBuilderHelpers,
    themeHelpers,
  } = deps;

      /* ----------------------------------------------------------------------
         1. CONSTANTS, UTILITIES & BLOCK CATALOG
         ---------------------------------------------------------------------- */
      const STAGE_W = 1280;
      const STAGE_H = 720;
      const seedEl = isComponentOnly ? null : document.getElementById('kinetic-seed-deck');
      const SAVE_KEY = 'kinetic-deck-studio:v6b' + (seedEl ? ':' + seedEl.dataset.key : '');
      if (!isComponentOnly) {
        try { window.__deckBC = new BroadcastChannel(SAVE_KEY); window.__deckBC.onmessage = () => { try { showToast('DECK EDITED IN ANOTHER TAB. RELOAD BEFORE EDITING', 8000); } catch (_) {} }; } catch (_) {}
      }
      const TIMER_LIMIT_KEY = 'kinetic-deck-timer-limit';
      const WB_SIZE_KEY = 'kinetic-deck-wb-size';

      const uid = (prefix = 'id') => `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
      const deepClone = (obj) => JSON.parse(JSON.stringify(obj));
      const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
      const escHtml = (str) => String(displayText(str))
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');


      // Inert DOMParser allowlist sanitizer for rich-text slides (prevents XSS)

      const HAS_RICH_TAG_RE = /<(b|strong|i|em|u|mark|ul|ol|li|sub|sup|a|span)\b/i;

      const SHAPE_CATALOG_2D = [
        { kind: 'rect',          name: 'Rectangle', defW: 220, defH: 130 },
        { kind: 'rounded',       name: 'Rounded',   defW: 220, defH: 110 },
        { kind: 'terminator',    name: 'Pill Box',  defW: 210, defH: 82 },
        { kind: 'circle',        name: 'Circle',    defW: 150, defH: 150 },
        { kind: 'diamond',       name: 'Diamond',   defW: 170, defH: 130 },
        { kind: 'triangle',      name: 'Triangle',  defW: 150, defH: 130 },
        { kind: 'parallelogram', name: 'Slant Box', defW: 220, defH: 105 },
        { kind: 'hexagon',       name: 'Hexagon',   defW: 180, defH: 130 },
        { kind: 'pentagon',      name: 'Pentagon',  defW: 150, defH: 145 },
        { kind: 'octagon',       name: 'Octagon',   defW: 150, defH: 150 },
        { kind: 'star',          name: 'Star',      defW: 150, defH: 150 },
        { kind: 'trapezoid',     name: 'Trapezoid', defW: 200, defH: 105 },
        { kind: 'document',      name: 'Wave Card', defW: 200, defH: 125 },
        { kind: 'subprocess',    name: 'Frame Box', defW: 220, defH: 110 },
        { kind: 'cloud',         name: 'Cloud',     defW: 220, defH: 135 },
        { kind: 'callout',       name: 'Callout',   defW: 220, defH: 135 },
        { kind: 'right-arrow',   name: 'Block Arr', defW: 220, defH: 105 },
        { kind: 'cross',         name: 'Plus',      defW: 130, defH: 130 },
        { kind: 'swimlane',      name: 'Section',   defW: 860, defH: 210 }
      ];

      const SHAPE_CATALOG_3D = [
        { kind: 'cube',     name: 'Cube',     defW: 175, defH: 155 },
        { kind: 'cylinder', name: 'Cylinder', defW: 165, defH: 155 },
        { kind: 'pyramid',  name: 'Pyramid',  defW: 170, defH: 155 },
        { kind: 'prism',    name: 'Prism',    defW: 185, defH: 145 },
        { kind: 'cone',     name: 'Cone',     defW: 155, defH: 155 },
        { kind: 'sphere',   name: 'Sphere',   defW: 150, defH: 150 }
      ];

      function buildShapeSvgMarkup(kind, opts = {}) {
        const fill = escHtml(opts.hollow ? 'none' : (opts.fill || 'var(--accent-orange)'));
        const stroke = escHtml(opts.stroke || 'var(--ink-black)');
        const sw = Number(opts.strokeWidth ?? 2.5);
        const hollow = !!opts.hollow || fill === 'none' || fill === 'transparent';
        const dash = opts.dasharray ? ` stroke-dasharray="${escHtml(opts.dasharray)}"` : '';
        const uidSuf = String(opts.uidSuffix || 'p').replace(/[^\w-]/g, '');
        const baseAttr = `fill="${fill}" stroke="${stroke}" stroke-width="${sw}" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round"${dash}`;
        const wireAttr = `fill="none" stroke="${stroke}" stroke-width="${Math.max(1, sw * 0.75)}" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round"`;
        const customRadius = opts.cornerRadiusPx == null || !Number.isFinite(Number(opts.cornerRadiusPx)) ? null : Math.max(0, Number(opts.cornerRadiusPx));
        const stageW = Math.max(1, Number(opts.stageW) || 220), stageH = Math.max(1, Number(opts.stageH) || 130);
        const rectMarkup = (x, y, w, h, defaultRx = 0, defaultRy = defaultRx) => {
          const rx = customRadius === null ? defaultRx : Math.min(w / 2, customRadius * 120 / stageW);
          const ry = customRadius === null ? defaultRy : Math.min(h / 2, customRadius * 100 / stageH);
          return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" ry="${ry}" ${baseAttr}/>`;
        };
        const roundedPolygon = points => {
          if (customRadius === null || customRadius <= 0) return `<polygon points="${points}" ${baseAttr}/>`;
          const vertices = String(points).trim().split(/\s+/).map(pair => pair.split(',').map(Number)).filter(pair => pair.length === 2 && pair.every(Number.isFinite));
          if (vertices.length < 3) return `<polygon points="${points}" ${baseAttr}/>`;
          const toPx = ([x, y]) => ({ x: x * stageW / 120, y: y * stageH / 100 });
          const toView = p => `${(p.x * 120 / stageW).toFixed(2)} ${(p.y * 100 / stageH).toFixed(2)}`;
          const pts = vertices.map(toPx), entries = [], exits = [];
          for (let i = 0; i < pts.length; i++) {
            const p = pts[i], prev = pts[(i + pts.length - 1) % pts.length], next = pts[(i + 1) % pts.length];
            const a = { x: prev.x - p.x, y: prev.y - p.y }, b = { x: next.x - p.x, y: next.y - p.y };
            const la = Math.hypot(a.x, a.y), lb = Math.hypot(b.x, b.y);
            if (la < 0.001 || lb < 0.001) { entries.push(p); exits.push(p); continue; }
            const ua = { x: a.x / la, y: a.y / la }, ub = { x: b.x / lb, y: b.y / lb };
            const theta = Math.acos(clamp(ua.x * ub.x + ua.y * ub.y, -1, 1));
            const tangent = Math.max(0.25, Math.tan(theta / 2));
            const cut = Math.min(customRadius / tangent, la * 0.44, lb * 0.44);
            entries.push({ x: p.x + ua.x * cut, y: p.y + ua.y * cut });
            exits.push({ x: p.x + ub.x * cut, y: p.y + ub.y * cut });
          }
          let d = `M ${toView(entries[0])} Q ${toView(pts[0])} ${toView(exits[0])}`;
          for (let i = 1; i < pts.length; i++) d += ` L ${toView(entries[i])} Q ${toView(pts[i])} ${toView(exits[i])}`;
          return `<path d="${d} Z" ${baseAttr}/>`;
        };
        let body = '';

        switch (kind) {
          case 'rounded':
            body = rectMarkup(4, 4, 112, 92, 18, 18); break;
          case 'terminator':
            body = rectMarkup(4, 8, 112, 84, 42, 42); break;
          case 'circle':
            body = `<ellipse cx="60" cy="50" rx="56" ry="46" ${baseAttr}/>`; break;
          case 'diamond':
            body = `${roundedPolygon("60,4 116,50 60,96 4,50")}`; break;
          case 'triangle':
            body = `${roundedPolygon("60,4 116,96 4,96")}`; break;
          case 'parallelogram':
            body = `${roundedPolygon("24,6 116,6 96,94 4,94")}`; break;
          case 'trapezoid':
            body = `${roundedPolygon("24,6 96,6 116,94 4,94")}`; break;
          case 'pentagon':
            body = `${roundedPolygon("60,4 116,40 94,96 26,96 4,40")}`; break;
          case 'hexagon':
            body = `${roundedPolygon("24,6 96,6 116,50 96,94 24,94 4,50")}`; break;
          case 'octagon':
            body = `${roundedPolygon("36,4 84,4 116,32 116,68 84,96 36,96 4,68 4,32")}`; break;
          case 'star':
            body = `${roundedPolygon("60,4 74,36 114,38 82,60 94,96 60,74 26,96 38,60 6,38 46,36")}`; break;
          case 'document':
            body = `<path d="M4,6 H116 V78 Q88,96 60,82 T4,84 Z" ${baseAttr}/>`; break;
          case 'subprocess':
            body = `${rectMarkup(4, 6, 112, 88, 4, 4)}<line x1="18" y1="6" x2="18" y2="94" ${wireAttr}/><line x1="102" y1="6" x2="102" y2="94" ${wireAttr}/>`; break;
          case 'cloud':
            body = `<path d="M28,84 C12,84 4,72 4,58 C4,46 14,36 26,35 C30,18 46,8 64,10 C82,12 94,24 96,38 C108,40 116,50 116,62 C116,74 106,84 92,84 Z" ${baseAttr}/>`; break;
          case 'callout':
            body = `<path d="M12,6 H108 Q116,6 116,14 V66 Q116,74 108,74 H48 L24,96 L28,74 H12 Q4,74 4,66 V14 Q4,6 12,6 Z" ${baseAttr}/>`; break;
          case 'right-arrow':
            body = `${roundedPolygon("4,28 72,28 72,8 116,50 72,92 72,72 4,72")}`; break;
          case 'cross':
            body = `${roundedPolygon("40,4 80,4 80,34 116,34 116,66 80,66 80,96 40,96 40,66 4,66 4,34 40,34")}`; break;
          case 'swimlane':
            body = `${rectMarkup(2, 2, 116, 96, 4, 4).replace(baseAttr, `fill="${hollow ? 'none' : fill}" stroke="${stroke}" stroke-width="${sw}" vector-effect="non-scaling-stroke"${dash}`)}<rect x="2" y="2" width="116" height="22" rx="4" fill="${hollow ? 'none' : 'rgba(0,0,0,0.08)'}" stroke="${stroke}" stroke-width="${sw}" vector-effect="non-scaling-stroke"/>`; break;
          case 'cube':
            body = hollow
              ? `<polygon points="60,4 114,24 114,76 60,96 6,76 6,24" ${baseAttr}/><polyline points="6,24 60,44 114,24" ${wireAttr}/><line x1="60" y1="44" x2="60" y2="96" ${wireAttr}/>`
              : `<polygon points="60,4 114,24 114,76 60,96 6,76 6,24" ${baseAttr}/><polygon points="60,4 114,24 60,44 6,24" fill="rgba(255,255,255,0.28)" stroke="${stroke}" stroke-width="${sw}" vector-effect="non-scaling-stroke" stroke-linejoin="round"/><polygon points="60,44 114,24 114,76 60,96" fill="rgba(0,0,0,0.18)" stroke="${stroke}" stroke-width="${sw}" vector-effect="non-scaling-stroke" stroke-linejoin="round"/><line x1="60" y1="44" x2="60" y2="96" ${wireAttr}/>`;
            break;
          case 'cylinder':
            body = hollow
              ? `<path d="M8,20 A52,14 0 0,1 112,20 V80 A52,14 0 0,1 8,80 Z" ${baseAttr}/><ellipse cx="60" cy="20" rx="52" ry="14" ${wireAttr}/>`
              : `<path d="M8,20 A52,14 0 0,1 112,20 V80 A52,14 0 0,1 8,80 Z" ${baseAttr}/><path d="M60,34 A52,14 0 0,0 112,20 V80 A52,14 0 0,1 60,94 Z" fill="rgba(0,0,0,0.14)"/><ellipse cx="60" cy="20" rx="52" ry="14" fill="rgba(255,255,255,0.28)" stroke="${stroke}" stroke-width="${sw}" vector-effect="non-scaling-stroke"/>`;
            break;
          case 'pyramid':
            body = hollow
              ? `<polygon points="60,4 114,76 60,96 6,76" ${baseAttr}/><line x1="60" y1="4" x2="60" y2="96" ${wireAttr}/>`
              : `<polygon points="60,4 114,76 60,96 6,76" ${baseAttr}/><polygon points="60,4 114,76 60,96" fill="rgba(0,0,0,0.2)" stroke="${stroke}" stroke-width="${sw}" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>`;
            break;
          case 'prism':
            body = hollow
              ? `<polygon points="44,8 84,84 4,84" ${baseAttr}/><polyline points="44,8 82,12 116,74 84,84" ${wireAttr}/>`
              : `<polygon points="44,8 82,12 116,74 84,84 4,84" ${baseAttr}/><polygon points="44,8 82,12 116,74 84,84" fill="rgba(0,0,0,0.18)" stroke="${stroke}" stroke-width="${sw}" vector-effect="non-scaling-stroke" stroke-linejoin="round"/><polygon points="44,8 84,84 4,84" fill="rgba(255,255,255,0.18)" stroke="${stroke}" stroke-width="${sw}" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>`;
            break;
          case 'cone':
            body = hollow
              ? `<path d="M60,6 L112,78 A52,14 0 0,1 8,78 Z" ${baseAttr}/><ellipse cx="60" cy="78" rx="52" ry="14" fill="none" stroke="${stroke}" stroke-width="${Math.max(1, sw * 0.7)}" vector-effect="non-scaling-stroke" stroke-dasharray="4,3"/>`
              : `<path d="M60,6 L112,78 A52,14 0 0,1 8,78 Z" ${baseAttr}/><path d="M60,6 L112,78 A52,14 0 0,1 60,92 Z" fill="rgba(0,0,0,0.18)"/>`;
            break;
          case 'sphere':
            if (hollow) {
              body = `<ellipse cx="60" cy="50" rx="52" ry="44" ${baseAttr}/><ellipse cx="60" cy="50" rx="52" ry="16" ${wireAttr} stroke-dasharray="4,3"/><ellipse cx="60" cy="50" rx="20" ry="44" ${wireAttr} stroke-dasharray="4,3"/>`;
            } else {
              const gId = `sph_${uidSuf}`;
              body = `<defs><radialGradient id="${gId}" cx="34%" cy="30%" r="72%"><stop offset="0%" stop-color="#ffffff" stop-opacity="0.72"/><stop offset="48%" stop-color="${fill}" stop-opacity="1"/><stop offset="100%" stop-color="#000000" stop-opacity="0.45"/></radialGradient></defs><ellipse cx="60" cy="50" rx="52" ry="44" fill="${fill}" stroke="none"/><ellipse cx="60" cy="50" rx="52" ry="44" fill="url(#${gId})" stroke="${stroke}" stroke-width="${sw}" vector-effect="non-scaling-stroke"${dash}/>`;
            }
            break;
          default: // 'rect'
            body = rectMarkup(4, 4, 112, 92, 4, 4);
        }
        return `<svg viewBox="0 0 120 100" preserveAspectRatio="none" class="absolute inset-0 w-full h-full overflow-visible pointer-events-none">${body}</svg>`;
      }
      function displayRichHtml(rawHtml) {
        const clean = sanitizeRichHtml(rawHtml);
        if (isEditMode) return clean;
        return clean.replace(/\{\{\s*([\w-]+)\s*\}\}/g, (_, k) => {
          const val = String(iRuntime.vars[k] ?? 0);
          return val.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
        });
      }

      // Component type lists are compatibility views over the component registry.
      // The registry is the canonical definition point for component metadata and hooks.
      const LEGACY_COMPONENT_TYPES = [
        'branch-stepper', 'signal-pipeline', 'node-tree',
        'instance-spawner', 'boundary-tester', 'morph-card',
        'mini-app', 'flow-map', 'code-spotlight'
      ];
      const BASIC_COMPONENT_TYPES = ['text', 'pill', 'rect', 'circle', 'triangle', 'arrow', 'divider', 'shape'];

      const BLOCK_CATALOG = [
        { type: 'code-walk', name: 'Code Walkthrough', desc: 'Explain code line by line', w: 1200, h: 540 },
        { type: 'quiz-poll',        name: 'Quiz / Live Poll',       desc: 'Multiple-choice quiz or audience poll',    w: 620, h: 420 },
        { type: 'slider-calc',      name: 'Slider / Calculator',    desc: 'Live slider bound to {{vars}} & formula',  w: 600, h: 330 },
        { type: 'hotspot-reveal',   name: 'Clickable Hotspot',      desc: 'Image/diagram with interactive info pins', w: 680, h: 420 },
        { type: 'flip-card',        name: 'Flashcard / 3D Flip',    desc: 'Prompt on front, flips to answer & notes', w: 520, h: 380 },
        { type: 'drag-match',       name: 'Drag & Match',           desc: 'Match items to targets + instant check',   w: 740, h: 400 },
        { type: 'timeline-stepper', name: 'Timeline / Stepper',     desc: 'Flow, timeline, or auto-play step guide',  w: 780, h: 340 },
        { type: 'media-block',      name: 'Image / Video / Embed',  desc: 'Upload image, paste URL, or embed video',  w: 560, h: 360 },
        { type: 'diff-slider',      name: 'Before / After Compare', desc: 'Draggable split comparison (text or img)', w: 720, h: 360 },
        { type: 'tabbed-view',      name: 'Multi-View Tabs [V]',    desc: 'Switch Overview / Visual / Details tabs',  w: 680, h: 360 },
        { type: 'chart-block',      name: 'Interactive Chart',      desc: 'Bar, H-bar, Line, Area, Pie or Donut',     w: 660, h: 420 },
        { type: 'graph-plot',       name: 'Function Graph',         desc: 'Plot y=f(x), live sliders, trace & zoom',  w: 760, h: 480 },
        { type: 'data-graph',       name: 'X–Y Data Graph',         desc: 'Type your own x and y values',             w: 760, h: 480 },
        { type: 'network-graph',    name: 'Network Graph',          desc: 'Nodes & edges: explore + shortest path',   w: 760, h: 480 },
        { type: 'table-block',      name: 'Interactive Table',      desc: 'Searchable & sortable data table',         w: 720, h: 420 },
        { type: 'index-grid',       name: 'Interactive Deck Index', desc: 'Auto-synced jump cards for all slides',    w: 1120, h: 480 }
      ];

      const COMPONENT_REGISTRY = new Map();
      const INTERACTIVE_TYPES = new Set(BLOCK_CATALOG.map(item => item.type));
      const LEGACY_TYPES = new Set(LEGACY_COMPONENT_TYPES);
      const BUILTIN_COMPONENT_TYPES = new Set([...BLOCK_CATALOG.map(item => item.type), ...LEGACY_COMPONENT_TYPES, ...BASIC_COMPONENT_TYPES]);
      // Custom component source is kept separately from deck data and injected into HTML exports.
      const COMPONENT_DISABLED_TYPES = new Set();
      const COMPONENT_RUNTIME_CLEANUPS = new Map();
      const COMPONENT_RUNTIME_ELEMENTS = new Map();
      const COMPONENT_DEV_HELPERS = Object.freeze({
        clone: value => deepClone(value),
        clamp: (value, min, max) => clamp(Number(value) || 0, min, max),
        escape: value => escHtml(value),
        makeId: prefix => uid(prefix || 'cmp'),
        createElement(tag, attributes = {}, children = []) {
          const node = document.createElement(String(tag || 'div'));
          Object.entries(attributes || {}).forEach(([key, value]) => {
            if (key === 'style' && value && typeof value === 'object') Object.assign(node.style, value);
            else if (key === 'className') node.className = String(value || '');
            else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2).toLowerCase(), value);
            else if (key in node && key !== 'html' && key !== 'text') { try { node[key] = value; } catch (_) { node.setAttribute(key, String(value)); } }
            else if (value !== false && value != null) node.setAttribute(key, value === true ? '' : String(value));
          });
          const append = child => {
            if (child == null || child === false) return;
            if (Array.isArray(child)) { child.forEach(append); return; }
            node.appendChild(child instanceof Node ? child : document.createTextNode(String(child)));
          };
          append(children);
          return node;
        }
      });

      /**
       * Register a component definition. Built-ins and extensions share one contract
       * for defaults, normalization, runtime state, rendering, inspection and serialization.
       * Each built-in interactive component is backed by a dedicated implementation function.
       */
      function registerComponent(definition, options = {}) {
        if (!definition || typeof definition !== 'object') throw new TypeError('Component definition must be an object.');
        const type = String(definition.type || '').trim().toLowerCase();
        if (!/^[a-z][a-z0-9-]{1,63}$/.test(type)) throw new TypeError('Component type must be a lowercase kebab-case identifier.');
        const existing = COMPONENT_REGISTRY.get(type);
        if (existing && !options.replace) throw new Error(`Component "${type}" is already registered.`);

        const category = ['interactive', 'legacy', 'basic'].includes(definition.category) ? definition.category : 'interactive';
        if (category === 'interactive' && typeof definition.render !== 'function' && !existing?.render) {
          throw new TypeError(`Interactive component "${type}" must provide a render function.`);
        }
        const defaultFactory = () => {
          const value = typeof definition.defaultData === 'function'
            ? definition.defaultData()
            : (definition.defaultData && typeof definition.defaultData === 'object' ? definition.defaultData : {});
          return value && typeof value === 'object' && !Array.isArray(value) ? deepClone(value) : {};
        };
        const descriptor = Object.freeze({
          type,
          name: String(definition.name || type),
          description: String(definition.description || definition.desc || ''),
          category,
          version: Math.max(1, Number(definition.version) || 1),
          width: Math.max(80, Number(definition.width ?? definition.w) || 600),
          height: Math.max(60, Number(definition.height ?? definition.h) || 360),
          defaultStyle: definition.defaultStyle && typeof definition.defaultStyle === 'object' ? deepClone(definition.defaultStyle) : null,
          fields: Array.isArray(definition.fields) ? deepClone(definition.fields) : [],
          visualTemplate: definition.visualTemplate === true,
          createDefaultData: defaultFactory,
          normalizeData(rawData, context = {}) {
            const source = rawData && typeof rawData === 'object' && !Array.isArray(rawData) ? rawData : {};
            const defaults = category === 'interactive' ? defaultFactory() : {};
            let normalized = { ...defaults, ...source };
            Object.keys(defaults).forEach(key => {
              if (Array.isArray(defaults[key]) && !Array.isArray(normalized[key])) normalized[key] = deepClone(defaults[key]);
            });
            if (typeof definition.normalizeData === 'function') {
              normalized = definition.normalizeData(normalized, { ...context, type, defaults: deepClone(defaults) });
            }
            if (!normalized || typeof normalized !== 'object' || Array.isArray(normalized)) {
              throw new TypeError(`Normalizer for "${type}" must return a data object.`);
            }
            // Typed schema fields also normalize imported or externally-created values.
            (definition.fields || []).forEach(field => {
              if (!field?.path) return;
              const path = field.path;
              const fallback = readComponentField(defaults, path);
              let value = readComponentField(normalized, path);
              if (field.type === 'text' || field.type === 'textarea') value = String(value ?? fallback ?? '');
              else if (field.type === 'checkbox') value = !!value;
              else if (field.type === 'number' || field.type === 'range') {
                let n = Number(value);
                if (!Number.isFinite(n)) n = Number(fallback ?? field.min ?? 0);
                if (Number.isFinite(Number(field.min))) n = Math.max(Number(field.min), n);
                if (Number.isFinite(Number(field.max))) n = Math.min(Number(field.max), n);
                value = n;
              } else if (field.type === 'color') {
                value = /^#[0-9a-f]{6}$/i.test(String(value || '')) ? String(value) : ( /^#[0-9a-f]{6}$/i.test(String(fallback || '')) ? String(fallback) : '#121212' );
              } else if (field.type === 'select' && Array.isArray(field.options) && field.options.length) {
                const allowed = field.options.map(option => Array.isArray(option) ? String(option[0]) : String(option));
                if (!allowed.includes(String(value))) value = fallback != null && allowed.includes(String(fallback)) ? fallback : (Array.isArray(field.options[0]) ? field.options[0][0] : field.options[0]);
              }
              writeComponentField(normalized, path, value);
            });
            if (typeof definition.validateData === 'function' && definition.validateData(normalized, { ...context, type }) === false) {
              throw new TypeError(`Data validation failed for component "${type}".`);
            }
            return normalized;
          },
          createRuntime: typeof definition.createRuntime === 'function' ? definition.createRuntime : null,
          disposeRuntime: typeof definition.disposeRuntime === 'function' ? definition.disposeRuntime : null,
          render: typeof definition.render === 'function' ? definition.render : null,
          renderInspector: typeof definition.renderInspector === 'function' ? definition.renderInspector : null,
          serialize: typeof definition.serialize === 'function' ? definition.serialize : null,
          migrateData: typeof definition.migrateData === 'function' ? definition.migrateData : null,
          validateElement: typeof definition.validateElement === 'function' ? definition.validateElement : null,
          seedVars: typeof definition.seedVars === 'function' ? definition.seedVars : null,
          syncBindings: typeof definition.syncBindings === 'function' ? definition.syncBindings : null,
          collectVars: typeof definition.collectVars === 'function' ? definition.collectVars : null,
          handleStepNavigation: typeof definition.handleStepNavigation === 'function' ? definition.handleStepNavigation : null
        });

        COMPONENT_REGISTRY.set(type, descriptor);
        if (category === 'interactive') INTERACTIVE_TYPES.add(type);
        if (category === 'legacy') LEGACY_TYPES.add(type);
        if (category === 'interactive' && definition.catalog !== false) {
          const catalogIndex = BLOCK_CATALOG.findIndex(item => item.type === type);
          const catalogEntry = { type, name: descriptor.name, desc: descriptor.description, w: descriptor.width, h: descriptor.height };
          if (catalogIndex >= 0) BLOCK_CATALOG[catalogIndex] = catalogEntry;
          else BLOCK_CATALOG.push(catalogEntry);
        }
        return descriptor;
      }

      function getComponentDefinition(type) {
        return COMPONENT_REGISTRY.get(String(type || '')) || null;
      }

      function normalizeComponentData(type, rawData, context = {}) {
        const definition = getComponentDefinition(type);
        if (!definition) throw new Error(`Unknown component type: ${type}`);
        const fromVersion = Math.max(1, Number(context.element?.componentVersion) || 1);
        let sourceData = rawData;
        if (definition.migrateData && fromVersion < definition.version) {
          sourceData = definition.migrateData(deepClone(rawData || {}), fromVersion, { ...context, type, toVersion: definition.version });
          if (!sourceData || typeof sourceData !== 'object' || Array.isArray(sourceData)) {
            throw new TypeError(`Migration for component "${type}" returned invalid data.`);
          }
        }
        const data = definition.normalizeData(sourceData, context);
        if (definition.validateElement && definition.validateElement(data, context) === false) {
          throw new TypeError(`Element validation failed for component "${type}".`);
        }
        return data;
      }
      // Shared authoritative starter SVG constants injected from src/studio/starterAssets.ts
      const STARTER_DIAGRAM_SVG = deps.starterAssets.STARTER_DIAGRAM_SVG;
      const STARTER_MEDIA_SVG = deps.starterAssets.STARTER_MEDIA_SVG;
      const safeImgSrcOrStarter = deps.starterAssets.safeImgSrcOrStarter;

      function createQuizPollDefaults() { return {
              mode: 'quiz',
              question: 'Which strategy makes a presentation most memorable to an audience?',
              options: [
                { label: 'Walls of tiny bullet-point text', votes: 1, correct: false },
                { label: 'Interactive visuals & live audience checks', votes: 8, correct: true },
                { label: 'Reading directly off every slide', votes: 0, correct: false },
                { label: 'Zero structure or pacing', votes: 0, correct: false }
              ],
              explanation: 'Active participation boosts retention far more than passive reading.',
              scoreVar: 'score',
              points: 1,
              allowReset: true
            }; }

function createSliderCalcDefaults() { return {
              title: 'Live Impact Estimator',
              label: 'Daily Study Minutes',
              varName: 'minutes',
              min: 5,
              max: 120,
              step: 5,
              defaultValue: 30,
              prefix: '',
              unit: ' min/day',
              formulaEnabled: true,
              resultLabel: 'Monthly Focus Time',
              formula: 'round(val * 30 / 60)',
              resultPrefix: '',
              resultUnit: ' hrs/mo',
              presets: [
                { label: 'Light', value: 15 },
                { label: 'Steady', value: 45 },
                { label: 'Deep', value: 90 }
              ]
            }; }

function createHotspotRevealDefaults() { return {
              title: 'Interactive Diagram — Click Any Pin',
              imageUrl: STARTER_DIAGRAM_SVG,
              hint: 'Click numbered pins to inspect each stage.',
              pins: [
                { x: 25, y: 56, title: '01 // Solar Array', body: 'Photovoltaic cells capture sunlight and generate direct current (DC) power.' },
                { x: 54, y: 56, title: '02 // Battery Bank', body: 'Stores surplus daytime energy so power stays steady overnight.' },
                { x: 81, y: 56, title: '03 // Home Grid', body: 'Inverter converts stored energy into AC power for everyday appliances.' }
              ]
            }; }

function createFlipCardDefaults() { return {
              frontTag: 'CONCEPT FLASHCARD',
              frontTitle: 'Active Recall',
              frontPrompt: 'Why does testing yourself beat re-reading notes twice?',
              frontHint: 'Click anywhere on the card to reveal the answer',
              backTag: 'ANSWER & TAKEAWAYS',
              backAnswer: 'Retrieving an answer from memory strengthens neural pathways far more than passive review.',
              points: [
                { title: '01 // Effortful Retrieval', desc: 'Struggling slightly to recall locks in long-term memory.' },
                { title: '02 // Instant Gap Check', desc: 'Immediately reveals what you actually know vs. recognize.' }
              ]
            }; }

function createDragMatchDefaults() { return {
              title: 'Match Each Concept to Its Best Use Case',
              leftHeader: 'CONCEPT',
              rightHeader: 'BEST USE CASE',
              pairs: [
                { prompt: 'Quiz / Poll', match: 'Check class understanding live' },
                { prompt: 'Slider', match: 'Explore "what-if" numbers' },
                { prompt: 'Hotspot Map', match: 'Explain parts of an image' },
                { prompt: '3D Flashcard', match: 'Reveal answers on click' }
              ],
              scoreVar: '',
              pointsPerMatch: 1
            }; }

function createTimelineStepperDefaults() { return {
              layout: 'flow',
              title: 'Project Launch Sequence',
              playLabel: 'AUTO-PLAY',
              banner: 'TIP: Click any step or press Auto-Play to walk through live.',
              steps: [
                { badge: 'STEP 01', title: 'Hook', sub: '0:00 – 0:30', detail: 'Open with a surprising question or live audience poll.' },
                { badge: 'STEP 02', title: 'Explore', sub: '0:30 – 2:00', detail: 'Let viewers test a slider or click diagram hotspots.' },
                { badge: 'STEP 03', title: 'Compare', sub: '2:00 – 3:30', detail: 'Use a Before/After visual to make the contrast obvious.' },
                { badge: 'STEP 04', title: 'Check', sub: '3:30 – 5:00', detail: 'Finish with a quick Drag & Match or Quiz recap.' }
              ]
            }; }

function createMediaBlockDefaults() { return {
              mediaType: 'image',
              src: STARTER_MEDIA_SVG,
              embedUrl: '',
              fit: 'contain',
              caption: 'Click "CONTENT" or drag an image onto the canvas to replace.',
              alt: 'Presentation media visual'
            }; }

function createDiffSliderDefaults() { return {
              mode: 'text',
              leftBadge: 'BEFORE // STATIC SLIDE',
              leftSub: 'Passive Bullet Points',
              leftBody: '• Lots of dense text to read\n• Fixed numbers nobody can test\n• Audience zones out after 60 seconds\n• Hard to show cause & effect',
              leftImage: '',
              leftNote: 'Static slides talk AT your audience',
              rightBadge: 'AFTER // INTERACTIVE',
              rightSub: 'Live & Hands-On',
              rightBody: '✓ Live polls & instant class feedback\n✓ Sliders that recalculate numbers live\n✓ Clickable hotspots & reveal cards\n✓ Memorable hands-on storytelling',
              rightImage: '',
              rightNote: 'Interactive slides engage WITH your audience',
              split: 50
            }; }

function createTabbedViewDefaults() { return {
              tabs: [
                { label: 'OVERVIEW', title: 'Core Idea', body: 'Press V or click tabs to switch perspectives without leaving the slide.\n\nGreat for keeping slides clean while packing deeper context.' },
                { label: 'EVIDENCE', title: 'Key Data & Examples', body: '• 2x higher audience recall with interactive visuals\n• Cuts slide clutter by grouping related sub-topics\n• Works smoothly during live Q&A' },
                { label: 'TAKEAWAY', title: 'Action Step', body: '1. Keep each slide focused on one question.\n2. Put supporting details inside extra tabs.\n3. Let your audience explore at your pace.' }
              ]
            }; }

function createIndexGridDefaults() { return {
              buttonLabel: 'GO ->'
            }; }

function createChartBlockDefaults() { return {
              title: 'Engagement Breakdown',
              chartType: 'bar',
              unit: '%',
              showValues: true,
              allowSwitch: true,
              selectedVar: '',
              items: [
                { label: 'Passive', value: '28', note: 'Students simply listening to static slides.' },
                { label: 'Poll Q&A', value: '64', note: 'Audience answers live multiple-choice checks.' },
                { label: 'Hotspots', value: '82', note: 'Learners inspect clickable diagrams themselves.' },
                { label: 'Lab Sim', value: '94', note: 'Interactive sliders & charts drive curiosity.' }
              ]
            }; }

function createDataGraphDefaults() { return {
              title: 'My Data Graph', xLabel: 'x', yLabel: 'y', plot: 'both',
              series: [{ name: 'Series 1', color: '', colorMode: 'auto', points: [{ x: '', y: '' }] }]
            }; }

function createGraphPlotDefaults() { return {
              title: 'Function Explorer',
              curves: [
                { expr: 'a*sin(b*x)', color: '', colorMode: 'auto' },
                { expr: 'x/3', color: '', colorMode: 'auto' }
              ],
              params: [
                { name: 'a', value: 2, min: -5, max: 5, step: 0.1, bind: '' },
                { name: 'b', value: 1, min: 0.2, max: 4, step: 0.1, bind: '' }
              ],
              xMin: -10, xMax: 10, yMin: -6, yMax: 6,
              showGrid: true, showKeyPoints: true, allowPanZoom: true, showTangent: false,
              traceVar: '', traceYVar: ''
            }; }

function createNetworkGraphDefaults() { return {
              title: 'System Map',
              mode: 'explore',
              layout: 'force',
              seed: 1,
              allowDrag: true,
              allowModeSwitch: true,
              showWeights: true,
              selectedVar: '',
              costVar: '',
              nodes: [
                { label: 'Browser', note: 'Sends every request.' },
                { label: 'CDN', note: 'Serves cached static files.' },
                { label: 'Gateway', note: 'Routes and authenticates traffic.' },
                { label: 'Auth', note: 'Checks who the user is.' },
                { label: 'Orders', note: 'Creates and tracks purchases.' },
                { label: 'Payments', note: 'Charges the card.' },
                { label: 'Database', note: 'Stores everything durable.' }
              ],
              edges: [
                { a: 'Browser', b: 'CDN', dir: true, w: 1 },
                { a: 'Browser', b: 'Gateway', dir: true, w: 2 },
                { a: 'Gateway', b: 'Auth', dir: true, w: 1 },
                { a: 'Gateway', b: 'Orders', dir: true, w: 2 },
                { a: 'Orders', b: 'Payments', dir: true, w: 3 },
                { a: 'Orders', b: 'Database', dir: true, w: 4 },
                { a: 'Auth', b: 'Database', dir: true, w: 2 },
                { a: 'Payments', b: 'Database', dir: true, w: 1 }
              ]
            }; }

function createCodeWalkDefaults() { return {
              title: 'VehicleHierarchy.java',
              fontSize: 18,
              code: 'class Vehicle {\n    int speed = 0;\n    void stop() { speed = 0; }\n    void move() { System.out.println("Moving"); }\n}\nclass ElectricCar extends Vehicle {\n    int batteryKwh = 82;\n    @Override void move() { System.out.println("Silent Glide"); }\n}\nclass Drone extends Vehicle {\n    @Override void move() { System.out.println("Rotor Lift"); }\n}',
              steps: '1-5: Parent Base | Vehicle superclass holds shared speed state and stop() implementation.\n6-9: ElectricCar | ElectricCar inherits speed and stop(), then overrides move().\n10-12: Drone Child | Drone reuses the parent class with its own move().'
            }; }

function createTableBlockDefaults() { return {
              title: 'Format Comparison Matrix',
              searchable: true,
              sortable: true,
              columns: ['Format', 'Recall Rate', 'Prep Time', 'Best Use'],
              rows: [
                ['Static Deck', '38%', '10 min', 'Announcements'],
                ['Live Quiz', '79%', '12 min', 'Concept checks'],
                ['Hotspot Map', '86%', '15 min', 'Diagrams & hardware'],
                ['Chart + Table', '91%', '14 min', 'Data storytelling']
              ]
            }; }

      const BUILTIN_COMPONENT_DEFAULTS = Object.freeze({
        'quiz-poll': createQuizPollDefaults,
        'slider-calc': createSliderCalcDefaults,
        'hotspot-reveal': createHotspotRevealDefaults,
        'flip-card': createFlipCardDefaults,
        'drag-match': createDragMatchDefaults,
        'timeline-stepper': createTimelineStepperDefaults,
        'media-block': createMediaBlockDefaults,
        'diff-slider': createDiffSliderDefaults,
        'tabbed-view': createTabbedViewDefaults,
        'index-grid': createIndexGridDefaults,
        'chart-block': createChartBlockDefaults,
        'graph-plot': createGraphPlotDefaults,
        'data-graph': createDataGraphDefaults,
        'network-graph': createNetworkGraphDefaults,
        'table-block': createTableBlockDefaults,
        'code-walk': createCodeWalkDefaults
      });

      function createLegacyBlockDefaults(type) {
        const factory = BUILTIN_COMPONENT_DEFAULTS[type];
        return factory ? factory() : {};
      }

      // Built-in components are registered through the same contract exposed to
      // future first-party/custom components. Each type owns its default, renderer,
      // runtime factory, inspector and serializer hook while sharing editor services.
      function defaultBlockData(type) {
        const definition = getComponentDefinition(type);
        return definition ? definition.createDefaultData() : createLegacyBlockDefaults(type);
      }

      function createBuiltinComponentSerializer(type) {
        return (element, context = {}) => ({
          data: deepClone(element.data || {}),
          componentVersion: getComponentDefinition(type)?.version || 1
        });
      }

function renderQuizPollComponent(el, container, context = {}) {
        const d = el.data || {};
        const rt = ensureRuntime(el);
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
                if (!isEditMode) runActions(el, 'poll-vote', 0, { preserveDom: true });
              } else {
                rt.picked = idx;
                const ok = !!opts[idx]?.correct;
                if (ok && d.scoreVar && !rt.scored) {
                  rt.scored = true;
                  iRuntime.vars[d.scoreVar] = (Number(iRuntime.vars[d.scoreVar]) || 0) + Number(d.points || 1);
                  syncLiveBindings();
                }
                buildElementContent(el, container);
                if (!isEditMode) runActions(el, ok ? 'quiz-correct' : 'quiz-wrong', 0, { preserveDom: true });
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
        container.innerHTML = '';
        {
          const min = Number(d.min ?? 0);
          const max = Number(d.max ?? 100);
          const step = Math.max(0.01, Number(d.step ?? 1));
          const curVal = clamp(
            Number(d.varName && iRuntime.vars[d.varName] !== undefined ? iRuntime.vars[d.varName] : rt.val),
            min, max
          );
          rt.val = curVal;
          const rangeId = `rng_${el.id}`;
          const calcVal = d.formulaEnabled ? evalSafeFormula(d.formula, curVal, iRuntime.vars) : null;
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
            if (d.varName) iRuntime.vars[d.varName] = num;
            rangeEl.value = String(num);
            rangeEl.setAttribute('aria-valuetext', `${d.prefix || ''}${num}${d.unit || ''}`);
            rangeEl.style.setProperty('--attr-min', String(min));
            rangeEl.style.setProperty('--attr-max', String(max));
            rangeEl.style.setProperty('--control-value', String(num));
            syncLiveBindings();
            if (!isEditMode) runActions(el, 'slider-change', 0, { preserveDom: true });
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
                  ${(isEditMode && testingId === el.id) ? `<span class="px-2 py-0.5 rounded bg-orange text-cream font-bold">DRAG PINS TO PLACE</span>` : ''}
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
            if (!isEditMode) {
              runActions(el, 'hotspot-pin', 0, { preserveDom: true });
              if (rt.visited.length >= pins.length) runActions(el, 'hotspot-all', 0, { preserveDom: true });
            }
          };
          const canDragPins = isEditMode && testingId === el.id;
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
                const snap = deepClone(deck);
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
                    if (!rightInspector.classList.contains('hidden')) renderRightBlockInspector();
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
            if (!isEditMode) runActions(el, 'card-flip', 0, { preserveDom: true });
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
              iRuntime.vars[d.scoreVar] = (Number(iRuntime.vars[d.scoreVar]) || 0) + newMatches * Number(d.pointsPerMatch || 1);
              syncLiveBindings();
            }
            buildElementContent(el, container);
            if (!isEditMode) {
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

          const goStep = (idx) => {
            if (!steps.length) return;
            rt.activeIdx = (idx + steps.length) % steps.length;
            buildElementContent(el, container);
            if (!isEditMode && rt.activeIdx === steps.length - 1) runActions(el, 'step-end', 0, { preserveDom: true });
          };
          container.querySelectorAll('.w-ts-node').forEach(b => {
            b.addEventListener('click', () => { clearWidgetTimers(); goStep(Number(b.dataset.sidx)); });
          });
          container.querySelector('.w-ts-prev').addEventListener('click', () => { clearWidgetTimers(); goStep(active - 1); });
          container.querySelector('.w-ts-next').addEventListener('click', () => { clearWidgetTimers(); goStep(active + 1); });
          container.querySelector('.w-ts-play').addEventListener('click', () => {
            clearWidgetTimers();
            steps.forEach((_, idx) => {
              addWidgetTimer(() => {
                rt.activeIdx = idx;
                buildElementContent(el, container);
                if (!isEditMode && idx === steps.length - 1) runActions(el, 'step-end', 0, { preserveDom: true });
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
          const libraryAsset = d.libraryAssetId ? (deck.mediaLibrary || []).find(asset => asset.id === d.libraryAssetId) : null;
          const imgSrc = safeImgSrcOrStarter(d.src || libraryAsset?.src);
          const embedInfo = isEmbed ? classifyEmbedUrl(d.embedUrl) : { allowed: false, provider: 'blocked', embedUrl: '', safeLink: '' };
          const interactiveIframe = !isEditMode || testingId === el.id;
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
        container.innerHTML = '';
        {
          const list = isComponentOnly && Array.isArray(standaloneSnapshotSlides) ? standaloneSnapshotSlides : deck.slides;
          container.innerHTML = `
            <div class="w-full h-full grid grid-cols-3 gap-3 content-start overflow-auto p-1">
              ${list.map((s, idx) => `
                <div class="brutal-card ${!isComponentOnly && s.id === deck.currentSlideId ? 'bg-obsidian text-cream' : 'bg-cream'} p-3.5 flex items-center justify-between gap-2">
                  <div class="min-w-0">
                    <div class="font-mono-code text-[10px] text-orange font-bold">${String(idx + 1).padStart(2, '0')} // SLIDE</div>
                    <div class="font-display font-bold text-base truncate mt-0.5">${escHtml(s.title)}</div>
                  </div>
                  <button data-jump-id="${escHtml(s.id)}" class="w-idx-go ${!isComponentOnly && s.id === deck.currentSlideId ? 'brutal-btn-orange' : 'brutal-btn bg-obsidian text-cream'} px-2.5 py-1 rounded font-mono-code text-[10px] font-bold shrink-0">${escHtml(isComponentOnly ? 'LOCKED' : (d.buttonLabel || 'GO ->'))}</button>
                </div>
              `).join('')}
            </div>
          `;
          container.querySelectorAll('.w-idx-go').forEach(b => {
            b.addEventListener('click', () => {
              if (isComponentOnly) showComponentToast('Slide navigation requires the full presentation.');
              else goToSlideById(b.dataset.jumpId);
            });
          });
          return;
        }
      }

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
                iRuntime.vars[d.selectedVar] = items[idx].val;
              }
              buildElementContent(el, container);
              if (!isEditMode) {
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
          const live = !isEditMode || testingId === el.id;   // true while presenting OR while the block is in TRY mode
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
            if (p.bind && iRuntime.vars[p.bind] !== undefined && Number.isFinite(Number(iRuntime.vars[p.bind]))) return Number(iRuntime.vars[p.bind]);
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
            Object.entries(iRuntime.vars).forEach(([k, v]) => {
              const n = Number(v);
              if (v !== '' && v !== null && Number.isFinite(n) && /^[A-Za-z_]\w*$/.test(k)) s[k] = n;
            });
            params.forEach(p => { s[p.name] = paramVal(p); });
            return s;
          };
          let scope = scopeBase();
          const compiled = curves.map((c, i) => {
            const r = compileGraphExpr(c.expr);
            const unknown = r.fn ? r.ids.filter(id => !(id === 'x' || Object.prototype.hasOwnProperty.call(scope, id) || Object.prototype.hasOwnProperty.call(GRAPH_CONSTS, id.toLowerCase()))) : [];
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
              if (d.traceVar) iRuntime.vars[d.traceVar] = Number(x.toFixed(3));
              if (d.traceYVar && compiled[0] && compiled[0].r.fn) {
                const y = evalC(compiled[0], x);
                if (Number.isFinite(y)) iRuntime.vars[d.traceYVar] = Number(y.toFixed(3));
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
                if (!isEditMode) runActions(el, 'graph-trace', 0, { preserveDom: true });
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
                if (p.bind) { iRuntime.vars[p.bind] = val; syncLiveBindings(); }
                draw();
                if (!isEditMode) runActions(el, 'graph-param', 0, { preserveDom: true });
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
          const live = !isEditMode || testingId === el.id;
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
              const hotTxt = hotMode !== 'auto' ? readable(deck.theme.black || '#121212', resolveVizColor(d.highlightColor, hotMode, 0, true)) : 'var(--on-accent, #FFFFFF)';
              const nodeTxt = customNode ? readable(deck.theme.black || '#121212', resolveVizColor(d.nodeColor, nodeMode, 0, true)) : 'var(--ink-black)';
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
                if (d.selectedVar) { iRuntime.vars[d.selectedVar] = rt.sel === null ? '' : model.nodes[i].label; syncLiveBindings(); }
                draw();
                if (!isEditMode) runActions(el, 'node-select', 0, { preserveDom: true });
              } else {
                if (rt.pathA === null || rt.pathA === undefined || (rt.pathA !== null && rt.pathB !== null && rt.pathB !== undefined)) {
                  rt.pathA = i; rt.pathB = null; rt.path = null;
                  draw();
                } else if (i !== rt.pathA) {
                  rt.pathB = i;
                  rt.path = netShortestPath(model, rt.pathA, i);
                  if (d.costVar) { iRuntime.vars[d.costVar] = rt.path ? Number(rt.path.cost.toFixed(3)) : -1; syncLiveBindings(); }
                  draw();
                  if (rt.path && !isEditMode) runActions(el, 'path-found', 0, { preserveDom: true });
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
              if (d.selectedVar) iRuntime.vars[d.selectedVar] = '';
              if (d.costVar) iRuntime.vars[d.costVar] = 0;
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

      const BUILTIN_COMPONENT_RENDERERS = Object.freeze({
        'quiz-poll': renderQuizPollComponent,
        'slider-calc': renderSliderCalcComponent,
        'hotspot-reveal': renderHotspotRevealComponent,
        'flip-card': renderFlipCardComponent,
        'drag-match': renderDragMatchComponent,
        'timeline-stepper': renderTimelineStepperComponent,
        'media-block': renderMediaBlockComponent,
        'diff-slider': renderDiffSliderComponent,
        'tabbed-view': renderTabbedViewComponent,
        'index-grid': renderIndexGridComponent,
        'chart-block': renderChartBlockComponent,
        'graph-plot': renderGraphPlotComponent,
        'data-graph': renderDataGraphComponent,
        'network-graph': renderNetworkGraphComponent,
        'table-block': renderTableBlockComponent,
        'code-walk': renderCodeWalkComponent
      });

      function createQuizPollRuntime(el, context = {}) {
        const d = el.data || {};
        {
            return {
              picked: null,
              scored: false,
              votes: (d.options || []).map(o => Number(o.votes) || 0)
            };
          }
      }

      function createSliderCalcRuntime(el, context = {}) {
        const d = el.data || {};
        {
            const initVal = (d.varName && iRuntime.vars[d.varName] !== undefined)
              ? Number(iRuntime.vars[d.varName])
              : Number(d.defaultValue ?? d.min ?? 0);
            if (d.varName && iRuntime.vars[d.varName] === undefined) iRuntime.vars[d.varName] = initVal;
            return { val: initVal };
          }
      }

      function createHotspotRevealRuntime(el, context = {}) {
        const d = el.data || {};
        {
            return { activePin: (d.pins && d.pins.length) ? 0 : -1, visited: (d.pins && d.pins.length) ? [0] : [] };
          }
      }

      function createFlipCardRuntime(el, context = {}) {
        const d = el.data || {};
        {
            return { flipped: false };
          }
      }

      function createDragMatchRuntime(el, context = {}) {
        const d = el.data || {};
        {
            const n = (d.pairs || []).length;
            return {
              order: shuffleIndices(n),
              matches: {},
              pickedLeft: null,
              checked: false,
              scored: false
            };
          }
      }

      function createTimelineStepperRuntime(el, context = {}) {
        const d = el.data || {};
        {
            return { activeIdx: 0 };
          }
      }

      function createMediaBlockRuntime(el, context = {}) {
        const d = el.data || {};
        {
            return {};
          }
      }

      function createDiffSliderRuntime(el, context = {}) {
        const d = el.data || {};
        {
            return { split: Number(d.split ?? 50) };
          }
      }

      function createTabbedViewRuntime(el, context = {}) {
        const d = el.data || {};
        {
            return { tabIdx: 0 };
          }
      }

      function createIndexGridRuntime(el, context = {}) { return {}; }

      function createChartBlockRuntime(el, context = {}) {
        const d = el.data || {};
        {
            return { activeIdx: 0, chartType: d.chartType || 'bar' };
          }
      }

      function createGraphPlotRuntime(el, context = {}) {
        const d = el.data || {};
        {
            return { view: null, traceX: null, pinned: false, tangent: !!d.showTangent, params: {} };
          }
      }

      function createDataGraphRuntime(el, context = {}) { return {}; }

      function createNetworkGraphRuntime(el, context = {}) {
        const d = el.data || {};
        {
            return { mode: d.mode === 'path' ? 'path' : 'explore', sel: null, pathA: null, pathB: null, path: null, pos: null };
          }
      }

      function createTableBlockRuntime(el, context = {}) {
        const d = el.data || {};
        {
            return { query: '', sortCol: -1, sortDir: 1, selectedRow: -1 };
          }
      }

      function createCodeWalkRuntime(el, context = {}) { return {}; }

      const BUILTIN_COMPONENT_RUNTIMES = Object.freeze({
        'quiz-poll': createQuizPollRuntime,
        'slider-calc': createSliderCalcRuntime,
        'hotspot-reveal': createHotspotRevealRuntime,
        'flip-card': createFlipCardRuntime,
        'drag-match': createDragMatchRuntime,
        'timeline-stepper': createTimelineStepperRuntime,
        'media-block': createMediaBlockRuntime,
        'diff-slider': createDiffSliderRuntime,
        'tabbed-view': createTabbedViewRuntime,
        'index-grid': createIndexGridRuntime,
        'chart-block': createChartBlockRuntime,
        'graph-plot': createGraphPlotRuntime,
        'data-graph': createDataGraphRuntime,
        'network-graph': createNetworkGraphRuntime,
        'table-block': createTableBlockRuntime,
        'code-walk': createCodeWalkRuntime
      });

            // Lifecycle hooks keep cross-cutting engine work type-agnostic. A component
      // can seed variables, refresh live bindings, expose variables, or consume steps.
      function seedSliderCalcVars(el, context = {}) {
        const d = el.data || {}, vars = context.vars || iRuntime.vars;
        if (d.varName && vars[d.varName] === undefined) vars[d.varName] = Number(d.defaultValue ?? d.min ?? 0);
      }
      function syncSliderCalcBindings(el, node) {
        const d = el.data || {};
        const resEl = node.querySelector('.w-sc-result');
        const valEl = node.querySelector('.w-sc-val');
        const rangeEl = node.querySelector('.w-sc-range');
        const rt = ensureRuntime(el);
        const curVal = Number(d.varName && iRuntime.vars[d.varName] !== undefined ? iRuntime.vars[d.varName] : rt.val);
        rt.val = curVal;
        if (rangeEl && Number(rangeEl.value) !== curVal) {
          rangeEl.value = String(curVal);
          rangeEl.style.setProperty('--control-value', String(curVal));
        }
        if (valEl) valEl.textContent = `${d.prefix || ''}${curVal}${d.unit || ''}`;
        if (resEl && d.formulaEnabled) {
          const calc = evalSafeFormula(d.formula, curVal, iRuntime.vars);
          resEl.textContent = calc === null ? '—' : `${d.resultPrefix || ''}${Number(calc.toFixed(2))}${d.resultUnit || ''}`;
        }
      }
      function syncChartBlockBindings(el, node) {
        const items = el.data?.items || [];
        if (!items.some(it => String(it.value ?? '').includes('{{') || String(it.note ?? '').includes('{{'))) return;
        const content = node.querySelector('.el-content');
        if (content) buildElementContent(el, content);
      }
      function syncTableBlockBindings(el, node) {
        const rows = el.data?.rows || [];
        if (!rows.some(row => row.some(cell => String(cell ?? '').includes('{{')))) return;
        const content = node.querySelector('.el-content');
        if (content) buildElementContent(el, content);
      }
      function syncGraphPlotBindings(el) {
        const rt = widgetRuntime[el.id];
        if (rt && typeof rt.redraw === 'function') rt.redraw();
      }
      function syncNetworkGraphBindings(el) {
        const rt = widgetRuntime[el.id];
        if (rt && typeof rt.redraw === 'function') rt.redraw();
      }
      function collectSliderCalcVars(el, context) {
        if (el.data?.varName) context.addRef(el.data.varName, `${context.slideTag} · Slider`);
      }
      function collectScoreVars(el, context) {
        if (el.data?.scoreVar) context.addRef(el.data.scoreVar, `${context.slideTag} · Score`);
      }
      function collectChartBlockVars(el, context) {
        if (el.data?.selectedVar) context.addRef(el.data.selectedVar, `${context.slideTag} · Chart`);
      }
      function collectGraphPlotVars(el, context) {
        const d = el.data || {};
        (d.params || []).forEach(param => { if (param && param.bind) context.addRef(param.bind, `${context.slideTag} · Graph param`); });
        if (d.traceVar) context.addRef(d.traceVar, `${context.slideTag} · Graph trace`);
        if (d.traceYVar) context.addRef(d.traceYVar, `${context.slideTag} · Graph trace`);
      }
      function collectNetworkGraphVars(el, context) {
        const d = el.data || {};
        if (d.selectedVar) context.addRef(d.selectedVar, `${context.slideTag} · Network`);
        if (d.costVar) context.addRef(d.costVar, `${context.slideTag} · Network`);
      }
      function handleCodeWalkStepNavigation(el, direction) {
        if (Number(el.step || 0) > iRuntime.step) return false;
        const scope = artboardElements || document.getElementById('kds-component-frame');
        const box = scope?.querySelector?.(`[data-cw="${el.id}"]`);
        if (!box || !box.getClientRects().length || getComputedStyle(box).visibility === 'hidden') return false;
        const rt = ensureRuntime(el), next = (rt.i || 0) + direction;
        if (next < 0 || next > codeSteps(el.data).length) return false;
        rt.i = next;
        paintCodeWalk(el, box);
        return true;
      }

      const BUILTIN_COMPONENT_HOOKS = Object.freeze({
        'slider-calc': { seedVars: seedSliderCalcVars, syncBindings: syncSliderCalcBindings, collectVars: collectSliderCalcVars },
        'quiz-poll': { collectVars: collectScoreVars },
        'drag-match': { collectVars: collectScoreVars },
        'chart-block': { syncBindings: syncChartBlockBindings, collectVars: collectChartBlockVars },
        'table-block': { syncBindings: syncTableBlockBindings },
        'graph-plot': { syncBindings: syncGraphPlotBindings, collectVars: collectGraphPlotVars },
        'network-graph': { syncBindings: syncNetworkGraphBindings, collectVars: collectNetworkGraphVars },
        'code-walk': { handleStepNavigation: handleCodeWalkStepNavigation }
      });

      function registerBuiltInComponents() {
        BLOCK_CATALOG.forEach(meta => registerComponent({
          ...meta,
          category: 'interactive',
          defaultData: () => createLegacyBlockDefaults(meta.type),
          createRuntime: BUILTIN_COMPONENT_RUNTIMES[meta.type],
          render: BUILTIN_COMPONENT_RENDERERS[meta.type],
          renderInspector: (el, api) => renderBuiltinComponentInspector(meta.type, meta.name, el, api),
          serialize: createBuiltinComponentSerializer(meta.type),
          ...(BUILTIN_COMPONENT_HOOKS[meta.type] || {})
        }));
        LEGACY_COMPONENT_TYPES.forEach(type => registerComponent({
          type, name: type.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase()), category: 'legacy',
          defaultData: () => ({}), createRuntime: initializeLegacyWidgetRuntime,
          render: renderLegacyElementInner, renderInspector: renderLegacyBlockInspector,
          serialize: createBuiltinComponentSerializer(type), catalog: false
        }));
        BASIC_COMPONENT_TYPES.forEach(type => registerComponent({
          type, name: type, category: 'basic', defaultData: () => ({}),
          createRuntime: initializeLegacyWidgetRuntime, render: renderLegacyElementInner,
          serialize: createBuiltinComponentSerializer(type), catalog: false
        }));
      }
      registerBuiltInComponents();

      /* ----------------------------------------------------------------------
         2. STARTER SHOWCASE DECK (UNIVERSAL INTERACTIVE PRIMITIVES)
         ---------------------------------------------------------------------- */
      const dT = (id, x, y, w, h, text, size, color, extra = {}) => ({ id, type: 'text', x, y, w, h, rot: 0, z: 2, locked: false,
        style: { bg: '', color, borderWidth: 0, opacity: 1, fontFamily: size < 20 ? 'JetBrains Mono' : 'Space Grotesk', fontSize: size, fontWeight: 700, textAlign: 'left', lineHeight: 1.1, padding: 2 }, data: { text }, ...extra });
      const dB = (id, x, y, w, text, bg, color, actions, extra = {}) => ({ id, type: 'pill', x, y, w, h: 52, rot: 0, z: 3, locked: false,
        style: { bg, color, border: '#121212', borderWidth: 1.5, radius: 999, opacity: 1, shadow: true, fontFamily: 'JetBrains Mono', fontSize: 15, fontWeight: 700, textAlign: 'center', padding: 4 }, data: { text }, actions, ...extra });

      function createStarterDeck() {
        return {
          v: 3,
          title: 'Interactive Deck Studio',
          currentSlideId: 's1',
          theme: {
            cream: '#FBF7F0',
            black: '#121212',
            orange: '#FF5500',
            border: '#EAE3D5',
            radius: 12,
            shadow: 4,
            pattern: 'dots'
          },
          slides: [
            {
              id: 's1',
              title: 'Cover — Interactive Builder',
              bg: '',
              script: 'Welcome! Every heading, shape, image, and interactive block on these slides can be dragged, resized, rotated, and customized like Canva—while staying live and interactive when you present.',
              elements: [
                {
                  id: uid('el'), type: 'text', x: 64, y: 46, w: 500, h: 34, rot: 0, z: 1, locked: false,
                  style: { bg: '', color: '#B84105', border: '', borderWidth: 0, radius: 0, opacity: 1, shadow: false, fontFamily: 'JetBrains Mono', fontSize: 15, fontWeight: 700, italic: false, underline: false, textAlign: 'left', lineHeight: 1.2, padding: 2 },
                  data: { text: '01 // UNIVERSAL INTERACTIVE PRESENTATION STUDIO' }
                },
                {
                  id: uid('el'), type: 'pill', x: 960, y: 40, w: 256, h: 38, rot: 0, z: 2, locked: false,
                  style: { bg: '#121212', color: '#FF5500', border: '#121212', borderWidth: 1.5, radius: 999, opacity: 1, shadow: true, fontFamily: 'JetBrains Mono', fontSize: 14, fontWeight: 700, italic: false, underline: false, textAlign: 'center', lineHeight: 1.2, padding: 6 },
                  data: { text: 'FOR ANY TOPIC OR CLASS' }
                },
                {
                  id: uid('el'), type: 'divider', x: 64, y: 180, w: 96, h: 16, rot: 0, z: 3, locked: false,
                  style: { bg: '#FF5500', color: '#FF5500', border: '', borderWidth: 0, radius: 99, opacity: 1, shadow: false, fontFamily: 'Space Grotesk', fontSize: 14, fontWeight: 700, italic: false, underline: false, textAlign: 'left', lineHeight: 1, padding: 0 },
                  data: {}
                },
                {
                  id: uid('el'), type: 'text', x: 64, y: 214, w: 980, h: 250, rot: 0, z: 4, locked: false,
                  style: { bg: '', color: '#121212', border: '', borderWidth: 0, radius: 0, opacity: 1, shadow: false, fontFamily: 'Space Grotesk', fontSize: 82, fontWeight: 700, italic: false, underline: false, textAlign: 'left', lineHeight: 1.0, padding: 4 },
                  data: { text: 'Dynamic Slides.\nBuilt Without Code.' }
                },
                {
                  id: uid('el'), type: 'text', x: 64, y: 472, w: 790, h: 108, rot: 0, z: 5, locked: false,
                  style: { bg: '', color: '#5A554D', border: '', borderWidth: 0, radius: 0, opacity: 1, shadow: false, fontFamily: 'JetBrains Mono', fontSize: 19, fontWeight: 500, italic: false, underline: false, textAlign: 'left', lineHeight: 1.5, padding: 4 },
                  data: { text: 'Build live quizzes, interactive sliders, clickable diagrams, flashcards, drag-and-match games, timelines, and media — then hit Present.' }
                },
                {
                  id: uid('el'), type: 'divider', x: 64, y: 612, w: 1152, h: 6, rot: 0, z: 6, locked: false,
                  style: { bg: '#121212', color: '#121212', border: '', borderWidth: 0, radius: 2, opacity: 1, shadow: false, fontFamily: 'Space Grotesk', fontSize: 12, fontWeight: 700, italic: false, underline: false, textAlign: 'left', lineHeight: 1, padding: 0 },
                  data: {}
                },
                {
                  id: uid('el'), type: 'text', x: 64, y: 636, w: 540, h: 42, rot: 0, z: 7, locked: false,
                  style: { bg: '', color: '#121212', border: '', borderWidth: 0, radius: 0, opacity: 1, shadow: false, fontFamily: 'JetBrains Mono', fontSize: 14, fontWeight: 700, italic: false, underline: false, textAlign: 'left', lineHeight: 1.4, padding: 2 },
                  data: { text: 'TIP: Click any block to move/resize • Paste or drop any image!' }
                },
                {
                  id: uid('el'), type: 'text', x: 840, y: 636, w: 376, h: 42, rot: 0, z: 8, locked: false,
                  style: { bg: '', color: '#B84105', border: '', borderWidth: 0, radius: 0, opacity: 1, shadow: false, fontFamily: 'JetBrains Mono', fontSize: 14, fontWeight: 700, italic: false, underline: false, textAlign: 'right', lineHeight: 1.4, padding: 2 },
                  data: { text: 'PRESS [F] TO PRESENT • [E] TO PREVIEW' }
                }
              ]
            },
            {
              id: 's2',
              title: 'Deck Roadmap & Index',
              bg: '',
              script: 'This Interactive Index block automatically stays synced with every slide in your deck.',
              elements: [
                dT(uid('el'), 64, 40, 400, 28, '02 // LIVE DECK MAP', 14, '#B84105'),
                dT(uid('el'), 64, 68, 620, 56, 'Interactive Roadmap', 42, '#121212'),
                {
                  id: uid('el'), type: 'index-grid', x: 64, y: 152, w: 1152, h: 500, rot: 0, z: 3, locked: false,
                  style: { bg: '', color: '#121212', border: '', borderWidth: 0, radius: 12, opacity: 1, shadow: false, fontFamily: 'Space Grotesk', fontSize: 16, fontWeight: 700, italic: false, underline: false, textAlign: 'left', lineHeight: 1.3, padding: 4 },
                  data: defaultBlockData('index-grid')
                }
              ]
            },
            {
              id: 's3',
              title: 'Quiz / Poll & Live Slider',
              bg: '',
              script: 'On the left is a Quiz & Poll block bound to {{score}}. On the right is a Slider Calculator bound to {{minutes}} — move the slider in Preview/Present mode and watch the live text below react immediately!',
              elements: [
                dT(uid('el'), 56, 34, 520, 26, '03 // LIVE AUDIENCE QUIZ + VARIABLE SLIDER', 14, '#B84105'),
                dT(uid('el'), 56, 60, 820, 50, 'Quizzes, Polls & What-If Sliders', 38, '#121212'),
                {
                  id: uid('el'), type: 'quiz-poll', x: 56, y: 134, w: 580, h: 460, rot: 0, z: 3, locked: false,
                  style: { bg: '#FBF7F0', color: '#121212', border: '#121212', borderWidth: 1.5, radius: 12, opacity: 1, shadow: true, fontFamily: 'Space Grotesk', fontSize: 14, fontWeight: 600, padding: 16 },
                  data: defaultBlockData('quiz-poll')
                },
                {
                  id: uid('el'), type: 'slider-calc', x: 660, y: 134, w: 564, h: 350, rot: 0, z: 4, locked: false,
                  style: { bg: '#FBF7F0', color: '#121212', border: '#121212', borderWidth: 1.5, radius: 12, opacity: 1, shadow: true, fontFamily: 'Space Grotesk', fontSize: 14, fontWeight: 600, padding: 16 },
                  data: defaultBlockData('slider-calc')
                },
                {
                  id: uid('el'), type: 'rect', x: 660, y: 504, w: 564, h: 90, rot: 0, z: 5, locked: false,
                  style: { bg: '#121212', color: '#FBF7F0', border: '#121212', borderWidth: 1.5, radius: 12, opacity: 1, shadow: true, fontFamily: 'JetBrains Mono', fontSize: 16, fontWeight: 700, textAlign: 'center', padding: 14 },
                  data: { text: 'Live Sync -> Score: {{score}} pts  |  Study: {{minutes}} min/day' }
                },
                dT(uid('el'), 56, 616, 1168, 36, 'Bonus: Great commitment! Over 60 min/day unlocks rapid mastery.', 18, '#B84105', { showIf: { name: 'minutes', op: '>=', value: '60' } })
              ]
            },
            {
              id: 's4',
              title: 'Hotspot Diagram & Flashcard',
              bg: '',
              script: 'Click the numbered pins on the diagram to inspect each component, and click the 3D Flashcard on the right to flip between prompt and explanation.',
              elements: [
                dT(uid('el'), 56, 34, 520, 26, '04 // VISUAL EXPLORATION & ACTIVE RECALL', 14, '#B84105'),
                dT(uid('el'), 56, 60, 820, 50, 'Clickable Hotspots & 3D Flashcards', 38, '#121212'),
                {
                  id: uid('el'), type: 'hotspot-reveal', x: 56, y: 134, w: 670, h: 520, rot: 0, z: 3, locked: false,
                  style: { bg: '#FBF7F0', color: '#121212', border: '#121212', borderWidth: 1.5, radius: 12, opacity: 1, shadow: true, fontFamily: 'Space Grotesk', fontSize: 14, fontWeight: 600, padding: 14 },
                  data: defaultBlockData('hotspot-reveal')
                },
                {
                  id: uid('el'), type: 'flip-card', x: 748, y: 134, w: 476, h: 520, rot: 0, z: 4, locked: false,
                  style: { bg: '', color: '#121212', border: '', borderWidth: 0, radius: 12, opacity: 1, shadow: false, fontFamily: 'Space Grotesk', fontSize: 15, fontWeight: 600, padding: 0 },
                  data: defaultBlockData('flip-card')
                }
              ]
            },
            {
              id: 's5',
              title: 'Drag & Match + Timeline Stepper',
              bg: '',
              script: 'On top, drag concepts onto their matching cards (or tap left then right). Below, click steps or Auto-Play the Timeline Stepper.',
              elements: [
                dT(uid('el'), 56, 28, 520, 26, '05 // HANDS-ON ACTIVITIES & SEQUENCES', 14, '#B84105'),
                dT(uid('el'), 56, 54, 820, 44, 'Drag & Match + Timeline Stepper', 34, '#121212'),
                {
                  id: uid('el'), type: 'drag-match', x: 56, y: 112, w: 1168, h: 288, rot: 0, z: 3, locked: false,
                  style: { bg: '#FBF7F0', color: '#121212', border: '#121212', borderWidth: 1.5, radius: 12, opacity: 1, shadow: true, fontFamily: 'Space Grotesk', fontSize: 14, fontWeight: 600, padding: 12 },
                  data: defaultBlockData('drag-match')
                },
                {
                  id: uid('el'), type: 'timeline-stepper', x: 56, y: 416, w: 1168, h: 260, rot: 0, z: 4, locked: false,
                  style: { bg: '#FBF7F0', color: '#121212', border: '#121212', borderWidth: 1.5, radius: 12, opacity: 1, shadow: true, fontFamily: 'Space Grotesk', fontSize: 14, fontWeight: 600, padding: 12 },
                  data: defaultBlockData('timeline-stepper')
                }
              ]
            },
            {
              id: 's6',
              title: 'Before/After, Tabs & Media',
              bg: '',
              script: 'Compare static vs. interactive slides with the drag curtain, switch views with Tabs, or drop in your own images and YouTube videos with the Media block.',
              elements: [
                dT(uid('el'), 56, 28, 520, 26, '06 // COMPARE, TABS & MEDIA EMBEDS', 14, '#B84105'),
                dT(uid('el'), 56, 54, 820, 44, 'Before / After, Tabs & Visual Media', 34, '#121212'),
                {
                  id: uid('el'), type: 'diff-slider', x: 56, y: 116, w: 620, h: 544, rot: 0, z: 3, locked: false,
                  style: { bg: '#FBF7F0', color: '#121212', border: '#121212', borderWidth: 1.5, radius: 12, opacity: 1, shadow: true, fontFamily: 'Space Grotesk', fontSize: 14, fontWeight: 600, padding: 14 },
                  data: defaultBlockData('diff-slider')
                },
                {
                  id: uid('el'), type: 'tabbed-view', x: 696, y: 116, w: 528, h: 274, rot: 0, z: 4, locked: false,
                  style: { bg: '#FBF7F0', color: '#121212', border: '#121212', borderWidth: 1.5, radius: 12, opacity: 1, shadow: true, fontFamily: 'Space Grotesk', fontSize: 14, fontWeight: 600, padding: 12 },
                  data: defaultBlockData('tabbed-view')
                },
                {
                  id: uid('el'), type: 'media-block', x: 696, y: 406, w: 528, h: 254, rot: 0, z: 5, locked: false,
                  style: { bg: '#FBF7F0', color: '#121212', border: '#121212', borderWidth: 1.5, radius: 12, opacity: 1, shadow: true, fontFamily: 'Space Grotesk', fontSize: 13, fontWeight: 600, padding: 10 },
                  data: defaultBlockData('media-block')
                }
              ]
            },
            {
              id: 's7', title: 'Custom Actions & Variables', bg: '',
              script: 'Click +1 POINT three times to unlock the message. Hover the dark card to reveal its tooltip (and move out to hide it), and watch the bottom line appear automatically after 1 second.',
              elements: [
                dT('d-tag', 56, 34, 480, 26, '07 // CLICK ACTIONS, HOVER, CONDITIONS', 14, '#B84105'),
                dT('d-head', 56, 62, 900, 52, 'Build Custom Rules on Any Element', 38, '#121212'),
                dT('d-score', 56, 150, 520, 80, 'Score: {{score}}', 64, '#121212'),
                dB('d-add', 56, 260, 220, '+1 POINT', '#B84105', '#FBF7F0', [{ on: 'click', type: 'addvar', name: 'score', value: '1' }, { on: 'click', type: 'anim', target: 'd-score', anim: 'pulse' }]),
                dB('d-reset', 296, 260, 160, 'RESET', '#FBF7F0', '#121212', [{ on: 'click', type: 'setvar', name: 'score', value: '0' }]),
                dT('d-win', 56, 340, 640, 40, 'UNLOCKED: you reached 3 points!', 24, '#B84105', { showIf: { name: 'score', op: '>=', value: '3' } }),
                { id: 'd-hover', type: 'rect', x: 720, y: 150, w: 440, h: 130, rot: 0, z: 2, locked: false, style: { bg: '#121212', color: '#FBF7F0', border: '#121212', borderWidth: 1.5, radius: 12, opacity: 1, shadow: true, fontFamily: 'JetBrains Mono', fontSize: 20, fontWeight: 700, textAlign: 'center', padding: 8 }, data: { text: 'HOVER ME' }, actions: [{ on: 'hover', type: 'show', target: 'd-tip' }, { on: 'leave', type: 'hide', target: 'd-tip' }] },
                dT('d-tip', 720, 296, 440, 60, 'Shows while hovering and hides when you leave!', 16, '#5A554D', { startHidden: true }),
                dT('d-auto', 56, 460, 640, 40, 'Appeared by itself, 1 second after the slide opened.', 18, '#121212', { startHidden: true, actions: [{ on: 'enter', delay: 1, type: 'show', target: 'self' }, { on: 'enter', delay: 1, type: 'anim', target: 'self', anim: 'bounce' }] }),
                dB('d-next', 56, 560, 520, 'REVEAL A SECRET ON SLIDE 9', '#121212', '#FF5500', [{ on: 'click', type: 'show', target: 'd-secret' }, { on: 'click', type: 'goto', target: 's9' }])
              ]
            },
            {
              id: 's8', title: 'Clicker Steps & Block Triggers', bg: '',
              script: 'Press Space or Right Arrow to reveal Step 1, Step 2, and Step 3 one click at a time! Also click Flip Card on the left — its When Card Flips trigger unlocks the bonus callout below it.',
              elements: [
                dT('d8-tag', 56, 34, 560, 26, '08 // CLICKER BUILDS + BLOCK EVENTS', 14, '#B84105'),
                dT('d8-head', 56, 60, 920, 48, 'Step-by-Step Reveals & Smart Triggers', 36, '#121212'),
                {
                  id: 'd8-flip', type: 'flip-card', x: 56, y: 130, w: 500, h: 390, rot: 0, z: 3, locked: false,
                  style: { bg: '', color: '#121212', border: '', borderWidth: 0, radius: 12, opacity: 1, shadow: false, fontFamily: 'Space Grotesk', fontSize: 15, fontWeight: 600, padding: 0 },
                  data: {
                    frontTag: 'BLOCK TRIGGER DEMO',
                    frontTitle: 'Flip Me!',
                    frontPrompt: 'Flipping this card automatically triggers an action on this slide.',
                    frontHint: 'Click to flip & unlock the secret badge below',
                    backTag: 'TRIGGER FIRED!',
                    backAnswer: 'Blocks can now show/hide elements, update {{vars}}, or jump slides.',
                    points: [{ title: 'Event: When card flips', desc: 'Reveals the orange bonus card below automatically.' }]
                  },
                  actions: [{ on: 'card-flip', type: 'show', target: 'd8-bonus' }, { on: 'card-flip', type: 'anim', target: 'd8-bonus', anim: 'pulse' }]
                },
                {
                  id: 'd8-bonus', type: 'rect', x: 56, y: 540, w: 500, h: 110, rot: 0, z: 4, locked: false, startHidden: true,
                  style: { bg: '#B84105', color: '#FBF7F0', border: '#121212', borderWidth: 1.5, radius: 12, opacity: 1, shadow: true, fontFamily: 'Space Grotesk', fontSize: 18, fontWeight: 700, textAlign: 'center', padding: 14 },
                  data: { text: 'UNLOCKED BY FLASHCARD FLIP!\nEvery interactive block can now drive actions.' }
                },
                dT('d8-hint', 590, 130, 620, 36, 'PRESS [SPACE] OR [->] TO REVEAL STEPS:', 14, '#5A554D'),
                {
                  id: 'd8-s1', type: 'rect', x: 590, y: 180, w: 620, h: 126, rot: 0, z: 5, locked: false, step: 1, stepAnim: 'fade-up',
                  style: { bg: '#FBF7F0', color: '#121212', border: '#121212', borderWidth: 1.5, radius: 12, opacity: 1, shadow: true, fontFamily: 'Space Grotesk', fontSize: 20, fontWeight: 700, textAlign: 'left', padding: 18 },
                  data: { text: 'STEP 01 // Hook Your Audience\nReveal points one click at a time with your clicker or Spacebar.' }
                },
                {
                  id: 'd8-s2', type: 'rect', x: 590, y: 330, w: 620, h: 126, rot: 0, z: 6, locked: false, step: 2, stepAnim: 'fade-up',
                  style: { bg: '#FBF7F0', color: '#121212', border: '#121212', borderWidth: 1.5, radius: 12, opacity: 1, shadow: true, fontFamily: 'Space Grotesk', fontSize: 20, fontWeight: 700, textAlign: 'left', padding: 18 },
                  data: { text: 'STEP 02 // Pace Complex Ideas\nKeep slides uncluttered until you are ready to discuss each piece.' }
                },
                {
                  id: 'd8-s3', type: 'rect', x: 590, y: 480, w: 620, h: 126, rot: 0, z: 7, locked: false, step: 3, stepAnim: 'pop',
                  style: { bg: '#121212', color: '#FBF7F0', border: '#FF5500', borderWidth: 2, radius: 12, opacity: 1, shadow: true, fontFamily: 'Space Grotesk', fontSize: 20, fontWeight: 700, textAlign: 'left', padding: 18 },
                  data: { text: 'STEP 03 // Next Click Advances Slide\nOnce all steps appear, ArrowRight / Space moves to the next slide.' }
                }
              ]
            },
            {
              id: 's9', title: 'Cross-Slide Target', bg: '',
              script: 'This text lives on this slide, but a button on slide 7 made it visible.',
              elements: [
                dT('d-h8', 56, 60, 900, 52, 'Actions Can Reach Other Slides', 38, '#121212'),
                dT('d-secret', 56, 200, 900, 90, 'You unlocked this from slide 7.', 44, '#B84105', { startHidden: true }),
                dB('d-back', 56, 360, 260, '<- BACK TO SLIDE 7', '#FBF7F0', '#121212', [{ on: 'click', type: 'goto', target: 's7' }])
              ]
            },
            {
              id: 's10', title: 'Graph Systems', bg: '',
              script: 'Left: drag the a and b sliders to reshape the curves, hover to trace, click to pin a point, toggle TANGENT, scroll to zoom and drag to pan. Right: click a node to see its connections, or switch to PATH mode and pick two nodes to find the cheapest route.',
              elements: [
                dT('d10-tag', 40, 30, 600, 26, '10 // GRAPH SYSTEMS', 14, '#B84105'),
                dT('d10-head', 40, 54, 1100, 52, 'Plot It. Link It. Explore It.', 38, '#121212'),
                {
                  id: 'd10-plot', type: 'graph-plot', x: 40, y: 124, w: 610, h: 440, rot: 0, z: 3, locked: false,
                  style: { bg: '#FBF7F0', color: '#121212', border: '#121212', borderWidth: 1.5, radius: 12, opacity: 1, shadow: true, fontFamily: 'Space Grotesk', fontSize: 14, fontWeight: 600, padding: 12 },
                  data: Object.assign(defaultBlockData('graph-plot'), { traceVar: 'tx', traceYVar: 'ty' })
                },
                dT('d10-read', 40, 580, 610, 30, 'Pinned trace:  x = {{tx}}   f1(x) = {{ty}}', 16, '#121212'),
                {
                  id: 'd10-net', type: 'network-graph', x: 670, y: 124, w: 570, h: 440, rot: 0, z: 3, locked: false,
                  style: { bg: '#FBF7F0', color: '#121212', border: '#121212', borderWidth: 1.5, radius: 12, opacity: 1, shadow: true, fontFamily: 'Space Grotesk', fontSize: 14, fontWeight: 600, padding: 12 },
                  data: Object.assign(defaultBlockData('network-graph'), { selectedVar: 'node', costVar: 'cost' })
                },
                dT('d10-read2', 670, 580, 570, 30, 'Selected node: {{node}}   Last path cost: {{cost}}', 16, '#121212'),
                dT('d10-hint', 40, 640, 1200, 30, 'Both blocks write to deck variables, so any text, slider or action elsewhere in the deck can react to them.', 14, '#5A554D')
              ]
            }
          ]
        };
      }

      /* ----------------------------------------------------------------------
         3. CORE APPLICATION STATE & DOM REFERENCES
         ---------------------------------------------------------------------- */
      const embeddedDeckEl = isComponentOnly ? null : document.getElementById('kinetic-embedded-deck');
      const isPlayerOnly = !!embeddedDeckEl || isComponentOnly;
      let deck = createStarterDeck();
      let selectedId = null;
      let selectedIds = new Set();
      let elementClipboard = [];
      let clipboardPasteCount = 0;
      let testingId = null;       // When an interactive block is in live "Test" mode inside Edit mode
      let editingTextId = null;   // When a text/shape element is in inline contenteditable mode
      let isEditMode = !isPlayerOnly && !isComponentOnly;
      let wasEditBeforeFull = true;
      let isFullView = false;
      let smartSnap = true;
      let stageScale = 1;
      let renderSlideOverride = null; // set while building print pages so connectors resolve on their own slide

      // Ephemeral runtime state for interactive widgets (never pollutes undo history)
      const widgetRuntime = {};

      /* ---- Interaction engine: per-element click actions ----
         el.actions = [{ type, target, value, name, anim }]  |  el.startHidden = bool
         Runtime state (never saved, resets when Present starts):  */
      const iRuntime = { vars: {}, shown: {}, step: 0 };
      const ACTION_TYPES = [
        ['goto', 'Go to slide'], ['next', 'Next slide'], ['prev', 'Previous slide'],
        ['step-next', 'Reveal next step'],
        ['show', 'Show element'], ['hide', 'Hide element'], ['toggle', 'Toggle element'],
        ['setvar', 'Set variable'], ['addvar', 'Add to variable'], ['anim', 'Play animation']
      ];
      const BLOCK_TRIGGERS = {
        'quiz-poll': [['quiz-correct', 'When answered correctly'], ['quiz-wrong', 'When answered wrong'], ['poll-vote', 'When poll vote is cast']],
        'slider-calc': [['slider-change', 'When slider changes']],
        'hotspot-reveal': [['hotspot-pin', 'When any pin is clicked'], ['hotspot-all', 'When all pins explored']],
        'flip-card': [['card-flip', 'When card flips']],
        'drag-match': [['match-checked', 'When checked'], ['match-complete', 'When all pairs matched']],
        'timeline-stepper': [['step-end', 'When last step reached']],
        'chart-block': [['chart-select', 'When a data point is clicked']],
        'graph-plot': [['graph-param', 'When a parameter slider moves'], ['graph-trace', 'When a point is pinned (click)']],
        'network-graph': [['node-select', 'When a node is selected'], ['path-found', 'When a shortest path is found']]
      };
      const ANIMS = ['pulse', 'shake', 'bounce', 'spin'];
      let hoverId = null, enterTimers = [], widgetTimers = [];
      const cleanName = (v) => String(v).trim().replace(/[^\w-]/g, '');
      const OPS = ['==', '!=', '>', '<', '>=', '<='];
      function cond(c) {
        if (!c || !c.name) return true;
        const l = iRuntime.vars[c.name] ?? 0, r = c.value ?? '';
        const num = l !== '' && r !== '' && !isNaN(l) && !isNaN(r);
        const A = num ? Number(l) : String(l), B = num ? Number(r) : String(r);
        return { '==': A === B, '!=': A !== B, '>': A > B, '<': A < B, '>=': A >= B, '<=': A <= B }[c.op || '=='];
      }
      const findEl = (id) => { for (const sl of deck.slides) { const e = sl.elements.find(x => x.id === id); if (e) return e; } return null; };
      const getMaxSlideStep = (slide) => (slide?.elements || []).reduce((m, e) => Math.max(m, Number(e.step) || 0), 0);
      const isShownNow = (el) => {
        const forced = iRuntime.shown[el.id];
        if (isEditMode) return forced ?? !el.startHidden;
        if (forced !== undefined) return !!forced;   // an explicit Show / Hide / Toggle action beats step and showIf rules
        return !el.startHidden && (Number(el.step) || 0) <= iRuntime.step && cond(el.showIf);
      };
      function displayText(t) {
        const str = String(t ?? '');
        return isEditMode ? str : str.replace(/\{\{\s*([\w-]+)\s*\}\}/g, (_, k) => iRuntime.vars[k] ?? 0);
      }

      function clearWidgetTimers() { widgetTimers.forEach(clearTimeout); widgetTimers = []; }
      function addWidgetTimer(fn, ms) { const id = setTimeout(fn, ms); widgetTimers.push(id); return id; }

      function seedRuntimeVars() {
        Object.entries(deck.vars || {}).forEach(([k, v]) => {
          const name = cleanName(k);
          if (name && iRuntime.vars[name] === undefined) {
            iRuntime.vars[name] = (v !== '' && !isNaN(v)) ? Number(v) : v;
          }
        });
        (deck.slides || []).forEach(sl => (sl.elements || []).forEach(el => {
          const seed = getComponentDefinition(el.type)?.seedVars;
          if (seed) {
            try { seed(el, { deck, slide: sl, vars: iRuntime.vars }); }
            catch (error) { console.warn(`Variable seeding failed for component "${el.type}".`, error); }
          }
        }));
      }

      function resetInteractionRuntime() {
        iRuntime.vars = {};
        iRuntime.shown = {};
        iRuntime.step = 0;
        clearWidgetTimers();
        Object.keys(widgetRuntime).forEach(k => disposeComponentRuntime(k, 'deck-reset'));
        seedRuntimeVars();
      }
      function clearEnterTimers() { enterTimers.forEach(clearTimeout); enterTimers = []; }
      function fireEnter() {   // "When slide opens" actions, grouped by their delay
        clearEnterTimers();
        clearWidgetTimers();
        const slide = getCurrentSlide();
        if (isEditMode || !slide) return;
        slide.elements.forEach(el => {
          const delays = new Set((el.actions || []).filter(a => a.on === 'enter').map(a => Number(a.delay) || 0));
          delays.forEach(d => enterTimers.push(setTimeout(() => { if (!isEditMode) runActions(el, 'enter', d); }, d * 1000)));
        });
      }

      // Safe arithmetic evaluator (no eval/Function) for Slider/Calculator formulas

      // Update {{vars}} and showIf visibility in-place without tearing down active sliders
      function syncLiveBindings() {
        const slide = getCurrentSlide();
        if (!slide) return;
        slide.elements.forEach(el => {
          const node = getRenderedElementNode(el.id);
          if (!node) return;
          if (!isEditMode) {
            node.style.display = isShownNow(el) ? '' : 'none';
          }
          const inlineText = node.querySelector('[data-inline-text]');
          if (inlineText && el.data) {
            if (el.data.html && el.data.html.includes('{{')) {
              inlineText.innerHTML = displayRichHtml(el.data.html);
            } else if (typeof el.data.text === 'string' && el.data.text.includes('{{')) {
              inlineText.textContent = displayText(el.data.text);
            }
          }
          const syncComponent = getComponentDefinition(el.type)?.syncBindings;
          if (syncComponent) {
            try { syncComponent(el, node, { deck, slide, vars: iRuntime.vars, editMode: isEditMode }); }
            catch (error) { console.warn(`Live binding sync failed for component "${el.type}".`, error); }
          }
        });
        if (!isComponentOnly && typeof syncVarsPanelLiveValues === 'function') syncVarsPanelLiveValues();
      }

      // Compress uploaded images so decks remain lightweight inside localStorage/JSON
      function compressImageFile(file, maxDim = 1280, quality = 0.85) {
        return new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onerror = () => reject(new Error('Could not read file'));
          reader.onload = () => {
            const rawUrl = String(reader.result || '');
            if (file.type === 'image/svg+xml') {
              reject(new Error('SVG uploads are blocked for safety. Use PNG, JPEG, GIF, or WebP.'));
              return;
            }
            if (file.type === 'image/gif' || rawUrl.length < 180000) {
              resolve(rawUrl);
              return;
            }
            const img = new Image();
            img.onerror = () => resolve(rawUrl);
            img.onload = () => {
              const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
              const w = Math.max(1, Math.round(img.width * scale));
              const h = Math.max(1, Math.round(img.height * scale));
              const canvas = document.createElement('canvas');
              canvas.width = w; canvas.height = h;
              const ctx = canvas.getContext('2d');
              ctx.drawImage(img, 0, 0, w, h);
              const outType = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/webp';
              const compressed = canvas.toDataURL(outType, quality);
              resolve(compressed.length < rawUrl.length ? compressed : rawUrl);
            };
            img.src = rawUrl;
          };
          reader.readAsDataURL(file);
        });
      }


      function runActions(el, trigger = 'click', delay = 0, opts = {}) {
        const matching = (el.actions || []).filter(a => (a.on || 'click') === trigger && (trigger !== 'enter' || (Number(a.delay) || 0) === delay));
        if (!matching.length) return;
        let jump = null, stepNext = false; const anims = [];
        matching.forEach(a => {
          if (a.if && !cond(a.if)) return;
          const tgt = (!a.target || a.target === 'self') ? el : findEl(a.target);
          switch (a.type) {
            case 'goto': case 'next': case 'prev': if (!jump) jump = a; break;
            case 'step-next': stepNext = true; break;
            case 'show': if (tgt) iRuntime.shown[tgt.id] = true; break;
            case 'hide': if (tgt) iRuntime.shown[tgt.id] = false; break;
            case 'toggle': if (tgt) iRuntime.shown[tgt.id] = !isShownNow(tgt); break;
            case 'setvar': if (a.name) iRuntime.vars[a.name] = a.value ?? ''; break;
            case 'addvar': if (a.name) iRuntime.vars[a.name] = (Number(iRuntime.vars[a.name]) || 0) + (Number(a.value) || 0); break;
            case 'anim': if (tgt) anims.push([tgt.id, a.anim || 'pulse']); break;
          }
        });
        if (jump) {   // slide changes run last so the other actions in the list still apply
          if (isComponentOnly) {
            showComponentToast('Slide navigation requires the full presentation.');
            return;
          }
          if (jump.type === 'next') goToSlideIndex(getSlideIndex() + 1);
          else if (jump.type === 'prev') goToSlideIndex(getSlideIndex() - 1);
          else if (deck.slides.some(sl => sl.id === jump.target)) goToSlideById(jump.target);
          return;
        }
        if (stepNext && !isComponentOnly) stepForward();
        if (opts.preserveDom || (!isEditMode && !stepNext)) syncLiveBindings();   // keep iframes, animations and scroll state
        else renderArtboard();
        anims.forEach(([id, kind]) => {
          const n = getRenderedElementNode(id);
          if (!n) return;
          n.classList.add('an-' + kind);
          n.addEventListener('animationend', () => n.classList.remove('an-' + kind), { once: true });
        });
      }

      // Clean JSON Undo / Redo Stacks
      const MAX_HISTORY = 40;
      let _historyPushCount = 0;
      let undoStack = [];
      let redoStack = [];
      let toastTimer = null;
      let saveTimer = null;
      let saveFailed = false;
      let lastSaveAt = 0;
      let lastBackupAt = 0;
      let editsSinceBackup = 0;
      let backupNudged = false;
      const BACKUP_KEY = 'kinetic-deck-last-backup';
      if (!isComponentOnly) {
        try { lastBackupAt = Number(localStorage.getItem(BACKUP_KEY)) || 0; } catch (_) {}
      }

      // DOM elements
      const artboardWrapper = document.getElementById('artboard-wrapper');
      const artboardScaleBox = document.getElementById('artboard-scale-box');
      const artboard = document.getElementById('artboard');
      const artboardElements = document.getElementById('artboard-elements');
      const renderedElementNodes = new Map();
      function getRenderedElementNode(id) { return renderedElementNodes.get(id) || null; }
      const snapGuidesLayer = document.getElementById('snap-guides-layer');
      const marqueeBox = document.getElementById('marquee-box');
      const hudMeasure = document.getElementById('hud-measure');
      const selOverlay = document.getElementById('selection-overlay');
      const selPill = document.getElementById('sel-pill');
      const selRotHandle = document.getElementById('sel-rot-handle');

      const progressBar = document.getElementById('progress-bar');
      const slideCounter = document.getElementById('slide-counter');
      const fvCounter = document.getElementById('fv-counter');
      const deckTitleInput = document.getElementById('deck-title-input');
      const btnUndo = document.getElementById('btn-undo');
      const btnRedo = document.getElementById('btn-redo');
      const modeLabel = document.getElementById('mode-label');
      const modeDot = document.getElementById('mode-dot');
      const studioToast = document.getElementById('studio-toast');
      const studioToastText = document.getElementById('studio-toast-text');

      const ctxSlideControls = document.getElementById('ctx-slide-controls');
      const ctxElControls = document.getElementById('ctx-el-controls');
      const ctxSlideTitle = document.getElementById('ctx-slide-title');
      const ctxSlideBg = document.getElementById('ctx-slide-bg');
      const ctxElBadge = document.getElementById('ctx-el-badge');
      const ctxTypoGroup = document.getElementById('ctx-typo-group');
      const ctxFont = document.getElementById('ctx-font');
      const ctxFsInput = document.getElementById('ctx-fs-input');
      const ctxBold = document.getElementById('ctx-bold');
      const ctxItalic = document.getElementById('ctx-italic');
      const ctxUnderline = document.getElementById('ctx-underline');
      const ctxUl = document.getElementById('ctx-ul');
      const ctxOl = document.getElementById('ctx-ol');
      const ctxHl = document.getElementById('ctx-hl');
      const ctxSup = document.getElementById('ctx-sup');
      const ctxSub = document.getElementById('ctx-sub');
      const ctxLink = document.getElementById('ctx-link');
      const ctxTxtColor = document.getElementById('ctx-txt-color');
      const ctxBgColor = document.getElementById('ctx-bg-color');
      const ctxBrdColor = document.getElementById('ctx-brd-color');
      const ctxBrdW = document.getElementById('ctx-brd-w');
      const ctxRadius = document.getElementById('ctx-radius');
      const ctxRadiusNum = document.getElementById('ctx-radius-num');
      const ctxArrowControls = document.getElementById('ctx-arrow-controls');
      const ctxArrowColor = document.getElementById('ctx-arrow-color');
      const ctxArrowHeadStart = document.getElementById('ctx-arrow-head-start');
      const ctxArrowHeadEnd = document.getElementById('ctx-arrow-head-end');
      const ctxArrowHeadSize = document.getElementById('ctx-arrow-head-size');
      const ctxArrowHeadSizeNum = document.getElementById('ctx-arrow-head-size-num');
      const ctxArrowLineStyle = document.getElementById('ctx-arrow-line-style');
      const ctxArrowPathStyle = document.getElementById('ctx-arrow-path-style');
      const ctxArrowBendControls = document.getElementById('ctx-arrow-bend-controls');
      const ctxArrowBend = document.getElementById('ctx-arrow-bend');
      const ctxArrowBendNum = document.getElementById('ctx-arrow-bend-num');
      const ctxCornerControls = document.getElementById('ctx-corner-controls');
      const ctxOpacity = document.getElementById('ctx-opacity');
      const ctxShadow = document.getElementById('ctx-shadow');
      const ctxCustomizeBtn = document.getElementById('ctx-customize-btn');

      const rightInspector = document.getElementById('right-inspector');
      const blockInspTitle = document.getElementById('block-insp-title');
      const blockInspBody = document.getElementById('block-insp-body');
      const filmstripList = document.getElementById('filmstrip-list');
      const layersList = document.getElementById('layers-list');
      const speakerDrawer = document.getElementById('speaker-drawer');
      const speakerTextarea = document.getElementById('speaker-textarea');

      /* ----------------------------------------------------------------------
         4. STATE HELPERS, UNDO/REDO & AUTOSAVE
         ---------------------------------------------------------------------- */
      /* ----------------------------------------------------------------------
         DECK VALIDATION / REPAIR (used by Import and by loading the autosave)
         ---------------------------------------------------------------------- */
      const BASIC_TYPES = new Set(BASIC_COMPONENT_TYPES);
      const HEX6 = /^#[0-9a-f]{6}$/i;

      /**
       * Returns a safe, fully-populated deck, or null if the input is not usable.
       * report.dropped counts elements that were skipped (unknown type / not an object).
       */
      // Import limits: stop hostile or accidental giant decks from freezing/crashing the tab (render cost is ~1.3 ms/element).
      const IMPORT_LIMITS = Object.freeze({ bytes: 40 * 1024 * 1024, slides: 500, elementsPerSlide: 2000 });

      function normalizeDeck(raw, report = {}) {
        report.dropped = 0;
        report.truncatedSlides = 0;
        if (!raw || typeof raw !== 'object' || !Array.isArray(raw.slides) || !raw.slides.length) return null;

        const num = (v, fb) => (v !== null && v !== '' && v !== undefined && Number.isFinite(Number(v)) ? Number(v) : fb);

        const baseTheme = createStarterDeck().theme;
        const rawTheme = (raw.theme && typeof raw.theme === 'object') ? raw.theme : {};
        const theme = themeHelpers.resolveThemeConfig(rawTheme, baseTheme);

        const slideIds = new Set();
        const elIds = new Set();
        const slides = [];

        report.truncatedSlides = Math.max(0, raw.slides.length - IMPORT_LIMITS.slides);
        raw.slides.slice(0, IMPORT_LIMITS.slides).forEach((sl, i) => {
          if (!sl || typeof sl !== 'object') return;
          const id = (typeof sl.id === 'string' && sl.id && !slideIds.has(sl.id)) ? sl.id : uid('s');
          slideIds.add(id);

          const elements = [];
          const rawEls = Array.isArray(sl.elements) ? sl.elements : [];
          if (rawEls.length > IMPORT_LIMITS.elementsPerSlide) report.dropped += rawEls.length - IMPORT_LIMITS.elementsPerSlide;
          rawEls.slice(0, IMPORT_LIMITS.elementsPerSlide).forEach(e => {
            if (!e || typeof e !== 'object') { report.dropped += 1; return; }
            let type = e.type;
            let given = (e.data && typeof e.data === 'object' && !Array.isArray(e.data)) ? { ...e.data } : {};

            // Upgrade legacy v5 blocks cleanly where appropriate
            if (type === 'flow-map') {
              type = 'timeline-stepper';
              given = {
                layout: 'flow',
                title: 'Sequence',
                playLabel: given.playBtn || 'AUTO-PLAY',
                banner: given.banner || '',
                steps: (Array.isArray(given.steps) ? given.steps : [])
                  .filter(st => st && typeof st === 'object' && !Array.isArray(st))
                  .map((st, idx) => ({
                    badge: `STEP 0${idx + 1}`,
                    title: st.title || 'Step',
                    sub: st.sub || '',
                    detail: st.caption || ''
                  }))
              };
            } else if (type === 'diff-slider' && (given.leftCode !== undefined || given.rightCode !== undefined)) {
              given.leftBody = given.leftBody ?? given.leftCode ?? '';
              given.rightBody = given.rightBody ?? given.rightCode ?? '';
            } else if (type === 'flip-card' && Array.isArray(given.steps) && !given.points) {
              given.frontTitle = given.frontTitle || given.frontBtn || 'Concept';
              given.frontPrompt = given.frontPrompt || given.frontHint || '';
              given.backAnswer = given.backAnswer || given.backTag || '';
              given.points = given.steps
                .filter(st => st && typeof st === 'object' && !Array.isArray(st))
                .map(st => ({ title: st.title || '', desc: st.desc || '' }));
            }

            if (!getComponentDefinition(type)) {
              report.dropped += 1;
              return;
            }
            const eid = (typeof e.id === 'string' && e.id && !elIds.has(e.id)) ? e.id : uid('el');
            elIds.add(eid);

            let data;
            try {
              data = normalizeComponentData(type, given, { element: e, slide: sl, import: true });
            } catch (err) {
              report.dropped += 1;
              return;
            }
            if (type !== 'arrow' && data && typeof data === 'object' && 'pts' in data) {
              delete data.pts;
            }

            elements.push({
              ...e,
              type,
              componentVersion: getComponentDefinition(type)?.version || 1,
              id: eid,
              x: num(e.x, 0),
              y: num(e.y, 0),
              w: Math.max(8, num(e.w, 200)),
              h: Math.max(8, num(e.h, 100)),
              rot: num(e.rot, 0),
              z: num(e.z, 1),
              locked: !!e.locked,
              groupId: (typeof e.groupId === 'string' && e.groupId) ? e.groupId : '',
              startHidden: !!e.startHidden,
              step: Math.max(0, Math.round(num(e.step, 0))),
              stepAnim: ['fade-up', 'pop', 'none'].includes(e.stepAnim) ? e.stepAnim : 'fade-up',
              actions: Array.isArray(e.actions) ? e.actions.filter(a => a && typeof a === 'object' && typeof a.type === 'string').slice(0, 20) : [],
              style: (e.style && typeof e.style === 'object') ? { ...e.style } : {},
              data
            });
          });

          slides.push({
            ...sl,
            id,
            title: typeof sl.title === 'string' ? sl.title : `Slide ${String(i + 1).padStart(2, '0')}`,
            bg: typeof sl.bg === 'string' ? sl.bg : '',
            script: typeof sl.script === 'string' ? sl.script : '',
            elements
          });
        });

        if (!slides.length) return null;

        const current = slides.some(sl => sl.id === raw.currentSlideId) ? raw.currentSlideId : slides[0].id;
        const vars = {};
        if (raw.vars && typeof raw.vars === 'object' && !Array.isArray(raw.vars)) {
          Object.entries(raw.vars).forEach(([k, v]) => {
            const name = cleanName(k);
            if (name && (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean')) vars[name] = v;
          });
        }
        const declarativeComponents = Array.isArray(raw.declarativeComponents)
          ? raw.declarativeComponents
            .slice(0, 100)
            .map(rec => {
              const res = declarativeHelpers?.validateDeclarativeRecord?.(rec);
              return res?.ok ? res.value : null;
            })
            .filter(Boolean)
          : [];
        return {
          ...raw,
          v: 3,
          title: typeof raw.title === 'string' && raw.title ? raw.title : 'Untitled Interactive Deck',
          currentSlideId: current,
          theme,
          vars,
          declarativeComponents,
          mediaLibrary: Array.isArray(raw.mediaLibrary) ? raw.mediaLibrary.filter(a => a && typeof a.id === 'string' && typeof a.src === 'string' && safeImgSrcOrStarter(a.src)).map(a => ({ id: a.id, name: String(a.name || 'Image').slice(0, 160), src: safeImgSrcOrStarter(a.src), type: 'image', addedAt: Number(a.addedAt) || 0 })) : [],
          slides
        };
      }

      function getSlideIndex() {
        const idx = deck.slides.findIndex(s => s.id === deck.currentSlideId);
        return idx >= 0 ? idx : 0;
      }

      function getCurrentSlide() {
        const idx = getSlideIndex();
        if (!deck.slides[idx]) return null;
        deck.currentSlideId = deck.slides[idx].id;
        return deck.slides[idx];
      }

      function getSelectedElements() {
        const slide = getCurrentSlide();
        if (!slide || !selectedIds.size) return [];
        return slide.elements.filter(el => selectedIds.has(el.id));
      }

      function setSelection(ids, primary = null) {
        const slide = getCurrentSlide();
        const valid = new Set((slide?.elements || []).map(x => x.id));
        const next = new Set();
        (ids || []).forEach(id => { if (valid.has(id)) next.add(id); });
        selectedIds = next;
        selectedId = (primary && next.has(primary)) ? primary : (next.values().next().value || null);
        if (testingId && !next.has(testingId)) testingId = null;
        if (next.size !== 1) rightInspector.classList.add('hidden');
      }

      function getSelectedElement() {
        const slide = getCurrentSlide();
        if (!slide || !selectedId) return null;
        return slide.elements.find(el => el.id === selectedId) || null;
      }

      function showToast(msg, ms = 1450) {
        studioToastText.textContent = msg;
        studioToast.classList.remove('toast-hidden');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => studioToast.classList.add('toast-hidden'), ms);
      }

      // IndexedDB storage for image-heavy decks (with localStorage fallback)
      const IDB_NAME = 'kinetic-deck-studio-db';
      const IDB_STORE = 'decks';
      let storageBackend = 'Local';
      let idbConnectionPromise = null;
      function idbOpen() {
        if (typeof indexedDB === 'undefined') return Promise.reject(new Error('No IndexedDB'));
        if (idbConnectionPromise) return idbConnectionPromise;
        idbConnectionPromise = new Promise((resolve, reject) => {
          const req = indexedDB.open(IDB_NAME, 1);
          req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
          };
          req.onsuccess = () => {
            const db = req.result;
            db.onversionchange = () => {
              db.close();
              idbConnectionPromise = null;
            };
            resolve(db);
          };
          req.onerror = () => {
            idbConnectionPromise = null;
            reject(req.error || new Error('IDB open failed'));
          };
        });
        return idbConnectionPromise;
      }
      async function idbGet(key) {
        const db = await idbOpen();
        return new Promise((resolve, reject) => {
          let tx;
          try { tx = db.transaction(IDB_STORE, 'readonly'); }
          catch (err) { reject(err); return; }
          const req = tx.objectStore(IDB_STORE).get(key);
          req.onsuccess = () => resolve(req.result ?? null);
          req.onerror = () => reject(req.error || new Error('IDB read failed'));
          tx.onabort = () => reject(tx.error || new Error('IDB read aborted'));
        });
      }
      async function idbSet(key, val) {
        const db = await idbOpen();
        return new Promise((resolve, reject) => {
          let tx;
          try { tx = db.transaction(IDB_STORE, 'readwrite'); }
          catch (err) { reject(err); return; }
          const req = tx.objectStore(IDB_STORE).put(val, key);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error || req.error || new Error('IDB write failed'));
          tx.onabort = () => reject(tx.error || new Error('IDB write aborted'));
        });
      }
      async function idbDel(key) {
        const db = await idbOpen();
        return new Promise((resolve, reject) => {
          let tx;
          try { tx = db.transaction(IDB_STORE, 'readwrite'); }
          catch (err) { reject(err); return; }
          const req = tx.objectStore(IDB_STORE).delete(key);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error || req.error || new Error('IDB delete failed'));
          tx.onabort = () => reject(tx.error || new Error('IDB delete aborted'));
        });
      }

      /* Multi-deck local library keys & helpers (local-first: IndexedDB + localStorage fallback) */
      const DECK_INDEX_KEY = SAVE_KEY + ':library-index';
      const DECK_ITEM_PREFIX = SAVE_KEY + ':deck:';
      const ACTIVE_DECK_KEY = SAVE_KEY + ':active-deck-id';
      let activeDeckId = null;
      let deckLibrary = [];
      let deckLibraryModal = null;
      let deckLibrarySearch = '';
      let renamingDeckId = null;

      async function storageReadStr(key) {
        let val = null;
        try { val = await idbGet(key); } catch (_) {}
        let lsVal = null;
        try { lsVal = localStorage.getItem(key); } catch (_) {}
        if (lsVal && !val) return lsVal;
        if (lsVal && val) {
          try {
            const sA = Number(JSON.parse(lsVal)?.savedAt) || 0;
            const sB = Number(JSON.parse(val)?.savedAt) || 0;
            if (sA > sB) return lsVal;
          } catch (_) {}
        }
        return val;
      }
      async function storageWriteStr(key, str) {
        let idbOk = false;
        try { await idbSet(key, str); idbOk = true; } catch (_) {}
        let lsOk = false;
        if (!idbOk || str.length < 1200000) {
          try { localStorage.setItem(key, str); lsOk = true; } catch (_) {}
        }
        return { idbOk, lsOk };
      }
      async function storageDelKey(key) {
        try { await idbDel(key); } catch (_) {}
        try { localStorage.removeItem(key); } catch (_) {}
      }
      async function saveDeckIndex() {
        const json = JSON.stringify({ savedAt: Date.now(), decks: deckLibrary });
        await storageWriteStr(DECK_INDEX_KEY, json);
        if (activeDeckId) {
          try { localStorage.setItem(ACTIVE_DECK_KEY, activeDeckId); } catch (_) {}
        }
      }
      function syncActiveDeckMeta(ts = Date.now()) {
        if (!activeDeckId || !deck) return;
        const title = String(deck.title || 'Untitled Deck').trim() || 'Untitled Deck';
        const slideCount = Array.isArray(deck.slides) ? deck.slides.length : 0;
        const existing = deckLibrary.find(d => d.id === activeDeckId);
        if (existing) {
          existing.title = title;
          existing.slideCount = slideCount;
          existing.updatedAt = ts;
        } else {
          deckLibrary.unshift({ id: activeDeckId, title, slideCount, updatedAt: ts });
        }
      }
      async function loadDeckLibrary() {
        try {
          const raw = await storageReadStr(DECK_INDEX_KEY);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed?.decks)) {
              deckLibrary = parsed.decks.filter(d => d && typeof d.id === 'string');
            }
          }
        } catch (_) {}
        try {
          const storedActive = localStorage.getItem(ACTIVE_DECK_KEY);
          if (storedActive && deckLibrary.some(d => d.id === storedActive)) activeDeckId = storedActive;
        } catch (_) {}
        if (!activeDeckId) {
          if (deckLibrary.length) {
            activeDeckId = deckLibrary[0].id;
          } else {
            activeDeckId = uid('deck');
            syncActiveDeckMeta(Date.now());
            await storageWriteStr(DECK_ITEM_PREFIX + activeDeckId, serializeDeck());
            await saveDeckIndex();
          }
        } else {
          syncActiveDeckMeta(deckLibrary.find(d => d.id === activeDeckId)?.updatedAt || Date.now());
        }
      }
      function buildBlankDeck(title = 'Untitled Interactive Deck', theme = null) {
        const firstId = uid('s');
        return {
          v: 2,
          title,
          currentSlideId: firstId,
          theme: theme ? deepClone(theme) : deepClone(createStarterDeck().theme),
          slides: [{ id: firstId, title: 'Slide 01', bg: '', script: '', elements: [] }]
        };
      }
      async function activateDeckModel(targetId, nextDeck, { toast = '', persist = true } = {}) {
        activeDeckId = targetId;
        deck = nextDeck;
        undoStack = [];
        redoStack = [];
        setSelection([], null);
        resetInteractionRuntime();
        invalidateFilmstripThumbs();
        layersDirty = true;
        applyThemeToDOM();
        renderAll();
        fitArtboard();
        updateHistoryUI();
        if (persist) {
          const now = Date.now();
          syncActiveDeckMeta(now);
          const json = serializeDeck();
          await saveToLocalStorage(json);
          await saveDeckIndex();
        }
        refreshSaveStatus();
        if (toast) showToast(toast);
      }
      async function switchToDeck(id) {
        if (!id || id === activeDeckId) { closeDeckLibrary(); return; }
        await saveToLocalStorage();
        let nextDeck = null;
        try {
          const raw = await storageReadStr(DECK_ITEM_PREFIX + id);
          if (raw) nextDeck = normalizeDeck(JSON.parse(raw));
        } catch (_) {}
        if (!nextDeck) {
          showToast('COULD NOT OPEN SAVED DECK', 4000);
          return;
        }
        renamingDeckId = null;
        await activateDeckModel(id, nextDeck, { toast: `OPENED: ${nextDeck.title || 'Untitled Deck'}` });
        closeDeckLibrary();
      }
      async function createNewDeckInLibrary(kind = 'blank') {
        await saveToLocalStorage();
        const id = uid('deck');
        const nextDeck = kind === 'starter'
          ? createStarterDeck()
          : buildBlankDeck(`Untitled Deck ${deckLibrary.length + 1}`, deck?.theme);
        deckLibrary.unshift({
          id,
          title: nextDeck.title || 'Untitled Deck',
          slideCount: nextDeck.slides.length,
          updatedAt: Date.now()
        });
        renamingDeckId = null;
        await activateDeckModel(id, nextDeck, { toast: kind === 'starter' ? 'NEW STARTER DEMO CREATED' : 'NEW BLANK DECK CREATED' });
        closeDeckLibrary();
      }
      async function duplicateDeckInLibrary(id) {
        const entry = deckLibrary.find(d => d.id === id);
        if (!entry) return;
        let raw = null;
        if (id === activeDeckId) {
          raw = serializeDeck();
        } else {
          raw = await storageReadStr(DECK_ITEM_PREFIX + id);
        }
        let cloned = null;
        try { cloned = raw ? normalizeDeck(JSON.parse(raw)) : null; } catch (_) {}
        if (!cloned) { showToast('COULD NOT DUPLICATE DECK', 4000); return; }
        const newId = uid('deck');
        cloned.title = `${cloned.title || entry.title || 'Untitled Deck'} Copy`;
        const now = Date.now();
        const json = JSON.stringify({ ...cloned, savedAt: now });
        await storageWriteStr(DECK_ITEM_PREFIX + newId, json);
        deckLibrary.unshift({ id: newId, title: cloned.title, slideCount: cloned.slides.length, updatedAt: now });
        await saveDeckIndex();
        renderDeckLibrary();
        showToast('DECK DUPLICATED');
      }
      async function commitDeckRename(id, nextTitleRaw) {
        const nextTitle = String(nextTitleRaw || '').trim();
        const entry = deckLibrary.find(d => d.id === id);
        renamingDeckId = null;
        if (!entry || !nextTitle || nextTitle === entry.title) { renderDeckLibrary(); return; }
        entry.title = nextTitle;
        entry.updatedAt = Date.now();
        if (id === activeDeckId) {
          deck.title = nextTitle;
          deckTitleInput.value = nextTitle;
          await saveToLocalStorage();
        } else {
          try {
            const raw = await storageReadStr(DECK_ITEM_PREFIX + id);
            if (raw) {
              const parsed = JSON.parse(raw);
              parsed.title = nextTitle;
              parsed.savedAt = entry.updatedAt;
              await storageWriteStr(DECK_ITEM_PREFIX + id, JSON.stringify(parsed));
            }
          } catch (_) {}
        }
        await saveDeckIndex();
        renderDeckLibrary();
        showToast('DECK RENAMED');
      }
      function requestDeleteDeck(id) {
        const entry = deckLibrary.find(d => d.id === id);
        if (!entry) return;
        const msg = deckLibrary.length <= 1
          ? `Delete "${entry.title}"? A fresh blank deck will be created in its place.`
          : `Permanently delete "${entry.title}" from this browser?`;
        openConfirm('Delete Saved Deck?', msg, async () => {
          deckLibrary = deckLibrary.filter(d => d.id !== id);
          await storageDelKey(DECK_ITEM_PREFIX + id);
          if (id === activeDeckId) {
            if (deckLibrary.length) {
              const nextEntry = deckLibrary[0];
              let nextDeck = null;
              try {
                const raw = await storageReadStr(DECK_ITEM_PREFIX + nextEntry.id);
                if (raw) nextDeck = normalizeDeck(JSON.parse(raw));
              } catch (_) {}
              if (!nextDeck) nextDeck = buildBlankDeck();
              await activateDeckModel(nextEntry.id, nextDeck, { toast: 'DECK DELETED' });
            } else {
              const freshId = uid('deck');
              const freshDeck = buildBlankDeck('Untitled Interactive Deck');
              await activateDeckModel(freshId, freshDeck, { toast: 'DECK DELETED · FRESH DECK READY' });
            }
          } else {
            await saveDeckIndex();
            showToast('DECK DELETED');
          }
          renderDeckLibrary();
        });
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
        const modal = ensureDeckLibraryModal();
        const grid = modal.querySelector('#deck-library-grid');
        const countEl = modal.querySelector('#deck-library-count');
        const q = deckLibrarySearch.trim().toLowerCase();
        const sorted = [...deckLibrary].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
        const filtered = q ? sorted.filter(d => String(d.title || '').toLowerCase().includes(q)) : sorted;
        countEl.textContent = `${deckLibrary.length} local deck${deckLibrary.length === 1 ? '' : 's'}`;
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
          const isActive = entry.id === activeDeckId;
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
            __lc.setTimeout(() => { input.focus(); input.select(); }, 0);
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
        if (isPlayerOnly) return;
        fileDropdown?.classList.add('hidden');
        syncActiveDeckMeta(lastSaveAt || Date.now());
        deckLibrarySearch = '';
        renamingDeckId = null;
        const modal = ensureDeckLibraryModal();
        const searchEl = modal.querySelector('#deck-library-search');
        if (searchEl) searchEl.value = '';
        renderDeckLibrary();
        modal.classList.add('open');
        __lc.setTimeout(() => { modal.querySelector('[data-decks-close]')?.focus(); }, 0);
      }
      function closeDeckLibrary() {
        renamingDeckId = null;
        deckLibraryModal?.classList.remove('open');
      }
      document.getElementById('btn-deck-library')?.addEventListener('click', openDeckLibrary);
      document.getElementById('file-deck-library')?.addEventListener('click', openDeckLibrary);

      function scheduleSave() {
        if (isPlayerOnly) return;
        clearTimeout(saveTimer);
        saveTimer = setTimeout(saveToLocalStorage, 350);
      }

      const fmtClock = (ts) => new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const fmtStamp = (ts) => new Date(ts).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

      function refreshSaveStatus() {
        const el = document.getElementById('file-saved-at');
        const warn = document.getElementById('file-save-warn');
        if (warn) warn.classList.toggle('hidden', !saveFailed);
        if (typeof window.__kdsSyncHeaderSaveStatus === 'function') window.__kdsSyncHeaderSaveStatus();
        if (!el) return;
        if (saveFailed) {
          el.textContent = 'AUTOSAVE FAILED. Export a backup now.';
          el.style.color = '#D92626';
          return;
        }
        el.style.color = '';
        const saved = lastSaveAt ? `Saved ${fmtClock(lastSaveAt)} (${storageBackend}).` : 'Ready.';
        const backup = lastBackupAt ? `Last backup: ${fmtStamp(lastBackupAt)}.` : 'No backup exported yet.';
        el.textContent = `${saved} ${backup}`;
      }

      function serializeDeckModel() {
        return {
          ...deck,
          slides: (deck.slides || []).map(slide => ({
            ...slide,
            elements: (slide.elements || []).map(element => {
              const definition = getComponentDefinition(element.type);
              if (!definition?.serialize) return element;
              try {
                const serialized = definition.serialize(element, { deck, slide, type: element.type });
                if (!serialized || typeof serialized !== 'object' || Array.isArray(serialized)) return element;
                return {
                  ...element, ...serialized,
                  id: serialized.id || element.id,
                  type: serialized.type || element.type,
                  componentVersion: definition.version
                };
              } catch (error) {
                console.warn(`Serialization hook failed for component "${element.type}"; preserving its original data.`, error);
                return element;
              }
            })
          }))
        };
      }
      function serializeDeck() { return JSON.stringify({ ...serializeDeckModel(), savedAt: Date.now() }); }
      let saveInFlight = false, saveAgain = false;
      async function saveToLocalStorage(preSerializedJson = null) {
        if (isPlayerOnly) return;
        if (saveInFlight) { saveAgain = true; return; }   // never let two writes race and land out of order
        saveInFlight = true;
        try { await saveToLocalStorageNow(preSerializedJson); }
        finally {
          saveInFlight = false;
          if (saveAgain) { saveAgain = false; saveToLocalStorage(); }
        }
      }
      async function saveToLocalStorageNow(preSerializedJson = null) {
        clearTimeout(saveTimer);
        saveTimer = null;
        const json = typeof preSerializedJson === 'string' ? preSerializedJson : serializeDeck();
        let idbOk = false;
        try {
          await idbSet(SAVE_KEY, json); try { window.__deckBC?.postMessage(1); } catch (_) {}
          idbOk = true;
          storageBackend = 'IndexedDB';
        } catch (_) {}
        let lsOk = false;
        if (!idbOk || json.length < 1200000) {
          try {
            localStorage.setItem(SAVE_KEY, json);
            lsOk = true;
            if (!idbOk) storageBackend = 'Local';
          } catch (_) {}
        }
        if (idbOk || lsOk) {
          const recovered = saveFailed;
          saveFailed = false;
          lastSaveAt = Date.now();
          if (activeDeckId) {
            syncActiveDeckMeta(lastSaveAt);
            try { await storageWriteStr(DECK_ITEM_PREFIX + activeDeckId, json); await saveDeckIndex(); } catch (_) {}
          }
          refreshSaveStatus();
          if (recovered) showToast('AUTOSAVE WORKING AGAIN');
        } else {
          const firstFailure = !saveFailed;
          saveFailed = true;
          refreshSaveStatus();
          if (firstFailure) showToast('AUTOSAVE FAILED. FILE > SAVE EDITABLE (.JSON) TO KEEP YOUR WORK', 6000);
        }
      }

      // Write any pending change right away when the tab is hidden or closed.
      function flushPendingSave() {
        // A timer may already have fired while its IndexedDB write is still in flight.
        // In that state saveTimer is null, but the latest deck still needs a synchronous backup.
        if ((!saveTimer && !saveInFlight) || isPlayerOnly) return;
        const json = serializeDeck();
        try { localStorage.setItem(SAVE_KEY, json); } catch (_) {}
        // Reuse the single serialized snapshot instead of calling serializeDeck() twice.
        saveToLocalStorage(json);
      }
      if (!isComponentOnly) {
        __lc.on(window, 'pagehide', flushPendingSave);
        __lc.on(document, 'visibilitychange', () => {
          if (document.visibilityState === 'hidden') flushPendingSave();
        });
      }

      function markBackupDone() {
        lastBackupAt = Date.now();
        editsSinceBackup = 0;
        try { localStorage.setItem(BACKUP_KEY, String(lastBackupAt)); } catch (_) {}
        refreshSaveStatus();
      }

      function updateHistoryUI() {
        btnUndo.disabled = undoStack.length === 0;
        btnRedo.disabled = redoStack.length === 0;
      }

      /**
       * Capture current deck JSON before a mutation so Undo restores cleanly.
       */
      // Undo/redo keep big embedded images once (by token) instead of cloning them into every history entry.
      const _imgStore = new Map(), _imgIdx = new Map();
      function _packImgs(o) {
        if (o && typeof o === 'object') for (const k in o) {
          const v = o[k];
          if (typeof v === 'string') {
            if (v.length > 2048 && v.startsWith('data:')) {
              let t = _imgIdx.get(v);
              if (!t) { t = '\u0001img' + _imgIdx.size; _imgIdx.set(v, t); _imgStore.set(t, v); }
              o[k] = t;
            }
          } else if (v && typeof v === 'object') _packImgs(v);
        }
        return o;
      }
      function _unpackImgs(o) {
        if (o && typeof o === 'object') for (const k in o) {
          const v = o[k];
          if (typeof v === 'string') { if (v.charCodeAt(0) === 1 && _imgStore.has(v)) o[k] = _imgStore.get(v); }
          else if (v && typeof v === 'object') _unpackImgs(v);
        }
        return o;
      }
      function pruneHistoryImages() {
        if (!_imgStore.size) return;
        const used = new Set();
        const visit = value => {
          if (!value || typeof value !== 'object') return;
          for (const key in value) {
            const item = value[key];
            if (typeof item === 'string' && item.charCodeAt(0) === 1 && _imgStore.has(item)) used.add(item);
            else if (item && typeof item === 'object') visit(item);
          }
        };
        undoStack.forEach(entry => visit(entry.state));
        redoStack.forEach(entry => visit(entry.state));
        for (const [token, dataUrl] of _imgStore) {
          if (used.has(token)) continue;
          _imgStore.delete(token);
          if (_imgIdx.get(dataUrl) === token) _imgIdx.delete(dataUrl);
        }
      }
      // Filmstrip refresh lifecycle: history edits defer; a full render cancels the pending refresh.
      let stripTimer = null;
      function scheduleFilmstripRefresh() {
        clearTimeout(stripTimer);
        stripTimer = setTimeout(renderFilmstrip, 250);
      }
      function cancelFilmstripRefresh() {
        clearTimeout(stripTimer);
        stripTimer = null;
      }
      function recordHistory(label, prevSnapshot = null, extra = null) {
        undoStack.push({ label, state: _packImgs(prevSnapshot || deepClone(deck)), ...(extra && typeof extra === 'object' ? extra : {}) });
        const evicted = undoStack.length > MAX_HISTORY;
        if (evicted) undoStack.shift();
        redoStack = [];
        _historyPushCount += 1;
        if (evicted || _historyPushCount % 5 === 0) pruneHistoryImages();
        updateHistoryUI();
        scheduleSave();
        editsSinceBackup += 1;
        if (editsSinceBackup >= 25 && !backupNudged) {
          backupNudged = true;
          showToast('TIP: FILE > SAVE EDITABLE (.JSON) KEEPS A BACKUP COPY', 4500);
        }
        scheduleFilmstripRefresh();
      }

      function performUndo() {
        if (!undoStack.length) { showToast('NOTHING TO UNDO'); return; }
        const entry = undoStack.pop();
        redoStack.push({ label: entry.label, state: _packImgs(deepClone(deck)), ...(entry.componentChange ? { componentChange: deepClone(entry.componentChange) } : {}) });
        deck = _unpackImgs(entry.state);
        if (entry.componentChange) {
          try { window.KineticComponentManager?.restoreVisualSnapshot(entry.componentChange.type, entry.componentChange.before); }
          catch (error) { console.warn('Could not restore the previous component template:', error); }
        }
        pruneHistoryImages();
        setSelection(Array.from(selectedIds), selectedId);
        updateHistoryUI();
        invalidateFilmstripThumbs();
        applyThemeToDOM();
        renderAll();
        scheduleSave();
        showToast(`UNDO: ${entry.label}`);
      }

      function performRedo() {
        if (!redoStack.length) { showToast('NOTHING TO REDO'); return; }
        const entry = redoStack.pop();
        undoStack.push({ label: entry.label, state: _packImgs(deepClone(deck)), ...(entry.componentChange ? { componentChange: deepClone(entry.componentChange) } : {}) });
        deck = _unpackImgs(entry.state);
        if (entry.componentChange) {
          try { window.KineticComponentManager?.restoreVisualSnapshot(entry.componentChange.type, entry.componentChange.after); }
          catch (error) { console.warn('Could not restore the updated component template:', error); }
        }
        pruneHistoryImages();
        setSelection(Array.from(selectedIds), selectedId);
        updateHistoryUI();
        invalidateFilmstripThumbs();
        applyThemeToDOM();
        renderAll();
        scheduleSave();
        showToast(`REDO: ${entry.label}`);
      }

      // Non-native confirmation modal helper (zero confirm())
      let confirmCallback = null;
      const confirmModal = document.getElementById('confirm-modal');
      function openConfirm(title, msg, onOk) {
        document.getElementById('confirm-modal-title').textContent = title;
        document.getElementById('confirm-modal-msg').textContent = msg;
        confirmCallback = onOk;
        confirmModal.classList.remove('hidden');
      }
      if (!isComponentOnly) {
        document.getElementById('confirm-modal-cancel')?.addEventListener('click', () => {
          confirmModal?.classList.add('hidden');
          confirmCallback = null;
        });
        document.getElementById('confirm-modal-ok')?.addEventListener('click', () => {
          confirmModal?.classList.add('hidden');
          if (confirmCallback) confirmCallback();
          confirmCallback = null;
        });
      }

      /* ----------------------------------------------------------------------
         5. ARTBOARD AUTO-SCALING (EXACT 1280x720 FIT)
         ---------------------------------------------------------------------- */
      // Canvas viewport state is owned by the core fit lifecycle.
      let zoom = 1, panX = 0, panY = 0, spaceDown = false, handOn = false, pan = null;
      function fitArtboard() {
        if (!artboardWrapper || !artboardScaleBox) return;
        const W = artboardWrapper.clientWidth, H = artboardWrapper.clientHeight;
        const topPad = 10;
        const bottomPad = isEditMode ? (W <= 600 ? 96 : 54) : 10;
        const availH = Math.max(120, H - topPad - bottomPad);
        stageScale = Math.max(.1, Math.min((W - 20) / STAGE_W, availH / STAGE_H)) * (isEditMode ? zoom : 1);
        artboardScaleBox.style.transform = `scale(${stageScale})`;
        const centeredLeft = (W - STAGE_W * stageScale) / 2;
        const centeredTop = topPad + (availH - STAGE_H * stageScale) / 2;
        if (isEditMode) {
          const maxPanX = (STAGE_W * stageScale + W) / 2 - 80;
          const maxPanY = (STAGE_H * stageScale + H) / 2 - 80;
          panX = clamp(panX, -maxPanX, maxPanX);
          panY = clamp(panY, -maxPanY, maxPanY);
        }
        artboardScaleBox.style.left = (isEditMode ? centeredLeft + panX : Math.max(10, centeredLeft)) + 'px';
        artboardScaleBox.style.top = (isEditMode ? centeredTop + panY : Math.max(topPad, centeredTop)) + 'px';
        const zoomControls = document.getElementById('zoom-ctl');
        if (zoomControls) {
          zoomControls.style.display = isEditMode ? '' : 'none';
          const fitButton = zoomControls.querySelector('[title^="Fit"]');
          if (fitButton) fitButton.textContent = zoom === 1 ? 'Fit' : Math.round(zoom * 100) + '% of fit';
        }
        if (selectedId && isEditMode) updateSelectionOverlay();
      }
      if (!isComponentOnly) __lc.on(window, 'resize', fitArtboard);

      /* ----------------------------------------------------------------------
         6. GLOBAL THEME ENGINE & CUSTOM PATTERN GENERATOR
         ---------------------------------------------------------------------- */
      const BUILTIN_PATTERNS = ['dots', 'lines', 'cross', 'diag', 'iso', 'checker', 'ruled', 'halo', 'solid'];
      const CUSTOM_PAT_KINDS = ['dots', 'grid', 'stripes', 'cross', 'rings', 'zig', 'hex', 'bricks'];
      const CUSTOM_PATS_KEY = 'kinetic-deck-custom-patterns:v1';




      function ensureThemeLayer(parent, cls) {
        let el = parent.querySelector(`:scope > .${cls}`);
        if (!el) {
          el = document.createElement('div');
          el.className = cls;
          el.setAttribute('aria-hidden', 'true');
          parent.insertBefore(el, parent.firstChild);
        }
        return el;
      }

      /**
       * Single authoritative presentation theme layer renderer shared by
       * #artboard, filmstrip thumbnails, print pages, Theme Studio preview,
       * presentation mode, and standalone HTML exports.
       */
      function applyPresentationThemeLayers(targetEl, rawTheme, opts = {}) {
        if (!targetEl || !rawTheme) return;
        const cfg = themeHelpers.resolveThemeConfig(rawTheme);
        const t = { ...rawTheme, ...cfg };
        const scopeId = String(opts.scopeId || targetEl.id || 'kds').replace(/[^a-zA-Z0-9_-]/g, '');
        const includeLayoutGrid = !!opts.includeLayoutGrid && !isPlayerOnly && !isFullView;
        const prefersReduced = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        const allowMotion = opts.allowMotion !== false && !prefersReduced;
        const motionPaused = !!opts.motionPaused;

        // Clear legacy pattern classes so patterns.ts is the sole authoritative generator.
        BUILTIN_PATTERNS.forEach(p => targetEl.classList.remove(`pattern-${p}`));
        targetEl.classList.remove('pattern-custom');
        targetEl.style.backgroundImage = '';
        targetEl.style.backgroundSize = '';

        // Apply semantic, legacy, typography & geometry CSS vars scoped to this presentation stage.
        const themeVars = themeHelpers.themeToCssVars(cfg);
        Object.entries(themeVars).forEach(([k, val]) => targetEl.style.setProperty(k, val));
        if (themeStudioHelpers?.buildTypographyGeometryCssVars) {
          const tgVars = themeStudioHelpers.buildTypographyGeometryCssVars(t.typography, t.geometry, cfg);
          Object.entries(tgVars).forEach(([k, val]) => {
            if (!t.themeStudio && (k === '--card-radius' || k === '--card-shadow')) return;
            targetEl.style.setProperty(k, val);
          });
        }
        targetEl.dataset.themeDark = themeVars['--theme-is-dark'] || '0';
        targetEl.dataset.themeId = cfg.id || '';
        targetEl.dataset.themeStudio = t.themeStudio ? '1' : '0';
        if (t.geometry) {
          targetEl.dataset.cardStyle = t.geometry.cardStyle || 'bordered';
          targetEl.dataset.buttonStyle = t.geometry.buttonStyle || 'brutal';
          targetEl.dataset.inputStyle = t.geometry.inputStyle || 'bordered';
          targetEl.dataset.dividerStyle = t.geometry.dividerStyle || 'solid';
        } else {
          delete targetEl.dataset.cardStyle;
          delete targetEl.dataset.buttonStyle;
          delete targetEl.dataset.inputStyle;
          delete targetEl.dataset.dividerStyle;
        }

        // Order layers back-to-front behind foreground slide elements (z-index: 0 vs 1).
        const gridEl = ensureThemeLayer(targetEl, 'kds-ts-grid-layer');
        const motionEl = ensureThemeLayer(targetEl, 'kds-ts-motion-layer');
        const decorEl = ensureThemeLayer(targetEl, 'kds-ts-decor-layer');
        const patEl = ensureThemeLayer(targetEl, 'kds-ts-pat-layer');
        const ovEl = ensureThemeLayer(targetEl, 'kds-ts-ov-layer');
        const bgEl = ensureThemeLayer(targetEl, 'kds-ts-bg-layer');

        // 1. Canvas background (solid / gradient / optimized raster image + blur + overlay)
        const slideBg = opts.slideBgOverride ? String(opts.slideBgOverride).trim() : '';
        if (themeStudioHelpers?.buildCanvasBackgroundStyles && (t.canvas || t.themeStudio)) {
          const bs = themeStudioHelpers.buildCanvasBackgroundStyles(t.canvas, cfg);
          targetEl.style.backgroundColor = slideBg || bs.baseColor;
          bgEl.style.backgroundColor = slideBg || bs.baseColor;
          bgEl.style.backgroundImage = bs.baseImage;
          bgEl.style.backgroundSize = bs.baseSize;
          bgEl.style.backgroundPosition = bs.basePosition;
          bgEl.style.backgroundRepeat = bs.baseRepeat;
          bgEl.style.filter = bs.blurPx > 0 ? `blur(${bs.blurPx}px)` : '';
          bgEl.style.transform = bs.blurPx > 0 ? 'scale(1.06)' : '';
          ovEl.style.background = bs.overlayBg;
        } else {
          targetEl.style.backgroundColor = slideBg || cfg.tokens.surface;
          bgEl.style.backgroundColor = '';
          bgEl.style.backgroundImage = '';
          bgEl.style.backgroundSize = '';
          bgEl.style.backgroundPosition = '';
          bgEl.style.backgroundRepeat = '';
          bgEl.style.filter = '';
          bgEl.style.transform = '';
          ovEl.style.background = '';
        }

        // 2. Single authoritative pattern layer (supports all 15 kinds + legacy pattern names)
        const patName = t.pattern || 'dots';
        if (patName === 'custom') {
          targetEl.classList.add('pattern-custom');
          const css = buildCustomPatternCss(t.customPattern);
          patEl.style.backgroundImage = css.backgroundImage;
          patEl.style.backgroundSize = css.backgroundSize;
          patEl.style.backgroundPosition = '';
          patEl.style.backgroundRepeat = css.backgroundImage === 'none' ? '' : 'repeat';
        } else if (patName === 'solid') {
          targetEl.classList.add('pattern-solid');
          patEl.style.backgroundImage = 'none';
          patEl.style.backgroundSize = '';
          patEl.style.backgroundPosition = '';
          patEl.style.backgroundRepeat = '';
        } else if (patName === 'halo') {
          targetEl.classList.add('pattern-halo');
          patEl.style.backgroundImage =
            `radial-gradient(circle at 82% 18%, color-mix(in srgb, ${cfg.tokens.accent} 14%, transparent) 0%, transparent 45%),` +
            `radial-gradient(circle at 18% 84%, color-mix(in srgb, ${cfg.tokens.ink} 8%, transparent) 0%, transparent 48%)`;
          patEl.style.backgroundSize = '100% 100%';
          patEl.style.backgroundPosition = '0 0';
          patEl.style.backgroundRepeat = 'no-repeat';
        } else if (patternHelpers?.legacyPatternToCustomConfig) {
          const legacyCfg = patternHelpers.legacyPatternToCustomConfig(patName, cfg.tokens.ink, cfg.tokens.accent);
          const css = buildCustomPatternCss(legacyCfg);
          patEl.style.backgroundImage = css.backgroundImage;
          patEl.style.backgroundSize = css.backgroundSize;
          patEl.style.backgroundPosition = '';
          patEl.style.backgroundRepeat = css.backgroundImage === 'none' ? '' : 'repeat';
        } else {
          targetEl.classList.add(`pattern-${BUILTIN_PATTERNS.includes(patName) ? patName : 'dots'}`);
          patEl.style.backgroundImage = '';
          patEl.style.backgroundSize = '';
        }

        // 3. Resolution-independent 1280×720 decorative SVG layer (respects global motion/pause/reduced-motion)
        decorEl.dataset.layerMotionAllowed = allowMotion ? '1' : '0';
        decorEl.dataset.motionPaused = motionPaused ? '1' : '0';
        if (themeStudioHelpers?.renderDecorationsSvg && Array.isArray(t.decorations) && t.decorations.length) {
          decorEl.innerHTML = themeStudioHelpers.renderDecorationsSvg(t.decorations, cfg, { scopeId });
        } else {
          decorEl.innerHTML = '';
        }

        // 4. Safe declarative motion layer (reduced-motion & pause aware)
        if (themeStudioHelpers?.buildMotionLayerData && t.motion && t.motion.enabled && t.motion.preset !== 'none') {
          const md = themeStudioHelpers.buildMotionLayerData(t.motion, cfg);
          if (md.active) {
            motionEl.dataset.motionPreviewPreset = md.preset;
            motionEl.dataset.staticPreview = allowMotion ? '0' : '1';
            motionEl.dataset.motionPaused = motionPaused ? '1' : '0';
            Object.entries(md.vars).forEach(([k, v]) => motionEl.style.setProperty(k, v));
            motionEl.innerHTML = md.html;
          } else {
            delete motionEl.dataset.motionPreviewPreset;
            delete motionEl.dataset.staticPreview;
            delete motionEl.dataset.motionPaused;
            motionEl.innerHTML = '';
          }
        } else {
          delete motionEl.dataset.motionPreviewPreset;
          delete motionEl.dataset.staticPreview;
          delete motionEl.dataset.motionPaused;
          motionEl.innerHTML = '';
        }

        // 5. Editor-only Layout Grid overlay (never rendered in present/full-view/player-only/export)
        if (includeLayoutGrid && patternHelpers?.buildLayoutGridCss && t.layoutGrid?.enabled) {
          const lg = patternHelpers.buildLayoutGridCss(t.layoutGrid);
          gridEl.style.backgroundImage = lg.backgroundImage;
          gridEl.style.backgroundSize = lg.backgroundSize;
          gridEl.style.backgroundRepeat = lg.backgroundRepeat || 'repeat';
          gridEl.style.backgroundPosition = '';
          gridEl.classList.remove('hidden');
        } else {
          gridEl.style.backgroundImage = '';
          gridEl.style.backgroundSize = '';
          gridEl.style.backgroundRepeat = '';
          gridEl.style.backgroundPosition = '';
          gridEl.classList.add('hidden');
        }
      }

      function applyArtboardPattern(targetEl, theme) {
        if (!targetEl || !theme) return;
        applyPresentationThemeLayers(targetEl, theme, {
          scopeId: targetEl.id || 'ab',
          includeLayoutGrid: targetEl === artboard && isEditMode && !isFullView && !isPlayerOnly,
          allowMotion: true,
        });
      }

      let themeFx = () => '', markThemeCards = () => {};   // filled in where the theme presets are built
      const cx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
      // Cache parsed CSS colours: the contrast guard asks about the same theme
      // and block colours thousands of times during a large artboard render.
      // Keep the cache bounded so arbitrary user palettes cannot grow it forever.
      const rgbaCache = new Map();
      const rgba = c => {
        const key = typeof c === 'string' ? c : null;
        if (key !== null) {
          const cached = rgbaCache.get(key);
          if (cached) {
            rgbaCache.delete(key); rgbaCache.set(key, cached); // refresh LRU order
            return cached;
          }
        }
        cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1);
        const px = cx.getImageData(0, 0, 1, 1).data;
        const value = [px[0], px[1], px[2], px[3]];
        if (key !== null) {
          rgbaCache.set(key, value);
          if (rgbaCache.size > 512) rgbaCache.delete(rgbaCache.keys().next().value);
        }
        return value;
      };
      const lum = c => [...rgba(c)].slice(0, 3).reduce((n, v, i) => { v /= 255; return n + [.2126, .7152, .0722][i] * (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); }, 0);
      const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); };
      const mix = (a, b, p) => { const x = rgba(a), y = rgba(b); return `rgb(${[0, 1, 2].map(i => Math.round(x[i] * p + y[i] * (1 - p))).join(',')})`; };
      const muted = (fg, bg) => { const m = mix(fg, bg, .78); return ratio(m, bg) >= 4.5 ? m : fg; };

      const BASE = { '#121212': 'black', '#FBF7F0': 'cream', '#FF5500': 'orange', '#EAE3D5': 'border' };
      const LEGACY_VIZ_DEFAULTS = new Set(['#FF5500', '#121212', '#2563EB', '#16A34A', '#B45309', '#7C3AED', '#9333EA']);
      const VIZ_COLOR_MODES = [
        ['auto', 'Auto (Theme)'],
        ['accent', 'Theme Accent'],
        ['ink', 'Theme Ink'],
        ['muted', 'Theme Muted'],
        ['series-1', 'Series 1'],
        ['series-2', 'Series 2'],
        ['series-3', 'Series 3'],
        ['series-4', 'Series 4'],
        ['series-5', 'Series 5'],
        ['series-6', 'Series 6'],
        ['custom', 'Custom'],
      ];
      const toHex6 = (c, fb = '#FF5500') => {
        const s = String(c || '').trim();
        if (/^#[0-9a-f]{6}$/i.test(s)) return s.toUpperCase();
        if (/^#[0-9a-f]{3}$/i.test(s)) return ('#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3]).toUpperCase();
        if (!s) return fb;
        const p = rgba(s);
        return '#' + [p[0], p[1], p[2]].map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase();
      };
      const ensureVizContrast = (color, bg, minRatio = 3.2, fallback = '#FFFFFF') => {
        let cur = toHex6(color, fallback);
        if (ratio(cur, bg) >= minRatio) return cur;
        const target = lum(bg) < 0.25 ? '#FFFFFF' : '#0F172A';
        for (const step of [0.8, 0.65, 0.5, 0.35, 0.2]) {
          const cand = toHex6(mix(cur, target, step), target);
          if (ratio(cand, bg) >= minRatio) return cand;
        }
        return ratio(target, bg) >= ratio(fallback, bg) ? target : toHex6(fallback, target);
      };
      const colorDist = (a, b) => {
        const x = rgba(a), y = rgba(b);
        return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
      };
      function computeVizSeriesPalette(accent, fg, bg, customPalette) {
        return themeHelpers.computeSemanticVizPalette(themeHelpers.resolveThemeConfig({
          cream: bg,
          black: fg,
          orange: accent,
          border: (deck.theme && deck.theme.border) || '#EAE3D5',
          ...(Array.isArray(customPalette) && customPalette.length >= 6 ? { vizPalette: customPalette } : {}),
        }));
      }
      function normalizeVizColorMode(rawColor, colorMode) {
        const m = String(colorMode || '').toLowerCase();
        if (m && VIZ_COLOR_MODES.some(([k]) => k === m)) return m;
        const up = String(rawColor || '').trim().toUpperCase();
        if (!up || LEGACY_VIZ_DEFAULTS.has(up)) return 'auto';
        return /^#[0-9A-F]{3,8}$/.test(up) ? 'custom' : 'auto';
      }
      function resolveVizColor(rawColor, colorMode, index = 0, asHex = false) {
        const mode = normalizeVizColorMode(rawColor, colorMode);
        const slot = ((Math.abs(Math.floor(index)) % 6) + 1);
        const t = deck.theme || {};
        if (!asHex) {
          if (mode === 'auto') return `var(--viz-series-${slot})`;
          if (mode === 'accent') return 'var(--accent-orange)';
          if (mode === 'ink') return 'var(--ink-black)';
          if (mode === 'muted') return 'var(--ink-muted)';
          if (/^series-[1-6]$/.test(mode)) return `var(--viz-${mode})`;
          const s = String(rawColor || '').trim();
          return /^#[0-9a-f]{3,8}$/i.test(s) ? s : `var(--viz-series-${slot})`;
        }
        const cfg = themeHelpers.resolveThemeConfig(t);
        const pal = themeHelpers.computeSemanticVizPalette(cfg);
        if (mode === 'auto') return pal[slot - 1];
        if (mode === 'accent') return toHex6(cfg.orange, pal[0]);
        if (mode === 'ink') return toHex6(cfg.black, '#121212');
        if (mode === 'muted') return toHex6(cfg.tokens.muted, '#5A554D');
        const sm = mode.match(/^series-([1-6])$/);
        if (sm) return pal[Number(sm[1]) - 1];
        return toHex6(rawColor, pal[slot - 1]);
      }
      const solid = c => !!c && rgba(c)[3] > 200;
      const readable = (fg, bg) => ratio(fg, bg) >= 4.5 ? fg : [deck.theme.black, deck.theme.cream].find(c => ratio(c, bg) >= 4.5) || (ratio('#000', bg) > ratio('#fff', bg) ? '#000000' : '#FFFFFF');
      const token = (v, role) => {
        if (role === 'fixed') return v;
        if (role === 'transparent') return 'transparent';
        if (role && role !== '') return themeHelpers.resolveSemanticColorHex(role, deck.theme, v);
        const k = String(v || '').toUpperCase();
        if (k === '#5A554D') return muted(deck.theme.black, deck.theme.cream);
        return BASE[k] ? deck.theme[BASE[k]] : v;
      };

      function applyThemeToDOM() {
        invalidateFilmstripThumbs();
        const cfg = themeHelpers.resolveThemeConfig(deck.theme);
        deck.theme = { ...deck.theme, ...cfg, ...(deck.theme?.fx ? { fx: deck.theme.fx } : {}) };
        const t = deck.theme;
        const root = document.documentElement;
        // Workspace isolation: Theme Studio custom presentation themes style the presentation
        // stage (#artboard, thumbnails, previews, print, present mode) without hijacking editor chrome.
        if (!t.themeStudio || isPlayerOnly) {
          const rootVars = themeHelpers.themeToCssVars(cfg);
          Object.entries(rootVars).forEach(([k, val]) => {
            root.style.setProperty(k, val);
          });
          root.dataset.themeDark = rootVars['--theme-is-dark'] || '0';
          root.dataset.themeId = cfg.id || '';
        }

        const curSlideBg = (() => {
          try { return getCurrentSlide()?.bg || ''; } catch (_) { return ''; }
        })();
        if (artboard) {
          applyPresentationThemeLayers(artboard, t, {
            scopeId: 'ab',
            includeLayoutGrid: isEditMode && !isFullView && !isPlayerOnly,
            allowMotion: true,
            slideBgOverride: curSlideBg,
          });
        }
        if (isComponentOnly) return;

        // Sync core and semantic token inputs
        const setInput = (id, val) => { const el = document.getElementById(id); if (el && val) el.value = val; };
        setInput('pick-cream', t.cream);
        setInput('pick-black', t.black);
        setInput('pick-orange', t.orange);
        setInput('pick-border', t.border);
        const rEl = document.getElementById('theme-radius');
        const rVal = document.getElementById('theme-radius-val');
        if (rEl) rEl.value = t.radius;
        if (rVal) rVal.textContent = `${t.radius}px`;
        const sEl = document.getElementById('theme-shadow');
        const sVal = document.getElementById('theme-shadow-val');
        if (sEl) sEl.value = t.shadow;
        if (sVal) sVal.textContent = `${t.shadow}px`;

        document.querySelectorAll('[data-theme-token]').forEach(inp => {
          const key = inp.dataset.themeToken;
          if (key && cfg.tokens && cfg.tokens[key]) inp.value = cfg.tokens[key];
        });

        document.querySelectorAll('.bg-pat-btn').forEach(b => {
          const active = b.dataset.bgPattern === t.pattern;
          b.classList.toggle('bg-obsidian', active);
          b.classList.toggle('text-cream', active);
          b.classList.toggle('bg-cream', !active);
          b.classList.toggle('text-obsidian', !active);
        });
        const togglePatBtn = document.getElementById('btn-toggle-pat-builder');
        if (togglePatBtn) {
          togglePatBtn.textContent = t.pattern === 'custom' ? 'CUSTOM ON' : '+ CUSTOM';
        }
        if (typeof syncCustomPatternControls === 'function') syncCustomPatternControls();

        if (artboard) artboard.dataset.fx = themeFx(t);
        markThemeCards();
      }

      /* ----------------------------------------------------------------------
         7. SYNTAX HIGHLIGHTER HELPER (EDITORIAL PALETTE — ZERO BLUE/PURPLE)
         ---------------------------------------------------------------------- */

      // Step format, one per line: "3-4: explanation" or "2,6: explanation"
      function codeSteps(d) {
        return String(d.steps || '').split('\n').map(row => {
          const m = row.match(/^\s*(\d[\d\s,-]*)(?::(.*))?$/);
          if (!m) return null;
          const lines = new Set();
          m[1].split(',').forEach(part => {
            const [from, to] = part.split('-').map(Number);
            for (let n = from; n <= Math.min(to || from, from + 500); n++) lines.add(n);
          });
          const [label, ...rest] = (m[2] || '').split('|').map(t => t.trim());
          const range = m[1].split(',').map(p => p.split('-').map(n => n.trim().padStart(2, '0')).join('-')).join(', ');
          return { lines, range, label, note: rest.join(' | ') || label };
        }).filter(Boolean);
      }

      function paintCodeWalk(el, box) {
        const d = el.data || {}, rt = ensureRuntime(el), steps = codeSteps(d);
        const i = Math.min(rt.i || 0, steps.length), cur = steps[i - 1];
        const size = Math.min(48, Math.max(12, Number(d.fontSize) || 18));
        const ext = (String(d.title || '').match(/\.(\w+)$/) || [])[1] || 'code';
        const rows = String(d.code || '').replace(/\t/g, '    ').split('\n').map((line, n) =>
          `<div class="code-line${cur && cur.lines.has(n + 1) ? ' is-lit' : ''}" style="display:flex;gap:18px;padding:0 14px;border-left:3px solid transparent;white-space:pre;width:max-content;min-width:100%"><span class="code-ln" style="font-size:.85em;min-width:2em">${String(n + 1).padStart(2, '0')}</span><span>${highlightCodeLine(line) || ' '}</span></div>`).join('');
        const card = 'border:1.5px solid var(--ink-black);border-radius:16px;box-shadow:4px 4px 0 var(--ink-black)';
        const item = (n, text) => `<button type="button" data-cw-go="${n}" aria-pressed="${n === i}" class="font-mono-code${n === i ? ' brutal-btn-orange' : ''}" style="flex:none;text-align:left;padding:9px 14px;border:1.5px solid var(--ink-black);border-radius:7px;font-weight:700;font-size:15px;cursor:pointer">${escHtml(text)}</button>`;
        box.dataset.cw = el.id;
        box.innerHTML = `<div class="w-full h-full flex min-h-0" style="gap:18px">
          <div class="flex flex-col min-h-0" style="flex:1;min-width:0;background:#121212;color:#FBF7F0;padding:16px 22px;${card}">
            <div class="flex items-center justify-between gap-2" style="padding-bottom:10px;border-bottom:1px solid #FBF7F0">
              <div class="font-mono-code" style="color:var(--code-accent, #FF7A33);font-weight:700;font-size:15px">${escHtml(d.title || '')}</div>
              <button type="button" data-cw-copy class="font-mono-code" style="background:#FBF7F0;color:#121212;border-radius:5px;padding:5px 12px;font-weight:700;font-size:12px;cursor:pointer">COPY ${escHtml(ext.toUpperCase())}</button>
            </div>
            <div class="cw-code font-mono-code flex-1 min-h-0 overflow-auto${cur ? ' code-block-spotlight' : ''}" style="position:relative;margin-top:14px;font-size:${size}px;line-height:1.8">${rows}</div>
          </div>
          <div class="flex flex-col min-h-0 bg-cream text-obsidian" style="width:28%;padding:22px;gap:12px;${card}">
            <div class="font-mono-code" style="color:var(--accent-orange-ink, var(--accent-orange));font-weight:700;font-size:13px">LINE SPOTLIGHT</div>
            <div class="flex flex-col flex-1 min-h-0 overflow-auto" style="gap:10px;padding:3px">${item(0, 'ALL LINES')}${steps.map((st, n) => item(n + 1, st.label ? `${st.range} // ${st.label}` : st.range)).join('')}</div>
            ${cur && cur.note ? `<div class="bg-soft font-mono-code" style="padding:14px 18px;border-radius:4px;font-size:15px;line-height:1.6">${escHtml(cur.note)}</div>` : ''}
          </div></div>`;
        const view = box.querySelector('.cw-code'), lit = view.querySelector('.is-lit');
        if (lit) view.scrollTop = lit.offsetTop - view.clientHeight / 4;
        box.querySelectorAll('[data-cw-go]').forEach(b => b.addEventListener('click', e => {
          e.stopPropagation();
          rt.i = Number(b.dataset.cwGo);
          paintCodeWalk(el, box);
        }));
        box.querySelector('[data-cw-copy]').addEventListener('click', e => {
          e.stopPropagation();
          copyToClipboardSafe(String(d.code || ''));
        });
      }

      // Lets the clicker / arrow keys walk the code before leaving the slide
      function codeWalkMove(dir) {
        const slide = getCurrentSlide();
        if (!slide) return false;
        for (const el of slide.elements) {
          const handler = getComponentDefinition(el.type)?.handleStepNavigation;
          if (!handler) continue;
          try {
            if (handler(el, dir, { deck, slide, vars: iRuntime.vars, step: iRuntime.step, artboardElements })) return true;
          } catch (error) {
            console.warn(`Step navigation failed for component "${el.type}".`, error);
          }
        }
        return false;
      }

      function copyToClipboardSafe(text) {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); } catch (_) {}
        ta.remove();
        showToast('CODE COPIED');
      }

      /* ----------------------------------------------------------------------
         8. RENDER ALL 13 INTERACTIVE BLOCKS + BASIC ELEMENTS
         ---------------------------------------------------------------------- */
      function shuffleIndices(n) {
        const arr = Array.from({ length: n }, (_, i) => i);
        for (let i = arr.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [arr[i], arr[j]] = [arr[j], arr[i]];
        }
        return arr;
      }


      /* ======================================================================
         GRAPH SYSTEMS: safe formula parser (no eval), tick maths, network layout & shortest path
         ====================================================================== */
      const GRAPH_FNS = {
        sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan,
        sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs,
        ln: Math.log, log: Math.log10, log2: Math.log2, exp: Math.exp, floor: Math.floor, ceil: Math.ceil,
        round: Math.round, sign: Math.sign, min: Math.min, max: Math.max, pow: Math.pow, atan2: Math.atan2,
        mod: (a, b) => a % b
      };
      const GRAPH_CONSTS = { pi: Math.PI, e: Math.E, tau: Math.PI * 2 };
      const graphExprCache = new Map();

      function parseGraphExpr(src) {
        if (!src) return { fn: null, err: 'Empty formula', ids: [] };
        const toks = [];
        let i = 0;
        while (i < src.length) {
          const ch = src[i];
          if (/\s/.test(ch)) { i++; continue; }
          if (/[0-9.]/.test(ch)) {
            const m = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(src.slice(i));
            if (!m) return { fn: null, err: 'Bad number near "' + src.slice(i, i + 4) + '"', ids: [] };
            toks.push({ t: 'num', v: Number(m[0]) });
            i += m[0].length;
            continue;
          }
          if (/[a-zA-Z_]/.test(ch)) {
            const m = /^[a-zA-Z_][a-zA-Z0-9_]*/.exec(src.slice(i));
            toks.push({ t: 'id', v: m[0] });
            i += m[0].length;
            continue;
          }
          if ('+-*/^(),'.includes(ch)) { toks.push({ t: ch }); i++; continue; }
          return { fn: null, err: 'Unexpected "' + ch + '"', ids: [] };
        }
        let p = 0;
        const ids = new Set();
        const peek = () => toks[p];
        const fail = (m) => { throw new Error(m); };
        const startsPrimary = (t) => !!t && (t.t === 'num' || t.t === 'id' || t.t === '(');

        function parseExpr() {
          let left = parseTerm();
          while (peek() && (peek().t === '+' || peek().t === '-')) {
            const op = toks[p++].t;
            const right = parseTerm();
            const l = left;
            left = op === '+' ? (s) => l(s) + right(s) : (s) => l(s) - right(s);
          }
          return left;
        }
        function parseTerm() {
          let left = parseUnary();
          for (;;) {
            const t = peek();
            if (t && (t.t === '*' || t.t === '/')) {
              p++;
              const right = parseUnary();
              const l = left;
              left = t.t === '*' ? (s) => l(s) * right(s) : (s) => l(s) / right(s);
            } else if (startsPrimary(t)) {
              const right = parseUnary();   // implicit multiplication: 2x, 3(x+1), a x
              const l = left;
              left = (s) => l(s) * right(s);
            } else break;
          }
          return left;
        }
        function parseUnary() {
          const t = peek();
          if (t && t.t === '-') { p++; const v = parseUnary(); return (s) => -v(s); }
          if (t && t.t === '+') { p++; return parseUnary(); }
          return parsePower();
        }
        function parsePower() {
          const base = parsePrimary();
          if (peek() && peek().t === '^') {
            p++;
            const ex = parseUnary();
            return (s) => Math.pow(base(s), ex(s));
          }
          return base;
        }
        function parsePrimary() {
          const t = toks[p++];
          if (!t) fail('Formula ends too early');
          if (t.t === 'num') { const v = t.v; return () => v; }
          if (t.t === '(') {
            const e = parseExpr();
            if (!peek() || peek().t !== ')') fail('Missing )');
            p++;
            return e;
          }
          if (t.t === 'id') {
            const name = t.v;
            const lname = name.toLowerCase();
            if (Object.prototype.hasOwnProperty.call(GRAPH_FNS, lname)) {
              if (!peek() || peek().t !== '(') fail(name + ' needs brackets, e.g. ' + name + '(x)');
              p++;
              const args = [];
              if (peek() && peek().t === ')') p++;
              else {
                for (;;) {
                  args.push(parseExpr());
                  if (peek() && peek().t === ',') { p++; continue; }
                  if (peek() && peek().t === ')') { p++; break; }
                  fail('Missing ) after ' + name);
                }
              }
              const fn = GRAPH_FNS[lname];
              if (args.length === 1) { const a0 = args[0]; return (s) => fn(a0(s)); }
              return (s) => fn(...args.map(a => a(s)));
            }
            ids.add(name);
            return (s) => {
              if (Object.prototype.hasOwnProperty.call(s, name)) return s[name];
              if (Object.prototype.hasOwnProperty.call(GRAPH_CONSTS, lname)) return GRAPH_CONSTS[lname];
              return NaN;
            };
          }
          fail('Unexpected "' + t.t + '"');
        }
        try {
          const fn = parseExpr();
          if (p < toks.length) fail('Unexpected "' + (toks[p].v !== undefined ? toks[p].v : toks[p].t) + '"');
          return { fn, err: '', ids: [...ids] };
        } catch (e) {
          return { fn: null, err: (e && e.message) || 'Invalid formula', ids: [] };
        }
      }



      // ---- Network graph helpers ----
      function netModel(d) {
        const nodes = [];
        const idx = new Map();
        const add = (label, note) => {
          const k = String(label ?? '').trim();
          if (!k) return -1;
          const key = k.toLowerCase();
          if (!idx.has(key)) { idx.set(key, nodes.length); nodes.push({ label: k, note: note || '' }); }
          else if (note && !nodes[idx.get(key)].note) nodes[idx.get(key)].note = note;
          return idx.get(key);
        };
        (d.nodes || []).forEach(n => add(n && n.label, n && n.note));
        const edges = [];
        (d.edges || []).forEach(e => {
          if (!e) return;
          const a = add(e.a), b = add(e.b);
          if (a < 0 || b < 0 || a === b) return;
          const w = Number(e.w);
          edges.push({ a, b, w: Number.isFinite(w) ? w : 1, dir: !!e.dir });
        });
        return { nodes: nodes.slice(0, 40), edges: edges.filter(e => e.a < 40 && e.b < 40).slice(0, 120) };
      }
      function netLayout(model, kind, seed, aspect) {
        const n = model.nodes.length;
        const out = [];
        if (!n) return out;
        const A = Math.max(0.8, Math.min(3.2, Number(aspect) || 1.8));
        if (kind === 'circle' || n === 1) {
          for (let i = 0; i < n; i++) {
            const ang = -Math.PI / 2 + (2 * Math.PI * i) / n;
            out.push({ x: n === 1 ? 0.5 : 0.5 + 0.4 * Math.cos(ang), y: n === 1 ? 0.5 : 0.5 + 0.38 * Math.sin(ang) });
          }
          return out;
        }
        if (kind === 'grid') {
          const cols = Math.max(1, Math.round(Math.sqrt(n * A * 0.9))), rows = Math.ceil(n / cols);
          for (let i = 0; i < n; i++) out.push({ x: ((i % cols) + 0.5) / cols, y: (Math.floor(i / cols) + 0.5) / rows });
          return out;
        }
        const segCross = (p, q, r, s) => {
          const o = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
          return o(p, q, r) * o(p, q, s) < 0 && o(r, s, p) * o(r, s, q) < 0;
        };
        const attempt = (rs) => {
          const rnd = mulberry32(rs);
          const pos = [];
          for (let i = 0; i < n; i++) {
            const ang = (2 * Math.PI * i) / n + rnd() * 0.8;
            pos.push({ x: A / 2 + 0.32 * A * Math.cos(ang) + (rnd() - 0.5) * 0.1, y: 0.5 + 0.32 * Math.sin(ang) + (rnd() - 0.5) * 0.1 });
          }
          const k = Math.sqrt(A / n) * 1.0;
          const ITER = 300;
          for (let it = 0; it < ITER; it++) {
            const disp = pos.map(() => ({ x: 0, y: 0 }));
            for (let i = 0; i < n; i++) {
              for (let j = i + 1; j < n; j++) {
                let dx = pos[i].x - pos[j].x, dy = pos[i].y - pos[j].y;
                let dist = Math.hypot(dx, dy);
                if (dist < 1e-4) { dx = rnd() - 0.5; dy = rnd() - 0.5; dist = Math.hypot(dx, dy) || 0.01; }
                const f = (k * k * 1.3) / dist;
                disp[i].x += (dx / dist) * f; disp[i].y += (dy / dist) * f;
                disp[j].x -= (dx / dist) * f; disp[j].y -= (dy / dist) * f;
              }
            }
            model.edges.forEach(e => {
              const dx = pos[e.a].x - pos[e.b].x, dy = pos[e.a].y - pos[e.b].y;
              const dist = Math.hypot(dx, dy) || 0.01;
              const f = (dist * dist) / k;
              disp[e.a].x -= (dx / dist) * f; disp[e.a].y -= (dy / dist) * f;
              disp[e.b].x += (dx / dist) * f; disp[e.b].y += (dy / dist) * f;
            });
            const temp = 0.14 * (1 - it / ITER) + 0.002;
            for (let i = 0; i < n; i++) {
              disp[i].x -= (pos[i].x - A / 2) * 0.12 * k;
              disp[i].y -= (pos[i].y - 0.5) * 0.12 * k;
              const len = Math.hypot(disp[i].x, disp[i].y) || 1;
              const step = Math.min(len, temp);
              pos[i].x += (disp[i].x / len) * step;
              pos[i].y += (disp[i].y / len) * step;
            }
          }
          const xs = pos.map(p => p.x), ys = pos.map(p => p.y);
          const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
          const norm = pos.map(p => ({
            x: x1 - x0 < 1e-6 ? 0.5 : 0.08 + ((p.x - x0) / (x1 - x0)) * 0.84,
            y: y1 - y0 < 1e-6 ? 0.5 : 0.1 + ((p.y - y0) / (y1 - y0)) * 0.78
          }));
          let minD = Infinity;
          for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) minD = Math.min(minD, Math.hypot((norm[i].x - norm[j].x) * A, norm[i].y - norm[j].y));
          let cross = 0;
          for (let i = 0; i < model.edges.length; i++) for (let j = i + 1; j < model.edges.length; j++) {
            const e1 = model.edges[i], e2 = model.edges[j];
            if (e1.a === e2.a || e1.a === e2.b || e1.b === e2.a || e1.b === e2.b) continue;
            if (segCross(norm[e1.a], norm[e1.b], norm[e2.a], norm[e2.b])) cross++;
          }
          return { norm, score: minD - cross * 0.09 };
        };
        let best = null;
        for (let r = 0; r < 10; r++) {
          const res = attempt((Number(seed) || 0) * 7919 + r * 104729 + n * 31 + 7);
          if (!best || res.score > best.score) best = res;
        }
        return best.norm;
      }

      function initializeLegacyWidgetRuntime(el) {
        if (!widgetRuntime[el.id]) {
          const d = el.data || {};
          if (el.type === 'branch-stepper') { widgetRuntime[el.id] = { inputVal: d.defaultInput ?? 0, stage: 'idle', path: 'READY', log: 'Pick a value and press RUN STEPPER.' }; }
          else if (el.type === 'signal-pipeline') { widgetRuntime[el.id] = { count: 0, lastTime: '--:--:--', src: 'waiting...' }; }
          else if (el.type === 'node-tree') { widgetRuntime[el.id] = { childIdx: 0 }; }
          else if (el.type === 'instance-spawner') {
            const first = (d.presets && d.presets[0]) || { id: 'obj1', name: 'Instance 1', tag: '0x01' };
            widgetRuntime[el.id] = { instances: [{ ...first, val: 0 }] };
          }
          else if (el.type === 'boundary-tester') { widgetRuntime[el.id] = { balance: Number(d.initialValue ?? 1000), log: 'Capsule locked. Test safe vs. direct access.' }; }
          else if (el.type === 'morph-card') { widgetRuntime[el.id] = { idx: 0 }; }
          else if (el.type === 'mini-app') { widgetRuntime[el.id] = { count: 0, alert: false, activeRule: 0 }; }
          else if (el.type === 'code-spotlight') { widgetRuntime[el.id] = { spotIdx: 0 }; }
          else widgetRuntime[el.id] = {};
        }
        return widgetRuntime[el.id];
      }

      function ensureRuntime(el) {
        if (!el || !el.id) return {};
        if (widgetRuntime[el.id]) return widgetRuntime[el.id];
        const definition = getComponentDefinition(el.type);
        const cleanups = [];
        const context = {
          deck, vars: iRuntime.vars, editMode: isEditMode, element: el,
          helpers: COMPONENT_DEV_HELPERS,
          onCleanup(fn) { if (typeof fn === 'function') cleanups.push(fn); return fn; },
          listen(target, eventName, handler, options) {
            if (!target?.addEventListener || typeof handler !== 'function') return () => {};
            target.addEventListener(eventName, handler, options);
            const remove = () => target.removeEventListener(eventName, handler, options);
            cleanups.push(remove); return remove;
          },
          setTimeout(fn, delay) {
            const timer = window.setTimeout(fn, Math.max(0, Number(delay) || 0));
            cleanups.push(() => window.clearTimeout(timer)); return timer;
          },
          __trackedSetInterval(fn, delay) {
            const timer = __trackedSetInterval(fn, Math.max(10, Number(delay) || 10));
            cleanups.push(() => window.clearInterval(timer)); return timer;
          }
        };
        try {
          const created = definition?.createRuntime
            ? definition.createRuntime(el, context)
            : initializeLegacyWidgetRuntime(el);
          if (!widgetRuntime[el.id]) widgetRuntime[el.id] = created && typeof created === 'object' ? created : {};
        } catch (error) {
          console.warn(`Runtime initialization failed for component "${el.type}".`, error);
          widgetRuntime[el.id] = {};
        }
        COMPONENT_RUNTIME_CLEANUPS.set(el.id, cleanups);
        COMPONENT_RUNTIME_ELEMENTS.set(el.id, el);
        return widgetRuntime[el.id] || (widgetRuntime[el.id] = {});
      }

      function disposeComponentRuntime(id, reason = 'removed') {
        const key = String(id || '');
        if (!key) return;
        const runtime = widgetRuntime[key];
        const element = COMPONENT_RUNTIME_ELEMENTS.get(key);
        const definition = element ? getComponentDefinition(element.type) : null;
        try {
          if (definition?.disposeRuntime && runtime) {
            definition.disposeRuntime(element, runtime, { deck, reason, helpers: COMPONENT_DEV_HELPERS });
          }
        } catch (error) {
          console.warn(`Runtime disposal failed for component "${element?.type || 'unknown'}".`, error);
        } finally {
          const cleanups = COMPONENT_RUNTIME_CLEANUPS.get(key) || [];
          cleanups.reverse().forEach(cleanup => { try { cleanup(); } catch (_) {} });
          COMPONENT_RUNTIME_CLEANUPS.delete(key);
          COMPONENT_RUNTIME_ELEMENTS.delete(key);
          delete widgetRuntime[key];
        }
      }

      const bodyMutationTasks = [];
      let bodyMutationObserver = null;
      function registerBodyMutationTask(task, includeCharacterData = false) {
        if (typeof task !== 'function') return () => {};
        const entry = { run: task, includeCharacterData: !!includeCharacterData };
        bodyMutationTasks.push(entry);
        if (!bodyMutationObserver && document.body) {
          bodyMutationObserver = __lc.observe(new MutationObserver(records => {
            const vbModal = document.getElementById('kds-visual-builder-modal');
            const outside = vbModal
              ? records.filter(record => record.target !== vbModal && !vbModal.contains(record.target))
              : records;
            if (!outside.length) return;
            for (const registered of bodyMutationTasks) {
              const relevant = registered.includeCharacterData ? outside : outside.filter(record => record.type !== 'characterData');
              if (!relevant.length) continue;
              try { registered.run(relevant); }
              catch (error) { console.warn('KDS body mutation task failed:', error); }
            }
          }));
          bodyMutationObserver.observe(document.body, { subtree: true, childList: true, characterData: true });
        }
        return () => { const index = bodyMutationTasks.indexOf(entry); if (index >= 0) bodyMutationTasks.splice(index, 1); };
      }

      // ---- BLOCK AUTO-SCALE: contents grow/shrink with the block ----
      const fitScale = (el) => { const b = el.data.fitBase; return clamp(Math.min(el.w / b.w, el.h / b.h), 0.35, 5); };
      function applyFit(fit, el) {
        const k = fitScale(el);
        fit.style.cssText = `position:relative;width:${100 / k}%;height:${100 / k}%;transform:scale(${k});transform-origin:0 0`;
      }
      // Shared typography post-processing for built-in interactive and legacy widgets.
      // It lives in the renderer now rather than wrapping buildElementContent after load.
      function applyBlockTextStyles(root) {
        if (!root || !root.isConnected) return;
        const ratio = clamp(Number(root.dataset.fs) || 1, 0.6, 5);
        const customColor = safeHexColor(root.dataset.blockTextColor);
        const nodes = [...root.querySelectorAll('*')];
        const textNodes = nodes.filter(n => {
          if (n.matches?.('input,select,textarea,button,option')) return true;
          if (n.namespaceURI === 'http://www.w3.org/2000/svg' && n.localName === 'text') return true;
          return [...n.childNodes].some(t => t.nodeType === 3 && t.textContent.trim());
        });
        // Read computed sizes before writing styles so a block never compounds its scale.
        const pending = textNodes.filter(n => !n.dataset.fsDone && !n.closest('[data-part-font-override]'));
        const sizes = pending.map(n => parseFloat(getComputedStyle(n).fontSize) || 14);
        pending.forEach((n, i) => {
          if (Math.abs(ratio - 1) > 0.001) n.style.setProperty('font-size', `${sizes[i] * ratio}px`, 'important');
          n.dataset.fsDone = '1';
        });
        const protectedSel = '[data-part-color-override], .bg-obsidian, .bg-orange, .brutal-btn-orange, [class*="bg-[#D92626]"], [class*="bg-[#16A34A]"], [data-cw] > div > div:first-child';
        textNodes.forEach(n => {
          const skip =
            !customColor ||
            n.closest(protectedSel) ||
            n.matches?.('.text-cream, .text-orange, .text-muted, [class*="text-[#"]');
          if (skip) {
            if (n.dataset.btcApplied) {
              n.style.removeProperty('color');
              if (n.namespaceURI === 'http://www.w3.org/2000/svg' && n.localName === 'text') n.style.removeProperty('fill');
              delete n.dataset.btcApplied;
            }
            return;
          }
          n.style.setProperty('color', customColor, 'important');
          if (n.namespaceURI === 'http://www.w3.org/2000/svg' && n.localName === 'text') n.style.setProperty('fill', customColor, 'important');
          n.dataset.btcApplied = '1';
        });
      }
      function applyBlockRendererStyle(el, host) {
        if (!(INTERACTIVE_TYPES.has(el.type) || LEGACY_TYPES.has(el.type)) || !host) return;
        const st = el.style || {};
        const baseSize = Number(st.fontSize) || 14;
        host.dataset.fs = String(clamp(baseSize / 14, 0.6, 5));
        const customColor = safeHexColor(st.color);
        const themeBlack = safeHexColor(deck.theme?.black)?.toUpperCase();
        const isDefaultInk = !customColor || customColor.toUpperCase() === '#121212' || (themeBlack && customColor.toUpperCase() === themeBlack);
        if (!isDefaultInk) host.dataset.blockTextColor = customColor;
        else delete host.dataset.blockTextColor;
        applyBlockTextStyles(host);
      }
      function buildElementContent(el, container) {
        if (el.data?.pageNumber) {
          const id = String(el.id || '').replace(/^thumb-/, '');
          const slideIndex = deck.slides.findIndex(sl => sl.elements.some(item => item.id === id));
          el.data.text = String(slideIndex + 1);
        }
        const host = container.classList.contains('el-fit') ? container.parentElement : container;
        if (!INTERACTIVE_TYPES.has(el.type)) {
          buildElementInner(el, host);
          applyBlockRendererStyle(el, host);
          return;
        }
        if (!el.data) el.data = {};
        if (!el.data.fitBase) el.data.fitBase = { w: el.w, h: el.h };
        const fit = document.createElement('div');
        fit.className = 'el-fit';
        applyFit(fit, el);
        host.innerHTML = '';
        host.appendChild(fit);
        buildElementInner(el, fit);
        Object.entries(el.data.parts || {}).forEach(([key, p]) => applyPart(fit, key, p));
        applyBlockRendererStyle(el, host);
      }

      // ---- PARTS: move / resize individual items inside a block ----
      const partKey = (root, n) => { const k = []; for (; n !== root; n = n.parentElement) k.unshift([...n.parentElement.children].indexOf(n)); return k.join('.'); };
      const partNode = (root, key) => key.split('.').reduce((n, i) => n && n.children[i], root);
      // Text-bearing descendants are styled individually because many blocks use
      // Tailwind font/color utilities that otherwise override inherited block styles.
      function partTextTargets(root) {
        if (!root) return [];
        const nodes = [root, ...root.querySelectorAll('*')];
        return nodes.filter(n => {
          if (n.matches?.('input,select,textarea,button,option')) return true;
          if (n.namespaceURI === 'http://www.w3.org/2000/svg' && n.localName === 'text') return true;
          return [...n.childNodes].some(t => t.nodeType === 3 && t.textContent.trim());
        });
      }
      function safeHexColor(value) {
        return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : '';
      }
      function rgbToHex(value) {
        const m = String(value || '').match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
        return m ? '#' + m.slice(1, 4).map(v => Number(v).toString(16).padStart(2, '0')).join('') : '#121212';
      }
      function applyPart(root, key, p) {
        const n = partNode(root, key);
        if (!n) return;
        if (getComputedStyle(n).display === 'inline' || n.tagName === 'SPAN') n.style.display = 'inline-block';
        n.style.translate = `${p.dx}px ${p.dy}px`;
        n.style.scale = p.s;
        n.style.position = n.style.position || (getComputedStyle(n).position === 'static' ? 'relative' : '');
        n.style.zIndex = 5;
        const targets = partTextTargets(n);
        const partSize = Number(p.fontSize);
        if (p.fontSize !== undefined && p.fontSize !== null && Number.isFinite(partSize)) {
          n.dataset.partFontOverride = '1';
          targets.forEach(t => {
            t.style.setProperty('font-size', `${clamp(partSize, 6, 120)}px`, 'important');
            t.dataset.fsDone = '1';
          });
        }
        const partColor = safeHexColor(p.color);
        if (partColor) {
          n.dataset.partColorOverride = '1';
          targets.forEach(t => {
            t.style.setProperty('color', partColor, 'important');
            if (t.namespaceURI === 'http://www.w3.org/2000/svg' && t.localName === 'text') {
              t.style.setProperty('fill', partColor, 'important');
            }
          });
        }
        for (let a = n.parentElement; a && a !== root; a = a.parentElement) a.style.overflow = 'visible';
      }
      let partsId = null, partSel = null, partDrag = null;
      const ui = document.createElement('div'), box = document.createElement('div');
      ui.id = 'sel-parts';
      ui.style.cssText = 'display:none;gap:3px;align-items:center';
      box.style.cssText = 'position:fixed;z-index:9998;pointer-events:none;display:none;outline:2px dashed #F4511E';
      if (!isComponentOnly) document.body.append(box);
      const pill = document.getElementById('sel-pill');
      const partsEl = () => getCurrentSlide()?.elements.find(x => x.id === partsId);
      const partsRoot = () => getRenderedElementNode(partsId)?.querySelector('.el-fit') || null;
      const current = () => partSel && partsRoot() && partNode(partsRoot(), partSel);
      function changePart(fn, snap = deepClone(deck)) {
        const el = partsEl();
        if (!el || !partSel) return;
        const parts = el.data.parts || (el.data.parts = {});
        fn(parts[partSel] || (parts[partSel] = { dx: 0, dy: 0, s: 1 }), el);
        if (snap) recordHistory('Edit block part', snap);
        renderArtboard();
      }
      // screen-pixel vector -> the block's own (unrotated, unscaled) pixels
      function toLocal(el, x, y) {
        const k = (artboard.getBoundingClientRect().width / artboard.offsetWidth) * fitScale(el);
        const a = -(el.rot || 0) * Math.PI / 180;
        return { x: (x * Math.cos(a) - y * Math.sin(a)) / k, y: (x * Math.sin(a) + y * Math.cos(a)) / k };
      }
      function centerDelta() {
        const a = partsRoot().parentElement.getBoundingClientRect(), b = current().getBoundingClientRect();
        return toLocal(partsEl(), a.left + a.width / 2 - b.left - b.width / 2, a.top + a.height / 2 - b.top - b.height / 2);
      }
      const actions = {
        enter: () => { partsId = [...selectedIds][0]; partSel = null; },
        done: () => { partsId = partSel = null; },
        cx: () => { if (current()) { const c = centerDelta(); changePart(p => p.dx += c.x); } },
        cy: () => { if (current()) { const c = centerDelta(); changePart(p => p.dy += c.y); } },
        big: () => changePart(p => p.s = clamp(p.s * 1.1, 0.3, 4)),
        small: () => changePart(p => p.s = clamp(p.s / 1.1, 0.3, 4)),
        up: () => { if (partSel && partSel.includes('.')) partSel = partSel.slice(0, partSel.lastIndexOf('.')); },
        reset: () => changePart((p, el) => delete el.data.parts[partSel]),
        resetAll: () => { const el = partsEl(); if (!el) return; recordHistory('Reset block parts'); delete el.data.parts; renderArtboard(); }
      };
      const btn = (a, t) => `<button type="button" data-pa="${a}" >${t}</button>`;
      ui.addEventListener('click', e => { const a = e.target.closest('[data-pa]')?.dataset.pa; if (a) { actions[a](); syncParts(); } });
      // Text controls live inside the floating selection pill, which is itself
      // inside the artboard. Preview changes directly on the current DOM and
      // create ONE undo entry when the user finishes editing the control.
      let partStyleEdit = null;
      function readPartStyleControl(target) {
        if (target.matches('[data-part-font-size]')) {
          const raw = target.value.trim();
          if (!raw) return null;
          const value = Number(raw);
          return Number.isFinite(value) ? ['fontSize', clamp(value, 6, 120)] : null;
        }
        if (target.matches('[data-part-text-color]')) {
          const value = safeHexColor(target.value);
          return value ? ['color', value] : null;
        }
        return null;
      }
      function previewPartStyleControl(target) {
        const field = readPartStyleControl(target);
        if (!field || !partSel || !current()) return false;
        const [key, value] = field;
        const el = partsEl();
        if (!el) return false;
        const parts = el.data.parts || (el.data.parts = {});
        const part = parts[partSel] || (parts[partSel] = { dx: 0, dy: 0, s: 1 });
        if (Object.is(part[key], value)) return false;
        if (!partStyleEdit) partStyleEdit = { snapshot: deepClone(deck), changed: false };
        part[key] = value;
        partStyleEdit.changed = true;
        const root = partsRoot();
        if (root) applyPart(root, partSel, part);
        syncParts();
        return true;
      }
      function commitPartStyleControl() {
        const edit = partStyleEdit;
        partStyleEdit = null;
        if (edit?.changed) recordHistory('Style block text', edit.snapshot);
        syncParts();
      }
      ui.addEventListener('input', e => {
        if (e.target.matches('[data-part-font-size], [data-part-text-color]')) {
          previewPartStyleControl(e.target);
        }
      });
      ui.addEventListener('change', e => {
        if (!e.target.matches('[data-part-font-size], [data-part-text-color]')) return;
        // Some browsers only emit change for native colour pickers / number spinners.
        previewPartStyleControl(e.target);
        commitPartStyleControl();
      });
      ui.addEventListener('focusout', e => {
        if (e.target.matches('[data-part-font-size], [data-part-text-color]')) commitPartStyleControl();
      });
      let partsIntervalId = null;
      function syncParts() {
        const editing = isEditMode && !isFullView;
        if (!editing && !partsId && ui.style.display === 'none' && box.style.display === 'none') {
          if (partsIntervalId) { __lc.clearInterval(partsIntervalId); partsIntervalId = null; }
          return;
        }
        const sel = getCurrentSlide()?.elements.find(x => selectedIds.size === 1 && selectedIds.has(x.id));
        if (partsId && (!editing || !sel || sel.id !== partsId)) partsId = partSel = null;
        const show = !!(editing && sel && INTERACTIVE_TYPES.has(sel.type) && !sel.locked && testingId !== sel.id);
        const nextUiDisplay = show ? 'flex' : 'none';
        if (ui.style.display !== nextUiDisplay) ui.style.display = nextUiDisplay;
        const nextTitle = partsId ? '' : 'Edit parts inside this block (or Alt+click an item)';
        if (ui.title !== nextTitle) ui.title = nextTitle;
        const nextPartsOn = !!(show && partsId);
        if (pill.classList.contains('parts-on') !== nextPartsOn) pill.classList.toggle('parts-on', nextPartsOn);
        if (show && ui.parentElement !== pill) pill.append(ui);
        const n = partsId && current();
        const hasText = !!(n && String(n.textContent || '').trim());
        const textControls = hasText
          ? '<label title="Exact text size" style="display:inline-flex;align-items:center;gap:4px;padding:0 4px">SIZE px <input data-part-font-size type="number" min="6" max="120" step="1" inputmode="numeric" aria-label="Selected text size in pixels" title="Enter a font size in pixels (6–120)" style="width:60px;height:30px;border:1px solid #777;border-radius:4px;background:#FBF7F0;color:#121212;padding:2px 4px;pointer-events:auto"></label><label title="Selected text colour" style="display:inline-flex;align-items:center;gap:4px;padding:0 4px">COLOR <input data-part-text-color type="color" aria-label="Selected text color" title="Choose the selected text colour" style="width:34px;height:30px;padding:0;border:1px solid #777;border-radius:4px;background:transparent;cursor:pointer;pointer-events:auto"></label>'
          : '';
        const html = !show ? '' : !partsId ? btn('enter', '&#9998; EDIT PARTS')
          : (partSel ? btn('cx', 'Block center ↔') + btn('cy', 'Block center ↕') + btn('small', 'Smaller') + btn('big', 'Bigger') + textControls + btn('up', 'Select group') + btn('reset', 'Reset item')
            : '<span>Click an item, then drag it</span>') + btn('resetAll', 'Reset all') + btn('done', 'Done');
        if (ui.dataset.h !== html) { ui.innerHTML = html; ui.dataset.h = html; }
        if (n && partSel && hasText) {
          const part = partsEl()?.data?.parts?.[partSel] || {};
          const targets = partTextTargets(n);
          const sample = targets[0] || n;
          const sizeInput = ui.querySelector('[data-part-font-size]');
          const colorInput = ui.querySelector('[data-part-text-color]');
          if (sizeInput && document.activeElement !== sizeInput) sizeInput.value = part.fontSize ?? Math.round(parseFloat(getComputedStyle(sample).fontSize) || 14);
          if (colorInput && document.activeElement !== colorInput) colorInput.value = safeHexColor(part.color) || rgbToHex(getComputedStyle(sample).color);
        }
        const nextBoxDisplay = n ? 'block' : 'none';
        if (box.style.display !== nextBoxDisplay) box.style.display = nextBoxDisplay;
        if (n) { const r = n.getBoundingClientRect(); Object.assign(box.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' }); }
        if (partsId && !partsIntervalId) {
          partsIntervalId = __lc.setInterval(syncParts, 150);
        } else if (!partsId && partsIntervalId) {
          __lc.clearInterval(partsIntervalId);
          partsIntervalId = null;
        }
      }
      if (pill && !isComponentOnly) {
        __lc.observe(new MutationObserver(syncParts)).observe(pill, { childList: true });   // re-dock right after the toolbar is rebuilt
      }
      function hitPart(root, x, y) {
        let best = null, area = Infinity;
        root.querySelectorAll('*').forEach(n => {
          if (n.ownerSVGElement || n.parentElement === root) return;
          const r = n.getBoundingClientRect(), a = r.width * r.height;
          if (a > 0 && a <= area && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) { best = n; area = a; }
        });
        return best;
      }
      if (!isComponentOnly) {
        __lc.on(window, 'pointerdown', e => {
          if (!isEditMode || isFullView || ui.contains(e.target) || e.button) return;
          if (isStudioModalOpen()) return;
          if (e.altKey && !partsId) {
            const hit = [...artboardElements.querySelectorAll('.el-fit')].reverse().find(f => { const r = f.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; });
            const el = hit && findEl(hit.closest('[data-el-id]').dataset.elId);
            if (!el || el.locked) return;
            setSelection([el.id], el.id); partsId = el.id; renderAll();
          }
          const root = partsId && partsRoot();
          if (!root) return;
          const r = root.parentElement.getBoundingClientRect();
          if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
          e.preventDefault(); e.stopImmediatePropagation();
          const n = hitPart(root, e.clientX, e.clientY);
          const cur = current();
          const c = cur && cur.getBoundingClientRect();
          const held = c && e.clientX >= c.left && e.clientX <= c.right && e.clientY >= c.top && e.clientY <= c.bottom;
          if (!held) partSel = n ? partKey(root, n) : null;   // dragging inside the selection moves it, even over other items
          const tap = held && n ? partKey(root, n) : null;    // a click without dragging picks what is under the pointer
          if (partSel) {
            const p = partsEl().data.parts?.[partSel] || { dx: 0, dy: 0 };
            partDrag = { x: e.clientX, y: e.clientY, dx: p.dx, dy: p.dy, c: centerDelta(), snap: deepClone(deck), moved: false, tap };
          }
          syncParts();
        }, true);
        __lc.on(window, 'pointermove', e => {
          if (!partDrag) return;
          e.stopImmediatePropagation();
          const x = e.clientX - partDrag.x, y = e.clientY - partDrag.y;
          if (!partDrag.moved && Math.hypot(x, y) < 3) return;
          partDrag.moved = true;
          const d = toLocal(partsEl(), x, y), snapX = Math.abs(d.x - partDrag.c.x) < 6, snapY = Math.abs(d.y - partDrag.c.y) < 6;
          changePart(p => { p.dx = partDrag.dx + (snapX ? partDrag.c.x : d.x); p.dy = partDrag.dy + (snapY ? partDrag.c.y : d.y); }, null);
          syncParts();
          box.style.outlineStyle = snapX || snapY ? 'solid' : 'dashed';   // solid = snapped to centre
        }, true);
        const endDrag = () => { if (partDrag?.moved) recordHistory('Move block part', partDrag.snap); else if (partDrag?.tap) partSel = partDrag.tap; partDrag = null; box.style.outlineStyle = 'dashed'; };
        __lc.on(window, 'pointerup', endDrag, true);
        __lc.on(window, 'pointercancel', endDrag, true);
        ['click', 'dblclick', 'mousedown'].forEach(t => __lc.on(window, t, e => {
          const root = partsId && !ui.contains(e.target) && partsRoot();
          if (!root) return;
          const r = root.parentElement.getBoundingClientRect();
          if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) { e.preventDefault(); e.stopImmediatePropagation(); }
        }, true));
        __lc.on(window, 'keydown', e => {
          if (isStudioModalOpen()) return;
          if (!partsId || e.ctrlKey || e.metaKey || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.target.isContentEditable) return;
          const step = e.shiftKey ? 10 : 1;
          const move = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
          if (move) changePart(p => { p.dx += move[0]; p.dy += move[1]; });
          else if (e.key === 'Escape') actions.done();
          else if (e.key !== 'Delete' && e.key !== 'Backspace') return;
          e.preventDefault(); e.stopImmediatePropagation(); syncParts();
        }, true);
      }

      function buildElementInner(el, container) {
        const definition = getComponentDefinition(el?.type);
        const contextRuntime = el ? ensureRuntime(el) : {};
        const context = {
          deck,
          slide: renderSlideOverride || getCurrentSlide(),
          vars: iRuntime.vars,
          runtime: contextRuntime,
          editMode: isEditMode,
          escape: escHtml,
          displayText,
          helpers: COMPONENT_DEV_HELPERS,
          createElement: COMPONENT_DEV_HELPERS.createElement,
          refresh: () => {
            if (isComponentOnly) {
              const frame = document.getElementById('kds-component-frame');
              const contentEl = frame?.querySelector('.el-content');
              if (contentEl) { buildElementContent(el, contentEl); syncLiveBindings(); }
              return;
            }
            renderArtboard();
          },
          toast: (message, duration) => showToast(String(message || ''), duration),
          renderLegacy: () => renderLegacyElementInner(el, container)
        };
        const renderer = definition?.render || renderLegacyElementInner;
        return renderer(el, container, context);
      }

      function renderLegacyElementInner(el, container) {
        const d = el.data || {};
        const rt = ensureRuntime(el);
        container.innerHTML = '';

        // ---- BASIC ELEMENTS ----
        if (el.type === 'text' || el.type === 'pill') {
          const div = document.createElement('div');
          const hasRich = !!(d.html && HAS_RICH_TAG_RE.test(d.html));
          div.className = `w-full h-full ${hasRich ? '' : 'whitespace-pre-wrap '}break-words outline-none flex flex-col justify-center`;
          div.style.textAlign = el.style.textAlign || 'left';
          if (hasRich) div.innerHTML = displayRichHtml(d.html);
          else div.textContent = displayText(d.text);
          div.dataset.inlineText = 'true';
          container.appendChild(div);
          return;
        }

        if (el.type === 'rect' || el.type === 'circle') {
          const div = document.createElement('div');
          const hasRich = !!(d.html && HAS_RICH_TAG_RE.test(d.html));
          div.className = `w-full h-full flex ${hasRich ? 'flex-col justify-center' : 'items-center justify-center whitespace-pre-wrap'} break-words outline-none`;
          div.style.textAlign = el.style.textAlign || 'center';
          if (hasRich) div.innerHTML = displayRichHtml(d.html);
          else div.textContent = displayText(d.text);
          div.dataset.inlineText = 'true';
          container.appendChild(div);
          return;
        }

        if (el.type === 'shape') {
          const shapeKind = d.shapeKind || 'rect';
          const hollow = !!d.hollow || !el.style.bg;
          const fill = hollow ? 'none' : (token(el.style.bg, el.style.bgRole) || 'var(--accent-orange)');
          const stroke = token(el.style.border, el.style.borderRole) || 'var(--ink-black)';
          const sw = Math.max(0, el.style.borderWidth ?? 2.5);
          const lineStyle = d.lineStyle || 'solid';
          const dash = lineStyle === 'dashed' ? `${Math.max(4, sw * 3.2)},${Math.max(3, sw * 2.2)}`
                     : lineStyle === 'dotted' ? `0.5,${Math.max(4, sw * 2.4)}` : '';
          const svg = buildShapeSvgMarkup(shapeKind, {
            fill,
            stroke,
            strokeWidth: sw,
            hollow,
            dasharray: dash,
            cornerRadiusPx: el.style?.cornerRadiusTouched ? Number(el.style.radius ?? 0) : null,
            stageW: el.w,
            stageH: el.h,
            uidSuffix: el.id
          });
          const hasRich = !!(d.html && HAS_RICH_TAG_RE.test(d.html));
          const textAlign = el.style.textAlign || (shapeKind === 'swimlane' ? 'left' : 'center');
          const textWrapCls = shapeKind === 'swimlane'
            ? 'relative w-full flex items-center px-3.5 py-2'
            : 'relative w-full h-full flex flex-col justify-center';
          container.innerHTML = `<div class="relative w-full h-full">${svg}<div data-inline-text="true" class="${textWrapCls} ${hasRich ? '' : 'whitespace-pre-wrap '}break-words outline-none" style="padding:${el.style.padding ?? 12}px;text-align:${textAlign};"></div></div>`;
          const txtDiv = container.querySelector('[data-inline-text]');
          if (txtDiv) {
            if (hasRich) txtDiv.innerHTML = displayRichHtml(d.html);
            else txtDiv.textContent = displayText(d.text ?? '');
          }
          return;
        }

        if (el.type === 'triangle') {
          const fill = token(el.style.bg) || 'var(--accent-orange)';
          const stroke = token(el.style.border) || 'var(--ink-black)';
          const sw = el.style.borderWidth ?? 2;
          container.innerHTML = buildShapeSvgMarkup('triangle', { fill, stroke, strokeWidth: sw, hollow: !el.style.bg, dasharray: '', uidSuffix: el.id });
          return;
        }

        if (el.type === 'arrow') {
          const stroke = token(el.style.border) || 'var(--ink-black)';
          const accent = token(el.style.color) || 'var(--accent-orange)';
          const sw = Math.max(1.5, el.style.borderWidth ?? 3);
          const slideRef = renderSlideOverride || getCurrentSlide();
          const anchoredPts = computeConnectorPts(el, slideRef);
          const freePts = !anchoredPts ? getArrowStagePts(el) : null;
          if (freePts) syncArrowBoxFromPts(el);
          const localPts = anchoredPts || {
            x1: Math.round(freePts.x1 - el.x),
            y1: Math.round(freePts.y1 - el.y),
            x2: Math.round(freePts.x2 - el.x),
            y2: Math.round(freePts.y2 - el.y)
          };
          const curve = d.curve || 'straight';
          const lineStyle = d.lineStyle || 'solid';
          const headEnd = d.headEnd || 'arrow';
          const headStart = d.headStart || 'none';
          const dashAttr = lineStyle === 'dashed' ? `stroke-dasharray="${(sw * 3.4).toFixed(1)},${(sw * 2.4).toFixed(1)}"`
                         : lineStyle === 'dotted' ? `stroke-dasharray="0.5,${(sw * 2.4).toFixed(1)}"` : '';
          const lbl = d.label ? escHtml(d.label) : '';
          const headSize = clamp(Number(d.headSize) || Math.max(18, sw * 5), 8, 64);
          const headMarkup = (hx, hy, ang, kind, col) => {
            if (!kind || kind === 'none') return '';
            const color = escHtml(col), u = { x: Math.cos(ang), y: Math.sin(ang) }, n = { x: -Math.sin(ang), y: Math.cos(ang) };
            const L = headSize, half = Math.max(3, L * 0.38);
            const pt = (x, y) => `${x.toFixed(1)},${y.toFixed(1)}`;
            const base = { x: hx - u.x * L, y: hy - u.y * L };
            const left = { x: base.x + n.x * half, y: base.y + n.y * half };
            const right = { x: base.x - n.x * half, y: base.y - n.y * half };
            if (kind === 'dot') return `<circle cx="${hx}" cy="${hy}" r="${Math.max(3, L * 0.34).toFixed(1)}" fill="${color}"/>`;
            if (kind === 'open') return `<polyline points="${pt(left.x,left.y)} ${pt(hx,hy)} ${pt(right.x,right.y)}" fill="none" stroke="${color}" stroke-width="${Math.max(2, sw)}" stroke-linecap="round" stroke-linejoin="round"/>`;
            if (kind === 'diamond') {
              const rear = { x: hx - u.x * L * 1.6, y: hy - u.y * L * 1.6 };
              return `<polygon points="${pt(hx,hy)} ${pt(left.x,left.y)} ${pt(rear.x,rear.y)} ${pt(right.x,right.y)}" fill="${color}"/>`;
            }
            if (kind === 'square') {
              const rear = { x: base.x - u.x * L * 0.28, y: base.y - u.y * L * 0.28 };
              const rearL = { x: rear.x + n.x * half, y: rear.y + n.y * half }, rearR = { x: rear.x - n.x * half, y: rear.y - n.y * half };
              return `<polygon points="${pt(left.x,left.y)} ${pt(right.x,right.y)} ${pt(rearR.x,rearR.y)} ${pt(rearL.x,rearL.y)}" fill="${color}"/>`;
            }
            if (kind === 'bar') return `<line x1="${left.x.toFixed(1)}" y1="${left.y.toFixed(1)}" x2="${right.x.toFixed(1)}" y2="${right.y.toFixed(1)}" stroke="${color}" stroke-width="${Math.max(2, sw)}" stroke-linecap="round"/>`;
            return `<polygon points="${pt(hx,hy)} ${pt(left.x,left.y)} ${pt(right.x,right.y)}" fill="${color}"/>`;
          };
          const W = Math.max(36, el.w), H = Math.max(36, el.h);
          const { x1, y1, x2, y2 } = localPts;
          let pathD = `M ${x1} ${y1} L ${x2} ${y2}`;
          let txStart = x2, tyStart = y2, txEnd = x1, tyEnd = y1;
          if (curve === 'curved') {
            const dx = x2 - x1, dy = y2 - y1;
            const len = Math.max(1, Math.hypot(dx, dy));
            const ux = dx / len, uy = dy / len;
            const nx = -uy, ny = ux;
            const defaultBend = -clamp(len * 0.18, 24, 96);
            const bend = Number.isFinite(Number(d.bend)) ? clamp(Number(d.bend), -160, 160) : defaultBend;
            const handle = Math.min(len * 0.46, Math.max(10, len * 0.34));
            const c1x = x1 + ux * handle + nx * bend;
            const c1y = y1 + uy * handle + ny * bend;
            const c2x = x2 - ux * handle + nx * bend;
            const c2y = y2 - uy * handle + ny * bend;
            pathD = `M ${x1} ${y1} C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${x2} ${y2}`;
            txStart = c1x; tyStart = c1y; txEnd = c2x; tyEnd = c2y;
          } else if (curve === 'elbow') {
            const dx = x2 - x1, dy = y2 - y1;
            if (Math.abs(dx) >= Math.abs(dy)) {
              const mx = Math.round((x1 + x2) / 2);
              pathD = `M ${x1} ${y1} L ${mx} ${y1} L ${mx} ${y2} L ${x2} ${y2}`;
              txStart = mx; tyStart = y1; txEnd = mx; tyEnd = y2;
            } else {
              const my = Math.round((y1 + y2) / 2);
              pathD = `M ${x1} ${y1} L ${x1} ${my} L ${x2} ${my} L ${x2} ${y2}`;
              txStart = x1; tyStart = my; txEnd = x2; tyEnd = my;
            }
          }
          const angEnd = Math.atan2(y2 - tyEnd, x2 - txEnd);
          const angStart = Math.atan2(y1 - tyStart, x1 - txStart);
          const midX = ((x1 + x2) / 2).toFixed(1), midY = ((y1 + y2) / 2).toFixed(1);
          container.innerHTML = `
            <div class="relative w-full h-full">
              <svg viewBox="0 0 ${W} ${H}" class="w-full h-full overflow-visible">
                <path d="${pathD}" fill="none" stroke="transparent" stroke-width="${Math.max(16, sw + 10)}"/>
                <path d="${pathD}" fill="none" stroke="${escHtml(stroke)}" stroke-width="${sw}" ${dashAttr} stroke-linecap="round" stroke-linejoin="round"/>
                ${headMarkup(x1, y1, angStart, headStart, accent)}
                ${headMarkup(x2, y2, angEnd, headEnd, accent)}
              </svg>
              ${lbl ? `<div class="absolute -translate-x-1/2 -translate-y-1/2 px-2 py-0.5 rounded bg-cream border border-obsidian font-mono-code text-[10px] font-bold whitespace-nowrap shadow-sm" style="left:${midX}px;top:${midY}px;">${lbl}</div>` : ''}
            </div>`;
          return;
        }

        if (el.type === 'divider') {
          const bar = document.createElement('div');
          bar.className = 'w-full h-full flex items-center kds-el-divider-wrap';
          const divCol = escHtml(el.style.bg || 'var(--accent-orange)');
          bar.style.setProperty('--kds-div-color', divCol);
          bar.innerHTML = `<div class="kds-el-divider-line w-full rounded-full" style="height:max(4px, 45%); background:${divCol}"></div>`;
          container.appendChild(bar);
          return;
        }

        // ---- 1. QUIZ / LIVE POLL ----
        /* quiz-poll renderer extracted to renderQuizPollComponent */

        // ---- 2. SLIDER / LIVE CALCULATOR (BOUND TO {{vars}}) ----
        /* slider-calc renderer extracted to renderSliderCalcComponent */

        // ---- 3. CLICKABLE HOTSPOT / REVEAL ----
        /* hotspot-reveal renderer extracted to renderHotspotRevealComponent */

        // ---- 4. FLASHCARD / 3D FLIP CARD ----
        /* flip-card renderer extracted to renderFlipCardComponent */

        // ---- 5. DRAG & MATCH ACTIVITY ----
        /* drag-match renderer extracted to renderDragMatchComponent */

        // ---- 6. TIMELINE / INTERACTIVE STEPPER ----
        /* timeline-stepper renderer extracted to renderTimelineStepperComponent */

        // ---- 7. IMAGE / VIDEO / EMBED MEDIA BLOCK ----
        /* media-block renderer extracted to renderMediaBlockComponent */

        // ---- 8. BEFORE / AFTER COMPARE SLIDER (TEXT OR IMAGE) ----
        /* diff-slider renderer extracted to renderDiffSliderComponent */

        // ---- 9. MULTI-VIEW TABBED CONTAINER ----
        /* tabbed-view renderer extracted to renderTabbedViewComponent */

        // ---- 10. INTERACTIVE DECK INDEX GRID ----
        /* index-grid renderer extracted to renderIndexGridComponent */

        // ---- 11. INTERACTIVE CHART (BAR / LINE / DONUT SVG) ----
        /* chart-block renderer extracted to renderChartBlockComponent */

        // ---- X-Y DATA GRAPH (hand-entered points) ----
        /* data-graph renderer extracted to renderDataGraphComponent */

        // ---- 13. FUNCTION GRAPH: plot y = f(x) with live parameter sliders, trace, tangent, roots & intersections ----
        /* graph-plot renderer extracted to renderGraphPlotComponent */

        // ---- 14. NETWORK GRAPH: nodes & edges, explore connections, drag nodes, shortest path ----
        /* network-graph renderer extracted to renderNetworkGraphComponent */

        // ---- 12. INTERACTIVE SEARCHABLE & SORTABLE TABLE ----
        /* table-block renderer extracted to renderTableBlockComponent */

        /* code-walk renderer extracted to renderCodeWalkComponent */

        // ---- LEGACY V5 IMPORT FALLBACK ----
        if (LEGACY_TYPES.has(el.type)) {
          container.innerHTML = `<div class="w-full h-full flex flex-col items-center justify-center p-4 text-center font-mono-code text-xs text-muted bg-soft rounded-lg border border-dashed border-obsidian">Legacy v5 block (${escHtml(el.type)}). Replace with a universal block from the left panel.</div>`;
        }
      }

      /* ----------------------------------------------------------------------
         9. RENDER SLIDE STAGE, SELECTION BOX, CONTEXT BAR, FILMSTRIP & LAYERS
         ---------------------------------------------------------------------- */
      function renderArtboard() {
        const slide = getCurrentSlide();
        if (!slide) return;

        applyPresentationThemeLayers(artboard, deck.theme, {
          scopeId: 'ab',
          includeLayoutGrid: isEditMode && !isFullView && !isPlayerOnly,
          allowMotion: true,
          slideBgOverride: slide.bg || '',
        });
        artboardElements.replaceChildren();
        renderedElementNodes.clear();

        // Settle connector geometry first so each node's box is correct on the first paint.
        const elementsById = new Map(slide.elements.map(item => [item.id, item]));
        slide.elements.forEach(el => {
          if (el.type !== 'arrow') return;
          if (el.data?.fromId && el.data?.toId && computeConnectorPts(el, slide, elementsById)) return;
          getArrowStagePts(el); syncArrowBoxFromPts(el);
        });
        const sorted = [...slide.elements].sort((a, b) => (a.z || 0) - (b.z || 0));
        const backgroundCandidates = slide.elements
          .filter(item => item.style?.bg)
          .sort((a, b) => (b.z || 1) - (a.z || 1));
        const fragment = document.createDocumentFragment();
        try {
          sorted.forEach(el => {
            const node = document.createElement('div');
            node.className = 'el-node';
            node.dataset.elId = el.id;
            node.dataset.elType = el.type;
            if (selectedIds.has(el.id)) node.classList.add('is-selected');
            if (connectModeState?.fromId === el.id) node.classList.add('is-connect-src');
            if (el.locked) node.classList.add('is-locked');
            if (el.id === testingId) node.classList.add('is-testing');
            if (el.id === editingTextId) node.classList.add('is-editing-text');
            if (el.actions && el.actions.length) node.classList.add('has-actions');
            if (Number(el.step) > 0) {
              node.classList.add('has-step');
              node.dataset.step = `STEP ${Number(el.step)}`;
            }
            if (isEditMode && el.startHidden) node.classList.add('starts-hidden');
            if (!isEditMode && !isShownNow(el)) node.style.display = 'none';

            applyElementBoxStyle(node, el, slide, backgroundCandidates);

            const content = document.createElement('div');
            content.className = 'el-content w-full h-full';
            buildElementContent(el, content);
            node.appendChild(content);
            fragment.appendChild(node);
            renderedElementNodes.set(el.id, node);
          });
        } finally {
          // Preserve already-built elements if one malformed block throws during rendering.
          artboardElements.appendChild(fragment);
        }

        updateSelectionOverlay();
      }

      function applyElementBoxStyle(node, el, slideContext = null, backgroundCandidates = null) {
        const fitNode = node.querySelector('.el-fit');
        if (fitNode) applyFit(fitNode, el);
        const st = { ...(el.style || {}) }, s = st;
        const roleKeyMap = { bg: 'bgRole', color: 'colorRole', border: 'borderRole' };
        ['bg', 'color', 'border'].forEach(k => {
          const r = st[roleKeyMap[k]];
          if (st[k] || (r && r !== 'fixed')) st[k] = token(st[k], r);
        });
        node.style.left = `${el.x}px`;
        node.style.top = `${el.y}px`;
        node.style.width = `${el.w}px`;
        node.style.height = `${el.h}px`;
        node.style.zIndex = String(el.z || 1);
        node.style.transform = `rotate(${el.rot || 0}deg)`;
        node.style.opacity = String(st.opacity ?? 1);

        const useTs = !!deck.theme?.themeStudio;
        const baseFs = Number(st.fontSize) || 16;
        const isMonoRole = st.fontFamily === 'JetBrains Mono' || el.type === 'pill' || el.type === 'code-walk';
        const isHeadingRole = !isMonoRole && el.type === 'text' && (baseFs >= 28 || (Number(st.fontWeight || 500) >= 700 && baseFs >= 22));
        const typoRole = isMonoRole ? 'mono' : isHeadingRole ? 'heading' : 'body';
        if (useTs) node.dataset.typoRole = typoRole;
        else delete node.dataset.typoRole;

        const tsFontFamily = (st.fontFixed || !useTs)
          ? `'${st.fontFamily || 'Space Grotesk'}', sans-serif`
          : (typoRole === 'mono'
              ? 'var(--ts-mono-font, \'JetBrains Mono\', ui-monospace, monospace)'
              : typoRole === 'heading'
                ? 'var(--ts-heading-font, \'Space Grotesk\', system-ui, sans-serif)'
                : 'var(--ts-body-font, \'Space Grotesk\', system-ui, sans-serif)');
        const tsFontSize = (st.fontFixed || !useTs || typoRole === 'mono')
          ? `${baseFs}px`
          : (typoRole === 'heading'
              ? `calc(${baseFs}px * var(--ts-heading-scale, 1))`
              : `calc(${baseFs}px * var(--ts-body-scale, 1))`);
        const tsFontWeight = (defaultW) => (st.weightFixed || !useTs || typoRole === 'mono')
          ? String(st.fontWeight || defaultW)
          : (typoRole === 'heading'
              ? `var(--ts-heading-weight, ${st.fontWeight || defaultW})`
              : `var(--ts-body-weight, ${st.fontWeight || defaultW})`);
        const tsLineHeight = (defaultLh) => (st.lineHeightFixed || !useTs)
          ? String(st.lineHeight || defaultLh)
          : `var(--ts-line-height, ${st.lineHeight || defaultLh})`;

        if (el.type === 'triangle' || el.type === 'arrow' || el.type === 'divider' || el.type === 'shape') {
          node.style.backgroundColor = 'transparent';
          node.style.border = 'none';
          node.style.boxShadow = 'none';
          node.style.filter = st.shadow ? (useTs ? 'drop-shadow(var(--card-shadow) var(--card-shadow) 0px var(--ink-black))' : 'drop-shadow(var(--card-shadow) var(--card-shadow) 0px var(--ink-black))') : 'none';
          node.style.padding = '0';
          node.style.color = st.color || 'var(--ink-black)';
          node.style.fontFamily = tsFontFamily;
          node.style.fontSize = tsFontSize;
          node.style.fontWeight = tsFontWeight(700);
          node.style.fontStyle = st.italic ? 'italic' : 'normal';
          node.style.textDecoration = st.underline ? 'underline' : 'none';
          node.style.lineHeight = tsLineHeight(1.25);
        } else {
          node.style.filter = 'none';
          node.style.backgroundColor = st.bg || 'transparent';
          node.style.color = st.color || 'var(--ink-black)';
          const isExplicitShapeRadius = el.type === 'circle' || Number(st.radius) >= 900 || !!st.cornerRadiusTouched;
          node.style.borderRadius = el.type === 'circle'
            ? '9999px'
            : (!isExplicitShapeRadius && !st.geometryFixed && Number(st.radius ?? 0) > 0)
              ? (useTs ? 'var(--ts-radius, ' : 'var(--card-radius, ') + `${st.radius ?? 0}px)`
              : `${st.radius ?? 0}px`;
          node.style.border = (st.borderWidth > 0)
            ? (useTs && !st.geometryFixed
                ? `var(--ts-border-width, ${st.borderWidth}px) solid ${st.border || 'var(--ink-black)'}`
                : `${st.borderWidth}px solid ${st.border || 'var(--ink-black)'}`)
            : 'none';
          node.style.boxShadow = st.shadow
            ? (useTs && !st.geometryFixed
                ? 'var(--ts-shadow, var(--card-shadow) var(--card-shadow) 0px var(--ink-black))'
                : 'var(--card-shadow) var(--card-shadow) 0px var(--ink-black)')
            : 'none';
          node.style.padding = (useTs && !st.geometryFixed && Number(st.padding ?? 0) > 0)
            ? `calc(${st.padding ?? 0}px * var(--ts-spacing-scale, 1))`
            : `${st.padding ?? 0}px`;
          node.style.fontFamily = tsFontFamily;
          node.style.fontSize = tsFontSize;
          node.style.fontWeight = tsFontWeight(500);
          node.style.fontStyle = st.italic ? 'italic' : 'normal';
          node.style.textDecoration = st.underline ? 'underline' : 'none';
          node.style.lineHeight = tsLineHeight(1.3);
        }

        // text styling and effects
        node.style.textDecoration = [s.underline && 'underline', s.strike && 'line-through'].filter(Boolean).join(' ') || 'none';
        node.style.textTransform = s.textCase || '';
        node.style.letterSpacing = s.letterSpacing
          ? s.letterSpacing + 'em'
          : (useTs && typoRole === 'heading' && !st.letterSpacingFixed ? 'var(--ts-letter-spacing, -0.02em)' : '');
        const c = s.color || '#121212';
        node.style.textShadow = { shadow: '3px 3px 0 #0005', lift: '0 8px 18px #0006', glow: `0 0 14px ${c}` }[s.effect] || '';
        node.style.webkitTextStroke = s.effect === 'outline' ? `1.5px ${c}` : '';
        node.style.webkitTextFillColor = s.effect === 'outline' ? 'transparent' : '';
        if (s.effect === 'highlight') node.style.backgroundColor = '#FFE45C';
        if (s.anim) node.dataset.anim = s.anim;

        // keep grey captions and accent badges readable
        {
        const t = deck.theme, up = v => String(v || '').toUpperCase();
        const themeBg = !s.bg || [up(t.cream), up(t.border)].includes(up(s.bg));
        if (up(s.color) === '#5A554D' && themeBg) node.style.color = 'color-mix(in srgb, var(--ink-black) 80%, var(--bg-cream))';
        const low = ratio(t.black, t.orange) < 4.5;
        if (low && up(s.bg) === up(t.black) && up(s.color) === up(t.orange)) node.style.color = 'var(--bg-cream)';
        }

        // contrast guard
        ['--bg-cream', '--ink-black', '--ink-muted', '--surface-border', '--surface-soft', '--accent-orange'].forEach(v => node.style.removeProperty(v));
        if (['triangle', 'arrow', 'divider'].includes(el.type)) return;   // no text to protect
        const isShape = el.type === 'shape';
        const effectiveShapeBg = isShape && !el.data?.hollow ? st.bg : null;
        const slide = slideContext || deck.slides.find(sl => sl.elements?.includes(el));
        const x = el.x + el.w / 2, y = el.y + el.h / 2;
        const ownZ = el.z || 1;
        let under = null;
        if (backgroundCandidates) {
          // Candidates are already sorted from highest to lowest z for this render.
          for (const other of backgroundCandidates) {
            if (other === el || (other.z || 1) >= ownZ) continue;
            if (x >= other.x && x <= other.x + other.w && y >= other.y && y <= other.y + other.h) {
              under = other;
              break;
            }
          }
        } else {
          // Allocation-free fallback for live resize/drag updates outside a full render.
          let bestZ = -Infinity;
          for (const other of slide?.elements || []) {
            const otherZ = other.z || 1;
            if (other === el || otherZ >= ownZ || otherZ <= bestZ || !other.style?.bg) continue;
            if (x >= other.x && x <= other.x + other.w && y >= other.y && y <= other.y + other.h) {
              under = other;
              bestZ = otherZ;
            }
          }
        }
        const bg = [isShape ? effectiveShapeBg : st.bg, token(under?.style.bg, under?.style.bgRole), token(slide?.bg, slide?.bgRole), deck.theme.cream].find(solid);
        const rawFg = st.color || deck.theme.black;
        const isAccentText = String(st.color || '').toUpperCase() === String(deck.theme.orange || '').toUpperCase();
        const fgCandidate = isAccentText && !solid(isShape ? effectiveShapeBg : st.bg)
          ? (ratio(deck.theme.orange, bg) >= 4.5 ? deck.theme.orange : (ratio(mix(deck.theme.orange, deck.theme.black, 0.7), bg) >= 4.5 ? mix(deck.theme.orange, deck.theme.black, 0.7) : readable(deck.theme.orange, bg)))
          : rawFg;
        const bgUp = String(bg || '').trim().toUpperCase();
        const isBrandOrangeBg = bgUp === '#FF5500' || bgUp === '#F50' || /^RGB\(\s*255\s*,\s*85\s*,\s*0\s*\)$/i.test(bgUp);
        const isLightFg = /^#(FFFFFF|FFF|FBF7F0)$/i.test(String(fgCandidate || '').trim());
        const fg = (isBrandOrangeBg && isLightFg && ratio(fgCandidate, bg) >= 3.0)
          ? fgCandidate
          : readable(fgCandidate, bg);
        node.style.color = fg;
        if (isShape || !solid(st.bg)) return;
        const set = (k, v) => node.style.setProperty(k, v);
        set('--bg-cream', bg); set('--ink-black', fg); set('--ink-muted', muted(fg, bg));
        set('--surface-border', mix(fg, bg, .2)); set('--surface-soft', mix(fg, bg, .08));
        if (ratio(deck.theme.orange, bg) < 3) set('--accent-orange', fg);
        const matchesThemeBg = String(bg || '').toUpperCase() === String(deck.theme.cream || '').toUpperCase();
        const cardVizPalette = computeVizSeriesPalette(deck.theme.orange, fg, bg, matchesThemeBg ? deck.theme.vizPalette : undefined);
        cardVizPalette.forEach((col, idx) => set(`--viz-series-${idx + 1}`, col));
      }

      /* Shared trusted declarative renderer for Visual Builder, saved custom components, and standalone component exports. */
      function runSafeDeclarativeAction(action, rt, parts = []) {
        const ran = declarativeHelpers?.evaluateDeclarativeAction?.(action, rt, parts) || false;
        if (ran && action?.variable && ['increment', 'decrement', 'set-variable', 'toggle-variable'].includes(action.type)) {
          parts.forEach(part => {
            if (part.type === 'text' && part.bind === action.variable) delete rt.textOverrides[part.id];
          });
        }
        return ran;
      }

      function createDeclarativeRuntime(element) {
        const data = element?.data || {};
        const variables = Object.create(null);
        (data.variables || []).forEach(v => {
          if (v && typeof v.name === 'string' && !['__proto__', 'constructor', 'prototype'].includes(v.name)) {
            variables[v.name] = v.value;
          }
        });
        const visibility = Object.create(null);
        (data.elements || []).forEach(part => { if (part?.hidden && part.id) visibility[part.id] = false; });
        return { visibility, textOverrides: Object.create(null), variables, values: Object.create(null), message: '' };
      }

      function renderDeclarativeVisualBlock(element, container, ctx) {
        const ROLE_CSS = visualBuilderHelpers.THEME_ROLE_CSS;
        const roleCss = (role, fb, fallbackVar = 'transparent') => {
          if (role && Object.prototype.hasOwnProperty.call(ROLE_CSS, role)) return ROLE_CSS[role];
          if (!fb) return fallbackVar;
          const clean = fb === 'transparent' ? 'transparent' : sanitizeSafeColor(fb);
          return clean || fallbackVar;
        };
        const interp = (text, vars) => {
          const s = String(text ?? '');
          if (!s.includes('{{')) return s;
          return s.replace(/\{\{\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*\}\}/g, (m, k) => (
            vars && Object.prototype.hasOwnProperty.call(vars, k) ? (vars[k] === undefined || vars[k] === null ? '' : String(vars[k])) : m
          ));
        };
        const actionsOf = (p) => Array.isArray(p.actions) && p.actions.length ? p.actions : (p.action ? [p.action] : []);
        const safeData = element?.data || {};
        const rt = ctx.runtime || {};
        const parts = Array.isArray(safeData.elements) ? safeData.elements : [];
        rt.visibility = rt.visibility || Object.create(null);
        rt.textOverrides = rt.textOverrides || Object.create(null);
        rt.variables = rt.variables || Object.create(null);
        rt.values = rt.values || Object.create(null);
        (safeData.variables || []).forEach(v => {
          if (v && typeof v.name === 'string' && !['__proto__', 'constructor', 'prototype'].includes(v.name) && !(v.name in rt.variables)) {
            rt.variables[v.name] = v.value;
          }
        });
        parts.forEach(p => { if (p?.id && rt.visibility[p.id] === undefined && p.hidden) rt.visibility[p.id] = false; });

        const root = document.createElement('div');
        root.dataset.kdsDeclRoot = '1';
        const scaleW = Math.max(1, Number(safeData.width) || 800), scaleH = Math.max(1, Number(safeData.height) || 450);
        const instW = Math.max(24, Number(element?.w) || Number(container?.clientWidth) || scaleW);
        const instH = Math.max(24, Number(element?.h) || Number(container?.clientHeight) || scaleH);
        const initialScale = Math.max(0.4, Math.min(2.2, Math.min(instW / scaleW, instH / scaleH)));
        root.style.cssText = 'position:relative;width:100%;height:100%;overflow:hidden;box-sizing:border-box;font-family:inherit;color:var(--ink-black);';
        root.style.setProperty('--kds-decl-scale', initialScale.toFixed(3));

        if (safeData.title || safeData.subtitle) {
          const heading = document.createElement('div');
          heading.style.cssText = 'position:absolute;left:2%;right:2%;top:2%;z-index:1001;pointer-events:none;padding:calc(4px * var(--kds-decl-scale,1)) calc(8px * var(--kds-decl-scale,1));background:color-mix(in srgb,var(--bg-cream) 92%,transparent);color:var(--ink-black);border-radius:calc(6px * var(--kds-decl-scale,1));';
          if (safeData.title) { const title = document.createElement('div'); title.textContent = interp(safeData.title, rt.variables); title.style.cssText = 'font-size:clamp(10px,calc(15px * var(--kds-decl-scale,1)),32px);font-weight:800;line-height:1.2'; heading.appendChild(title); }
          if (safeData.subtitle) { const sub = document.createElement('div'); sub.textContent = interp(safeData.subtitle, rt.variables); sub.style.cssText = 'font-size:clamp(8px,calc(11px * var(--kds-decl-scale,1)),24px);color:var(--ink-muted)'; heading.appendChild(sub); }
          root.appendChild(heading);
        }

        const has = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
        const rawTextFor = p => has(rt.textOverrides, p.id) ? rt.textOverrides[p.id] : (p.type === 'text' && p.bind && !String(p.text || '').includes('{{') ? (rt.variables[p.bind] ?? p.text ?? '') : (p.text ?? ''));
        const refreshAll = () => { if (typeof ctx.refresh === 'function') ctx.refresh(); };
        const runActions = p => {
          let anyRan = false;
          actionsOf(p).forEach(act => { if (runSafeDeclarativeAction(act, rt, parts)) anyRan = true; });
          if (anyRan) refreshAll();
        };

        parts.forEach(p => {
          if (!p || !p.id || rt.visibility[p.id] === false) return;
          const isCircle = p.type === 'shape' && p.shapeKind === 'circle';
          const isPill = p.type === 'shape' && p.shapeKind === 'pill';
          const isDiamond = p.type === 'shape' && p.shapeKind === 'diamond';
          const node = document.createElement(p.type === 'button' ? 'button' : 'div');
          if (p.type === 'button') node.type = 'button';
          node.dataset.visualPart = p.id;
          const rawFs = Math.max(8, Math.min(120, Number(p.fontSize) || 16));
          const rawBw = Math.max(0, Math.min(24, Number(p.borderWidth) || 0));
          const rawRad = Math.max(0, Number(p.radius) || 0);
          Object.assign(node.style, {
            position: 'absolute',
            left: (Number(p.x || 0) / scaleW * 100) + '%',
            top: (Number(p.y || 0) / scaleH * 100) + '%',
            width: (Number(p.w || 100) / scaleW * 100) + '%',
            height: (Number(p.h || 40) / scaleH * 100) + '%',
            boxSizing: 'border-box',
            overflow: 'hidden',
            display: 'flex',
            alignItems: 'center',
            justifyContent: p.align === 'left' ? 'flex-start' : p.align === 'right' ? 'flex-end' : 'center',
            padding: (p.type === 'image' || p.type === 'divider' || p.type === 'progress' || p.type === 'toggle' || p.type === 'slider')
              ? '0'
              : 'calc(8px * var(--kds-decl-scale, 1)) calc(12px * var(--kds-decl-scale, 1))',
            margin: '0',
            fontFamily: 'inherit',
            fontSize: `clamp(9px, calc(${rawFs}px * var(--kds-decl-scale, 1)), ${Math.round(rawFs * 2.2)}px)`,
            fontWeight: p.bold ? '800' : '500',
            textAlign: (p.align === 'left' || p.align === 'right') ? p.align : 'center',
            color: roleCss(p.colorRole, p.color, 'var(--theme-ink, var(--ink-black))'),
            background: roleCss(p.bgRole, p.bg, 'var(--theme-surface-soft, var(--surface-soft))'),
            border: rawBw > 0
              ? `max(1px, calc(${rawBw}px * var(--kds-decl-scale, 1))) solid ${roleCss(p.borderRole, p.border, 'transparent')}`
              : '0 solid transparent',
            borderRadius: isCircle ? '9999px' : isPill ? '999px' : `calc(${rawRad}px * var(--kds-decl-scale, 1))`,
            clipPath: isDiamond ? 'polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)' : '',
            cursor: p.type === 'button' ? 'pointer' : 'default',
            textDecoration: 'none',
          });
          if (p.type === 'image') {
            const cleanSrc = safeImgSrc(p.src || '');
            if (cleanSrc) {
              const img = document.createElement('img');
              img.src = cleanSrc;
              img.alt = String(p.alt || '');
              img.style.cssText = 'width:100%;height:100%;object-fit:cover';
              img.onerror = () => {
                img.replaceWith(Object.assign(document.createElement('div'), { textContent: p.alt || 'Image unavailable', style: 'font-size:11px;opacity:.65;padding:8px;text-align:center' }));
              };
              node.appendChild(img);
            }
          } else if (p.type === 'divider') {
            // pure rule
          } else if (p.type === 'input') {
            const input = document.createElement('input'); input.type = 'text'; input.placeholder = String(p.placeholder || '');
            input.value = String(rt.values[p.id] ?? (p.bind ? rt.variables[p.bind] ?? '' : '') ?? p.value ?? '');
            input.style.cssText = 'width:100%;height:100%;min-width:0;border:0;outline:none;background:transparent;color:inherit;font:inherit;padding:0 6px';
            input.addEventListener('input', () => {
              rt.values[p.id] = input.value;
              if (p.bind) { rt.variables[p.bind] = input.value; refreshAll(); }
            });
            node.appendChild(input);
          } else if (p.type === 'slider') {
            const mn = Number(p.min ?? 0), mx = Number(p.max ?? 100);
            const val = Number(rt.values[p.id] ?? (p.bind ? rt.variables[p.bind] ?? p.value ?? mn : p.value ?? mn));
            const wrap = document.createElement('div'); wrap.style.cssText = 'width:100%;display:grid;gap:4px;padding:4px 8px;box-sizing:border-box';
            const top = document.createElement('div'); top.style.cssText = 'display:flex;justify-content:space-between;align-items:center;font-size:0.9em;gap:6px';
            const lbl = document.createElement('span'); lbl.textContent = interp(rawTextFor(p), rt.variables) || 'Slider';
            const num = document.createElement('span'); num.textContent = String(val); num.style.fontVariantNumeric = 'tabular-nums';
            top.append(lbl, num);
            const input = document.createElement('input'); input.type = 'range'; input.min = String(mn); input.max = String(mx); input.value = String(val);
            input.style.cssText = 'width:100%;margin:0;accent-color:' + roleCss(p.colorRole, p.color, 'var(--theme-accent, var(--accent-orange))');
            input.addEventListener('input', () => {
              const n = Number(input.value); rt.values[p.id] = n; num.textContent = String(n);
              if (p.bind) { rt.variables[p.bind] = n; refreshAll(); }
            });
            wrap.append(top, input); node.style.color = 'var(--ink-black)'; node.appendChild(wrap);
          } else if (p.type === 'progress') {
            const mn = Number(p.min ?? 0), mx = Math.max(mn + 0.0001, Number(p.max ?? 100));
            const val = Number((p.bind && p.bind in rt.variables) ? rt.variables[p.bind] : (p.value ?? mn));
            const pct = Math.max(0, Math.min(100, ((val - mn) / (mx - mn)) * 100));
            const trackBg = roleCss(p.bgRole, p.bg, 'var(--theme-surface-soft, var(--surface-soft))');
            const trackBorder = `${Math.max(0, Number(p.borderWidth) || 0)}px solid ${roleCss(p.borderRole, p.border, 'transparent')}`;
            const trackRadius = `${Math.max(4, Number(p.radius) || 999)}px`;
            node.style.background = 'transparent';
            node.style.border = '0';
            node.style.borderRadius = '0';
            node.style.overflow = 'visible';
            const wrap = document.createElement('div');
            wrap.style.cssText = 'width:100%;height:100%;display:flex;flex-direction:column;justify-content:center;gap:6px;box-sizing:border-box';
            const txt = document.createElement('div');
            txt.style.cssText = 'width:100%;display:flex;justify-content:space-between;align-items:baseline;gap:8px;font-size:inherit;font-weight:inherit;color:var(--ink-black);line-height:1.15';
            const lSpan = document.createElement('span'); lSpan.textContent = interp(rawTextFor(p), rt.variables) || 'Progress';
            lSpan.style.cssText = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
            const pSpan = document.createElement('span'); pSpan.textContent = `${Math.round(pct)}%`; pSpan.style.cssText = 'font-variant-numeric:tabular-nums;flex-shrink:0';
            txt.append(lSpan, pSpan);
            const track = document.createElement('div');
            track.style.cssText = `position:relative;width:100%;flex:1;min-height:12px;max-height:20px;background:${trackBg};border:${trackBorder};border-radius:${trackRadius};overflow:hidden;box-sizing:border-box`;
            const bar = document.createElement('div');
            bar.style.cssText = `position:absolute;left:0;top:0;bottom:0;width:${pct.toFixed(1)}%;background:${roleCss(p.colorRole, p.color, 'var(--theme-accent, var(--accent-orange))')};border-radius:${trackRadius};transition:width .18s ease`;
            track.appendChild(bar); wrap.append(txt, track); node.appendChild(wrap);
          } else if (p.type === 'toggle') {
            const on = Boolean(rt.values[p.id] ?? (p.bind ? rt.variables[p.bind] : p.value));
            const acc = roleCss(p.colorRole, p.color, 'var(--theme-accent, var(--accent-orange))');
            const btn = document.createElement('button'); btn.type = 'button';
            btn.style.cssText = 'width:100%;height:100%;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:0 10px;border:0;background:transparent;color:var(--ink-black);font:inherit;cursor:pointer';
            const lbl = document.createElement('span'); lbl.textContent = interp(rawTextFor(p), rt.variables) || 'Toggle';
            const track = document.createElement('span'); track.style.cssText = `flex-shrink:0;width:36px;height:20px;border-radius:999px;background:${on ? acc : 'color-mix(in srgb,var(--ink-black) 22%,transparent)'};position:relative`;
            const knob = document.createElement('span'); knob.style.cssText = `position:absolute;top:2px;left:${on ? '18px' : '2px'};width:16px;height:16px;border-radius:999px;background:var(--bg-cream);box-shadow:0 1px 2px rgba(0,0,0,.25)`;
            track.appendChild(knob); btn.append(lbl, track);
            btn.addEventListener('click', () => {
              const next = !on; rt.values[p.id] = next;
              if (p.bind) rt.variables[p.bind] = next;
              actionsOf(p).forEach(act => { runSafeDeclarativeAction(act, rt, parts); });
              refreshAll();
            });
            node.appendChild(btn);
          } else {
            const span = document.createElement('span');
            span.style.cssText = 'max-width:100%;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.25';
            span.textContent = interp(rawTextFor(p), rt.variables);
            node.appendChild(span);
          }
          if (p.type === 'button') node.addEventListener('click', () => runActions(p));
          root.appendChild(node);
        });
        if (rt.message) {
          const msg = document.createElement('div'); msg.textContent = interp(rt.message, rt.variables);
          msg.style.cssText = 'position:absolute;left:50%;transform:translateX(-50%);bottom:12px;max-width:86%;padding:6px 14px;background:var(--ink-black);color:var(--bg-cream);border:1.5px solid var(--surface-border);border-radius:999px;font-size:12px;font-weight:700;z-index:1000;box-shadow:0 4px 14px rgba(0,0,0,.28);white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
          root.appendChild(msg);
        }
        container.replaceChildren(root);
      }

      function initStandaloneComponent() {
        const frame = document.getElementById('kds-component-frame');
        const host = document.getElementById('kds-component-host');
        if (!frame || !host || !embeddedComponentEl) return () => {};

        const failClosed = (userMessage) => {
          frame.replaceChildren();
          const box = document.createElement('div');
          box.setAttribute('role', 'alert');
          box.style.cssText = 'padding:20px;border:1.5px solid #121212;border-radius:10px;background:#FBF7F0;color:#7F1D1D;font-family:monospace;font-size:13px;max-width:460px;text-align:center;';
          box.textContent = userMessage;
          frame.appendChild(box);
          const rb = document.getElementById('kds-component-reset');
          if (rb) rb.style.display = 'none';
          return () => {};
        };

        let rawPayload = null;
        try {
          rawPayload = JSON.parse(embeddedComponentEl.textContent || '');
        } catch (_) {
          return failClosed('Could not load exported component: The embedded component data is invalid or corrupted.');
        }

        // Strict fail-closed validation: never mount without the shared validator.
        const validatePayload = deps.componentExportHelpers?.validateStandaloneComponentPayload;
        if (typeof validatePayload !== 'function') {
          return failClosed('Could not load exported component: Component validation is unavailable.');
        }

        let checkedPayload = null;
        try {
          checkedPayload = validatePayload(rawPayload);
        } catch (_) {
          return failClosed('Could not load exported component: Component validation failed unexpectedly.');
        }

        if (!checkedPayload || checkedPayload.ok !== true || !checkedPayload.value || typeof checkedPayload.value !== 'object') {
          return failClosed('Could not load exported component: The embedded component data did not pass safety checks.');
        }

        const payload = checkedPayload.value;
        const meta = payload.meta || {};
        const initialElementSnapshot = JSON.stringify(payload.element);
        const initialVarsSnapshot = JSON.stringify(payload.initialVars || {});
        const initialThemeSnapshot = JSON.stringify(payload.theme || {});
        const initialSnapshotSlides = Array.isArray(payload.fallback?.snapshotSlides)
          ? deepClone(payload.fallback.snapshotSlides)
          : null;

        standaloneSnapshotSlides = initialSnapshotSlides ? deepClone(initialSnapshotSlides) : null;

        // Re-validate and register any custom declarative component definition safely.
        if (payload.declarativeComponent) {
          const checked = declarativeHelpers?.validateDeclarativeRecord?.(payload.declarativeComponent);
          if (checked?.ok) {
            const rec = checked.value;
            const m = rec.visualModel;
            registerComponent({
              type: rec.type,
              name: rec.name,
              description: 'Custom declarative component',
              category: 'interactive',
              version: rec.version || 1,
              width: m.width || 800,
              height: m.height || 450,
              defaultData: () => deepClone(m),
              createRuntime: createDeclarativeRuntime,
              render: renderDeclarativeVisualBlock,
              visualTemplate: true,
              catalog: false,
            }, { replace: true });
          }
        }

        // Apply minimal theme CSS custom properties onto :root (theme surface backdrop).
        const minimalTheme = themeHelpers.resolveThemeConfig(JSON.parse(initialThemeSnapshot));
        minimalTheme.pattern = 'solid';
        delete minimalTheme.layoutGrid;
        delete minimalTheme.decorations;
        delete minimalTheme.canvas;
        delete minimalTheme.motion;
        const root = document.documentElement;
        const rootVars = themeHelpers.themeToCssVars(minimalTheme);
        Object.entries(rootVars).forEach(([k, val]) => root.style.setProperty(k, val));
        if (minimalTheme.themeStudio && themeStudioHelpers?.buildTypographyGeometryCssVars) {
          const tsVars = themeStudioHelpers.buildTypographyGeometryCssVars(minimalTheme);
          Object.entries(tsVars).forEach(([k, val]) => root.style.setProperty(k, val));
        }
        root.dataset.themeDark = rootVars['--theme-is-dark'] || '0';
        root.dataset.themeId = minimalTheme.id || '';
        const exportTarget = String(document.body.getAttribute('data-kds-target') || 'standalone-html');
        const outerBgMode = String(document.body.getAttribute('data-kds-bg') || 'theme');
        const isPortableTarget = exportTarget === 'portable-component' || exportTarget === 'canva-html-import';
        if (outerBgMode === 'transparent') {
          document.body.style.backgroundColor = 'transparent';
        } else {
          document.body.style.backgroundColor = 'var(--theme-surface, var(--bg-cream))';
        }
        document.title = `${meta.name || 'Interactive Component'} — Kinetic Component`;

        // Hold reference to Reset button before mountSnapshot() calls frame.replaceChildren().
        const resetBtnEl = document.getElementById('kds-component-reset');
        let currentEl = null;
        let currentElId = null;
        let lastObsW = 0;
        let lastObsH = 0;
        let roRafId = 0;

        const updateResponsiveMetrics = (w, h, forceRedraw) => {
          const cw = Math.max(0, Math.round(w || frame.clientWidth || 0));
          const ch = Math.max(0, Math.round(h || frame.clientHeight || 0));
          if (!cw || !ch) return;
          const bp = cw < 420 ? 'compact' : cw < 640 ? 'medium' : 'wide';
          if (frame.dataset.kdsBp !== bp) frame.dataset.kdsBp = bp;
          if (currentEl) {
            const declModelW = currentEl.data && Array.isArray(currentEl.data.elements) ? Number(currentEl.data.width) : 0;
            const declModelH = currentEl.data && Array.isArray(currentEl.data.elements) ? Number(currentEl.data.height) : 0;
            const baseW = Math.max(48, declModelW || Number(currentEl.w) || 480);
            const baseH = Math.max(48, declModelH || Number(currentEl.h) || 280);
            const scale = Math.max(0.4, Math.min(2.2, Math.min(cw / baseW, ch / baseH)));
            frame.style.setProperty('--kds-decl-scale', scale.toFixed(3));
            const declRoot = frame.querySelector('[data-kds-decl-root="1"]');
            if (declRoot) declRoot.style.setProperty('--kds-decl-scale', scale.toFixed(3));
          }
          const delta = Math.abs(cw - lastObsW) + Math.abs(ch - lastObsH);
          if (!forceRedraw && delta < 4) return;
          lastObsW = cw;
          lastObsH = ch;
          // Refresh only geometry-sensitive SVG graph dimensions without rebuilding state.
          if (isPortableTarget && currentEl && currentEl.type === 'data-graph') {
            const contentEl = frame.querySelector('.el-content');
            if (contentEl) {
              const prevTip = contentEl.querySelector('.w-dg-info')?.textContent || '';
              renderDataGraphComponent(currentEl, contentEl, {});
              if (prevTip) {
                const nextInfo = contentEl.querySelector('.w-dg-info');
                if (nextInfo) nextInfo.textContent = prevTip;
              }
            }
          }
        };

        const fitComponentToViewport = () => {
          if (!currentEl) return;
          if (isPortableTarget) {
            frame.style.width = '100%';
            frame.style.height = '100%';
            frame.style.transform = '';
            updateResponsiveMetrics(frame.clientWidth, frame.clientHeight, false);
            return;
          }
          const w = Math.max(24, Number(currentEl.w) || 600);
          const h = Math.max(24, Number(currentEl.h) || 360);
          const rad = ((Number(currentEl.rot) || 0) * Math.PI) / 180;
          const bbW = Math.abs(w * Math.cos(rad)) + Math.abs(h * Math.sin(rad));
          const bbH = Math.abs(w * Math.sin(rad)) + Math.abs(h * Math.cos(rad));
          const cs = getComputedStyle(host);
          const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
          const padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
          const availW = Math.max(120, window.innerWidth - padX);
          const availH = Math.max(120, window.innerHeight - padY);
          const scale = Math.min(1, availW / bbW, availH / bbH);
          frame.style.width = `${Math.round(bbW)}px`;
          frame.style.height = `${Math.round(bbH)}px`;
          frame.style.transform = scale < 0.999 ? `scale(${scale.toFixed(4)})` : '';
        };

        // Mount fresh isolated component inside its own disposable mountScope (app __lc survives Reset).
        const mountSnapshot = () => {
          const el = JSON.parse(initialElementSnapshot);
          el.id = String(el.id || uid('el'));
          currentEl = el;
          currentElId = el.id;

          const restoredTheme = themeHelpers.resolveThemeConfig(JSON.parse(initialThemeSnapshot));
          restoredTheme.pattern = 'solid';
          delete restoredTheme.layoutGrid;
          delete restoredTheme.decorations;
          delete restoredTheme.canvas;
          delete restoredTheme.motion;

          // Canonical plain-object deck.vars contract: { [varName]: initialValue }
          const restoredVars = JSON.parse(initialVarsSnapshot);
          const cleanVars = {};
          Object.entries(restoredVars || {}).forEach(([k, v]) => {
            if (!['__proto__', 'constructor', 'prototype'].includes(k)) cleanVars[k] = v;
          });
          standaloneSnapshotSlides = initialSnapshotSlides ? deepClone(initialSnapshotSlides) : null;

          deck = {
            id: 'synthetic-component-deck',
            title: String(meta.name || 'Component'),
            theme: restoredTheme,
            vars: cleanVars,
            mediaLibrary: [],
            slides: [{
              id: 'synthetic-slide',
              title: String(meta.name || 'Component'),
              bg: restoredTheme.cream,
              pattern: 'solid',
              script: '',
              elements: [el],
            }],
            currentSlideId: 'synthetic-slide',
          };

          isEditMode = false;
          testingId = null;
          activeMountScope = createMountScope();
          resetInteractionRuntime();
          // Guarantee exact initial variable types after seedRuntimeVars().
          Object.entries(cleanVars).forEach(([k, v]) => {
            iRuntime.vars[k] = v;
          });

          const node = document.createElement('div');
          node.className = 'el-node';
          node.dataset.elId = el.id;
          node.dataset.elType = String(el.type || '');
          const content = document.createElement('div');
          content.className = 'el-content w-full h-full';
          node.appendChild(content);

          const def = getComponentDefinition(el.type);
          frame.replaceChildren(node);
          if (isPortableTarget && resetBtnEl) frame.appendChild(resetBtnEl);
          renderedElementNodes.clear();
          renderedElementNodes.set(el.id, node);

          const isKnownStatic = ['text', 'pill', 'rect', 'circle', 'shape', 'triangle', 'arrow', 'divider'].includes(el.type);
          if (!def && !isKnownStatic) {
            node.style.width = isPortableTarget ? '100%' : `${Math.max(120, Number(el.w) || 480)}px`;
            node.style.height = isPortableTarget ? '100%' : `${Math.max(80, Number(el.h) || 240)}px`;
            content.innerHTML = `<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;text-align:center;padding:20px;border:1.5px solid var(--ink-black);border-radius:12px;background:var(--surface-soft);font-family:var(--font-mono);font-size:12px;">Component type "${escHtml(String(el.type || 'unknown'))}" is unavailable in this standalone export.</div>`;
          } else {
            try {
              if (def) el.data = normalizeComponentData(el.type, el.data || {}, { deck, slide: deck.slides[0], element: el });
            } catch (err) {
              console.warn('Component normalization fallback:', err);
            }
            applyElementBoxStyle(node, el, deck.slides[0]);
            node.style.position = 'relative';
            node.style.left = '0';
            node.style.top = '0';
            node.style.margin = '0';
            if (isPortableTarget) {
              node.style.width = '100%';
              node.style.height = '100%';
            }
            if (el.startHidden) node.style.display = 'none';
            buildElementContent(el, content);
            syncLiveBindings();
            if (Array.isArray(el.actions) && el.actions.some(a => a && a.on === 'enter')) {
              fireEnter();
            }
          }

          // Component-scoped keyboard stepping for code-walk lives on mountScope (disposed on Reset).
          if (el.type === 'code-walk') {
            activeMountScope.on(window, 'keydown', (e) => {
              if (/INPUT|TEXTAREA|SELECT/.test(e.target?.tagName || '') || e.target?.isContentEditable) return;
              if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
                if (handleCodeWalkStepNavigation(el, 1)) e.preventDefault();
              } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
                if (handleCodeWalkStepNavigation(el, -1)) e.preventDefault();
              }
            });
          }

          // Single scoped rAF-debounced ResizeObserver for portable/canva exports.
          if (isPortableTarget && typeof ResizeObserver === 'function') {
            const ro = new ResizeObserver((entries) => {
              const entry = entries && entries[0];
              const rect = entry && entry.contentRect;
              const nextW = rect ? rect.width : frame.clientWidth;
              const nextH = rect ? rect.height : frame.clientHeight;
              if (roRafId) cancelAnimationFrame(roRafId);
              roRafId = requestAnimationFrame(() => {
                roRafId = 0;
                updateResponsiveMetrics(nextW, nextH, false);
              });
            });
            ro.observe(frame);
            activeMountScope.add(() => {
              if (roRafId) { cancelAnimationFrame(roRafId); roRafId = 0; }
              ro.disconnect();
            });
          }

          lastObsW = 0;
          lastObsH = 0;
          fitComponentToViewport();
        };

        // 8-step isolated Reset: disposes ONLY component runtime + mountScope (never app __lc).
        const resetStandaloneComponent = () => {
          if (currentElId) disposeComponentRuntime(currentElId, 'standalone-reset');
          clearWidgetTimers();
          clearEnterTimers();
          if (activeMountScope) {
            activeMountScope.dispose();
            activeMountScope = null;
          }
          iRuntime.shown = {};
          iRuntime.step = 0;
          Object.keys(widgetRuntime).forEach(k => delete widgetRuntime[k]);
          mountSnapshot();
          showComponentToast('Component reset', 1600);
        };

        mountSnapshot();

        // App-level listeners live on __lc and survive every Reset.
        __lc.on(window, 'resize', fitComponentToViewport);
        if (resetBtnEl) {
          __lc.on(resetBtnEl, 'click', (e) => {
            e.stopPropagation();
            resetStandaloneComponent();
          });
        }

        // Expose a read-only diagnostic hook for automated Reset leak testing (zero mutation/eval surface).
        window.__kdsStandaloneReset = resetStandaloneComponent;

        return () => {
          if (currentElId) disposeComponentRuntime(currentElId, 'unmount');
          clearWidgetTimers();
          clearEnterTimers();
          if (activeMountScope) { activeMountScope.dispose(); activeMountScope = null; }
          __intervals.forEach(id => __lc.clearInterval(id));
          __disposed = true;
          __lc.dispose?.();
        };
      }

      if (isComponentOnly) {
        return initStandaloneComponent();
      }


      function updateSelectionOverlay() {
        const list = getSelectedElements();
        if (!list.length || !isEditMode || isFullView) {
          selOverlay.classList.add('hidden');
          return;
        }
        selOverlay.classList.remove('hidden');

        if (list.length > 1) {
          let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
          list.forEach(item => {
            minX = Math.min(minX, item.x);
            minY = Math.min(minY, item.y);
            maxX = Math.max(maxX, item.x + item.w);
            maxY = Math.max(maxY, item.y + item.h);
          });
          selOverlay.classList.toggle('is-locked', list.every(item => item.locked));
          selOverlay.style.left = `${minX}px`;
          selOverlay.style.top = `${minY}px`;
          selOverlay.style.width = `${Math.max(12, maxX - minX)}px`;
          selOverlay.style.height = `${Math.max(12, maxY - minY)}px`;
          selOverlay.style.transform = 'rotate(0deg)';
          selOverlay.classList.toggle('is-arrow', false);
          selOverlay.querySelectorAll('.sel-end-handle').forEach(h => h.classList.add('hidden'));
          selOverlay.querySelectorAll('.sel-handle, .sel-rot-handle, .sel-rot-stem').forEach(h => {
            h.style.display = 'none';
          });
          selPill.style.top = minY < 46 ? '8px' : '-42px';
          selPill.style.transformOrigin = minY < 46 ? '50% 0' : '50% 100%';
          selPill.style.transform = `translateX(-50%) scale(${(1 / (stageScale || 1)).toFixed(3)})`;
          selPill.innerHTML = `
            <span class="px-1.5 font-bold">${list.length} SELECTED</span>
            <button data-act="align-cx" title="Align selected centers horizontally">ALIGN C</button>
            <button data-act="group" title="Group Selected (Ctrl+G)">GROUP</button>
            ${list.some(x => x.groupId) ? '<button data-act="ungroup" title="Ungroup (Ctrl+Shift+G)">UNGROUP</button>' : ''}
            <button data-act="save-block" title="Turn selected elements into a reusable block in My Blocks">SAVE AS BLOCK</button>
            <button data-act="dup" title="Duplicate (Ctrl+D)">CLONE</button>
            <button data-act="del" class="pill-danger" title="Delete (Del)">DEL</button>
          `;
          return;
        }

        const el = list[0];
        selOverlay.classList.toggle('is-locked', !!el.locked);
        selOverlay.style.left = `${el.x}px`;
        selOverlay.style.top = `${el.y}px`;
        selOverlay.style.width = `${el.w}px`;
        selOverlay.style.height = `${el.h}px`;
        selOverlay.style.transform = `rotate(${el.rot || 0}deg)`;

        const isArrow = el.type === 'arrow' && selectedIds.size === 1;
        selOverlay.classList.toggle('is-arrow', isArrow);
        selOverlay.querySelectorAll('.sel-handle, .sel-rot-handle, .sel-rot-stem').forEach(h => {
          h.style.display = (el.locked || isArrow) ? 'none' : '';
        });
        const endHandles = selOverlay.querySelectorAll('.sel-end-handle');
        if (isArrow && !el.locked) {
          const pts = getArrowStagePts(el, getCurrentSlide());
          endHandles.forEach(h => {
            const isEnd2 = h.dataset.end === '2';
            h.classList.remove('hidden');
            h.style.left = `${(isEnd2 ? pts.x2 : pts.x1) - el.x}px`;
            h.style.top = `${(isEnd2 ? pts.y2 : pts.y1) - el.y}px`;
          });
        } else {
          endHandles.forEach(h => h.classList.add('hidden'));
        }

        // Floating Mini Action Pill above bounding box
        selPill.style.top = el.y < 46 ? '8px' : '-42px';
        selPill.style.transformOrigin = el.y < 46 ? '50% 0' : '50% 100%';
        selPill.style.transform = `translateX(-50%) scale(${(1 / (stageScale || 1)).toFixed(3)})`;
        const isWidget = INTERACTIVE_TYPES.has(el.type);
        const isConnector = el.type === 'arrow';
        const isShape = el.type === 'shape';
        const canSaveBlock = ['text', 'rect', 'circle', 'shape', 'divider', 'image', 'triangle'].includes(el.type);
        selPill.innerHTML = `
          ${isWidget ? `<button data-act="test" class="${testingId === el.id ? 'pill-active' : ''}" title="Try this block here without leaving the editor">&#9654; ${testingId === el.id ? 'DONE' : 'TRY'}</button>` : ''}
          ${(isWidget || isConnector || isShape) ? `<button data-act="customize" title="${isConnector ? 'Connect two elements & style line' : isShape ? 'Change shape, hollow/fill, dashed border' : 'Edit this block\'s text and options'}">&#9881; ${isConnector ? 'CONNECT' : isShape ? 'SHAPE' : 'CONTENT'}</button>` : ''}
          ${canSaveBlock ? `<button data-act="save-block" title="Turn this element into a reusable block in My Blocks">BLOCK</button>` : ''}
          <button data-act="export" title="Export this component as an independent standalone HTML file">EXPORT</button>
          <button data-act="dup" title="Duplicate (Ctrl+D)">CLONE</button>
          <button data-act="lock" title="Lock / Unlock position">${el.locked ? 'UNLOCK' : 'LOCK'}</button>
          <button data-act="del" class="pill-danger" title="Delete (Del)">DEL</button>
        `;
      }

      let syncTextRailContext = null;
      function renderContextBar() {
        const slide = getCurrentSlide();
        const el = getSelectedElement();
        if (!slide) { syncTextRailContext?.(); return; }

        ctxSlideTitle.value = slide.title || '';
        ctxSlideBg.value = slide.bg || deck.theme.cream;

        if (!el) {
          ctxSlideControls.classList.remove('hidden');
          ctxSlideControls.classList.add('flex');
          ctxElControls.classList.add('hidden');
          ctxElControls.classList.remove('flex');
          fitContextBar();
          syncTextRailContext?.();
          return;
        }

        ctxSlideControls.classList.add('hidden');
        ctxSlideControls.classList.remove('flex');
        ctxElControls.classList.remove('hidden');
        ctxElControls.classList.add('flex');

        ctxElBadge.textContent = selectedIds.size > 1 ? `${selectedIds.size} selected` : (el.type === 'shape' ? (el.data?.shapeKind || 'shape') : el.type.replace('-', ' '));
        const hasTextual = getSelectedElements().some(item => ['text', 'pill', 'rect', 'circle', 'shape'].includes(item.type));
        ctxTypoGroup.classList.toggle('hidden', !hasTextual);
        ctxTypoGroup.classList.toggle('flex', hasTextual);
        document.getElementById('ctx-multi-align-group')?.classList.toggle('hidden', selectedIds.size < 2);
        document.getElementById('ctx-multi-align-group')?.classList.toggle('flex', selectedIds.size >= 2);
        document.getElementById('ctx-ungroup-btn')?.classList.toggle('hidden', !getSelectedElements().some(x => x.groupId));

        const st = el.style || {};
        ctxFont.value = st.fontFamily || 'Space Grotesk';
        ctxFsInput.value = st.fontSize || 16;
        ctxBold.classList.toggle('active', Number(st.fontWeight) >= 700);
        ctxItalic.classList.toggle('active', !!st.italic);
        ctxUnderline.classList.toggle('active', !!st.underline);
        ctxTxtColor.value = st.color && st.color.startsWith('#') ? st.color : deck.theme.black;
        ctxBgColor.value = st.bg && st.bg.startsWith('#') ? st.bg : deck.theme.cream;
        ctxBrdColor.value = st.border && st.border.startsWith('#') ? st.border : deck.theme.black;
        ctxBrdW.value = st.borderWidth ?? 0;
        const brdNum = document.getElementById('ctx-brd-w-num');
        if (brdNum && document.activeElement !== brdNum) brdNum.value = st.borderWidth ?? 0;
        const isTransparent = !st.bg || (el.type === 'shape' && !!el.data?.hollow);
        document.getElementById('ctx-bg-clear')?.classList.toggle('active', isTransparent);
        const geoLocked = !!el.locked || el.type === 'arrow' || selectedIds.size > 1;
        [['ctx-x', el.x], ['ctx-y', el.y], ['ctx-w', el.w], ['ctx-h', el.h], ['ctx-rot', el.rot || 0]].forEach(([id, val]) => {
          const inp = document.getElementById(id);
          if (!inp) return;
          inp.disabled = geoLocked;
          if (document.activeElement !== inp) inp.value = geoLocked && el.type === 'arrow' ? '' : Math.round(Number(val) * 100) / 100;
        });
        const isArrow = el.type === 'arrow' && selectedIds.size === 1;
        ctxArrowControls.classList.toggle('hidden', !isArrow);
        ctxArrowControls.classList.toggle('flex', isArrow);
        if (isArrow) {
          ctxArrowColor.value = st.color && st.color.startsWith('#') ? st.color : (deck.theme.orange || '#FF5500');
          ctxArrowHeadStart.value = ['none','arrow','open','diamond','dot','square','bar'].includes(el.data?.headStart) ? el.data.headStart : 'none';
          ctxArrowHeadEnd.value = ['none','arrow','open','diamond','dot','square','bar'].includes(el.data?.headEnd) ? el.data.headEnd : 'arrow';
          const arrowSize = Number(el.data?.headSize) || Math.max(18, (st.borderWidth ?? 3) * 5);
          ctxArrowHeadSize.value = clamp(Math.round(arrowSize), 8, 64);
          if (document.activeElement !== ctxArrowHeadSizeNum) ctxArrowHeadSizeNum.value = clamp(Math.round(arrowSize), 8, 64);
          ctxArrowLineStyle.value = ['solid','dashed','dotted'].includes(el.data?.lineStyle) ? el.data.lineStyle : 'solid';
          ctxArrowPathStyle.value = ['straight','curved','elbow'].includes(el.data?.curve) ? el.data.curve : 'straight';
          const curved = ctxArrowPathStyle.value === 'curved';
          ctxArrowBendControls.classList.toggle('hidden', !curved);
          ctxArrowBendControls.classList.toggle('flex', curved);
          const bendPts = getArrowStagePts(el, getCurrentSlide());
          const bendLength = bendPts ? Math.hypot(bendPts.x2 - bendPts.x1, bendPts.y2 - bendPts.y1) : Math.hypot(el.w, el.h);
          const defaultBend = -Math.round(clamp(bendLength * 0.18, 24, 96));
          const bendValue = clamp(Math.round(Number.isFinite(Number(el.data?.bend)) ? Number(el.data.bend) : defaultBend), -160, 160);
          ctxArrowBend.value = bendValue;
          if (document.activeElement !== ctxArrowBendNum) ctxArrowBendNum.value = bendValue;
        } else {
          ctxArrowBendControls.classList.add('hidden');
          ctxArrowBendControls.classList.remove('flex');
        }
        const colorLabel = ctxBrdColor.closest('label')?.querySelector('span');
        const widthLabel = ctxBrdW.closest('label')?.querySelector('span');
        if (colorLabel) colorLabel.textContent = isArrow ? 'Line' : 'Border';
        if (widthLabel) widthLabel.textContent = isArrow ? 'Stroke' : 'Width';
        if (ctxBrdColor.closest('label')) ctxBrdColor.closest('label').title = isArrow ? 'Line color' : 'Border Color';
        if (ctxBrdW.closest('label')) ctxBrdW.closest('label').title = isArrow ? 'Line thickness' : 'Border Width';

        const cornerKinds = new Set(['rect','rounded','terminator','triangle','diamond','parallelogram','trapezoid','pentagon','hexagon','octagon','star','right-arrow','cross','subprocess','swimlane']);
        const supportsCorners = item => item.type === 'shape' ? cornerKinds.has(item.data?.shapeKind || 'rect') : !['arrow','circle','triangle','divider'].includes(item.type);
        const cornerEditable = getSelectedElements().length > 0 && getSelectedElements().every(supportsCorners);
        ctxCornerControls.classList.toggle('hidden', !cornerEditable);
        ctxCornerControls.classList.toggle('flex', cornerEditable);
        const cornerDefaults = { rect: 6, rounded: 33, terminator: 76, subprocess: 6, swimlane: 6 };
        const cornerValue = st.cornerRadiusTouched ? Number(st.radius ?? 0) : (el.type === 'shape' ? (cornerDefaults[el.data?.shapeKind] ?? 0) : Number(st.radius ?? 0));
        ctxRadius.value = clamp(Math.round(cornerValue), 0, 120);
        if (document.activeElement !== ctxRadiusNum) ctxRadiusNum.value = clamp(Math.round(cornerValue), 0, 120);
        ctxOpacity.value = Math.round((st.opacity ?? 1) * 100);
        ctxShadow.classList.toggle('active', !!st.shadow);

        const isWidget = INTERACTIVE_TYPES.has(el.type);
        ctxCustomizeBtn.classList.toggle('hidden', !isWidget);
        fitContextBar();
        syncTextRailContext?.();
      }

      // Move toolbar groups that do not fit into a MORE menu
      function fitContextBar(force) {
        const bar = document.getElementById('ctx-toolbar'), wrap = document.getElementById('ctx-el-controls');
        let more = document.getElementById('ctx-more-btn'), panel = document.getElementById('ctx-more-panel');
        if (!more) {
          more = document.createElement('button');
          more.id = 'ctx-more-btn'; more.type = 'button'; more.className = 'ctx-btn font-bold hidden'; more.textContent = 'MORE ▾';
          panel = document.createElement('div');
          panel.id = 'ctx-more-panel'; panel.className = 'hidden';
          bar.append(more, panel);
          more.addEventListener('click', () => {
            panel.style.top = bar.getBoundingClientRect().bottom + 4 + 'px';
            bar.classList.toggle('more-open', !panel.classList.toggle('hidden'));
          });
          __lc.on(document, 'pointerdown', e => {
            if (!bar.contains(e.target)) { panel.classList.add('hidden'); bar.classList.remove('more-open'); }
          }, true);
          __lc.on(window, 'resize', () => fitContextBar());
        }
        // Only move nodes when the set of controls changes, so a focused input or dragged slider is left alone
        const shown = ['ctx-el-controls', 'ctx-typo-group', 'ctx-arrow-controls', 'ctx-arrow-bend-controls', 'ctx-corner-controls', 'ctx-multi-align-group', 'ctx-ungroup-btn']
          .map(id => document.getElementById(id)?.classList.contains('hidden') ? 0 : 1).join('');
        const key = shown + bar.clientWidth;
        if (!force && bar.dataset.fit === key) return;
        bar.dataset.fit = key;
        bar._items = bar._items || [...wrap.children];
        bar._items.forEach(n => wrap.appendChild(n));
        more.classList.add('hidden'); panel.classList.add('hidden'); bar.classList.remove('more-open');
        if (wrap.classList.contains('hidden') || bar.scrollWidth <= bar.clientWidth + 1) return;
        more.classList.remove('hidden');
        while (wrap.children.length > 1 && bar.scrollWidth > bar.clientWidth + 1) panel.prepend(wrap.lastElementChild);
      }

      function updateSlideCounters() {
        const curIdx = getSlideIndex();
        const total = deck.slides.length;
        const slide = getCurrentSlide();
        const maxStep = getMaxSlideStep(slide);
        const base = `${String(curIdx + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;
        const label = (!isEditMode && maxStep > 0) ? `${base} · S${iRuntime.step}/${maxStep}` : base;
        slideCounter.textContent = label;
        fvCounter.textContent = label;
        progressBar.style.width = `${((curIdx + 1) / Math.max(1, total)) * 100}%`;
        if (document.body.classList.contains('single-slide')) {
          document.body.classList.toggle('kds-no-steps', total <= 1 && maxStep === 0);
        }
      }

      function moveSlide(fromIdx, toIdx) {
        if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0 || fromIdx >= deck.slides.length || toIdx >= deck.slides.length) return;
        const snap = deepClone(deck);
        const [moved] = deck.slides.splice(fromIdx, 1);
        deck.slides.splice(toIdx, 0, moved);
        recordHistory('Reorder Slides', snap);
        renderAll();
      }

      let dragSlideIdx = null;
      // Keep slide previews across full editor renders. Slide/theme JSON is the
      // invalidation key, so every content or theme edit refreshes its preview.
      const filmstripThumbCache = new Map();
      const filmstripCardCache = new Map();
      function getOrCreateFilmCard(thumbKey) {
        let entry = filmstripCardCache.get(thumbKey);
        if (entry) return entry;
        const card = document.createElement('div');
        card.draggable = true;
        card.className = 'film';
        const num = document.createElement('span');
        num.className = 'num';
        const more = document.createElement('button');
        more.textContent = '⋯';
        more.title = 'Slide options';
        const getIdx = () => Number(card.dataset.slideIdx);
        const menu = (e) => {
          e.preventDefault();
          e.stopPropagation();
          const idx = getIdx();
          const total = deck.slides.length;
          openMenu(e.clientX, e.clientY, [
            ['Duplicate slide', () => duplicateSlide(idx)],
            ['Export slide as HTML', () => { const s = deck.slides[idx]; if (s) exportPlayableHtml('play', { onlySlideId: s.id }); }],
            ['Move left', () => moveSlide(idx, idx - 1), idx === 0],
            ['Move right', () => moveSlide(idx, idx + 1), idx === total - 1],
            ['Delete slide', () => deleteSlide(idx), total < 2],
          ]);
        };
        more.onclick = menu;
        card.oncontextmenu = menu;
        card.addEventListener('dragstart', (e) => {
          dragSlideIdx = getIdx();
          try { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(dragSlideIdx)); } catch (_) {}
        });
        card.addEventListener('dragover', (e) => {
          const idx = getIdx();
          if (dragSlideIdx === null || dragSlideIdx === idx) return;
          e.preventDefault();
          card.classList.add('film-drop-target');
        });
        card.addEventListener('dragleave', () => card.classList.remove('film-drop-target'));
        card.addEventListener('drop', (e) => {
          e.preventDefault();
          card.classList.remove('film-drop-target');
          const idx = getIdx();
          if (dragSlideIdx !== null && dragSlideIdx !== idx) {
            const from = dragSlideIdx;
            dragSlideIdx = null;
            moveSlide(from, idx);
          }
        });
        card.addEventListener('dragend', () => {
          dragSlideIdx = null;
          filmstripList.querySelectorAll('.film-drop-target').forEach(x => x.classList.remove('film-drop-target'));
        });
        card.addEventListener('click', () => {
          goToSlideById(card.dataset.slideId);
        });
        card.append(num, more);
        entry = { card, num, more, thumbNode: null };
        filmstripCardCache.set(thumbKey, entry);
        return entry;
      }
      function renderFilmstrip() {
        const curIdx = getSlideIndex();
        updateSlideCounters();
        if (!isEditMode) return;   // the filmstrip is hidden in Present mode

        const liveThumbIds = new Set();
        const themeSignature = JSON.stringify(deck.theme || {});
        const existing = filmstripList.children;
        const needsReorder = existing.length !== deck.slides.length ||
          deck.slides.some((s, i) => existing[i]?.dataset?.slideId !== String(s.id));

        const activeSlide = getCurrentSlide();
        deck.slides.forEach((s, idx) => {
          const thumbKey = String(s.id);
          liveThumbIds.add(thumbKey);
          let cachedThumb = filmstripThumbCache.get(thumbKey);
          const canSkipStringify = !filmstripThumbsDirty && s !== activeSlide && cachedThumb && cachedThumb.slideRef === s && cachedThumb.themeSig === themeSignature;
          if (!canSkipStringify) {
            const thumbSignature = themeSignature + '|' + JSON.stringify(s);
            if (!cachedThumb || cachedThumb.signature !== thumbSignature) {
              cachedThumb = { signature: thumbSignature, slideRef: s, themeSig: themeSignature, node: thumbOf(s) };
              filmstripThumbCache.set(thumbKey, cachedThumb);
            } else {
              cachedThumb.slideRef = s;
              cachedThumb.themeSig = themeSignature;
            }
          }
          const entry = getOrCreateFilmCard(thumbKey);
          const { card, num } = entry;
          card.dataset.slideId = thumbKey;
          card.dataset.slideIdx = String(idx);
          const active = idx === curIdx;
          if (card.classList.contains('on') !== active) card.classList.toggle('on', active);
          if (card.title !== s.title) card.title = s.title;
          const idxLabel = String(idx + 1);
          if (num.textContent !== idxLabel) num.textContent = idxLabel;
          if (entry.thumbNode !== cachedThumb.node) {
            if (entry.thumbNode) entry.thumbNode.replaceWith(cachedThumb.node);
            else card.prepend(cachedThumb.node);
            entry.thumbNode = cachedThumb.node;
          }
          if (needsReorder) filmstripList.appendChild(card);
        });
        filmstripThumbsDirty = false;
        for (const id of [...filmstripThumbCache.keys()]) {
          if (!liveThumbIds.has(id)) {
            filmstripCardCache.get(id)?.card.remove();
            filmstripThumbCache.delete(id);
            filmstripCardCache.delete(id);
          }
        }
        [...filmstripList.children].forEach(ch => {
          if (!liveThumbIds.has(ch.dataset?.slideId)) ch.remove();
        });
      }

      function describeElement(el) {
        const d = el.data || {};
        const hint = d.text || d.question || d.title || d.frontTitle || d.caption || d.label || d.shapeKind || '';
        const clean = String(hint).replace(/\s+/g, ' ').trim().slice(0, 18);
        return clean ? `${el.type.replace('-', ' ')}: ${clean}` : el.type.replace('-', ' ');
      }

      function renderLayers() {
        const layersPanel = layersList.closest('[data-rail-panel="layers"]');
        if (railDrawer.classList.contains('hidden') || layersPanel?.classList.contains('hidden')) {
          layersDirty = true;
          return;
        }
        layersDirty = false;
        const slide = getCurrentSlide();
        if (!slide) return;
        const ordered = [...slide.elements].sort((a, b) => (b.z || 0) - (a.z || 0));
        if (!ordered.length) {
          layersList.innerHTML = '<div class="text-muted text-[10px] py-4 text-center">No elements on this slide.</div>';
          return;
        }
        const frag = document.createDocumentFragment();
        ordered.forEach(el => {
          const row = document.createElement('div');
          const active = selectedIds.has(el.id);
          row.className = `px-2 py-1.5 rounded border flex items-center justify-between gap-1.5 cursor-pointer ${
            active ? 'bg-obsidian text-cream border-orange font-bold' : 'bg-soft border-subtle hover:border-obsidian'
          }`;
          const preview = describeElement(el);
          row.innerHTML = `
            <span class="truncate">${el.groupId ? '<span class="text-orange mr-1">[GRP]</span>' : ''}${escHtml(preview)}</span>
            <span class="text-[9px] ${active ? 'text-orange' : 'text-muted'} shrink-0">Z${el.z || 1}${el.locked ? ' 🔒' : ''}</span>
          `;
          row.addEventListener('click', (e) => {
            selectElement(el.id, e.shiftKey);
          });
          frag.appendChild(row);
        });
        layersList.replaceChildren(frag);
      }

      const renderAllHooks = new Set();
      renderAllHooks.add(syncParts);
      function renderAll() {
        try {
          const slide = getCurrentSlide();
          deckTitleInput.value = deck.title || 'Untitled Deck';
          speakerTextarea.value = slide ? (slide.script || '') : '';
          renderArtboard();
          renderContextBar();
          renderFilmstrip();
          renderLayers();
          // Keep the transition control in sync after undo/redo and other full re-renders.
          const transitionPicker = document.querySelector('select[aria-label="Slide transition"]');
          if (transitionPicker) transitionPicker.value = slide?.transition || 'none';
          if (typeof renderVarsPanel === 'function') renderVarsPanel();
          if (selectedId && !rightInspector.classList.contains('hidden')) {
            renderRightBlockInspector();
          }
          try { history.replaceState(null, '', `#${getSlideIndex() + 1}`); } catch (_) {}
        } finally {
          // renderAll always rebuilds the filmstrip; cancel any deferred recordHistory refresh.
          cancelFilmstripRefresh();
        }
        renderAllHooks.forEach(hook => {
          try { hook(); } catch (error) { console.warn('KDS post-render hook failed:', error); }
        });
      }

      /* ----------------------------------------------------------------------
         10. CANVA-STYLE DIRECT POINTER INTERACTION (DRAG, 8-PT RESIZE, ROTATE, SNAP)
         ---------------------------------------------------------------------- */
      let interaction = null;

      function clearSnapGuides() {
        snapGuidesLayer.innerHTML = '';
      }

      function drawSnapGuide(type, pos) {
        const div = document.createElement('div');
        if (type === 'v') {
          div.className = 'snap-guide-v';
          div.style.left = `${pos}px`;
        } else {
          div.className = 'snap-guide-h';
          div.style.top = `${pos}px`;
        }
        snapGuidesLayer.appendChild(div);
      }

      function showMeasureHud(x, y, text) {
        hudMeasure.style.display = 'block';
        hudMeasure.style.left = `${clamp(x, 8, STAGE_W - 120)}px`;
        hudMeasure.style.top = `${clamp(y, 8, STAGE_H - 36)}px`;
        hudMeasure.textContent = text;
      }

      function hideMeasureHud() {
        hudMeasure.style.display = 'none';
      }

      function selectElement(id, additive = false) {
        if (editingTextId && editingTextId !== id) finishInlineTextEdit();
        if (additive) {
          const next = new Set(selectedIds);
          if (next.has(id)) next.delete(id);
          else next.add(id);
          const nextPrimary = next.has(id) ? id : (Array.from(next).pop() || null);
          setSelection(next, nextPrimary);
        } else {
          setSelection([id], id);
        }
        if (selectedIds.size === 1 && !rightInspector.classList.contains('hidden')) renderRightBlockInspector();
        renderArtboard();
        renderContextBar();
        renderLayers();
        fitArtboard();
      }

      function deselectElement() {
        if (editingTextId) finishInlineTextEdit();
        setSelection([], null);
        rightInspector.classList.add('hidden');
        renderArtboard();
        renderContextBar();
        renderLayers();
        fitArtboard();
      }

      // Present / Full View: allow inline <a href> links, else run element click actions
      artboardElements.addEventListener('click', (e) => {
        const anchor = e.target.closest('a[href]');
        if (anchor && anchor.closest('.el-content')) {
          if (isEditMode) { e.preventDefault(); return; }
          e.stopPropagation();
          return;
        }
        if (isEditMode) return;
        const node = e.target.closest('.el-node');
        const slide = getCurrentSlide();
        const el = node && slide && slide.elements.find(x => x.id === node.dataset.elId);
        if (el && el.actions && el.actions.length) runActions(el, 'click');
      });
      artboardElements.addEventListener('mouseover', (e) => {
        if (isEditMode) return;
        const id = e.target.closest('.el-node')?.dataset.elId || null;
        if (id === hoverId) return;
        const prevId = hoverId;
        hoverId = id;
        const slide = getCurrentSlide();
        if (prevId && slide) {
          const prevEl = slide.elements.find(x => x.id === prevId);
          if (prevEl && (prevEl.actions || []).some(a => a.on === 'leave')) runActions(prevEl, 'leave');
        }
        const el = id && slide && slide.elements.find(x => x.id === id);
        if (el && (el.actions || []).some(a => a.on === 'hover')) runActions(el, 'hover');
      });
      artboardElements.addEventListener('mouseleave', () => {
        if (isEditMode) { hoverId = null; return; }
        const prevId = hoverId;
        hoverId = null;
        const slide = getCurrentSlide();
        if (prevId && slide) {
          const prevEl = slide.elements.find(x => x.id === prevId);
          if (prevEl && (prevEl.actions || []).some(a => a.on === 'leave')) runActions(prevEl, 'leave');
        }
      });

      // Pointerdown inside artboard: select + start move / resize / rotate
      artboard.addEventListener('pointerdown', (e) => {
        if (!isEditMode || isFullView) return;

        // The whole floating selection pill is an editor control surface.
        // Inputs (font size / colour) must not fall through to the empty-stage
        // handler below, which would otherwise clear selection before change.
        const pillControl = e.target.closest('#sel-pill');
        if (pillControl) {
          const pillBtn = e.target.closest('#sel-pill button');
          e.stopPropagation();
          if (pillBtn?.dataset.act) handlePillAction(pillBtn.dataset.act);
          return;
        }

        // Rotation handle
        if (e.target.closest('#sel-rot-handle')) {
          const el = getSelectedElement();
          if (!el || el.locked) return;
          e.preventDefault();
          e.stopPropagation();
          const rect = artboard.getBoundingClientRect();
          const cx = rect.left + (el.x + el.w / 2) * stageScale;
          const cy = rect.top + (el.y + el.h / 2) * stageScale;
          interaction = {
            mode: 'rotate',
            el,
            cx, cy,
            snapshot: deepClone(deck),
            moved: false
          };
          return;
        }

        // Canva-style Arrow / Line endpoint handles
        const endHandle = e.target.closest('.sel-end-handle');
        if (endHandle) {
          const el = getSelectedElement();
          if (!el || el.locked || el.type !== 'arrow') return;
          e.preventDefault();
          e.stopPropagation();
          const pts = getArrowStagePts(el, getCurrentSlide());
          interaction = {
            mode: 'arrow-end',
            end: Number(endHandle.dataset.end),
            el,
            pts: { ...pts },
            snapshot: deepClone(deck),
            moved: false
          };
          return;
        }

        // 8-point resize handles
        const handle = e.target.closest('.sel-handle');
        if (handle) {
          const el = getSelectedElement();
          if (!el || el.locked) return;
          e.preventDefault();
          e.stopPropagation();
          interaction = {
            mode: 'resize',
            dir: handle.dataset.dir,
            el,
            startX: e.clientX,
            startY: e.clientY,
            origX: el.x, origY: el.y, origW: el.w, origH: el.h,
            origFs: el.style?.fontSize || 16,
            snapshot: deepClone(deck),
            moved: false
          };
          return;
        }

        // Clicking empty stage starts marquee box selection
        const node = e.target.closest('.el-node');
        if (!node) {
          if (!e.shiftKey) deselectElement();
          const rect = artboard.getBoundingClientRect();
          const sx = (e.clientX - rect.left) / stageScale;
          const sy = (e.clientY - rect.top) / stageScale;
          interaction = {
            mode: 'marquee',
            startX: sx,
            startY: sy,
            additive: e.shiftKey,
            baseIds: e.shiftKey ? new Set(selectedIds) : new Set(),
            moved: false
          };
          return;
        }

        const elId = node.dataset.elId;
        if (connectModeState.active) {
          e.preventDefault();
          e.stopPropagation();
          const slide = getCurrentSlide();
          const tgtEl = slide?.elements.find(x => x.id === elId);
          if (!tgtEl || tgtEl.type === 'arrow') {
            showToast('PICK A BOX OR SHAPE NODE');
            return;
          }
          if (!connectModeState.fromId) {
            connectModeState.fromId = elId;
            renderArtboard();
            const hintEl = document.getElementById('fc-connect-hint');
            if (hintEl) hintEl.textContent = 'Source locked! Now click the Target node on the canvas.';
            showToast('NOW CLICK TARGET NODE');
          } else if (connectModeState.fromId === elId) {
            connectModeState.fromId = null;
            renderArtboard();
            showToast('PICK A DIFFERENT TARGET NODE');
          } else {
            const curve = document.getElementById('fc-conn-curve')?.value || 'elbow';
            const lineStyle = document.getElementById('fc-conn-style')?.value || 'solid';
            const fromEl = slide.elements.find(x => x.id === connectModeState.fromId);
            const isFromDecision = fromEl?.type === 'shape' && fromEl.data?.shapeKind === 'diamond';
            const existingOut = slide.elements.filter(x => x.type === 'arrow' && x.data?.fromId === connectModeState.fromId).length;
            const autoLabel = isFromDecision ? (existingOut === 0 ? 'YES' : existingOut === 1 ? 'NO' : '') : '';
            const arrEl = {
              id: uid('el'),
              type: 'arrow',
              x: 0, y: 0, w: 120, h: 40, rot: 0,
              z: Math.max(1, ...slide.elements.map(x => x.z || 1)) + 1,
              locked: false,
              style: { bg: '', color: deck.theme.orange, border: deck.theme.black, borderWidth: 2.5, radius: 0, opacity: 1, shadow: false },
              data: { fromId: connectModeState.fromId, toId: elId, fromSide: 'auto', toSide: 'auto', curve, lineStyle, headStart: 'none', headEnd: 'arrow', label: autoLabel }
            };
            const snap = deepClone(deck);
            slide.elements.push(arrEl);
            updateAnchoredConnectors(slide);
            setSelection([arrEl.id], arrEl.id);
            recordHistory('Connect Nodes', snap);
            toggleConnectMode(false);
            renderAll();
            showToast('CONNECTED NODES');
          }
          return;
        }
        // If actively editing text or testing widget, let native inner controls work
        if (elId === editingTextId || elId === testingId) {
          return;
        }

        if (e.shiftKey) {
          selectElement(elId, true);
          return;
        }
        const clickedSlide = getCurrentSlide();
        const clickedItem = clickedSlide?.elements.find(x => x.id === elId);
        if (!selectedIds.has(elId)) {
          if (clickedItem?.groupId) {
            const grpIds = clickedSlide.elements.filter(x => x.groupId === clickedItem.groupId).map(x => x.id);
            setSelection(grpIds, elId);
            renderArtboard(); renderContextBar(); renderLayers(); fitArtboard();
          } else {
            selectElement(elId, false);
          }
        } else if (selectedId !== elId) {
          selectedId = elId;
        }

        const movable = getSelectedElements().filter(item => !item.locked);
        const primaryEl = getSelectedElement();
        if (!primaryEl || !movable.length) return;

        e.preventDefault();
        let snapTargets = null;
        if (smartSnap) {
          const slideForSnap = getCurrentSlide();
          const vertical = [0, 48, STAGE_W / 2, STAGE_W - 48, STAGE_W];
          const horizontal = [0, 48, STAGE_H / 2, STAGE_H - 48, STAGE_H];
          (slideForSnap?.elements || []).forEach(other => {
            if (selectedIds.has(other.id)) return;
            vertical.push(other.x, other.x + other.w / 2, other.x + other.w);
            horizontal.push(other.y, other.y + other.h / 2, other.y + other.h);
          });
          snapTargets = { vertical, horizontal };
        }
        interaction = {
          mode: 'move',
          el: primaryEl,
          snapTargets,
          items: movable.map(item => ({
            item,
            origX: item.x,
            origY: item.y,
            origPts: (item.type === 'arrow' && item.data?.pts) ? { ...item.data.pts } : null
          })),
          startX: e.clientX,
          startY: e.clientY,
          origX: primaryEl.x,
          origY: primaryEl.y,
          snapshot: deepClone(deck),
          moved: false
        };
      });

      // Double-click any text/shape element to edit inline seamlessly
      artboard.addEventListener('dblclick', (e) => {
        if (!isEditMode || isFullView) return;
        const node = e.target.closest('.el-node');
        if (!node) return;
        const elId = node.dataset.elId;
        const slide = getCurrentSlide();
        const el = slide?.elements.find(x => x.id === elId);
        if (!el) return;

        if (el.id === editingTextId) return; // keep selection unobstructed during rich inline editing
        if (['text', 'pill', 'rect', 'circle', 'shape'].includes(el.type)) {
          startInlineTextEdit(el);
        } else if (INTERACTIVE_TYPES.has(el.type) || el.type === 'arrow') {
          selectElement(el.id);
          openRightBlockInspector();
        }
      });

      let inlineBeforeSnap = null;
      let suspendInlineBlur = false;
      function startInlineTextEdit(el) {
        selectedId = el.id;
        editingTextId = el.id;
        suspendInlineBlur = false;
        inlineBeforeSnap = deepClone(deck);
        renderArtboard();
        const node = getRenderedElementNode(el.id);
        const editable = node?.querySelector('[data-inline-text]');
        if (editable) {
          editable.contentEditable = 'true';
          editable.spellcheck = false;
          if (el.data?.html) {
            editable.classList.remove('whitespace-pre-wrap');
            editable.innerHTML = sanitizeRichHtml(el.data.html);
          }
          editable.focus();
          const range = document.createRange();
          range.selectNodeContents(editable);
          const sel = window.getSelection();
          sel.removeAllRanges();
          sel.addRange(range);
          editable.addEventListener('blur', finishInlineTextEdit, { once: true });
        }
      }

      function finishInlineTextEdit() {
        if (!editingTextId) return;
        const activeId = editingTextId;
        const node = getRenderedElementNode(activeId);
        const editable = node?.querySelector('[data-inline-text]');
        if (suspendInlineBlur) {
          if (editable) editable.addEventListener('blur', finishInlineTextEdit, { once: true });
          return;
        }
        const snap = inlineBeforeSnap;
        editingTextId = null;
        inlineBeforeSnap = null;

        const slide = getCurrentSlide();
        const el = slide?.elements.find(x => x.id === activeId);
        if (el && editable) {
          const cleanHtml = sanitizeRichHtml(editable.innerHTML);
          const hasRich = HAS_RICH_TAG_RE.test(cleanHtml);
          const nextText = editable.innerText;
          editable.contentEditable = 'false';
          const changed = nextText !== (el.data.text || '') || (hasRich ? cleanHtml !== (el.data.html || '') : !!el.data.html);
          if (changed) {
            el.data.text = nextText;
            if (hasRich) el.data.html = cleanHtml;
            else delete el.data.html;
            recordHistory('Edit Text', snap);
          }
        }
        renderArtboard();
        renderLayers();
      }

      // Pointermove: live Move with Smart Snap Guides / 8-Pt Resize / Rotate
      __lc.on(window, 'pointermove', (e) => {
        if (!interaction) return;
        const { mode, el } = interaction;

        if (mode === 'marquee') {
          const rect = artboard.getBoundingClientRect();
          const cx = (e.clientX - rect.left) / stageScale;
          const cy = (e.clientY - rect.top) / stageScale;
          const x1 = Math.min(interaction.startX, cx);
          const y1 = Math.min(interaction.startY, cy);
          const x2 = Math.max(interaction.startX, cx);
          const y2 = Math.max(interaction.startY, cy);
          if (x2 - x1 > 4 || y2 - y1 > 4) {
            interaction.moved = true;
            marqueeBox.classList.remove('hidden');
            marqueeBox.style.left = `${x1}px`;
            marqueeBox.style.top = `${y1}px`;
            marqueeBox.style.width = `${x2 - x1}px`;
            marqueeBox.style.height = `${y2 - y1}px`;
            const slide = getCurrentSlide();
            const hits = new Set(interaction.baseIds);
            (slide?.elements || []).forEach(item => {
              if (item.x < x2 && item.x + item.w > x1 && item.y < y2 && item.y + item.h > y1) {
                hits.add(item.id);
              }
            });
            setSelection(hits);
            artboardElements.querySelectorAll('.el-node').forEach(n => {
              n.classList.toggle('is-selected', selectedIds.has(n.dataset.elId));
            });
            updateSelectionOverlay();
          }
          return;
        }

        if (mode === 'move') {
          const dx = (e.clientX - interaction.startX) / stageScale;
          const dy = (e.clientY - interaction.startY) / stageScale;
          if (Math.abs(dx) > 1 || Math.abs(dy) > 1) interaction.moved = true;

          let nx = Math.round(interaction.origX + dx);
          let ny = Math.round(interaction.origY + dy);

          clearSnapGuides();
          if (smartSnap && !e.altKey && interaction.snapTargets) {
            const thresh = 7;
            const { vertical: vTargets, horizontal: hTargets } = interaction.snapTargets;

            // Check left, center, right without allocating temporary arrays per pointer event.
            for (const t of vTargets) {
              let offset = null;
              if (Math.abs(nx - t) <= thresh) offset = 0;
              else if (Math.abs(nx + el.w / 2 - t) <= thresh) offset = el.w / 2;
              else if (Math.abs(nx + el.w - t) <= thresh) offset = el.w;
              if (offset !== null) {
                nx = Math.round(t - offset);
                drawSnapGuide('v', t);
                break;
              }
            }

            // Check top, middle, bottom.
            for (const t of hTargets) {
              let offset = null;
              if (Math.abs(ny - t) <= thresh) offset = 0;
              else if (Math.abs(ny + el.h / 2 - t) <= thresh) offset = el.h / 2;
              else if (Math.abs(ny + el.h - t) <= thresh) offset = el.h;
              if (offset !== null) {
                ny = Math.round(t - offset);
                drawSnapGuide('h', t);
                break;
              }
            }
          }

          const sdx = nx - interaction.origX;
          const sdy = ny - interaction.origY;
          const currentSlide = getCurrentSlide();
          (interaction.items || [{ item: el, origX: interaction.origX, origY: interaction.origY, origPts: null }]).forEach(entry => {
            entry.item.x = entry.origX + sdx;
            entry.item.y = entry.origY + sdy;
            if (entry.origPts && entry.item.data) {
              entry.item.data.pts = {
                x1: entry.origPts.x1 + sdx,
                y1: entry.origPts.y1 + sdy,
                x2: entry.origPts.x2 + sdx,
                y2: entry.origPts.y2 + sdy
              };
            }
            const node = getRenderedElementNode(entry.item.id);
            if (node) applyElementBoxStyle(node, entry.item, currentSlide);
          });
          updateAnchoredConnectors(currentSlide, true);
          updateSelectionOverlay();
          showMeasureHud(el.x, el.y + el.h + 10, `X:${el.x} Y:${el.y}`);
        }

        else if (mode === 'arrow-end') {
          interaction.moved = true;
          const rect = artboard.getBoundingClientRect();
          let mx = Math.round((e.clientX - rect.left) / stageScale);
          let my = Math.round((e.clientY - rect.top) / stageScale);
          const ox = interaction.end === 2 ? interaction.pts.x1 : interaction.pts.x2;
          const oy = interaction.end === 2 ? interaction.pts.y1 : interaction.pts.y2;

          if (e.shiftKey) {
            const ang = Math.atan2(my - oy, mx - ox);
            const snapAng = Math.round(ang / (Math.PI / 12)) * (Math.PI / 12);
            const dist = Math.hypot(mx - ox, my - oy);
            mx = Math.round(ox + Math.cos(snapAng) * dist);
            my = Math.round(oy + Math.sin(snapAng) * dist);
          } else if (!e.altKey) {
            if (Math.abs(mx - ox) <= 6) mx = ox;
            if (Math.abs(my - oy) <= 6) my = oy;
          }

          if (!el.data) el.data = {};
          if (el.data.fromId || el.data.toId) {
            delete el.data.fromId;
            delete el.data.toId;
          }
          el.data.pts = interaction.end === 2
            ? { x1: ox, y1: oy, x2: mx, y2: my }
            : { x1: mx, y1: my, x2: ox, y2: oy };
          syncArrowBoxFromPts(el);
          const node = getRenderedElementNode(el.id);
          if (node) {
            applyElementBoxStyle(node, el, getCurrentSlide());
            const content = node.querySelector('.el-content');
            if (content) buildElementContent(el, content);
          }
          updateSelectionOverlay();
          const len = Math.round(Math.hypot(mx - ox, my - oy));
          const deg = Math.round((Math.atan2(el.data.pts.y2 - el.data.pts.y1, el.data.pts.x2 - el.data.pts.x1) * 180) / Math.PI);
          showMeasureHud(el.x + el.w / 2 - 40, el.y + el.h + 12, `${len}px · ${deg}°`);
        }

        else if (mode === 'resize') {
          const rawDx = (e.clientX - interaction.startX) / stageScale;
          const rawDy = (e.clientY - interaction.startY) / stageScale;
          if (Math.abs(rawDx) > 1 || Math.abs(rawDy) > 1) interaction.moved = true;

          const rad = ((el.rot || 0) * Math.PI) / 180;
          const cos = Math.cos(rad);
          const sin = Math.sin(rad);
          // Project screen delta onto element's local rotated axes
          const dx = rawDx * cos + rawDy * sin;
          const dy = -rawDx * sin + rawDy * cos;

          const dir = interaction.dir;
          const minW = INTERACTIVE_TYPES.has(el.type) ? 240 : 12;
          const minH = el.type === 'divider' ? 6 : (INTERACTIVE_TYPES.has(el.type) ? 160 : 12);

          let nw = interaction.origW;
          let nh = interaction.origH;
          let signX = 0;
          let signY = 0;

          if (dir.includes('e')) { nw = Math.max(minW, Math.round(interaction.origW + dx)); signX = 1; }
          if (dir.includes('w')) { nw = Math.max(minW, Math.round(interaction.origW - dx)); signX = -1; }
          if (dir.includes('s')) { nh = Math.max(minH, Math.round(interaction.origH + dy)); signY = 1; }
          if (dir.includes('n')) { nh = Math.max(minH, Math.round(interaction.origH - dy)); signY = -1; }

          // Hold Shift on corner handles to lock aspect ratio (independent free sizing by default!)
          if (e.shiftKey && dir.length === 2 && interaction.origH > 0) {
            const aspect = interaction.origW / interaction.origH;
            if (Math.abs(nw - interaction.origW) >= Math.abs(nh - interaction.origH) * aspect) {
              nh = Math.max(minH, Math.round(nw / aspect));
            } else {
              nw = Math.max(minW, Math.round(nh * aspect));
            }
          }

          const dCxLocal = ((nw - interaction.origW) / 2) * signX;
          const dCyLocal = ((nh - interaction.origH) / 2) * signY;
          const origCx = interaction.origX + interaction.origW / 2;
          const origCy = interaction.origY + interaction.origH / 2;
          const newCx = origCx + dCxLocal * cos - dCyLocal * sin;
          const newCy = origCy + dCxLocal * sin + dCyLocal * cos;
          const nx = Math.round(newCx - nw / 2);
          const ny = Math.round(newCy - nh / 2);

          // Proportional corner scaling for Text when dragging diagonal corners (Canva feel!)
          if (el.type === 'text' && dir.length === 2) {
            const ratio = nw / Math.max(1, interaction.origW);
            el.style.fontSize = clamp(Math.round(interaction.origFs * ratio), 10, 160);
            ctxFsInput.value = el.style.fontSize;
          }

          el.x = nx; el.y = ny; el.w = nw; el.h = nh;
          const node = getRenderedElementNode(el.id);
          if (node) applyElementBoxStyle(node, el, getCurrentSlide());
          updateAnchoredConnectors(getCurrentSlide(), true);
          updateSelectionOverlay();
          showMeasureHud(el.x + el.w + 10, el.y + el.h + 10, `${el.w} × ${el.h}`);
        }

        else if (mode === 'rotate') {
          interaction.moved = true;
          const angleRad = Math.atan2(e.clientY - interaction.cy, e.clientX - interaction.cx);
          let deg = Math.round((angleRad * 180) / Math.PI - 90);
          if (e.shiftKey) deg = Math.round(deg / 15) * 15;
          el.rot = ((deg % 360) + 360) % 360;
          if (el.rot > 180) el.rot -= 360;

          const node = getRenderedElementNode(el.id);
          if (node) applyElementBoxStyle(node, el, getCurrentSlide());
          updateAnchoredConnectors(getCurrentSlide(), true);
          updateSelectionOverlay();
          showMeasureHud(el.x + el.w / 2 - 22, el.y + el.h + 42, `${el.rot}°`);
        }
      });

      __lc.on(window, 'pointerup', () => {
        if (!interaction) return;
        const { mode, moved, snapshot } = interaction;
        interaction = null;
        marqueeBox.classList.add('hidden');
        clearSnapGuides();
        hideMeasureHud();
        if (mode === 'marquee') {
          renderContextBar();
          renderLayers();
          return;
        }
        if (moved) {
          recordHistory(mode === 'move' ? 'Move' : mode === 'arrow-end' ? 'Adjust Arrow' : mode === 'resize' ? 'Resize' : 'Rotate', snapshot);
        }
      });

      function handlePillAction(act) {
        const slide = getCurrentSlide();
        const el = getSelectedElement();
        if (!slide || !el) return;

        if (act === 'test') {
          testingId = testingId === el.id ? null : el.id;
          renderArtboard();
          showToast(testingId ? 'INTERACTIVE TEST ON' : 'EDIT MODE');
        } else if (act === 'customize') {
          openRightBlockInspector();
        } else if (act === 'align-cx') {
          const list = getSelectedElements().filter(item => !item.locked);
          if (list.length < 2) return;
          const snap = deepClone(deck);
          const avgCx = list.reduce((s, x) => s + x.x + x.w / 2, 0) / list.length;
          list.forEach(item => { item.x = Math.round(avgCx - item.w / 2); });
          recordHistory('Align Centers', snap);
          renderAll();
        } else if (act === 'group') {
          groupSelectedElements();
        } else if (act === 'ungroup') {
          ungroupSelectedElements();
        } else if (act === 'save-block') {
          const picked = getSelectedElements();
          const supported = picked.filter(item => ['text', 'rect', 'circle', 'shape', 'divider', 'image', 'triangle'].includes(item.type));
          if (!supported.length) {
            showToast('Select text, shape, image, or divider elements to save as a block.');
            return;
          }
          const model = visualBuilderHelpers.convertSlideElementsToVisualModel(
            supported,
            supported.length > 1 ? 'Slide Group Block' : (supported[0].data?.text?.slice(0, 24) || 'Custom Block'),
            deck.theme
          );
          if (window.KineticVisualBuilder?.openFromModel) {
            window.KineticVisualBuilder.openFromModel(model);
          }
        } else if (act === 'export') {
          openComponentExportModal(el);
        } else if (act === 'dup') {
          duplicateSelectedElement();
        } else if (act === 'lock') {
          const snap = deepClone(deck);
          el.locked = !el.locked;
          recordHistory(el.locked ? 'Lock Element' : 'Unlock Element', snap);
          renderArtboard();
          renderLayers();
        } else if (act === 'del') {
          deleteSelectedElement();
        }
      }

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
        if (!analysis || analysis.blocked || !analysis.payload || typeof deps.buildStandaloneComponentHtml !== 'function') return;
        const btn = document.getElementById('btn-component-export-download');
        if (btn) { btn.disabled = true; btn.textContent = 'Exporting...'; }
        try {
          const opts = activeComponentExportController?.getOptions?.() || {};
          const out = activeComponentExportBuild || activeComponentExportController?.getCachedBuild?.() || (await deps.buildStandaloneComponentHtml({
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
        const compHelpers = deps.componentExportHelpers;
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
          deck,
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
        if (!el || typeof deps.componentExportHelpers?.analyzeComponentExport !== 'function') return;
        if (editingTextId) finishInlineTextEdit();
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
        if (!opts.precomputedAnalysis && !declRecord && typeof deps.componentExportHelpers?.resolveDeclarativeRecordForExport === 'function') {
          const resolved = deps.componentExportHelpers.resolveDeclarativeRecordForExport({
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
          (deck.slides || []).forEach(sl => {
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
          : deps.componentExportHelpers.analyzeComponentExport({
              element: el,
              deck,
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
        const canPreview = Boolean(!analysis.blocked && analysis.payload && deps.exportPreviewHelpers?.mountComponentExportPreviewController && typeof deps.buildPreviewHtmlWithProbe === 'function');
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
            const prof = deps.exportTargetsHelpers?.getExportTargetProfile?.(targetOpts.target);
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
          const intrinsic = deps.exportPreviewHelpers.computeIntrinsicForPayloadElement(
            { type: el.type, w: el.w, h: el.h, rot: el.rot },
            Boolean(declRecord && declRecord.visualModel),
            Number(declRecord?.visualModel?.width) || undefined,
            Number(declRecord?.visualModel?.height) || undefined,
          );
          activeComponentExportController = deps.exportPreviewHelpers.mountComponentExportPreviewController(
            controlsHost,
            previewHost,
            {
              elementType: String(el.type || 'component'),
              isDeclarative: Boolean(declRecord && declRecord.visualModel),
              intrinsic,
              initialOptions: { target: 'standalone-html' },
              buildCleanHtml: (targetOpts) => deps.buildStandaloneComponentHtml({
                filename: analysis.filename,
                title: analysis.componentName,
                payload: analysis.payload,
                target: targetOpts.target,
                outerBackground: targetOpts.outerBackground,
                includeReset: targetOpts.includeReset,
                assetDecodedBytes: as.embeddedDecodedBytes || 0,
              }),
              buildPreviewSrcdoc: (cleanHtml, nonce) => deps.buildPreviewHtmlWithProbe(cleanHtml, nonce),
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
        } else if (!analysis.blocked && analysis.payload && typeof deps.buildStandaloneComponentHtml === 'function') {
          deps.buildStandaloneComponentHtml({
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


      function getArrowStagePts(el, slide = null) {
        if (!el || el.type !== 'arrow') return null;
        const d = el.data || {};
        if (slide && d.fromId && d.toId) {
          const loc = computeConnectorPts(el, slide);
          if (loc) return { x1: el.x + loc.x1, y1: el.y + loc.y1, x2: el.x + loc.x2, y2: el.y + loc.y2 };
        }
        if (d.pts && Number.isFinite(d.pts.x1) && Number.isFinite(d.pts.y1) && Number.isFinite(d.pts.x2) && Number.isFinite(d.pts.y2)) {
          return d.pts;
        }
        const cx = el.x + el.w / 2, cy = el.y + el.h / 2;
        const half = Math.max(20, (el.w - 16) / 2);
        const rad = ((el.rot || 0) * Math.PI) / 180;
        const dx = Math.cos(rad) * half, dy = Math.sin(rad) * half;
        const pts = { x1: Math.round(cx - dx), y1: Math.round(cy - dy), x2: Math.round(cx + dx), y2: Math.round(cy + dy) };
        if (!el.data) el.data = {};
        el.data.pts = pts;
        syncArrowBoxFromPts(el);
        return pts;
      }

      function shiftArrowPts(el, dx, dy) {
        if (el?.type === 'arrow' && el.data?.pts) {
          el.data.pts.x1 += dx; el.data.pts.x2 += dx;
          el.data.pts.y1 += dy; el.data.pts.y2 += dy;
        }
      }

      function resolveConnectorPts(el, slide) {
        if (!el || el.type !== 'arrow') return null;
        if (el.data?.fromId && el.data?.toId) {
          const loc = computeConnectorPts(el, slide);
          if (loc) return { x1: el.x + loc.x1, y1: el.y + loc.y1, x2: el.x + loc.x2, y2: el.y + loc.y2 };
        }
        const p = el.data?.pts;
        return (p && Number.isFinite(p.x1) && Number.isFinite(p.y1) && Number.isFinite(p.x2) && Number.isFinite(p.y2)) ? { ...p } : null;
      }



      function updateAnchoredConnectors(slide, syncDom = false) {
        if (!slide) return [];
        const updated = [];
        const elementsById = new Map((slide.elements || []).map(item => [item.id, item]));
        (slide.elements || []).forEach(el => {
          if (el.type !== 'arrow' || !el.data?.fromId || !el.data?.toId) return;
          const pts = computeConnectorPts(el, slide, elementsById);
          if (!pts) return;
          updated.push(el.id);
          if (syncDom) {
            const node = getRenderedElementNode(el.id);
            if (node) {
              applyElementBoxStyle(node, el, slide);
              const content = node.querySelector('.el-content');
              if (content) buildElementContent(el, content);
            }
          }
        });
        return updated;
      }

      function groupSelectedElements() {
        const slide = getCurrentSlide();
        const list = getSelectedElements();
        if (!slide || list.length < 2) return;
        const snap = deepClone(deck);
        const gid = uid('grp');
        list.forEach(item => { item.groupId = gid; });
        recordHistory('Group Elements', snap);
        renderAll();
        showToast(`GROUPED ${list.length} ELEMENTS`);
      }

      function ungroupSelectedElements() {
        const slide = getCurrentSlide();
        const list = getSelectedElements().filter(x => x.groupId);
        if (!slide || !list.length) return;
        const snap = deepClone(deck);
        const gids = new Set(list.map(x => x.groupId));
        slide.elements.forEach(item => { if (item.groupId && gids.has(item.groupId)) delete item.groupId; });
        recordHistory('Ungroup Elements', snap);
        renderAll();
        showToast('UNGROUPED ELEMENTS');
      }

      function duplicateSelectedElement() {
        const slide = getCurrentSlide();
        const list = getSelectedElements();
        if (!slide || !list.length) return;
        const snap = deepClone(deck);
        let maxZ = Math.max(0, ...slide.elements.map(x => x.z || 1));
        const grpMap = new Map();
        const idMap = new Map();
        const clones = [];
        const newIds = [];
        list.forEach(el => {
          const bakedPts = el.type === 'arrow' ? resolveConnectorPts(el, slide) : null;
          const clone = deepClone(el);
          if (bakedPts) { clone.data = clone.data || {}; clone.data.pts = bakedPts; }
          clone.id = uid('el');
          idMap.set(el.id, clone.id);
          if (clone.groupId) {
            if (!grpMap.has(clone.groupId)) grpMap.set(clone.groupId, uid('grp'));
            clone.groupId = grpMap.get(clone.groupId);
          }
          clone.x = clamp(el.x + 28, 0, STAGE_W - 60);
          clone.y = clamp(el.y + 28, 0, STAGE_H - 60);
          shiftArrowPts(clone, clone.x - el.x, clone.y - el.y);
          clone.z = ++maxZ;
          clone.locked = false;
          clones.push(clone);
          slide.elements.push(clone);
          newIds.push(clone.id);
        });
        clones.forEach(c => {
          if (c.type === 'arrow' && c.data) {
            if (idMap.has(c.data.fromId) && idMap.has(c.data.toId)) {
              c.data.fromId = idMap.get(c.data.fromId);
              c.data.toId = idMap.get(c.data.toId);
            } else if (c.data.fromId || c.data.toId) {
              // Endpoints were not copied too: detach so the copy stays where it was placed.
              c.data.fromId = '';
              c.data.toId = '';
            }
          }
        });
        setSelection(newIds, newIds[0]);
        recordHistory(list.length > 1 ? 'Duplicate Elements' : 'Duplicate Element', snap);
        renderAll();
      }

      function copySelectedElements() {
        const list = getSelectedElements();
        if (!list.length) return false;
        const copySlide = getCurrentSlide();
        elementClipboard = list.map(el => {
          const baked = el.type === 'arrow' ? resolveConnectorPts(el, copySlide) : null;
          const c = deepClone(el);
          if (baked) { c.data = c.data || {}; c.data.pts = baked; }
          return c;
        });
        clipboardPasteCount = 0;
        showToast(`COPIED ${elementClipboard.length} ELEMENT${elementClipboard.length > 1 ? 'S' : ''}`);
        return true;
      }

      function pasteClipboardElements() {
        const slide = getCurrentSlide();
        if (!slide || !elementClipboard.length) return false;
        const snap = deepClone(deck);
        let maxZ = Math.max(0, ...slide.elements.map(x => x.z || 1));
        const hasSameIds = elementClipboard.some(c => slide.elements.some(e => e.id === c.id));
        const shift = 24 * (clipboardPasteCount + (hasSameIds ? 1 : 0));
        clipboardPasteCount += 1;
        const grpMap = new Map();
        const idMap = new Map();
        const clones = [];
        const newIds = [];
        elementClipboard.forEach(src => {
          const clone = deepClone(src);
          clone.id = uid('el');
          idMap.set(src.id, clone.id);
          if (clone.groupId) {
            if (!grpMap.has(clone.groupId)) grpMap.set(clone.groupId, uid('grp'));
            clone.groupId = grpMap.get(clone.groupId);
          }
          const origCloneX = clone.x, origCloneY = clone.y;
          clone.x = clamp(clone.x + shift, 0, STAGE_W - 40);
          clone.y = clamp(clone.y + shift, 0, STAGE_H - 40);
          shiftArrowPts(clone, clone.x - origCloneX, clone.y - origCloneY);
          clone.z = ++maxZ;
          clone.locked = false;
          clones.push(clone);
          slide.elements.push(clone);
          newIds.push(clone.id);
        });
        clones.forEach(c => {
          if (c.type === 'arrow' && c.data) {
            if (idMap.has(c.data.fromId) && idMap.has(c.data.toId)) {
              c.data.fromId = idMap.get(c.data.fromId);
              c.data.toId = idMap.get(c.data.toId);
            } else if (c.data.fromId || c.data.toId) {
              // Endpoints were not copied too: detach so the copy stays where it was placed.
              c.data.fromId = '';
              c.data.toId = '';
            }
          }
        });
        setSelection(newIds, newIds[0]);
        recordHistory(newIds.length > 1 ? 'Paste Elements' : 'Paste Element', snap);
        renderAll();
        showToast(`PASTED ${newIds.length} ELEMENT${newIds.length > 1 ? 'S' : ''}`);
        return true;
      }

      function deleteSelectedElement() {
        const slide = getCurrentSlide();
        const list = getSelectedElements().filter(x => !x.locked);
        if (!slide || !list.length) return;
        const snap = deepClone(deck);
        const delSet = new Set(list.map(x => x.id));
        const removedElements = slide.elements.filter(x => delSet.has(x.id) || (x.data && (delSet.has(x.data.fromId) || delSet.has(x.data.toId))));
        removedElements.forEach(item => disposeComponentRuntime(item.id, 'element-deleted'));
        slide.elements = slide.elements.filter(x => !delSet.has(x.id) && !(x.data && (delSet.has(x.data.fromId) || delSet.has(x.data.toId))));
        setSelection([], null);
        rightInspector.classList.add('hidden');
        recordHistory(list.length > 1 ? 'Delete Elements' : 'Delete Element', snap);
        renderAll();
        fitArtboard();
      }

      /* ----------------------------------------------------------------------
         11. RIGHT-HAND INTERACTIVE BLOCK CUSTOMIZER (ZERO-CODE SCHEMA EDITOR)
         ---------------------------------------------------------------------- */
      let railAutoCollapsed = false;
      const drawerBackdrop = document.createElement('div');
      drawerBackdrop.id = 'kds-drawer-backdrop';
      document.body.appendChild(drawerBackdrop);
      __lc.add(() => { drawerBackdrop.remove(); deckLibraryModal?.remove(); });
      function syncDrawerBackdrop() {
        const narrow = window.innerWidth <= 960;
        const anyOpen = !railDrawer.classList.contains('hidden') || !rightInspector.classList.contains('hidden');
        drawerBackdrop.classList.toggle('open', narrow && anyOpen);
      }
      drawerBackdrop.addEventListener('click', () => {
        railAutoCollapsed = false;
        if (!railDrawer.classList.contains('hidden')) {
          railDrawer.classList.add('hidden');
          btnCollapseRail.innerHTML = '&raquo;';
        }
        rightInspector.classList.add('hidden');
        syncDrawerBackdrop();
        fitArtboard();
      });

      function openRightBlockInspector() {
        const el = getSelectedElement();
        if (!el) return;
        rightInspector.classList.remove('hidden');
        if (window.innerWidth < 1400 && !railDrawer.classList.contains('hidden')) { btnCollapseRail.click(); railAutoCollapsed = true; }
        syncDrawerBackdrop();
        renderRightBlockInspector();
        fitArtboard();
      }

      document.getElementById('btn-close-right-insp').addEventListener('click', () => {
        rightInspector.classList.add('hidden');
        if (railAutoCollapsed && window.innerWidth > 960) { railAutoCollapsed = false; btnCollapseRail.click(); }
        else railAutoCollapsed = false;
        syncDrawerBackdrop();
        fitArtboard();
      });

      function addInspField(parent, label, value, onChange, multiline = false) {
        const wrap = document.createElement('label');
        wrap.className = 'block space-y-1';
        wrap.innerHTML = `<span class="text-[10px] font-bold uppercase text-muted">${escHtml(label)}</span>`;
        const input = multiline ? document.createElement('textarea') : document.createElement('input');
        input.className = 'w-full bg-soft border border-obsidian rounded px-2 py-1.5 font-mono-code text-[11px] focus:outline-none focus:border-orange';
        if (multiline) input.rows = 3;
        else input.type = 'text';
        input.value = value ?? '';
        let snapBefore = null;
        input.addEventListener('focus', () => { snapBefore = deepClone(deck); });
        input.addEventListener('input', () => {
          onChange(input.value);
          renderArtboard();
        });
        input.addEventListener('change', () => {
          if (snapBefore) recordHistory('Edit Block', snapBefore);
          snapBefore = null;
        });
        wrap.appendChild(input);
        parent.appendChild(wrap);
      }

      function addInspSelect(parent, label, options, value, onChange) {
        const wrap = document.createElement('label');
        wrap.className = 'block space-y-1';
        wrap.innerHTML = `<span class="text-[10px] font-bold uppercase text-muted">${escHtml(label)}</span>`;
        const sel = document.createElement('select');
        sel.className = 'w-full bg-soft border border-obsidian rounded px-2 py-1.5 font-mono-code text-[11px] cursor-pointer focus:outline-none focus:border-orange';
        options.forEach(([v, l]) => { const o = document.createElement('option'); o.value = v; o.textContent = l; sel.appendChild(o); });
        sel.value = value;
        sel.addEventListener('change', () => {
          const snap = deepClone(deck);
          onChange(sel.value);
          recordHistory('Edit Block', snap);
          renderArtboard();
          renderRightBlockInspector();
        });
        wrap.appendChild(sel);
        parent.appendChild(wrap);
      }

      function addInspCheck(parent, label, checked, onChange) {
        const row = document.createElement('label');
        row.className = 'flex items-center gap-2 text-[11px] font-bold cursor-pointer py-0.5';
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = !!checked;
        cb.className = 'accent-[#FF5500]';
        cb.addEventListener('change', () => {
          const snap = deepClone(deck);
          onChange(cb.checked);
          recordHistory('Edit Block', snap);
          renderArtboard();
          renderRightBlockInspector();
        });
        row.append(cb, document.createTextNode(label));
        parent.appendChild(row);
      }

      function addInspColor(parent, label, value, onChange) {
        const wrap = document.createElement('label'); wrap.className = 'block space-y-1';
        const title = document.createElement('span'); title.className = 'block text-[10px] font-bold uppercase text-muted'; title.textContent = label;
        const row = document.createElement('span'); row.className = 'flex items-center gap-2';
        const input = document.createElement('input'); input.type = 'color'; input.value = /^#[0-9a-f]{6}$/i.test(String(value || '')) ? value : '#121212';
        input.className = 'swatch-input'; let snapBefore = null;
        input.addEventListener('focus', () => { snapBefore = deepClone(deck); });
        input.addEventListener('input', () => { onChange(input.value); renderArtboard(); });
        input.addEventListener('change', () => { if (snapBefore) recordHistory('Edit Component Color', snapBefore); snapBefore = null; });
        const hex = document.createElement('code'); hex.className = 'text-[10px] font-mono-code text-muted'; hex.textContent = input.value.toUpperCase();
        input.addEventListener('input', () => { hex.textContent = input.value.toUpperCase(); });
        row.append(input, hex); wrap.append(title, row); parent.appendChild(wrap);
      }

      function addInspVizColor(parent, label, colorValue, modeValue, fallbackIndex, onUpdate) {
        const wrap = document.createElement('div');
        wrap.className = 'space-y-1';
        const title = document.createElement('span');
        title.className = 'block text-[10px] font-bold uppercase text-muted';
        title.textContent = label;
        const row = document.createElement('div');
        row.className = 'flex items-center gap-1.5';

        let curColor = String(colorValue || '');
        let curMode = normalizeVizColorMode(curColor, modeValue);

        const sel = document.createElement('select');
        sel.className = 'flex-1 min-w-0 bg-soft border border-obsidian rounded px-1.5 py-1 font-mono-code text-[10px]';
        VIZ_COLOR_MODES.forEach(([v, t]) => sel.add(new Option(t, v)));
        sel.value = curMode;

        const picker = document.createElement('input');
        picker.type = 'color';
        picker.className = 'swatch-input shrink-0';
        picker.title = 'Pick custom color';

        const resetBtn = document.createElement('button');
        resetBtn.type = 'button';
        resetBtn.className = 'brutal-btn bg-cream rounded px-1.5 py-1 text-[10px] font-bold shrink-0 leading-none';
        resetBtn.textContent = '↺';
        resetBtn.title = 'Reset to Auto (Theme)';

        const syncUi = () => {
          sel.value = curMode;
          picker.value = resolveVizColor(curColor, curMode, fallbackIndex, true);
          resetBtn.disabled = curMode === 'auto';
          resetBtn.style.opacity = curMode === 'auto' ? '0.4' : '1';
        };
        syncUi();

        let snapBefore = null;
        sel.addEventListener('change', () => {
          const snap = deepClone(deck);
          curMode = sel.value;
          if (curMode === 'custom') curColor = picker.value.toUpperCase();
          else if (curMode === 'auto') curColor = '';
          onUpdate({ color: curColor, colorMode: curMode });
          recordHistory('Edit Visual Color', snap);
          syncUi();
          renderArtboard();
        });
        picker.addEventListener('pointerdown', () => { if (!snapBefore) snapBefore = deepClone(deck); });
        picker.addEventListener('focus', () => { if (!snapBefore) snapBefore = deepClone(deck); });
        picker.addEventListener('input', () => {
          curColor = picker.value.toUpperCase();
          curMode = 'custom';
          onUpdate({ color: curColor, colorMode: 'custom' });
          sel.value = 'custom';
          resetBtn.disabled = false;
          resetBtn.style.opacity = '1';
          renderArtboard();
        });
        picker.addEventListener('change', () => {
          if (snapBefore) recordHistory('Edit Visual Color', snapBefore);
          snapBefore = null;
          syncUi();
        });
        resetBtn.addEventListener('click', () => {
          if (curMode === 'auto') return;
          const snap = deepClone(deck);
          curColor = '';
          curMode = 'auto';
          onUpdate({ color: '', colorMode: 'auto' });
          recordHistory('Reset Visual Color', snap);
          syncUi();
          renderArtboard();
        });

        row.append(sel, picker, resetBtn);
        wrap.append(title, row);
        parent.appendChild(wrap);
      }

      function addInspRange(parent, label, value, onChange, min = 0, max = 100, step = 1) {
        const wrap = document.createElement('label'); wrap.className = 'block space-y-1';
        const head = document.createElement('span'); head.className = 'flex items-center justify-between text-[10px] font-bold uppercase text-muted';
        const name = document.createElement('span'); name.textContent = label;
        const output = document.createElement('output'); output.className = 'font-mono-code'; output.textContent = String(value ?? min); head.append(name, output);
        const input = document.createElement('input'); input.type = 'range'; input.min = String(min); input.max = String(max); input.step = String(step); input.value = String(value ?? min); input.className = 'kinetic-range';
        let snapBefore = null;
        input.addEventListener('focus', () => { snapBefore = deepClone(deck); });
        input.addEventListener('input', () => { const next = Number(input.value); output.textContent = String(next); onChange(next); renderArtboard(); });
        input.addEventListener('change', () => { if (snapBefore) recordHistory('Edit Component Value', snapBefore); snapBefore = null; });
        wrap.append(head, input); parent.appendChild(wrap);
      }

      function inspEdit(label, fn) {
        const snap = deepClone(deck), top = blockInspBody.scrollTop;
        fn();
        recordHistory(label, snap);
        renderArtboard();
        renderRightBlockInspector();
        blockInspBody.scrollTop = top;
      }
      function inspButton(text, onClick) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'brutal-btn bg-cream px-2 py-1 rounded text-[10px] font-bold' + (text.length > 1 ? ' w-full' : ' shrink-0');
        btn.textContent = text;
        btn.addEventListener('click', onClick);
        return btn;
      }

      function addInspNumber(parent, label, value, onChange, step = 'any') {
        const wrap = document.createElement('label');
        wrap.className = 'block space-y-1';
        wrap.innerHTML = `<span class="text-[10px] font-bold uppercase text-muted">${escHtml(label)}</span>`;
        const inp = document.createElement('input');
        inp.type = 'number';
        inp.step = step;
        inp.value = value ?? 0;
        inp.className = 'w-full bg-soft border border-obsidian rounded px-2 py-1.5 font-mono-code text-[11px] focus:outline-none focus:border-orange';
        let snapBefore = null;
        inp.addEventListener('focus', () => { snapBefore = deepClone(deck); });
        inp.addEventListener('input', () => {
          if (inp.value.trim() === '') return;   // empty while retyping: keep the old value
          const n = Number(inp.value);
          if (Number.isFinite(n)) { onChange(n); renderArtboard(); }
        });
        inp.addEventListener('change', () => {
          if (snapBefore) recordHistory('Edit Block', snapBefore);
          snapBefore = null;
        });
        wrap.appendChild(inp);
        parent.appendChild(wrap);
      }

      function addInspImageUpload(parent, label, currentSrc, onPick) {
        const box = document.createElement('div');
        box.className = 'space-y-1.5 p-2.5 border border-obsidian rounded-lg bg-soft/60';
        box.innerHTML = `<div class="text-[10px] font-bold uppercase text-muted">${escHtml(label)}</div>`;
        const row = document.createElement('div');
        row.className = 'flex gap-1.5';
        const fileBtn = document.createElement('button');
        fileBtn.type = 'button';
        fileBtn.className = 'brutal-btn-orange px-2.5 py-1 rounded text-[10px] font-bold flex-1';
        fileBtn.textContent = 'UPLOAD IMAGE';
        const clrBtn = document.createElement('button');
        clrBtn.type = 'button';
        clrBtn.className = 'brutal-btn bg-cream px-2 py-1 rounded text-[10px] font-bold';
        clrBtn.textContent = 'CLEAR';
        const fileInp = document.createElement('input');
        fileInp.type = 'file';
        fileInp.accept = 'image/*';
        fileInp.className = 'hidden';
        fileBtn.addEventListener('click', () => fileInp.click());
        fileInp.addEventListener('change', async () => {
          const f = fileInp.files && fileInp.files[0];
          if (!f) return;
          try {
            const url = await compressImageFile(f);
            const snap = deepClone(deck);
            onPick(url);
            recordHistory('Set Image', snap);
            renderArtboard();
            renderRightBlockInspector();
            showToast('IMAGE ADDED');
          } catch (_) {
            showToast('COULD NOT LOAD IMAGE');
          }
        });
        clrBtn.addEventListener('click', () => {
          const snap = deepClone(deck);
          onPick('');
          recordHistory('Clear Image', snap);
          renderArtboard();
          renderRightBlockInspector();
        });
        row.append(fileBtn, clrBtn, fileInp);
        box.appendChild(row);
        addInspField(box, 'Or Image URL', currentSrc && !currentSrc.startsWith('data:') ? currentSrc : '', v => onPick(v.trim()));
        parent.appendChild(box);
      }

      function componentInspectorApi(el) {
        return {
          element: el,
          data: el.data || (el.data = {}),
          deck,
          container: blockInspBody,
          addField: (label, value, update, multiline = false) => addInspField(blockInspBody, label, value, update, multiline),
          addSelect: (label, options, value, update) => addInspSelect(blockInspBody, label, options, value, update),
          addCheck: (label, value, update) => addInspCheck(blockInspBody, label, value, update),
          addNumber: (label, value, update, step = 'any') => addInspNumber(blockInspBody, label, value, update, step),
          addColor: (label, value, update) => addInspColor(blockInspBody, label, value, update),
          addRange: (label, value, update, min = 0, max = 100, step = 1) => addInspRange(blockInspBody, label, value, update, min, max, step),
          addImageUpload: (label, value, update) => addInspImageUpload(blockInspBody, label, value, update),
          button: (label, action) => inspButton(label, action),
          edit: (label, action) => inspEdit(label, action),
          mutate(label, fn) {
            const snap = deepClone(deck);
            fn(el, el.data);
            recordHistory(label || 'Edit Component', snap);
            renderArtboard(); renderRightBlockInspector();
          },
          set(path, value, label = 'Edit Component') {
            const snap = deepClone(deck);
            writeComponentField(el.data, path, value);
            recordHistory(label, snap);
            renderArtboard(); renderRightBlockInspector();
          },
          refresh: () => { delete widgetRuntime[el.id]; renderArtboard(); },
          renderArtboard,
          renderInspector: renderRightBlockInspector,
          recordHistory,
          scheduleSave,
          helpers: COMPONENT_DEV_HELPERS,
          escape: escHtml
        };
      }

      function readComponentField(data, path) {
        return String(path || '').split('.').filter(Boolean).reduce((value, key) => value == null ? undefined : value[key], data);
      }
      function writeComponentField(data, path, value) {
        const keys = String(path || '').split('.').filter(Boolean);
        if (!keys.length) return;
        let target = data;
        for (const key of keys.slice(0, -1)) {
          if (!target[key] || typeof target[key] !== 'object') target[key] = {};
          target = target[key];
        }
        target[keys[keys.length - 1]] = value;
      }
      function renderSchemaComponentInspector(el, definition, api) {
        blockInspTitle.textContent = definition.name;
        blockInspBody.innerHTML = '';
        const fields = Array.isArray(definition.fields) ? definition.fields : [];
        const hasSections = definition.visualTemplate || fields.some(f => f && f.section);

        const renderFieldInto = (host, field) => {
          if (!field || !field.path) return;
          if (field.showWhen) {
            const actual = readComponentField(el.data, field.showWhen.path);
            const expected = field.showWhen.equals;
            const matches = Array.isArray(expected) ? expected.includes(actual) : Object.is(actual, expected);
            if (!matches) return;
          }
          const value = readComponentField(el.data, field.path);
          const update = next => {
            writeComponentField(el.data, field.path, next);
            if (field.overrideKey) {
              if (!Array.isArray(el.data.__visualOverrides)) el.data.__visualOverrides = [];
              if (!el.data.__visualOverrides.includes(field.overrideKey)) el.data.__visualOverrides.push(field.overrideKey);
            }
          };
          const localApi = {
            addField: (l, v, fn, ml) => addInspField(host, l, v, x => { fn(x); delete widgetRuntime[el.id]; }, ml),
            addNumber: (l, v, fn, s) => addInspNumber(host, l, v, x => { fn(x); delete widgetRuntime[el.id]; }, s),
            addSelect: (l, opts, v, fn) => addInspSelect(host, l, opts, v, x => { fn(x); delete widgetRuntime[el.id]; }),
            addCheck: (l, v, fn) => addInspCheck(host, l, v, x => { fn(x); delete widgetRuntime[el.id]; }),
            addColor: (l, v, fn) => {
              const row = document.createElement('label');
              row.className = 'flex items-center justify-between gap-2 text-[10px] font-bold text-muted';
              row.innerHTML = `<span>${escHtml(l)}</span><input type="color" class="w-8 h-6 rounded border border-obsidian cursor-pointer bg-cream" value="${/^#[0-9a-f]{6}$/i.test(String(v || '')) ? v : '#121212'}" />`;
              const inp = row.querySelector('input');
              inp.addEventListener('input', () => { fn(inp.value); delete widgetRuntime[el.id]; renderArtboard(); });
              host.appendChild(row);
            },
            addRange: (l, v, fn, mn, mx, st) => api.addRange(l, v, fn, mn, mx, st),
          };
          const label = field.shortLabel || field.label || field.path;
          if (field.type === 'select') localApi.addSelect(label, field.options || [], value, update);
          else if (field.type === 'checkbox') localApi.addCheck(label, value, update);
          else if (field.type === 'number') localApi.addNumber(label, value, update, field.step ?? 'any');
          else if (field.type === 'color') localApi.addColor(label, value, update);
          else if (field.type === 'range') localApi.addRange(label, value, update, field.min ?? 0, field.max ?? 100, field.step ?? 1);
          else localApi.addField(label, value, update, field.type === 'textarea');
        };

        if (!hasSections) {
          fields.forEach(field => renderFieldInto(blockInspBody, field));
          return;
        }

        // Compact grouped inspector for Visual Components
        const topRow = document.createElement('div');
        topRow.className = 'flex items-center justify-between gap-2 pb-2 mb-2 border-b border-subtle';
        const info = document.createElement('span');
        info.className = 'text-[10px] text-muted';
        const partCount = Array.isArray(el.data?.elements) ? el.data.elements.length : 0;
        info.textContent = `${partCount} part${partCount === 1 ? '' : 's'} · instance overrides`;
        topRow.appendChild(info);
        if (window.KineticVisualBuilder?.edit) {
          const editBtn = document.createElement('button');
          editBtn.type = 'button';
          editBtn.className = 'brutal-btn bg-cream px-2 py-1 rounded text-[9px] font-bold cursor-pointer shrink-0';
          editBtn.textContent = 'Edit design';
          editBtn.addEventListener('click', () => {
            try { window.KineticVisualBuilder.edit(el.type); } catch (err) { showToast(err?.message || String(err)); }
          });
          topRow.appendChild(editBtn);
        }
        blockInspBody.appendChild(topRow);

        const groups = new Map();
        fields.forEach(field => {
          if (!field || !field.path) return;
          const gKey = field.section || (field.path === 'title' || field.path === 'subtitle'
            ? 'Heading & Description'
            : field.path.startsWith('variables.')
              ? 'Variables'
              : 'Parts');
          if (!groups.has(gKey)) groups.set(gKey, []);
          groups.get(gKey).push(field);
        });

        let groupIdx = 0;
        groups.forEach((groupFields, groupName) => {
          const isAlwaysOpen = groupName === 'Variables';
          const details = document.createElement('details');
          details.className = 'border border-subtle rounded-lg bg-soft mb-2 overflow-hidden';
          details.open = isAlwaysOpen || (groupIdx === 0 && groupName !== 'Heading & Description');
          const summary = document.createElement('summary');
          summary.className = 'px-2.5 py-2 text-[10px] font-bold cursor-pointer select-none flex items-center justify-between hover:bg-cream/60';
          summary.innerHTML = `<span class="truncate">${escHtml(groupName)}</span><span class="text-[9px] text-muted font-normal shrink-0 ml-2">${groupFields.length}</span>`;
          const inner = document.createElement('div');
          inner.className = 'p-2.5 space-y-2 border-t border-subtle bg-cream';
          groupFields.forEach(field => renderFieldInto(inner, field));
          details.append(summary, inner);
          blockInspBody.appendChild(details);
          groupIdx++;
        });
      }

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
            const snap = deepClone(deck);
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
              const snap = deepClone(deck);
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
            const snap = deepClone(deck);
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
              const snap = deepClone(deck);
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
            const snap = deepClone(deck);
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
              const snap = deepClone(deck);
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
            const snap = deepClone(deck);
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
              const snap = deepClone(deck);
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
            const snap = deepClone(deck);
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
              const snap = deepClone(deck);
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
            const snap = deepClone(deck);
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
              const snap = deepClone(deck);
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
            const snap = deepClone(deck);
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
              const snap = deepClone(deck);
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
            const snap = deepClone(deck);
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
              const snap = deepClone(deck);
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
            const snap = deepClone(deck);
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
              const snap = deepClone(deck);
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
            const snap = deepClone(deck);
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
              const snap = deepClone(deck);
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
            const snap = deepClone(deck);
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
            const snap = deepClone(deck);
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
                const snap = deepClone(deck);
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
            const snap = deepClone(deck);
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
              const snap = deepClone(deck);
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

      let inspTab = 'Content';
      function renderRightBlockInspector() {
        const el = getSelectedElement();
        if (!el) {
          rightInspector.classList.add('hidden');
          return;
        }
        const definition = getComponentDefinition(el.type);
        const api = componentInspectorApi(el);
        if (definition?.renderInspector) definition.renderInspector(el, api);
        else if (definition?.fields?.length) renderSchemaComponentInspector(el, definition, api);
        else renderLegacyBlockInspector();
        renderBlockInspectorTabs(el);
      }
      function renderBlockInspectorTabs(el) {
        if (!el) return;
        [...blockInspBody.children].forEach(c => { c.dataset.tab ||= 'Content'; });
        const st = el.style || {}, box = document.createElement('div');
        box.dataset.tab = 'Style'; box.className = 'space-y-2';
        const hasBlockText = INTERACTIVE_TYPES.has(el.type) || LEGACY_TYPES.has(el.type);
        [['Fill', 'bg', 'color'], ['Text colour', 'color', 'color'], ['Border colour', 'border', 'color'], ['Border width', 'borderWidth', 'number'],
         ['Corner radius', 'radius', 'number'], [hasBlockText ? 'Text scale' : 'Font size', 'fontSize', 'number'], ['Opacity (0–1)', 'opacity', 'number'], ['Shadow', 'shadow', 'checkbox']].forEach(([name, key, type]) => {
          const l = document.createElement('label'); l.className = 'flex items-center justify-between gap-2';
          l.innerHTML = `<span>${name}</span><input type="${type}" class="border border-obsidian rounded ${type === 'number' ? 'w-20 px-2' : ''}">`;
          const i = l.lastChild;
          if (type === 'checkbox') i.checked = !!st[key];
          else if (type === 'number') {
            const [lo, hi] = { borderWidth: [0, 20], radius: [0, 200], fontSize: [8, hasBlockText ? 70 : 160], opacity: [0, 1] }[key];
            i.min = lo; i.max = hi; i.step = key === 'opacity' ? .1 : 1;
            i.value = Math.min(hi, Math.max(lo, st[key] ?? { fontSize: 16, opacity: 1 }[key] ?? 0));
          } else i.value = /^#[0-9a-f]{6}$/i.test(st[key]) ? st[key] : '#000000';
          i.onchange = () => mutateSelectedStyle('Style: ' + name, t => {
            if (key === 'bg' && t.data && t.data.hollow) t.data.hollow = false;
            t.style[key] = type === 'checkbox' ? i.checked : type === 'number'
              ? Math.min(Number(i.max), Math.max(Number(i.min), Number(i.value))) : i.value;
          });
          box.appendChild(l);
        });
        if (hasBlockText) {
          const hint = document.createElement('p');
          hint.className = 'text-[10px] text-muted leading-snug';
          hint.textContent = 'Text scale grows or shrinks all text proportionally. To set an exact pixel size or a different colour for one heading or paragraph, use EDIT PARTS above the slide and the SIZE px / COLOR controls on the selected text.';
          box.appendChild(hint);
        }
        const tabs = document.createElement('div'); tabs.className = 'insp-tabs'; tabs.setAttribute('role', 'tablist');
        const show = name => {
          inspTab = name;
          [...blockInspBody.children].forEach(c => { if (c !== tabs) c.style.display = c.dataset.tab === name ? '' : 'none'; });
          [...tabs.children].forEach(b => b.setAttribute('aria-selected', b.textContent === name));
        };
        ['Content', 'Style', 'Interactions'].forEach(n => { const b = document.createElement('button'); b.textContent = n; b.onclick = () => show(n); tabs.appendChild(b); });
        blockInspBody.append(box); blockInspBody.prepend(tabs);
        show(inspTab);
      }

      function renderLegacyBlockInspector() {
        const el = getSelectedElement();
        if (!el) {
          rightInspector.classList.add('hidden');
          return;
        }
        const meta = BLOCK_CATALOG.find(b => b.type === el.type);
        blockInspTitle.textContent = meta ? meta.name : 'Element: ' + el.type;
        blockInspBody.innerHTML = '';
        const d = el.data;

        const refreshRuntimeAndArtboard = () => {
          delete widgetRuntime[el.id];
          renderArtboard();
        };

        // ---- 1. QUIZ / POLL ----
        if (el.type === 'arrow') {
          const slide = getCurrentSlide();
          const others = (slide?.elements || []).filter(x => x.id !== el.id && x.type !== 'arrow');
          const elOpts = [['', 'None (Free Arrow)'], ...others.map(x => [x.id, describeElement(x).slice(0, 32)])];
          const sideOpts = [['auto', 'Auto Edge'], ['left', 'Left'], ['right', 'Right'], ['top', 'Top'], ['bottom', 'Bottom']];
          addInspSelect(blockInspBody, 'Start From Element', elOpts, d.fromId || '', v => {
            d.fromId = v;
            updateAnchoredConnectors(slide);
          });
          addInspSelect(blockInspBody, 'End At Element', elOpts, d.toId || '', v => {
            d.toId = v;
            updateAnchoredConnectors(slide);
          });
          const sRow = document.createElement('div'); sRow.className = 'grid grid-cols-2 gap-1.5';
          addInspSelect(sRow, 'Start Edge', sideOpts, d.fromSide || 'auto', v => { d.fromSide = v; updateAnchoredConnectors(slide); });
          addInspSelect(sRow, 'End Edge', sideOpts, d.toSide || 'auto', v => { d.toSide = v; updateAnchoredConnectors(slide); });
          blockInspBody.appendChild(sRow);
          addInspSelect(blockInspBody, 'Connector Path', [['straight', 'Straight Line'], ['curved', 'Smooth Curve'], ['elbow', 'Right-Angle Elbow']], d.curve || 'straight', v => { d.curve = v; });
          addInspSelect(blockInspBody, 'Line Pattern', [['solid', 'Solid Line'], ['dashed', 'Dashed Line'], ['dotted', 'Dotted Line']], d.lineStyle || 'solid', v => { d.lineStyle = v; });
          const tipsRow = document.createElement('div'); tipsRow.className = 'grid grid-cols-2 gap-1.5';
          addInspSelect(tipsRow, 'Start Tip', [['none', 'None'], ['arrow', 'Arrow'], ['dot', 'Dot']], d.headStart || 'none', v => { d.headStart = v; });
          addInspSelect(tipsRow, 'End Tip', [['arrow', 'Arrow'], ['none', 'None'], ['dot', 'Dot']], d.headEnd || 'arrow', v => { d.headEnd = v; });
          blockInspBody.appendChild(tipsRow);
          addInspField(blockInspBody, 'Connector Label (optional)', d.label || '', v => { d.label = v; });
        }
        else if (el.type === 'shape') {
          const allShapeOpts = [
            ...SHAPE_CATALOG_2D.map(s => [s.kind, `2D: ${s.name}`]),
            ...SHAPE_CATALOG_3D.map(s => [s.kind, `3D: ${s.name}`])
          ];
          addInspSelect(blockInspBody, 'Shape Geometry', allShapeOpts, d.shapeKind || 'rect', v => { d.shapeKind = v; });
          addInspCheck(blockInspBody, 'Hollow (Outline Only / Transparent Fill)', !!d.hollow, v => {
            d.hollow = v;
            if (!v && !el.style.bg) el.style.bg = deck.theme.orange;
          });
          addInspSelect(blockInspBody, 'Outline Style', [['solid', 'Solid'], ['dashed', 'Dashed'], ['dotted', 'Dotted']], d.lineStyle || 'solid', v => { d.lineStyle = v; });
          addInspField(blockInspBody, 'Inside Label', d.text ?? '', v => { d.text = v; delete d.html; });
        } else if (el.type === 'text' || el.type === 'rect' || el.type === 'circle') {
          addInspField(blockInspBody, 'Text Content', d.text ?? '', v => { d.text = v; delete d.html; }, true);
          const tip = document.createElement('p');
          tip.className = 'text-[10px] text-muted leading-snug';
          tip.textContent = 'Tip: Double-click this element on the canvas to edit formatting inline.';
          blockInspBody.appendChild(tip);
        }

        renderActionsEditor(el);
      }

      function renderActionsEditor(el) {
        const wrap = document.createElement('div');
        wrap.className = (blockInspBody.children.length ? 'pt-3 mt-2 border-t-[1.5px] border-obsidian ' : '') + 'space-y-2.5';
        wrap.dataset.tab = 'Interactions';
        blockInspBody.appendChild(wrap);
        const edit = (label, fn) => { const snap = deepClone(deck); fn(); recordHistory(label, snap); renderArtboard(); renderRightBlockInspector(); };
        const fieldCls = 'w-full min-w-0 bg-soft border border-obsidian rounded px-2 py-1.5 text-[11px] focus:outline-none focus:border-orange';
        const makeSelect = (opts, val, onPick) => {
          const sel = document.createElement('select');
          sel.className = fieldCls + ' cursor-pointer';
          opts.forEach(([v, l]) => { const o = document.createElement('option'); o.value = v; o.textContent = l; sel.appendChild(o); });
          sel.value = val;
          sel.addEventListener('change', () => onPick(sel.value));
          return sel;
        };
        const makeInput = (val, ph, onPick) => {
          const i = document.createElement('input');
          i.type = 'text'; i.value = val ?? ''; i.placeholder = ph; i.className = fieldCls;
          i.addEventListener('change', () => onPick(i.value));
          return i;
        };
        // Reusable "variable <op> value" condition editor (used for action IFs and element visibility)
        const condRow = (parent, obj, key, label) => {
          const c = obj[key], row = document.createElement('div');
          if (!c) {
            row.innerHTML = `<button class="text-[10px] font-bold text-orange cursor-pointer">+ ${label}</button>`;
            row.firstChild.addEventListener('click', () => edit('Add Condition', () => { obj[key] = { name: '', op: '>=', value: '1' }; }));
          } else {
            row.className = 'space-y-1';
            row.innerHTML = `<div class="flex justify-between text-[10px] font-bold text-muted"><span>${label}</span><button class="text-[#D92626] cursor-pointer">REMOVE</button></div><div class="flex gap-1"></div>`;
            row.querySelector('button').addEventListener('click', () => edit('Remove Condition', () => { delete obj[key]; }));
            const line = row.lastChild;
            line.append(makeInput(c.name, 'variable', v => edit('Edit Condition', () => { c.name = cleanName(v); })),
              makeSelect(OPS.map(o => [o, o]), c.op || '==', v => edit('Edit Condition', () => { c.op = v; })),
              makeInput(c.value, 'value', v => edit('Edit Condition', () => { c.value = v; })));
            line.children[1].style.maxWidth = '58px';
          }
          parent.appendChild(row);
        };

        const hdr = document.createElement('div');
        hdr.className = 'flex items-center justify-between';
        hdr.innerHTML = '<span class="text-[10px] font-bold text-orange">&#9889; INTERACTIONS</span><button class="brutal-btn-orange px-2 py-0.5 rounded text-[10px] font-bold">+ ADD</button>';
        hdr.querySelector('button').addEventListener('click', () => edit('Add Action', () => { (el.actions = el.actions || []).push({ on: 'click', type: 'next' }); }));
        wrap.appendChild(hdr);

        const stepBox = document.createElement('div');
        stepBox.className = 'p-2.5 border border-obsidian rounded-lg bg-soft/70 space-y-1.5';
        const stepRow = document.createElement('div');
        stepRow.className = 'grid grid-cols-2 gap-1.5';
        const stepOpts = [['0', 'Always visible'], ['1', 'Clicker Step 1'], ['2', 'Clicker Step 2'], ['3', 'Clicker Step 3'], ['4', 'Clicker Step 4'], ['5', 'Clicker Step 5'], ['6', 'Clicker Step 6']];
        const curStepStr = String(Number(el.step) || 0);
        if (!stepOpts.some(([v]) => v === curStepStr)) stepOpts.push([curStepStr, `Clicker Step ${curStepStr}`]);
        const stepSel = makeSelect(stepOpts, curStepStr, v => edit('Reveal Step', () => { el.step = Math.max(0, Number(v) || 0); }));
        const animSel = makeSelect([['fade-up', 'Anim: Fade Up'], ['pop', 'Anim: Pop'], ['none', 'Anim: None']], el.stepAnim || 'fade-up', v => edit('Reveal Anim', () => { el.stepAnim = v; }));
        stepRow.append(stepSel, animSel);
        stepBox.innerHTML = '<div class="text-[10px] font-bold text-muted uppercase">CLICKER REVEAL STEP (ARROW / SPACE)</div>';
        stepBox.appendChild(stepRow);
        wrap.appendChild(stepBox);

        const hid = document.createElement('label');
        hid.className = 'flex items-center gap-2 text-[10px] font-bold cursor-pointer';
        hid.innerHTML = '<input type="checkbox" class="accent-[#FF5500]" /> Hidden at start (an action can reveal it)';
        const cb = hid.querySelector('input'); cb.checked = !!el.startHidden;
        cb.addEventListener('change', () => edit('Start Hidden', () => { el.startHidden = cb.checked; }));
        wrap.appendChild(hid);
        condRow(wrap, el, 'showIf', 'Show only when…');

        const targets = [['self', '(this element)']];
        deck.slides.forEach((sl, si) => sl.elements.forEach(x => {
          if (x.id !== el.id) targets.push([x.id, `S${si + 1} \u00B7 ${describeElement(x)}`]);
        }));

        if (!(el.actions || []).length) {
          const hint = document.createElement('div');
          hint.className = 'p-2.5 bg-soft border border-subtle rounded text-[10px] text-muted';
          hint.textContent = 'Nothing happens yet. Press + ADD to make this clickable, hoverable, timed, or triggered by block events.';
          wrap.appendChild(hint);
        }

        const triggerOpts = [
          ['click', 'When clicked'],
          ['hover', 'When hovered'],
          ['leave', 'When mouse leaves'],
          ['enter', 'When slide opens'],
          ...(BLOCK_TRIGGERS[el.type] || [])
        ];

        (el.actions || []).forEach((a, idx) => {
          const box = document.createElement('div');
          box.className = 'p-2.5 border border-obsidian rounded-lg bg-soft space-y-1.5';
          const top = document.createElement('div');
          top.className = 'flex items-center justify-between text-[10px] font-bold';
          top.innerHTML = `<span>ACTION ${idx + 1}</span><button class="text-[#D92626] cursor-pointer">REMOVE</button>`;
          top.querySelector('button').addEventListener('click', () => edit('Remove Action', () => el.actions.splice(idx, 1)));
          box.appendChild(top);
          box.appendChild(makeSelect(triggerOpts, a.on || 'click', v => edit('Edit Action', () => { a.on = v; })));
          if (a.on === 'enter') box.appendChild(makeInput(a.delay, 'wait (seconds, optional)', v => edit('Edit Action', () => { a.delay = Math.max(0, Number(v) || 0); })));
          box.appendChild(makeSelect(ACTION_TYPES, a.type, v => edit('Edit Action', () => { a.type = v; })));
          if (a.type === 'goto') {
            if (!a.target) a.target = deck.slides[0].id;
            box.appendChild(makeSelect(deck.slides.map((sl, i) => [sl.id, `${i + 1}. ${sl.title}`]), a.target, v => edit('Edit Action', () => { a.target = v; })));
          }
          if (['show', 'hide', 'toggle', 'anim'].includes(a.type))
            box.appendChild(makeSelect(targets, a.target || 'self', v => edit('Edit Action', () => { a.target = v; })));
          if (a.type === 'anim')
            box.appendChild(makeSelect(ANIMS.map(x => [x, x]), a.anim || 'pulse', v => edit('Edit Action', () => { a.anim = v; })));
          if (a.type === 'setvar' || a.type === 'addvar') {
            box.appendChild(makeInput(a.name, 'variable name (e.g. score)', v => edit('Edit Action', () => { a.name = cleanName(v); })));
            box.appendChild(makeInput(a.value, a.type === 'addvar' ? 'amount (e.g. 1)' : 'value', v => edit('Edit Action', () => { a.value = v; })));
          }
          condRow(box, a, 'if', 'Run only if…');
          wrap.appendChild(box);
        });
      }

      document.getElementById('ctx-actions-btn').addEventListener('click', () => {
        openRightBlockInspector();
        document.getElementById('ctx-toolbar').scrollLeft = 0;
      });

      /* ----------------------------------------------------------------------
         12. ADDING ELEMENTS, INTERACTIVE BLOCKS & SLIDE TEMPLATES
         ---------------------------------------------------------------------- */
      function addElementToCurrentSlide(elObj, label) {
        const slide = getCurrentSlide();
        if (!slide) return;
        const snap = deepClone(deck);
        const maxZ = slide.elements.reduce((m, x) => Math.max(m, x.z || 1), 0);
        elObj.id = uid('el');
        elObj.z = maxZ + 1;
        slide.elements.push(elObj);
        setSelection([elObj.id], elObj.id);
        recordHistory(label, snap);
        renderAll();
        if (INTERACTIVE_TYPES.has(elObj.type)) {
          openRightBlockInspector();
        }
      }

      // Populate Left Rail Interactive Blocks Catalog
      const catalogHost = document.getElementById('blocks-catalog');
      const SECTIONED_BLOCK_TYPES = new Set(['chart-block', 'graph-plot', 'network-graph', 'data-graph']);
      BLOCK_CATALOG.forEach(item => {
        if (SECTIONED_BLOCK_TYPES.has(item.type)) return;   // these live in the CHARTS and GRAPHS tabs
        const btn = document.createElement('button');
        btn.className = 'brutal-btn bg-cream hover:bg-soft p-2.5 rounded-lg text-left flex items-center justify-between gap-2';
        btn.innerHTML = `
          <div class="min-w-0">
            <div class="font-bold text-[11px] truncate">${escHtml(item.name)}</div>
            <div class="text-[9px] text-muted truncate mt-0.5">${escHtml(item.desc)}</div>
          </div>
          <span class="text-orange font-bold text-sm shrink-0">+</span>
        `;
        btn.addEventListener('click', () => {
          const noShell = item.type === 'flip-card' || item.type === 'index-grid';
          addElementToCurrentSlide({
            type: item.type,
            x: Math.round((STAGE_W - item.w) / 2),
            y: Math.round((STAGE_H - item.h) / 2),
            w: item.w,
            h: item.h,
            rot: 0,
            locked: false,
            style: {
              bg: noShell ? '' : '#FBF7F0',
              color: '#121212',
              border: noShell ? '' : '#121212',
              borderWidth: noShell ? 0 : 1.5,
              radius: 12,
              opacity: 1,
              shadow: !noShell,
              fontFamily: 'Space Grotesk',
              fontSize: 14,
              fontWeight: 600,
              italic: false,
              underline: false,
              textAlign: 'left',
              lineHeight: 1.35,
              padding: noShell ? 0 : 14
            },
            data: defaultBlockData(item.type)
          }, `Add ${item.name}`);
        });
        catalogHost.appendChild(btn);
      });


      // Pointer in BLOCKS to the dedicated CHARTS / GRAPHS tabs
      (() => {
        const note = document.createElement('div');
        note.className = 'p-2.5 border border-dashed border-obsidian rounded-lg bg-soft/60 font-mono-code';
        note.innerHTML = `
          <div class="text-[10px] font-bold text-muted mb-1.5">LOOKING FOR CHARTS OR GRAPHS?</div>
          <div class="flex gap-1.5">
            <button type="button" data-open-rail="charts" class="flex-1 brutal-btn bg-cream hover:bg-soft py-1.5 rounded text-[10px] font-bold">CHARTS &rarr;</button>
            <button type="button" data-open-rail="graphs" class="flex-1 brutal-btn bg-cream hover:bg-soft py-1.5 rounded text-[10px] font-bold">GRAPHS &rarr;</button>
          </div>`;
        note.querySelectorAll('[data-open-rail]').forEach(b => b.addEventListener('click', () => {
          const tab = document.querySelector(`.rail-tab[data-rail="${b.dataset.openRail}"]`);
          if (tab) tab.click();
        }));
        catalogHost.appendChild(note);
      })();

      // ---- CHARTS & GRAPHS tabs: one-click presets ----
      const THUMB_ATTR = 'viewBox="0 0 44 30" width="44" height="30" fill="none" stroke="var(--ink-black)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"';
      const THUMBS = {
        bar: `<svg ${THUMB_ATTR}><path d="M3 27h38"/><rect x="6" y="15" width="7" height="12" fill="var(--ink-black)"/><rect x="18" y="5" width="7" height="22" fill="var(--accent-orange)"/><rect x="30" y="11" width="7" height="16" fill="var(--ink-black)"/></svg>`,
        hbar: `<svg ${THUMB_ATTR}><path d="M5 3v24"/><rect x="5" y="5" width="20" height="5" fill="var(--ink-black)"/><rect x="5" y="13" width="32" height="5" fill="var(--accent-orange)"/><rect x="5" y="21" width="14" height="5" fill="var(--ink-black)"/></svg>`,
        line: `<svg ${THUMB_ATTR}><path d="M3 27h38"/><polyline points="5,22 14,13 24,18 39,5"/><circle cx="14" cy="13" r="2.2" fill="var(--bg-cream)"/><circle cx="24" cy="18" r="2.2" fill="var(--bg-cream)"/><circle cx="39" cy="5" r="2.4" fill="var(--accent-orange)"/></svg>`,
        area: `<svg ${THUMB_ATTR}><path d="M3 27h38"/><polygon points="5,27 5,20 14,12 24,16 39,5 39,27" fill="var(--accent-orange)" fill-opacity="0.45" stroke="none"/><polyline points="5,20 14,12 24,16 39,5"/></svg>`,
        pie: `<svg ${THUMB_ATTR}><circle cx="22" cy="15" r="12" fill="var(--ink-black)"/><path d="M22 15V3A12 12 0 0 1 33 20Z" fill="var(--accent-orange)"/><path d="M22 15L33 20A12 12 0 0 1 14 25Z" fill="var(--bg-cream)"/></svg>`,
        donut: `<svg ${THUMB_ATTR}><circle cx="22" cy="15" r="9" stroke-width="6" stroke="var(--ink-black)"/><circle cx="22" cy="15" r="9" stroke-width="6" stroke="var(--accent-orange)" stroke-dasharray="17 60" transform="rotate(-90 22 15)"/></svg>`,
        sine: `<svg ${THUMB_ATTR}><path d="M3 15h38M6 3v24" stroke-width="1"/><path d="M4 15C8 3 13 3 17 15S26 27 30 15 37 4 40 12" stroke="var(--accent-orange)" stroke-width="2.2"/></svg>`,
        parabola: `<svg ${THUMB_ATTR}><path d="M3 22h38M22 3v24" stroke-width="1"/><path d="M9 3C14 30 30 30 35 3" stroke="var(--accent-orange)" stroke-width="2.2"/></svg>`,
        compare: `<svg ${THUMB_ATTR}><path d="M3 20h38M10 3v24" stroke-width="1"/><path d="M5 27L40 5" stroke="var(--ink-black)"/><path d="M5 25C18 25 30 20 40 3" stroke="var(--accent-orange)" stroke-width="2.2"/><path d="M5 12C14 22 30 22 40 12" stroke="#2563EB"/></svg>`,
        expo: `<svg ${THUMB_ATTR}><path d="M3 26h38M8 3v24" stroke-width="1"/><path d="M5 25C22 25 30 20 40 4" stroke="var(--accent-orange)" stroke-width="2.2"/></svg>`,
        blank: `<svg ${THUMB_ATTR}><path d="M3 15h38M22 3v24" stroke-width="1"/><path d="M5 25L39 5" stroke="var(--ink-black)" stroke-dasharray="3 3"/></svg>`,
        netExplore: `<svg ${THUMB_ATTR}><path d="M10 8L22 15L10 23M22 15L35 8M22 15L35 23" stroke-width="1.5"/><circle cx="10" cy="8" r="3.5" fill="var(--bg-cream)"/><circle cx="10" cy="23" r="3.5" fill="var(--bg-cream)"/><circle cx="22" cy="15" r="4.5" fill="var(--accent-orange)"/><circle cx="35" cy="8" r="3.5" fill="var(--ink-black)"/><circle cx="35" cy="23" r="3.5" fill="var(--ink-black)"/></svg>`,
        netPath: `<svg ${THUMB_ATTR}><path d="M7 15L18 6L30 12L38 22M18 6L18 24L38 22" stroke-width="1.2" opacity="0.5"/><path d="M7 15L18 6L30 12L38 22" stroke="var(--accent-orange)" stroke-width="2.6"/><circle cx="7" cy="15" r="3.5" fill="var(--accent-orange)"/><circle cx="18" cy="6" r="3" fill="var(--bg-cream)"/><circle cx="30" cy="12" r="3" fill="var(--bg-cream)"/><circle cx="18" cy="24" r="3" fill="var(--bg-cream)"/><circle cx="38" cy="22" r="3.5" fill="var(--accent-orange)"/></svg>`,
        netConcept: `<svg ${THUMB_ATTR}><path d="M22 15L22 4M22 15L34 9M22 15L34 22M22 15L22 27M22 15L10 22M22 15L10 9" stroke-width="1.4"/><circle cx="22" cy="15" r="5" fill="var(--accent-orange)"/><circle cx="22" cy="4" r="2.6" fill="var(--bg-cream)"/><circle cx="34" cy="9" r="2.6" fill="var(--bg-cream)"/><circle cx="34" cy="22" r="2.6" fill="var(--bg-cream)"/><circle cx="22" cy="27" r="2.6" fill="var(--bg-cream)"/><circle cx="10" cy="22" r="2.6" fill="var(--bg-cream)"/><circle cx="10" cy="9" r="2.6" fill="var(--bg-cream)"/></svg>`
      };
      const seriesItems = () => ([
        { label: 'Jan', value: '20', note: 'Launch month.' },
        { label: 'Feb', value: '34', note: 'First campaign lands.' },
        { label: 'Mar', value: '31', note: 'Small dip after the promotion ended.' },
        { label: 'Apr', value: '52', note: 'New feature drives sign-ups.' },
        { label: 'May', value: '64', note: 'Word of mouth kicks in.' },
        { label: 'Jun', value: '78', note: 'Best month so far.' }
      ]);
      const CHART_PRESETS = [
        { thumb: 'bar', name: 'Bar Chart', desc: 'Compare categories side by side', data: () => ({ chartType: 'bar', title: 'Bar Chart' }) },
        { thumb: 'hbar', name: 'Horizontal Bars', desc: 'Ranked lists & long labels', data: () => ({ chartType: 'hbar', title: 'Ranking' }) },
        { thumb: 'line', name: 'Line Chart', desc: 'Trends over time', data: () => ({ chartType: 'line', title: 'Trend Over Time', unit: '', items: seriesItems() }) },
        { thumb: 'area', name: 'Area Chart', desc: 'Trend with filled volume', data: () => ({ chartType: 'area', title: 'Growth Over Time', unit: '', items: seriesItems() }) },
        { thumb: 'pie', name: 'Pie Chart', desc: 'Share of a whole', data: () => ({ chartType: 'pie', title: 'Share of Total', unit: '%', items: [
          { label: 'Desktop', value: '46', note: 'Still the biggest single group.' },
          { label: 'Mobile', value: '38', note: 'Growing every quarter.' },
          { label: 'Tablet', value: '11', note: 'Mostly reading and video.' },
          { label: 'Other', value: '5', note: 'TVs, consoles and kiosks.' }
        ] }) },
        { thumb: 'donut', name: 'Donut Chart', desc: 'Share of a whole, with a centre label', data: () => ({ chartType: 'donut' }) }
      ];
      const FN_GRAPH_PRESETS = [
        { thumb: 'sine', name: 'Sine Wave Explorer', desc: 'Amplitude & frequency sliders', data: () => ({}) },
        { thumb: 'parabola', name: 'Parabola & Roots', desc: 'ax\u00b2 + bx + c with root markers', data: () => ({
          title: 'Parabola & Roots',
          curves: [{ expr: 'a*x^2 + b*x + c', color: '', colorMode: 'auto' }],
          params: [
            { name: 'a', value: 1, min: -3, max: 3, step: 0.1, bind: '' },
            { name: 'b', value: 0, min: -6, max: 6, step: 0.1, bind: '' },
            { name: 'c', value: -4, min: -8, max: 8, step: 0.1, bind: '' }
          ],
          xMin: -8, xMax: 8, yMin: -10, yMax: 10
        }) },
        { thumb: 'compare', name: 'Compare Curves', desc: 'Three curves, intersections marked', data: () => ({
          title: 'Compare Growth',
          curves: [{ expr: 'x', color: '', colorMode: 'auto' }, { expr: 'x^2/4', color: '', colorMode: 'auto' }, { expr: 'exp(x/2)/2', color: '', colorMode: 'auto' }],
          params: [], xMin: -6, xMax: 6, yMin: -4, yMax: 8
        }) },
        { thumb: 'expo', name: 'Growth & Decay', desc: 'a\u00b7e^(bx) with live sliders', data: () => ({
          title: 'Exponential Growth & Decay',
          curves: [{ expr: 'a*exp(b*x)', color: '', colorMode: 'auto' }],
          params: [
            { name: 'a', value: 1, min: 0.2, max: 3, step: 0.1, bind: '' },
            { name: 'b', value: 0.4, min: -1, max: 1.2, step: 0.05, bind: '' }
          ],
          xMin: -5, xMax: 5, yMin: -1, yMax: 10
        }) },
        { thumb: 'blank', name: 'Blank Graph', desc: 'Start from y = x and type your own', data: () => ({
          title: 'My Graph', curves: [{ expr: 'x', color: '', colorMode: 'auto' }], params: [], xMin: -10, xMax: 10, yMin: -6, yMax: 6
        }) }
      ];
      const DATA_GRAPH_PRESETS = [
        { thumb: 'line', name: 'X–Y Data Graph', desc: 'Enter your own x and y values', data: () => ({}) }
      ];
      const NET_GRAPH_PRESETS = [
        { thumb: 'netExplore', name: 'Build Your Own Network', desc: 'Start empty, add node by node', data: () => ({ title: 'My Network', layout: 'circle', nodes: [], edges: [] }) },
        { thumb: 'netExplore', name: 'System Map', desc: 'Click a node to see its links', data: () => ({}) },
        { thumb: 'netPath', name: 'Shortest Path Finder', desc: 'Pick two places, get the cheapest route', data: () => ({
          title: 'Route Finder (minutes)', mode: 'path', layout: 'force', seed: 2,
          nodes: [
            { label: 'Harbor', note: 'Ferry terminal.' }, { label: 'Market', note: 'Busy at weekends.' },
            { label: 'Station', note: 'Main train station.' }, { label: 'Library', note: 'Quiet and central.' },
            { label: 'Park', note: 'Big green space.' }, { label: 'School', note: 'Opens at 8.' },
            { label: 'Stadium', note: 'Event days only.' }
          ],
          edges: netParseEdges('Harbor -- Market : 4\nHarbor -- Station : 7\nMarket -- Station : 2\nMarket -- Library : 5\nStation -- Park : 3\nLibrary -- Park : 2\nLibrary -- School : 6\nPark -- Stadium : 4\nSchool -- Stadium : 3')
        }) },
        { thumb: 'netConcept', name: 'Concept Map', desc: 'A central idea and what connects to it', data: () => ({
          title: 'How Learning Works', mode: 'explore', layout: 'circle', seed: 1, showWeights: false,
          nodes: [
            { label: 'Learning', note: 'The central idea everything feeds into.' }, { label: 'Memory', note: 'Spaced repetition beats cramming.' },
            { label: 'Practice', note: 'Doing it yourself is what makes it stick.' }, { label: 'Feedback', note: 'Fast, specific and kind.' },
            { label: 'Motivation', note: 'Curiosity first, rewards second.' }, { label: 'Context', note: 'Real examples make ideas portable.' }
          ],
          edges: netParseEdges('Learning -- Memory\nLearning -- Practice\nLearning -- Feedback\nLearning -- Motivation\nLearning -- Context\nPractice -- Feedback\nMemory -- Context')
        }) }
      ];
      function addBlockFromPreset(type, w, h, data, label) {
        addElementToCurrentSlide({
          type, x: Math.round((STAGE_W - w) / 2), y: Math.round((STAGE_H - h) / 2), w, h, rot: 0, locked: false,
          style: { bg: '#FBF7F0', color: '#121212', border: '#121212', borderWidth: 1.5, radius: 12, opacity: 1, shadow: true,
            fontFamily: 'Space Grotesk', fontSize: 14, fontWeight: 600, italic: false, underline: false, textAlign: 'left', lineHeight: 1.35, padding: 14 },
          data: Object.assign(defaultBlockData(type), data)
        }, label);
      }
      function fillPresetCatalog(hostId, presets, type, w, h) {
        const host = document.getElementById(hostId);
        if (!host) return;
        presets.forEach(pr => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'brutal-btn bg-cream hover:bg-soft p-2 rounded-lg text-left flex items-center gap-2.5';
          btn.innerHTML = `
            <div class="shrink-0 rounded border border-obsidian bg-soft" style="padding:2px 1px;line-height:0">${THUMBS[pr.thumb] || ''}</div>
            <div class="min-w-0 flex-1">
              <div class="font-bold text-[11px] leading-tight">${escHtml(pr.name)}</div>
              <div class="text-[9px] text-muted mt-0.5 leading-snug">${escHtml(pr.desc)}</div>
            </div>
            <span class="text-orange font-bold text-sm shrink-0">+</span>`;
          btn.addEventListener('click', () => addBlockFromPreset(type, w, h, pr.data(), `Add ${pr.name}`));
          host.appendChild(btn);
        });
      }
      fillPresetCatalog('charts-catalog', CHART_PRESETS, 'chart-block', 660, 420);
      fillPresetCatalog('fn-graphs-catalog', FN_GRAPH_PRESETS, 'graph-plot', 760, 480);
      fillPresetCatalog('data-graphs-catalog', DATA_GRAPH_PRESETS, 'data-graph', 760, 480);
      fillPresetCatalog('net-graphs-catalog', NET_GRAPH_PRESETS, 'network-graph', 760, 480);

      // Rail strip scrolls on short screens now that it has more tabs
      (() => { const strip = document.querySelector('#left-studio > div:first-child'); if (strip) { strip.style.overflowY = 'auto'; strip.style.scrollbarWidth = 'none'; } })();

      // Add basic typography & shapes
      document.querySelectorAll('.add-basic-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const kind = btn.dataset.addEl;
          const jitter = Math.floor(Math.random() * 60) - 30;
          if (kind === 'heading') {
            addElementToCurrentSlide({
              type: 'text', x: 340 + jitter, y: 260 + jitter, w: 600, h: 80, rot: 0, locked: false,
              style: { bg: '', color: '#121212', border: '', borderWidth: 0, radius: 0, opacity: 1, shadow: false, fontFamily: 'Space Grotesk', fontSize: 52, fontWeight: 700, italic: false, underline: false, textAlign: 'left', lineHeight: 1.1, padding: 6 },
              data: { text: 'Bold Section Heading' }
            }, 'Add Heading');
          } else if (kind === 'subheading') {
            addElementToCurrentSlide({
              type: 'text', x: 380 + jitter, y: 310 + jitter, w: 500, h: 48, rot: 0, locked: false,
              style: { bg: '', color: '#FF5500', border: '', borderWidth: 0, radius: 0, opacity: 1, shadow: false, fontFamily: 'Space Grotesk', fontSize: 28, fontWeight: 700, italic: false, underline: false, textAlign: 'left', lineHeight: 1.2, padding: 4 },
              data: { text: 'Key Subheading' }
            }, 'Add Subheading');
          } else if (kind === 'body') {
            addElementToCurrentSlide({
              type: 'text', x: 380 + jitter, y: 340 + jitter, w: 520, h: 90, rot: 0, locked: false,
              style: { bg: '', color: '#5A554D', border: '', borderWidth: 0, radius: 0, opacity: 1, shadow: false, fontFamily: 'JetBrains Mono', fontSize: 18, fontWeight: 500, italic: false, underline: false, textAlign: 'left', lineHeight: 1.5, padding: 6 },
              data: { text: 'Double-click to edit this copy. Drag corners to resize smoothly.' }
            }, 'Add Body Text');
          } else if (kind === 'pill') {
            addElementToCurrentSlide({
              type: 'pill', x: 520 + jitter, y: 320 + jitter, w: 220, h: 42, rot: 0, locked: false,
              style: { bg: '#121212', color: '#FF5500', border: '#121212', borderWidth: 1.5, radius: 999, opacity: 1, shadow: true, fontFamily: 'JetBrains Mono', fontSize: 13, fontWeight: 700, italic: false, underline: false, textAlign: 'center', lineHeight: 1.2, padding: 6 },
              data: { text: 'KEY CALLOUT' }
            }, 'Add Pill');
          } else if (kind === 'rect') {
            addElementToCurrentSlide({
              type: 'rect', x: 480 + jitter, y: 260 + jitter, w: 280, h: 160, rot: 0, locked: false,
              style: { bg: '#FBF7F0', color: '#121212', border: '#121212', borderWidth: 2, radius: 12, opacity: 1, shadow: true, fontFamily: 'Space Grotesk', fontSize: 20, fontWeight: 700, italic: false, underline: false, textAlign: 'center', lineHeight: 1.3, padding: 14 },
              data: { text: 'Card Box' }
            }, 'Add Card Box');
          } else if (kind === 'circle') {
            addElementToCurrentSlide({
              type: 'circle', x: 560 + jitter, y: 280 + jitter, w: 140, h: 140, rot: 0, locked: false,
              style: { bg: '#FF5500', color: '#FBF7F0', border: '#121212', borderWidth: 2, radius: 999, opacity: 1, shadow: true, fontFamily: 'JetBrains Mono', fontSize: 16, fontWeight: 700, italic: false, underline: false, textAlign: 'center', lineHeight: 1.2, padding: 10 },
              data: { text: 'NODE' }
            }, 'Add Circle');
          } else if (kind === 'triangle') {
            addElementToCurrentSlide({
              type: 'triangle', x: 570 + jitter, y: 280 + jitter, w: 130, h: 112, rot: 0, locked: false,
              style: { bg: '#FF5500', color: '#121212', border: '#121212', borderWidth: 2.5, radius: 0, opacity: 1, shadow: false },
              data: {}
            }, 'Add Triangle');
          } else if (kind === 'arrow') {
            addElementToCurrentSlide({
              type: 'arrow', x: 540 + jitter, y: 340 + jitter, w: 190, h: 42, rot: 0, locked: false,
              style: { bg: '', color: deck.theme.orange, border: deck.theme.black, borderWidth: 3, radius: 0, opacity: 1, shadow: false },
              data: {}
            }, 'Add Arrow');
          } else if (kind === 'divider') {
            addElementToCurrentSlide({
              type: 'divider', x: 460 + jitter, y: 350 + jitter, w: 320, h: 16, rot: 0, locked: false,
              style: { bg: '#FF5500', color: '#FF5500', border: '', borderWidth: 0, radius: 99, opacity: 1, shadow: false },
              data: {}
            }, 'Add Divider');
          }
        });
      });

      // Enhanced 2D (Filled & Hollow), 3D Shapes & Lines Library + Flowchart Builder
      let shapeHollowMode = false;
      const shapeModeFillBtn = document.getElementById('shape-mode-fill');
      const shapeModeHollowBtn = document.getElementById('shape-mode-hollow');
      const syncShapeModeToggle = () => {
        if (shapeModeFillBtn) {
          shapeModeFillBtn.classList.toggle('bg-obsidian', !shapeHollowMode);
          shapeModeFillBtn.classList.toggle('text-cream', !shapeHollowMode);
          shapeModeFillBtn.classList.toggle('bg-cream', shapeHollowMode);
          shapeModeFillBtn.classList.toggle('text-obsidian', shapeHollowMode);
        }
        if (shapeModeHollowBtn) {
          shapeModeHollowBtn.classList.toggle('bg-obsidian', shapeHollowMode);
          shapeModeHollowBtn.classList.toggle('text-cream', shapeHollowMode);
          shapeModeHollowBtn.classList.toggle('bg-cream', !shapeHollowMode);
          shapeModeHollowBtn.classList.toggle('text-obsidian', !shapeHollowMode);
        }
        renderShapesLibrary();
      };
      shapeModeFillBtn?.addEventListener('click', () => { shapeHollowMode = false; syncShapeModeToggle(); });
      shapeModeHollowBtn?.addEventListener('click', () => { shapeHollowMode = true; syncShapeModeToggle(); });

      function createShapeElement(meta, opts = {}) {
        const hollow = opts.hollow !== undefined ? !!opts.hollow : shapeHollowMode;
        const isAccent = ['star', 'triangle', 'right-arrow', 'cross', 'cube', 'cylinder', 'pyramid', 'prism', 'cone', 'sphere'].includes(meta.kind);
        const bg = hollow ? '' : (opts.bg ?? (meta.kind === 'swimlane' ? '#F3EDE2' : isAccent ? '#FF5500' : '#FBF7F0'));
        const txtCol = (!hollow && isAccent) ? '#FBF7F0' : '#121212';
        const j = opts.noJitter ? 0 : (Math.floor(Math.random() * 60) - 30);
        const w = opts.w || meta.defW || 200;
        const h = opts.h || meta.defH || 120;
        const x = opts.x !== undefined ? opts.x : Math.round((STAGE_W - w) / 2) + j;
        const y = opts.y !== undefined ? opts.y : Math.round((STAGE_H - h) / 2) + j;
        return {
          id: uid('el'),
          type: 'shape',
          x, y, w, h, rot: 0,
          z: opts.z !== undefined ? opts.z : (meta.kind === 'swimlane' ? 0 : undefined),
          locked: false,
          style: {
            bg,
            color: txtCol,
            border: '#121212',
            borderWidth: 2.5,
            radius: 0,
            opacity: meta.kind === 'swimlane' ? 0.92 : 1,
            shadow: !hollow && meta.kind !== 'swimlane',
            fontFamily: 'Space Grotesk',
            fontSize: meta.kind === 'swimlane' ? 14 : 16,
            fontWeight: 700,
            italic: false,
            underline: false,
            textAlign: meta.kind === 'swimlane' ? 'left' : 'center',
            lineHeight: 1.25,
            padding: 12
          },
          data: {
            shapeKind: meta.kind,
            hollow,
            lineStyle: opts.lineStyle || 'solid',
            text: opts.text !== undefined ? opts.text : ''
          }
        };
      }

      const LINES_CATALOG = [
        { name: 'SOLID LINE',   lineStyle: 'solid',  curve: 'straight', headStart: 'none',  headEnd: 'none' },
        { name: 'DASHED LINE',  lineStyle: 'dashed', curve: 'straight', headStart: 'none',  headEnd: 'none' },
        { name: 'DOTTED LINE',  lineStyle: 'dotted', curve: 'straight', headStart: 'none',  headEnd: 'none' },
        { name: 'ARROW',        lineStyle: 'solid',  curve: 'straight', headStart: 'none',  headEnd: 'arrow' },
        { name: '2-WAY ARROW',  lineStyle: 'solid',  curve: 'straight', headStart: 'arrow', headEnd: 'arrow' },
        { name: 'DASHED ARROW', lineStyle: 'dashed', curve: 'straight', headStart: 'none',  headEnd: 'arrow' },
        { name: 'CURVED LINE',  lineStyle: 'solid',  curve: 'curved',   headStart: 'none',  headEnd: 'arrow' },
        { name: 'CURVED 2-WAY', lineStyle: 'dashed', curve: 'curved',   headStart: 'arrow', headEnd: 'arrow', headSize: 24, bend: -48 },
        { name: 'ELBOW FLOW',   lineStyle: 'solid',  curve: 'elbow',    headStart: 'none',  headEnd: 'arrow' }
      ];

      function renderShapesLibrary() {
        const host2D = document.getElementById('shapes-2d-grid');
        const host3D = document.getElementById('shapes-3d-grid');
        const hostLines = document.getElementById('shapes-lines-grid');

        if (host2D) {
          host2D.innerHTML = '';
          SHAPE_CATALOG_2D.forEach(s => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'brutal-btn bg-cream p-1.5 rounded-lg flex flex-col items-center gap-1 cursor-pointer';
            const fill = shapeHollowMode ? 'none' : (['star', 'triangle', 'right-arrow', 'cross'].includes(s.kind) ? 'var(--accent-orange)' : 'var(--surface-soft)');
            const previewSvg = buildShapeSvgMarkup(s.kind, { fill, stroke: 'var(--ink-black)', strokeWidth: 3.5, hollow: shapeHollowMode, uidSuffix: `pv_${s.kind}` })
              .replace('class="absolute inset-0 w-full h-full overflow-visible pointer-events-none"', 'width="32" height="26" class="overflow-visible"');
            btn.innerHTML = `${previewSvg}<span class="truncate w-full text-center">${escHtml(s.name)}</span>`;
            btn.addEventListener('click', () => addElementToCurrentSlide(createShapeElement(s), `Add ${s.name}`));
            host2D.appendChild(btn);
          });
        }

        if (host3D) {
          host3D.innerHTML = '';
          SHAPE_CATALOG_3D.forEach(s => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'brutal-btn bg-cream p-1.5 rounded-lg flex flex-col items-center gap-1 cursor-pointer';
            const fill = shapeHollowMode ? 'none' : 'var(--accent-orange)';
            const previewSvg = buildShapeSvgMarkup(s.kind, { fill, stroke: 'var(--ink-black)', strokeWidth: 3.5, hollow: shapeHollowMode, uidSuffix: `pv3_${s.kind}` })
              .replace('class="absolute inset-0 w-full h-full overflow-visible pointer-events-none"', 'width="32" height="26" class="overflow-visible"');
            btn.innerHTML = `${previewSvg}<span class="truncate w-full text-center">${escHtml(s.name)}</span>`;
            btn.addEventListener('click', () => addElementToCurrentSlide(createShapeElement(s), `Add 3D ${s.name}`));
            host3D.appendChild(btn);
          });
        }

        if (hostLines) {
          hostLines.innerHTML = '';
          LINES_CATALOG.forEach(ln => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'brutal-btn bg-cream p-2 rounded-lg flex flex-col items-center gap-1 cursor-pointer';
            const dash = ln.lineStyle === 'dashed' ? 'stroke-dasharray="6,4"' : ln.lineStyle === 'dotted' ? 'stroke-dasharray="1,5"' : '';
            const path = ln.curve === 'curved' ? 'M3,13 Q20,2 37,9' : ln.curve === 'elbow' ? 'M3,14 L20,14 L20,4 L37,4' : 'M3,9 L37,9';
            btn.innerHTML = `
              <svg width="40" height="18" viewBox="0 0 40 18">
                <path d="${path}" fill="none" stroke="var(--ink-black)" stroke-width="2.5" stroke-linecap="round" ${dash}/>
                ${ln.headEnd === 'arrow' ? '<polyline points="32,4 38,9 32,14" fill="none" stroke="var(--accent-orange)" stroke-width="2.2" stroke-linecap="round"/>' : ''}
                ${ln.headStart === 'arrow' ? '<polyline points="8,4 2,9 8,14" fill="none" stroke="var(--accent-orange)" stroke-width="2.2" stroke-linecap="round"/>' : ''}
              </svg>
              <span>${escHtml(ln.name)}</span>`;
            btn.addEventListener('click', () => {
              const j = Math.floor(Math.random() * 40) - 20;
              const arrEl = {
                type: 'arrow', x: 500 + j, y: 338 + j, w: 260, h: 44, rot: 0, locked: false,
                style: { bg: '', color: deck.theme.orange, border: deck.theme.black, borderWidth: 3, radius: 0, opacity: 1, shadow: false },
                data: {
                  lineStyle: ln.lineStyle, curve: ln.curve, headStart: ln.headStart, headEnd: ln.headEnd,
                  ...(ln.headSize ? { headSize: ln.headSize } : {}),
                  ...(ln.curve === 'curved' ? { bend: Number.isFinite(ln.bend) ? ln.bend : -48 } : {}),
                  pts: { x1: 522 + j, y1: 360 + j, x2: 738 + j, y2: 360 + j }
                }
              };
              syncArrowBoxFromPts(arrEl);
              addElementToCurrentSlide(arrEl, `Add ${ln.name}`);
            });
            hostLines.appendChild(btn);
          });
          const divBtn = document.createElement('button');
          divBtn.type = 'button';
          divBtn.className = 'brutal-btn bg-cream p-2 rounded-lg flex flex-col items-center gap-1 col-span-2 cursor-pointer';
          divBtn.innerHTML = '<div class="w-24 h-1.5 bg-orange rounded-full"></div><span>ACCENT DIVIDER BAR</span>';
          divBtn.addEventListener('click', () => {
            addElementToCurrentSlide({
              type: 'divider', x: 480, y: 350, w: 320, h: 16, rot: 0, locked: false,
              style: { bg: '#FF5500', color: '#FF5500', border: '', borderWidth: 0, radius: 99, opacity: 1, shadow: false },
              data: {}
            }, 'Add Divider');
          });
          hostLines.appendChild(divBtn);
        }
      }
      renderShapesLibrary();

      // Flowchart Builder Engine (Connect Mode, Quick Chain/Branch, ISO Symbols, 6 Templates, Auto-Step)
      const connectModeState = { active: false, fromId: null };
      function toggleConnectMode(force) {
        const next = force !== undefined ? !!force : !connectModeState.active;
        connectModeState.active = next;
        connectModeState.fromId = null;
        document.body.classList.toggle('connect-mode', next);
        const btn = document.getElementById('fc-connect-btn');
        const hint = document.getElementById('fc-connect-hint');
        if (btn) {
          btn.classList.toggle('bg-orange', next);
          btn.classList.toggle('bg-obsidian', !next);
          btn.textContent = next ? 'CONNECT MODE ON (ESC TO CANCEL)' : '🔗 CONNECT TWO NODES';
        }
        if (hint) {
          hint.textContent = next
            ? 'Step 1: Click Source node on slide. Step 2: Click Target node.'
            : 'Click Connect, then pick Start → End nodes on the canvas to attach a smart connector.';
        }
        renderArtboard();
      }
      document.getElementById('fc-connect-btn')?.addEventListener('click', () => toggleConnectMode());

      function findShapeMeta(kind) {
        return [...SHAPE_CATALOG_2D, ...SHAPE_CATALOG_3D].find(s => s.kind === kind) || SHAPE_CATALOG_2D[0];
      }

      const FLOW_SYMBOLS = [
        { kind: 'terminator',    label: 'Start / End',  w: 180, h: 72,  bg: '#121212', txt: '#FBF7F0', text: 'Start / End' },
        { kind: 'rect',          label: 'Process Step', w: 200, h: 96,  bg: '#FBF7F0', txt: '#121212', text: 'Process' },
        { kind: 'diamond',       label: 'Decision ?',   w: 180, h: 120, bg: '#FF5500', txt: '#FBF7F0', text: 'Condition?' },
        { kind: 'parallelogram', label: 'Input / Out',  w: 200, h: 92,  bg: '#F3EDE2', txt: '#121212', text: 'Input / Output' },
        { kind: 'cylinder',      label: 'Database',     w: 150, h: 130, bg: '#FBF7F0', txt: '#121212', text: 'Database' },
        { kind: 'document',      label: 'Document',     w: 190, h: 105, bg: '#FBF7F0', txt: '#121212', text: 'Report' },
        { kind: 'subprocess',    label: 'Subprocess',   w: 200, h: 96,  bg: '#F3EDE2', txt: '#121212', text: 'Subroutine' },
        { kind: 'hexagon',       label: 'Prep / Loop',  w: 190, h: 100, bg: '#FBF7F0', txt: '#121212', text: 'Initialize' },
        { kind: 'swimlane',      label: 'Swimlane Lane',w: 980, h: 210, bg: '#F3EDE2', txt: '#121212', text: 'LANE // TEAM OR ROLE', colSpan: 2 }
      ];

      const fcNodesHost = document.getElementById('fc-nodes-grid');
      if (fcNodesHost) {
        FLOW_SYMBOLS.forEach(sym => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `brutal-btn bg-cream p-1.5 rounded-lg flex flex-col items-center gap-1 cursor-pointer${sym.colSpan === 2 ? ' col-span-2' : ''}`;
          const preview = buildShapeSvgMarkup(sym.kind, { fill: 'var(--surface-soft)', stroke: 'var(--ink-black)', strokeWidth: 3.5, uidSuffix: `fc_${sym.kind}` })
            .replace('class="absolute inset-0 w-full h-full overflow-visible pointer-events-none"', 'width="32" height="24" class="overflow-visible"');
          btn.innerHTML = `${preview}<span>${escHtml(sym.label)}</span>`;
          btn.addEventListener('click', () => {
            const elObj = createShapeElement(findShapeMeta(sym.kind), {
              hollow: false, bg: sym.bg, w: sym.w, h: sym.h, text: sym.text
            });
            elObj.style.color = sym.txt;
            addElementToCurrentSlide(elObj, `Add ${sym.label}`);
          });
          fcNodesHost.appendChild(btn);
        });
      }

      function addFlowchartNextStep(asBranch = false) {
        const slide = getCurrentSlide();
        if (!slide) return;
        const curve = document.getElementById('fc-conn-curve')?.value || 'elbow';
        const lineStyle = document.getElementById('fc-conn-style')?.value || 'solid';
        const dir = document.getElementById('fc-dir')?.value || 'right';
        let src = getSelectedElement();
        const snap = deepClone(deck);
        let maxZ = Math.max(1, ...slide.elements.map(x => x.z || 1));

        if (!src || src.type === 'arrow') {
          src = createShapeElement(findShapeMeta('terminator'), { hollow: false, x: 100, y: 290, w: 180, h: 76, text: 'Start', noJitter: true });
          src.style.bg = '#121212'; src.style.color = '#FBF7F0'; src.z = ++maxZ;
          slide.elements.push(src);
        }

        if (asBranch) {
          const nw = 190, nh = 92;
          const x1 = clamp(dir === 'right' ? src.x + src.w + 90 : Math.max(40, src.x - 140), 20, STAGE_W - nw - 20);
          const y1 = clamp(dir === 'right' ? Math.max(40, src.y - 80) : src.y + src.h + 80, 20, STAGE_H - nh - 20);
          const x2 = clamp(dir === 'right' ? x1 : src.x + 150, 20, STAGE_W - nw - 20);
          const y2 = clamp(dir === 'right' ? Math.min(STAGE_H - nh - 20, src.y + 85) : y1, 20, STAGE_H - nh - 20);
          const yesNode = createShapeElement(findShapeMeta('rect'), { hollow: false, x: x1, y: y1, w: nw, h: nh, text: 'Yes Path', noJitter: true });
          const noNode = createShapeElement(findShapeMeta('rect'), { hollow: false, x: x2, y: y2, w: nw, h: nh, text: 'No Path', noJitter: true });
          yesNode.z = ++maxZ; noNode.z = ++maxZ;
          const a1 = { id: uid('el'), type: 'arrow', x: 0, y: 0, w: 60, h: 30, rot: 0, z: ++maxZ, locked: false, style: { color: '#16A34A', border: '#121212', borderWidth: 2.5, opacity: 1 }, data: { fromId: src.id, toId: yesNode.id, fromSide: 'auto', toSide: 'auto', curve, lineStyle, headEnd: 'arrow', label: 'YES' } };
          const a2 = { id: uid('el'), type: 'arrow', x: 0, y: 0, w: 60, h: 30, rot: 0, z: ++maxZ, locked: false, style: { color: '#D92626', border: '#121212', borderWidth: 2.5, opacity: 1 }, data: { fromId: src.id, toId: noNode.id, fromSide: 'auto', toSide: 'auto', curve, lineStyle, headEnd: 'arrow', label: 'NO' } };
          slide.elements.push(yesNode, noNode, a1, a2);
          updateAnchoredConnectors(slide);
          setSelection([yesNode.id], yesNode.id);
          recordHistory('Add Flowchart Branch', snap);
          renderAll();
          return;
        }

        const nw = 200, nh = 92;
        const nx = clamp(dir === 'right' ? src.x + src.w + 80 : src.x + Math.round((src.w - nw) / 2), 20, STAGE_W - nw - 20);
        const ny = clamp(dir === 'right' ? src.y + Math.round((src.h - nh) / 2) : src.y + src.h + 75, 20, STAGE_H - nh - 20);
        const nextNode = createShapeElement(findShapeMeta('rect'), { hollow: false, x: nx, y: ny, w: nw, h: nh, text: 'Next Step', noJitter: true });
        nextNode.z = ++maxZ;
        const arr = { id: uid('el'), type: 'arrow', x: 0, y: 0, w: 60, h: 30, rot: 0, z: ++maxZ, locked: false, style: { color: deck.theme.orange, border: deck.theme.black, borderWidth: 2.5, opacity: 1 }, data: { fromId: src.id, toId: nextNode.id, fromSide: 'auto', toSide: 'auto', curve, lineStyle, headEnd: 'arrow' } };
        slide.elements.push(nextNode, arr);
        updateAnchoredConnectors(slide);
        setSelection([nextNode.id], nextNode.id);
        recordHistory('Add Flowchart Step', snap);
        renderAll();
      }
      document.getElementById('fc-add-next')?.addEventListener('click', () => addFlowchartNextStep(false));
      document.getElementById('fc-add-branch')?.addEventListener('click', () => addFlowchartNextStep(true));

      const FLOW_TEMPLATES = [
        { id: 'decision', name: 'Decision Flowchart',   desc: 'Start → Check → Yes / No Branches → End' },
        { id: 'pipeline', name: 'Process Pipeline',     desc: '4-stage L-to-R workflow + Database' },
        { id: 'org',      name: 'Org / Tree Hierarchy', desc: 'Top node branching to 3 child nodes' },
        { id: 'mindmap',  name: 'Mind Map Hub & Spoke', desc: 'Central topic with 4 curved branches' },
        { id: 'swimlane', name: 'Cross-Lane Workflow',  desc: '2 Swimlanes + cross-team handoffs' },
        { id: 'arch',     name: 'System Architecture',  desc: 'Client → API → 3D Database & Cache' }
      ];

      function insertFlowchartTemplate(tplId) {
        const slide = getCurrentSlide();
        if (!slide) return;
        const snap = deepClone(deck);
        let z = Math.max(1, ...slide.elements.map(x => x.z || 1));
        const mkNode = (kind, x, y, w, h, text, bg = '#FBF7F0', txt = '#121212', fixedZ = null) => {
          const el = createShapeElement(findShapeMeta(kind), { hollow: false, x, y, w, h, text, bg, noJitter: true });
          el.style.color = txt;
          el.z = fixedZ !== null ? fixedZ : ++z;
          slide.elements.push(el);
          return el;
        };
        const mkConn = (from, to, opts = {}) => {
          const arr = {
            id: uid('el'), type: 'arrow', x: 0, y: 0, w: 60, h: 30, rot: 0, z: ++z, locked: false,
            style: { color: opts.color || deck.theme.orange, border: deck.theme.black, borderWidth: 2.5, opacity: 1 },
            data: { fromId: from.id, toId: to.id, fromSide: opts.fromSide || 'auto', toSide: opts.toSide || 'auto', curve: opts.curve || 'elbow', lineStyle: opts.lineStyle || 'solid', headStart: opts.headStart || 'none', headEnd: 'arrow', label: opts.label || '' }
          };
          slide.elements.push(arr);
          return arr;
        };

        const created = [];
        if (tplId === 'decision') {
          const a = mkNode('terminator', 70, 310, 170, 74, 'Start', '#121212', '#FBF7F0');
          const b = mkNode('diamond', 320, 282, 185, 130, 'Condition Met?', '#FF5500', '#FBF7F0');
          const c = mkNode('rect', 610, 165, 210, 96, 'Approve & Run');
          const d = mkNode('parallelogram', 610, 420, 210, 96, 'Request Fix', '#F3EDE2', '#121212');
          const e = mkNode('terminator', 930, 310, 170, 74, 'Finish', '#121212', '#FF5500');
          created.push(a, b, c, d, e, mkConn(a, b, { curve: 'straight' }), mkConn(b, c, { label: 'YES', color: '#16A34A' }), mkConn(b, d, { label: 'NO', color: '#D92626' }), mkConn(c, e), mkConn(d, e));
        } else if (tplId === 'pipeline') {
          const s1 = mkNode('parallelogram', 70, 290, 185, 100, '1. Collect', '#F3EDE2', '#121212');
          const s2 = mkNode('rect', 320, 290, 190, 100, '2. Cleanse');
          const s3 = mkNode('subprocess', 580, 290, 195, 100, '3. Analyze');
          const s4 = mkNode('document', 845, 285, 180, 105, '4. Report');
          const db = mkNode('cylinder', 595, 480, 165, 135, 'Archive DB', '#FF5500', '#FBF7F0');
          created.push(s1, s2, s3, s4, db, mkConn(s1, s2, { curve: 'straight' }), mkConn(s2, s3, { curve: 'straight' }), mkConn(s3, s4, { curve: 'straight' }), mkConn(s3, db, { curve: 'straight', lineStyle: 'dashed', label: 'SAVE' }));
        } else if (tplId === 'org') {
          const top = mkNode('rounded', 510, 90, 260, 88, 'Director / Root', '#121212', '#FF5500');
          const c1 = mkNode('rect', 170, 310, 220, 94, 'Team Alpha');
          const c2 = mkNode('rect', 530, 310, 220, 94, 'Team Beta');
          const c3 = mkNode('rect', 890, 310, 220, 94, 'Team Gamma');
          const g1 = mkNode('rounded', 170, 490, 220, 82, 'Sub-Unit A1', '#F3EDE2', '#121212');
          created.push(top, c1, c2, c3, g1, mkConn(top, c1, { fromSide: 'bottom', toSide: 'top' }), mkConn(top, c2, { fromSide: 'bottom', toSide: 'top' }), mkConn(top, c3, { fromSide: 'bottom', toSide: 'top' }), mkConn(c1, g1, { fromSide: 'bottom', toSide: 'top' }));
        } else if (tplId === 'mindmap') {
          const center = mkNode('circle', 540, 275, 200, 170, 'Central Idea', '#FF5500', '#FBF7F0');
          const n1 = mkNode('rounded', 130, 110, 210, 86, 'Branch 1 // Why');
          const n2 = mkNode('rounded', 940, 110, 210, 86, 'Branch 2 // Who');
          const n3 = mkNode('rounded', 130, 500, 210, 86, 'Branch 3 // How');
          const n4 = mkNode('rounded', 940, 500, 210, 86, 'Branch 4 // Impact');
          created.push(center, n1, n2, n3, n4, mkConn(center, n1, { curve: 'curved' }), mkConn(center, n2, { curve: 'curved' }), mkConn(center, n3, { curve: 'curved' }), mkConn(center, n4, { curve: 'curved' }));
        } else if (tplId === 'swimlane') {
          const l1 = mkNode('swimlane', 60, 110, 1140, 235, 'LANE 01 // USER / CLIENT', '#F3EDE2', '#121212', 0);
          const l2 = mkNode('swimlane', 60, 375, 1140, 245, 'LANE 02 // SYSTEM / SERVER', '#FBF7F0', '#121212', 0);
          const u1 = mkNode('terminator', 120, 200, 170, 74, 'Submit Form', '#121212', '#FBF7F0');
          const u2 = mkNode('rect', 890, 200, 220, 84, 'View Confirmation');
          const s1 = mkNode('diamond', 410, 445, 185, 120, 'Valid Input?', '#FF5500', '#FBF7F0');
          const s2 = mkNode('cylinder', 690, 445, 155, 130, 'Save Record');
          created.push(l1, l2, u1, u2, s1, s2, mkConn(u1, s1), mkConn(s1, s2, { label: 'YES', color: '#16A34A' }), mkConn(s2, u2));
        } else {
          const cl = mkNode('rounded', 90, 290, 190, 96, 'Web / Mobile App', '#121212', '#FBF7F0');
          const api = mkNode('hexagon', 420, 285, 200, 108, 'API Gateway', '#FF5500', '#FBF7F0');
          const db = mkNode('cylinder', 780, 165, 175, 145, 'Primary DB');
          const ch = mkNode('cube', 780, 405, 175, 145, 'Redis Cache', '#F3EDE2', '#121212');
          created.push(cl, api, db, ch, mkConn(cl, api, { curve: 'straight', label: 'HTTPS' }), mkConn(api, db, { label: 'SQL' }), mkConn(api, ch, { lineStyle: 'dashed', label: 'CACHE' }));
        }

        updateAnchoredConnectors(slide);
        setSelection(created.map(x => x.id), created[0]?.id || null);
        recordHistory(`Insert Flowchart: ${tplId}`, snap);
        renderAll();
        showToast('FLOWCHART INSERTED — DRAG ANY NODE');
      }

      const fcTplHost = document.getElementById('fc-templates-list');
      if (fcTplHost) {
        FLOW_TEMPLATES.forEach(t => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'w-full brutal-btn bg-cream hover:bg-soft px-2.5 py-2 rounded-lg text-left cursor-pointer';
          btn.innerHTML = `<div class="font-bold">${escHtml(t.name)}</div><div class="text-[9px] text-muted mt-0.5">${escHtml(t.desc)}</div>`;
          btn.addEventListener('click', () => insertFlowchartTemplate(t.id));
          fcTplHost.appendChild(btn);
        });
      }

      document.getElementById('fc-auto-step')?.addEventListener('click', () => {
        const slide = getCurrentSlide();
        if (!slide || !slide.elements.length) return;
        const arrows = slide.elements.filter(x => x.type === 'arrow' && x.data?.fromId && x.data?.toId);
        if (!arrows.length) {
          showToast('CONNECT FLOWCHART NODES FIRST');
          return;
        }
        const snap = deepClone(deck);
        const adj = new Map();
        const indeg = new Map();
        const nodeIds = new Set();
        arrows.forEach(a => {
          nodeIds.add(a.data.fromId); nodeIds.add(a.data.toId);
          if (!adj.has(a.data.fromId)) adj.set(a.data.fromId, []);
          adj.get(a.data.fromId).push({ to: a.data.toId, arr: a });
          indeg.set(a.data.toId, (indeg.get(a.data.toId) || 0) + 1);
          if (!indeg.has(a.data.fromId)) indeg.set(a.data.fromId, 0);
        });
        const queue = Array.from(nodeIds).filter(id => (indeg.get(id) || 0) === 0);
        const visited = new Set();
        let stepNum = 0;
        const assignStep = (id, s) => {
          const el = slide.elements.find(x => x.id === id);
          if (el) { el.step = s; el.stepAnim = 'fade-up'; }
        };
        while (queue.length) {
          const lvlSize = queue.length;
          for (let i = 0; i < lvlSize; i++) {
            const cur = queue.shift();
            if (visited.has(cur)) continue;
            visited.add(cur);
            if (stepNum > 0) assignStep(cur, stepNum);
            (adj.get(cur) || []).forEach(edge => {
              edge.arr.step = stepNum + 1;
              edge.arr.stepAnim = 'fade-up';
              indeg.set(edge.to, (indeg.get(edge.to) || 1) - 1);
              if (indeg.get(edge.to) <= 0 && !visited.has(edge.to)) queue.push(edge.to);
            });
          }
          stepNum += 1;
        }
        recordHistory('Auto-Step Flowchart', snap);
        renderAll();
        showToast(`ASSIGNED ${Math.max(1, stepNum - 1)} CLICKER STEPS FOR PRESENT`);
      });

      // Slide Creation from Starter Templates
      function insertSlideFromTemplate(tpl) {
        const snap = deepClone(deck);
        const num = String(deck.slides.length + 1).padStart(2, '0');
        const newId = uid('s');
        let slide = { id: newId, title: `Slide ${num}`, bg: '', script: '', elements: [] };

        if (tpl === 'cover') {
          slide.title = `Section ${num}`;
          slide.elements = [
            { id: uid('el'), type: 'divider', x: 72, y: 210, w: 100, h: 14, rot: 0, z: 1, locked: false, style: { bg: '#FF5500', opacity: 1 }, data: {} },
            { id: uid('el'), type: 'text', x: 72, y: 244, w: 1020, h: 170, rot: 0, z: 2, locked: false, style: { bg: '', color: '#121212', borderWidth: 0, opacity: 1, fontFamily: 'Space Grotesk', fontSize: 72, fontWeight: 700, textAlign: 'left', lineHeight: 1.05, padding: 4 }, data: { text: 'New Section Headline.' } },
            { id: uid('el'), type: 'text', x: 72, y: 424, w: 680, h: 64, rot: 0, z: 3, locked: false, style: { bg: '', color: '#5A554D', borderWidth: 0, opacity: 1, fontFamily: 'JetBrains Mono', fontSize: 18, fontWeight: 500, textAlign: 'left', lineHeight: 1.4, padding: 4 }, data: { text: 'Double-click to add your key message or subtitle.' } }
          ];
        } else if (tpl === 'split-quiz') {
          slide.title = `Concept + Quiz ${num}`;
          slide.elements = [
            { id: uid('el'), type: 'text', x: 56, y: 42, w: 640, h: 52, rot: 0, z: 1, locked: false, style: { bg: '', color: '#121212', borderWidth: 0, opacity: 1, fontFamily: 'Space Grotesk', fontSize: 38, fontWeight: 700, textAlign: 'left', lineHeight: 1.1, padding: 2 }, data: { text: 'Key Concept & Knowledge Check' } },
            { id: uid('el'), type: 'rect', x: 56, y: 130, w: 500, h: 520, rot: 0, z: 2, locked: false, style: { bg: '#FBF7F0', color: '#121212', border: '#121212', borderWidth: 1.5, radius: 12, opacity: 1, shadow: true, fontFamily: 'Space Grotesk', fontSize: 22, fontWeight: 700, textAlign: 'left', lineHeight: 1.4, padding: 28 }, data: { text: 'KEY INSIGHT\n\nSummarize the big idea here, then check understanding with the live quiz or poll on the right.' } },
            { id: uid('el'), type: 'quiz-poll', x: 580, y: 130, w: 644, h: 520, rot: 0, z: 3, locked: false, style: { bg: '#FBF7F0', color: '#121212', border: '#121212', borderWidth: 1.5, radius: 12, opacity: 1, shadow: true, fontFamily: 'Space Grotesk', fontSize: 14, fontWeight: 600, padding: 18 }, data: defaultBlockData('quiz-poll') }
          ];
        } else if (tpl === 'split-hotspot') {
          slide.title = `Hotspot Diagram ${num}`;
          slide.elements = [
            { id: uid('el'), type: 'text', x: 56, y: 42, w: 640, h: 52, rot: 0, z: 1, locked: false, style: { bg: '', color: '#121212', borderWidth: 0, opacity: 1, fontFamily: 'Space Grotesk', fontSize: 38, fontWeight: 700, textAlign: 'left', lineHeight: 1.1, padding: 2 }, data: { text: 'Explore the Diagram' } },
            { id: uid('el'), type: 'hotspot-reveal', x: 56, y: 130, w: 740, h: 520, rot: 0, z: 2, locked: false, style: { bg: '#FBF7F0', color: '#121212', border: '#121212', borderWidth: 1.5, radius: 12, opacity: 1, shadow: true, fontFamily: 'Space Grotesk', fontSize: 14, fontWeight: 600, padding: 14 }, data: defaultBlockData('hotspot-reveal') },
            { id: uid('el'), type: 'rect', x: 820, y: 130, w: 404, h: 520, rot: 0, z: 3, locked: false, style: { bg: '#121212', color: '#FBF7F0', border: '#121212', borderWidth: 1.5, radius: 12, opacity: 1, shadow: true, fontFamily: 'Space Grotesk', fontSize: 20, fontWeight: 700, textAlign: 'left', lineHeight: 1.4, padding: 26 }, data: { text: 'TAKEAWAYS\n\nDouble-click to add context beside your interactive hotspot pins.' } }
          ];
        } else if (tpl === 'compare') {
          slide.title = `Comparison ${num}`;
          slide.elements = [
            { id: uid('el'), type: 'text', x: 56, y: 42, w: 640, h: 52, rot: 0, z: 1, locked: false, style: { bg: '', color: '#121212', borderWidth: 0, opacity: 1, fontFamily: 'Space Grotesk', fontSize: 38, fontWeight: 700, textAlign: 'left', lineHeight: 1.1, padding: 2 }, data: { text: 'Before vs. After' } },
            { id: uid('el'), type: 'diff-slider', x: 56, y: 124, w: 1168, h: 536, rot: 0, z: 2, locked: false, style: { bg: '#FBF7F0', color: '#121212', border: '#121212', borderWidth: 1.5, radius: 12, opacity: 1, shadow: true, fontFamily: 'JetBrains Mono', fontSize: 14, fontWeight: 600, padding: 18 }, data: defaultBlockData('diff-slider') }
          ];
        } else if (tpl === 'grid3') {
          slide.title = `3-Point Grid ${num}`;
          slide.elements = [
            { id: uid('el'), type: 'text', x: 56, y: 42, w: 640, h: 52, rot: 0, z: 1, locked: false, style: { bg: '', color: '#121212', borderWidth: 0, opacity: 1, fontFamily: 'Space Grotesk', fontSize: 38, fontWeight: 700, textAlign: 'left', lineHeight: 1.1, padding: 2 }, data: { text: 'Three Core Takeaways' } },
            { id: uid('el'), type: 'rect', x: 56, y: 150, w: 368, h: 460, rot: 0, z: 2, locked: false, style: { bg: '#FBF7F0', color: '#121212', border: '#121212', borderWidth: 1.5, radius: 12, opacity: 1, shadow: true, fontFamily: 'Space Grotesk', fontSize: 22, fontWeight: 700, textAlign: 'left', lineHeight: 1.4, padding: 26 }, data: { text: '01\n\nFirst Principle\n\nDouble-click to write your first takeaway.' } },
            { id: uid('el'), type: 'rect', x: 456, y: 150, w: 368, h: 460, rot: 0, z: 3, locked: false, style: { bg: '#FBF7F0', color: '#121212', border: '#121212', borderWidth: 1.5, radius: 12, opacity: 1, shadow: true, fontFamily: 'Space Grotesk', fontSize: 22, fontWeight: 700, textAlign: 'left', lineHeight: 1.4, padding: 26 }, data: { text: '02\n\nSecond Principle\n\nDouble-click to write your second takeaway.' } },
            { id: uid('el'), type: 'rect', x: 856, y: 150, w: 368, h: 460, rot: 0, z: 4, locked: false, style: { bg: '#121212', color: '#FBF7F0', border: '#121212', borderWidth: 1.5, radius: 12, opacity: 1, shadow: true, fontFamily: 'Space Grotesk', fontSize: 22, fontWeight: 700, textAlign: 'left', lineHeight: 1.4, padding: 26 }, data: { text: '03\n\nKey Outcome\n\nHighlight the single biggest insight here.' } }
          ];
        }

        const insertAt = getSlideIndex() + 1;
        deck.slides.splice(insertAt, 0, slide);
        deck.currentSlideId = newId;
        setSelection([], null);
        rightInspector.classList.add('hidden');
        recordHistory('Add Slide', snap);
        renderAll();
        fitArtboard();
      }

      document.querySelectorAll('.add-slide-tpl').forEach(b => {
        b.addEventListener('click', () => insertSlideFromTemplate(b.dataset.tpl));
      });
      document.getElementById('btn-quick-add-slide').addEventListener('click', () => insertSlideFromTemplate('blank'));

      function duplicateSlide(idx) {
        const snap = deepClone(deck);
        const copy = deepClone(deck.slides[idx]);
        copy.id = uid('s');
        copy.title = `${copy.title} (Copy)`;
        const idMap = {};
        copy.elements.forEach(e => { const nid = uid('el'); idMap[e.id] = nid; e.id = nid; });
        copy.elements.forEach(e => {
          if (e.data) { if (idMap[e.data.fromId]) e.data.fromId = idMap[e.data.fromId]; if (idMap[e.data.toId]) e.data.toId = idMap[e.data.toId]; }
          (e.actions || []).forEach(a => { if (a && idMap[a.target]) a.target = idMap[a.target]; });
        });
        deck.slides.splice(idx + 1, 0, copy);
        deck.currentSlideId = copy.id;
        setSelection([], null);
        recordHistory('Duplicate Slide', snap);
        renderAll();
      }

      function deleteSlide(idx) {
        if (deck.slides.length <= 1) return;
        const snap = deepClone(deck);
        const removedSlide = deck.slides[idx];
        (removedSlide?.elements || []).forEach(item => disposeComponentRuntime(item.id, 'slide-deleted'));
        deck.slides.splice(idx, 1);
        const nextIdx = Math.min(idx, deck.slides.length - 1);
        deck.currentSlideId = deck.slides[nextIdx].id;
        setSelection([], null);
        rightInspector.classList.add('hidden');
        recordHistory('Delete Slide', snap);
        renderAll();
      }

      function goToSlideIndex(idx, landAtEnd = false) {
        const clamped = clamp(idx, 0, deck.slides.length - 1);
        const targetSlide = deck.slides[clamped];
        goToSlideById(targetSlide.id, landAtEnd ? getMaxSlideStep(targetSlide) : 0);
      }

      let _selfJumpT = 0;
      let onSlideNavigationComplete = () => {};
      function goToSlideById(id, initialStep = 0) {
        if (!deck.slides.some(s => s.id === id)) return;
        const moved = id !== deck.currentSlideId;
        if (id === deck.currentSlideId) { const _n = Date.now(); if (_n - _selfJumpT < 400) return; _selfJumpT = _n; }   // stops enter-action self-jump loops
        if (editingTextId) finishInlineTextEdit();
        deck.currentSlideId = id;
        iRuntime.step = Math.max(0, Number(initialStep) || 0);
        setSelection([], null);
        rightInspector.classList.add('hidden');
        renderAll();
        fireEnter();
        scheduleSave();
        fitArtboard();
        onSlideNavigationComplete(moved, getCurrentSlide());
      }

      function revealSlideStepElements(stepNum) {
        const slide = getCurrentSlide();
        if (!slide) return;
        slide.elements.forEach(el => {
          if (Number(el.step) !== stepNum) return;
          const animKind = el.stepAnim === 'none' ? '' : (el.stepAnim === 'pop' ? 'an-pop' : 'an-fade-up');
          if (!animKind) return;
          const n = getRenderedElementNode(el.id);
          if (!n || n.style.display === 'none') return;
          n.classList.remove('an-fade-up', 'an-pop');
          void n.offsetWidth;
          n.classList.add(animKind);
          n.addEventListener('animationend', () => n.classList.remove(animKind), { once: true });
        });
      }

      function stepForward() {
        if (isEditMode && !isFullView) {
          goToSlideIndex(getSlideIndex() + 1);
          return;
        }
        if (codeWalkMove(1)) return;
        const slide = getCurrentSlide();
        const maxStep = getMaxSlideStep(slide);
        if (iRuntime.step < maxStep) {
          iRuntime.step += 1;
          syncLiveBindings();
          revealSlideStepElements(iRuntime.step);
          updateSlideCounters();
        } else if (getSlideIndex() < deck.slides.length - 1) {
          goToSlideIndex(getSlideIndex() + 1, false);
        }
      }

      function stepBack() {
        if (isEditMode && !isFullView) {
          goToSlideIndex(getSlideIndex() - 1);
          return;
        }
        if (codeWalkMove(-1)) return;
        if (iRuntime.step > 0) {
          iRuntime.step -= 1;
          syncLiveBindings();
          updateSlideCounters();
        } else if (getSlideIndex() > 0) {
          goToSlideIndex(getSlideIndex() - 1, true);
        }
      }

      /* ----------------------------------------------------------------------
         13. CONTEXTUAL TOP TOOLBAR & LEFT RAIL WIRING
         ---------------------------------------------------------------------- */
      function mutateSelectedStyle(label, fn, filterFn = null) {
        const all = getSelectedElements();
        const targets = filterFn ? all.filter(filterFn) : all;
        if (!targets.length) return;
        const snap = deepClone(deck);
        targets.forEach(el => {
          if (!el.style) el.style = {};
          fn(el);
        });
        if (typeof updateAnchoredConnectors === 'function') updateAnchoredConnectors(getCurrentSlide());
        recordHistory(label, snap);
        renderArtboard();
        renderContextBar();
        renderLayers();
      }

      // Live range/color preview across all selected elements (plus inline text color while editing)
      let styleDraftSnap = null;
      let inlineColorRange = null;
      let inlineColorEditId = null;
      function bindContinuousStyle(inputEl, label, fn) {
        inputEl.addEventListener('pointerdown', () => {
          if (inputEl === ctxTxtColor && editingTextId) {
            const sel = window.getSelection();
            if (sel && sel.rangeCount && !sel.getRangeAt(0).collapsed) {
              inlineColorRange = sel.getRangeAt(0).cloneRange();
              inlineColorEditId = editingTextId;
              suspendInlineBlur = true;
              document.addEventListener('pointerdown', ev => { if (ev.target !== ctxTxtColor) suspendInlineBlur = false; }, { capture: true, once: true });
            }
          }
          styleDraftSnap = deepClone(deck);
        });
        inputEl.addEventListener('input', () => {
          if (inputEl === ctxTxtColor && inlineColorRange && inlineColorEditId === editingTextId) {
            const node = getRenderedElementNode(editingTextId);
            const editable = node?.querySelector('[data-inline-text]');
            if (editable) {
              editable.classList.remove('whitespace-pre-wrap');
              const span = inlineColorRange.commonAncestorContainer;
              const ancSpan = (span.nodeType === 1 ? span : span.parentElement)?.closest('span[data-inline-color]');
              if (ancSpan && editable.contains(ancSpan)) {
                ancSpan.style.color = inputEl.value;
              } else {
                const s = document.createElement('span');
                s.dataset.inlineColor = '1';
                s.style.color = inputEl.value;
                try { inlineColorRange.surroundContents(s); }
                catch (_) { s.appendChild(inlineColorRange.extractContents()); inlineColorRange.insertNode(s); }
                inlineColorRange.selectNodeContents(s);
              }
            }
            return;
          }
          const targets = getSelectedElements();
          if (!targets.length) return;
          if (!styleDraftSnap) styleDraftSnap = deepClone(deck);
          targets.forEach(el => { if (!el.style) el.style = {}; fn(el, inputEl.value); });
          renderArtboard();
        });
        inputEl.addEventListener('change', () => {
          if (inputEl === ctxTxtColor && inlineColorEditId) {
            suspendInlineBlur = false;
            const node = getRenderedElementNode(inlineColorEditId);
            const editable = node?.querySelector('[data-inline-text]');
            if (editable) {
              editable.focus();
              if (inlineColorRange) {
                const sel = window.getSelection();
                sel?.removeAllRanges();
                sel?.addRange(inlineColorRange);
              }
            }
            inlineColorRange = null;
            inlineColorEditId = null;
            styleDraftSnap = null;
            return;
          }
          if (styleDraftSnap) recordHistory(label, styleDraftSnap);
          styleDraftSnap = null;
        });
      }

      const isTextEl = el => ['text', 'pill', 'rect', 'circle', 'shape'].includes(el.type);
      const applyFontSizeChange = (deltaOrExact, isExact = false) => {
        if (editingTextId) {
          const node = getRenderedElementNode(editingTextId);
          const editable = node?.querySelector('[data-inline-text]');
          const sel = window.getSelection();
          if (editable && sel && sel.rangeCount && !sel.getRangeAt(0).collapsed) {
            editable.classList.remove('whitespace-pre-wrap');
            const range = sel.getRangeAt(0);
            const anc = (range.commonAncestorContainer.nodeType === 1 ? range.commonAncestorContainer : range.commonAncestorContainer.parentElement);
            const curPx = parseFloat(window.getComputedStyle(anc).fontSize) || (getSelectedElement()?.style?.fontSize || 16);
            const nextPx = clamp(isExact ? Number(deltaOrExact) || 16 : Math.round(curPx + deltaOrExact), 8, 160);
            wrapInlineSpanStyle(editable, 'fontSize', `${nextPx}px`);
            ctxFsInput.value = nextPx;
            return;
          }
        }
        mutateSelectedStyle('Font Size', el => {
          const cur = el.style.fontSize || 16;
          el.style.fontSize = clamp(isExact ? Number(deltaOrExact) || 16 : cur + deltaOrExact, 8, 160);
        }, isTextEl);
      };

      ctxFont.addEventListener('change', () => mutateSelectedStyle('Font Family', el => { el.style.fontFamily = ctxFont.value; el.style.fontFixed = true; }, isTextEl));
      ctxFsInput.addEventListener('change', () => applyFontSizeChange(ctxFsInput.value, true));
      document.getElementById('ctx-fs-dec').addEventListener('click', () => applyFontSizeChange(-2, false));
      document.getElementById('ctx-fs-inc').addEventListener('click', () => applyFontSizeChange(2, false));
      // Keep contentEditable focused when clicking rich-text formatting buttons
      [ctxBold, ctxItalic, ctxUnderline, ctxUl, ctxOl, ctxHl, ctxSup, ctxSub, ctxLink,
        document.getElementById('ctx-fs-dec'), document.getElementById('ctx-fs-inc')
      ].forEach(btn => {
        if (!btn) return;
        btn.addEventListener('mousedown', (e) => {
          if (editingTextId) e.preventDefault();
        });
      });

      function wrapInlineSpanStyle(editable, styleProp, styleVal) {
        const sel = window.getSelection();
        if (!sel || !sel.rangeCount) return false;
        const range = sel.getRangeAt(0);
        if (!editable.contains(range.commonAncestorContainer) || range.collapsed) return false;
        const span = document.createElement('span');
        span.style[styleProp] = styleVal;
        try { range.surroundContents(span); }
        catch (_) {
          const frag = range.extractContents();
          span.appendChild(frag);
          range.insertNode(span);
        }
        sel.removeAllRanges();
        const nr = document.createRange();
        nr.selectNodeContents(span);
        sel.addRange(nr);
        return true;
      }

      function execInlineRichCmd(cmd) {
        const node = editingTextId ? getRenderedElementNode(editingTextId) : null;
        const editable = node?.querySelector('[data-inline-text]');
        if (!editable) return false;
        editable.classList.remove('whitespace-pre-wrap');
        editable.focus();
        if (cmd === 'mark') {
          const sel = window.getSelection();
          if (sel && sel.rangeCount) {
            const range = sel.getRangeAt(0);
            const anc = range.commonAncestorContainer;
            const markEl = (anc.nodeType === 1 ? anc : anc.parentElement)?.closest('mark');
            if (markEl && editable.contains(markEl)) {
              const txt = document.createTextNode(markEl.textContent || '');
              markEl.replaceWith(txt);
            } else if (!range.collapsed) {
              const mark = document.createElement('mark');
              try { range.surroundContents(mark); }
              catch (_) {
                const frag = range.extractContents();
                mark.appendChild(frag);
                range.insertNode(mark);
              }
            }
          }
          return true;
        }
        document.execCommand(cmd, false, null);
        return true;
      }

      function toggleBlockList(tag) {
        if (editingTextId) {
          execInlineRichCmd(tag === 'ul' ? 'insertUnorderedList' : 'insertOrderedList');
          return;
        }
        const targets = getSelectedElements().filter(el => ['text', 'pill', 'rect', 'circle'].includes(el.type));
        if (!targets.length) return;
        const snap = deepClone(deck);
        targets.forEach(el => {
          const curHtml = el.data?.html || '';
          const alreadySame = new RegExp(`^<${tag}\\b`, 'i').test(curHtml.trim());
          if (alreadySame) {
            delete el.data.html;
          } else {
            const lines = String(el.data?.text || 'List item').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
            const items = (lines.length ? lines : ['List item']).map(line =>
              `<li>${line.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</li>`
            ).join('');
            el.data.html = `<${tag}>${items}</${tag}>`;
            el.data.text = lines.join('\n');
          }
        });
        recordHistory(tag === 'ul' ? 'Bulleted List' : 'Numbered List', snap);
        renderArtboard();
        renderContextBar();
      }

      ctxBold.addEventListener('click', () => {
        if (editingTextId) { execInlineRichCmd('bold'); return; }
        mutateSelectedStyle('Bold', el => { el.style.fontWeight = Number(el.style.fontWeight) >= 700 ? 500 : 700; el.style.weightFixed = true; });
      });
      ctxItalic.addEventListener('click', () => {
        if (editingTextId) { execInlineRichCmd('italic'); return; }
        mutateSelectedStyle('Italic', el => { el.style.italic = !el.style.italic; });
      });
      ctxUnderline.addEventListener('click', () => {
        if (editingTextId) { execInlineRichCmd('underline'); return; }
        mutateSelectedStyle('Underline', el => { el.style.underline = !el.style.underline; });
      });
      ctxUl.addEventListener('click', () => toggleBlockList('ul'));
      ctxOl.addEventListener('click', () => toggleBlockList('ol'));
      ctxHl.addEventListener('click', () => {
        if (editingTextId) { execInlineRichCmd('mark'); return; }
        showToast('DOUBLE-CLICK TEXT FIRST TO HIGHLIGHT A PHRASE');
      });
      ctxSup?.addEventListener('click', () => {
        if (editingTextId) { execInlineRichCmd('superscript'); return; }
        showToast('DOUBLE-CLICK TEXT FIRST FOR SUPERSCRIPT');
      });
      ctxSub?.addEventListener('click', () => {
        if (editingTextId) { execInlineRichCmd('subscript'); return; }
        showToast('DOUBLE-CLICK TEXT FIRST FOR SUBSCRIPT');
      });

      // Hyperlink popover modal for rich inline links
      const linkModal = document.getElementById('link-modal');
      const linkUrlInput = document.getElementById('link-url-input');
      let savedLinkRange = null;
      let savedLinkEditId = null;

      function closeLinkModal(restoreSelection = true) {
        linkModal?.classList.add('hidden');
        suspendInlineBlur = false;
        if (restoreSelection && savedLinkEditId === editingTextId) {
          const node = getRenderedElementNode(editingTextId);
          const editable = node?.querySelector('[data-inline-text]');
          if (editable) {
            editable.focus();
            if (savedLinkRange) {
              const sel = window.getSelection();
              sel?.removeAllRanges();
              sel?.addRange(savedLinkRange);
            }
          }
        }
        savedLinkRange = null;
        savedLinkEditId = null;
      }

      ctxLink?.addEventListener('click', () => {
        if (!editingTextId) {
          showToast('DOUBLE-CLICK & SELECT TEXT TO ADD A LINK');
          return;
        }
        const sel = window.getSelection();
        if (!sel || !sel.rangeCount) return;
        const range = sel.getRangeAt(0);
        const anc = range.commonAncestorContainer;
        const existingA = (anc.nodeType === 1 ? anc : anc.parentElement)?.closest('a');
        if (range.collapsed && !existingA) {
          showToast('SELECT A PHRASE FIRST TO LINK IT');
          return;
        }
        savedLinkRange = range.cloneRange();
        savedLinkEditId = editingTextId;
        suspendInlineBlur = true;
        if (linkUrlInput) linkUrlInput.value = existingA ? existingA.getAttribute('href') || '' : 'https://';
        linkModal?.classList.remove('hidden');
        setTimeout(() => linkUrlInput?.focus(), 0);
      });

      document.getElementById('link-cancel-btn')?.addEventListener('click', () => closeLinkModal(true));
      document.getElementById('link-remove-btn')?.addEventListener('click', () => {
        if (savedLinkRange && savedLinkEditId) {
          const node = getRenderedElementNode(savedLinkEditId);
          const editable = node?.querySelector('[data-inline-text]');
          const anc = savedLinkRange.commonAncestorContainer;
          const existingA = (anc.nodeType === 1 ? anc : anc.parentElement)?.closest('a');
          if (existingA && editable?.contains(existingA)) {
            const frag = document.createDocumentFragment();
            while (existingA.firstChild) frag.appendChild(existingA.firstChild);
            existingA.replaceWith(frag);
          }
        }
        closeLinkModal(true);
      });
      const applyLinkModalValue = () => {
        const href = sanitizeSafeHref(linkUrlInput?.value || '');
        if (!href) {
          showToast('ENTER A VALID HTTPS://, HTTP://, OR MAILTO: URL');
          return;
        }
        if (savedLinkRange && savedLinkEditId) {
          const node = getRenderedElementNode(savedLinkEditId);
          const editable = node?.querySelector('[data-inline-text]');
          if (editable) {
            editable.classList.remove('whitespace-pre-wrap');
            const anc = savedLinkRange.commonAncestorContainer;
            const existingA = (anc.nodeType === 1 ? anc : anc.parentElement)?.closest('a');
            if (existingA && editable.contains(existingA)) {
              existingA.setAttribute('href', href);
              existingA.setAttribute('target', '_blank');
              existingA.setAttribute('rel', 'noopener noreferrer');
            } else {
              const aEl = document.createElement('a');
              aEl.setAttribute('href', href);
              aEl.setAttribute('target', '_blank');
              aEl.setAttribute('rel', 'noopener noreferrer');
              try { savedLinkRange.surroundContents(aEl); }
              catch (_) {
                const frag = savedLinkRange.extractContents();
                aEl.appendChild(frag);
                savedLinkRange.insertNode(aEl);
              }
              savedLinkRange.selectNodeContents(aEl);
            }
          }
        }
        closeLinkModal(true);
      };
      document.getElementById('link-apply-btn')?.addEventListener('click', applyLinkModalValue);
      linkUrlInput?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); applyLinkModalValue(); }
        if (e.key === 'Escape') { e.preventDefault(); closeLinkModal(true); }
      });

      // Touch swipe left/right navigation on stage during Present Mode
      let touchSwipeStart = null;
      artboard.addEventListener('touchstart', (e) => {
        if (isEditMode || !e.touches || e.touches.length !== 1) return;
        const tgt = e.target;
        if (tgt.closest('input, select, textarea, .w-ds-slider, .w-dm-left, .w-dm-right')) return;
        touchSwipeStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      }, { passive: true });
      artboard.addEventListener('touchend', (e) => {
        if (isEditMode || !touchSwipeStart || !e.changedTouches || !e.changedTouches.length) {
          touchSwipeStart = null;
          return;
        }
        const dx = e.changedTouches[0].clientX - touchSwipeStart.x;
        const dy = e.changedTouches[0].clientY - touchSwipeStart.y;
        touchSwipeStart = null;
        if (Math.abs(dx) > 54 && Math.abs(dx) > Math.abs(dy) * 1.4) {
          if (dx < 0) stepForward();
          else stepBack();
        }
      }, { passive: true });

      const alignCycle = ['left', 'center', 'right'];
      document.getElementById('ctx-align').addEventListener('click', () => {
        mutateSelectedStyle('Align Text', el => {
          const idx = (alignCycle.indexOf(el.style.textAlign || 'left') + 1) % alignCycle.length;
          el.style.textAlign = alignCycle[idx];
        });
      });

      bindContinuousStyle(ctxTxtColor, 'Text Color', (el, v) => { el.style.color = v; el.style.colorRole = 'fixed'; });
      bindContinuousStyle(ctxBgColor, 'Background', (el, v) => {
        el.style.bg = v;
        el.style.bgRole = 'fixed';
        delete el.style.bgBackup;
        delete el.style.bgRoleBackup;
        if (el.type === 'shape' && el.data) el.data.hollow = false;
      });
      ctxBgColor.addEventListener('change', () => renderContextBar());
      // Transparent fill is a toggle: first click clears the fill (remembering it), second click restores it.
      document.getElementById('ctx-bg-clear').addEventListener('click', () => mutateSelectedStyle('Toggle Transparent Fill', el => {
        const isShape = el.type === 'shape' && !!el.data;
        const transparent = !el.style.bg || (isShape && el.data.hollow);
        if (!transparent) {
          el.style.bgBackup = el.style.bg;
          if (el.style.bgRole) el.style.bgRoleBackup = el.style.bgRole;
          el.style.bg = '';
          el.style.bgRole = 'transparent';
          if (isShape) el.data.hollow = true;
        } else {
          el.style.bg = el.style.bg || el.style.bgBackup || (isShape ? deck.theme.orange : ctxBgColor.value);
          el.style.bgRole = el.style.bgRoleBackup || 'fixed';
          delete el.style.bgBackup;
          delete el.style.bgRoleBackup;
          if (isShape) el.data.hollow = false;
        }
      }));
      bindContinuousStyle(ctxBrdColor, 'Border Color', (el, v) => {
        el.style.border = v;
        el.style.borderRole = 'fixed';
        if (!el.style.borderWidth) {
          el.style.borderWidth = 1.5;
          ctxBrdW.value = 1.5;
        }
      });
      bindContinuousStyle(ctxBrdW, 'Border Width', (el, v) => {
        el.style.borderWidth = Number(v);
        if (Number(v) > 0 && !el.style.border) el.style.border = deck.theme.black;
      });
      bindContinuousStyle(ctxRadius, 'Corner Radius', (el, v) => {
        el.style.radius = clamp(Number(v), 0, 120);
        el.style.cornerRadiusTouched = true;
      });
      ctxRadius.addEventListener('input', () => { if (ctxRadiusNum) ctxRadiusNum.value = ctxRadius.value; });
      ctxRadiusNum.addEventListener('change', () => {
        const v = clamp(Number(ctxRadiusNum.value) || 0, 0, 120);
        ctxRadiusNum.value = v; ctxRadius.value = v;
        mutateSelectedStyle('Corner Radius', el => {
          el.style.radius = v;
          el.style.cornerRadiusTouched = true;
        }, el => el.type !== 'circle' && el.type !== 'arrow' && el.type !== 'triangle' && el.type !== 'divider');
      });
      bindContinuousStyle(ctxArrowColor, 'Arrowhead Color', (el, v) => {
        if (el.type === 'arrow') {
          el.style.color = v;
          el.style.colorRole = 'fixed';
        }
      });
      bindContinuousStyle(ctxArrowHeadSize, 'Arrowhead Size', (el, v) => { if (el.type === 'arrow') { el.data ||= {}; el.data.headSize = clamp(Number(v), 8, 64); } });
      ctxArrowHeadSize.addEventListener('input', () => { if (ctxArrowHeadSizeNum) ctxArrowHeadSizeNum.value = ctxArrowHeadSize.value; });
      ctxArrowHeadSizeNum.addEventListener('change', () => {
        const v = clamp(Number(ctxArrowHeadSizeNum.value) || 22, 8, 64);
        ctxArrowHeadSizeNum.value = v; ctxArrowHeadSize.value = v;
        mutateSelectedStyle('Arrowhead Size', el => { if (el.type === 'arrow') { el.data ||= {}; el.data.headSize = v; } }, el => el.type === 'arrow');
      });
      const bindArrowDataSelect = (input, key, label) => input.addEventListener('change', () => {
        mutateSelectedStyle(label, el => { if (el.type === 'arrow') { el.data ||= {}; el.data[key] = input.value; } }, el => el.type === 'arrow');
      });
      bindArrowDataSelect(ctxArrowHeadStart, 'headStart', 'Start Arrowhead');
      bindArrowDataSelect(ctxArrowHeadEnd, 'headEnd', 'End Arrowhead');
      bindArrowDataSelect(ctxArrowLineStyle, 'lineStyle', 'Line Style');
      bindArrowDataSelect(ctxArrowPathStyle, 'curve', 'Line Path');
      bindContinuousStyle(ctxArrowBend, 'Curve Bend', (el, v) => {
        if (el.type === 'arrow' && el.data?.curve === 'curved') { el.data.bend = clamp(Number(v), -160, 160); }
      });
      ctxArrowBend.addEventListener('input', () => { if (ctxArrowBendNum) ctxArrowBendNum.value = ctxArrowBend.value; });
      ctxArrowBendNum.addEventListener('change', () => {
        const v = clamp(Number(ctxArrowBendNum.value) || 0, -160, 160);
        ctxArrowBendNum.value = v; ctxArrowBend.value = v;
        mutateSelectedStyle('Curve Bend', el => { if (el.type === 'arrow' && el.data?.curve === 'curved') el.data.bend = v; }, el => el.type === 'arrow' && el.data?.curve === 'curved');
      });
      bindContinuousStyle(ctxOpacity, 'Opacity', (el, v) => { el.style.opacity = Number(v) / 100; });

      // Typed border width (mirrors the slider, allows values beyond the slider's range)
      const ctxBrdWNum = document.getElementById('ctx-brd-w-num');
      ctxBrdW.addEventListener('input', () => { ctxBrdWNum.value = ctxBrdW.value; });
      ctxBrdWNum.addEventListener('change', () => {
        const v = clamp(Number(ctxBrdWNum.value) || 0, 0, 40);
        ctxBrdWNum.value = v;
        mutateSelectedStyle('Border Width', el => {
          el.style.borderWidth = v;
          if (v > 0 && !el.style.border) el.style.border = deck.theme.black;
        });
      });

      // Typed X / Y / W / H / rotation for the selected element
      function bindGeoInput(id, label, apply) {
        const inp = document.getElementById(id);
        inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') inp.blur(); if (e.key === 'Escape') { renderContextBar(); inp.blur(); } });
        inp.addEventListener('change', () => {
          const el = getSelectedElement();
          const v = Number(inp.value);
          if (!el || el.locked || el.type === 'arrow' || selectedIds.size > 1 || inp.value === '' || !Number.isFinite(v)) { renderContextBar(); return; }
          mutateSelectedStyle(label, item => apply(item, v), item => item.id === el.id);
        });
      }
      bindGeoInput('ctx-x', 'Set X', (el, v) => { el.x = Math.round(v); });
      bindGeoInput('ctx-y', 'Set Y', (el, v) => { el.y = Math.round(v); });
      bindGeoInput('ctx-w', 'Set Width', (el, v) => { el.w = clamp(Math.round(v), 8, 4000); });
      bindGeoInput('ctx-h', 'Set Height', (el, v) => { el.h = clamp(Math.round(v), 8, 4000); });
      bindGeoInput('ctx-rot', 'Set Rotation', (el, v) => { el.rot = ((Math.round(v) % 360) + 360) % 360; if (el.rot > 180) el.rot -= 360; });

      ctxShadow.addEventListener('click', () => {
        mutateSelectedStyle('Toggle Shadow', el => { el.style.shadow = !el.style.shadow; });
      });

      document.getElementById('ctx-center-x').addEventListener('click', () => {
        mutateSelectedStyle('Center Horizontally', el => {
          if (el.locked) return;
          const prevX = el.x;
          el.x = Math.round((STAGE_W - el.w) / 2);
          shiftArrowPts(el, el.x - prevX, 0);
        });
      });
      document.getElementById('ctx-center-y').addEventListener('click', () => {
        mutateSelectedStyle('Center Vertically', el => {
          if (el.locked) return;
          const prevY = el.y;
          el.y = Math.round((STAGE_H - el.h) / 2);
          shiftArrowPts(el, 0, el.y - prevY);
        });
      });
      document.querySelectorAll('.ctx-multi-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const mode = btn.dataset.malign;
          const slide = getCurrentSlide();
          const list = getSelectedElements().filter(item => !item.locked);
          if (!slide || list.length < 2) return;
          const snap = deepClone(deck);
          const minX = Math.min(...list.map(x => x.x));
          const maxX = Math.max(...list.map(x => x.x + x.w));
          const minY = Math.min(...list.map(x => x.y));
          const maxY = Math.max(...list.map(x => x.y + x.h));
          const moveItemTo = (item, nx, ny) => {
            shiftArrowPts(item, nx - item.x, ny - item.y);
            item.x = nx; item.y = ny;
          };
          if (mode === 'left') list.forEach(x => moveItemTo(x, minX, x.y));
          else if (mode === 'right') list.forEach(x => moveItemTo(x, maxX - x.w, x.y));
          else if (mode === 'center-x') { const cx = Math.round((minX + maxX) / 2); list.forEach(x => moveItemTo(x, Math.round(cx - x.w / 2), x.y)); }
          else if (mode === 'top') list.forEach(x => moveItemTo(x, x.x, minY));
          else if (mode === 'bottom') list.forEach(x => moveItemTo(x, x.x, maxY - x.h));
          else if (mode === 'center-y') { const cy = Math.round((minY + maxY) / 2); list.forEach(x => moveItemTo(x, x.x, Math.round(cy - x.h / 2))); }
          else if (mode === 'dist-x' && list.length >= 3) {
            const sorted = [...list].sort((a, b) => a.x - b.x);
            const totalW = sorted.reduce((s, x) => s + x.w, 0);
            const gap = (maxX - minX - totalW) / (sorted.length - 1);
            let curX = minX;
            sorted.forEach(item => { moveItemTo(item, Math.round(curX), item.y); curX += item.w + gap; });
          } else if (mode === 'dist-y' && list.length >= 3) {
            const sorted = [...list].sort((a, b) => a.y - b.y);
            const totalH = sorted.reduce((s, x) => s + x.h, 0);
            const gap = (maxY - minY - totalH) / (sorted.length - 1);
            let curY = minY;
            sorted.forEach(item => { moveItemTo(item, item.x, Math.round(curY)); curY += item.h + gap; });
          } else if (mode === 'slide-left') list.forEach(item => moveItemTo(item, 0, item.y));
          else if (mode === 'slide-right') list.forEach(item => moveItemTo(item, STAGE_W - item.w, item.y));
          else if (mode === 'slide-top') list.forEach(item => moveItemTo(item, item.x, 0));
          else if (mode === 'slide-bottom') list.forEach(item => moveItemTo(item, item.x, STAGE_H - item.h));
          else if (mode === 'same-width' || mode === 'same-height') {
            const primary = getSelectedElement() || list[0];
            list.forEach(item => {
              if (item.id === primary.id) return;
              if (mode === 'same-width') item.w = primary.w;
              else item.h = primary.h;
            });
          }
          if (typeof updateAnchoredConnectors === 'function') updateAnchoredConnectors(slide);
          recordHistory(`Align: ${mode}`, snap);
          renderAll();
        });
      });
      document.getElementById('ctx-group-btn')?.addEventListener('click', groupSelectedElements);
      document.getElementById('ctx-ungroup-btn')?.addEventListener('click', ungroupSelectedElements);

      document.getElementById('ctx-layer-up').addEventListener('click', () => {
        const slide = getCurrentSlide();
        const list = getSelectedElements();
        if (!slide || !list.length) return;
        const snap = deepClone(deck);
        list.forEach(el => { el.z = (el.z || 1) + 2; });
        slide.elements
          .slice()
          .sort((a, b) => (a.z || 0) - (b.z || 0))
          .forEach((item, idx) => { item.z = idx + 1; });
        recordHistory('Bring Forward', snap);
        renderArtboard();
        renderLayers();
      });
      document.getElementById('ctx-layer-down').addEventListener('click', () => {
        const slide = getCurrentSlide();
        const list = getSelectedElements();
        if (!slide || !list.length) return;
        const snap = deepClone(deck);
        list.forEach(el => { el.z = Math.max(0, (el.z || 1) - 2); });
        slide.elements
          .slice()
          .sort((a, b) => (a.z || 0) - (b.z || 0))
          .forEach((item, idx) => { item.z = idx + 1; });
        recordHistory('Send Backward', snap);
        renderArtboard();
        renderLayers();
      });

      ctxCustomizeBtn.addEventListener('click', openRightBlockInspector);

      // Slide-level & Deck-level inputs
      let titleDraftSnap = null;
      deckTitleInput.addEventListener('focus', () => { titleDraftSnap = deepClone(deck); });
      deckTitleInput.addEventListener('input', () => { deck.title = deckTitleInput.value; });
      deckTitleInput.addEventListener('change', () => {
        if (titleDraftSnap) recordHistory('Rename Deck', titleDraftSnap);
        titleDraftSnap = null;
      });

      let slideTitleSnap = null;
      ctxSlideTitle.addEventListener('focus', () => { slideTitleSnap = deepClone(deck); });
      ctxSlideTitle.addEventListener('input', () => {
        const slide = getCurrentSlide();
        if (!slide) return;
        slide.title = ctxSlideTitle.value;
        renderFilmstrip();
        renderArtboard();
      });
      ctxSlideTitle.addEventListener('change', () => {
        if (slideTitleSnap) recordHistory('Rename Slide', slideTitleSnap);
        slideTitleSnap = null;
      });

      let slideBgSnap = null;
      ctxSlideBg.addEventListener('pointerdown', () => { slideBgSnap = deepClone(deck); });
      ctxSlideBg.addEventListener('input', () => {
        const slide = getCurrentSlide();
        if (!slide) return;
        if (!slideBgSnap) slideBgSnap = deepClone(deck);
        slide.bg = ctxSlideBg.value;
        slide.bgRole = 'fixed';
        artboard.style.backgroundColor = slide.bg;
      });
      ctxSlideBg.addEventListener('change', () => {
        if (slideBgSnap) recordHistory('Slide Background', slideBgSnap);
        slideBgSnap = null;
      });

      document.getElementById('ctx-slide-bg-clear').addEventListener('click', () => {
        const slide = getCurrentSlide();
        if (!slide || !slide.bg) return;
        const snap = deepClone(deck);
        slide.bg = '';
        delete slide.bgRole;
        recordHistory('Reset Slide BG', snap);
        renderAll();
      });

      document.getElementById('ctx-snap-toggle').addEventListener('change', (e) => {
        smartSnap = e.target.checked;
      });

      // Header Undo / Redo & Prev / Next buttons
      btnUndo.addEventListener('click', performUndo);
      btnRedo.addEventListener('click', performRedo);
      document.getElementById('btn-prev').addEventListener('click', stepBack);
      document.getElementById('btn-next').addEventListener('click', stepForward);
      document.getElementById('fv-prev').addEventListener('click', stepBack);
      document.getElementById('fv-next').addEventListener('click', stepForward);

      // Left Studio Rail Switching & Collapsing
      const railDrawer = document.getElementById('rail-drawer');
      const btnCollapseRail = document.getElementById('btn-collapse-rail');

      document.querySelectorAll('.rail-tab').forEach(tab => {
        tab.addEventListener('click', () => {
          const target = tab.dataset.rail;
          if (window.innerWidth <= 960 && !rightInspector.classList.contains('hidden')) {
            railAutoCollapsed = false;
            rightInspector.classList.add('hidden');
          }
          railDrawer.classList.remove('hidden');
          btnCollapseRail.innerHTML = '&laquo;';
          document.querySelectorAll('.rail-tab').forEach(t => {
            const active = t === tab;
            t.classList.toggle('bg-obsidian', active);
            t.classList.toggle('text-cream', active);
            t.classList.toggle('hover:bg-cream', !active);
          });
          document.querySelectorAll('[data-rail-panel]').forEach(panel => {
            panel.classList.toggle('hidden', panel.dataset.railPanel !== target);
          });
          if (target === 'vars' && typeof renderVarsPanel === 'function') renderVarsPanel();
          if (target === 'layers' && layersDirty) renderLayers();
          syncDrawerBackdrop();
          fitArtboard();
        });
      });

      btnCollapseRail.addEventListener('click', () => {
        const collapsed = railDrawer.classList.toggle('hidden');
        btnCollapseRail.innerHTML = collapsed ? '&raquo;' : '&laquo;';
        if (!collapsed && window.innerWidth <= 960 && !rightInspector.classList.contains('hidden')) {
          railAutoCollapsed = false;
          rightInspector.classList.add('hidden');
        }
        syncDrawerBackdrop();
        fitArtboard();
      });

      // Global Theme Tokens Panel Wiring
      let themeSnap = null;
      function bindThemeControl(el, label, fn) {
        el.addEventListener('pointerdown', () => { themeSnap = deepClone(deck); });
        el.addEventListener('input', () => {
          if (!themeSnap) themeSnap = deepClone(deck);
          fn(el.value);
          applyThemeToDOM();
          renderArtboard();
        });
        el.addEventListener('change', () => {
          if (themeSnap) recordHistory(label, themeSnap);
          themeSnap = null;
        });
      }

      const updateCoreThemeColor = (legacyKey, tokenKey, v) => {
        deck.theme[legacyKey] = v;
        if (deck.theme.tokens && typeof deck.theme.tokens === 'object') {
          deck.theme.tokens[tokenKey] = v;
        }
        delete deck.theme.vizPalette;
        delete deck.theme.id;
      };
      bindThemeControl(document.getElementById('pick-cream'), 'Theme Canvas', v => updateCoreThemeColor('cream', 'surface', v));
      bindThemeControl(document.getElementById('pick-black'), 'Theme Ink', v => updateCoreThemeColor('black', 'ink', v));
      bindThemeControl(document.getElementById('pick-orange'), 'Theme Accent', v => updateCoreThemeColor('orange', 'accent', v));
      bindThemeControl(document.getElementById('pick-border'), 'Theme Border', v => updateCoreThemeColor('border', 'border', v));
      bindThemeControl(document.getElementById('theme-radius'), 'Card Radius', v => {
        const r = Number(v);
        deck.theme.radius = r;
        if (deck.theme.geometry) deck.theme.geometry = { ...deck.theme.geometry, radius: r };
      });
      bindThemeControl(document.getElementById('theme-shadow'), 'Shadow Depth', v => {
        const s = Number(v);
        deck.theme.shadow = s;
        if (deck.theme.geometry) {
          deck.theme.geometry = {
            ...deck.theme.geometry,
            shadowStyle: s <= 0 ? 'none' : (deck.theme.geometry.shadowStyle === 'none' ? 'crisp' : deck.theme.geometry.shadowStyle),
            shadowIntensity: s <= 0 ? 0 : clamp(Math.round(s * 10), 10, 100),
          };
        }
      });

      document.querySelectorAll('[data-theme-token]').forEach(inp => {
        const key = inp.dataset.themeToken;
        if (!key || !themeHelpers.SEMANTIC_TOKEN_KEYS.includes(key)) return;
        bindThemeControl(inp, `Theme Token: ${key}`, v => {
          deck.theme.tokens = { ...(deck.theme.tokens || {}), [key]: v };
          if (key === 'surface') deck.theme.cream = v;
          if (key === 'ink') deck.theme.black = v;
          if (key === 'accent') deck.theme.orange = v;
          if (key === 'border') deck.theme.border = v;
        });
      });

      document.getElementById('btn-theme-derive-tokens')?.addEventListener('click', () => {
        const snap = deepClone(deck);
        const t = deck.theme;
        deck.theme = themeHelpers.resolveThemeConfig({
          id: t.id,
          name: t.name,
          cream: t.cream,
          black: t.black,
          orange: t.orange,
          border: t.border,
          radius: t.radius,
          shadow: t.shadow,
          pattern: t.pattern,
          ...(t.pattern === 'custom' && t.customPattern ? { customPattern: t.customPattern } : {}),
          ...(t.fx ? { fx: t.fx } : {}),
        });
        applyThemeToDOM();
        renderAll();
        recordHistory('Auto-balance theme tokens', snap);
        showToast('THEME TOKENS BALANCED');
      });

      document.querySelectorAll('.bg-pat-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const snap = deepClone(deck);
          deck.theme.pattern = btn.dataset.bgPattern;
          applyThemeToDOM();
          recordHistory('Canvas Pattern', snap);
        });
      });

      // Custom Artboard Pattern Builder & Saved Patterns
      const patBuilderBox = document.getElementById('custom-pattern-builder');
      const patPreviewBox = document.getElementById('cpat-preview');
      const cpatKind = document.getElementById('cpat-kind');
      const cpatColor = document.getElementById('cpat-color');
      const cpatColorHex = document.getElementById('cpat-color-hex');
      const cpatSize = document.getElementById('cpat-size');
      const cpatWeight = document.getElementById('cpat-weight');
      const cpatOpacity = document.getElementById('cpat-opacity');
      const cpatAngle = document.getElementById('cpat-angle');
      const cpatSaveName = document.getElementById('cpat-save-name');

      function syncCustomPatternControls() {
        const cfg = normalizeCustomPattern(deck.theme.customPattern || { color: deck.theme.black });
        const elKind = document.getElementById('cpat-kind');
        const elColor = document.getElementById('cpat-color');
        const elHex = document.getElementById('cpat-color-hex');
        const elSize = document.getElementById('cpat-size');
        const elW = document.getElementById('cpat-weight');
        const elOp = document.getElementById('cpat-opacity');
        const elAng = document.getElementById('cpat-angle');
        const prev = document.getElementById('cpat-preview');
        if (elKind) elKind.value = cfg.kind;
        if (elColor) elColor.value = cfg.color;
        if (elHex) elHex.textContent = cfg.color.toUpperCase();
        if (elSize) elSize.value = cfg.size;
        if (elW) elW.value = cfg.weight;
        if (elOp) elOp.value = cfg.opacity;
        if (elAng) elAng.value = cfg.angle;
        const sizeVal = document.getElementById('cpat-size-val');
        const wVal = document.getElementById('cpat-weight-val');
        const opVal = document.getElementById('cpat-opacity-val');
        const angVal = document.getElementById('cpat-angle-val');
        if (sizeVal) sizeVal.textContent = `${cfg.size}px`;
        if (wVal) wVal.textContent = `${cfg.weight}px`;
        if (opVal) opVal.textContent = `${cfg.opacity}%`;
        if (angVal) angVal.textContent = `${cfg.angle}°`;
        if (prev) {
          const css = buildCustomPatternCss(cfg);
          prev.style.backgroundColor = deck.theme.cream;
          prev.style.backgroundImage = css.backgroundImage;
          prev.style.backgroundSize = css.backgroundSize;
        }
      }

      document.getElementById('btn-toggle-pat-builder')?.addEventListener('click', () => {
        if (!patBuilderBox) return;
        const opening = patBuilderBox.classList.contains('hidden');
        patBuilderBox.classList.toggle('hidden');
        if (opening) {
          if (!deck.theme.customPattern) {
            deck.theme.customPattern = normalizeCustomPattern({ color: deck.theme.black });
          }
          if (deck.theme.pattern !== 'custom') {
            const snap = deepClone(deck);
            deck.theme.pattern = 'custom';
            recordHistory('Custom Pattern', snap);
          }
          applyThemeToDOM();
        }
      });

      let cpatDraftSnap = null;
      const updateCustomPatternProp = (mutator, commit = false) => {
        if (!cpatDraftSnap) cpatDraftSnap = deepClone(deck);
        deck.theme.pattern = 'custom';
        deck.theme.customPattern = normalizeCustomPattern(deck.theme.customPattern || { color: deck.theme.black });
        mutator(deck.theme.customPattern);
        applyThemeToDOM();
        if (commit && cpatDraftSnap) {
          recordHistory('Customize Pattern', cpatDraftSnap);
          cpatDraftSnap = null;
        }
      };

      cpatKind?.addEventListener('change', () => updateCustomPatternProp(c => { c.kind = cpatKind.value; }, true));
      cpatColor?.addEventListener('input', () => updateCustomPatternProp(c => { c.color = cpatColor.value; }, false));
      cpatColor?.addEventListener('change', () => updateCustomPatternProp(c => { c.color = cpatColor.value; }, true));
      [
        [cpatSize, c => { c.size = Number(cpatSize.value); }],
        [cpatWeight, c => { c.weight = Number(cpatWeight.value); }],
        [cpatOpacity, c => { c.opacity = Number(cpatOpacity.value); }],
        [cpatAngle, c => { c.angle = Number(cpatAngle.value); }]
      ].forEach(([inp, fn]) => {
        if (!inp) return;
        inp.addEventListener('input', () => updateCustomPatternProp(fn, false));
        inp.addEventListener('change', () => updateCustomPatternProp(fn, true));
      });

      function loadSavedCustomPatterns() {
        try {
          const parsed = JSON.parse(localStorage.getItem(CUSTOM_PATS_KEY) || '[]');
          return Array.isArray(parsed) ? parsed.filter(p => p && typeof p.name === 'string') : [];
        } catch (_) { return []; }
      }
      function saveCustomPatternsList(list) {
        try { localStorage.setItem(CUSTOM_PATS_KEY, JSON.stringify(list)); } catch (_) {}
      }
      function renderSavedCustomPatterns() {
        const host = document.getElementById('saved-custom-pats');
        if (!host) return;
        const list = loadSavedCustomPatterns();
        host.innerHTML = '';
        list.forEach((item, idx) => {
          const row = document.createElement('div');
          row.className = 'flex items-center gap-1';
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'flex-1 min-w-0 px-2 py-1 rounded border border-obsidian bg-cream hover:bg-soft flex items-center justify-between gap-2 text-left text-[10px] font-bold cursor-pointer';
          const css = buildCustomPatternCss(item);
          btn.innerHTML = `<span class="truncate">${escHtml(item.name)}</span><span class="w-6 h-4 rounded-sm border border-obsidian shrink-0" style="background-color:${escHtml(deck.theme.cream)};"></span>`;
          const sw = btn.querySelector('span:last-child');
          if (sw) { sw.style.backgroundImage = css.backgroundImage; sw.style.backgroundSize = css.backgroundSize; }
          btn.addEventListener('click', () => {
            const snap = deepClone(deck);
            deck.theme.pattern = 'custom';
            deck.theme.customPattern = normalizeCustomPattern(item);
            applyThemeToDOM();
            recordHistory(`Pattern: ${item.name}`, snap);
            showToast(`PATTERN: ${item.name.toUpperCase()}`);
          });
          const del = document.createElement('button');
          del.type = 'button';
          del.className = 'px-1.5 py-1 rounded border border-obsidian bg-cream hover:bg-soft text-[#D92626] font-bold text-[10px] cursor-pointer';
          del.textContent = '×';
          del.title = 'Delete custom pattern';
          del.addEventListener('click', () => {
            const next = loadSavedCustomPatterns();
            next.splice(idx, 1);
            saveCustomPatternsList(next);
            renderSavedCustomPatterns();
          });
          row.append(btn, del);
          host.appendChild(row);
        });
      }
      renderSavedCustomPatterns();

      const saveCurrentCustomPattern = () => {
        const list = loadSavedCustomPatterns();
        const raw = (cpatSaveName?.value || '').trim();
        const cfg = normalizeCustomPattern(deck.theme.customPattern || { color: deck.theme.black });
        const name = raw || `${cfg.kind} ${list.length + 1}`;
        const entry = { name, ...cfg };
        const existingIdx = list.findIndex(p => p.name.toLowerCase() === name.toLowerCase());
        if (existingIdx >= 0) list[existingIdx] = entry;
        else list.push(entry);
        saveCustomPatternsList(list);
        if (cpatSaveName) cpatSaveName.value = '';
        renderSavedCustomPatterns();
        showToast(`SAVED PATTERN: ${name.toUpperCase()}`);
      };
      document.getElementById('btn-save-custom-pat')?.addEventListener('click', saveCurrentCustomPattern);
      cpatSaveName?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); saveCurrentCustomPattern(); }
      });

      const THEME_PRESETS = themeHelpers.BUILTIN_THEME_PRESETS.slice();

      function applyThemePreset(preset) {
        const snap = deepClone(deck);
        const prev = themeHelpers.resolveThemeConfig(deck.theme);
        const nextCfg = themeHelpers.resolveThemeConfig(preset);
        deck.slides.forEach(sl => {
          if (sl.bg) sl.bg = themeHelpers.mapElementColorWithRole(sl.bg, sl.bgRole, prev, nextCfg);
          (sl.elements || []).forEach(el => {
            if (!el.style) return;
            if (el.style.bg) el.style.bg = themeHelpers.mapElementColorWithRole(el.style.bg, el.style.bgRole, prev, nextCfg);
            if (el.style.color) el.style.color = themeHelpers.mapElementColorWithRole(el.style.color, el.style.colorRole, prev, nextCfg);
            if (el.style.border) el.style.border = themeHelpers.mapElementColorWithRole(el.style.border, el.style.borderRole, prev, nextCfg);
          });
        });
        const nextEntry = themeHelpers.serializeCustomThemeEntry(nextCfg.name || preset.name || 'Theme', nextCfg);
        deck.theme = {
          ...nextEntry,
          ...(nextCfg.fx || preset.fx ? { fx: nextCfg.fx || preset.fx } : {}),
          ...(preset.themeStudio ? { themeStudio: true } : {}),
        };
        applyThemeToDOM();
        renderAll();
        recordHistory(`Theme: ${nextEntry.name}`, snap);
        showToast(`THEME: ${nextEntry.name.toUpperCase()}`);
      }

      const presetsHost = document.getElementById('theme-presets-list');
      if (presetsHost) {
        THEME_PRESETS.forEach(p => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'w-full brutal-btn bg-cream hover:bg-soft px-2.5 py-2 rounded-lg flex items-center justify-between gap-2 text-left';
          btn.innerHTML = `
            <span class="font-bold text-[11px] truncate">${escHtml(p.name)}</span>
            <span class="flex items-center gap-1 shrink-0">
              <span class="w-3.5 h-3.5 rounded-sm border border-obsidian" style="background:${escHtml(p.cream)}"></span>
              <span class="w-3.5 h-3.5 rounded-sm border border-obsidian" style="background:${escHtml(p.black)}"></span>
              <span class="w-3.5 h-3.5 rounded-sm border border-obsidian" style="background:${escHtml(p.orange)}"></span>
            </span>
          `;
          btn.addEventListener('click', () => applyThemePreset(p));
          presetsHost.appendChild(btn);
        });
      }

      document.getElementById('btn-theme-reset').addEventListener('click', () => {
        applyThemePreset(THEME_PRESETS[0]);
      });

      // Custom Themes (create, apply, delete, persisted in localStorage)
      const CUSTOM_THEMES_KEY = 'kinetic-deck-custom-themes:v1';
      function loadCustomThemes() {
        try {
          const parsed = JSON.parse(localStorage.getItem(CUSTOM_THEMES_KEY) || '[]');
          return Array.isArray(parsed) ? parsed.filter(t => t && typeof t.name === 'string') : [];
        } catch (_) { return []; }
      }
      function saveCustomThemes(list) {
        try { localStorage.setItem(CUSTOM_THEMES_KEY, JSON.stringify(list)); } catch (_) {}
      }
      function renderCustomThemes() {
        const listHost = document.getElementById('custom-themes-list');
        if (!listHost) return;
        const themes = loadCustomThemes();
        listHost.innerHTML = '';
        if (!themes.length) {
          listHost.innerHTML = '<div class="text-[10px] text-muted leading-snug">Customize colors below, name it, and click SAVE to build reusable themes.</div>';
          return;
        }
        themes.forEach((rawTh, idx) => {
          const th = themeHelpers.serializeCustomThemeEntry(rawTh.name, rawTh);
          const row = document.createElement('div');
          row.className = 'flex items-center gap-1';
          const applyBtn = document.createElement('button');
          applyBtn.type = 'button';
          applyBtn.className = 'flex-1 min-w-0 brutal-btn bg-cream hover:bg-soft px-2 py-1.5 rounded-lg flex items-center justify-between gap-2 text-left';
          applyBtn.innerHTML = `
            <span class="font-bold text-[11px] truncate">${escHtml(th.name)}</span>
            <span class="flex items-center gap-1 shrink-0">
              <span class="w-3 h-3 rounded-sm border border-obsidian" style="background:${escHtml(th.cream)}"></span>
              <span class="w-3 h-3 rounded-sm border border-obsidian" style="background:${escHtml(th.black)}"></span>
              <span class="w-3 h-3 rounded-sm border border-obsidian" style="background:${escHtml(th.tokens.muted)}"></span>
              <span class="w-3 h-3 rounded-sm border border-obsidian" style="background:${escHtml(th.orange)}"></span>
            </span>`;
          applyBtn.addEventListener('click', () => applyThemePreset(rawTh));
          const editBtn = document.createElement('button');
          editBtn.type = 'button';
          editBtn.className = 'px-2 py-1.5 rounded-lg border border-obsidian bg-cream hover:bg-soft text-obsidian font-bold text-[10px] cursor-pointer';
          editBtn.title = 'Edit theme in Theme Studio';
          editBtn.textContent = 'Edit';
          editBtn.addEventListener('click', () => {
            window.KineticThemeStudio?.openWithTheme(rawTh);
          });
          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'px-2 py-1.5 rounded-lg border border-obsidian bg-cream hover:bg-soft text-[#D92626] font-bold text-[11px] cursor-pointer';
          delBtn.title = 'Delete custom theme';
          delBtn.textContent = '×';
          delBtn.addEventListener('click', () => {
            const next = loadCustomThemes();
            next.splice(idx, 1);
            saveCustomThemes(next);
            renderCustomThemes();
            showToast('REMOVED CUSTOM THEME');
          });
          row.append(applyBtn, editBtn, delBtn);
          listHost.appendChild(row);
        });
      }
      renderCustomThemes();

      // Mount dedicated Builder Hall Theme Studio
      if (typeof mountThemeStudioUI === 'function' && themeStudioHelpers) {
        try {
          mountThemeStudioUI({
            lifecycle: __lc,
            themeHelpers,
            patternHelpers,
            themeStudioHelpers,
            getActiveTheme: () => deck.theme,
            applyThemeToPresentation: (entry) => applyThemePreset(entry),
            applyPresentationLayers: applyPresentationThemeLayers,
            loadCustomThemes,
            saveCustomThemes,
            renderCustomThemesRail: renderCustomThemes,
            showToast,
          });
        } catch (err) {
          console.warn('Theme Studio failed to initialize:', err);
        }
      }
      document.getElementById('btn-open-theme-studio')?.addEventListener('click', () => {
        window.KineticThemeStudio?.open();
      });

      const customThemeNameInput = document.getElementById('custom-theme-name');
      const saveActiveCustomTheme = () => {
        const list = loadCustomThemes();
        const rawName = (customThemeNameInput?.value || '').trim();
        const name = rawName || `Custom ${list.length + 1}`;
        const entry = themeHelpers.serializeCustomThemeEntry(name, deck.theme);
        if (deck.theme.fx) entry.fx = deck.theme.fx;
        const existingIdx = list.findIndex(t => t.name.toLowerCase() === name.toLowerCase());
        if (existingIdx >= 0) list[existingIdx] = entry;
        else list.push(entry);
        saveCustomThemes(list);
        if (customThemeNameInput) customThemeNameInput.value = '';
        renderCustomThemes();
        showToast(`SAVED THEME: ${name.toUpperCase()}`);
      };
      document.getElementById('btn-save-custom-theme')?.addEventListener('click', saveActiveCustomTheme);
      customThemeNameInput?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); saveActiveCustomTheme(); }
      });

      // Central Variables Panel: auto-discovery across deck, default init, live tweak, reset
      function collectDeckVars() {
        const map = new Map();
        const addRef = (rawName, where) => {
          const name = cleanName(rawName);
          if (!name) return;
          if (!map.has(name)) map.set(name, { name, refs: [] });
          if (where) {
            const list = map.get(name).refs;
            if (!list.includes(where)) list.push(where);
          }
        };
        const scanTokens = (str, where) => {
          if (typeof str !== 'string' || !str.includes('{{')) return;
          const re = /\{\{\s*([\w-]+)\s*\}\}/g;
          let m;
          while ((m = re.exec(str))) addRef(m[1], where);
        };

        Object.keys(deck.vars || {}).forEach(k => addRef(k, 'Deck Default'));
        Object.keys(iRuntime.vars || {}).forEach(k => addRef(k, 'Runtime'));

        (deck.slides || []).forEach((sl, sIdx) => {
          const sTag = `S${sIdx + 1}`;
          (sl.elements || []).forEach(el => {
            const d = el.data || {};
            const loc = `${sTag} · ${el.type}`;
            scanTokens(d.text, loc);
            scanTokens(d.html, loc);
            scanTokens(d.question, loc);
            scanTokens(d.explanation, loc);
            scanTokens(d.title, loc);
            scanTokens(d.frontPrompt, loc);
            scanTokens(d.backAnswer, loc);
            (d.items || []).forEach(it => { scanTokens(String(it.value ?? ''), loc); scanTokens(it.note, loc); });
            (d.rows || []).forEach(r => r.forEach(c => scanTokens(String(c ?? ''), loc)));
            (d.tabs || []).forEach(t => { scanTokens(t.title, loc); scanTokens(t.body, loc); });

            const collectComponentVars = getComponentDefinition(el.type)?.collectVars;
            if (collectComponentVars) {
              try { collectComponentVars(el, { addRef, slide: sl, slideIndex: sIdx, slideTag: sTag }); }
              catch (error) { console.warn(`Variable collection failed for component "${el.type}".`, error); }
            }
            if (el.showIf?.name) addRef(el.showIf.name, `${sTag} · ShowIf`);
            (el.actions || []).forEach(a => {
              if ((a.type === 'setvar' || a.type === 'addvar') && a.name) addRef(a.name, `${sTag} · Action`);
              if (a.if?.name) addRef(a.if.name, `${sTag} · Cond`);
            });
          });
        });

        return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
      }

      function syncVarsPanelLiveValues() {
        document.querySelectorAll('#vars-inspector-list [data-var-live]').forEach(inp => {
          if (document.activeElement === inp) return;
          const vName = inp.dataset.varLive;
          const fallback = (deck.vars && deck.vars[vName] !== undefined) ? deck.vars[vName] : 0;
          inp.value = String(iRuntime.vars[vName] !== undefined ? iRuntime.vars[vName] : fallback);
        });
      }

      function renderVarsPanel() {
        const host = document.getElementById('vars-inspector-list');
        if (!host) return;
        const list = collectDeckVars();
        host.innerHTML = '';
        if (!list.length) {
          host.innerHTML = '<div class="p-2.5 bg-soft border border-subtle rounded text-[10px] text-muted">No variables in this deck yet. Add one above or bind a Slider / Score variable.</div>';
          return;
        }
        list.forEach(entry => {
          const defVal = (deck.vars && deck.vars[entry.name] !== undefined) ? deck.vars[entry.name] : '';
          const liveVal = iRuntime.vars[entry.name] !== undefined ? iRuntime.vars[entry.name] : (defVal !== '' ? defVal : 0);
          const card = document.createElement('div');
          card.className = 'p-2 border border-obsidian rounded-lg bg-cream space-y-1.5';
          const top = document.createElement('div');
          top.className = 'flex items-center justify-between gap-1';
          const pill = document.createElement('button');
          pill.type = 'button';
          pill.className = 'px-1.5 py-0.5 rounded bg-obsidian text-orange font-bold text-[10px] hover:opacity-90 cursor-pointer truncate';
          pill.title = 'Click to copy {{' + entry.name + '}}';
          pill.textContent = `{{${entry.name}}}`;
          pill.addEventListener('click', () => {
            navigator.clipboard?.writeText(`{{${entry.name}}}`).catch(() => {});
            showToast(`COPIED {{${entry.name.toUpperCase()}}}`);
          });
          top.appendChild(pill);
          if (deck.vars && Object.prototype.hasOwnProperty.call(deck.vars, entry.name)) {
            const rm = document.createElement('button');
            rm.type = 'button';
            rm.className = 'text-[10px] font-bold text-[#D92626] hover:underline cursor-pointer';
            rm.textContent = 'DEL';
            rm.addEventListener('click', () => {
              const snap = deepClone(deck);
              delete deck.vars[entry.name];
              recordHistory('Delete Variable Default', snap);
              renderVarsPanel();
            });
            top.appendChild(rm);
          }
          card.appendChild(top);

          const grid = document.createElement('div');
          grid.className = 'grid grid-cols-2 gap-1.5';
          const mkField = (labelText, val, placeholder, attrName, onInput, onCommit) => {
            const lbl = document.createElement('label');
            lbl.className = 'block space-y-0.5';
            lbl.innerHTML = `<span class="text-[9px] text-muted uppercase">${escHtml(labelText)}</span>`;
            const inp = document.createElement('input');
            inp.type = 'text';
            inp.value = String(val ?? '');
            inp.placeholder = placeholder;
            if (attrName) inp.dataset[attrName] = entry.name;
            inp.className = 'w-full bg-soft border border-obsidian rounded px-1.5 py-1 text-[10px] font-bold focus:outline-none focus:border-orange';
            let snap = null;
            inp.addEventListener('focus', () => { snap = deepClone(deck); });
            inp.addEventListener('input', () => onInput(inp.value));
            inp.addEventListener('change', () => { onCommit(inp.value, snap); snap = null; });
            lbl.appendChild(inp);
            return lbl;
          };

          grid.appendChild(mkField('Default', defVal, 'auto', null,
            (v) => {
              if (!deck.vars) deck.vars = {};
              const trimmed = String(v).trim();
              if (trimmed === '') delete deck.vars[entry.name];
              else deck.vars[entry.name] = !isNaN(trimmed) ? Number(trimmed) : trimmed;
            },
            (v, snap) => {
              if (snap) recordHistory(`Var Default: ${entry.name}`, snap);
              const trimmed = String(v).trim();
              if (trimmed !== '') iRuntime.vars[entry.name] = !isNaN(trimmed) ? Number(trimmed) : trimmed;
              syncLiveBindings();
            }
          ));

          grid.appendChild(mkField('Live Value', liveVal, '0', 'varLive',
            (v) => {
              const trimmed = String(v).trim();
              iRuntime.vars[entry.name] = (trimmed !== '' && !isNaN(trimmed)) ? Number(trimmed) : trimmed;
              syncLiveBindings();
            },
            () => {}
          ));

          card.appendChild(grid);
          if (entry.refs.length) {
            const refsEl = document.createElement('div');
            refsEl.className = 'text-[9px] text-muted truncate';
            refsEl.title = entry.refs.join(', ');
            refsEl.textContent = `Used: ${entry.refs.join(', ')}`;
            card.appendChild(refsEl);
          }
          host.appendChild(card);
        });
      }

      document.getElementById('btn-add-deck-var')?.addEventListener('click', () => {
        const nameInp = document.getElementById('new-var-name');
        const valInp = document.getElementById('new-var-val');
        const vName = cleanName(nameInp?.value || '');
        if (!vName) { showToast('ENTER A VALID VARIABLE NAME'); return; }
        const rawV = String(valInp?.value ?? '0').trim();
        const parsedV = (rawV !== '' && !isNaN(rawV)) ? Number(rawV) : rawV;
        const snap = deepClone(deck);
        if (!deck.vars) deck.vars = {};
        deck.vars[vName] = parsedV;
        iRuntime.vars[vName] = parsedV;
        recordHistory(`Add Variable: ${vName}`, snap);
        if (nameInp) nameInp.value = '';
        if (valInp) valInp.value = '';
        syncLiveBindings();
        renderVarsPanel();
        showToast(`ADDED VARIABLE {{${vName}}}`);
      });

      document.getElementById('btn-reset-all-vars')?.addEventListener('click', () => {
        resetInteractionRuntime();
        syncLiveBindings();
        renderArtboard();
        renderVarsPanel();
        showToast('ALL VARIABLES RESET TO DEFAULTS');
      });

      /* ----------------------------------------------------------------------
         14. EDIT / PRESENT MODE, FULL-VIEW, SPEAKER SCRIPT & FILE BACKUP
         ---------------------------------------------------------------------- */
      function applyEditMode(enabled) {
        if (isPlayerOnly) enabled = false;
        if (editingTextId) finishInlineTextEdit();
        if (enabled) {
          try { if (laserActive) setLaser(false); } catch (_) {}
          try { if (wbOpen) setWhiteboard(false); } catch (_) {}
        }
        try { if (connectModeState.active) toggleConnectMode(false); } catch (_) {}
        isEditMode = enabled;
        clearEnterTimers(); hoverId = null;
        if (!enabled) resetInteractionRuntime();
        testingId = null;
        document.body.classList.toggle('edit-mode', enabled);
        document.body.classList.toggle('present-mode', !enabled);
        modeLabel.textContent = enabled ? 'PREVIEW' : 'BACK TO EDIT';
        modeDot.style.backgroundColor = enabled ? 'var(--accent-orange)' : '#16A34A';
        if (!enabled) setSelection([], null);
        renderArtboard();
        updateSlideCounters();
        if (!enabled) fireEnter();
        renderContextBar();
        requestAnimationFrame(fitArtboard);
      }

      document.getElementById('btn-mode-toggle').addEventListener('click', () => applyEditMode(!isEditMode));

      let hudIdle, hudArm;
      function wakeHud() {
        const hud = document.getElementById('fullview-hud');
        hud.classList.add('awake');
        clearTimeout(hudIdle); clearTimeout(hudArm);
        hudArm = setTimeout(() => hud.classList.add('live'), 350);   // the revealing tap must not press a button
        hudIdle = setTimeout(() => { clearTimeout(hudArm); hud.classList.remove('awake', 'live'); }, 2500);
      }
      ['pointermove', 'pointerdown'].forEach(ev => document.getElementById('fullview-hover-zone').addEventListener(ev, wakeHud));

      function enterFullView() {
        if (window.matchMedia('(pointer: coarse)').matches) wakeHud();   // mouse users: hover the top-right corner
        wasEditBeforeFull = isEditMode;
        isFullView = true;
        if (!timerRunning && timerElapsed === 0) toggleTimer();
        document.body.classList.add('full-view');
        speakerDrawer.classList.add('closed');
        closePopovers();
        applyEditMode(false);
        try {
          if (document.documentElement.requestFullscreen) {
            document.documentElement.requestFullscreen().catch(() => {});
          }
        } catch (_) {}
        requestAnimationFrame(fitArtboard);
      }

      function exitFullView() {
        if (!isFullView) return;
        isFullView = false;
        document.body.classList.remove('full-view');
        applyEditMode(wasEditBeforeFull);
        try {
          if (document.fullscreenElement && document.exitFullscreen) {
            document.exitFullscreen().catch(() => {});
          }
        } catch (_) {}
        requestAnimationFrame(fitArtboard);
      }

      document.getElementById('btn-full-view').addEventListener('click', enterFullView);
      document.getElementById('btn-exit-fullview').addEventListener('click', exitFullView);
      __lc.on(document, 'fullscreenchange', () => {
        if (!document.fullscreenElement && isFullView) exitFullView();
      });

      // Speaker Script Drawer
      function toggleScriptDrawer() {
        speakerDrawer.classList.toggle('closed');
      }
      document.getElementById('btn-script-toggle').addEventListener('click', toggleScriptDrawer);
      document.getElementById('btn-close-script').addEventListener('click', toggleScriptDrawer);

      let scriptSnap = null;
      speakerTextarea.addEventListener('focus', () => { scriptSnap = deepClone(deck); });
      speakerTextarea.addEventListener('input', () => {
        const slide = getCurrentSlide();
        if (slide) slide.script = speakerTextarea.value;
        scheduleSave();
      });
      speakerTextarea.addEventListener('change', () => {
        if (scriptSnap) recordHistory('Speaker Script', scriptSnap);
        scriptSnap = null;
      });

      // File Menu: Export / Import / New Blank / Reset Starter
      const fileDropdown = document.getElementById('file-dropdown');
      const timerPopover = document.getElementById('timer-popover');
      const fileImportInput = document.getElementById('file-import-input');

      function closePopovers() {
        fileDropdown.classList.add('hidden');
        timerPopover.classList.add('hidden');
      }

      document.getElementById('btn-file-menu').addEventListener('click', (e) => {
        e.stopPropagation();
        timerPopover.classList.add('hidden');
        fileDropdown.classList.toggle('hidden');
      });

      __lc.on(document, 'click', (e) => {
        if (!fileDropdown.contains(e.target) && !document.getElementById('btn-file-menu').contains(e.target)) {
          fileDropdown.classList.add('hidden');
        }
        if (!timerPopover.contains(e.target) && !document.getElementById('btn-timer').contains(e.target)) {
          timerPopover.classList.add('hidden');
        }
      });

      function customComponentExportWarnings(slidesList) {
        const missing = new Set();
        (slidesList || deck.slides || []).forEach(slide => (slide.elements || []).forEach(el => {
          if (!BUILTIN_COMPONENT_TYPES.has(el.type) && !COMPONENT_REGISTRY.has(el.type)) missing.add(el.type);
        }));
        return Array.from(missing);
      }

      async function exportPlayableHtml(mode, opts = {}) {
        const onlySlideId = typeof opts?.onlySlideId === 'string' && opts.onlySlideId ? opts.onlySlideId : undefined;
        if (editingTextId) finishInlineTextEdit();
        const slidesAll = deck.slides || [];
        const targetIdx = onlySlideId ? slidesAll.findIndex(s => s && String(s.id) === onlySlideId) : -1;
        if (onlySlideId && targetIdx < 0) {
          showToast('EXPORT FAILED: SLIDE NOT FOUND', 5000);
          return;
        }
        const targetSlides = onlySlideId ? [slidesAll[targetIdx]] : slidesAll;
        const missingTypes = customComponentExportWarnings(targetSlides);
        if (missingTypes.length) showToast(`CUSTOM COMPONENTS NOT AVAILABLE: ${missingTypes.join(', ')}`, 6500);
        try {
          const usedTypes = new Set();
          targetSlides.forEach(slide => (slide.elements || []).forEach(el => usedTypes.add(el.type)));
          const payload = serializeDeckModel();
          const usedDeclarative = [];
          const records = window.KineticComponentManager?.getDeclarativeRecords?.() || [];
          const addedDeclTypes = new Set();
          records.forEach(rec => {
            if (rec && usedTypes.has(rec.type)) {
              const check = declarativeHelpers?.validateDeclarativeRecord?.(rec);
              if (check?.ok && !addedDeclTypes.has(check.value.type)) {
                addedDeclTypes.add(check.value.type);
                usedDeclarative.push(check.value);
              }
            }
          });
          if (typeof deps.componentExportHelpers?.resolveDeclarativeRecordForExport === 'function') {
            usedTypes.forEach(t => {
              if (BUILTIN_COMPONENT_TYPES.has(t) || addedDeclTypes.has(t)) return;
              const resolved = deps.componentExportHelpers.resolveDeclarativeRecordForExport({
                type: t,
                records,
                getVisualModel: (typeKey) => window.KineticComponentManager?.getVisualModel?.(typeKey),
              });
              if (resolved.status === 'found' && !addedDeclTypes.has(resolved.record.type)) {
                addedDeclTypes.add(resolved.record.type);
                usedDeclarative.push(resolved.record);
              }
            });
          }
          payload.declarativeComponents = usedDeclarative;
          const exportMode = mode === 'edit' ? 'edit' : mode === 'present' ? 'present' : 'play';
          const out = await deps.buildStandaloneHtml({
            mode: exportMode,
            deckTitle: deck.title || 'Interactive Presentation',
            payload,
            customComponentSources: [],
            ...(onlySlideId ? { onlySlideId } : {}),
          });
          const link = document.createElement('a');
          link.href = URL.createObjectURL(new Blob([out.html], { type: 'text/html;charset=utf-8' }));
          link.download = out.filename;
          document.body.appendChild(link);
          link.click();
          link.remove();
          setTimeout(() => URL.revokeObjectURL(link.href), 1500);
          fileDropdown.classList.add('hidden');
          if (!onlySlideId && exportMode !== 'present') markBackupDone();
          showToast(
            onlySlideId
              ? `EXPORTED SLIDE ${targetIdx + 1} AS HTML`
              : (exportMode === 'edit' ? 'EXPORTED EDITABLE HTML' : 'EXPORTED HTML'),
          );
        } catch (err) {
          console.error(err);
          showToast('EXPORT FAILED: ' + (err?.message || 'Unable to generate HTML'), 5000);
        }
      }

      document.getElementById('file-export-html').addEventListener('click', () => exportPlayableHtml());
      document.getElementById('file-export-slide-html')?.addEventListener('click', () => {
        const cur = getCurrentSlide();
        if (!cur) { showToast('NO SLIDE TO EXPORT', 4000); return; }
        exportPlayableHtml('play', { onlySlideId: cur.id });
      });
      document.getElementById('file-export-edit-html').addEventListener('click', () => exportPlayableHtml('edit'));

      document.getElementById('file-export').addEventListener('click', () => {
        const blob = new Blob([JSON.stringify(serializeDeckModel(), null, 2)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        const slug = (deck.title || 'kinetic-deck').toLowerCase().replace(/[^a-z0-9]+/g, '-');
        a.download = `${slug || 'kinetic-deck'}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        fileDropdown.classList.add('hidden');
        markBackupDone();
        showToast('DECK EXPORTED (.JSON)');
      });

      document.getElementById('file-import').addEventListener('click', () => {
        fileDropdown.classList.add('hidden');
        fileImportInput.click();
      });

      fileImportInput.addEventListener('change', () => {
        const file = fileImportInput.files && fileImportInput.files[0];
        if (!file) return;
        if (file.size > IMPORT_LIMITS.bytes) { showToast('FILE TOO LARGE TO IMPORT (40 MB LIMIT). IMPORT CANCELLED', 4500); fileImportInput.value = ''; return; }
        const reader = new FileReader();
        reader.onerror = () => showToast('COULD NOT READ THAT FILE');
        reader.onload = () => {
          let parsed;
          try {
            parsed = JSON.parse(String(reader.result));
          } catch (_) {
            showToast('NOT VALID JSON. IMPORT CANCELLED');
            return;
          }
          const report = {};
          let fixed;
          try {
            fixed = normalizeDeck(parsed, report);
          } catch (err) {
            console.warn('Deck validation failed; import was cancelled:', err);
            showToast('DECK FILE COULD NOT BE VALIDATED. IMPORT CANCELLED', 4500);
            return;
          }
          if (!fixed) {
            showToast('NOT A DECK FILE (NO SLIDES). IMPORT CANCELLED');
            return;
          }
          const snap = deepClone(deck);
          let recorded = false;
          try {
            deck = fixed;
            setSelection([], null);
            resetInteractionRuntime();
            applyThemeToDOM();
            recordHistory('Import Deck', snap);
            recorded = true;
            renderAll();
            fitArtboard();
            showToast((report.dropped || report.truncatedSlides)
              ? `DECK IMPORTED. ${report.dropped} ELEMENT(S) SKIPPED (UNSUPPORTED OR OVER ${IMPORT_LIMITS.elementsPerSlide}/SLIDE)` + (report.truncatedSlides ? `, ${report.truncatedSlides} SLIDE(S) OVER ${IMPORT_LIMITS.slides}` : '')
              : 'DECK IMPORTED', (report.dropped || report.truncatedSlides) ? 6000 : 1450);
          } catch (err) {
            console.error('Import failed, restoring previous deck:', err);
            deck = snap;
            if (recorded) { undoStack.pop(); updateHistoryUI(); }
            applyThemeToDOM();
            renderAll();
            showToast('IMPORT FAILED. PREVIOUS DECK KEPT', 4500);
          }
        };
        reader.readAsText(file);
        fileImportInput.value = '';
      });

      document.getElementById('file-new-blank').addEventListener('click', () => {
        fileDropdown.classList.add('hidden');
        openConfirm('Create New Blank Deck?', 'Your current deck can still be restored with Undo (Ctrl+Z).', () => {
          const snap = deepClone(deck);
          const firstId = uid('s');
          deck = {
            v: 2,
            title: 'Untitled Interactive Deck',
            currentSlideId: firstId,
            theme: deepClone(deck.theme),
            slides: [{ id: firstId, title: 'Slide 01', bg: '', script: '', elements: [] }]
          };
          setSelection([], null);
          resetInteractionRuntime();
          recordHistory('New Blank Deck', snap);
          renderAll();
          fitArtboard();
          showToast('NEW BLANK DECK');
        });
      });

      document.getElementById('file-reset-demo').addEventListener('click', () => {
        fileDropdown.classList.add('hidden');
        openConfirm('Reset to Starter Deck?', `This loads the ${createStarterDeck().slides.length}-slide showcase deck and resets theme tokens.`, () => {
          const snap = deepClone(deck);
          deck = createStarterDeck();
          setSelection([], null);
          resetInteractionRuntime();
          applyThemeToDOM();
          recordHistory('Reset Starter Deck', snap);
          renderAll();
          fitArtboard();
          showToast('STARTER DECK RESTORED');
        });
      });

      /* ----------------------------------------------------------------------
         14b. PRINT / SAVE AS PDF (one slide per page, current widget state)
         ---------------------------------------------------------------------- */
      function buildPrintRoot() {
        let root = document.getElementById('print-root');
        if (!root) {
          root = document.createElement('div');
          root.id = 'print-root';
          document.body.appendChild(root);
        }
        root.innerHTML = '';
        const prevEdit = isEditMode, prevStep = iRuntime.step;
        isEditMode = false;          // print the audience view: {{vars}} resolved, hidden elements skipped
        iRuntime.step = 9999;        // ...with every reveal step visible
        seedRuntimeVars();
        try {
        deck.slides.forEach(slide => {
          renderSlideOverride = slide;
          const page = document.createElement('div');
          page.className = 'print-slide';
          applyPresentationThemeLayers(page, deck.theme, {
            scopeId: 'pr-' + String(slide.id || 's').replace(/[^a-zA-Z0-9_-]/g, ''),
            includeLayoutGrid: false,
            allowMotion: false,
            slideBgOverride: slide.bg || '',
          });
          [...slide.elements].sort((a, b) => (a.z || 0) - (b.z || 0)).forEach(el => {
            if (!isShownNow(el)) return;
            const node = document.createElement('div');
            node.className = 'el-node';
            applyElementBoxStyle(node, el, slide);
            const content = document.createElement('div');
            content.className = 'el-content w-full h-full';
            buildElementContent(el, content);
            node.appendChild(content);
            page.appendChild(node);
          });
          root.appendChild(page);
        });
        } finally {
          renderSlideOverride = null;
          isEditMode = prevEdit;
          iRuntime.step = prevStep;
        }
      }

      function clearPrintRoot() {
        const root = document.getElementById('print-root');
        if (root) root.innerHTML = '';
      }

      __lc.on(window, 'beforeprint', () => { const r = document.getElementById('print-root'); if (!r || !r.firstChild) buildPrintRoot(); });
      __lc.on(window, 'afterprint', clearPrintRoot);

      document.getElementById('file-print').addEventListener('click', () => {
        fileDropdown.classList.add('hidden');
        buildPrintRoot();
        window.print();
      });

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
          laserRaf = requestAnimationFrame(renderLaserFrame);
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
        if (!laserRaf) laserRaf = requestAnimationFrame(renderLaserFrame);
      }

      __lc.on(window, 'pointermove', (e) => {
        if (!laserActive) return;
        laserCursor = { x: e.clientX, y: e.clientY, visible: true };
        if (laserMode === 'point' && !laserCurrent) {
          laserTailPts.push({ x: e.clientX, y: e.clientY, t: performance.now() });
          if (laserTailPts.length > 24) laserTailPts.shift();
        }
        if (!laserRaf) laserRaf = requestAnimationFrame(renderLaserFrame);
      });
      __lc.on(window, 'pointerdown', (e) => {
        if (!laserActive || laserMode !== 'point') return;
        if (e.target.closest('#laser-hud')) return;
        laserPulses.push({ x: e.clientX, y: e.clientY, t: performance.now(), color: laserColor });
        if (!laserRaf) laserRaf = requestAnimationFrame(renderLaserFrame);
      });
      laserCanvas.addEventListener('pointerdown', (e) => {
        if (!laserActive || laserMode !== 'draw') return;
        e.preventDefault();
        try { laserCanvas.setPointerCapture(e.pointerId); } catch (_) {}
        laserCurrent = { color: laserColor, pts: [{ x: e.clientX, y: e.clientY, t: performance.now() }] };
        laserStrokes.push(laserCurrent);
        if (!laserRaf) laserRaf = requestAnimationFrame(renderLaserFrame);
      });
      laserCanvas.addEventListener('pointermove', (e) => {
        if (!laserCurrent) return;
        laserCurrent.pts.push({ x: e.clientX, y: e.clientY, t: performance.now() });
        if (!laserRaf) laserRaf = requestAnimationFrame(renderLaserFrame);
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

      /* ----------------------------------------------------------------------
         16. GLOBAL KEYBOARD SHORTCUTS & STUDIO BOOTSTRAP
         ---------------------------------------------------------------------- */
      __lc.on(document, 'keydown', (e) => {
        if (isStudioModalOpen()) return;
        const active = document.activeElement;
        const tag = active?.tagName;
        const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || active?.isContentEditable;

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

        // Undo / Redo / Duplicate / Copy / Cut / Paste / Select All
        if ((e.ctrlKey || e.metaKey) && !e.altKey && !isTyping) {
          const k = e.key.toLowerCase();
          if (k === 'z' && !e.shiftKey) { e.preventDefault(); performUndo(); return; }
          if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); performRedo(); return; }
          if (k === 'd' && isEditMode && selectedIds.size) { e.preventDefault(); duplicateSelectedElement(); return; }
          if (k === 'g' && isEditMode && !e.shiftKey && selectedIds.size >= 2) { e.preventDefault(); groupSelectedElements(); return; }
          if (k === 'g' && isEditMode && e.shiftKey && selectedIds.size) { e.preventDefault(); ungroupSelectedElements(); return; }
          if (k === 'c' && isEditMode && selectedIds.size) { e.preventDefault(); copySelectedElements(); return; }
          if (k === 'x' && isEditMode && selectedIds.size) {
            e.preventDefault();
            if (copySelectedElements()) deleteSelectedElement();
            return;
          }
          if (k === 'a' && isEditMode) {
            e.preventDefault();
            const slide = getCurrentSlide();
            if (slide) {
              setSelection(slide.elements.map(x => x.id));
              renderArtboard(); renderContextBar(); renderLayers();
            }
            return;
          }
          if (k === 'v' && isEditMode && elementClipboard.length) {
            // Let native paste event handle clipboard images if present; otherwise paste elements on keydown
            __lc.setTimeout(() => {
              if (!window.__kineticImagePasted) pasteClipboardElements();
              window.__kineticImagePasted = false;
            }, 0);
            return;
          }
        }

        if (e.key === 'Escape') {
          if (!confirmModal.classList.contains('hidden')) { confirmModal.classList.add('hidden'); return; }
          if (connectModeState.active) { toggleConnectMode(false); return; }
          if (laserActive) { setLaser(false); return; }
          if (editingTextId) { finishInlineTextEdit(); return; }
          if (isFullView) { exitFullView(); return; }
          closePopovers();
          if (selectedIds.size) deselectElement();
          return;
        }

        if (isTyping || e.ctrlKey || e.metaKey || e.altKey) return;

        // Delete selected element(s)
        if ((e.key === 'Delete' || e.key === 'Backspace') && isEditMode && selectedIds.size) {
          e.preventDefault();
          deleteSelectedElement();
          return;
        }

        // Fine pixel nudging when element(s) are selected in Edit Mode
        if (isEditMode && selectedIds.size && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
          const movable = getSelectedElements().filter(item => !item.locked);
          if (movable.length) {
            e.preventDefault();
            const step = e.shiftKey ? 10 : 1;
            const snap = deepClone(deck);
            movable.forEach(el => {
              if (e.key === 'ArrowLeft') { el.x -= step; shiftArrowPts(el, -step, 0); }
              if (e.key === 'ArrowRight') { el.x += step; shiftArrowPts(el, step, 0); }
              if (e.key === 'ArrowUp') { el.y -= step; shiftArrowPts(el, 0, -step); }
              if (e.key === 'ArrowDown') { el.y += step; shiftArrowPts(el, 0, step); }
            });
            updateAnchoredConnectors(getCurrentSlide());
            recordHistory('Nudge Element', snap);
            renderArtboard();
            return;
          }
        }

        const presenting = !isEditMode || isFullView;
        if (e.key === 'ArrowRight' || (presenting && (e.key === 'PageDown' || (e.key === ' ' && !e.shiftKey)))) {
          e.preventDefault();
          stepForward();
        } else if (e.key === 'ArrowLeft' || (presenting && (e.key === 'PageUp' || (e.key === ' ' && e.shiftKey)))) {
          e.preventDefault();
          stepBack();
        } else if (e.key === 'Home') {
          e.preventDefault();
          goToSlideIndex(0);
        } else if (e.key === 'End') {
          e.preventDefault();
          goToSlideIndex(deck.slides.length - 1);
        } else if (e.key.toLowerCase() === 'e' && !isPlayerOnly) {
          e.preventDefault();
          applyEditMode(!isEditMode);
        } else if (e.key.toLowerCase() === 'f') {
          e.preventDefault();
          isFullView ? exitFullView() : enterFullView();
        } else if (e.key.toLowerCase() === 's' && !isFullView) {
          e.preventDefault();
          toggleScriptDrawer();
        } else if (presenting && e.key.toLowerCase() === 'l') {
          e.preventDefault();
          setLaser(!laserActive);
        } else if (presenting && e.key.toLowerCase() === 'd') {
          e.preventDefault();
          setWhiteboard(true);
        } else if (e.key.toLowerCase() === 't') {
          e.preventDefault();
          toggleTimer();
        } else if (presenting && (e.key.toLowerCase() === 'b' || e.key === '.')) {
          e.preventDefault();
          setBlackout('#000');
        } else if (presenting && (e.key.toLowerCase() === 'w' || e.key === ',')) {
          e.preventDefault();
          setBlackout('#fff');
        } else if (e.key.toLowerCase() === 'v') {
          const slide = getCurrentSlide();
          const tabbed = slide?.elements.filter(x => x.type === 'tabbed-view') || [];
          if (tabbed.length) {
            tabbed.forEach(tb => {
              const rt = ensureRuntime(tb);
              const len = (tb.data.tabs || []).length || 1;
              rt.tabIdx = ((rt.tabIdx || 0) + 1) % len;
            });
            renderArtboard();
          }
        }
      });

      // Direct upload, paste, or drag-and-drop an image/diagram file onto the canvas
      const isImageFile = (file) => !!(file && (file.type.startsWith('image/') || /\.svg$/i.test(file.name || '')));
      async function insertUploadedImageFile(file, asHotspot = false) {
        if (!isImageFile(file)) {
          showToast('SELECT AN IMAGE OR SVG DIAGRAM');
          return;
        }
        try {
          const src = await compressImageFile(file);
          const baseName = (file.name || '').replace(/\.[^.]+$/, '') || 'Uploaded Diagram';
          if (asHotspot) {
            addElementToCurrentSlide({
              type: 'hotspot-reveal',
              x: 300, y: 150, w: 680, h: 420, rot: 0, locked: false,
              style: { bg: '#FBF7F0', color: '#121212', border: '#121212', borderWidth: 1.5, radius: 12, opacity: 1, shadow: true, fontFamily: 'Space Grotesk', fontSize: 14, fontWeight: 600, italic: false, underline: false, textAlign: 'left', lineHeight: 1.35, padding: 14 },
              data: {
                title: baseName,
                imageUrl: src,
                hint: 'Click TRY / INTERACT on this block to drag pins directly onto parts of your diagram.',
                pins: [
                  { x: 30, y: 50, title: '01 // Key Part', body: 'Edit this label or drag Pin #1 onto the diagram.' },
                  { x: 68, y: 50, title: '02 // Detail', body: 'Click + PIN in Content panel to add more callouts.' }
                ]
              }
            }, 'Upload Diagram');
            openRightBlockInspector();
            showToast('DIAGRAM READY — TRY INTERACT TO DRAG PINS');
          } else {
            addElementToCurrentSlide({
              type: 'media-block',
              x: 360, y: 180, w: 560, h: 360, rot: 0, locked: false,
              style: { bg: '#FBF7F0', color: '#121212', border: '#121212', borderWidth: 1.5, radius: 12, opacity: 1, shadow: true, fontFamily: 'Space Grotesk', fontSize: 13, fontWeight: 600, padding: 10 },
              data: { mediaType: 'image', src, embedUrl: '', fit: 'contain', caption: '', alt: baseName }
            }, 'Upload Image');
            showToast('IMAGE ADDED TO SLIDE');
          }
        } catch (_) {
          showToast('COULD NOT INSERT IMAGE');
        }
      }

      const globalImgInput = document.getElementById('global-img-upload');
      let uploadAsHotspot = false;
      document.getElementById('btn-upload-media')?.addEventListener('click', () => {
        uploadAsHotspot = false;
        globalImgInput?.click();
      });
      document.getElementById('btn-upload-hotspot')?.addEventListener('click', () => {
        uploadAsHotspot = true;
        globalImgInput?.click();
      });
      globalImgInput?.addEventListener('change', async () => {
        const file = globalImgInput.files && globalImgInput.files[0];
        if (file) await insertUploadedImageFile(file, uploadAsHotspot);
        globalImgInput.value = '';
      });

      function insertDroppedOrPastedImage(file) {
        return insertUploadedImageFile(file, false);
      }

      __lc.on(document, 'paste', (e) => {
        if (!isEditMode || isFullView) return;
        const active = document.activeElement;
        if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.isContentEditable)) return;
        const items = e.clipboardData?.items;
        if (!items) return;
        for (const item of items) {
          if (item.type.startsWith('image/')) {
            e.preventDefault();
            window.__kineticImagePasted = true;
            setTimeout(() => { window.__kineticImagePasted = false; }, 60);
            insertDroppedOrPastedImage(item.getAsFile());
            break;
          }
        }
      });

      artboardWrapper.addEventListener('dragover', (e) => {
        if (!isEditMode || isFullView) return;
        if (e.dataTransfer?.types && Array.from(e.dataTransfer.types).includes('Files')) {
          e.preventDefault();
        }
      });
      artboardWrapper.addEventListener('drop', (e) => {
        if (!isEditMode || isFullView) return;
        const file = e.dataTransfer?.files && e.dataTransfer.files[0];
        if (file && file.type.startsWith('image/')) {
          e.preventDefault();
          insertDroppedOrPastedImage(file);
        }
      });

      async function initStudio() {
        if (isPlayerOnly) {
          try {
            const fixed = normalizeDeck(JSON.parse(embeddedDeckEl.textContent));
            if (fixed) deck = fixed;
          } catch (err) {
            console.warn('Could not read embedded presentation:', err);
          }
          document.body.classList.add('player-only');
          if (embeddedDeckEl?.dataset.singleSlide === '1') {
            document.body.classList.add('single-slide');
          }
          deckTitleInput.readOnly = true;
          speakerTextarea.readOnly = true;
          document.title = embeddedDeckEl?.dataset.singleSlide === '1'
            ? (document.title || `${deck.title || 'Interactive Presentation'} — Kinetic Player`)
            : `${deck.title || 'Interactive Presentation'} — Kinetic Player`;
        } else {
          try {
            let saved = null;
            try { saved = await idbGet(SAVE_KEY); } catch (_) {}
            let lsSaved = null;
            try { lsSaved = localStorage.getItem(SAVE_KEY); } catch (_) {}
            const stampOf = (str) => { try { return Number(JSON.parse(str).savedAt) || 0; } catch (_) { return 0; } };
            if (lsSaved && (!saved || stampOf(lsSaved) > stampOf(saved))) {
              saved = lsSaved;   // localStorage holds the newer copy (e.g. an IndexedDB write failed later)
              try { await idbSet(SAVE_KEY, saved); storageBackend = 'IndexedDB'; } catch (_) {}
            } else if (saved) {
              storageBackend = 'IndexedDB';
            }
            if (!saved && seedEl) saved = seedEl.textContent;
            if (saved) {
              let fixed = null;
              try { fixed = normalizeDeck(JSON.parse(saved)); } catch (_) {}
              if (fixed) {
                deck = fixed;
              } else {
                // Keep the unreadable copy so it is not silently overwritten by the next autosave.
                try { localStorage.setItem(SAVE_KEY + ':unreadable-copy', saved); } catch (_) {}
                __lc.setTimeout(() => showToast('SAVED DECK COULD NOT BE READ. STARTER DECK LOADED', 6000), 400);
              }
            }
          } catch (err) {
            console.warn('Could not load saved studio deck:', err);
          }
          try { await loadDeckLibrary(); } catch (_) {}
        }

        const hashIdx = parseInt(location.hash.replace('#', ''), 10);
        if (hashIdx >= 1 && hashIdx <= deck.slides.length) {
          deck.currentSlideId = deck.slides[hashIdx - 1].id;
        }

        invalidateFilmstripThumbs();
        applyThemeToDOM();
        applyEditMode(!isPlayerOnly);
        try { renderAll(); } catch (err) {
          console.error('Render failed:', err);
          try { localStorage.setItem(SAVE_KEY + ':unreadable-copy', serializeDeck()); } catch (_) {}
          try { deck = createStarterDeck(); invalidateFilmstripThumbs(); applyThemeToDOM(); renderAll(); } catch (_) {}
          __lc.setTimeout(() => showToast('DECK FAILED TO RENDER. BACKUP KEPT, FALLBACK LOADED', 6000), 400);
        }
        updateHistoryUI();
        fitArtboard();
        refreshSaveStatus();

        // Narrow screens: start with the drawer closed, and keep side panels below the toolbar
        if (window.innerWidth <= 960 && !railDrawer.classList.contains('hidden')) btnCollapseRail.click();
        syncDrawerBackdrop();
        const placePanels = () => {
          const b = document.getElementById('ctx-toolbar').getBoundingClientRect().bottom;
          if (b > 0) document.documentElement.style.setProperty('--studio-top', b + 'px');
          syncDrawerBackdrop();
          fitArtboard();
        };
        if (window.ResizeObserver) {
          const ro = __lc.observe(new ResizeObserver(placePanels));
          ['app-header', 'ctx-toolbar'].forEach(id => ro.observe(document.getElementById(id)));
        }
      }

      /* ===== v11 usability layer (points 6–13) ===== */

      /* menu */
      let menuEl = null;
      const closeMenu = () => { menuEl?.remove(); menuEl = null; };
      function openMenu(x, y, items) {
        closeMenu();
        menuEl = document.createElement('div'); menuEl.id = 'studio-menu';
        items.forEach(([label, fn, off]) => {
          const b = document.createElement('button');
          b.textContent = label; b.disabled = !!off;
          b.onclick = () => { closeMenu(); fn(); };
          menuEl.appendChild(b);
        });
        document.body.appendChild(menuEl);
        menuEl.style.left = Math.max(8, Math.min(x, innerWidth - menuEl.offsetWidth - 8)) + 'px';
        menuEl.style.top = Math.max(8, Math.min(y, innerHeight - menuEl.offsetHeight - 8)) + 'px';
      }
      __lc.on(window, 'pointerdown', e => { if (menuEl && !menuEl.contains(e.target)) closeMenu(); }, true);
      __lc.on(window, 'keydown', e => { if (e.key === 'Escape') closeMenu(); }, true);

      function reorder(mode) {
        const slide = getCurrentSlide(), snap = deepClone(deck);
        const list = [...slide.elements].sort((a, b) => (a.z || 0) - (b.z || 0));
        const sel = list.filter(e => selectedIds.has(e.id)), rest = list.filter(e => !selectedIds.has(e.id));
        const at = list.indexOf(sel[0]);
        const pos = { front: rest.length, back: 0, up: Math.min(rest.length, at + 1), down: Math.max(0, at - 1) }[mode];
        rest.splice(pos, 0, ...sel);
        rest.forEach((e, i) => e.z = i + 1);
        recordHistory('Layer Order', snap); renderAll();
      }
      artboardWrapper.addEventListener('contextmenu', e => {
        if (!isEditMode || editingTextId) return;
        e.preventDefault();
        const hit = document.elementsFromPoint(e.clientX, e.clientY).map(n => n.closest?.('[data-el-id]')).find(Boolean);
        const id = hit?.dataset.elId;
        if (id && !selectedIds.has(id)) { setSelection([id], id); renderAll(); }
        if (!id && !e.target.closest('#selection-overlay')) { finishInlineTextEdit(); setSelection([], null); renderAll(); }
        const list = getSelectedElements(), none = !list.length, locked = list.every(x => x.locked);
        openMenu(e.clientX, e.clientY, [
          ['Copy', copySelectedElements, none], ['Paste', pasteClipboardElements, !elementClipboard.length],
          ['Duplicate', duplicateSelectedElement, none],
          ['Bring to front', () => reorder('front'), none], ['Bring forward', () => reorder('up'), none],
          ['Send backward', () => reorder('down'), none], ['Send to back', () => reorder('back'), none],
          [!none && locked ? 'Unlock' : 'Lock', () => mutateLock(!locked), none],
          ['Settings', openRightBlockInspector, none],
          ['Save as Block', () => handlePillAction('save-block'), none],
          ['Delete', deleteSelectedElement, none || locked]]);
      });
      function mutateLock(v) {
        const snap = deepClone(deck);
        getSelectedElements().forEach(x => x.locked = v);
        recordHistory(v ? 'Lock Element' : 'Unlock Element', snap); renderAll();
      }

      /* 6: empty-space placement */
      const origAdd = addElementToCurrentSlide;
      addElementToCurrentSlide = function (el, label) {
        const centred = Math.abs(el.x + el.w / 2 - STAGE_W / 2) <= 40 && Math.abs(el.y + el.h / 2 - STAGE_H / 2) <= 40;
        const others = (getCurrentSlide()?.elements || []).filter(o => o.w * o.h < STAGE_W * STAGE_H * .8);
        if (centred && others.length && el.type !== 'arrow') {
          let best = null;
          const w = Math.round(el.w), h = Math.round(el.h);
          for (let y = 24; y <= STAGE_H - h - 24; y += 16) for (let x = 24; x <= STAGE_W - w - 24; x += 16) {
            const over = others.reduce((s, o) => s + Math.max(0, Math.min(x + w + 12, o.x + o.w) - Math.max(x - 12, o.x)) * Math.max(0, Math.min(y + h + 12, o.y + o.h) - Math.max(y - 12, o.y)), 0);
            const d = Math.hypot(x + w / 2 - STAGE_W / 2, y + h / 2 - STAGE_H / 2);
            const c = { x, y, w, h, over, d };
            if (!best || (over === 0 && (best.over > 0 || d < best.d)) || (best.over > 0 && over < best.over)) best = c;
          }
          if (best) {
            if (best.over === 0) Object.assign(el, { x: best.x, y: best.y });
            else {
              showToast('No empty space left. Placed at center — drag to adjust.');
            }
          }
        }
        origAdd(el, label);
      };

      /* Zoom controls; fitArtboard itself is implemented in the core viewport lifecycle. */
      const zc = document.createElement('div'); zc.id = 'zoom-ctl';
      zc.innerHTML = '<button title="Zoom out">−</button><button title="Fit to window (Ctrl+0)">Fit</button><button title="Zoom in">+</button>';
      const setZoom = z => { zoom = Math.min(4, Math.max(.5, z)); fitArtboard(); };
      zc.children[0].onclick = () => setZoom(zoom / 1.25);
      zc.children[1].onclick = () => setZoom(1);
      zc.children[2].onclick = () => setZoom(zoom * 1.25);
      artboardWrapper.parentElement.style.position = 'relative';
      artboardWrapper.parentElement.appendChild(zc);
      artboardWrapper.addEventListener('wheel', e => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); setZoom(zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1)); } }, { passive: false });
      __lc.on(window, 'keydown', e => {
        if (isStudioModalOpen()) return;
        if (!(e.ctrlKey || e.metaKey) || !['0', '=', '+', '-'].includes(e.key)) return;
        const ae = document.activeElement;   // leave browser zoom alone in Present and while typing
        if (!isEditMode || (ae && (/^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName) || ae.isContentEditable))) return;
        e.preventDefault(); setZoom(e.key === '0' ? 1 : e.key === '-' ? zoom / 1.25 : zoom * 1.25);
      });

      /* 11: real thumbnails */
      function thumbOf(slide) {
        const t = document.createElement('div'); t.className = 'thumb'; t.inert = true;
        applyPresentationThemeLayers(t, deck.theme, {
          scopeId: 'th-' + String(slide.id || 's').replace(/[^a-zA-Z0-9_-]/g, ''),
          includeLayoutGrid: false,
          allowMotion: false,
          slideBgOverride: slide.bg || '',
        });
        t.dataset.fx = themeFx(deck.theme);
        t.dataset.themeId = deck.theme.id || '';
        const prevOverride = renderSlideOverride; renderSlideOverride = slide;   // connectors resolve on their own slide
        try { [...slide.elements].sort((a, b) => (a.z || 0) - (b.z || 0)).forEach(src => {
          const el = deepClone(src); el.id = 'thumb-' + el.id;
          const n = document.createElement('div'), c = document.createElement('div');
          applyElementBoxStyle(n, el, slide); c.style.cssText = 'width:100%;height:100%;position:relative;z-index:1';
          try { buildElementContent(el, c); } catch (_) { c.style.background = '#8883'; }
          n.style.zIndex = String((el.z || 0) + 1);
          n.appendChild(c); t.appendChild(n);
        }); } finally { renderSlideOverride = prevOverride; }
        return t;
      }
      /* 12: more templates, with previews. Boxes are [x, y, w, h, kind or text, size] */
      const T = (x, y, w, h, text, size = 28) => [x, y, w, h, text, size];
      const NEW = {
        'big-number': ['Big number', [T(80, 160, 1120, 260, '87%', 220), T(80, 450, 900, 90, 'What this number means', 36)]],
        quote: ['Quote', [[80, 160, 12, 340, 'bar'], T(130, 180, 1020, 250, '“Add a quote worth remembering.”', 60), T(130, 450, 600, 50, 'Name, role')]],
        agenda: ['Agenda', [T(80, 60, 800, 90, 'Agenda', 64), T(80, 200, 1100, 70, '1. First topic', 40), T(80, 300, 1100, 70, '2. Second topic', 40), T(80, 400, 1100, 70, '3. Third topic', 40)]],
        'two-col': ['Two columns', [T(80, 60, 1120, 90, 'Two sides of the idea', 56), T(80, 200, 540, 400, 'Left column'), T(660, 200, 540, 400, 'Right column')]],
        timeline: ['Timeline', [T(80, 60, 1120, 90, 'Timeline', 56), [80, 356, 1120, 8, 'bar'], T(80, 390, 300, 90, 'Start'), T(490, 390, 300, 90, 'Middle'), T(900, 390, 300, 90, 'Next')]],
        closing: ['Closing', [T(80, 230, 1120, 140, 'Thank you', 110), [80, 400, 120, 12, 'bar'], T(80, 440, 800, 60, 'Questions and contact details', 32)]]
      };
      const R = (x, y, w, h) => [x, y, w, h, 'card'], B = (x, y, w, h) => [x, y, w, h, 'bar'];
      const OLD = {
        blank: [], cover: [B(72, 210, 100, 14), B(72, 260, 900, 110), B(72, 430, 640, 30)],
        'split-quiz': [B(56, 46, 640, 40), R(56, 130, 500, 520), R(580, 130, 644, 520)],
        'split-hotspot': [B(56, 46, 640, 40), R(56, 130, 760, 520), R(840, 130, 384, 520)],
        compare: [B(56, 46, 640, 40), R(56, 130, 1168, 520)],
        grid3: [B(56, 46, 640, 40), R(56, 180, 370, 420), R(455, 180, 370, 420), R(854, 180, 370, 420)]
      };
      const preview = boxes => `<svg class="tpl-pv" viewBox="0 0 1280 720">${boxes.map(([x, y, w, h, k, s]) =>
        k === 'card' ? `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="var(--theme-surface-soft, var(--surface-soft))" stroke="var(--theme-ink, var(--ink-black))" stroke-width="6"/>`
        : k === 'bar' ? `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="var(--theme-accent, var(--accent-orange))"/>`
        : `<text x="${x}" y="${y + s}" font-size="${s}" font-weight="700" fill="var(--theme-ink, var(--ink-black))">${escHtml(k)}</text>`).join('')}</svg>`;
      const tplButtons = [...document.querySelectorAll('.add-slide-tpl')];
      tplButtons.forEach(b => { b.querySelector('svg.tpl-pv')?.remove(); b.insertAdjacentHTML('afterbegin', preview(OLD[b.dataset.tpl] || [])); });
      const tplHost = tplButtons[0]?.parentElement;
      tplHost?.querySelectorAll('[data-new]').forEach(n => n.remove());
      Object.entries(NEW).forEach(([key, [name, boxes]]) => {
        const b = document.createElement('button');
        b.dataset.new = key; b.className = 'w-full brutal-btn bg-cream p-3 rounded-lg text-left';
        b.innerHTML = preview(boxes) + `<div class="font-bold">${name}</div>`;
        b.onclick = () => {
          const snap = deepClone(deck), id = uid('s');
          const elements = boxes.map(([x, y, w, h, k, s], i) => k === 'bar'
            ? { id: uid('el'), type: 'divider', x, y, w, h, rot: 0, z: i + 1, locked: false, style: { bg: '#FF5500', opacity: 1 }, data: defaultBlockData('divider') }
            : { id: uid('el'), type: 'text', x, y, w, h, rot: 0, z: i + 1, locked: false, style: { bg: '', color: '#121212', borderWidth: 0, opacity: 1, fontFamily: 'Space Grotesk', fontSize: s, fontWeight: s > 40 ? 700 : 500, textAlign: 'left', lineHeight: 1.2, padding: 4 }, data: { text: k } });
          deck.slides.splice(getSlideIndex() + 1, 0, { id, title: name, bg: '', script: '', elements });
          recordHistory('Add ' + name, snap); goToSlideById(id); renderAll();
        };
        tplHost?.appendChild(b);
      });

      /* 13: sentence case for interface text */
      const ACR = /\b(html|pdf|csv|json|svg|url|ui|id|3d|2d|ai|qr|png|bg|wcag|rgb|hsl|css)\b/gi;
      function calm(root) {
        const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (let n = root.nodeType === 3 ? root : w.nextNode(); n; n = w.nextNode()) {
          const t = n.nodeValue;
          if (!/[A-Z]{3}/.test(t) || /[a-z]/.test(t) || /#[0-9A-F]{3,8}\b/i.test(t) || n.parentElement?.closest('#artboard,#print-root,#kds-visual-builder-modal,#kds-theme-studio-modal,#component-export-modal,.thumb,textarea,script,style,code,pre')) continue;
          const next = t.toLowerCase().replace(/[a-z]/, c => c.toUpperCase()).replace(ACR, a => a.toUpperCase());
          if (next !== t) n.nodeValue = next;
        }
      }
      calm(document.body);
      registerBodyMutationTask(ms => ms.forEach(m => m.type === 'characterData' ? calm(m.target) : m.addedNodes.forEach(calm)), true);

      /* ===== v12: drag to pan + more text options ===== */

      /* Pan interactions update the core viewport state and call core fitArtboard(). */
      const cursor = () => artboardWrapper.classList.toggle('can-pan', spaceDown || handOn);
      artboardWrapper.addEventListener('pointerdown', e => {
        if (!isEditMode) return;
        const grey = e.target === artboardWrapper || e.target === artboardScaleBox;
        if (!(e.button === 1 || (e.button === 0 && (grey || spaceDown || handOn)))) return;
        e.preventDefault(); e.stopPropagation(); closeMenu();
        pan = { x: e.clientX - panX, y: e.clientY - panY, sx: e.clientX, sy: e.clientY, grey };
        artboardWrapper.setPointerCapture(e.pointerId); artboardWrapper.classList.add('panning');
      }, true);
      artboardWrapper.addEventListener('pointermove', e => { if (pan) { panX = e.clientX - pan.x; panY = e.clientY - pan.y; fitArtboard(); } });
      const endPan = e => {
        if (!pan) return;
        if (pan.grey && Math.hypot(e.clientX - pan.sx, e.clientY - pan.sy) < 3 && selectedIds.size) { finishInlineTextEdit(); setSelection([], null); renderAll(); }
        pan = null; artboardWrapper.classList.remove('panning');
      };
      artboardWrapper.addEventListener('pointerup', endPan);
      artboardWrapper.addEventListener('pointercancel', endPan);
      artboardWrapper.addEventListener('wheel', e => { if (isEditMode && !e.ctrlKey && !e.metaKey) { e.preventDefault(); panX -= e.shiftKey ? e.deltaY : e.deltaX; panY -= e.shiftKey ? 0 : e.deltaY; fitArtboard(); } }, { passive: false });
      __lc.on(window, 'keydown', e => {
        if (isStudioModalOpen()) return;
        if ((e.ctrlKey || e.metaKey) && e.key === '0') { panX = panY = 0; fitArtboard(); }
        if (e.code !== 'Space' || !isEditMode || editingTextId || e.target.closest?.('input,textarea,select,button,[contenteditable=true]')) return;
        e.preventDefault(); e.stopPropagation(); spaceDown = true; cursor();
      }, true);
      __lc.on(window, 'keyup', e => { if (e.code === 'Space') { spaceDown = false; cursor(); } }, true);
      __lc.on(window, 'blur', () => { spaceDown = false; cursor(); });
      const hand = document.createElement('button'); hand.textContent = 'Hand'; hand.title = 'Drag anywhere to move the canvas';
      hand.setAttribute('aria-pressed', false);
      hand.onclick = () => { handOn = !handOn; hand.setAttribute('aria-pressed', handOn); hand.style.background = handOn ? 'var(--accent-fill-bg, var(--accent-orange))' : ''; hand.style.color = handOn ? 'var(--accent-fill-fg, var(--on-accent))' : ''; cursor(); };
      zc.prepend(hand);
      zc.children[2].onclick = () => { panX = panY = 0; setZoom(1); };

      /* text styling */
      const setStyle = (label, patch) => mutateSelectedStyle(label, t => Object.assign(t.style, patch));
      const choices = (label, key, list) => list.map(([name, v]) => [name, () => {
        setStyle(label, { [key]: v });
        if (key === 'anim') selectedIds.forEach(id => getRenderedElementNode(id)?.classList.add('anim-preview'));
      }]);
      const typo = document.getElementById('ctx-typo-group');
      const tool = (text, title, fn) => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'tx-btn'; b.textContent = text; b.title = title;
        b.onclick = () => { const r = b.getBoundingClientRect(); fn(r.left, r.bottom + 4); };
        typo?.appendChild(b);
      };
      tool('S̶', 'Strikethrough', () => setStyle('Strikethrough', { strike: !getSelectedElement()?.style.strike }));
      tool('aA', 'Letter case', (x, y) => openMenu(x, y, choices('Letter case', 'textCase', [['As typed', ''], ['Uppercase', 'uppercase'], ['lowercase', 'lowercase'], ['Title Case', 'capitalize']])));
      tool('Spacing', 'Line and letter spacing', (x, y) => openMenu(x, y, [
        ...choices('Line spacing', 'lineHeight', [['Lines: tight', 1], ['Lines: normal', 1.3], ['Lines: loose', 1.7]]),
        ...choices('Letter spacing', 'letterSpacing', [['Letters: tight', -.03], ['Letters: normal', 0], ['Letters: wide', .08], ['Letters: extra wide', .2]])]));
      tool('Effects', 'Text effects', (x, y) => openMenu(x, y, choices('Text effect', 'effect', [['None', ''], ['Shadow', 'shadow'], ['Lift', 'lift'], ['Outline', 'outline'], ['Glow', 'glow'], ['Highlight', 'highlight']])));
      tool('Animate', 'Entrance animation when presenting', (x, y) => openMenu(x, y, choices('Animation', 'anim', [['None', ''], ['Fade', 'fade'], ['Rise', 'rise'], ['Pop', 'pop'], ['Wipe', 'wipe']])));
      tool('Position', 'Align to slide', (x, y) => openMenu(x, y, [['Left', 'x', 0], ['Centre', 'x', .5], ['Right', 'x', 1], ['Top', 'y', 0], ['Middle', 'y', .5], ['Bottom', 'y', 1]].map(([name, axis, k]) => [name, () => {
        const snap = deepClone(deck);
        getSelectedElements().filter(t => !t.locked).forEach(t => { const o = t[axis]; t[axis] = Math.round(((axis === 'x' ? STAGE_W - t.w : STAGE_H - t.h)) * k); const dd = t[axis] - o; shiftArrowPts(t, axis === 'x' ? dd : 0, axis === 'y' ? dd : 0); });
        updateAnchoredConnectors(getCurrentSlide()); recordHistory('Position', snap); renderAll();
      }])));

      /* default text styles and page numbers */
      const textEl = (x, y, w, h, size, weight, data) => ({ type: 'text', x, y, w, h, rot: 0, locked: false, data,
        style: { bg: '', color: '#121212', borderWidth: 0, opacity: 1, fontFamily: 'Space Grotesk', fontSize: size, fontWeight: weight, textAlign: 'center', lineHeight: 1.2, padding: 4 } });
      const panel = document.querySelector('[data-rail-panel="blocks"]'), texts = document.createElement('div');
      [['Add a heading', 900, 100, 64, 700, 'Heading', '22px'], ['Add a subheading', 700, 70, 36, 600, 'Subheading', '17px'], ['Add body text', 560, 60, 22, 500, 'Your paragraph text', '13px']].forEach(([label, w, h, size, weight, text, px]) => {
        const b = document.createElement('button'); b.className = 'tx-btn tx-add'; b.textContent = label; b.style.cssText = `font-size:${px};font-weight:${weight}`;
        b.onclick = () => addElementToCurrentSlide(textEl((STAGE_W - w) / 2, (STAGE_H - h) / 2, w, h, size, weight, { text }), label);
        texts.appendChild(b);
      });
      const pn = document.createElement('button'); pn.className = 'tx-btn tx-add'; pn.textContent = 'Add page numbers to all slides';
      pn.onclick = () => {
        const snap = deepClone(deck);
        deck.slides.forEach(s => {
          if (s.elements.some(e => e.data?.pageNumber)) return;
          s.elements.push({ ...textEl(1180, 664, 70, 36, 18, 500, { pageNumber: true, text: '' }), id: uid('el'), z: Math.max(0, ...s.elements.map(e => e.z || 1)) + 1 });
        });
        recordHistory('Add page numbers', snap); renderAll();
      };
      texts.appendChild(pn); panel?.prepend(texts);

      /* ===== v13: Text panel in the side bar ===== */
      {
        document.querySelectorAll('#zoom-ctl').forEach(n => n !== zc && n.remove());
        const group = document.getElementById('ctx-typo-group'), colour = document.getElementById('ctx-txt-color').closest('label');
        const oldPanel = document.getElementById('tx-panel');
        document.querySelector('.rail-tab[data-rail="text"]')?.remove();
        const byTitle = new Map();
        group.querySelectorAll('button[title]').forEach(b => { byTitle.get(b.title)?.remove(); byTitle.set(b.title, b); });
        [['ctx-bold', 'Bold'], ['ctx-italic', 'Italic'], ['ctx-underline', 'Underline'], ['ctx-ul', '• List'], ['ctx-ol', '1. List'], ['ctx-hl', 'Highlight'], ['ctx-sup', 'Superscript'], ['ctx-sub', 'Subscript'], ['ctx-link', 'Link'], ['ctx-align', 'Align']]
          .forEach(([id, name]) => { document.getElementById(id).textContent = name; });
        byTitle.get('Strikethrough').textContent = 'Strikethrough';

        const blocksPanel = document.querySelector('[data-rail-panel="blocks"]');
        const panel = document.createElement('div');
        panel.id = 'tx-panel'; panel.dataset.railPanel = 'text'; panel.className = 'hidden space-y-2';
        const heading = t => Object.assign(document.createElement('h3'), { textContent: t });
        const hint = Object.assign(document.createElement('p'), { className: 'tx-hint text-xs', textContent: 'Select some text on the slide to format it.' });
        panel.append(heading('Add text'), texts, heading('Format'), group, hint, colour);
        oldPanel?.remove();
        blocksPanel.parentElement.appendChild(panel);
        const bar = document.getElementById('ctx-toolbar');
        delete bar._items; delete bar.dataset.fit;

        const blocksTab = document.querySelector('.rail-tab[data-rail="blocks"]');
        const tab = blocksTab.cloneNode(true);
        tab.dataset.rail = 'text'; tab.title = 'Text';
        tab.classList.remove('bg-obsidian', 'text-cream'); tab.classList.add('hover:bg-cream');
        tab.innerHTML = '<b style="font-size:18px;line-height:16px">T</b><span>Text</span>';
        blocksTab.before(tab);
        tab.addEventListener('click', () => {
          if (window.innerWidth <= 960 && !rightInspector.classList.contains('hidden')) {
            railAutoCollapsed = false;
            rightInspector.classList.add('hidden');
          }
          railDrawer.classList.remove('hidden'); btnCollapseRail.innerHTML = '&laquo;';
          document.querySelectorAll('.rail-tab').forEach(t => { const on = t === tab; t.classList.toggle('bg-obsidian', on); t.classList.toggle('text-cream', on); t.classList.toggle('hover:bg-cream', !on); });
          document.querySelectorAll('[data-rail-panel]').forEach(p => p.classList.toggle('hidden', p !== panel));
          syncDrawerBackdrop();
          fitArtboard();
        });

        let lastText = null;
        syncTextRailContext = () => {
          const list = getSelectedElements();
          const textual = list.some(t => ['text', 'pill', 'rect', 'circle', 'shape'].includes(t.type));
          group.classList.toggle('hidden', !textual); group.classList.toggle('flex', textual);
          colour.style.display = textual ? '' : 'none';
          const id = list.find(t => t.type === 'text' || t.type === 'pill')?.id || null;
          if (id && id !== lastText && !railDrawer.classList.contains('hidden')) tab.click();
          lastText = id;
        };
      }

      /* ===== v14: larger side rail that never squashes its icons ===== */
      {
        const t = document.querySelector('.rail-tab[data-rail="text"]');
        if (t) t.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M5 7V4h14v3M12 4v16M9 20h6"/></svg><span>Text</span>';
      }

      /* ===== v15: extra themes, some with moving backgrounds ===== */
      {
        const glow = (x, y, c, r) => `radial-gradient(circle at ${x}% ${y}%,${c},transparent ${r}%)`;
        const dot = (x, y, s) => `radial-gradient(circle at ${x}px ${y}px,#fff ${s}px,transparent ${s + 1}px)`;
        const line = (deg, c, gap) => `repeating-linear-gradient(${deg}deg,${c} 0 2px,transparent 2px ${gap}px)`;
        const wave = (c, o, y) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="120" preserveAspectRatio="none"><path fill="${c}" fill-opacity="${o}" d="M0 ${y}Q100 ${y - 24} 200 ${y}T400 ${y}V120H0Z"/></svg>`)}")`;
        /* name, background, text, accent, border, radius, shadow, fx, image, size, motion */
        const list = [
          ['Aurora Night', '#0B1021', '#EAF6FF', '#5EF2C1', '#1C2547', 18, 0, 'aurora', [glow(20, 20, '#1FBF9A55', 45), glow(80, 30, '#7B5CFF55', 45), glow(55, 90, '#2D8CFF44', 45)], '160% 160%', '14s ease-in-out infinite alternate'],
          ['Deep Space', '#07070F', '#F4F1FF', '#FFD166', '#1B1B30', 14, 0, 'stars', [dot(30, 40, 1), dot(150, 110, 1.5), dot(90, 180, 1), dot(210, 30, .8), glow(75, 25, '#5B3FA044', 40)], '240px 220px,240px 220px,240px 220px,240px 220px,100% 100%', '30s linear infinite'],
          ['Synthwave', '#1A0B2E', '#FDF0FF', '#FF4FD8', '#35185A', 6, 4, 'synth', [line(0, '#FF4FD833', 48), line(90, '#3DE8FF22', 64)], '64px 48px', '2.5s linear infinite'],
          ['Sunset Flow', '#FFF1E6', '#3A1430', '#C2255C', '#FFD8C2', 22, 3, 'sunset', ['linear-gradient(120deg,#FFF1E6,#FFD9C7,#FFD3E2,#FFEBC2,#FFF1E6)'], '300% 300%', '16s ease infinite alternate'],
          ['Ocean Drift', '#E6F7F9', '#06313D', '#00707F', '#C4E8ED', 24, 0, 'ocean', [wave('#00707F', .16, 40), wave('#00707F', .1, 25)], '400px 120px,400px 170px', '14s linear infinite'],
          ['Terminal', '#06120A', '#C8FFD4', '#39FF6A', '#10281A', 2, 0, 'scan', [line(0, '#39FF6A12', 6)], '100% 6px', '1s linear infinite'],
          ['Blueprint', '#0E3A75', '#EAF3FF', '#FFC93C', '#1B4C90', 0, 0, 'blue', [line(0, '#ffffff1f', 40), line(90, '#ffffff1f', 40)], '40px 40px', ''],
          ['Matcha Paper', '#EFF3DC', '#23301A', '#5B7A1E', '#DCE3BC', 10, 2, 'matcha', [line(0, '#5B7A1E18', 32)], '100% 32px', '']
        ];
        const layer = (c, size, pos) => [`linear-gradient(${c},${c})`, size, pos];
        const DECO = {
          'p-projector': ['#FFFFFF#0040C1', [layer('#0040C1', '100% 22px', 'top')]],
          'p-dim': ['#16181D#7CB7FF', [layer('#7CB7FF', '100% 6px', 'bottom')]],
          'p-report': ['#DCE7F3#0B6E75', [layer('#0B2545', '30px 100%', 'left'), layer('#0B6E75', '8px 100%', '30px 0')]],
          'p-class': ['#1F4D3A#FFD84D', [layer('#9A6B3F', '100% 16px', 'top'), layer('#9A6B3F', '100% 16px', 'bottom'), layer('#9A6B3F', '16px 100%', 'left'), layer('#9A6B3F', '16px 100%', 'right')]],
          'p-pitch': ['#2A1463#FF9F6B', [['radial-gradient(circle at 100% 0,#FF9F6BAA,#C0369688 25%,transparent 55%)', '100% 100%', '0 0']]],
          'p-safe': ['#FFEDB8#005A9C', [layer('#005A9C', '100% 20px', 'bottom'), layer('#D55E00', '100% 10px', '0 calc(100% - 20px)')]],
          'p-print': ['#FEFEFE#444444', [layer('#777', 'calc(100% - 40px) 2px', '50% 20px'), layer('#777', 'calc(100% - 40px) 2px', '50% calc(100% - 20px)')]]
        };
        const decoCss = Object.entries(DECO).map(([k, [, l]]) => `[data-fx=${k}]{${['image', 'size', 'position'].map((p, i) => `background-${p}:${l.map(x => x[i]).join(',')}!important`).join(';')};background-repeat:no-repeat!important}`).join('');
        const ux5 = document.createElement('style');
        ux5.textContent = decoCss + list.map(([, , , , , , , fx, img, size, motion]) => `[data-fx=${fx}]{background-image:${img.join(',')}!important;background-size:${size}!important}`
          + (motion ? `@media (prefers-reduced-motion:no-preference){#artboard[data-fx=${fx}]{animation:fx-${fx} ${motion}}}` : '')).join('')
          + `@keyframes fx-aurora{from{background-position:0 0,100% 0,50% 100%}to{background-position:100% 60%,0 100%,0 0}}
@keyframes fx-stars{to{background-position:240px 220px,-240px 220px,240px -220px,-240px -220px,0 0}}
@keyframes fx-synth{to{background-position:0 48px,0 0}}@keyframes fx-sunset{from{background-position:0 0}to{background-position:100% 100%}}
[data-fx=ocean]{background-repeat:repeat-x!important;background-position:0 100%,200px 100%}.thumb[data-fx=ocean]{background-position:0 100%,200px 100%!important}#theme-presets-list [data-fx=ocean]{background-size:200px 40px,200px 56px!important}@keyframes fx-ocean{from{background-position:0 100%,200px 100%}to{background-position:400px 100%,-200px 100%}}@keyframes fx-scan{to{background-position:0 6px}}`;
        document.head.insertBefore(ux5, document.getElementById('kds-layers-css-late')); // keeps the original cascade order: v11-v14, v15, v23+
        const fxFor = t => list.find(p => p[1] === String(t.cream).toUpperCase() && p[3] === String(t.orange).toUpperCase())?.[7] || Object.keys(DECO).find(d => DECO[d][0] === String(t.cream + t.orange).toUpperCase()) || '';
        themeFx = fxFor;
        const host = document.getElementById('theme-presets-list');
        const P = (name, use, cream, black, orange, border, radius = 8, shadow = 0, pattern = 'solid') => ({ name, use, cream, black, orange, border, radius, shadow, pattern });
        const groups = [
          ['For presenting', [
            { ...P('Projector', 'For bright rooms', '#FFFFFF', '#000000', '#0040C1', '#D9D9D9', 0, 0), fx: 'p-projector' },
            { ...P('Dim Room', 'Dark halls, easy on the eyes', '#16181D', '#E8E8E8', '#7CB7FF', '#2A2E37', 10, 0), fx: 'p-dim' },
            { ...P('Business Report', 'Reviews and updates', '#DCE7F3', '#0B2545', '#0B6E75', '#C3D4E8', 4, 1), fx: 'p-report' },
            { ...P('Classroom', 'Lessons and training', '#1F4D3A', '#F4F7EC', '#FFD84D', '#2D634C', 14, 0), fx: 'p-class' },
            { ...P('Investor Pitch', 'Product and funding pitches', '#2A1463', '#FFFFFF', '#FF9F6B', '#43298A', 20, 0), fx: 'p-pitch' },
            { ...P('Colour-blind Safe', 'Blue and orange accents', '#FFEDB8', '#10243E', '#005A9C', '#F5DC8E', 8, 0), fx: 'p-safe' },
            { ...P('Print Handout', 'Saves ink when printed', '#FEFEFE', '#0A0A0A', '#444444', '#E5E5E5', 0, 0), fx: 'p-print' }]],
          ['Classic', THEME_PRESETS.map(t => ({ ...t, use: t.use || '' }))],
          ['Decorative', list.map(([name, cream, black, orange, border, radius, shadow, fx, , , motion]) => ({ ...P(name, motion ? 'Moving background' : 'Still background', cream, black, orange, border, radius, shadow), fx }))]
        ];
        const cards = [];
        if (host) host.innerHTML = '';
        groups.forEach(([title, themes]) => {
          host?.appendChild(Object.assign(document.createElement('h3'), { textContent: title, style: 'font-weight:700;font-size:13px;padding-top:6px' }));
          themes.forEach(t => {
            const b = document.createElement('button'); b.type = 'button'; b.title = t.name;
            if (t.id) b.dataset.themePresetId = t.id;
            const cardBorder = t.border || 'var(--ink-black)';
            b.style.cssText = `display:block;width:100%;min-height:64px;border:1.5px solid ${cardBorder};border-radius:10px;overflow:hidden;cursor:pointer;text-align:left`;
            /* plain theme colours only: no patterns on the cards, so names stay clear */
            const dotBorder = (t.id === 'lime-grove') ? `border:1px solid ${escHtml(t.black)}` : '';
            b.innerHTML = `<span style="display:flex;min-height:62px;flex-direction:column;justify-content:center;gap:2px;padding:8px 12px;line-height:1.3;background-color:${escHtml(t.cream)};color:${escHtml(t.black)}">
              <span style="display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:14px;font-weight:700">${escHtml(t.name)}<span style="width:12px;height:12px;flex:none;border-radius:50%;background:${escHtml(t.orange)};${dotBorder}"></span></span>
              <span style="font-size:12px">${escHtml(t.use || '')}</span></span>`;
            b.onclick = () => applyThemePreset(t);
            cards.push([b, t]); host?.appendChild(b);
          });
        });
        markThemeCards = () => {
          cards.forEach(([b, t]) => {
            const on = (t.id && deck.theme.id) ? (t.id === deck.theme.id) : (t.cream === deck.theme.cream && t.orange === deck.theme.orange);
            b.classList.toggle('is-active', on);
            b.style.outline = on ? '3px solid var(--theme-focus-ring, var(--accent-orange))' : '';
            b.setAttribute('aria-pressed', on);
          });
        };
      }

      /* keep grey captions and accent badges readable on any theme */
      {
      }

      /* ===== v20: transitions, PNG export, presenter window ===== */
      {
        const anchor = document.getElementById('file-print');
        const item = (text, fn) => { const b = Object.assign(document.createElement('button'), { type: 'button', textContent: text, className: anchor.className, onclick: fn }); anchor.before(b); return b; };

        const pick = document.createElement('select');
        pick.className = 'bg-cream text-obsidian border border-obsidian rounded px-1 py-0.5 text-xs font-bold'; pick.setAttribute('aria-label', 'Slide transition');
        ['none', 'fade', 'slide', 'zoom'].forEach(v => pick.add(new Option('Transition: ' + v, v)));
        pick.onclick = e => e.stopPropagation();
        pick.onchange = () => {
          const slide = getCurrentSlide();
          if (!slide || (slide.transition || 'none') === pick.value) return;
          const before = deepClone(deck);
          slide.transition = pick.value;
          recordHistory('Change Slide Transition', before);
          play();
        };
        const dock = Object.assign(document.createElement('div'), { style: 'display:flex;flex:none;align-items:center;gap:8px' });
        dock.appendChild(pick); document.getElementById('ctx-slide-bg-clear').after(dock);
        dock.appendChild(Object.assign(document.createElement('button'), { type: 'button', textContent: 'Apply to all', className: 'ctx-btn text-[10px] font-bold' })).onclick = (() => {
          if (!deck.slides.some(s => (s.transition || 'none') !== pick.value)) return;
          const before = deepClone(deck);
          deck.slides.forEach(s => s.transition = pick.value);
          invalidateFilmstripThumbs();
          recordHistory('Apply Transition to All Slides', before);
        });
        const FRAMES = { fade: { opacity: [0, 1] }, slide: { opacity: [0, 1], translate: ['60px 0', '0 0'] }, zoom: { opacity: [0, 1], scale: ['0.92', '1'] } };
        const play = () => { const f = FRAMES[getCurrentSlide()?.transition]; if (f && !matchMedia('(prefers-reduced-motion:reduce)').matches) artboard.animate(f, { duration: 450, easing: 'ease-out' }); };
        onSlideNavigationComplete = moved => {
          pick.value = getCurrentSlide()?.transition || 'none';
          if (moved) play();
        };
        pick.value = getCurrentSlide()?.transition || 'none';

        item('Export slide as PNG', async () => {
          const previousSelection = Array.from(selectedIds);
          const previousPrimaryId = selectedId;
          const previousTestingId = testingId;
          const inspectorWasVisible = !rightInspector.classList.contains('hidden');
          try {
            const hti = await loadHtmlToImage();
            setSelection([], null);
            renderAll();
            artboard.querySelectorAll('input[type=range]').forEach(r => {   // the exporter drops native slider tracks
              const min = Number(r.min || 0);
              const max = Number(r.max || 100);
              const value = Number(r.value || 0);
              const pct = max > min ? Math.max(0, Math.min(100, (value - min) / (max - min) * 100)) : 0;
              const bar = document.createElement('div');
              bar.style.cssText = `height:10px;width:100%;flex:none;border-radius:5px;border:1px solid var(--ink-black);background:linear-gradient(to right,var(--accent-orange) ${pct}%,transparent ${pct}%)`;
              r.replaceWith(bar);
            });
            const url = await hti.toPng(artboard, { pixelRatio: 2, width: artboard.offsetWidth, height: artboard.offsetHeight, style: { transform: 'none', margin: '0' } });
            Object.assign(document.createElement('a'), { href: url, download: `slide-${getSlideIndex() + 1}.png` }).click();
          } catch (e) {
            console.error(e);
            showToast('PNG export failed. Images from other websites can block it; try again after replacing them with uploaded images.', 6000);
          } finally {
            // Always rebuild from deck state so temporary slider replacements never persist,
            // and restore the user's selection after a successful or failed export.
            setSelection(previousSelection, previousPrimaryId);
            testingId = previousTestingId;
            if (inspectorWasVisible && selectedIds.size === 1) rightInspector.classList.remove('hidden');
            renderAll();
          }
        });

        let presenterTimer = null;
        item('Open presenter window (notes)', () => {
          let w = null;
          try { w = window.open('', 'presenter', 'width=720,height=560'); if (w && w.document) w.document.title = 'Presenter view'; } catch (_) { w = null; }
          if (!w || !w.document) {
            if (!document.getElementById('kds-presenter-blocked-msg')) {
              const m = Object.assign(document.createElement('div'), { id: 'kds-presenter-blocked-msg', textContent: 'The presenter window was blocked. Download this file, open it in Chrome or Edge, and allow pop-ups. (In-app previews block new windows.) Click to close.', style: 'position:fixed;left:50%;top:70px;transform:translateX(-50%);z-index:99999;max-width:420px;padding:14px 18px;border-radius:8px;background:#16181d;color:#fff;cursor:pointer;font-size:14px' });
              m.onclick = () => m.remove(); document.body.appendChild(m);
            }
            return;
          }
          document.getElementById('kds-presenter-blocked-msg')?.remove();
          if (presenterTimer) { __lc.clearInterval(presenterTimer); presenterTimer = null; }
          speakerDrawer.classList.add('closed');
          w.document.body.style.cssText = 'margin:0;padding:20px;background:#16181d;color:#fff;font:16px/1.5 system-ui,sans-serif';
          w.document.body.innerHTML = '<p><b id="n"></b> &nbsp; <span id="t"></span></p><p><button id="b">Back</button> <button id="f">Next</button></p><div id="s" style="font-size:22px;white-space:pre-wrap"></div><hr><div id="x" style="color:#aab"></div>';
          const $ = id => w.document?.getElementById(id), start = Date.now();
          const btnB = $('b'), btnF = $('f');
          if (btnB) btnB.onclick = () => stepBack();
          if (btnF) btnF.onclick = () => stepForward();
          w.document.onkeydown = e => {
            if (['ArrowRight', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); stepForward(); }
            if (['ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); stepBack(); }
          };
          const set = (id, v) => { const el = $(id); if (el && el.textContent !== v) el.textContent = v; };
          const slidePreviewText = (s) => {
            const parts = [s.title || ''];
            for (const el of (s.elements || [])) {
              const d = el.data || {};
              const txt = d.text || d.question || d.title || d.frontTitle || '';
              if (txt) parts.push(String(txt));
            }
            return parts.join(' · ').replace(/\s+/g, ' ').trim().slice(0, 140);
          };
          const tick = () => {
            if (!w || w.closed) { if (presenterTimer) { __lc.clearInterval(presenterTimer); presenterTimer = null; } return; }
            const i = getSlideIndex(), next = deck.slides[i + 1], sec = Math.floor((Date.now() - start) / 1000);
            set('n', `Slide ${i + 1} of ${deck.slides.length}`);
            set('t', `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`);
            set('s', getCurrentSlide()?.script || 'No notes for this slide.');
            set('x', next ? 'Next: ' + slidePreviewText(next) : 'This is the last slide.');
          };
          presenterTimer = __trackedSetInterval(tick, 500); tick();
        });
      }

      /* ===== v23: help, shortcuts, search, save status, accessibility ===== */
      {
        /* shortcuts list */
        const dlg = Object.assign(document.createElement('dialog'), { id: 'keys-dlg' });
        dlg.setAttribute('aria-label', 'Keyboard shortcuts');
        dlg.innerHTML = `<form method="dialog"><b>Keyboard shortcuts</b> <button autofocus style="float:right;font-weight:700">Close</button></form><table><tr><th><kbd>?</kbd></th><td>This list</td></tr><tr><th><kbd>E</kbd></th><td>Preview or edit</td></tr><tr><th><kbd>F</kbd></th><td>Full-screen present</td></tr><tr><th><kbd>Esc</kbd></th><td>Exit or deselect</td></tr><tr><th><kbd>→ / ←</kbd></th><td>Next / back (Space and Page keys when presenting)</td></tr><tr><th><kbd>Home / End</kbd></th><td>First / last slide</td></tr><tr><th><kbd>Arrows</kbd></th><td>Nudge a selected item (Shift: bigger)</td></tr><tr><th><kbd>Ctrl+Z / Ctrl+Y</kbd></th><td>Undo / redo</td></tr><tr><th><kbd>Ctrl+C, X, V</kbd></th><td>Copy, cut, paste</td></tr><tr><th><kbd>Ctrl+D</kbd></th><td>Duplicate</td></tr><tr><th><kbd>Ctrl+A</kbd></th><td>Select all</td></tr><tr><th><kbd>Ctrl+G / Ctrl+Shift+G</kbd></th><td>Group / ungroup</td></tr><tr><th><kbd>Ctrl++ / - / 0</kbd></th><td>Zoom in, out, or reset (Component Builder)</td></tr><tr><th><kbd>Delete</kbd></th><td>Delete selected</td></tr><tr><th><kbd>S</kbd></th><td>Speaker notes</td></tr><tr><th><kbd>T</kbd></th><td>Timer</td></tr><tr><th><kbd>L / D</kbd></th><td>Laser / whiteboard (presenting)</td></tr><tr><th><kbd>B / W</kbd></th><td>Black / white screen (presenting)</td></tr><tr><th><kbd>V</kbd></th><td>Change view in tabbed blocks</td></tr><tr><th><kbd>P, H, E, T, C, G</kbd></th><td>Whiteboard: pen, highlighter, eraser, text, clear, grid</td></tr></table><p>On a Mac, use ⌘ for Ctrl.</p>`;
        document.body.appendChild(dlg);
        const openKeys = () => { if (!dlg.open) dlg.showModal(); };
        document.getElementById('btn-keys').onclick = openKeys;
        __lc.on(window, 'keydown', e => {
          if (isStudioModalOpen()) return;
          if (dlg.open) return e.stopImmediatePropagation();
          if (e.key === '?' && !e.target.isContentEditable && !e.target.matches('input,textarea,select')) { e.preventDefault(); e.stopImmediatePropagation(); openKeys(); }
        }, true);
        /* search boxes */
        ['blocks', 'elements', 'charts', 'graphs', 'help'].forEach(name => {
          const panel = document.querySelector(`[data-rail-panel="${name}"]`);
          let box = panel.querySelector('.find');
          if (!box) {
            box = Object.assign(document.createElement('input'), { type: 'search', className: 'find', placeholder: name === 'elements' ? 'Search shapes' : 'Search ' + name });
            box.setAttribute('aria-label', box.placeholder); panel.prepend(box);
          }
          const none = Object.assign(document.createElement('p'), { textContent: 'No match in this tab.', hidden: true });
          box.after(none);
          box.oninput = () => {
            const q = box.value.trim().toLowerCase();
            const items = [...panel.querySelectorAll(name === 'help' ? 'details' : 'button')];
            let hits = 0;
            items.forEach(n => {
              const hit = `${n.textContent} ${n.title} ${Object.values(n.dataset).join(' ')}`.toLowerCase().includes(q);
              n.style.display = hit ? '' : 'none'; hits += hit;
              if (name === 'help') n.open = !!q && hit;
            });
            none.hidden = hits > 0;
          };
        });
        /* saved indicator and backup reminder */
        const save = Object.assign(document.createElement('button'), { type: 'button', className: 'brutal-btn bg-cream text-obsidian px-2 py-1 rounded-md text-[11px] font-bold', title: 'Autosave stays in this browser only. Click to download a backup.' });
        save.onclick = () => document.getElementById('file-export').click();
        document.getElementById('btn-file-menu').parentElement.before(save);
        const status = () => {
          if (isPlayerOnly) return save.remove();
          const due = saveFailed || !lastBackupAt || editsSinceBackup > 0;
          const text = saveFailed ? '⚠ Not saved! Back up' : (lastSaveAt ? `✓ Saved ${fmtClock(lastSaveAt)}` : '✓ Ready') + (due ? ' · Back up' : ' · Backed up');
          if (save.textContent !== text) { save.textContent = text; save.style.color = ''; save.style.fontStyle = due ? 'italic' : ''; }
        };
        window.__kdsSyncHeaderSaveStatus = status;
        __lc.add(() => { if (window.__kdsSyncHeaderSaveStatus === status) delete window.__kdsSyncHeaderSaveStatus; });
        status();
        /* screen reader names and keyboard access */
        const NAMES = { '←': 'Previous', '→': 'Next', '▾': 'More options', '«': 'Collapse panel', '»': 'Expand panel', '+': 'Add or zoom in', '−': 'Zoom out', '⋯': 'Slide options', '···': 'Slide options' };
        const label = (scanButtons = true) => {
          if (scanButtons) {
            document.querySelectorAll('button:not([aria-label])').forEach(b => {
              const t = b.textContent.trim();
              if (t.length > 2 && !NAMES[t]) return;
              const n = b.title || NAMES[t];
              if (n && b.getAttribute('aria-label') !== n) b.setAttribute('aria-label', n);
            });
          }
          [...filmstripList.children].forEach((c, i) => {
            const want = `Slide ${i + 1}: ${deck.slides[i]?.title || ''}. Press Enter to open.`;
            if (c.tabIndex !== 0) c.tabIndex = 0;
            if (c.getAttribute('role') !== 'group') c.setAttribute('role', 'group');
            if (c.getAttribute('aria-label') !== want) c.setAttribute('aria-label', want);
          });
          const nodes = artboardElements.querySelectorAll('[data-el-id]');
          const byId = new Map();
          if (nodes.length) for (const e of (getCurrentSlide()?.elements || [])) if (!byId.has(e.id)) byId.set(e.id, e);
          nodes.forEach(n => {
            const el = byId.get(n.dataset.elId) || null;
            if (el && isEditMode) {
              const desc = describeElement(el);
              if (n.tabIndex !== 0) n.tabIndex = 0;
              if (n.getAttribute('aria-label') !== desc) n.setAttribute('aria-label', desc);
            } else if (el && (el.actions || []).some(a => (a.on || 'click') === 'click')) {
              if (n.tabIndex !== 0) n.tabIndex = 0;
              if (n.getAttribute('role') !== 'button') n.setAttribute('role', 'button');
            }
          });
        };
        let queued = false, pendingBtnScan = false;
        registerBodyMutationTask(records => {
          if (records.some(r => r.addedNodes?.length && Array.from(r.addedNodes).some(nd => nd.nodeType === 1 && (nd.tagName === 'BUTTON' || nd.querySelector?.('button'))))) {
            pendingBtnScan = true;
          }
          if (!queued) {
            queued = true;
            __lc.raf(() => {
              queued = false;
              const scanBtns = pendingBtnScan;
              pendingBtnScan = false;
              label(scanBtns);
            });
          }
        });
        label(true);
        __lc.on(window, 'keydown', e => {
          if (isStudioModalOpen()) return;
          if (e.key !== 'Enter' && e.key !== ' ') return;
          const t = e.target;
          if (t.parentElement === filmstripList) { e.preventDefault(); e.stopImmediatePropagation(); goToSlideIndex([...filmstripList.children].indexOf(t)); }
          else if (t.dataset?.elId && artboardElements.contains(t)) {
            e.preventDefault(); e.stopImmediatePropagation();
            const id = t.dataset.elId;
            if (isEditMode) { setSelection([id], id); renderAll(); getRenderedElementNode(id)?.focus(); }
            else t.click();
          }
        }, true);
        document.getElementById('studio-toast').setAttribute('role', 'status');
      }

      /* ===== v24: editable and present-only HTML exports ===== */
      {
        document.querySelectorAll('[data-export]').forEach(btn => { btn.onclick = () => exportPlayableHtml(btn.dataset.export); });   // buttons live in the static File menu
        if (embeddedDeckEl?.dataset.presentOnly) {
          document.body.classList.add('present-only');
          const gate = Object.assign(document.createElement('div'), { id: 'gate' });
          let gateTitle = 'Presentation';
          try { gateTitle = JSON.parse(embeddedDeckEl.textContent)?.title || deck?.title || 'Presentation'; }
          catch (_) { gateTitle = deck?.title || 'Presentation'; }
          const title = Object.assign(document.createElement('h1'), { textContent: gateTitle, style: 'font-size:28px;font-weight:700' });
          const start = Object.assign(document.createElement('button'), { type: 'button', textContent: '▶ Present', onclick: () => { start.blur(); enterFullView(); } });
          gate.append(title, start); document.body.appendChild(gate);
          __lc.on(window, 'keydown', e => { if (!isFullView && e.key !== 'Tab') e.stopImmediatePropagation(); }, true);
        }
      }

      /* Dynamic widget typography refresh: renderer styling is applied in core;
         this observer handles text nodes created later by live widget interactions. */
      {
        let typographyQueued = false;
        const pendingNodes = new Set();
        const resize = (records = []) => {
          for (const rec of records) {
            const t = rec.target?.nodeType === 1 ? rec.target : rec.target?.parentElement;
            const host = t?.closest?.('.el-content[data-fs]');
            if (host && artboardElements.contains(host)) pendingNodes.add(host);
            if (rec.addedNodes?.length) {
              for (const nd of rec.addedNodes) {
                if (nd.nodeType !== 1) continue;
                if (nd.matches?.('.el-content[data-fs]') && artboardElements.contains(nd)) pendingNodes.add(nd);
                nd.querySelectorAll?.('.el-content[data-fs]').forEach(el => {
                  if (artboardElements.contains(el)) pendingNodes.add(el);
                });
              }
            }
          }
          if (!pendingNodes.size || typographyQueued) return;
          typographyQueued = true;
          __lc.raf(() => {
            typographyQueued = false;
            const batch = Array.from(pendingNodes);
            pendingNodes.clear();
            batch.forEach(applyBlockTextStyles);
          });
        };
        registerBodyMutationTask(resize);
      }

      /* v11-v14, v23, v24 and v32 styles are static CSS now: see #kds-layers-css and #kds-layers-css-late in <head>. Only the v15 theme generator still injects CSS at run time. */
      initStudio();
      __lc.on(window, 'load', () => { try { fitArtboard(); } catch (_) {} });
      __lc.on(window, 'hashchange', () => {
        const idx = parseInt(location.hash.replace('#', ''), 10);
        if (idx >= 1 && idx <= deck.slides.length && idx - 1 !== getSlideIndex()) goToSlideIndex(idx - 1);
      });
    
      /* Top bar: slide arrows sit by the canvas; timer and notes sit under Tools */
      (() => {
        const nav = document.createElement('div'); nav.id = 'canvas-nav';
        const box = document.getElementById('slide-counter').parentElement;
        nav.append(...box.children); box.remove();
        nav.addEventListener('pointerdown', e => e.stopPropagation());
        document.getElementById('artboard-wrapper').appendChild(nav);
        const wrap = document.createElement('div'); wrap.className = 'relative';
        const btn = document.createElement('button'); btn.type = 'button'; btn.textContent = 'Tools ▾';
        btn.className = 'brutal-btn bg-cream px-2.5 py-1 rounded-md font-mono-code text-[11px] font-bold';
        const menu = document.createElement('div'); menu.id = 'more-menu'; menu.hidden = true;
        const timer = document.getElementById('timer-group'), notes = document.getElementById('btn-script-toggle');
        btn.addEventListener('click', () => { menu.hidden = !menu.hidden; });
        __lc.on(document, 'pointerdown', e => { if (!wrap.contains(e.target)) menu.hidden = true; }, true);
        notes.addEventListener('click', () => { menu.hidden = true; });
        wrap.append(btn, menu);
        document.getElementById('btn-full-view').before(wrap);
        menu.append(notes, timer);

        /* ===== Quality-of-life features: style clipboard, media library, overview, diagnostics ===== */
        let styleClipboard = null;
        const copyStyleBtn = document.getElementById('ctx-copy-style');
        const pasteStyleBtn = document.getElementById('ctx-paste-style');
        const syncStyleButtons = () => { if (pasteStyleBtn) pasteStyleBtn.disabled = !styleClipboard; };

        function copySelectedStyle() {
          const source = getSelectedElement();
          if (!source) { showToast('SELECT AN ELEMENT FIRST'); return; }
          styleClipboard = deepClone(source.style || {});
          syncStyleButtons();
          showToast('STYLE COPIED');
        }
        function pasteSelectedStyle() {
          if (!styleClipboard) { showToast('COPY A STYLE FIRST'); return; }
          const targets = getSelectedElements().filter(el => !el.locked);
          if (!targets.length) { showToast('SELECT UNLOCKED ELEMENTS'); return; }
          const snap = deepClone(deck);
          targets.forEach(el => {
            el.style = deepClone(styleClipboard);
            if (el.type === 'shape' && el.data) el.data.hollow = !el.style.bg;
          });
          if (typeof updateAnchoredConnectors === 'function') updateAnchoredConnectors(getCurrentSlide());
          recordHistory('Paste Style', snap);
          renderAll();
          showToast(`STYLE APPLIED TO ${targets.length} ELEMENT${targets.length === 1 ? '' : 'S'}`);
        }
        copyStyleBtn?.addEventListener('click', copySelectedStyle);
        pasteStyleBtn?.addEventListener('click', pasteSelectedStyle);
        syncStyleButtons();
        __lc.on(document, 'keydown', e => {
          if (isStudioModalOpen()) return;
          const a = document.activeElement;
          const typing = a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable);
          if (!isEditMode || typing || !e.altKey || !e.shiftKey || e.ctrlKey || e.metaKey) return;
          const k = e.key.toLowerCase();
          if (k === 'c') { e.preventDefault(); e.stopPropagation(); copySelectedStyle(); }
          else if (k === 'v') { e.preventDefault(); e.stopPropagation(); pasteSelectedStyle(); }
        }, true);

        // Media library lives inside deck JSON, so it travels with editable/playable exports.
        const mediaInput = document.getElementById('media-library-input');
        const mediaSearch = document.getElementById('media-library-search');
        const mediaList = document.getElementById('media-library-list');
        const mediaCount = document.getElementById('media-library-count');
        const mediaEmpty = document.getElementById('media-library-empty');
        const mediaRailTab = document.querySelector('.rail-tab[data-rail="media"]');
        function renderMediaLibrary() {
          if (!mediaList) return;
          const assets = Array.isArray(deck.mediaLibrary) ? deck.mediaLibrary : [];
          const query = String(mediaSearch?.value || '').trim().toLowerCase();
          const shown = assets.filter(a => !query || String(a.name || '').toLowerCase().includes(query));
          mediaCount.textContent = `${assets.length} ASSET${assets.length === 1 ? '' : 'S'}`;
          mediaList.replaceChildren();
          mediaEmpty.style.display = shown.length ? 'none' : '';
          mediaEmpty.textContent = assets.length && query ? 'No media matches your search.' : 'Your reusable images will appear here.';
          shown.forEach(asset => {
            const card = document.createElement('div'); card.className = 'kds-media-card space-y-1.5';
            const img = document.createElement('img'); img.alt = asset.name || 'Library image'; img.loading = 'lazy'; img.src = safeImgSrcOrStarter(asset.src);
            const name = document.createElement('div'); name.className = 'font-bold text-[10px] truncate'; name.textContent = asset.name || 'Untitled image'; name.title = asset.name || '';
            const actions = document.createElement('div'); actions.className = 'grid grid-cols-2 gap-1';
            const add = document.createElement('button'); add.type = 'button'; add.className = 'brutal-btn-orange rounded px-2 py-1 text-[10px] font-bold'; add.textContent = 'INSERT';
            add.addEventListener('click', () => {
              addElementToCurrentSlide({ type: 'media-block', x: 360, y: 180, w: 560, h: 360, rot: 0, locked: false,
                style: { bg: '#FBF7F0', color: '#121212', border: '#121212', borderWidth: 1.5, radius: 12, opacity: 1, shadow: true, fontFamily: 'Space Grotesk', fontSize: 13, fontWeight: 600, padding: 10 },
                data: { mediaType: 'image', libraryAssetId: asset.id, embedUrl: '', fit: 'contain', caption: '', alt: asset.name || 'Library image' }
              }, 'Insert Library Media');
              showToast('MEDIA INSERTED');
            });
            const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'brutal-btn bg-cream rounded px-2 py-1 text-[10px] font-bold'; remove.textContent = 'REMOVE';
            remove.addEventListener('click', () => {
              const snap = deepClone(deck);
              (deck.slides || []).forEach(slide => (slide.elements || []).forEach(el => {
                if (el.type === 'media-block' && el.data?.libraryAssetId === asset.id) {
                  el.data.src = asset.src; delete el.data.libraryAssetId;
                }
              }));
              deck.mediaLibrary = (deck.mediaLibrary || []).filter(a => a.id !== asset.id);
              recordHistory('Remove Media Asset', snap);
              renderMediaLibrary(); renderAll();
              showToast('LIBRARY ITEM REMOVED; SLIDE IMAGES PRESERVED');
            });
            actions.append(add, remove); card.append(img, name, actions); mediaList.appendChild(card);
          });
        }
        document.getElementById('media-library-upload')?.addEventListener('click', () => mediaInput?.click());
        mediaInput?.addEventListener('change', async () => {
          const files = Array.from(mediaInput.files || []); mediaInput.value = '';
          if (!files.length) return;
          const accepted = files.filter(f => f && f.type.startsWith('image/') && f.type !== 'image/svg+xml');
          if (!accepted.length) { showToast('CHOOSE PNG, JPEG, GIF, OR WEBP IMAGES'); return; }
          const snap = deepClone(deck);
          deck.mediaLibrary = Array.isArray(deck.mediaLibrary) ? deck.mediaLibrary : [];
          let added = 0;
          for (const file of accepted.slice(0, 30)) {
            if (file.size > 20 * 1024 * 1024) { showToast(`${file.name}: FILE OVER 20 MB SKIPPED`, 3000); continue; }
            try {
              const src = await compressImageFile(file);
              if (!safeImgSrcOrStarter(src)) continue;
              deck.mediaLibrary.push({ id: uid('m'), name: (file.name || 'Image').replace(/\.[^.]+$/, '').slice(0, 160), src, type: 'image', addedAt: Date.now() });
              added++;
            } catch (_) { /* skip unreadable assets, keep successfully processed files */ }
          }
          if (added) {
            recordHistory('Add Media to Library', snap);
            renderMediaLibrary(); scheduleSave(); showToast(`${added} IMAGE${added === 1 ? '' : 'S'} ADDED TO LIBRARY`);
          } else showToast('NO USABLE IMAGES WERE ADDED');
        });
        mediaSearch?.addEventListener('input', renderMediaLibrary);
        mediaRailTab?.addEventListener('click', renderMediaLibrary);

        // Full-deck slide overview with thumbnails, drag reordering and quick slide actions.
        const overviewModal = document.createElement('div'); overviewModal.id = 'slide-overview-modal'; overviewModal.setAttribute('role', 'dialog'); overviewModal.setAttribute('aria-modal', 'true'); overviewModal.setAttribute('aria-label', 'Slide overview');
        overviewModal.innerHTML = `<section class="kds-modal-card"><header class="kds-modal-head"><div><div style="font-size:14px">SLIDE OVERVIEW</div><div id="overview-subtitle" style="font-size:10px;font-weight:500;color:var(--ink-muted)">Browse, select and reorder slides</div></div><button type="button" data-overview-close>✕ CLOSE</button></header><div class="kds-modal-body"><div id="slide-overview-grid"></div></div></section>`;
        document.body.appendChild(overviewModal);
        const overviewGrid = overviewModal.querySelector('#slide-overview-grid');
        let overviewDragIndex = null;
        function closeSlideOverview() { overviewModal.classList.remove('open'); }
        function renderSlideOverview() {
          overviewGrid.replaceChildren();
          const current = getSlideIndex();
          overviewModal.querySelector('#overview-subtitle').textContent = `${deck.slides.length} slides · Drag cards to reorder`;
          deck.slides.forEach((slide, idx) => {
            const card = document.createElement('div'); card.className = 'kds-overview-card' + (idx === current ? ' active' : ''); card.draggable = true;
            const preview = document.createElement('div'); preview.className = 'kds-overview-preview';
            const thumb = thumbOf(slide); thumb.style.transform = 'scale(.2)'; preview.appendChild(thumb);
            const meta = document.createElement('div'); meta.className = 'flex items-center justify-between gap-2 mb-1.5';
            const number = document.createElement('span'); number.className = 'font-mono-code text-[10px] font-bold text-orange'; number.textContent = String(idx + 1).padStart(2, '0');
            const title = document.createElement('span'); title.className = 'text-xs font-bold truncate flex-1'; title.textContent = slide.title || `Slide ${idx + 1}`;
            meta.append(number, title);
            const actions = document.createElement('div'); actions.className = 'kds-overview-actions';
            const open = document.createElement('button'); open.type = 'button'; open.textContent = 'OPEN'; open.dataset.action = 'open';
            const duplicate = document.createElement('button'); duplicate.type = 'button'; duplicate.textContent = 'DUPLICATE'; duplicate.dataset.action = 'duplicate';
            const del = document.createElement('button'); del.type = 'button'; del.textContent = 'DELETE'; del.dataset.action = 'delete'; del.disabled = deck.slides.length < 2;
            actions.append(open, duplicate, del); card.append(preview, meta, actions);
            card.addEventListener('click', e => {
              const action = e.target.closest('button')?.dataset.action;
              if (action === 'duplicate') { duplicateSlide(idx); renderSlideOverview(); return; }
              if (action === 'delete') { deleteSlide(idx); renderSlideOverview(); return; }
              if (action === 'open' || !action) { goToSlideById(slide.id); closeSlideOverview(); }
            });
            card.addEventListener('dragstart', e => { overviewDragIndex = idx; card.classList.add('opacity-50'); e.dataTransfer?.setData('text/plain', String(idx)); if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'; });
            card.addEventListener('dragover', e => { if (overviewDragIndex !== null && overviewDragIndex !== idx) { e.preventDefault(); card.style.outline = '2px dashed var(--accent-orange)'; } });
            card.addEventListener('dragleave', () => { card.style.outline = ''; });
            card.addEventListener('drop', e => { e.preventDefault(); card.style.outline = ''; if (overviewDragIndex !== null && overviewDragIndex !== idx) moveSlide(overviewDragIndex, idx); overviewDragIndex = null; renderSlideOverview(); });
            card.addEventListener('dragend', () => { overviewDragIndex = null; card.classList.remove('opacity-50'); card.style.outline = ''; });
            overviewGrid.appendChild(card);
          });
        }
        function openSlideOverview() { renderSlideOverview(); overviewModal.classList.add('open'); overviewModal.querySelector('[data-overview-close]').focus(); }
        overviewModal.querySelector('[data-overview-close]').addEventListener('click', closeSlideOverview);
        overviewModal.addEventListener('click', e => { if (e.target === overviewModal) closeSlideOverview(); });
        document.getElementById('btn-slide-overview')?.addEventListener('click', openSlideOverview);

        // Slide diagnostics: deliberately label overlap and text-fit findings as potential issues.
        const diagnosticsModal = document.createElement('div'); diagnosticsModal.id = 'slide-diagnostics-modal'; diagnosticsModal.setAttribute('role', 'dialog'); diagnosticsModal.setAttribute('aria-modal', 'true'); diagnosticsModal.setAttribute('aria-label', 'Slide diagnostics');
        diagnosticsModal.innerHTML = `<section class="kds-modal-card"><header class="kds-modal-head"><div><div style="font-size:14px">SLIDE DIAGNOSTICS</div><div id="diagnostics-summary" style="font-size:10px;font-weight:500;color:var(--ink-muted)">Checking layout and readability</div></div><div class="flex gap-2"><button type="button" id="diagnostics-rescan">RESCAN</button><button type="button" data-diagnostics-close>✕ CLOSE</button></div></header><div class="kds-modal-body"><div id="diagnostics-results" class="space-y-2"></div></div></section>`;
        document.body.appendChild(diagnosticsModal);
        const diagnosticsResults = diagnosticsModal.querySelector('#diagnostics-results');
        const diagCanvas = document.createElement('canvas'); const diagCtx = diagCanvas.getContext('2d');
        function hexRgb(hex) { const m = String(hex || '').match(/^#([0-9a-f]{6})$/i); return m ? [parseInt(m[1].slice(0,2),16), parseInt(m[1].slice(2,4),16), parseInt(m[1].slice(4,6),16)] : null; }
        function luminance(rgb) { const c = rgb.map(v => { v /= 255; return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126*c[0] + .7152*c[1] + .0722*c[2]; }
        function contrastRatio(fg, bg) { const a = hexRgb(fg), b = hexRgb(bg); if (!a || !b) return null; const l1 = luminance(a), l2 = luminance(b); return (Math.max(l1,l2)+.05)/(Math.min(l1,l2)+.05); }
        function textOfElement(el) {
          const d = el.data || {}; const raw = d.text ?? d.title ?? d.label ?? d.caption ?? d.question ?? '';
          // Diagnostics only needs readable words; do not parse user-authored HTML into a DOM node.
          return String(raw).replace(/<\/?[a-z][^>]*>/gi, ' ').replace(/&nbsp;|&#160;/gi, ' ')
            .replace(/&amp;/gi, '&').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
            .replace(/\s+/g, ' ').trim();
        }
        function estimateTextHeight(el, text) {
          if (!diagCtx || !text) return null;
          const st = el.style || {}; const size = Number(st.fontSize) || 24; const weight = Number(st.fontWeight) || 600;
          const family = String(st.fontFamily || 'Space Grotesk').replace(/["'<>]/g, '');
          const pad = Math.max(0, Number(st.padding) || 0); const width = Math.max(20, el.w - pad * 2); const lineHeight = Number(st.lineHeight) || 1.2;
          diagCtx.font = `${weight} ${size}px ${family}`;
          let lines = 0;
          String(text).split(/\n/).forEach(paragraph => {
            const words = paragraph.split(/\s+/).filter(Boolean); let line = '';
            if (!words.length) { lines++; return; }
            words.forEach(word => { const test = line ? line + ' ' + word : word; if (line && diagCtx.measureText(test).width > width) { lines++; line = word; } else line = test; });
            if (line) lines++;
          });
          return { required: lines * size * lineHeight + pad * 2, size };
        }
        function scanSlideDeck() {
          const issues = [];
          const add = (slide, el, severity, title, detail) => issues.push({ slideId: slide.id, slideTitle: slide.title, elementId: el?.id || null, severity, title, detail, elementLabel: el ? describeElement(el) : 'Slide' });
          (deck.slides || []).forEach(slide => {
            const elements = slide.elements || [];
            elements.forEach(el => {
              const right = el.x + el.w, bottom = el.y + el.h;
              if (el.x < -1 || el.y < -1 || right > STAGE_W + 1 || bottom > STAGE_H + 1) {
                add(slide, el, 'warning', 'Outside slide bounds', `Position/size reaches ${Math.round(el.x)}, ${Math.round(el.y)} to ${Math.round(right)}, ${Math.round(bottom)} px.`);
              }
              const isText = ['text','pill'].includes(el.type) || typeof el.data?.text === 'string';
              if (isText) {
                const text = textOfElement(el); const st = el.style || {}; const fs = Number(st.fontSize);
                const decorative = !!(st.decorative || st.diagnosticIgnore || el.data?.decorative || el.data?.diagnosticIgnore);
                const substantialText = text.split(/\s+/).filter(Boolean).length >= 3 || text.length >= 28;
                if (!decorative && substantialText && Number.isFinite(fs) && fs > 0 && fs < 11) add(slide, el, 'warning', 'Very small text', `Font size is ${fs}px; verify it remains readable at presentation size.`);
                else if (!decorative && substantialText && Number.isFinite(fs) && fs >= 11 && fs < 14) add(slide, el, 'info', 'Small text to review', `Font size is ${fs}px. This may be intentional for labels or captions; review it in presentation mode.`);
                const estimate = !decorative && substantialText ? estimateTextHeight(el, text) : null;
                if (estimate && estimate.required > el.h + 12) add(slide, el, 'warning', 'Possible text clipping', `Estimated text height is ${Math.ceil(estimate.required)}px inside a ${Math.round(el.h)}px element.`);
                const fg = st.color || deck.theme?.black || '#121212'; const bg = st.bg || slide.bg || deck.theme?.cream || '#FBF7F0'; const ratio = contrastRatio(fg, bg);
                const contrastTarget = Number(st.fontSize) >= 24 ? 3 : 4.5;
                if (!decorative && substantialText && ratio !== null && ratio < contrastTarget) add(slide, el, 'warning', 'Low text contrast', `Estimated foreground/background contrast is ${ratio.toFixed(2)}:1; aim for at least ${contrastTarget}:1 for this text size.`);
              }
            });
            // Intentional containment (text on a card) and grouped objects are excluded to reduce false positives.
            for (let i = 0; i < elements.length; i++) for (let j = i + 1; j < elements.length; j++) {
              const a = elements[i], b = elements[j];
              if (a.type === 'arrow' || b.type === 'arrow' || a.startHidden || b.startHidden || (a.groupId && a.groupId === b.groupId)) continue;
              const ix = Math.max(0, Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x));
              const iy = Math.max(0, Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y)); const overlap = ix*iy;
              const minArea = Math.min(a.w*a.h,b.w*b.h);
              const contains = (a.x <= b.x && a.y <= b.y && a.x+a.w >= b.x+b.w && a.y+a.h >= b.y+b.h) || (b.x <= a.x && b.y <= a.y && b.x+b.w >= a.x+a.w && b.y+b.h >= a.y+a.h);
              if (!contains && minArea > 0 && overlap/minArea >= .32) add(slide, b, 'info', 'Possible object overlap', `Overlaps “${describeElement(a)}” by about ${Math.round(overlap/minArea*100)}% of the smaller object.`);
            }
          });
          return issues;
        }
        function renderDiagnostics() {
          const issues = scanSlideDeck(); diagnosticsResults.replaceChildren();
          const warnings = issues.filter(x => x.severity === 'warning').length, info = issues.length - warnings;
          diagnosticsModal.querySelector('#diagnostics-summary').textContent = `${issues.length} finding${issues.length === 1 ? '' : 's'} · ${warnings} warning${warnings === 1 ? '' : 's'} · ${info} review item${info === 1 ? '' : 's'}`;
          if (!issues.length) { const good = document.createElement('div'); good.className = 'text-center p-8'; good.innerHTML = '<div style="font-size:28px">✓</div><div class="font-bold mt-2">No obvious slide issues found</div><div class="text-xs text-muted mt-1">Diagnostics checks geometry and selected readability signals. Always review the final presentation visually.</div>'; diagnosticsResults.appendChild(good); return; }
          issues.forEach(issue => {
            const row = document.createElement('button'); row.type = 'button'; row.className = 'kds-diagnostic-row';
            const badge = document.createElement('span'); badge.className = 'kds-severity ' + issue.severity; badge.textContent = issue.severity === 'warning' ? 'CHECK' : 'REVIEW';
            const body = document.createElement('span'); body.className = 'min-w-0 flex-1';
            const title = document.createElement('span'); title.className = 'block text-xs font-bold'; title.textContent = `${issue.title} · ${issue.slideTitle || 'Untitled slide'}`;
            const detail = document.createElement('span'); detail.className = 'block text-[11px] text-muted mt-0.5'; detail.textContent = `${issue.elementLabel}: ${issue.detail}`;
            body.append(title, detail); row.append(badge, body);
            row.addEventListener('click', () => {
              const targetSlide = deck.slides.find(sl => sl.id === issue.slideId);
              if (targetSlide) goToSlideById(targetSlide.id);
              if (issue.elementId) setSelection([issue.elementId], issue.elementId);
              renderAll(); closeDiagnostics();
            });
            diagnosticsResults.appendChild(row);
          });
        }
        function closeDiagnostics() { diagnosticsModal.classList.remove('open'); }
        function openDiagnostics() { renderDiagnostics(); diagnosticsModal.classList.add('open'); diagnosticsModal.querySelector('[data-diagnostics-close]').focus(); }
        diagnosticsModal.querySelector('[data-diagnostics-close]').addEventListener('click', closeDiagnostics);
        diagnosticsModal.querySelector('#diagnostics-rescan').addEventListener('click', renderDiagnostics);
        diagnosticsModal.addEventListener('click', e => { if (e.target === diagnosticsModal) closeDiagnostics(); });
        document.getElementById('btn-slide-diagnostics')?.addEventListener('click', openDiagnostics);
        __lc.on(document, 'keydown', e => {
          if (e.key !== 'Escape') return;
          if (overviewModal.classList.contains('open')) closeSlideOverview();
          if (diagnosticsModal.classList.contains('open')) closeDiagnostics();
          const compExportModal = document.getElementById('component-export-modal');
          if (compExportModal?.classList.contains('open')) {
            e.stopPropagation();
            closeComponentExportModal();
          }
          if (deckLibraryModal?.classList.contains('open') && confirmModal.classList.contains('hidden')) {
            e.stopPropagation();
            if (renamingDeckId) { renamingDeckId = null; renderDeckLibrary(); }
            else closeDeckLibrary();
          }
        }, true);

        // Register UI synchronization with the core render lifecycle instead of wrapping renderAll.
        renderAllHooks.add(() => {
          syncStyleButtons();
          if (overviewModal.classList.contains('open')) renderSlideOverview();
        });
        renderMediaLibrary();

        function appendRegisteredComponentToCatalog(definition) {
          if (!definition || definition.category !== 'interactive') return;
          const host = document.getElementById('blocks-catalog');
          if (!host) return;
          const existingButton = Array.from(host.querySelectorAll('[data-component-type]')).find(node => node.dataset.componentType === definition.type);
          if (COMPONENT_DISABLED_TYPES.has(definition.type)) { existingButton?.remove(); return; }
          if (existingButton) return;
          const item = BLOCK_CATALOG.find(entry => entry.type === definition.type) || definition;
          const button = document.createElement('button');
          button.type = 'button';
          button.dataset.componentType = definition.type;
          button.className = 'brutal-btn bg-cream hover:bg-soft p-2.5 rounded-lg text-left flex items-center justify-between gap-2';
          const title = document.createElement('div'); title.className = 'font-bold text-[11px] truncate'; title.textContent = item.name;
          const desc = document.createElement('div'); desc.className = 'text-[9px] text-muted truncate mt-0.5'; desc.textContent = item.desc || '';
          const copy = document.createElement('div'); copy.className = 'min-w-0'; copy.append(title, desc);
          const plus = document.createElement('span'); plus.className = 'text-orange font-bold text-sm shrink-0'; plus.textContent = '+';
          button.append(copy, plus);
          button.addEventListener('click', () => {
            if (definition.visualTemplate) {
              try { window.KineticComponents.add(definition.type); } catch (error) { console.warn(error); showToast(error?.message || 'Unable to insert component', 4000); }
              return;
            }
            addBlockFromPreset(definition.type, definition.width, definition.height, {}, `Add ${definition.name}`);
          });
          host.appendChild(button);
        }

        function createRegisteredComponentElement(type, overrides = {}) {
          const definition = getComponentDefinition(type);
          if (!definition) throw new Error(`Unknown component: ${type}`);
          const isVisualDecl = Boolean(definition.visualTemplate);
          const hasExplicitW = Number.isFinite(Number(overrides.w)) && Number(overrides.w) > 0;
          const hasExplicitH = Number.isFinite(Number(overrides.h)) && Number(overrides.h) > 0;
          let targetW = definition.width;
          let targetH = definition.height;
          if (isVisualDecl && !hasExplicitW && !hasExplicitH) {
            const compact = declarativeHelpers?.computeCompactComponentInsertionSize?.(
              definition.width,
              definition.height,
              { stageWidth: STAGE_W, stageHeight: STAGE_H },
            );
            if (compact) {
              targetW = compact.width;
              targetH = compact.height;
            }
          } else {
            if (hasExplicitW) targetW = Number(overrides.w);
            if (hasExplicitH) targetH = Number(overrides.h);
          }
          const finalW = Math.max(8, targetW);
          const finalH = Math.max(8, targetH);
          const baseStyle = definition.defaultStyle || {
            bg: '#FBF7F0', color: '#121212', border: '#121212', borderWidth: 1.5,
            radius: 12, opacity: 1, shadow: true, fontFamily: 'Space Grotesk',
            fontSize: 14, fontWeight: 600, textAlign: 'left', lineHeight: 1.35,
            padding: isVisualDecl ? 0 : 14,
          };
          return {
            id: uid('el'), type: definition.type, componentVersion: definition.version,
            x: Number.isFinite(Number(overrides.x)) ? Number(overrides.x) : Math.round((STAGE_W - finalW) / 2),
            y: Number.isFinite(Number(overrides.y)) ? Number(overrides.y) : Math.round((STAGE_H - finalH) / 2),
            w: finalW,
            h: finalH,
            rot: Number(overrides.rot) || 0, z: Number(overrides.z) || 1,
            locked: !!overrides.locked,
            style: { ...deepClone(baseStyle), ...(overrides.style || {}) },
            data: definition.normalizeData({ ...definition.createDefaultData(), ...(overrides.data || {}) }, { create: true }),
            ...(Array.isArray(overrides.actions) ? { actions: deepClone(overrides.actions) } : {})
          };
        }

        // Public component registry API. Custom components must use validated declarative JSON models;
        // arbitrary JavaScript component bundle registration is permanently disabled.
        const INTERNAL_DECLARATIVE_TOKEN = Symbol('kds.internal.declarative');

        window.KineticComponents = Object.freeze({
          apiVersion: 2,
          register(definition, options = {}) {
            const requestedType = String(definition?.type || '').trim().toLowerCase();
            if (!options || options.__internalToken !== INTERNAL_DECLARATIVE_TOKEN) {
              if (!BUILTIN_COMPONENT_TYPES.has(requestedType)) {
                throw new Error('Custom JavaScript component execution is disabled. Use declarative visual components instead.');
              }
            }
            const registered = registerComponent(definition, { replace: !!options.replace });
            appendRegisteredComponentToCatalog(registered);
            if (document.readyState !== 'loading' && (deck.slides || []).some(sl => (sl.elements || []).some(el => el.type === registered.type))) {
              queueMicrotask(() => { try { renderAll(); } catch (error) { console.warn('Component refresh after registration failed.', error); } });
            }
            return { type: registered.type, name: registered.name, version: registered.version, exportReady: true };
          },
          get(type) {
            const item = getComponentDefinition(type);
            if (!item) return null;
            return {
              type: item.type, name: item.name, description: item.description,
              category: item.category, version: item.version,
              width: item.width, height: item.height, fields: deepClone(item.fields),
              hasRenderer: !!item.render, hasRuntime: !!item.createRuntime,
              hasInspector: !!item.renderInspector || !!item.fields.length,
              hasSerializer: !!item.serialize, hasMigration: !!item.migrateData,
              hasVariableSeeding: !!item.seedVars, hasLiveBindingSync: !!item.syncBindings,
              hasVariableCollector: !!item.collectVars, hasStepNavigation: !!item.handleStepNavigation,
              hasDisposer: !!item.disposeRuntime,
              exportReady: BUILTIN_COMPONENT_TYPES.has(item.type) || !!item.visualTemplate
            };
          },
          getBundle() { return null; },
          list() {
            return Array.from(COMPONENT_REGISTRY.values()).map(item => ({
              type: item.type, name: item.name, description: item.description,
              category: item.category, version: item.version,
              width: item.width, height: item.height,
              exportReady: BUILTIN_COMPONENT_TYPES.has(item.type) || !!item.visualTemplate
            }));
          },
          create(type, overrides = {}) {
            return createRegisteredComponentElement(type, overrides);
          },
          add(type, overrides = {}) {
            const definition = getComponentDefinition(type);
            if (!definition) throw new Error(`Unknown component: ${type}`);
            const element = createRegisteredComponentElement(type, overrides);
            addElementToCurrentSlide(element, `Add ${definition.name}`);
            return element.id;
          },
          remove(elementId) {
            const id = String(elementId || '');
            let owner = null;
            for (const slide of deck.slides || []) if ((slide.elements || []).some(el => el.id === id)) { owner = slide; break; }
            if (!owner) return false;
            const snap = deepClone(deck);
            const removeIds = new Set([id]);
            const removed = owner.elements.filter(el => removeIds.has(el.id) || (el.type === 'arrow' && (el.data?.fromId === id || el.data?.toId === id)));
            removed.forEach(el => disposeComponentRuntime(el.id, 'api-remove'));
            owner.elements = owner.elements.filter(el => !removed.includes(el));
            if (selectedIds.has(id)) setSelection([], null);
            recordHistory('Remove Component', snap); renderAll();
            return true;
          },
          validate(type, data, context = {}) {
            try { return { valid: true, data: normalizeComponentData(type, data, context), error: null }; }
            catch (error) { return { valid: false, data: null, error: String(error?.message || error) }; }
          },
          helpers: COMPONENT_DEV_HELPERS
        });

        /* Shared declarative runtime functions hoisted to mountStudioRuntime scope. */

        /* Visual Component Library: strictly declarative JSON models. Legacy JS bundles are quarantined and never executed. */
        (() => {
          const STORE_KEY = 'kds_component_extensions_v1';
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
              const parsed = JSON.parse(localStorage.getItem(STORE_KEY) || '[]');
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
          let records = initial.declarative;
          let legacyRecords = initial.legacy;

          function persistRecords() {
            try {
              localStorage.setItem(STORE_KEY, JSON.stringify([...records, ...legacyRecords]));
              return true;
            } catch (error) {
              setStatus(`Could not save this component library in the browser: ${error?.message || error}. Export a library backup.`, true);
              return false;
            }
          }
          if (initial.migrated) persistRecords();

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
            return (deck.slides || []).some(slide => (slide.elements || []).some(el => el.type === type));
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
          function unregisterCustom(type) {
            type = String(type || '').toLowerCase();
            if (!safeType(type) || isBuiltin(type)) throw new Error('Built-in components cannot be removed.');
            if (componentInUse(type)) throw new Error('This component is used on a slide. Remove its instances from all slides before deleting it.');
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
            window.KineticComponents.register(definition, {
              replace: !!options.allowReplace,
              __internalToken: INTERNAL_DECLARATIVE_TOKEN,
            });
            return { model: cleanSnapshot, definition: window.KineticComponents.get(m.type) };
          }

          function getUsedComponentTypes() {
            const used = new Set();
            (deck.slides || []).forEach(slide => (slide.elements || []).forEach(el => { if (el?.type) used.add(el.type); }));
            return used;
          }

          function upsertDeclarativeRecord(model, enabled = true) {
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
            records = records.filter(item => item.type !== model.type);
            records.push(recRes.value);
            persistRecords();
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
                const next = !enabled; updateEnabledCatalog(definition.type, next);
                if (record?.visualModel) upsertDeclarativeRecord(record.visualModel, next);
                renderComponentList();
                setStatus(`${definition.name} ${next ? 'is available in' : 'is hidden from'} the Blocks catalog.`);
              });
              const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'brutal-btn bg-cream rounded px-2 py-1.5 text-[9px] font-bold text-[#D92626]'; remove.textContent = 'DELETE'; remove.disabled = inUse;
              remove.title = inUse ? 'Remove this component from all slides before deleting it' : 'Delete this reusable component';
              remove.addEventListener('click', () => {
                try {
                  unregisterCustom(definition.type);
                  records = records.filter(item => item.type !== definition.type); persistRecords();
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
                    const { model } = registerDeclarativeModel(modelToInstall, { expectedType: legacy.type, allowReplace: true });
                    legacyRecords = legacyRecords.filter(x => x.type !== legacy.type);
                    upsertDeclarativeRecord(model, true);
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
                legacyRecords = legacyRecords.filter(x => x.type !== legacy.type);
                persistRecords();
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
                declarative.forEach(item => {
                  if (isBuiltin(item.type) || COMPONENT_REGISTRY.has(item.type)) {
                    skipped.push(`${item.type} (already installed)`);
                    return;
                  }
                  const { model } = registerDeclarativeModel(item.visualModel, { expectedType: item.type });
                  upsertDeclarativeRecord(model, item.enabled !== false);
                  updateEnabledCatalog(model.type, item.enabled !== false);
                  installedCount++;
                });
                legacy.forEach(item => {
                  if (isBuiltin(item.type) || legacyRecords.some(x => x.type === item.type) || COMPONENT_REGISTRY.has(item.type)) {
                    skipped.push(`${item.type} (already present)`);
                    return;
                  }
                  legacyRecords.push(item);
                  quarantinedCount++;
                });
                if (quarantinedCount) persistRecords();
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
            (deck.slides || []).forEach(slide => (slide.elements || []).forEach(el => {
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
            // Also register validated declarative components embedded in a loaded/exported deck.
            if (Array.isArray(deck.declarativeComponents)) {
              deck.declarativeComponents.forEach(rec => {
                if (!rec || COMPONENT_REGISTRY.has(rec.type) || isBuiltin(rec.type)) return;
                const check = declarativeHelpers?.validateDeclarativeRecord?.(rec);
                if (!check?.ok) return;
                try {
                  registerDeclarativeModel(check.value.visualModel, { expectedType: check.value.type });
                  if (!records.some(r => r.type === check.value.type)) records.push(check.value);
                  updateEnabledCatalog(check.value.type, check.value.enabled !== false);
                  loaded++;
                } catch (_) {}
              });
            }
            renderComponentList();
            if (failed.length) setStatus(`Loaded ${loaded}; ${failed.length} component(s) failed validation: ${failed.join(' · ')}`, true);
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
            getDeclarativeRecords: () => records.map(r => deepClone(r)),
            getLegacyRecords: () => legacyRecords.map(r => deepClone(r)),
            installVisualModel(visualModel) {
              const { model, definition } = registerDeclarativeModel(visualModel);
              upsertDeclarativeRecord(model, true);
              updateEnabledCatalog(model.type, true);
              renderComponentList();
              setStatus(`Saved “${definition.name}” to My Blocks and the Blocks catalog.`);
              return model.type;
            },
            installVisualSource(_source, visualModel = null) {
              if (!visualModel) throw new Error('Legacy JavaScript component execution is disabled. Provide a declarative visual model.');
              return this.installVisualModel(visualModel);
            },
            restoreVisualSnapshot(type, snapshot) {
              if (!snapshot || !snapshot.model) throw new Error('The component history snapshot is missing a declarative visual model.');
              const { model, definition } = registerDeclarativeModel(snapshot.model, { expectedType: type, allowReplace: true });
              const record = upsertDeclarativeRecord(model, snapshot.enabled !== false);
              updateEnabledCatalog(type, record.enabled);
              renderComponentList();
              return definition;
            },
            updateVisualModel(type, visualModel) {
              const existing = records.find(item => item.type === type);
              if (!existing) throw new Error('This saved visual component could not be found in My Blocks.');
              const previousModel = existing.visualModel ? cloneVisualModel(existing.visualModel) : null;
              const inUse = componentInUse(type);
              const deckBefore = inUse ? deepClone(deck) : null;
              const { model: nextModel, definition } = registerDeclarativeModel(visualModel, { expectedType: type, allowReplace: true });
              const changed = inUse ? reconcileVisualInstances(type, nextModel, definition.version, previousModel) : 0;
              if (changed) recordHistory('Update Component Template', deckBefore, {
                componentChange: {
                  type,
                  before: { model: previousModel, enabled: existing.enabled !== false },
                  after: { model: nextModel, enabled: existing.enabled !== false }
                }
              });
              upsertDeclarativeRecord(nextModel, existing.enabled !== false);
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
        })();

        /* Visual Component Builder: theme-aware, template-driven, multi-action no-code component studio. */
        (() => {
          const componentsPanel = document.querySelector('[data-rail-panel="components"]');
          if (!componentsPanel || !window.KineticComponentManager || !window.KineticComponents) return;
          const VBH = visualBuilderHelpers;

          const THEME_ROLE_OPTIONS = [
            ['background', 'Theme: Backdrop'],
            ['surface', 'Theme: Surface'],
            ['surface-soft', 'Theme: Soft surface'],
            ['surface-elevated', 'Theme: Elevated surface'],
            ['ink', 'Theme: Ink'],
            ['muted', 'Theme: Muted ink'],
            ['accent', 'Theme: Accent'],
            ['on-accent', 'Theme: On accent'],
            ['border', 'Theme: Border'],
            ['border-strong', 'Theme: Strong border'],
            ['success', 'Theme: Success'],
            ['warning', 'Theme: Warning'],
            ['danger', 'Theme: Danger'],
            ['transparent', 'Transparent'],
            ['', 'Custom color'],
          ];

          const ROLE_CSS_MAP = VBH.THEME_ROLE_CSS;

          const resolveRoleCss = (role, fallback) => (role && ROLE_CSS_MAP[role]) ? ROLE_CSS_MAP[role] : (fallback || 'transparent');
          const interpText = (text, vars) => {
            const s = String(text ?? '');
            if (!s.includes('{{')) return s;
            return s.replace(/\{\{\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*\}\}/g, (m, k) => (
              vars && Object.prototype.hasOwnProperty.call(vars, k) ? (vars[k] === undefined || vars[k] === null ? '' : String(vars[k])) : m
            ));
          };
          const normActionList = (part) => {
            if (!part) return [];
            const raw = Array.isArray(part.actions) && part.actions.length ? part.actions : (part.action ? [part.action] : []);
            return raw.map(a => ({
              type: a?.type || 'none',
              target: String(a?.target || ''),
              variable: String(a?.variable || ''),
              amount: a?.amount !== undefined && Number.isFinite(Number(a.amount)) ? Number(a.amount) : 1,
              value: a?.value ?? '',
              condition: a?.condition || 'always',
              conditionVariable: String(a?.conditionVariable || ''),
              conditionValue: String(a?.conditionValue ?? ''),
            }));
          };

          const builderStyle = document.createElement('style');
          builderStyle.textContent = `
            #kds-visual-builder-modal{position:fixed;inset:0;z-index:12025;display:none;align-items:center;justify-content:center;padding:10px;background:rgba(12,12,18,.78)}
            #kds-visual-builder-modal.open{display:flex}
            #kds-visual-builder-modal .vb-window{width:min(1520px,98vw);height:min(95vh,1020px);display:flex;flex-direction:column;overflow:hidden;background:var(--bg-cream);color:var(--ink-black);border:1.5px solid var(--ink-black);border-radius:12px;box-shadow:8px 8px 0 rgba(0,0,0,.4)}
            #kds-visual-builder-modal .vb-header{display:flex;align-items:center;gap:8px;flex-wrap:nowrap;padding:9px 14px;border-bottom:1px solid var(--surface-border);background:var(--bg-cream);color:var(--ink-black);overflow-x:auto}
            #kds-visual-builder-modal .vb-header input{min-width:0;padding:6px 8px;border:1px solid var(--surface-border);border-radius:6px;background:color-mix(in srgb,var(--ink-black) 6%,var(--bg-cream));color:var(--ink-black);font-size:12px;font-variant-numeric:tabular-nums}
            #kds-visual-builder-modal .vb-header input::placeholder,#kds-visual-builder-modal .vb-field input::placeholder,#kds-visual-builder-modal .vb-field textarea::placeholder,#kds-visual-builder-modal .vb-var-input::placeholder{color:var(--ink-muted);opacity:1}
            #kds-visual-builder-modal input[type=checkbox]{accent-color:var(--accent-orange)}
            #kds-visual-builder-modal .vb-btn{border:1px solid var(--ink-black);border-radius:6px;padding:6px 9px;background:var(--bg-cream);color:var(--ink-black);font:700 10px var(--font-mono);cursor:pointer;white-space:nowrap;flex-shrink:0;transition:background .14s ease,opacity .14s ease}
            #kds-visual-builder-modal .vb-btn:hover:not(:disabled){background:color-mix(in srgb,var(--ink-black) 9%,var(--bg-cream))}
            #kds-visual-builder-modal .vb-btn.active{background:var(--ink-black);color:var(--bg-cream)}
            #kds-visual-builder-modal .vb-btn.primary{background:var(--accent-orange);color:var(--on-accent,#fff);border-color:var(--ink-black)}
            #kds-visual-builder-modal .vb-btn.primary:hover:not(:disabled){filter:brightness(1.06)}
            #kds-visual-builder-modal .vb-btn:disabled{opacity:.38;cursor:not-allowed}
            #kds-visual-builder-modal .vb-main{display:grid;grid-template-columns:208px minmax(0,1fr) 316px;min-height:0;flex:1}
            #kds-visual-builder-modal .vb-panel{min-height:0;overflow:auto;padding:12px;border-right:1px solid var(--surface-border);background:var(--bg-cream);color:var(--ink-black);contain:layout style paint}
            #kds-visual-builder-modal .vb-panel:last-child{border-right:0;border-left:1px solid var(--surface-border)}
            #kds-visual-builder-modal .vb-sec-title{font-size:10px;font-weight:800;letter-spacing:.04em;text-transform:uppercase;color:var(--ink-muted);margin:0 0 8px}
            #kds-visual-builder-modal .vb-center{position:relative;display:flex;flex-direction:column;gap:8px;min-width:0;min-height:0;overflow:hidden;padding:12px 16px;background:color-mix(in srgb,var(--ink-black) 7%,var(--bg-cream))}
            #kds-visual-builder-modal .vb-center-bar{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;font-size:10px;color:var(--ink-muted);font-variant-numeric:tabular-nums;flex-shrink:0}
            #kds-visual-builder-modal .vb-zoom-bar{display:flex;align-items:center;gap:3px;flex-shrink:0}
            #kds-visual-builder-modal .vb-zoom-bar .vb-btn{padding:3px 7px;font-size:10px;min-width:0}
            #kds-visual-builder-modal .vb-palette-grid{display:grid;grid-template-columns:1fr 1fr;gap:6px}
            #kds-visual-builder-modal .vb-palette-item{display:flex;flex-direction:column;align-items:flex-start;gap:3px;width:100%;padding:8px 9px;border:1px solid var(--surface-border);border-radius:7px;background:var(--surface-soft);color:var(--ink-black);text-align:left;font-size:10px;font-weight:700;cursor:grab;transition:border-color .14s ease,background .14s ease}
            #kds-visual-builder-modal .vb-palette-item span.ico{font-size:13px;line-height:1;opacity:.85}
            #kds-visual-builder-modal .vb-palette-item:hover{border-color:var(--accent-orange);background:color-mix(in srgb,var(--accent-orange) 12%,var(--bg-cream))}
            #kds-visual-builder-modal .vb-palette-item:active{cursor:grabbing}
            #kds-visual-builder-modal .vb-canvas-wrap{position:relative;flex:1;min-height:0;min-width:0;width:100%;overflow:auto;display:flex;padding:18px;box-sizing:border-box;user-select:none}
            #kds-visual-builder-modal .vb-canvas-stage{margin:auto;flex-shrink:0;position:relative;display:flex;align-items:center;justify-content:center}
            #kds-visual-builder-modal .vb-canvas{position:relative;width:820px;flex-shrink:0;aspect-ratio:16/9;background:var(--bg-cream);color:var(--ink-black);border:1.5px solid var(--ink-black);box-shadow:6px 6px 0 color-mix(in srgb,var(--ink-black) 24%,transparent);overflow:visible;touch-action:none;contain:layout style}
            #kds-visual-builder-modal .vb-canvas.show-grid{background-image:radial-gradient(color-mix(in srgb,var(--ink-black) 16%,transparent) 1px,transparent 1px);background-size:18px 18px}
            #kds-visual-builder-modal .vb-part{position:absolute;display:flex;align-items:center;justify-content:center;box-sizing:border-box;overflow:hidden;cursor:move;user-select:none;word-break:break-word;font-family:inherit}
            #kds-visual-builder-modal .vb-part.selected{outline:1.5px dashed color-mix(in srgb,var(--accent-orange) 72%,transparent);outline-offset:0}
            #kds-visual-builder-modal .vb-overlay-layer{position:absolute;inset:0;pointer-events:none;z-index:990}
            #kds-visual-builder-modal .vb-sel-box{position:absolute;display:none;pointer-events:none;border:2px solid var(--accent-orange);box-sizing:border-box;z-index:992}
            #kds-visual-builder-modal .vb-sel-box.is-group{border-style:solid}
            #kds-visual-builder-modal .vb-sel-badge{position:absolute;left:-2px;top:-18px;padding:1px 5px;background:var(--accent-orange);color:var(--on-accent,#fff);font:800 8px var(--font-mono);letter-spacing:.04em;border-radius:3px 3px 0 0;white-space:nowrap;pointer-events:none;display:none}
            #kds-visual-builder-modal .vb-handle{position:absolute;width:10px;height:10px;background:var(--accent-orange);border:1.5px solid var(--ink-black);border-radius:2px;box-sizing:border-box;pointer-events:auto;touch-action:none;z-index:994}
            #kds-visual-builder-modal .vb-handle[data-resize-dir="nw"]{left:-6px;top:-6px;cursor:nwse-resize}
            #kds-visual-builder-modal .vb-handle[data-resize-dir="n"]{left:50%;top:-6px;transform:translateX(-50%);cursor:ns-resize}
            #kds-visual-builder-modal .vb-handle[data-resize-dir="ne"]{right:-6px;top:-6px;cursor:nesw-resize}
            #kds-visual-builder-modal .vb-handle[data-resize-dir="e"]{right:-6px;top:50%;transform:translateY(-50%);cursor:ew-resize}
            #kds-visual-builder-modal .vb-handle[data-resize-dir="se"]{right:-6px;bottom:-6px;cursor:nwse-resize}
            #kds-visual-builder-modal .vb-handle[data-resize-dir="s"]{left:50%;bottom:-6px;transform:translateX(-50%);cursor:ns-resize}
            #kds-visual-builder-modal .vb-handle[data-resize-dir="sw"]{left:-6px;bottom:-6px;cursor:nesw-resize}
            #kds-visual-builder-modal .vb-handle[data-resize-dir="w"]{left:-6px;top:50%;transform:translateY(-50%);cursor:ew-resize}
            #kds-visual-builder-modal .vb-marquee{position:absolute;display:none;pointer-events:none;z-index:995;border:1.5px dashed var(--accent-orange);background:color-mix(in srgb,var(--accent-orange) 14%,transparent);box-sizing:border-box}
            #kds-visual-builder-modal .vb-guide{position:absolute;pointer-events:none;z-index:999;background:var(--accent-orange);opacity:.85}
            #kds-visual-builder-modal .vb-guide-x{top:0;bottom:0;width:1px}
            #kds-visual-builder-modal .vb-guide-y{left:0;right:0;height:1px}
            #kds-visual-builder-modal .vb-empty-overlay{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:24px;text-align:center;pointer-events:auto;z-index:5}
            #kds-visual-builder-modal .vb-tpl-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:8px;width:min(680px,96%)}
            #kds-visual-builder-modal .vb-tpl-card{border:1px solid var(--surface-border);border-radius:8px;padding:10px;background:var(--surface-soft);color:var(--ink-black);text-align:left;cursor:pointer;display:grid;gap:3px;transition:border-color .14s ease,transform .14s ease}
            #kds-visual-builder-modal .vb-tpl-card:hover{border-color:var(--accent-orange);transform:translateY(-1px)}
            #kds-visual-builder-modal .vb-tpl-bar{position:fixed;inset:0;z-index:12040;background:rgba(12,12,18,.55);display:flex;align-items:center;justify-content:center;padding:16px}
            #kds-visual-builder-modal .vb-tpl-dialog{width:min(760px,96vw);background:var(--bg-cream);color:var(--ink-black);border:1.5px solid var(--ink-black);border-radius:12px;padding:18px;box-shadow:8px 8px 0 rgba(0,0,0,.35);display:grid;gap:12px}
            #kds-visual-builder-modal .vb-field{display:grid;gap:3px;margin:0 0 8px}
            #kds-visual-builder-modal .vb-field label{font-size:10px;font-weight:700;color:var(--ink-muted)}
            #kds-visual-builder-modal .vb-field input,#kds-visual-builder-modal .vb-field textarea,#kds-visual-builder-modal .vb-field select{width:100%;min-width:0;padding:6px 7px;border:1px solid var(--surface-border);border-radius:6px;background:color-mix(in srgb,var(--ink-black) 6%,var(--bg-cream));color:var(--ink-black);font:11px system-ui,sans-serif;font-variant-numeric:tabular-nums}
            #kds-visual-builder-modal .vb-field select option{background:var(--bg-cream);color:var(--ink-black)}
            #kds-visual-builder-modal .vb-field input[type=color]{height:30px;padding:2px;background:var(--bg-cream);cursor:pointer}
            #kds-visual-builder-modal .vb-field input[type=checkbox]{width:15px;height:15px}
            #kds-visual-builder-modal .vb-row2{display:grid;grid-template-columns:1fr 1fr;gap:6px}
            #kds-visual-builder-modal .vb-row4{display:grid;grid-template-columns:repeat(4,1fr);gap:5px}
            #kds-visual-builder-modal .vb-var-chip{border:1px solid var(--surface-border);border-radius:5px;background:var(--surface-soft);color:var(--ink-black);font:700 9px var(--font-mono);padding:2px 6px;cursor:pointer}
            #kds-visual-builder-modal .vb-var-chip:hover{border-color:var(--accent-orange)}
            #kds-visual-builder-modal .vb-action-card{border:1px solid var(--surface-border);border-radius:8px;padding:8px;background:var(--surface-soft);display:grid;gap:6px;margin-bottom:8px}
            #kds-visual-builder-modal .vb-group-banner{display:flex;align-items:center;justify-content:space-between;gap:6px;padding:6px 8px;margin-bottom:10px;border:1px solid var(--surface-border);border-radius:7px;background:var(--surface-soft);font-size:10px}
            #kds-visual-builder-modal .vb-group-tag{font:700 8px var(--font-mono);padding:1px 4px;border:1px solid var(--surface-border);border-radius:3px;color:var(--ink-muted);flex-shrink:0}
            #kds-visual-builder-modal .vb-member-btn{display:flex;align-items:center;justify-content:space-between;gap:6px;width:100%;padding:5px 7px;border:1px solid var(--surface-border);border-radius:6px;background:var(--surface-soft);color:var(--ink-black);font-size:10px;text-align:left;cursor:pointer}
            #kds-visual-builder-modal .vb-member-btn:hover{border-color:var(--accent-orange)}
            #kds-visual-builder-modal .vb-var-input{border:1px solid var(--surface-border);border-radius:6px;background:color-mix(in srgb,var(--ink-black) 6%,var(--bg-cream));color:var(--ink-black);padding:6px;font-size:11px}
            #kds-visual-builder-modal .vb-var-row{display:flex;align-items:center;justify-content:space-between;gap:4px;font-size:10px;border:1px solid var(--surface-border);border-radius:6px;background:var(--surface-soft);color:var(--ink-black);padding:5px 7px;font-variant-numeric:tabular-nums}
            #kds-visual-builder-modal .vb-var-row button{background:transparent;border:0;color:var(--ink-muted);font-weight:700;cursor:pointer;padding:0 3px}
            #kds-visual-builder-modal .vb-var-row button:hover{color:var(--danger-ink,#D92626)}
            #kds-visual-builder-modal .vb-muted{font-size:10px;color:var(--ink-muted);line-height:1.45}
            #kds-visual-builder-modal .vb-inspector-kicker{color:var(--accent-orange-ink,var(--accent-orange));font-size:10px;font-weight:800;letter-spacing:.04em}
            #kds-visual-builder-modal .vb-layer{display:flex;align-items:center;gap:4px;padding:5px 6px;border:1px solid var(--surface-border);border-radius:6px;background:var(--surface-soft);color:var(--ink-black);font-size:10px;cursor:pointer}
            #kds-visual-builder-modal .vb-layer.active{border-color:var(--accent-orange);background:color-mix(in srgb,var(--accent-orange) 15%,var(--bg-cream))}
            #kds-visual-builder-modal .vb-layer-btn{border:0;background:transparent;color:var(--ink-muted);font-size:11px;cursor:pointer;padding:1px 3px;border-radius:3px}
            #kds-visual-builder-modal .vb-layer-btn:hover:not(:disabled){color:var(--ink-black);background:color-mix(in srgb,var(--ink-black) 10%,transparent)}
            #kds-visual-builder-modal .vb-layer-btn:disabled{opacity:.3;cursor:not-allowed}
            #kds-visual-builder-modal .vb-footer{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:7px 14px;border-top:1px solid var(--surface-border);background:var(--bg-cream);font-size:10px;color:var(--ink-muted)}
            #kds-visual-builder-modal .vb-hidden{display:none!important}
            @media(max-width:960px){#kds-visual-builder-modal .vb-main{grid-template-columns:150px minmax(0,1fr)}#kds-visual-builder-modal .vb-panel:last-child{grid-column:1/-1;max-height:260px;border-left:0;border-top:1px solid var(--surface-border)}}
          `;
          document.head.appendChild(builderStyle);

          const modal = document.createElement('div');
          modal.id = 'kds-visual-builder-modal'; modal.setAttribute('role','dialog'); modal.setAttribute('aria-modal','true'); modal.setAttribute('aria-label','Visual Component Builder');
          const win = document.createElement('section'); win.className = 'vb-window';
          win.innerHTML = `
            <header class="vb-header">
              <div style="min-width:130px;flex-shrink:0">
                <div style="font-size:13px;font-weight:800;line-height:1.15">Component Builder</div>
                <div class="vb-muted" style="font-size:9px">Matches active deck theme</div>
              </div>
              <input id="vb-name" aria-label="Component name" value="Custom Block" placeholder="Component name" style="width:162px;flex-shrink:0">
              <input id="vb-type" type="hidden" value="visual-custom-block">
              <div style="display:flex;align-items:center;gap:4px;flex-shrink:0">
                <input id="vb-width" aria-label="Width" type="number" min="240" max="1280" value="800" style="width:60px" title="Width (px)">
                <span class="vb-muted">×</span>
                <input id="vb-height" aria-label="Height" type="number" min="160" max="720" value="450" style="width:60px" title="Height (px)">
              </div>
              <div style="display:flex;align-items:center;gap:5px;margin-left:auto;flex-shrink:0">
                <button type="button" class="vb-btn" id="vb-templates" title="Start from a ready-made template">Templates</button>
                <button type="button" class="vb-btn" id="vb-undo" title="Undo (Ctrl+Z)" disabled>Undo</button>
                <button type="button" class="vb-btn" id="vb-redo" title="Redo (Ctrl+Y)" disabled>Redo</button>
                <button type="button" class="vb-btn" id="vb-group" title="Group selected parts (Ctrl+G)" disabled>Group</button>
                <button type="button" class="vb-btn" id="vb-ungroup" title="Ungroup selected parts (Ctrl+Shift+G)" disabled>Ungroup</button>
                <button type="button" class="vb-btn active" id="vb-snap" title="Toggle snap-to-guides and dot grid">Snap</button>
                <button type="button" class="vb-btn" id="vb-preview">Preview</button>
                <button type="button" class="vb-btn primary" id="vb-save">Save component</button>
                <button type="button" class="vb-btn" id="vb-close">Close</button>
              </div>
            </header>
            <main class="vb-main">
              <aside class="vb-panel">
                <div class="vb-sec-title">Parts</div>
                <div class="vb-palette-grid">
                  <button class="vb-palette-item" draggable="true" data-add="text"><span class="ico">T</span>Text</button>
                  <button class="vb-palette-item" draggable="true" data-add="button"><span class="ico">▣</span>Button</button>
                  <button class="vb-palette-item" draggable="true" data-add="card"><span class="ico">▤</span>Card</button>
                  <button class="vb-palette-item" draggable="true" data-add="badge"><span class="ico">●</span>Badge</button>
                  <button class="vb-palette-item" draggable="true" data-add="input"><span class="ico">⌨</span>Input</button>
                  <button class="vb-palette-item" draggable="true" data-add="slider"><span class="ico">⊶</span>Slider</button>
                  <button class="vb-palette-item" draggable="true" data-add="progress"><span class="ico">▰</span>Progress</button>
                  <button class="vb-palette-item" draggable="true" data-add="toggle"><span class="ico">◉</span>Toggle</button>
                  <button class="vb-palette-item" draggable="true" data-add="shape"><span class="ico">◆</span>Shape</button>
                  <button class="vb-palette-item" draggable="true" data-add="divider"><span class="ico">―</span>Divider</button>
                  <button class="vb-palette-item" draggable="true" data-add="image" style="grid-column:1/-1;flex-direction:row;align-items:center;gap:8px"><span class="ico">▧</span>Image (upload or URL)</button>
                </div>
                <div class="vb-sec-title" style="margin-top:16px">Variables</div>
                <div id="vb-vars-list" class="grid gap-1"></div>
                <div class="vb-row2" style="margin-top:6px">
                  <input id="vb-var-name" placeholder="score" aria-label="New variable name" class="vb-var-input min-w-0">
                  <input id="vb-var-value" placeholder="0" aria-label="Initial value" class="vb-var-input min-w-0">
                </div>
                <button type="button" id="vb-add-var" class="vb-btn mt-1 w-full">+ Add variable</button>
                <div class="vb-muted" style="margin-top:6px">Use <span style="font-family:var(--font-mono);font-weight:700">{{name}}</span> in any text or label to show a live variable value.</div>
              </aside>
              <section class="vb-center">
                <div class="vb-center-bar">
                  <span id="vb-canvas-label">800 × 450</span>
                  <div class="vb-zoom-bar" aria-label="Canvas zoom">
                    <button type="button" class="vb-btn" id="vb-zoom-out" title="Zoom out (Ctrl+-)">−</button>
                    <button type="button" class="vb-btn" id="vb-zoom-reset" title="Reset zoom to 100% (Ctrl+0)">100%</button>
                    <button type="button" class="vb-btn" id="vb-zoom-in" title="Zoom in (Ctrl++)">+</button>
                    <button type="button" class="vb-btn" id="vb-zoom-fit" title="Fit canvas to window">Fit</button>
                  </div>
                  <span id="vb-mode-label">Edit mode · Drag to select or move</span>
                </div>
                <div class="vb-canvas-wrap" id="vb-canvas-wrap">
                  <div class="vb-canvas-stage" id="vb-canvas-stage">
                    <div id="vb-canvas" class="vb-canvas show-grid" aria-label="Component design canvas"></div>
                  </div>
                </div>
                <div class="vb-muted" style="text-align:center;flex-shrink:0">Ctrl+Z/Y undo/redo · Ctrl+C/X/V/D copy/cut/paste/dup · Ctrl+G/Shift+G group/ungroup · Ctrl+A all · Double-click group member · Ctrl+Wheel zoom</div>
              </section>
              <aside class="vb-panel">
                <div class="vb-sec-title">Properties</div>
                <div id="vb-inspector" class="vb-muted">Select a part on the canvas or in Layers to customize it.</div>
                <div class="vb-sec-title" style="margin-top:16px">Layers</div>
                <div id="vb-layers" class="grid gap-1"></div>
              </aside>
            </main>
            <footer class="vb-footer">
              <span id="vb-status">Ready.</span>
              <span id="vb-count-info" style="font-variant-numeric:tabular-nums">0 parts</span>
            </footer>
            <input id="vb-img-upload" type="file" accept="image/*" class="vb-hidden" />
          `;
          modal.appendChild(win); document.body.appendChild(modal);

          const $ = selector => win.querySelector(selector);
          const canvas = $('#vb-canvas'), canvasWrap = $('#vb-canvas-wrap'), inspector = $('#vb-inspector'), layers = $('#vb-layers');
          const imgUploadInput = $('#vb-img-upload');
          let model = null, selectedIds = new Set(), primarySelectedId = null, focusedPartInGroup = false;
          let preview = false, previewRuntime = null, dragState = null, editingType = null;
          let snapEnabled = true, activeGuides = [];
          let undoStack = [], redoStack = [], uploadTargetPartId = null, templateModal = null;
          let vbClipboard = [], pasteCount = 0;
          let canvasZoom = 1, canvasBaseWidth = 820;
          let partNodes = new Map(), layerRows = new Map(), headingNode = null;
          let overlayLayerEl = null, selectionBoxEl = null, selectionBadgeEl = null, marqueeBoxEl = null, guideLayerEl = null;
          let guidePool = [], dragRaf = 0, pendingDragEvent = null, dragSnapSiblings = null, activeListenersBound = false;

          const uidLocal = (prefix = 'part') => `${prefix}-${Math.random().toString(36).slice(2,9)}`;
          const clampLocal = (v,min,max) => Math.max(min,Math.min(max,Number(v)||0));
          const status = (message, error=false) => { $('#vb-status').textContent=String(message); $('#vb-status').style.color=error?'var(--danger-ink,#D92626)':'var(--ink-muted)'; };
          const clonePartFast = (part) => {
            if (!part || typeof part !== 'object') return part;
            const copy = { ...part };
            if (Array.isArray(part.actions)) copy.actions = part.actions.map(a => ({ ...a }));
            return copy;
          };
          const cloneModelFast = (m) => {
            if (!m || typeof m !== 'object') return null;
            return {
              ...m,
              variables: Array.isArray(m.variables) ? m.variables.map(v => ({ ...v })) : [],
              elements: Array.isArray(m.elements) ? m.elements.map(clonePartFast) : [],
            };
          };
          const snapshotModel = () => model ? cloneModelFast(model) : null;
          const getVarsMap = () => {
            const varsMap = {};
            (model?.variables || []).forEach(v => { varsMap[v.name] = v.value; });
            return varsMap;
          };
          const getSelectedParts = () => model ? model.elements.filter(item => selectedIds.has(item.id)) : [];
          const getSharedGroupId = (parts) => {
            if (!parts || parts.length < 2) return null;
            const gid = parts[0]?.groupId;
            if (!gid) return null;
            return parts.every(p => p.groupId === gid) ? gid : null;
          };
          const hasAnyGroupedSelected = (parts) => (parts || []).some(p => !!p.groupId);
          const syncToolbarSelectionState = () => {
            const selParts = getSelectedParts();
            const shared = getSharedGroupId(selParts);
            const grpBtn = $('#vb-group');
            const ungrpBtn = $('#vb-ungroup');
            if (grpBtn) grpBtn.disabled = preview || selParts.length < 2 || !!shared;
            if (ungrpBtn) ungrpBtn.disabled = preview || !hasAnyGroupedSelected(selParts);
          };
          const ensureOverlayLayer = () => {
            if (!overlayLayerEl) {
              overlayLayerEl = document.createElement('div');
              overlayLayerEl.className = 'vb-overlay-layer';
              selectionBoxEl = document.createElement('div');
              selectionBoxEl.className = 'vb-sel-box';
              selectionBadgeEl = document.createElement('div');
              selectionBadgeEl.className = 'vb-sel-badge';
              selectionBoxEl.appendChild(selectionBadgeEl);
              ['nw','n','ne','e','se','s','sw','w'].forEach(dir => {
                const h = document.createElement('span');
                h.className = 'vb-handle';
                h.dataset.resizeDir = dir;
                h.setAttribute('aria-label', `Resize ${dir}`);
                selectionBoxEl.appendChild(h);
              });
              marqueeBoxEl = document.createElement('div');
              marqueeBoxEl.className = 'vb-marquee';
              guideLayerEl = document.createElement('div');
              guideLayerEl.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:999';
              overlayLayerEl.append(selectionBoxEl, marqueeBoxEl, guideLayerEl);
            }
            return overlayLayerEl;
          };
          const applyZoom = (nextZoom) => {
            canvasZoom = Math.round(clampLocal(nextZoom, 0.25, 2.5) * 100) / 100;
            const w = Math.round(canvasBaseWidth * canvasZoom);
            canvas.style.width = `${w}px`;
            const resetBtn = $('#vb-zoom-reset');
            if (resetBtn) resetBtn.textContent = `${Math.round(canvasZoom * 100)}%`;
          };
          const fitZoom = () => {
            if (!canvasWrap || !model) { applyZoom(1); return; }
            const availW = Math.max(240, canvasWrap.clientWidth - 48);
            const availH = Math.max(160, canvasWrap.clientHeight - 48);
            const ratio = model.height / Math.max(1, model.width);
            const fitW = Math.min(availW, availH / Math.max(0.05, ratio));
            applyZoom(clampLocal(fitW / canvasBaseWidth, 0.25, 2.0));
          };
          const syncGuideElements = (guides) => {
            if (!guideLayerEl) return;
            const list = Array.isArray(guides) ? guides : [];
            while (guidePool.length < list.length) {
              const line = document.createElement('div');
              line.className = 'vb-guide';
              guideLayerEl.appendChild(line);
              guidePool.push(line);
            }
            for (let i = 0; i < guidePool.length; i++) {
              const line = guidePool[i];
              if (i >= list.length) { line.style.display = 'none'; continue; }
              const g = list[i];
              line.style.display = 'block';
              if (g.axis === 'x') {
                line.className = 'vb-guide vb-guide-x';
                line.style.left = (g.pos / model.width * 100) + '%';
                line.style.top = '';
              } else {
                line.className = 'vb-guide vb-guide-y';
                line.style.top = (g.pos / model.height * 100) + '%';
                line.style.left = '';
              }
            }
          };
          const syncSelectionOverlay = () => {
            ensureOverlayLayer();
            if (!model || preview) {
              selectionBoxEl.style.display = 'none';
              marqueeBoxEl.style.display = 'none';
              syncToolbarSelectionState();
              return;
            }
            partNodes.forEach((node, id) => node.classList.toggle('selected', selectedIds.has(id)));
            layerRows.forEach((entry, id) => entry.row.classList.toggle('active', selectedIds.has(id)));
            const selParts = getSelectedParts();
            if (!selParts.length) {
              selectionBoxEl.style.display = 'none';
              syncToolbarSelectionState();
              return;
            }
            const bounds = VBH.computeSelectionBounds(selParts);
            if (!bounds) {
              selectionBoxEl.style.display = 'none';
              syncToolbarSelectionState();
              return;
            }
            selectionBoxEl.style.display = 'block';
            selectionBoxEl.style.left = (bounds.x / model.width * 100) + '%';
            selectionBoxEl.style.top = (bounds.y / model.height * 100) + '%';
            selectionBoxEl.style.width = (bounds.w / model.width * 100) + '%';
            selectionBoxEl.style.height = (bounds.h / model.height * 100) + '%';
            const sharedGroup = getSharedGroupId(selParts);
            selectionBoxEl.classList.toggle('is-group', !!sharedGroup);
            if (sharedGroup) {
              selectionBadgeEl.style.display = 'block';
              selectionBadgeEl.textContent = `GROUP · ${selParts.length}`;
            } else if (selParts.length > 1) {
              selectionBadgeEl.style.display = 'block';
              selectionBadgeEl.textContent = `${selParts.length} PARTS`;
            } else {
              selectionBadgeEl.style.display = 'none';
            }
            syncToolbarSelectionState();
          };
          const syncPosInputs = () => {
            const selParts = getSelectedParts();
            if (!selParts.length) return;
            const target = selParts.length === 1 ? selParts[0] : VBH.computeSelectionBounds(selParts);
            if (!target) return;
            ['x', 'y', 'w', 'h'].forEach(k => {
              const inp = inspector.querySelector(`[data-vb-prop="${k}"]`);
              if (inp && document.activeElement !== inp) inp.value = String(Math.round(target[k] ?? 0));
            });
            if (selParts.length === 1) {
              const fsInp = inspector.querySelector('[data-vb-prop="fontSize"]');
              if (fsInp && document.activeElement !== fsInp) fsInp.value = String(selParts[0].fontSize ?? '');
            }
          };
          const patchHeading = () => {
            if (!model) return;
            const varsMap = getVarsMap();
            if (!model.title && !model.subtitle) {
              if (headingNode) { headingNode.remove(); headingNode = null; }
              return;
            }
            if (!headingNode) {
              headingNode = document.createElement('div');
              headingNode.style.cssText = 'position:absolute;left:2%;right:2%;top:2%;z-index:2;pointer-events:none;padding:4px 8px;background:color-mix(in srgb,var(--bg-cream) 90%,transparent);color:var(--ink-black);border-radius:6px;';
              canvas.prepend(headingNode);
            }
            headingNode.replaceChildren();
            if (model.title) { const t = document.createElement('div'); t.textContent = interpText(model.title, varsMap); t.style.cssText = 'font-size:15px;font-weight:800;line-height:1.2'; headingNode.appendChild(t); }
            if (model.subtitle) { const s = document.createElement('div'); s.textContent = interpText(model.subtitle, varsMap); s.style.cssText = 'font-size:11px;color:var(--ink-muted)'; headingNode.appendChild(s); }
          };
          const patchLayerLabel = (p) => {
            const entry = p && layerRows.get(p.id);
            if (!entry) return;
            const niceName = p.type[0].toUpperCase() + p.type.slice(1);
            entry.label.textContent = `${niceName}${p.text ? ': ' + p.text : p.placeholder ? ': ' + p.placeholder : ''}`;
          };
          const patchPartPosition = (p) => {
            const node = p && partNodes.get(p.id);
            if (!node) return;
            node.style.left = (Number(p.x || 0) / model.width * 100) + '%';
            node.style.top = (Number(p.y || 0) / model.height * 100) + '%';
            node.style.width = (Number(p.w || 100) / model.width * 100) + '%';
            node.style.height = (Number(p.h || 40) / model.height * 100) + '%';
          };
          const patchPartPositionAndFont = (p) => {
            const node = p && partNodes.get(p.id);
            if (!node) return;
            node.style.left = (Number(p.x || 0) / model.width * 100) + '%';
            node.style.top = (Number(p.y || 0) / model.height * 100) + '%';
            node.style.width = (Number(p.w || 100) / model.width * 100) + '%';
            node.style.height = (Number(p.h || 40) / model.height * 100) + '%';
            if (p.type !== 'divider' && p.type !== 'image' && Number.isFinite(Number(p.fontSize))) {
              node.style.fontSize = `${Math.max(8, Math.min(96, Number(p.fontSize)))}px`;
            }
          };
          const patchPartNode = (p) => {
            if (preview) { renderPreview(); return; }
            const node = p && partNodes.get(p.id);
            if (!node) { drawCanvasOnly(); return; }
            node.style.opacity = p.hidden ? '.45' : '1';
            applyPartBoxStyle(node, p, model.width, model.height);
            const varsMap = getVarsMap();
            if (p.type === 'image') {
              const src = String(p.src || '');
              const ok = /^https?:\/\//i.test(src) || /^data:image\/(?:png|jpeg|jpg|gif|webp);/i.test(src);
              const existingImg = node.querySelector('img');
              if (ok && existingImg && existingImg.dataset.vbSrc === src) {
                existingImg.alt = String(p.alt || '');
                syncSelectionOverlay();
                return;
              }
            }
            node.replaceChildren();
            renderPartInnerVisual(node, p, varsMap, false, null, null);
            syncSelectionOverlay();
          };
          const setSelection = (ids, opts = {}) => {
            const valid = new Set(model ? model.elements.map(x => x.id) : []);
            selectedIds = new Set();
            for (const id of (ids || [])) {
              if (valid.has(id)) selectedIds.add(id);
            }
            focusedPartInGroup = !!opts.focused;
            if (opts.primary && selectedIds.has(opts.primary)) primarySelectedId = opts.primary;
            else primarySelectedId = selectedIds.size ? selectedIds.values().next().value : null;
            syncSelectionOverlay();
            if (opts.rebuildInspector !== false) renderInspector();
          };
          const selectPartOnly = (nextId, opts = {}) => {
            if (!nextId) { setSelection([], opts); return; }
            setSelection([nextId], { primary: nextId, focused: !!opts.focused, rebuildInspector: opts.rebuildInspector });
          };
          const unbindActiveDragListeners = () => {
            if (!activeListenersBound) return;
            activeListenersBound = false;
            window.removeEventListener('pointermove', handleCanvasPointerMove);
            window.removeEventListener('pointerup', handleCanvasPointerUp);
            window.removeEventListener('pointercancel', handleCanvasPointerUp);
          };
          const bindActiveDragListeners = () => {
            if (activeListenersBound) return;
            activeListenersBound = true;
            window.addEventListener('pointermove', handleCanvasPointerMove);
            window.addEventListener('pointerup', handleCanvasPointerUp);
            window.addEventListener('pointercancel', handleCanvasPointerUp);
          };
          const pruneSelection = () => {
            if (!model) { selectedIds.clear(); primarySelectedId = null; return; }
            const valid = new Set(model.elements.map(x => x.id));
            selectedIds = new Set([...selectedIds].filter(id => valid.has(id)));
            if (!primarySelectedId || !selectedIds.has(primarySelectedId)) {
              primarySelectedId = selectedIds.size ? selectedIds.values().next().value : null;
            }
          };
          const closeBuilder = () => {
            closeTemplateModal();
            unbindActiveDragListeners();
            if (dragRaf) { cancelAnimationFrame(dragRaf); dragRaf = 0; }
            pendingDragEvent = null;
            dragState = null;
            dragSnapSiblings = null;
            activeGuides = [];
            syncGuideElements([]);
            if (marqueeBoxEl) marqueeBoxEl.style.display = 'none';
            if (selectionBoxEl) selectionBoxEl.style.display = 'none';
            partNodes.clear();
            layerRows.clear();
            headingNode = null;
            undoStack = [];
            redoStack = [];
            syncHistoryBtns();
            modal.classList.remove('open');
            editingType = null;
          };
          const syncHistoryBtns = () => {
            $('#vb-undo').disabled = !undoStack.length;
            $('#vb-redo').disabled = !redoStack.length;
          };
          const pushUndo = () => {
            const snap = snapshotModel();
            if (!snap) return;
            undoStack.push(snap);
            if (undoStack.length > 40) undoStack.shift();
            redoStack = [];
            syncHistoryBtns();
          };
          const undo = () => {
            if (!undoStack.length) return;
            redoStack.push(snapshotModel());
            model = undoStack.pop();
            pruneSelection();
            $('#vb-name').value = model.name; $('#vb-width').value = model.width; $('#vb-height').value = model.height;
            syncHistoryBtns(); syncVariables(); draw(); status('Undid last change.');
          };
          const redo = () => {
            if (!redoStack.length) return;
            undoStack.push(snapshotModel());
            model = redoStack.pop();
            pruneSelection();
            $('#vb-name').value = model.name; $('#vb-width').value = model.width; $('#vb-height').value = model.height;
            syncHistoryBtns(); syncVariables(); draw(); status('Redid change.');
          };

          const existingTypes = () => window.KineticComponents.list().map(item => item.type);
          const syncUniqueSlug = () => {
            if (editingType) { model.type = editingType; $('#vb-type').value = editingType; return; }
            model.type = VBH.slugifyComponentType(model.name, existingTypes(), null);
            $('#vb-type').value = model.type;
          };

          const getPartColorCss = (p, kind) => {
            if (kind === 'bg') return resolveRoleCss(p.bgRole, p.bg === 'transparent' ? 'transparent' : (p.bg || 'var(--surface-soft)'));
            if (kind === 'color') return resolveRoleCss(p.colorRole, p.color || 'var(--ink-black)');
            if (kind === 'border') return resolveRoleCss(p.borderRole, p.border || 'var(--surface-border)');
            return 'transparent';
          };

          const defaultPart = (type, x=260, y=170) => {
            const common = {
              id: uidLocal('part'), type, x, y, w: 220, h: 60,
              text: 'Text', color: '#121212', bg: '#F3EDE2', border: '#121212',
              colorRole: 'ink', bgRole: 'surface-soft', borderRole: 'ink',
              fontSize: 18, bold: false, align: 'center', radius: 9, borderWidth: 1.5,
              placeholder: 'Type here', min: 0, max: 100, value: 40, bind: '', src: '', alt: '', hidden: false
            };
            if (type === 'text') return { ...common, w: 320, h: 52, text: 'Your text here', fontSize: 28, bold: true, align: 'left', bg: 'transparent', bgRole: 'transparent', borderWidth: 0 };
            if (type === 'button') return { ...common, w: 190, h: 52, text: 'Click me', bgRole: 'accent', colorRole: 'on-accent', borderRole: 'ink', fontSize: 15, bold: true, actions: [{ type: 'message', value: 'Button clicked!', target: '', variable: '', amount: 1, condition: 'always', conditionVariable: '', conditionValue: '' }] };
            if (type === 'card') return { ...common, w: 340, h: 190, text: 'Card content', align: 'left', bgRole: 'surface', colorRole: 'ink', borderRole: 'ink', fontSize: 16, radius: 12 };
            if (type === 'input') return { ...common, w: 260, h: 46, text: '', value: '', placeholder: 'Enter your answer', bgRole: 'surface', borderRole: 'ink', align: 'left', fontSize: 14 };
            if (type === 'slider') return { ...common, w: 300, h: 68, text: 'Adjust value', min: 0, max: 100, value: 40, bgRole: 'surface-soft', colorRole: 'accent', borderRole: 'border', fontSize: 13, bold: true };
            if (type === 'progress') return { ...common, w: 320, h: 44, text: 'Progress', min: 0, max: 100, value: 60, bgRole: 'surface-soft', colorRole: 'accent', borderRole: 'ink', fontSize: 12, bold: true, radius: 10 };
            if (type === 'toggle') return { ...common, w: 176, h: 42, text: 'Enabled', value: true, bgRole: 'surface-soft', colorRole: 'accent', borderRole: 'border', borderWidth: 1, fontSize: 13, bold: true, radius: 99, actions: [] };
            if (type === 'badge') return { ...common, w: 130, h: 32, text: 'NEW', bgRole: 'ink', colorRole: 'surface', borderRole: 'ink', borderWidth: 0, fontSize: 11, bold: true, radius: 99 };
            if (type === 'shape') return { ...common, w: 180, h: 110, text: '', shapeKind: 'rounded', bgRole: 'surface-soft', colorRole: 'ink', borderRole: 'ink', borderWidth: 2, radius: 12 };
            if (type === 'divider') return { ...common, w: 320, h: 4, text: '', orientation: 'horizontal', bgRole: 'border', borderRole: 'border', borderWidth: 0, radius: 99 };
            if (type === 'image') return { ...common, w: 260, h: 160, text: '', src: '', alt: 'Image', bgRole: 'surface-soft', borderRole: 'border', borderWidth: 1.5, radius: 10 };
            return common;
          };

          function selectedPart() {
            if (selectedIds.size !== 1) return null;
            const onlyId = selectedIds.values().next().value;
            return model?.elements.find(item => item.id === onlyId) || null;
          }
          function countVarUsage(varName) {
            let n = 0;
            const re = new RegExp(`\\{\\{\\s*${varName}\\s*\\}\\}`);
            (model?.elements || []).forEach(p => {
              if (p.bind === varName) n++;
              if (typeof p.text === 'string' && p.text.includes('{{') && re.test(p.text)) n++;
              normActionList(p).forEach(a => {
                if (a.variable === varName) n++;
                if (a.condition !== 'always' && a.conditionVariable === varName) n++;
              });
            });
            return n;
          }

          function findFreePartPosition(part) {
            const margin = 24, gap = 14;
            const maxX = Math.max(margin, model.width - part.w - margin);
            const maxY = Math.max(margin, model.height - part.h - margin);
            const stepX = Math.max(24, part.w + gap);
            const stepY = Math.max(24, part.h + gap);
            for (let row = 0, y = margin; y <= maxY + 1; row++, y = margin + row * stepY) {
              for (let col = 0, x = margin; x <= maxX + 1; col++, x = margin + col * stepX) {
                const collides = model.elements.some(other =>
                  x < other.x + other.w + gap && x + part.w + gap > other.x &&
                  y < other.y + other.h + gap && y + part.h + gap > other.y
                );
                if (!collides) return { x, y };
              }
            }
            const offset = (model.elements.length % 8) * 20;
            return { x: clampLocal(margin + offset, 0, maxX), y: clampLocal(margin + offset, 0, maxY) };
          }

          function addPart(type, x, y) {
            pushUndo();
            const p = defaultPart(type, 0, 0);
            const pos = (Number.isFinite(x) && Number.isFinite(y)) ? { x, y } : findFreePartPosition(p);
            p.x = Math.round(clampLocal(pos.x, 0, Math.max(0, model.width - p.w)));
            p.y = Math.round(clampLocal(pos.y, 0, Math.max(0, model.height - p.h)));
            model.elements.push(p);
            selectedIds = new Set([p.id]);
            primarySelectedId = p.id;
            focusedPartInGroup = false;
            draw(); status(`Added ${type}.`);
          }

          function selectAllParts() {
            if (preview || !model?.elements.length) return;
            setSelection(model.elements.map(p => p.id), { focused: false });
            status(`Selected all ${model.elements.length} part(s).`);
          }

          function groupSelected() {
            const selParts = getSelectedParts();
            if (selParts.length < 2) return;
            pushUndo();
            const gid = uidLocal('grp');
            selParts.forEach(p => { p.groupId = gid; });
            focusedPartInGroup = false;
            drawLayers();
            syncSelectionOverlay();
            renderInspector();
            status(`Grouped ${selParts.length} parts.`);
          }

          function ungroupSelected() {
            const selParts = getSelectedParts();
            const gids = new Set(selParts.map(p => p.groupId).filter(Boolean));
            if (!gids.size) return;
            pushUndo();
            let count = 0;
            model.elements.forEach(p => {
              if (p.groupId && gids.has(p.groupId)) {
                delete p.groupId;
                count++;
              }
            });
            focusedPartInGroup = false;
            drawLayers();
            syncSelectionOverlay();
            renderInspector();
            status(`Ungrouped ${count} parts.`);
          }

          function copySelected(silent = false) {
            const selParts = getSelectedParts();
            if (!selParts.length) return false;
            vbClipboard = selParts.map(clonePartFast);
            pasteCount = 0;
            if (!silent) status(`Copied ${selParts.length} part${selParts.length === 1 ? '' : 's'}.`);
            return true;
          }

          function cutSelected() {
            if (!copySelected(true)) return;
            const n = vbClipboard.length;
            deleteSelectedParts(true);
            status(`Cut ${n} part${n === 1 ? '' : 's'}.`);
          }

          function pasteClipboard() {
            if (!vbClipboard.length || !model) return;
            pushUndo();
            pasteCount++;
            const step = pasteCount * 20;
            const clones = VBH.clonePartsWithRemap(vbClipboard, step, step, model.width, model.height, uidLocal);
            model.elements.push(...clones);
            selectedIds = new Set(clones.map(c => c.id));
            primarySelectedId = clones[0]?.id || null;
            focusedPartInGroup = false;
            draw();
            status(`Pasted ${clones.length} part${clones.length === 1 ? '' : 's'}.`);
          }

          function duplicateSelectedParts() {
            const selParts = getSelectedParts();
            if (!selParts.length) return;
            pushUndo();
            const clones = VBH.clonePartsWithRemap(selParts, 20, 20, model.width, model.height, uidLocal);
            model.elements.push(...clones);
            selectedIds = new Set(clones.map(c => c.id));
            primarySelectedId = clones[0]?.id || null;
            focusedPartInGroup = false;
            draw();
            status(`Duplicated ${clones.length} part${clones.length === 1 ? '' : 's'}.`);
          }

          function deleteSelectedParts(silent = false) {
            if (!selectedIds.size) return;
            const removedSet = new Set(selectedIds);
            pushUndo();
            model.elements = model.elements.filter(x => !removedSet.has(x.id));
            model.elements.forEach(item => {
              const acts = normActionList(item);
              if (acts.length) {
                item.actions = acts.map(a => removedSet.has(a.target) ? { ...a, type: 'none', target: '' } : a);
                delete item.action;
              }
            });
            selectedIds.clear();
            primarySelectedId = null;
            focusedPartInGroup = false;
            draw();
            if (!silent) status(`Removed ${removedSet.size} part${removedSet.size === 1 ? '' : 's'}.`);
          }

          function moveLayer(id, dir) {
            const idx = model.elements.findIndex(x => x.id === id);
            if (idx < 0) return;
            const target = dir === 'up' ? idx + 1 : dir === 'down' ? idx - 1 : dir === 'front' ? model.elements.length - 1 : 0;
            if (target < 0 || target >= model.elements.length || target === idx) return;
            pushUndo();
            const [item] = model.elements.splice(idx, 1);
            model.elements.splice(target, 0, item);
            draw(); status('Updated layer order.');
          }

          function applyTemplate(tpl) {
            const doApply = () => {
              pushUndo();
              const fresh = JSON.parse(JSON.stringify(tpl.model));
              model.name = editingType ? model.name : fresh.name;
              model.width = fresh.width;
              model.height = fresh.height;
              model.title = fresh.title || '';
              model.subtitle = fresh.subtitle || '';
              model.variables = fresh.variables || [];
              model.elements = fresh.elements || [];
              if (!editingType) syncUniqueSlug();
              const firstGroup = model.elements[0]?.groupId;
              if (firstGroup) {
                selectedIds = new Set(model.elements.filter(p => p.groupId === firstGroup).map(p => p.id));
                primarySelectedId = model.elements[0]?.id || null;
              } else {
                selectedIds = model.elements[0] ? new Set([model.elements[0].id]) : new Set();
                primarySelectedId = model.elements[0]?.id || null;
              }
              focusedPartInGroup = false;
              $('#vb-name').value = model.name;
              $('#vb-width').value = model.width;
              $('#vb-height').value = model.height;
              preview = false; previewRuntime = null;
              $('#vb-preview').textContent = 'Preview';
              syncVariables(); draw(); fitZoom();
              status(`Loaded “${tpl.name}” template${firstGroup ? ' (grouped — drag or resize together, or Ungroup)' : ''}.`);
            };
            closeTemplateModal();
            if (model.elements.length && tpl.id !== 'blank') {
              openConfirm('Replace Canvas With Template?', `This replaces the ${model.elements.length} part(s) currently on the canvas. You can undo with Ctrl+Z.`, doApply);
            } else {
              doApply();
            }
          }

          function closeTemplateModal() {
            if (templateModal) { templateModal.remove(); templateModal = null; }
          }

          function openTemplateModal() {
            closeTemplateModal();
            templateModal = document.createElement('div');
            templateModal.className = 'vb-tpl-bar';
            const dialog = document.createElement('div');
            dialog.className = 'vb-tpl-dialog';
            const hdr = document.createElement('div');
            hdr.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:12px';
            hdr.innerHTML = '<div><div style="font-size:15px;font-weight:800">Starter Templates</div><div class="vb-muted">Templates load pre-grouped so you can move and scale the whole card right away.</div></div>';
            const closeBtn = document.createElement('button'); closeBtn.type = 'button'; closeBtn.className = 'vb-btn'; closeBtn.textContent = 'Close';
            closeBtn.addEventListener('click', closeTemplateModal);
            hdr.appendChild(closeBtn);
            const grid = document.createElement('div'); grid.className = 'vb-tpl-grid';
            (VBH.STARTER_TEMPLATES || []).forEach(tpl => {
              const card = document.createElement('button'); card.type = 'button'; card.className = 'vb-tpl-card';
              card.innerHTML = `<div style="font-size:12px;font-weight:800">${escHtml(tpl.name)}</div><div class="vb-muted">${escHtml(tpl.desc)}</div>`;
              card.addEventListener('click', () => applyTemplate(tpl));
              grid.appendChild(card);
            });
            dialog.append(hdr, grid);
            templateModal.appendChild(dialog);
            templateModal.addEventListener('click', e => { if (e.target === templateModal) closeTemplateModal(); });
            modal.appendChild(templateModal);
          }

          function drawLayers() {
            layerRows.clear();
            $('#vb-count-info').textContent = `${model.elements.length} part${model.elements.length === 1 ? '' : 's'} · ${model.variables.length} var${model.variables.length === 1 ? '' : 's'}${selectedIds.size > 1 ? ` · ${selectedIds.size} selected` : ''}`;
            if (!model.elements.length) {
              const empty = document.createElement('div'); empty.className = 'vb-muted'; empty.textContent = 'No parts yet.';
              layers.replaceChildren(empty); return;
            }
            const frag = document.createDocumentFragment();
            [...model.elements].reverse().forEach((item, revIdx) => {
              const realIdx = model.elements.length - 1 - revIdx;
              const row = document.createElement('div'); row.className = 'vb-layer' + (selectedIds.has(item.id) ? ' active' : '');
              const label = document.createElement('span'); label.style.cssText = 'flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
              const niceName = item.type[0].toUpperCase() + item.type.slice(1);
              label.textContent = `${niceName}${item.text ? ': ' + item.text : item.placeholder ? ': ' + item.placeholder : ''}`;
              row.appendChild(label);
              if (item.groupId) {
                const gTag = document.createElement('span');
                gTag.className = 'vb-group-tag';
                gTag.textContent = 'GRP';
                gTag.title = 'Grouped part';
                row.appendChild(gTag);
              }
              const upBtn = document.createElement('button'); upBtn.type = 'button'; upBtn.className = 'vb-layer-btn'; upBtn.textContent = '↑'; upBtn.title = 'Bring forward'; upBtn.disabled = realIdx === model.elements.length - 1;
              upBtn.addEventListener('click', e => { e.stopPropagation(); moveLayer(item.id, 'up'); });
              const dnBtn = document.createElement('button'); dnBtn.type = 'button'; dnBtn.className = 'vb-layer-btn'; dnBtn.textContent = '↓'; dnBtn.title = 'Send backward'; dnBtn.disabled = realIdx === 0;
              dnBtn.addEventListener('click', e => { e.stopPropagation(); moveLayer(item.id, 'down'); });
              const eye = document.createElement('button'); eye.type = 'button'; eye.className = 'vb-layer-btn'; eye.textContent = item.hidden ? '◌' : '◉';
              eye.title = item.hidden ? 'Hidden at start (click to show)' : 'Visible at start (click to hide)';
              eye.addEventListener('click', e => {
                e.stopPropagation(); pushUndo(); item.hidden = !item.hidden;
                eye.textContent = item.hidden ? '◌' : '◉';
                eye.title = item.hidden ? 'Hidden at start (click to show)' : 'Visible at start (click to hide)';
                patchPartNode(item);
                if (selectedIds.size === 1 && selectedIds.has(item.id)) renderInspector();
              });
              row.append(upBtn, dnBtn, eye);
              row.addEventListener('click', e => {
                if (preview) { selectPartOnly(item.id, { focused: true }); return; }
                if (e.shiftKey) {
                  const next = new Set(selectedIds);
                  if (next.has(item.id)) next.delete(item.id);
                  else next.add(item.id);
                  setSelection(next, { primary: item.id, focused: true });
                } else {
                  selectPartOnly(item.id, { focused: true });
                }
                $('#vb-count-info').textContent = `${model.elements.length} part${model.elements.length === 1 ? '' : 's'} · ${model.variables.length} var${model.variables.length === 1 ? '' : 's'}${selectedIds.size > 1 ? ` · ${selectedIds.size} selected` : ''}`;
              });
              layerRows.set(item.id, { row, label, upBtn, dnBtn, eye });
              frag.appendChild(row);
            });
            layers.replaceChildren(frag);
          }

          function renderColorRoleControl(parent, label, roleKey, hexKey, p) {
            const wrap = document.createElement('div'); wrap.className = 'vb-field';
            const lab = document.createElement('label'); lab.textContent = label;
            const row = document.createElement('div'); row.style.cssText = 'display:grid;grid-template-columns:1fr 34px;gap:5px;align-items:center';
            const sel = document.createElement('select');
            THEME_ROLE_OPTIONS.forEach(([v, t]) => sel.add(new Option(t, v)));
            sel.value = p[roleKey] !== undefined ? p[roleKey] : '';
            const picker = document.createElement('input'); picker.type = 'color';
            const currentHex = p[roleKey] ? VBH.resolveThemeRoleHex(p[roleKey], deck.theme, p[hexKey] || '#121212') : (p[hexKey] || '#121212');
            picker.value = /^#[0-9a-f]{6}$/i.test(currentHex) ? currentHex : '#121212';
            picker.disabled = sel.value === 'transparent';
            let colorBurstPushed = false;
            sel.addEventListener('change', () => {
              pushUndo();
              p[roleKey] = sel.value;
              if (sel.value === 'transparent') p[hexKey] = 'transparent';
              else if (sel.value === '') p[hexKey] = picker.value;
              picker.disabled = sel.value === 'transparent';
              patchPartNode(p);
            });
            picker.addEventListener('pointerdown', () => { colorBurstPushed = false; });
            picker.addEventListener('focus', () => { colorBurstPushed = false; });
            picker.addEventListener('input', () => {
              if (!colorBurstPushed) { pushUndo(); colorBurstPushed = true; }
              p[roleKey] = '';
              p[hexKey] = picker.value;
              sel.value = '';
              patchPartNode(p);
            });
            picker.addEventListener('change', () => { colorBurstPushed = false; });
            row.append(sel, picker);
            wrap.append(lab, row);
            parent.appendChild(wrap);
          }

          function downscaleImageFile(file, cb) {
            const reader = new FileReader();
            reader.onerror = () => status('Could not read that image file.', true);
            reader.onload = () => {
              const img = new Image();
              img.onerror = () => status('Unsupported image file.', true);
              img.onload = () => {
                const maxDim = 640;
                const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
                const c = document.createElement('canvas');
                c.width = Math.max(1, Math.round(img.width * scale));
                c.height = Math.max(1, Math.round(img.height * scale));
                const ctx = c.getContext('2d');
                ctx.drawImage(img, 0, 0, c.width, c.height);
                const dataUrl = c.toDataURL(file.type === 'image/png' ? 'image/png' : 'image/jpeg', 0.82);
                cb(dataUrl);
              };
              img.src = String(reader.result || '');
            };
            reader.readAsDataURL(file);
          }

          imgUploadInput.addEventListener('change', () => {
            const file = imgUploadInput.files?.[0];
            imgUploadInput.value = '';
            if (!file || !uploadTargetPartId) return;
            const part = model?.elements.find(x => x.id === uploadTargetPartId);
            if (!part) return;
            downscaleImageFile(file, dataUrl => {
              pushUndo();
              part.src = dataUrl;
              part.alt = part.alt || file.name.replace(/\.[^.]+$/, '');
              draw(); status(`Uploaded image (${file.name}).`);
            });
          });

          function renderInspector() {
            const selParts = getSelectedParts();
            const p = selParts.length === 1 ? selParts[0] : null;
            inspector.replaceChildren();
            if (selParts.length > 1) {
              const sharedGroup = getSharedGroupId(selParts);
              const bounds = VBH.computeSelectionBounds(selParts);
              const kicker = document.createElement('div'); kicker.className = 'vb-inspector-kicker mb-2';
              kicker.textContent = sharedGroup ? `GROUP · ${selParts.length} PARTS` : `${selParts.length} PARTS SELECTED`;
              inspector.appendChild(kicker);

              const note = document.createElement('div'); note.className = 'vb-muted mb-3';
              note.textContent = 'Drag or resize on the canvas to move and scale positions, sizes, and text proportionally. Hold Shift on a corner to lock ratio.';
              inspector.appendChild(note);

              if (bounds) {
                const posRow = document.createElement('div'); posRow.className = 'vb-row4';
                let boxPush = false;
                let originsSnap = null;
                let fromBoundsSnap = null;
                const captureOrigins = () => {
                  originsSnap = selParts.map(item => ({ id: item.id, type: item.type, x: item.x, y: item.y, w: item.w, h: item.h, fontSize: item.fontSize }));
                  fromBoundsSnap = { ...VBH.computeSelectionBounds(selParts) };
                };
                ['x', 'y', 'w', 'h'].forEach(k => {
                  const wrap = document.createElement('div'); wrap.className = 'vb-field';
                  const lab = document.createElement('label'); lab.textContent = k.toUpperCase();
                  const inp = document.createElement('input'); inp.type = 'number'; inp.value = String(Math.round(bounds[k]));
                  inp.setAttribute('data-vb-prop', k);
                  if (k === 'x' || k === 'y') inp.min = '0';
                  else inp.min = '10';
                  inp.addEventListener('focus', () => { boxPush = false; captureOrigins(); });
                  inp.addEventListener('blur', () => { boxPush = false; originsSnap = null; fromBoundsSnap = null; });
                  inp.addEventListener('input', () => {
                    if (!originsSnap) captureOrigins();
                    if (!boxPush) { pushUndo(); boxPush = true; }
                    const val = Number(inp.value);
                    if (!Number.isFinite(val)) return;
                    if (k === 'x' || k === 'y') {
                      const delta = val - fromBoundsSnap[k];
                      const maxD = k === 'x' ? model.width - (fromBoundsSnap.x + fromBoundsSnap.w) : model.height - (fromBoundsSnap.y + fromBoundsSnap.h);
                      const minD = k === 'x' ? -fromBoundsSnap.x : -fromBoundsSnap.y;
                      const clampedDelta = clampLocal(delta, minD, maxD);
                      originsSnap.forEach(o => {
                        const target = model.elements.find(item => item.id === o.id);
                        if (!target) return;
                        target[k] = Math.round(o[k] + clampedDelta);
                        patchPartPosition(target);
                      });
                    } else {
                      const minSize = 20;
                      const maxSize = k === 'w' ? model.width - fromBoundsSnap.x : model.height - fromBoundsSnap.y;
                      const nextTo = { ...fromBoundsSnap, [k]: clampLocal(val, minSize, maxSize) };
                      const scaled = VBH.scalePartsProportionally(originsSnap, fromBoundsSnap, nextTo);
                      scaled.forEach(s => {
                        const target = model.elements.find(item => item.id === s.id);
                        if (!target) return;
                        target.x = s.x; target.y = s.y; target.w = s.w; target.h = s.h; target.fontSize = s.fontSize;
                        patchPartPositionAndFont(target);
                      });
                    }
                    syncSelectionOverlay();
                  });
                  wrap.append(lab, inp); posRow.appendChild(wrap);
                });
                inspector.appendChild(posRow);
              }

              const grpRow = document.createElement('div'); grpRow.className = 'vb-row2 mt-2';
              const gBtn = document.createElement('button'); gBtn.type = 'button'; gBtn.className = 'vb-btn';
              gBtn.textContent = sharedGroup ? 'Ungroup' : 'Group parts';
              gBtn.addEventListener('click', sharedGroup ? ungroupSelected : groupSelected);
              const dupBtn = document.createElement('button'); dupBtn.type = 'button'; dupBtn.className = 'vb-btn'; dupBtn.textContent = 'Duplicate';
              dupBtn.addEventListener('click', duplicateSelectedParts);
              grpRow.append(gBtn, dupBtn); inspector.appendChild(grpRow);

              const actRow = document.createElement('div'); actRow.className = 'vb-row2 mt-2';
              if (!sharedGroup && hasAnyGroupedSelected(selParts)) {
                const ugBtn = document.createElement('button'); ugBtn.type = 'button'; ugBtn.className = 'vb-btn'; ugBtn.textContent = 'Ungroup all';
                ugBtn.addEventListener('click', ungroupSelected);
                actRow.appendChild(ugBtn);
              } else {
                const cpBtn = document.createElement('button'); cpBtn.type = 'button'; cpBtn.className = 'vb-btn'; cpBtn.textContent = 'Copy';
                cpBtn.addEventListener('click', () => copySelected(false));
                actRow.appendChild(cpBtn);
              }
              const delBtn = document.createElement('button'); delBtn.type = 'button'; delBtn.className = 'vb-btn'; delBtn.textContent = 'Delete all';
              delBtn.style.color = 'var(--danger-ink,#D92626)';
              delBtn.addEventListener('click', () => deleteSelectedParts(false));
              actRow.appendChild(delBtn); inspector.appendChild(actRow);

              const listTitle = document.createElement('div'); listTitle.className = 'vb-sec-title'; listTitle.style.marginTop = '14px';
              listTitle.textContent = 'Parts in selection';
              inspector.appendChild(listTitle);
              const list = document.createElement('div'); list.className = 'grid gap-1';
              selParts.forEach(item => {
                const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'vb-member-btn';
                const nice = item.type[0].toUpperCase() + item.type.slice(1);
                btn.textContent = `${nice}${item.text ? ': ' + item.text : item.placeholder ? ': ' + item.placeholder : ''}`;
                const hint = document.createElement('span'); hint.className = 'vb-muted'; hint.textContent = 'Edit';
                btn.appendChild(hint);
                btn.addEventListener('click', () => selectPartOnly(item.id, { focused: true }));
                list.appendChild(btn);
              });
              inspector.appendChild(list);
              return;
            }
            if (!p) {
              const note = document.createElement('div'); note.className = 'vb-muted mb-3';
              note.textContent = 'Component defaults apply whenever you insert this block onto a slide.';
              inspector.appendChild(note);
              [['Component heading (optional)', 'title'], ['Component subtitle (optional)', 'subtitle']].forEach(([label, key]) => {
                const wrap = document.createElement('div'); wrap.className = 'vb-field';
                const lab = document.createElement('label'); lab.textContent = label;
                const input = document.createElement('input'); input.type = 'text'; input.value = model[key] || '';
                let pushed = false;
                input.addEventListener('focus', () => { pushed = false; });
                input.addEventListener('blur', () => { pushed = false; });
                input.addEventListener('input', () => {
                  if (!pushed) { pushUndo(); pushed = true; }
                  model[key] = input.value;
                  if (preview) renderPreview(); else patchHeading();
                });
                wrap.append(lab, input); inspector.appendChild(wrap);
              });
              const tip = document.createElement('div'); tip.className = 'vb-muted';
              tip.textContent = 'Click any part, Shift-click to multi-select, or drag across empty canvas to box-select.';
              inspector.appendChild(tip);
              return;
            }

            const makeField = (parent, label, key, type='text', attrs='') => {
              const wrap = document.createElement('div'); wrap.className = 'vb-field';
              const lab = document.createElement('label'); lab.textContent = label;
              const input = document.createElement(type === 'textarea' ? 'textarea' : 'input');
              if (type === 'textarea') input.rows = 2; else input.type = type;
              input.value = p[key] ?? '';
              input.setAttribute('data-vb-prop', key);
              if (attrs) attrs.split('|').forEach(pair => { const [k, v] = pair.split('='); if (k) input.setAttribute(k, v ?? ''); });
              let pushedForBurst = false;
              input.addEventListener('focus', () => { pushedForBurst = false; });
              input.addEventListener('blur', () => { pushedForBurst = false; });
              input.addEventListener('change', () => { pushedForBurst = false; });
              const commit = () => {
                if (!pushedForBurst && type !== 'color') { pushUndo(); pushedForBurst = true; }
                p[key] = type === 'number' ? Number(input.value) : input.value;
                if (key === 'x' || key === 'y' || key === 'w' || key === 'h') { patchPartPosition(p); syncSelectionOverlay(); }
                else patchPartNode(p);
                if (key === 'text' || key === 'placeholder') patchLayerLabel(p);
              };
              input.addEventListener('input', commit);
              wrap.append(lab, input); parent.appendChild(wrap);
              return input;
            };

            const kicker = document.createElement('div'); kicker.className = 'vb-inspector-kicker mb-2';
            kicker.textContent = `${p.type.toUpperCase()} PART`;
            inspector.appendChild(kicker);

            if (p.groupId) {
              const groupCount = model.elements.filter(item => item.groupId === p.groupId).length;
              const gBar = document.createElement('div'); gBar.className = 'vb-group-banner';
              const gTxt = document.createElement('span'); gTxt.textContent = `In group (${groupCount})`;
              const gBtns = document.createElement('div'); gBtns.style.cssText = 'display:flex;gap:4px';
              const selGrpBtn = document.createElement('button'); selGrpBtn.type = 'button'; selGrpBtn.className = 'vb-btn'; selGrpBtn.style.padding = '3px 6px'; selGrpBtn.textContent = 'Select group';
              selGrpBtn.addEventListener('click', () => setSelection(VBH.expandSelectionWithGroups(model.elements, [p.id]), { primary: p.id, focused: false }));
              const ugBtn = document.createElement('button'); ugBtn.type = 'button'; ugBtn.className = 'vb-btn'; ugBtn.style.padding = '3px 6px'; ugBtn.textContent = 'Ungroup';
              ugBtn.addEventListener('click', ungroupSelected);
              gBtns.append(selGrpBtn, ugBtn); gBar.append(gTxt, gBtns); inspector.appendChild(gBar);
            }

            if (['text', 'button', 'card', 'badge', 'slider', 'progress', 'toggle', 'shape'].includes(p.type)) {
              const textInput = makeField(inspector, p.type === 'shape' ? 'Inside label (optional)' : 'Text / Label (supports {{var}})', 'text', 'textarea');
              if (model.variables.length) {
                const chipRow = document.createElement('div'); chipRow.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px;margin:-4px 0 8px';
                model.variables.forEach(v => {
                  const chip = document.createElement('button'); chip.type = 'button'; chip.className = 'vb-var-chip'; chip.textContent = `{{${v.name}}}`;
                  chip.title = `Insert {{${v.name}}}`;
                  chip.addEventListener('click', () => {
                    pushUndo();
                    p.text = (p.text ? p.text + ' ' : '') + `{{${v.name}}}`;
                    textInput.value = p.text; patchPartNode(p); patchLayerLabel(p);
                  });
                  chipRow.appendChild(chip);
                });
                inspector.appendChild(chipRow);
              }
            }
            if (p.type === 'input') makeField(inspector, 'Placeholder', 'placeholder');
            if (p.type === 'shape') {
              const wrap = document.createElement('div'); wrap.className = 'vb-field';
              const lab = document.createElement('label'); lab.textContent = 'Shape';
              const sel = document.createElement('select');
              [['rect', 'Rectangle'], ['rounded', 'Rounded box'], ['pill', 'Pill'], ['circle', 'Circle / Oval'], ['diamond', 'Diamond']].forEach(([v, t]) => sel.add(new Option(t, v)));
              sel.value = p.shapeKind || 'rounded';
              sel.addEventListener('change', () => { pushUndo(); p.shapeKind = sel.value; patchPartNode(p); });
              wrap.append(lab, sel); inspector.appendChild(wrap);
            }
            if (p.type === 'divider') {
              const wrap = document.createElement('div'); wrap.className = 'vb-field';
              const lab = document.createElement('label'); lab.textContent = 'Orientation';
              const sel = document.createElement('select');
              sel.add(new Option('Horizontal', 'horizontal')); sel.add(new Option('Vertical', 'vertical'));
              sel.value = p.orientation || 'horizontal';
              sel.addEventListener('change', () => {
                pushUndo();
                p.orientation = sel.value;
                const big = Math.max(p.w, p.h), small = Math.max(2, Math.min(12, Math.min(p.w, p.h)));
                if (sel.value === 'horizontal') { p.w = big; p.h = small; } else { p.w = small; p.h = big; }
                draw();
              });
              wrap.append(lab, sel); inspector.appendChild(wrap);
            }
            if (p.type === 'image') {
              const upRow = document.createElement('div'); upRow.className = 'vb-row2'; upRow.style.marginBottom = '8px';
              const upBtn = document.createElement('button'); upBtn.type = 'button'; upBtn.className = 'vb-btn'; upBtn.textContent = 'Upload image';
              upBtn.addEventListener('click', () => { uploadTargetPartId = p.id; imgUploadInput.click(); });
              const clrBtn = document.createElement('button'); clrBtn.type = 'button'; clrBtn.className = 'vb-btn'; clrBtn.textContent = 'Clear image';
              clrBtn.addEventListener('click', () => { pushUndo(); p.src = ''; draw(); });
              upRow.append(upBtn, clrBtn); inspector.appendChild(upRow);
              makeField(inspector, 'Or image URL', 'src');
              makeField(inspector, 'Alt text', 'alt');
            }

            // Colors using semantic Theme Roles by default
            renderColorRoleControl(inspector, p.type === 'progress' || p.type === 'slider' || p.type === 'toggle' ? 'Accent / fill color' : 'Text color', 'colorRole', 'color', p);
            renderColorRoleControl(inspector, 'Background / track', 'bgRole', 'bg', p);
            if (p.type !== 'divider') renderColorRoleControl(inspector, 'Border color', 'borderRole', 'border', p);

            if (p.type !== 'divider' && p.type !== 'image') {
              const typRow = document.createElement('div'); typRow.className = 'vb-row2';
              makeField(typRow, 'Font size', 'fontSize', 'number', 'min=8|max=96|step=1');
              const alWrap = document.createElement('div'); alWrap.className = 'vb-field';
              const alLab = document.createElement('label'); alLab.textContent = 'Align';
              const alSel = document.createElement('select');
              ['left', 'center', 'right'].forEach(v => alSel.add(new Option(v[0].toUpperCase() + v.slice(1), v)));
              alSel.value = p.align || 'center';
              alSel.addEventListener('change', () => { pushUndo(); p.align = alSel.value; patchPartNode(p); });
              alWrap.append(alLab, alSel); typRow.appendChild(alWrap);
              inspector.appendChild(typRow);
              const boldWrap = document.createElement('label'); boldWrap.className = 'flex items-center gap-2 text-[10px] font-bold mb-2';
              const bold = document.createElement('input'); bold.type = 'checkbox'; bold.checked = !!p.bold;
              bold.addEventListener('change', () => { pushUndo(); p.bold = bold.checked; patchPartNode(p); });
              boldWrap.append(bold, document.createTextNode('Bold text')); inspector.appendChild(boldWrap);
            }

            const posRow = document.createElement('div'); posRow.className = 'vb-row4';
            makeField(posRow, 'X', 'x', 'number', 'min=0');
            makeField(posRow, 'Y', 'y', 'number', 'min=0');
            makeField(posRow, 'W', 'w', 'number', 'min=2');
            makeField(posRow, 'H', 'h', 'number', 'min=2');
            inspector.appendChild(posRow);

            const boxRow = document.createElement('div'); boxRow.className = 'vb-row2';
            makeField(boxRow, 'Border px', 'borderWidth', 'number', 'min=0|max=12|step=0.5');
            makeField(boxRow, 'Radius px', 'radius', 'number', 'min=0|max=999');
            inspector.appendChild(boxRow);

            const hiddenWrap = document.createElement('label'); hiddenWrap.className = 'flex items-center gap-2 text-[10px] font-bold mb-2';
            const hidden = document.createElement('input'); hidden.type = 'checkbox'; hidden.checked = !!p.hidden;
            hidden.addEventListener('change', () => {
              pushUndo(); p.hidden = hidden.checked; patchPartNode(p);
              const lr = layerRows.get(p.id);
              if (lr) {
                lr.eye.textContent = p.hidden ? '◌' : '◉';
                lr.eye.title = p.hidden ? 'Hidden at start (click to show)' : 'Visible at start (click to hide)';
              }
            });
            hiddenWrap.append(hidden, document.createTextNode('Hidden at start')); inspector.appendChild(hiddenWrap);

            // Variable binding
            if (['input', 'slider', 'progress', 'toggle', 'text'].includes(p.type)) {
              if (p.type === 'slider' || p.type === 'progress') {
                const rngRow = document.createElement('div'); rngRow.className = 'vb-row2';
                makeField(rngRow, 'Min', 'min', 'number');
                makeField(rngRow, 'Max', 'max', 'number');
                inspector.appendChild(rngRow);
                makeField(inspector, 'Default value', 'value', 'number');
              }
              const wrap = document.createElement('div'); wrap.className = 'vb-field';
              const lab = document.createElement('label'); lab.textContent = p.type === 'text' ? 'Optional variable binding' : 'Bind to variable';
              const sel = document.createElement('select');
              sel.add(new Option('No variable', ''));
              (model.variables || []).forEach(v => sel.add(new Option(v.name, v.name)));
              sel.value = p.bind || '';
              sel.addEventListener('change', () => { pushUndo(); p.bind = sel.value; patchPartNode(p); syncVariables(); status(p.bind ? `Bound to ${p.bind}.` : 'Binding cleared.'); });
              wrap.append(lab, sel); inspector.appendChild(wrap);
            }

            // Multi-Action Stack for Buttons & Toggles
            if (p.type === 'button' || p.type === 'toggle') {
              p.actions = normActionList(p);
              delete p.action;
              const hr = document.createElement('div'); hr.className = 'border-t border-subtle my-2.5'; inspector.appendChild(hr);
              const hdr = document.createElement('div'); hdr.style.cssText = 'display:flex;align-items:center;justify-content:space-between;margin-bottom:8px';
              hdr.innerHTML = `<span class="vb-sec-title" style="margin:0">${p.type === 'toggle' ? 'On Toggle Actions' : 'On Click Actions'} (${p.actions.length})</span>`;
              const addActBtn = document.createElement('button'); addActBtn.type = 'button'; addActBtn.className = 'vb-btn'; addActBtn.textContent = '+ Action';
              addActBtn.addEventListener('click', () => {
                pushUndo();
                p.actions.push({ type: model.variables.length ? 'increment' : 'message', target: '', variable: model.variables[0]?.name || '', amount: 1, value: 'Done!', condition: 'always', conditionVariable: '', conditionValue: '' });
                renderInspector();
              });
              hdr.appendChild(addActBtn); inspector.appendChild(hdr);

              const actionLabels = {
                none: 'Do nothing', show: 'Show part', hide: 'Hide part', toggle: 'Toggle part',
                'set-text': 'Change part text', increment: 'Increase variable', decrement: 'Decrease variable',
                'set-variable': 'Set variable', 'toggle-variable': 'Flip boolean variable', message: 'Show toast message'
              };
              const condLabels = [['always', 'Always'], ['equals', 'Var equals'], ['not-equals', 'Var does not equal'], ['greater', 'Var greater than'], ['less', 'Var less than'], ['truthy', 'Var is true'], ['falsy', 'Var is false']];

              p.actions.forEach((act, idx) => {
                const card = document.createElement('div'); card.className = 'vb-action-card';
                const top = document.createElement('div'); top.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:4px';
                const title = document.createElement('span'); title.style.cssText = 'font-size:9px;font-weight:800;color:var(--ink-muted)'; title.textContent = `ACTION ${idx + 1}`;
                const btns = document.createElement('div'); btns.style.cssText = 'display:flex;gap:3px';
                const rm = document.createElement('button'); rm.type = 'button'; rm.className = 'vb-layer-btn'; rm.textContent = '×'; rm.title = 'Remove action';
                rm.style.color = 'var(--danger-ink,#D92626)';
                rm.addEventListener('click', () => { pushUndo(); p.actions.splice(idx, 1); renderInspector(); });
                btns.appendChild(rm); top.append(title, btns); card.appendChild(top);

                const typeSel = document.createElement('select');
                typeSel.style.cssText = 'width:100%;padding:5px;border:1px solid var(--surface-border);border-radius:5px;background:var(--bg-cream);color:var(--ink-black);font-size:11px';
                Object.entries(actionLabels).forEach(([k, l]) => typeSel.add(new Option(l, k)));
                typeSel.value = act.type || 'none';
                typeSel.addEventListener('change', () => { pushUndo(); act.type = typeSel.value; renderInspector(); });
                card.appendChild(typeSel);

                if (['show', 'hide', 'toggle', 'set-text'].includes(act.type)) {
                  const tSel = document.createElement('select');
                  tSel.style.cssText = typeSel.style.cssText;
                  tSel.add(new Option('Choose target…', ''));
                  model.elements.filter(x => x.id !== p.id).forEach(x => tSel.add(new Option(`${x.type}: ${String(x.text || x.placeholder || x.id).slice(0, 22)}`, x.id)));
                  tSel.value = act.target || '';
                  tSel.addEventListener('change', () => { pushUndo(); act.target = tSel.value; });
                  card.appendChild(tSel);
                }
                if (['increment', 'decrement', 'set-variable', 'toggle-variable'].includes(act.type)) {
                  const vSel = document.createElement('select'); vSel.style.cssText = typeSel.style.cssText;
                  vSel.add(new Option('Choose variable…', ''));
                  model.variables.forEach(v => vSel.add(new Option(v.name, v.name)));
                  vSel.value = act.variable || '';
                  vSel.addEventListener('change', () => { pushUndo(); act.variable = vSel.value; });
                  card.appendChild(vSel);
                }
                if (['increment', 'decrement'].includes(act.type)) {
                  const amt = document.createElement('input'); amt.type = 'number'; amt.step = 'any'; amt.value = act.amount ?? 1; amt.placeholder = 'Amount';
                  amt.style.cssText = typeSel.style.cssText;
                  amt.addEventListener('input', () => { act.amount = amt.value === '' ? 0 : Number(amt.value); });
                  card.appendChild(amt);
                }
                if (['set-variable', 'set-text', 'message'].includes(act.type)) {
                  const val = document.createElement('input'); val.type = 'text'; val.value = act.value ?? '';
                  val.placeholder = act.type === 'message' ? 'Toast message' : act.type === 'set-text' ? 'New text (supports {{var}})' : 'New value';
                  val.style.cssText = typeSel.style.cssText;
                  val.addEventListener('input', () => { act.value = val.value; });
                  card.appendChild(val);
                }

                const cSel = document.createElement('select'); cSel.style.cssText = typeSel.style.cssText;
                condLabels.forEach(([v, l]) => cSel.add(new Option(`When: ${l}`, v)));
                cSel.value = act.condition || 'always';
                cSel.addEventListener('change', () => {
                  pushUndo(); act.condition = cSel.value;
                  if (act.condition === 'always') act.conditionVariable = '';
                  else if (!model.variables.some(v => v.name === act.conditionVariable)) act.conditionVariable = model.variables[0]?.name || '';
                  renderInspector();
                });
                card.appendChild(cSel);

                if (act.condition && act.condition !== 'always') {
                  const cvRow = document.createElement('div'); cvRow.className = 'vb-row2';
                  const cvSel = document.createElement('select'); cvSel.style.cssText = typeSel.style.cssText;
                  cvSel.add(new Option('Variable…', ''));
                  model.variables.forEach(v => cvSel.add(new Option(v.name, v.name)));
                  cvSel.value = act.conditionVariable || '';
                  cvSel.addEventListener('change', () => { pushUndo(); act.conditionVariable = cvSel.value; });
                  cvRow.appendChild(cvSel);
                  if (['equals', 'not-equals', 'greater', 'less'].includes(act.condition)) {
                    const cvVal = document.createElement('input'); cvVal.type = 'text'; cvVal.value = act.conditionValue ?? ''; cvVal.placeholder = 'Value';
                    cvVal.style.cssText = typeSel.style.cssText;
                    cvVal.addEventListener('input', () => { act.conditionValue = cvVal.value; });
                    cvRow.appendChild(cvVal);
                  }
                  card.appendChild(cvRow);
                }
                inspector.appendChild(card);
              });
            }

            const tools = document.createElement('div'); tools.className = 'vb-row2 mt-3';
            const dupBtn = document.createElement('button'); dupBtn.type = 'button'; dupBtn.className = 'vb-btn'; dupBtn.textContent = 'Duplicate';
            dupBtn.addEventListener('click', duplicateSelectedParts);
            const delBtn = document.createElement('button'); delBtn.type = 'button'; delBtn.className = 'vb-btn'; delBtn.textContent = 'Delete';
            delBtn.style.color = 'var(--danger-ink,#D92626)';
            delBtn.addEventListener('click', () => deleteSelectedParts(false));
            tools.append(dupBtn, delBtn); inspector.appendChild(tools);
          }

          function renderPartInnerVisual(node, p, vars, isPreview, onInteractiveChange, rtValues) {
            const labelText = interpText(p.text ?? '', vars);
            if (p.type === 'image') {
              const src = String(p.src || '');
              const ok = /^https?:\/\//i.test(src) || /^data:image\/(?:png|jpeg|jpg|gif|webp);/i.test(src);
              if (ok) {
                const img = document.createElement('img'); img.src = src; img.alt = String(p.alt || '');
                img.dataset.vbSrc = src;
                img.style.cssText = 'width:100%;height:100%;object-fit:cover;pointer-events:none';
                img.onerror = () => { img.replaceWith(Object.assign(document.createElement('div'), { textContent: p.alt || 'Image unavailable', style: 'font-size:11px;opacity:.65;padding:8px;text-align:center' })); };
                node.appendChild(img);
              } else {
                const ph = document.createElement('div');
                ph.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:3px;font-size:11px;opacity:.68;pointer-events:none';
                ph.textContent = 'Image placeholder · upload or paste URL';
                node.appendChild(ph);
              }
              return;
            }
            if (p.type === 'divider') {
              node.style.padding = '0';
              return;
            }
            if (p.type === 'input') {
              const inp = document.createElement('input'); inp.type = 'text'; inp.placeholder = String(p.placeholder || '');
              inp.value = String((rtValues && rtValues[p.id] !== undefined) ? rtValues[p.id] : (p.bind && vars && p.bind in vars ? vars[p.bind] : (p.value ?? '')));
              inp.style.cssText = 'width:100%;height:100%;min-width:0;border:0;outline:none;background:transparent;color:inherit;font:inherit;text-align:inherit;padding:0 6px';
              if (!isPreview) inp.style.pointerEvents = 'none';
              else inp.addEventListener('input', () => onInteractiveChange?.('input', inp.value));
              node.appendChild(inp);
              return;
            }
            if (p.type === 'slider') {
              const mn = Number(p.min ?? 0), mx = Number(p.max ?? 100);
              const val = Number((rtValues && rtValues[p.id] !== undefined) ? rtValues[p.id] : (p.bind && vars && p.bind in vars ? vars[p.bind] : (p.value ?? mn)));
              const wrap = document.createElement('div');
              wrap.style.cssText = 'width:100%;display:grid;gap:4px;padding:4px 8px;box-sizing:border-box';
              const top = document.createElement('div');
              top.style.cssText = 'display:flex;justify-content:space-between;align-items:center;font-size:0.9em;gap:6px';
              const lbl = document.createElement('span'); lbl.textContent = labelText || 'Slider';
              const num = document.createElement('span'); num.textContent = String(val); num.style.fontVariantNumeric = 'tabular-nums';
              top.append(lbl, num);
              const inp = document.createElement('input'); inp.type = 'range'; inp.min = String(mn); inp.max = String(mx); inp.value = String(val);
              inp.style.cssText = 'width:100%;margin:0;accent-color:' + resolveRoleCss(p.colorRole, p.color || 'var(--accent-orange)');
              if (!isPreview) inp.style.pointerEvents = 'none';
              else inp.addEventListener('input', () => { num.textContent = inp.value; onInteractiveChange?.('slider', Number(inp.value)); });
              wrap.append(top, inp);
              node.style.color = 'var(--ink-black)';
              node.appendChild(wrap);
              return;
            }
            if (p.type === 'progress') {
              const mn = Number(p.min ?? 0), mx = Math.max(mn + 0.0001, Number(p.max ?? 100));
              const rawVal = Number((p.bind && vars && p.bind in vars) ? vars[p.bind] : (p.value ?? mn));
              const pct = Math.max(0, Math.min(100, ((rawVal - mn) / (mx - mn)) * 100));
              const fillColor = resolveRoleCss(p.colorRole, p.color || 'var(--accent-orange)');
              const trackBg = getPartColorCss(p, 'bg');
              const trackBorder = `${Math.max(0, Number(p.borderWidth) || 0)}px solid ${getPartColorCss(p, 'border')}`;
              const trackRadius = `${Math.max(4, Number(p.radius) || 999)}px`;
              node.style.background = 'transparent';
              node.style.border = '0';
              node.style.padding = '0';
              node.style.borderRadius = '0';
              const wrap = document.createElement('div');
              wrap.style.cssText = 'width:100%;height:100%;display:flex;flex-direction:column;justify-content:center;gap:6px;box-sizing:border-box';
              const txt = document.createElement('div');
              txt.style.cssText = 'width:100%;display:flex;justify-content:space-between;align-items:baseline;gap:8px;font-size:inherit;font-weight:inherit;color:var(--ink-black);line-height:1.15';
              const lSpan = document.createElement('span'); lSpan.textContent = labelText || 'Progress';
              lSpan.style.cssText = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
              const pSpan = document.createElement('span'); pSpan.textContent = `${Math.round(pct)}%`; pSpan.style.cssText = 'font-variant-numeric:tabular-nums;flex-shrink:0';
              txt.append(lSpan, pSpan);
              const track = document.createElement('div');
              track.style.cssText = `position:relative;width:100%;flex:1;min-height:12px;max-height:20px;background:${trackBg};border:${trackBorder};border-radius:${trackRadius};overflow:hidden;box-sizing:border-box`;
              const bar = document.createElement('div');
              bar.style.cssText = `position:absolute;left:0;top:0;bottom:0;width:${pct.toFixed(1)}%;background:${fillColor};border-radius:${trackRadius};transition:width .18s ease`;
              track.appendChild(bar);
              wrap.append(txt, track);
              node.appendChild(wrap);
              return;
            }
            if (p.type === 'toggle') {
              const on = Boolean((rtValues && rtValues[p.id] !== undefined) ? rtValues[p.id] : (p.bind && vars && p.bind in vars ? vars[p.bind] : p.value));
              const acc = resolveRoleCss(p.colorRole, p.color || 'var(--accent-orange)');
              const wrap = document.createElement('button'); wrap.type = 'button';
              wrap.style.cssText = 'width:100%;height:100%;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:0 10px;border:0;background:transparent;color:var(--ink-black);font:inherit;cursor:' + (isPreview ? 'pointer' : 'move');
              if (!isPreview) wrap.style.pointerEvents = 'none';
              const lbl = document.createElement('span'); lbl.textContent = labelText || 'Toggle'; lbl.style.cssText = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
              const track = document.createElement('span');
              track.style.cssText = `flex-shrink:0;width:36px;height:20px;border-radius:999px;background:${on ? acc : 'color-mix(in srgb,var(--ink-black) 22%,transparent)'};position:relative;transition:background .15s ease`;
              const knob = document.createElement('span');
              knob.style.cssText = `position:absolute;top:2px;left:${on ? '18px' : '2px'};width:16px;height:16px;border-radius:999px;background:var(--bg-cream);transition:left .15s ease;box-shadow:0 1px 2px rgba(0,0,0,.25)`;
              track.appendChild(knob); wrap.append(lbl, track);
              if (isPreview) wrap.addEventListener('click', () => onInteractiveChange?.('toggle', !on));
              node.appendChild(wrap);
              return;
            }
            const span = document.createElement('span');
            span.style.cssText = 'max-width:100%;white-space:pre-wrap;overflow-wrap:anywhere;pointer-events:none;line-height:1.25';
            if (p.type === 'text' && p.bind && !String(p.text || '').includes('{{')) {
              span.textContent = String((vars && p.bind in vars) ? vars[p.bind] : (p.text || ''));
            } else {
              span.textContent = labelText;
            }
            node.appendChild(span);
          }

          function applyPartBoxStyle(node, p, scaleW, scaleH) {
            const isCircle = p.type === 'shape' && p.shapeKind === 'circle';
            const isPill = p.type === 'shape' && p.shapeKind === 'pill';
            const isDiamond = p.type === 'shape' && p.shapeKind === 'diamond';
            const bgCss = getPartColorCss(p, 'bg');
            const colorCss = getPartColorCss(p, 'color');
            const borderCss = getPartColorCss(p, 'border');
            Object.assign(node.style, {
              position: 'absolute',
              left: (Number(p.x || 0) / scaleW * 100) + '%',
              top: (Number(p.y || 0) / scaleH * 100) + '%',
              width: (Number(p.w || 100) / scaleW * 100) + '%',
              height: (Number(p.h || 40) / scaleH * 100) + '%',
              boxSizing: 'border-box',
              display: 'flex',
              alignItems: 'center',
              justifyContent: p.align === 'left' ? 'flex-start' : p.align === 'right' ? 'flex-end' : 'center',
              padding: (p.type === 'image' || p.type === 'divider' || p.type === 'progress' || p.type === 'toggle' || p.type === 'slider') ? '0' : '8px 12px',
              margin: '0',
              fontFamily: 'inherit',
              fontSize: `${Math.max(8, Number(p.fontSize) || 16)}px`,
              fontWeight: p.bold ? '800' : '500',
              textAlign: p.align || 'center',
              color: colorCss,
              background: bgCss,
              border: `${Math.max(0, Number(p.borderWidth) || 0)}px solid ${borderCss}`,
              borderRadius: isCircle ? '9999px' : isPill ? '999px' : `${Math.max(0, Number(p.radius) || 0)}px`,
              clipPath: isDiamond ? 'polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)' : '',
              textDecoration: 'none',
            });
          }

          function drawCanvasOnly() {
            if (preview) { renderPreview(); return; }
            partNodes.clear();
            headingNode = null;
            canvas.style.aspectRatio = `${model.width}/${model.height}`;
            canvas.classList.toggle('show-grid', snapEnabled);
            $('#vb-canvas-label').textContent = `${model.width} × ${model.height}`;
            const varsMap = getVarsMap();
            const frag = document.createDocumentFragment();

            if (model.title || model.subtitle) {
              headingNode = document.createElement('div');
              headingNode.style.cssText = 'position:absolute;left:2%;right:2%;top:2%;z-index:2;pointer-events:none;padding:4px 8px;background:color-mix(in srgb,var(--bg-cream) 90%,transparent);color:var(--ink-black);border-radius:6px;';
              if (model.title) { const t = document.createElement('div'); t.textContent = interpText(model.title, varsMap); t.style.cssText = 'font-size:15px;font-weight:800;line-height:1.2'; headingNode.appendChild(t); }
              if (model.subtitle) { const s = document.createElement('div'); s.textContent = interpText(model.subtitle, varsMap); s.style.cssText = 'font-size:11px;color:var(--ink-muted)'; headingNode.appendChild(s); }
              frag.appendChild(headingNode);
            }

            if (!model.elements.length) {
              const empty = document.createElement('div'); empty.className = 'vb-empty-overlay';
              empty.innerHTML = '<div style="font-size:16px;font-weight:800">Start with a template or add parts</div><div class="vb-muted" style="max-width:420px">Templates inherit your active deck theme and come wired with live variables and multi-action buttons.</div>';
              const grid = document.createElement('div'); grid.className = 'vb-tpl-grid';
              (VBH.STARTER_TEMPLATES || []).filter(t => t.id !== 'blank').forEach(tpl => {
                const c = document.createElement('button'); c.type = 'button'; c.className = 'vb-tpl-card';
                c.innerHTML = `<div style="font-size:11px;font-weight:800">${escHtml(tpl.name)}</div><div class="vb-muted">${escHtml(tpl.desc)}</div>`;
                c.addEventListener('click', () => applyTemplate(tpl));
                grid.appendChild(c);
              });
              empty.appendChild(grid);
              frag.appendChild(empty);
            } else {
              model.elements.forEach(p => {
                const node = document.createElement('div');
                node.className = 'vb-part' + (selectedIds.has(p.id) ? ' selected' : '');
                node.dataset.partId = p.id;
                node.style.opacity = p.hidden ? '.45' : '1';
                applyPartBoxStyle(node, p, model.width, model.height);
                renderPartInnerVisual(node, p, varsMap, false, null, null);
                partNodes.set(p.id, node);
                frag.appendChild(node);
              });
            }

            frag.appendChild(ensureOverlayLayer());
            canvas.replaceChildren(frag);
            syncGuideElements(activeGuides);
            syncSelectionOverlay();
            drawLayers();
          }

          function renderPreview() {
            $('#vb-mode-label').textContent = 'Preview mode · Test interactions live';
            const fake = { id: 'vb-preview', type: 'visual-preview', data: { ...model, width: model.width, height: model.height, elements: model.elements, variables: model.variables } };
            canvas.classList.remove('show-grid');
            renderDeclarativeVisualBlock(fake, canvas, { runtime: previewRuntime, refresh: () => renderPreview() });
          }

          function draw() { drawCanvasOnly(); renderInspector(); drawLayers(); }

          function openBuilderWithModel(nextModel, isEditType = null) {
            editingType = isEditType;
            model = nextModel;
            model.elements = (model.elements || []).map(p => ({ ...p, ...(p.type === 'button' || p.type === 'toggle' ? { actions: normActionList(p) } : {}) }));
            if (!editingType) syncUniqueSlug();
            selectedIds = new Set(); primarySelectedId = null; focusedPartInGroup = false;
            preview = false; previewRuntime = null; dragState = null; activeGuides = [];
            undoStack = []; redoStack = []; syncHistoryBtns();
            $('#vb-name').value = model.name;
            $('#vb-type').value = model.type;
            $('#vb-width').value = model.width;
            $('#vb-height').value = model.height;
            $('#vb-preview').textContent = 'Preview';
            $('#vb-save').textContent = editingType ? 'Save changes' : 'Save component';
            syncVariables(); draw(); modal.classList.add('open');
            requestAnimationFrame(() => fitZoom());
          }

          function openBuilder(type = '') {
            if (type) {
              const saved = window.KineticComponentManager.getVisualModel(type);
              const def = window.KineticComponents.get(type);
              if (!saved || !def) throw new Error('This component cannot be edited visually.');
              openBuilderWithModel({
                name: def.name || saved.name || 'My Component',
                type,
                width: Number(saved.width) || def.width || 800,
                height: Number(saved.height) || def.height || 450,
                title: saved.title || '',
                subtitle: saved.subtitle || '',
                variables: Array.isArray(saved.variables) ? saved.variables.map(v => ({ ...v })) : [],
                elements: Array.isArray(saved.elements) ? saved.elements.map(clonePartFast) : [],
                version: def.version || 1,
              }, type);
              status(`Editing “${model.name}”.`);
            } else {
              const name = 'Custom Block';
              openBuilderWithModel({
                name,
                type: VBH.slugifyComponentType(name, existingTypes(), null),
                width: 800, height: 450, title: '', subtitle: '', variables: [], elements: [], version: 1,
              }, null);
              status('Pick a starter template or add parts from the left.');
            }
          }

          function duplicateComponent(type) {
            const saved = window.KineticComponentManager.getVisualModel(type);
            const def = window.KineticComponents.get(type);
            if (!saved || !def) throw new Error('This component cannot be duplicated visually.');
            const copyName = `${def.name || 'Component'} Copy`;
            openBuilderWithModel({
              name: copyName,
              type: VBH.slugifyComponentType(copyName, existingTypes(), null),
              width: Number(saved.width) || 800,
              height: Number(saved.height) || 450,
              title: saved.title || '',
              subtitle: saved.subtitle || '',
              variables: Array.isArray(saved.variables) ? saved.variables.map(v => ({ ...v })) : [],
              elements: Array.isArray(saved.elements) ? saved.elements.map(clonePartFast) : [],
              version: 1,
            }, null);
            status(`Editing copy of “${def.name}”. Save when ready.`);
          }

          function syncVariables() {
            const host = $('#vb-vars-list'); host.replaceChildren();
            if (!model.variables.length) {
              const empty = document.createElement('div'); empty.className = 'vb-muted'; empty.textContent = 'No variables yet.';
              host.appendChild(empty); return;
            }
            model.variables.forEach(v => {
              const usage = countVarUsage(v.name);
              const line = document.createElement('div'); line.className = 'vb-var-row';
              const label = document.createElement('span'); label.style.cssText = 'min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
              label.textContent = `${v.name} = ${v.value}${usage ? ` · ${usage}×` : ''}`;
              const del = document.createElement('button'); del.type = 'button'; del.textContent = '×'; del.title = 'Remove variable';
              del.addEventListener('click', () => {
                pushUndo();
                const removed = v.name;
                model.variables = model.variables.filter(x => x !== v);
                model.elements.forEach(part => {
                  if (part.bind === removed) part.bind = '';
                  if (Array.isArray(part.actions)) {
                    part.actions = part.actions.map(a => ({
                      ...a,
                      ...(a.variable === removed ? { type: 'none', variable: '' } : {}),
                      ...(a.conditionVariable === removed ? { condition: 'always', conditionVariable: '' } : {}),
                    }));
                  }
                });
                syncVariables(); draw(); status(`Removed variable “${removed}”.`);
              });
              line.append(label, del); host.appendChild(line);
            });
          }

          function addVariable() {
            const name = String($('#vb-var-name').value || '').trim().replace(/[^a-zA-Z0-9_]/g, '_');
            if (!/^[a-zA-Z_][a-zA-Z0-9_]{0,31}$/.test(name)) { status('Variable name must start with a letter or underscore.', true); return; }
            if (model.variables.some(v => v.name === name)) { status('That variable already exists.', true); return; }
            pushUndo();
            let value = String($('#vb-var-value').value || '0');
            if (value === 'true') value = true;
            else if (value === 'false') value = false;
            else if (value.trim() !== '' && Number.isFinite(Number(value))) value = Number(value);
            model.variables.push({ name, value });
            $('#vb-var-name').value = ''; $('#vb-var-value').value = '';
            syncVariables(); renderInspector(); drawLayers(); status(`Added variable “${name}”.`);
          }

          function setPreview(on) {
            preview = !!on;
            $('#vb-preview').textContent = preview ? 'Edit' : 'Preview';
            $('#vb-preview').classList.toggle('active', preview);
            $('#vb-mode-label').textContent = preview ? 'Preview mode · Test interactions live' : 'Edit mode · Drag to select or move';
            syncToolbarSelectionState();
            if (preview) {
              if (selectionBoxEl) selectionBoxEl.style.display = 'none';
              if (marqueeBoxEl) marqueeBoxEl.style.display = 'none';
              previewRuntime = createDeclarativeRuntime({ data: { variables: model.variables, elements: model.elements } });
              renderPreview();
            } else {
              draw();
            }
          }

          function addAtDrop(type, event) {
            const rect = canvas.getBoundingClientRect();
            const x = clampLocal((event.clientX - rect.left) / rect.width * model.width, 0, model.width - 80);
            const y = clampLocal((event.clientY - rect.top) / rect.height * model.height, 0, model.height - 40);
            addPart(type, x, y);
          }

          function handleCanvasPointerDown(event) {
            if (preview || !model || event.button !== 0) return;
            if (event.target.closest('.vb-empty-overlay')) return;
            const rect = canvas.getBoundingClientRect();
            const handle = event.target.closest('[data-resize-dir]');
            if (handle && selectedIds.size) {
              const selParts = getSelectedParts();
              const origBounds = VBH.computeSelectionBounds(selParts);
              if (!origBounds) return;
              dragState = {
                mode: 'resize',
                dir: handle.dataset.resizeDir,
                moved: false,
                startX: event.clientX,
                startY: event.clientY,
                rect,
                origBounds,
                origins: selParts.map(p => ({ id: p.id, type: p.type, orientation: p.orientation, x: p.x, y: p.y, w: p.w, h: p.h, fontSize: p.fontSize })),
              };
              bindActiveDragListeners();
              event.preventDefault();
              event.stopPropagation();
              return;
            }
            const node = event.target.closest('[data-part-id]');
            if (!node) {
              const startModelX = (event.clientX - rect.left) / rect.width * model.width;
              const startModelY = (event.clientY - rect.top) / rect.height * model.height;
              const baseIds = event.shiftKey ? new Set(selectedIds) : new Set();
              if (!event.shiftKey && selectedIds.size) setSelection([]);
              dragState = {
                mode: 'marquee',
                moved: false,
                startX: event.clientX,
                startY: event.clientY,
                startModelX,
                startModelY,
                rect,
                baseIds,
                additive: !!event.shiftKey,
              };
              bindActiveDragListeners();
              event.preventDefault();
              return;
            }
            const p = model.elements.find(x => x.id === node.dataset.partId);
            if (!p) return;
            if (event.shiftKey) {
              const memberIds = (p.groupId && !focusedPartInGroup) ? VBH.expandSelectionWithGroups(model.elements, [p.id]) : [p.id];
              const next = new Set(selectedIds);
              const allIn = memberIds.every(id => next.has(id));
              if (allIn) memberIds.forEach(id => next.delete(id));
              else memberIds.forEach(id => next.add(id));
              setSelection(next, { primary: p.id, focused: focusedPartInGroup });
            } else {
              const alreadySelectedSingle = selectedIds.size === 1 && selectedIds.has(p.id);
              const alreadyInSelectedGroup = p.groupId && selectedIds.has(p.id);
              if (!alreadySelectedSingle && !alreadyInSelectedGroup) {
                const targetIds = p.groupId ? VBH.expandSelectionWithGroups(model.elements, [p.id]) : [p.id];
                setSelection(targetIds, { primary: p.id, focused: false });
              }
            }
            const selParts = getSelectedParts();
            if (!selParts.length) return;
            const origBounds = VBH.computeSelectionBounds(selParts);
            dragSnapSiblings = model.elements.filter(x => !selectedIds.has(x.id)).map(x => ({ x: x.x, y: x.y, w: x.w, h: x.h }));
            dragState = {
              mode: 'move',
              moved: false,
              startX: event.clientX,
              startY: event.clientY,
              rect,
              origBounds,
              origins: selParts.map(item => ({ id: item.id, x: item.x, y: item.y, w: item.w, h: item.h })),
            };
            bindActiveDragListeners();
            event.preventDefault();
          }

          function handleCanvasDblClick(event) {
            if (preview || !model) return;
            const node = event.target.closest('[data-part-id]');
            if (!node) return;
            const p = model.elements.find(x => x.id === node.dataset.partId);
            if (!p || !p.groupId) return;
            selectPartOnly(p.id, { focused: true });
            status('Editing single part inside group. Click outside or press Escape to exit.');
          }

          function flushDragFrame() {
            dragRaf = 0;
            const event = pendingDragEvent;
            pendingDragEvent = null;
            if (!dragState || !event || !model) return;
            const dxPx = event.clientX - dragState.startX;
            const dyPx = event.clientY - dragState.startY;
            if (dragState.mode === 'marquee') {
              if (!dragState.moved && Math.hypot(dxPx, dyPx) < 3) return;
              dragState.moved = true;
              const curModelX = clampLocal((event.clientX - dragState.rect.left) / dragState.rect.width * model.width, 0, model.width);
              const curModelY = clampLocal((event.clientY - dragState.rect.top) / dragState.rect.height * model.height, 0, model.height);
              const x1 = clampLocal(dragState.startModelX, 0, model.width);
              const y1 = clampLocal(dragState.startModelY, 0, model.height);
              const rx = Math.min(x1, curModelX), ry = Math.min(y1, curModelY);
              const rw = Math.abs(curModelX - x1), rh = Math.abs(curModelY - y1);
              if (marqueeBoxEl) {
                marqueeBoxEl.style.display = 'block';
                marqueeBoxEl.style.left = (rx / model.width * 100) + '%';
                marqueeBoxEl.style.top = (ry / model.height * 100) + '%';
                marqueeBoxEl.style.width = (rw / model.width * 100) + '%';
                marqueeBoxEl.style.height = (rh / model.height * 100) + '%';
              }
              const hits = VBH.computeMarqueeHits(model.elements, { x: rx, y: ry, w: rw, h: rh }, true);
              selectedIds = new Set([...dragState.baseIds, ...hits]);
              primarySelectedId = selectedIds.size ? selectedIds.values().next().value : null;
              syncSelectionOverlay();
              return;
            }
            if (!dragState.moved && Math.hypot(dxPx, dyPx) < 1) return;
            if (!dragState.moved) { pushUndo(); dragState.moved = true; }
            const scaleX = model.width / dragState.rect.width;
            const scaleY = model.height / dragState.rect.height;
            const dx = dxPx * scaleX;
            const dy = dyPx * scaleY;
            if (dragState.mode === 'resize') {
              const ob = dragState.origBounds;
              const isSingle = dragState.origins.length === 1;
              const single = isSingle ? dragState.origins[0] : null;
              const minW = (single && single.type === 'divider' && single.orientation === 'vertical') ? 2 : (isSingle ? 16 : 20);
              const minH = (single && single.type === 'divider' && single.orientation !== 'vertical') ? 2 : (isSingle ? 16 : 16);
              let left = ob.x, top = ob.y, right = ob.x + ob.w, bottom = ob.y + ob.h;
              const dir = dragState.dir || 'se';
              if (dir.includes('w')) left = clampLocal(ob.x + dx, 0, right - minW);
              if (dir.includes('e')) right = clampLocal(ob.x + ob.w + dx, left + minW, model.width);
              if (dir.includes('n')) top = clampLocal(ob.y + dy, 0, bottom - minH);
              if (dir.includes('s')) bottom = clampLocal(ob.y + ob.h + dy, top + minH, model.height);
              if (event.shiftKey && dir.length === 2 && ob.h > 0 && ob.w > 0) {
                const ratio = ob.w / ob.h;
                let nw = right - left, nh = bottom - top;
                if (nw / nh > ratio) nh = nw / ratio;
                else nw = nh * ratio;
                nw = Math.max(minW, nw);
                nh = Math.max(minH, nh);
                if (dir.includes('w')) left = Math.max(0, right - nw);
                else right = Math.min(model.width, left + nw);
                if (dir.includes('n')) top = Math.max(0, bottom - nh);
                else bottom = Math.min(model.height, top + nh);
                const actualW = right - left, actualH = bottom - top;
                const lockedScale = Math.min(actualW / ob.w, actualH / ob.h);
                const lw = Math.max(minW, ob.w * lockedScale);
                const lh = Math.max(minH, ob.h * lockedScale);
                if (dir.includes('w')) left = right - lw; else right = left + lw;
                if (dir.includes('n')) top = bottom - lh; else bottom = top + lh;
              }
              const toBounds = { x: left, y: top, w: right - left, h: bottom - top };
              if (isSingle) {
                const p = model.elements.find(item => item.id === single.id);
                if (p) {
                  p.x = Math.round(toBounds.x);
                  p.y = Math.round(toBounds.y);
                  p.w = Math.round(toBounds.w);
                  p.h = Math.round(toBounds.h);
                  patchPartPosition(p);
                }
              } else {
                const scaled = VBH.scalePartsProportionally(dragState.origins, ob, toBounds);
                scaled.forEach(s => {
                  const p = model.elements.find(item => item.id === s.id);
                  if (!p) return;
                  p.x = s.x; p.y = s.y; p.w = s.w; p.h = s.h; p.fontSize = s.fontSize;
                  patchPartPositionAndFont(p);
                });
              }
              activeGuides = [];
              syncSelectionOverlay();
              syncGuideElements(activeGuides);
              syncPosInputs();
            } else {
              const ob = dragState.origBounds;
              let nx = clampLocal(ob.x + dx, 0, model.width - ob.w);
              let ny = clampLocal(ob.y + dy, 0, model.height - ob.h);
              if (snapEnabled && !event.shiftKey) {
                const snap = VBH.computeSnapGuides({ x: nx, y: ny, w: ob.w, h: ob.h }, dragSnapSiblings || [], model.width, model.height, 6);
                nx = snap.x; ny = snap.y; activeGuides = snap.guides;
              } else {
                nx = Math.round(nx); ny = Math.round(ny); activeGuides = [];
              }
              const moveDx = nx - ob.x;
              const moveDy = ny - ob.y;
              dragState.origins.forEach(o => {
                const p = model.elements.find(item => item.id === o.id);
                if (!p) return;
                p.x = Math.round(o.x + moveDx);
                p.y = Math.round(o.y + moveDy);
                patchPartPosition(p);
              });
              syncSelectionOverlay();
              syncGuideElements(activeGuides);
              syncPosInputs();
            }
          }

          function handleCanvasPointerMove(event) {
            if (!dragState) return;
            pendingDragEvent = event;
            if (!dragRaf) dragRaf = requestAnimationFrame(flushDragFrame);
          }

          function handleCanvasPointerUp() {
            if (!dragState) return;
            if (dragRaf) { cancelAnimationFrame(dragRaf); dragRaf = 0; }
            if (pendingDragEvent) flushDragFrame();
            const mode = dragState.mode;
            const moved = dragState.moved;
            dragState = null;
            dragSnapSiblings = null;
            activeGuides = [];
            syncGuideElements([]);
            if (marqueeBoxEl) marqueeBoxEl.style.display = 'none';
            unbindActiveDragListeners();
            if (mode === 'marquee') {
              renderInspector();
              $('#vb-count-info').textContent = `${model.elements.length} part${model.elements.length === 1 ? '' : 's'} · ${model.variables.length} var${model.variables.length === 1 ? '' : 's'}${selectedIds.size > 1 ? ` · ${selectedIds.size} selected` : ''}`;
              if (moved && selectedIds.size) status(`Selected ${selectedIds.size} part${selectedIds.size === 1 ? '' : 's'}.`);
              return;
            }
            if (moved) {
              syncPosInputs();
              status(mode === 'resize' ? 'Updated size.' : 'Updated position.');
            }
          }

          function normalizeModel() {
            const name = String($('#vb-name').value || '').trim();
            if (!name) throw new Error('Enter a component name.');
            model.name = name;
            if (!editingType) syncUniqueSlug();
            if (!model.elements.length) throw new Error('Add at least one part or pick a starter template.');
            const w = clampLocal($('#vb-width').value, 240, 1280), h = clampLocal($('#vb-height').value, 160, 720);
            model.width = w; model.height = h;
            model.elements.forEach(p => {
              p.x = Math.round(clampLocal(p.x, 0, Math.max(0, w - 16)));
              p.y = Math.round(clampLocal(p.y, 0, Math.max(0, h - (p.type === 'divider' ? 2 : 16))));
              p.w = Math.round(clampLocal(p.w, p.type === 'divider' ? 2 : 16, w - p.x));
              p.h = Math.round(clampLocal(p.h, p.type === 'divider' ? 2 : 16, h - p.y));
              p.fontSize = clampLocal(p.fontSize, 8, 96);
              if (p.type === 'image' && p.src) p.src = safeImgSrc(p.src);
              if (p.type === 'button' || p.type === 'toggle') { p.actions = normActionList(p); delete p.action; }
            });
            model.elements.forEach(p => {
              if ((p.type === 'slider' || p.type === 'progress') && Number(p.max) < Number(p.min)) throw new Error(`“${p.text}” max must be ≥ min.`);
              if (p.type === 'button' || p.type === 'toggle') {
                normActionList(p).forEach((a, i) => {
                  if (['show', 'hide', 'toggle', 'set-text'].includes(a.type) && !model.elements.some(t => t.id === a.target)) throw new Error(`“${p.text}” action ${i + 1} needs a target part.`);
                  if (['increment', 'decrement', 'set-variable', 'toggle-variable'].includes(a.type) && !model.variables.some(v => v.name === a.variable)) throw new Error(`“${p.text}” action ${i + 1} needs a variable.`);
                  if (a.condition && a.condition !== 'always' && !model.variables.some(v => v.name === a.conditionVariable)) throw new Error(`“${p.text}” action ${i + 1} needs a condition variable.`);
                });
              }
              if (['input', 'slider', 'progress', 'toggle', 'text'].includes(p.type) && p.bind && !model.variables.some(v => v.name === p.bind)) {
                throw new Error(`Binding “${p.bind}” refers to a missing variable.`);
              }
            });
            return model;
          }

          function saveComponent() {
            try {
              const m = normalizeModel();
              m.version = editingType ? Math.max(1, Number(model.version) || 1) + 1 : 1;
              const payload = {
                name: m.name,
                type: editingType || m.type,
                title: m.title,
                subtitle: m.subtitle,
                width: m.width,
                height: m.height,
                elements: m.elements,
                variables: m.variables,
                version: m.version,
              };
              const check = declarativeHelpers.validateDeclarativeVisualModel(payload, { requireType: true, defaultType: payload.type });
              if (!check.ok) throw new Error(check.error);
              const type = editingType
                ? window.KineticComponentManager.updateVisualModel(editingType, check.value)
                : window.KineticComponentManager.installVisualModel(check.value);
              status(`${editingType ? 'Updated' : 'Saved'} “${m.name}” (${type}).`);
              closeBuilder(); window.KineticComponentManager.refresh();
            } catch (error) { status(error.message || String(error), true); }
          }

          win.querySelectorAll('[data-add]').forEach(button => {
            button.addEventListener('click', () => { if (preview) setPreview(false); addPart(button.dataset.add); });
            button.addEventListener('dragstart', event => { event.dataTransfer?.setData('text/plain', button.dataset.add); if (event.dataTransfer) event.dataTransfer.effectAllowed = 'copy'; });
          });
          canvas.addEventListener('dragover', event => { if (!preview) { event.preventDefault(); if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'; } });
          canvas.addEventListener('drop', event => { if (preview) return; const type = event.dataTransfer?.getData('text/plain'); if (type) { event.preventDefault(); addAtDrop(type, event); } });
          canvasWrap.addEventListener('pointerdown', handleCanvasPointerDown);
          canvas.addEventListener('dblclick', handleCanvasDblClick);
          canvasWrap.addEventListener('wheel', event => {
            if (event.ctrlKey || event.metaKey) {
              event.preventDefault();
              const factor = event.deltaY < 0 ? 1.1 : (1 / 1.1);
              applyZoom(canvasZoom * factor);
            }
          }, { passive: false });
          $('#vb-add-var').addEventListener('click', addVariable);
          $('#vb-templates').addEventListener('click', openTemplateModal);
          $('#vb-undo').addEventListener('click', undo);
          $('#vb-redo').addEventListener('click', redo);
          $('#vb-group').addEventListener('click', groupSelected);
          $('#vb-ungroup').addEventListener('click', ungroupSelected);
          $('#vb-zoom-in').addEventListener('click', () => applyZoom(canvasZoom * 1.15));
          $('#vb-zoom-out').addEventListener('click', () => applyZoom(canvasZoom / 1.15));
          $('#vb-zoom-reset').addEventListener('click', () => applyZoom(1));
          $('#vb-zoom-fit').addEventListener('click', fitZoom);
          $('#vb-snap').addEventListener('click', () => { snapEnabled = !snapEnabled; $('#vb-snap').classList.toggle('active', snapEnabled); canvas.classList.toggle('show-grid', snapEnabled && !preview); });
          $('#vb-preview').addEventListener('click', () => setPreview(!preview));
          $('#vb-save').addEventListener('click', saveComponent);
          $('#vb-close').addEventListener('click', closeBuilder);
          $('#vb-width').addEventListener('change', () => { pushUndo(); model.width = clampLocal($('#vb-width').value, 240, 1280); $('#vb-width').value = model.width; draw(); fitZoom(); });
          $('#vb-height').addEventListener('change', () => { pushUndo(); model.height = clampLocal($('#vb-height').value, 160, 720); $('#vb-height').value = model.height; draw(); fitZoom(); });
          $('#vb-name').addEventListener('input', () => { model.name = $('#vb-name').value; if (!editingType) syncUniqueSlug(); });
          modal.addEventListener('click', event => { if (event.target === modal) closeBuilder(); });
          __lc.on(document, 'keydown', event => {
            if (!modal.classList.contains('open')) return;
            const k = event.key.toLowerCase();
            if (event.key === 'Escape') {
              event.preventDefault();
              event.stopPropagation();
              if (templateModal) { closeTemplateModal(); return; }
              if (selectedIds.size) { setSelection([]); status('Deselected.'); return; }
              closeBuilder(); return;
            }
            const tag = document.activeElement?.tagName;
            const inInput = !!(tag && /^(INPUT|TEXTAREA|SELECT)$/.test(tag));
            const mod = event.ctrlKey || event.metaKey;
            if (mod && (k === '=' || k === '+')) { event.preventDefault(); event.stopPropagation(); applyZoom(canvasZoom * 1.15); return; }
            if (mod && k === '-') { event.preventDefault(); event.stopPropagation(); applyZoom(canvasZoom / 1.15); return; }
            if (mod && k === '0') { event.preventDefault(); event.stopPropagation(); applyZoom(1); return; }
            if (inInput) return;
            if (mod && k === 'z' && !event.shiftKey) { event.preventDefault(); event.stopPropagation(); undo(); return; }
            if (mod && (k === 'y' || (k === 'z' && event.shiftKey))) { event.preventDefault(); event.stopPropagation(); redo(); return; }
            if (mod && k === 'a') { event.preventDefault(); event.stopPropagation(); selectAllParts(); return; }
            if (mod && k === 'g' && !event.shiftKey) { event.preventDefault(); event.stopPropagation(); groupSelected(); return; }
            if (mod && k === 'g' && event.shiftKey) { event.preventDefault(); event.stopPropagation(); ungroupSelected(); return; }
            if (mod && k === 'c') { event.preventDefault(); event.stopPropagation(); copySelected(false); return; }
            if (mod && k === 'x') { event.preventDefault(); event.stopPropagation(); cutSelected(); return; }
            if (mod && k === 'v') { event.preventDefault(); event.stopPropagation(); pasteClipboard(); return; }
            if (mod && k === 'd') { event.preventDefault(); event.stopPropagation(); duplicateSelectedParts(); return; }
            if ((event.key === 'Delete' || event.key === 'Backspace') && selectedIds.size) { event.preventDefault(); event.stopPropagation(); deleteSelectedParts(false); return; }
            if (selectedIds.size && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
              event.preventDefault();
              event.stopPropagation();
              const selParts = getSelectedParts();
              const bounds = VBH.computeSelectionBounds(selParts);
              if (!bounds) return;
              if (!event.repeat) pushUndo();
              const step = event.shiftKey ? 10 : 1;
              let dx = 0, dy = 0;
              if (event.key === 'ArrowLeft') dx = -Math.min(step, bounds.x);
              if (event.key === 'ArrowRight') dx = Math.min(step, model.width - (bounds.x + bounds.w));
              if (event.key === 'ArrowUp') dy = -Math.min(step, bounds.y);
              if (event.key === 'ArrowDown') dy = Math.min(step, model.height - (bounds.y + bounds.h));
              selParts.forEach(p => {
                p.x = Math.round(p.x + dx);
                p.y = Math.round(p.y + dy);
                patchPartPosition(p);
              });
              syncSelectionOverlay();
              syncPosInputs();
            }
          });
          window.KineticVisualBuilder = Object.freeze({
            create: () => openBuilder(''),
            edit: type => openBuilder(String(type || '')),
            duplicate: type => duplicateComponent(String(type || '')),
            openFromModel: m => openBuilderWithModel({ ...cloneModelFast(m), version: 1 }, null),
          });
        })();

        /* Close the block panel once something has been added from it */
        const drawer = document.getElementById('rail-drawer');
        let before = 0;
        drawer.addEventListener('click', () => { before = getCurrentSlide().elements.length; }, true);
        drawer.addEventListener('click', () => {
          if (getCurrentSlide().elements.length <= before) return;
          const activePanel = drawer.querySelector('[data-rail-panel]:not(.hidden)')?.dataset.railPanel;
          // Keep My Blocks open after inserting a reusable component so the library remains in reach.
          if (activePanel === 'components') return;
          drawer.classList.add('hidden');
          document.getElementById('btn-collapse-rail').innerHTML = '&raquo;';
          fitArtboard();
        });
      })();

  return () => {
    if (__disposed) return;
    __disposed = true;
    __intervals.forEach(id => __lc.clearInterval(id));
    __intervals.length = 0;
    try { delete window.KineticThemeStudio; } catch (_) {}
    try { __lc.dispose(); } catch (_) {}
  };
}
