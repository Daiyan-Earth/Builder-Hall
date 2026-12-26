import { mountNavigation, mountSelection, mountWorkspace, mountWelcome } from './ui/desktopEditor.js';
import { overflowIndex, panelTransition, saveLabel } from './ui/editorLayout.ts';
import { observeThumbnails } from './ui/thumbnailLayout.ts';
import { openDialog, closeDialog, activeDialog, disposeDialogs } from './ui/modalManager.ts';
import { IMPORT_LIMITS, deckLimitError, createJsonBackup } from './deckLimits.js';
import { EditorHistory, snapshot as copyDeck } from './history.ts';
import { mountPresenterTools } from './mountPresenterTools.js';
import { createDefaults } from './createDefaults.js';
import { createShapeRenderer } from './createShapeRenderer.js';
import { compressImageFile } from './compressImageFile.js';
import { createRegistry } from './createRegistry.js';
import { loadOnce } from './features.ts';
import { createInteractiveRenderers } from './createInteractiveRenderers.js';
import { createChartRenderers } from './createChartRenderers.js';
import { createWidgetState } from './createWidgetState.js';
import { createShowcase } from './createShowcase.js';
import { createDeckValidator } from './createDeckValidator.js';
import { createVisualRenderer } from './createVisualRenderer.js';
import { createInspectors } from './createInspectors.js';
import { mountMyBlocks } from './mountMyBlocks.js';
/* eslint-disable */
// @ts-nocheck
import { serializeDeck } from './serializeDeck.js';
import { browserDeckStorage, StaleLibraryError } from './deckStorage.ts';
import { mountDeckLibraryUI } from './deckLibraryUI.js';
import { DeckLibrary } from './deckLibrary.ts';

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
  const isStudioModalOpen = () => !!activeDialog() || !!document.getElementById('keys-dlg')?.open;
  __lc.add(disposeDialogs);
  let filmstripThumbsDirty = true;
  let layersDirty = true;
  const invalidateFilmstripThumbs = () => { filmstripThumbsDirty = true; };
  const loadHtmlToImage = loadOnce(() => deps.loadImage ? deps.loadImage() : Promise.resolve(deps.htmlToImage));
  let opening = false;
  async function useFeature(label, load, open) {
    if (opening || __disposed) return;
    opening = true;
    const timer = __lc.setTimeout(() => showToast('Loading ' + label + '…', 1200), 180);
    try {
      const api = await load();
      if (!__disposed && api) await open(api);
    } catch {
      if (!__disposed) showToast('Could not open ' + label + '. Please retry.', 4500);
    } finally {
      opening = false;
      __lc.clearTimeout(timer);
    }
  }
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
        try {
          const channel = new BroadcastChannel(SAVE_KEY);
          window.__deckBC = channel;
          __lc.add(() => { channel.close(); if (window.__deckBC === channel) delete window.__deckBC; });
          channel.onmessage = () => { try { showToast('DECK EDITED IN ANOTHER TAB. RELOAD BEFORE EDITING', 8000); } catch (_) {} }; } catch (_) {}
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

      const buildShapeSvgMarkup = createShapeRenderer({ clamp, escHtml });
      function displayRichHtml(rawHtml) {
        const clean = sanitizeRichHtml(rawHtml);
        if (isEditMode) return clean;
        return clean.replace(/\{\{\s*([\w-]+)\s*\}\}/g, (_, k) => {
          const val = String(iRuntime.vars[k] ?? 0);
          return val.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
        });
      }

      // Component type lists are compatibility views over the component registry.
      const {
        BASIC_COMPONENT_TYPES, BLOCK_CATALOG, BUILTIN_COMPONENT_TYPES, COMPONENT_DISABLED_TYPES,
        COMPONENT_REGISTRY, INTERACTIVE_TYPES, LEGACY_COMPONENT_TYPES, LEGACY_TYPES,
        getComponentDefinition, normalizeComponentData, registerComponent
      } = createRegistry({ deepClone, readComponentField, writeComponentField });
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


      // Shared authoritative starter SVG constants injected from src/studio/starterAssets.ts
      const STARTER_DIAGRAM_SVG = deps.starterAssets.STARTER_DIAGRAM_SVG;
      const STARTER_MEDIA_SVG = deps.starterAssets.STARTER_MEDIA_SVG;
      const safeImgSrcOrStarter = deps.starterAssets.safeImgSrcOrStarter;

      const BUILTIN_COMPONENT_DEFAULTS = createDefaults({ STARTER_DIAGRAM_SVG, STARTER_MEDIA_SVG });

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

      const previewElementIsolation = new WeakMap();
      const getPreviewIsolation = (el) => (el && typeof el === 'object' ? (previewElementIsolation.get(el) || null) : null);
      const {
        renderDiffSliderComponent, renderDragMatchComponent, renderFlipCardComponent,
        renderHotspotRevealComponent, renderIndexGridComponent, renderMediaBlockComponent,
        renderQuizPollComponent, renderSliderCalcComponent, renderTabbedViewComponent,
        renderTimelineStepperComponent
      } = createInteractiveRenderers({
        addWidgetTimer, buildElementContent, clamp, classifyEmbedUrl, clearWidgetTimers,
        deepClone, embedSandbox, ensureRuntime, escHtml, evalSafeFormula, goToSlideById,
        getPreviewIsolation,
        isComponentOnly, recordHistory, renderRightBlockInspector, runActions,
        safeImgSrcOrStarter, sanitizeSafeCssFilter, sanitizeSafeObjectPos, showComponentToast,
        shuffleIndices, syncLiveBindings,
        state: {
          get deck() { return deck; },
          get iRuntime() { return iRuntime; },
          get isEditMode() { return isEditMode; },
          get testingId() { return testingId; },
          get rightInspector() { return rightInspector; },
          get standaloneSnapshotSlides() { return standaloneSnapshotSlides; },
        }
      });
      const {
        renderChartBlockComponent, renderCodeWalkComponent, renderDataGraphComponent,
        renderGraphPlotComponent, renderNetworkGraphComponent, renderTableBlockComponent
      } = createChartRenderers({
        buildElementContent, clamp, compileGraphExpr, displayText, ensureRuntime, escHtml,
        graphFmt, graphNiceStep, isComponentOnly, netLayout, netModel, netShortestPath,
        normalizeVizColorMode, paintCodeWalk, readable: (...args) => readable(...args),
        resolveVizColor, runActions, sanitizeSafeColor, scheduleMountRaf, syncLiveBindings,
        state: {
          get deck() { return deck; },
          get iRuntime() { return iRuntime; },
          get isEditMode() { return isEditMode; },
          get testingId() { return testingId; },
          get GRAPH_CONSTS() { return GRAPH_CONSTS; },
        }
      });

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

      const { BUILTIN_COMPONENT_RUNTIMES } = createWidgetState({ shuffleIndices, state: { get iRuntime() { return iRuntime; } } });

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
      const { createStarterDeck } = createShowcase({ defaultBlockData, uid });

      /* ----------------------------------------------------------------------
         3. CORE APPLICATION STATE & DOM REFERENCES
         ---------------------------------------------------------------------- */
      const embeddedDeckEl = isComponentOnly ? null : document.getElementById('kinetic-embedded-deck');
      const isPlayerOnly = !!embeddedDeckEl || isComponentOnly;
      let deck = createStarterDeck();
      let selectedId = null;
      let selectedIds = new Set();
      let elementClipboard = [];
      const clipboardDesigns = new Map();
      let clipboardPasteCount = 0;
      let testingId = null;       // When an interactive block is in live "Test" mode inside Edit mode
      let editingTextId = null;   // When a text/shape element is in inline contenteditable mode
      let isEditMode = !isPlayerOnly && !isComponentOnly;
      let wasEditBeforeFull = true;
      let isFullView = false;
      let smartSnap = true;
      let stageScale = 1;
      let renderSlideOverride = null; // set while building print pages or My Slides previews so connectors resolve on their own slide
      let renderThemeOverride = null; // set while rendering isolated My Slides previews so draft theme colors/fonts apply cleanly
      let renderSlideIndexOverride = -1;
      let renderPreviewIsolation = null; // { timers: number[], runtimeIds: string[], vars: Record<string, any> }
      const getActiveRenderTheme = () => renderThemeOverride || deck.theme;
      const getActiveRuntimeVars = () => (renderPreviewIsolation ? renderPreviewIsolation.vars : iRuntime.vars);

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
      function addWidgetTimer(fn, ms) {
        const id = setTimeout(fn, ms);
        if (renderPreviewIsolation) renderPreviewIsolation.timers.push(id);
        else widgetTimers.push(id);
        return id;
      }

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



      function runActions(el, trigger = 'click', delay = 0, opts = {}) {
        const matching = (el.actions || []).filter(a => (a.on || 'click') === trigger && (trigger !== 'enter' || (Number(a.delay) || 0) === delay));
        if (!matching.length) return;
        const previewIso = getPreviewIsolation(el);
        const scopedVars = previewIso ? previewIso.vars : iRuntime.vars;
        const scopedShown = previewIso ? previewIso.shown : iRuntime.shown;
        const condScoped = (c) => {
          if (!c || !c.name) return true;
          const l = scopedVars[c.name] ?? 0, r = c.value ?? '';
          const num = l !== '' && r !== '' && !isNaN(l) && !isNaN(r);
          const A = num ? Number(l) : String(l), B = num ? Number(r) : String(r);
          switch (c.op) { case '==': return A == B; case '!=': return A != B; case '>': return A > B; case '<': return A < B; case '>=': return A >= B; case '<=': return A <= B; default: return true; }
        };
        const findTarget = (targetId) => {
          if (!targetId || targetId === 'self') return el;
          if (previewIso && Array.isArray(previewIso.slide?.elements)) {
            return previewIso.slide.elements.find(x => x.id === targetId) || null;
          }
          return findEl(targetId);
        };
        let jump = null, stepNext = false; const anims = [];
        matching.forEach(a => {
          if (a.if && !condScoped(a.if)) return;
          const tgt = findTarget(a.target);
          switch (a.type) {
            case 'goto': case 'next': case 'prev': if (!jump) jump = a; break;
            case 'step-next': stepNext = true; break;
            case 'show': if (tgt) scopedShown[tgt.id] = true; break;
            case 'hide': if (tgt) scopedShown[tgt.id] = false; break;
            case 'toggle': if (tgt) scopedShown[tgt.id] = previewIso ? !(scopedShown[tgt.id] ?? !tgt.startHidden) : !isShownNow(tgt); break;
            case 'setvar': if (a.name) scopedVars[a.name] = a.value ?? ''; break;
            case 'addvar': if (a.name) scopedVars[a.name] = (Number(scopedVars[a.name]) || 0) + (Number(a.value) || 0); break;
            case 'anim': if (tgt) anims.push([tgt.id, a.anim || 'pulse']); break;
          }
        });
        if (previewIso) {
          if (jump && typeof previewIso.onNavigate === 'function') {
            const pSlides = Array.isArray(previewIso.slides) ? previewIso.slides : [];
            const curIdx = Math.max(0, pSlides.findIndex(sl => sl && sl.id === previewIso.activeSlideId));
            if (jump.type === 'next' && pSlides[curIdx + 1]) previewIso.onNavigate(pSlides[curIdx + 1].id);
            else if (jump.type === 'prev' && pSlides[curIdx - 1]) previewIso.onNavigate(pSlides[curIdx - 1].id);
            else if (jump.type === 'goto' && pSlides.some(sl => sl && sl.id === jump.target)) previewIso.onNavigate(jump.target);
          }
          return;
        }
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
      const editorHistory = new EditorHistory();
      let toastTimer = null;
      let saveTimer = null;
      let pendingSaves = 0;
      let saveFailed = false;
      let lastSaveAt = 0;
      let lastBackupAt = 0;
      let editsSinceBackup = 0;
      let backupNudged = false;
      let editRevision = 0;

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
      let desktopActions;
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
      let deckBlocks;
      const { HEX6, normalizeDeck } = createDeckValidator({
        prepareBlocks: (records, types) => deckBlocks?.prepare(records, types),
        BASIC_COMPONENT_TYPES, cleanName, createStarterDeck, declarativeHelpers,
        getComponentDefinition, normalizeComponentData, safeImgSrcOrStarter, themeHelpers, uid
      });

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

      studioToast?.setAttribute('role', 'status');
      studioToast?.setAttribute('aria-atomic', 'true');
      function showToast(msg, ms = 1450) {
        studioToastText.textContent = msg;
        studioToast.classList.remove('toast-hidden');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => studioToast.classList.add('toast-hidden'), ms);
      }

      const library = new DeckLibrary(browserDeckStorage(), SAVE_KEY, normalizeDeck, () => uid('deck'));
      let libraryReady = false;
      function restoreBackupStatus(backup) {
        lastBackupAt = backup.lastBackupAt;
        editsSinceBackup = backup.editsSinceBackup;
        backupNudged = false;
        editRevision++;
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
      function activateDeckModel(record) {
        deck = record.model;
        deckBlocks?.activate(deck.declarativeComponents);
        restoreBackupStatus(record.backup);
        lastSaveAt = Date.now();
        editorHistory.clear();
        setSelection([], null);
        resetInteractionRuntime();
        invalidateFilmstripThumbs();
        layersDirty = true;
        applyThemeToDOM();
        renderAll();
        fitArtboard();
        updateHistoryUI();
        refreshSaveStatus();
      }

      function scheduleSave(edited = true) {
        if (isPlayerOnly || !libraryReady) return;
        if (edited) {
          editRevision++;
          editsSinceBackup++;
        }
        clearTimeout(saveTimer);
        saveTimer = setTimeout(saveCurrentDeck, 350);
        refreshSaveStatus();
      }

      const fmtClock = (ts) => new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const fmtStamp = (ts) => new Date(ts).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

      const libraryUI = mountDeckLibraryUI({
        library, lifecycle: __lc, playerOnly: isPlayerOnly, ready: () => libraryReady,
        getDeck: () => deck, saveCurrent: saveCurrentDeck, activateDeckModel,
        buildBlankDeck, createStarterDeck, showToast, openConfirm, fmtStamp,
        onRename(renamed) {
          deck.title = renamed.model.title;
          deckTitleInput.value = deck.title;
          restoreBackupStatus(renamed.backup);
          refreshSaveStatus();
        },
      });

      function refreshSaveStatus() {
        const el = document.getElementById('file-saved-at');
        const warn = document.getElementById('file-save-warn');
        if (warn) warn.classList.toggle('hidden', !saveFailed);
        if (typeof window.__kdsSyncHeaderSaveStatus === 'function') window.__kdsSyncHeaderSaveStatus();
        if (!el) return;
        if (!saveFailed && (saveTimer || pendingSaves)) {
          el.style.color = '';
          el.textContent = saveTimer ? 'Unsaved changes' : 'Saving…';
          return;
        }
        if (saveFailed) {
          el.textContent = 'AUTOSAVE FAILED. Export a backup now.';
          el.style.color = '#D92626';
          return;
        }
        el.style.color = '';
        const saved = lastSaveAt ? `Saved ${fmtClock(lastSaveAt)} (${library.backend}).` : 'Ready.';
        const backup = lastBackupAt ? `Last backup: ${fmtStamp(lastBackupAt)}.` : 'No backup exported yet.';
        el.textContent = `${saved} ${backup}`;
      }

      function serializeDeckModel(targetSlides) {
        return serializeDeck(deck, getComponentDefinition, window.KineticComponentManager, targetSlides);
      }
      async function saveCurrentDeck(flush = false) {
        if (isPlayerOnly || !libraryReady) return false;
        clearTimeout(saveTimer);
        saveTimer = null;
        pendingSaves++;
        refreshSaveStatus();
        try {
          await library.save(serializeDeckModel(), { lastBackupAt, editsSinceBackup }, flush);
          try { window.__deckBC?.postMessage(1); } catch (_) {}
          if (saveFailed) showToast('AUTOSAVE WORKING AGAIN');
          saveFailed = false;
          lastSaveAt = Date.now();
          refreshSaveStatus();
          return true;
        } catch (error) {
          console.warn('Autosave failed', error);
          if (error instanceof StaleLibraryError) {
            showToast('LIBRARY CHANGED IN ANOTHER TAB. SAVE A JSON BACKUP BEFORE RELOADING', 8000);
          } else if (!saveFailed) showToast('AUTOSAVE FAILED. FILE > SAVE EDITABLE (.JSON) TO KEEP YOUR WORK', 6000);
          saveFailed = true;
          refreshSaveStatus();
          return false;
        } finally {
          pendingSaves--;
          refreshSaveStatus();
        }
      }

      __lc.add(() => {
        clearTimeout(saveTimer);
        clearTimeout(toastTimer);
        cancelFilmstripRefresh();
      });

      function flushPendingSave() {
        if (saveTimer || pendingSaves || saveFailed) saveCurrentDeck(true);
      }
      if (!isComponentOnly) {
        __lc.on(window, 'pagehide', flushPendingSave);
        __lc.on(document, 'visibilitychange', () => {
          if (document.visibilityState === 'hidden') flushPendingSave();
        });
      }

      function markBackupDone(revision = editRevision) {
        if (revision !== editRevision) return;
        lastBackupAt = Date.now();
        editsSinceBackup = 0;
        backupNudged = false;
        saveCurrentDeck();
        refreshSaveStatus();
      }

      function updateHistoryUI() {
        btnUndo.disabled = !editorHistory.canUndo;
        btnRedo.disabled = !editorHistory.canRedo;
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
        editorHistory.record(label, prevSnapshot || deck, extra?.componentChange);
        updateHistoryUI();
        scheduleSave();
        if (editsSinceBackup >= 25 && !backupNudged) {
          backupNudged = true;
          showToast('TIP: FILE > SAVE EDITABLE (.JSON) KEEPS A BACKUP COPY', 4500);
        }
        scheduleFilmstripRefresh();
      }

      function moveHistory(direction) {
        let entry;
        try {
          entry = editorHistory.move(direction, deck, change => {
            const target = direction === 'undo' ? change.before : change.after;
            window.KineticComponentManager.restoreVisualSnapshot(change.type, target);
          });
        } catch {
          showToast('Could not restore component. Check browser storage and retry.', 4500);
          return;
        }
        if (!entry) return showToast('NOTHING TO ' + direction.toUpperCase());
        deck = entry.state;
        setSelection(Array.from(selectedIds), selectedId);
        updateHistoryUI();
        invalidateFilmstripThumbs();
        applyThemeToDOM();
        renderAll();
        scheduleSave();
        showToast(direction.toUpperCase() + ': ' + entry.label);
      }
      const performUndo = () => moveHistory('undo');
      const performRedo = () => moveHistory('redo');

      // Non-native confirmation modal helper (zero confirm())
      let confirmCallback = null;
      const confirmModal = document.getElementById('confirm-modal');
      function openConfirm(title, msg, onOk) {
        document.getElementById('confirm-modal-title').textContent = title;
        document.getElementById('confirm-modal-msg').textContent = msg;
        confirmCallback = onOk;
        confirmModal.classList.remove('hidden');
        confirmModal.setAttribute('role', 'alertdialog');
        confirmModal.setAttribute('aria-labelledby', 'confirm-modal-title');
        confirmModal.setAttribute('aria-describedby', 'confirm-modal-msg');
        openDialog(confirmModal, {
          initial: document.getElementById('confirm-modal-cancel'),
          escape: () => finishConfirm(false),
        });
      }
      function finishConfirm(accepted) {
        const callback = confirmCallback;
        confirmCallback = null;
        confirmModal.classList.add('hidden');
        closeDialog(confirmModal);
        if (accepted) callback?.();
      }
      if (!isComponentOnly) {
        document.getElementById('confirm-modal-cancel')?.addEventListener('click', () => finishConfirm(false));
        document.getElementById('confirm-modal-ok')?.addEventListener('click', () => finishConfirm(true));
      }

      /* ----------------------------------------------------------------------
         5. ARTBOARD AUTO-SCALING (EXACT 1280x720 FIT)
         ---------------------------------------------------------------------- */
      // Canvas viewport state is owned by the core fit lifecycle.
      let zoom = 1, panX = 0, panY = 0, spaceDown = false, handOn = false, pan = null;
      function fitArtboard() {
        if (!artboardWrapper || !artboardScaleBox) return;
        const W = artboardWrapper.clientWidth, H = artboardWrapper.clientHeight;
        const desktop = window.innerWidth > 1050;
        const tight = W <= (desktop ? 680 : 600);
        artboardWrapper.classList.toggle('editor-tight', tight);
        const topPad = 10;
        const bottomPad = isEditMode ? (tight ? 96 : desktop ? 48 : 54) : 10;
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
        const active = getActiveRenderTheme();
        return themeHelpers.computeSemanticVizPalette(themeHelpers.resolveThemeConfig({
          cream: bg,
          black: fg,
          orange: accent,
          border: (active && active.border) || '#EAE3D5',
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
        const t = getActiveRenderTheme() || {};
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
      const readable = (fg, bg) => {
        const t = getActiveRenderTheme();
        return ratio(fg, bg) >= 4.5 ? fg : [t.black, t.cream].find(c => ratio(c, bg) >= 4.5) || (ratio('#000', bg) > ratio('#fff', bg) ? '#000000' : '#FFFFFF');
      };
      const token = (v, role) => {
        const t = getActiveRenderTheme();
        if (role === 'fixed') return v;
        if (role === 'transparent') return 'transparent';
        if (role && role !== '') return themeHelpers.resolveSemanticColorHex(role, t, v);
        const k = String(v || '').toUpperCase();
        if (k === '#5A554D') return muted(t.black, t.cream);
        return BASE[k] ? t[BASE[k]] : v;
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
        if (renderPreviewIsolation) renderPreviewIsolation.runtimeIds.push(el.id);
        const definition = getComponentDefinition(el.type);
        const cleanups = [];
        const context = {
          deck, vars: getActiveRuntimeVars(), editMode: isEditMode, element: el,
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
        const themeBlack = safeHexColor(getActiveRenderTheme()?.black)?.toUpperCase();
        const isDefaultInk = !customColor || customColor.toUpperCase() === '#121212' || (themeBlack && customColor.toUpperCase() === themeBlack);
        if (!isDefaultInk) host.dataset.blockTextColor = customColor;
        else delete host.dataset.blockTextColor;
        applyBlockTextStyles(host);
      }
      function buildElementContent(el, container) {
        const previewIso = getPreviewIsolation(el);
        const savedSlide = renderSlideOverride;
        const savedTheme = renderThemeOverride;
        const savedSlideIdx = renderSlideIndexOverride;
        const savedIso = renderPreviewIsolation;
        if (previewIso && renderPreviewIsolation !== previewIso) {
          renderSlideOverride = previewIso.slide;
          renderThemeOverride = previewIso.theme;
          renderSlideIndexOverride = previewIso.slideIndex;
          renderPreviewIsolation = previewIso;
        }
        try {
          if (el.data?.pageNumber) {
            const id = String(el.id || '').replace(/^(thumb|tspv)-/, '');
            const slideIndex = renderSlideIndexOverride >= 0
              ? renderSlideIndexOverride
              : deck.slides.findIndex(sl => sl.elements.some(item => item.id === id));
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
        } finally {
          if (previewIso && savedIso !== previewIso) {
            renderSlideOverride = savedSlide;
            renderThemeOverride = savedTheme;
            renderSlideIndexOverride = savedSlideIdx;
            renderPreviewIsolation = savedIso;
          }
        }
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
      function changePart(fn, snap = copyDeck(deck)) {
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
        if (!partStyleEdit) partStyleEdit = { snapshot: copyDeck(deck), changed: false };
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
            partDrag = { x: e.clientX, y: e.clientY, dx: p.dx, dy: p.dy, c: centerDelta(), snap: copyDeck(deck), moved: false, tap };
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

        const activeTheme = getActiveRenderTheme();
        const useTs = !!activeTheme?.themeStudio;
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
        const t = getActiveRenderTheme(), up = v => String(v || '').toUpperCase();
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
        const activeT = getActiveRenderTheme();
        const bg = [isShape ? effectiveShapeBg : st.bg, token(under?.style.bg, under?.style.bgRole), token(slide?.bg, slide?.bgRole), activeT.cream].find(solid);
        const rawFg = st.color || activeT.black;
        const isAccentText = String(st.color || '').toUpperCase() === String(activeT.orange || '').toUpperCase();
        const fgCandidate = isAccentText && !solid(isShape ? effectiveShapeBg : st.bg)
          ? (ratio(activeT.orange, bg) >= 4.5 ? activeT.orange : (ratio(mix(activeT.orange, activeT.black, 0.7), bg) >= 4.5 ? mix(activeT.orange, activeT.black, 0.7) : readable(activeT.orange, bg)))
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
        if (ratio(activeT.orange, bg) < 3) set('--accent-orange', fg);
        const matchesThemeBg = String(bg || '').toUpperCase() === String(activeT.cream || '').toUpperCase();
        const cardVizPalette = computeVizSeriesPalette(activeT.orange, fg, bg, matchesThemeBg ? activeT.vizPalette : undefined);
        cardVizPalette.forEach((col, idx) => set(`--viz-series-${idx + 1}`, col));
      }

      const { createDeclarativeRuntime, renderDeclarativeVisualBlock } = createVisualRenderer({
        declarativeHelpers, safeImgSrc, sanitizeSafeColor, visualBuilderHelpers
      });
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
          if (def || isKnownStatic) node.dataset.mounted = "true";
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
          desktopActions?.([]);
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
          if (desktopActions?.(list, editingTextId, false, false)) return;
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
        if (desktopActions?.(list, editingTextId, INTERACTIVE_TYPES.has(el.type), testingId === el.id)) return;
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
        syncTextRailContext?.();
        fitContextBar();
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
          describePopover(more, panel);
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
        const shown = ['quick-type', 'ctx-el-controls', 'ctx-typo-group', 'ctx-arrow-controls', 'ctx-arrow-bend-controls', 'ctx-corner-controls', 'ctx-multi-align-group', 'ctx-ungroup-btn']
          .map(id => document.getElementById(id)?.classList.contains('hidden') ? 0 : 1).join('');
        const key = shown + bar.clientWidth;
        if (!force && bar.dataset.fit === key) return;
        bar.dataset.fit = key;
        bar._items = bar._items || [...wrap.children];
        const active = document.activeElement;
        const editing = wrap.contains(active) || panel.contains(active);
        // Overflow always contains a suffix in toolbar order. Leave the rest in place.
        const move = (parent, el, before = null) => {
          if (parent.moveBefore) parent.moveBefore(el, before);
          else parent.insertBefore(el, before);
        };
        while (panel.firstElementChild) move(wrap, panel.firstElementChild);
        more.classList.add('hidden');
        panel.classList.add('hidden');
        bar.classList.remove('more-open');
        if (!wrap.classList.contains('hidden') && (wrap.scrollWidth > wrap.clientWidth + 1 || bar.scrollWidth > bar.clientWidth + 1)) {
          more.classList.remove('hidden');
          const edges = bar._items.map(item => item.getBoundingClientRect().right);
          const first = overflowIndex(edges, more.getBoundingClientRect().left - 8);
          if (first >= 0) for (const item of bar._items.slice(first)) move(panel, item);
          else more.classList.add('hidden');
          if (editing && panel.contains(active)) more.click();
        }
        if (editing && active.offsetWidth && active !== document.activeElement) active.focus({ preventScroll: true });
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
        const snap = copyDeck(deck);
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
          if (card.dataset.slideId !== thumbKey) card.dataset.slideId = thumbKey;
          if (card.dataset.slideIdx !== String(idx)) card.dataset.slideIdx = String(idx);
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
            snapshot: copyDeck(deck),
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
            snapshot: copyDeck(deck),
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
            snapshot: copyDeck(deck),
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
            const snap = copyDeck(deck);
            if (!canAddElements(slide)) return;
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
          snapshot: copyDeck(deck),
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
        inlineBeforeSnap = copyDeck(deck);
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

        if (act === 'edit') return startInlineTextEdit(el);
        if (['front', 'up', 'down', 'back'].includes(act)) return reorder(act);
        if (act === 'lock' && selectedIds.size > 1) return mutateLock(!getSelectedElements().every(item => item.locked));
        if (act === 'test') {
          testingId = testingId === el.id ? null : el.id;
          renderArtboard();
          showToast(testingId ? 'INTERACTIVE TEST ON' : 'EDIT MODE');
        } else if (act === 'customize') {
          openRightBlockInspector();
        } else if (act === 'align-cx') {
          const list = getSelectedElements().filter(item => !item.locked);
          if (list.length < 2) return;
          const snap = copyDeck(deck);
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
          const snap = copyDeck(deck);
          el.locked = !el.locked;
          recordHistory(el.locked ? 'Lock Element' : 'Unlock Element', snap);
          renderArtboard();
          renderLayers();
        } else if (act === 'del') {
          deleteSelectedElement();
        }
      }

      let dialog;
      const exportTools = loadOnce(() => deps.loadExports ? deps.loadExports() : Promise.resolve(deps));
      const exportDialog = loadOnce(async () => {
        const [tools, createExportDialog] = await Promise.all([exportTools(),
          deps.createExportDialog || deps.loadDialog().then(module => module.createExportDialog)]);
        if (!__disposed) dialog = createExportDialog({
          COMPONENT_REGISTRY, escHtml, finishInlineTextEdit, getComponentDefinition,
          getCurrentSlide, iRuntime, resolveConnectorPts, showToast,
          state: {
            get deck() { return deck; },
            get editingTextId() { return editingTextId; },
          }, tools
        });
        return dialog;
      });
      function closeComponentExportModal() { dialog?.closeComponentExportModal(); }
      __lc.add(() => {
        closeComponentExportModal();
        if (dialog) document.getElementById('component-export-modal')?.remove();
      });
      function openComponentExportModal(el) {
        return useFeature('Export', exportDialog, api => api.openComponentExportModal(el, { triggerEl: selPill.querySelector('[data-act=more]') }));
      }
      function openLibraryComponentExportModal(type, trigger) {
        return useFeature('Export', exportDialog, api => api.openLibraryComponentExportModal(type, trigger));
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
        const snap = copyDeck(deck);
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
        const snap = copyDeck(deck);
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
        if (!canAddElements(slide, list.length)) return;
        const snap = copyDeck(deck);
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
        clipboardDesigns.clear();
        for (const type of new Set(list.map(el => el.type))) {
          if (BUILTIN_COMPONENT_TYPES.has(type)) continue;
          const model = window.KineticComponentManager?.getVisualModel(type);
          if (model) clipboardDesigns.set(type, JSON.stringify(model));
        }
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
        if (!canAddElements(slide, elementClipboard.length)) return false;
        for (const [type, design] of clipboardDesigns) {
          if (JSON.stringify(window.KineticComponentManager?.getVisualModel(type)) !== design) {
            showToast('PASTE CANCELLED. A COPIED BLOCK IS MISSING OR DIFFERENT IN THIS DECK.', 5000);
            return false;
          }
        }
        const snap = copyDeck(deck);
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
        const snap = copyDeck(deck);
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
      __lc.add(() => { drawerBackdrop.remove(); });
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
        input.addEventListener('focus', () => { snapBefore = copyDeck(deck); });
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
          const snap = copyDeck(deck);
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
          const snap = copyDeck(deck);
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
        input.addEventListener('focus', () => { snapBefore = copyDeck(deck); });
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
          const snap = copyDeck(deck);
          curMode = sel.value;
          if (curMode === 'custom') curColor = picker.value.toUpperCase();
          else if (curMode === 'auto') curColor = '';
          onUpdate({ color: curColor, colorMode: curMode });
          recordHistory('Edit Visual Color', snap);
          syncUi();
          renderArtboard();
        });
        picker.addEventListener('pointerdown', () => { if (!snapBefore) snapBefore = copyDeck(deck); });
        picker.addEventListener('focus', () => { if (!snapBefore) snapBefore = copyDeck(deck); });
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
          const snap = copyDeck(deck);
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
        input.addEventListener('focus', () => { snapBefore = copyDeck(deck); });
        input.addEventListener('input', () => { const next = Number(input.value); output.textContent = String(next); onChange(next); renderArtboard(); });
        input.addEventListener('change', () => { if (snapBefore) recordHistory('Edit Component Value', snapBefore); snapBefore = null; });
        wrap.append(head, input); parent.appendChild(wrap);
      }

      function inspEdit(label, fn) {
        const snap = copyDeck(deck), top = blockInspBody.scrollTop;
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
        inp.addEventListener('focus', () => { snapBefore = copyDeck(deck); });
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
            const original = deck, slideId = deck.currentSlideId;
            const url = await compressImageFile(f);
            if (!isCurrentDeck(original, slideId)) return;
            const snap = copyDeck(deck);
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
          const snap = copyDeck(deck);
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
            const snap = copyDeck(deck);
            fn(el, el.data);
            recordHistory(label || 'Edit Component', snap);
            renderArtboard(); renderRightBlockInspector();
          },
          set(path, value, label = 'Edit Component') {
            const snap = copyDeck(deck);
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

      const { renderBuiltinComponentInspector } = createInspectors({
        addInspCheck, addInspField, addInspImageUpload, addInspNumber, addInspSelect,
        addInspVizColor, blockInspBody, blockInspTitle, clamp, cleanName, deepClone, inspButton,
        inspEdit, netModel, netParseEdges, recordHistory, renderActionsEditor, renderArtboard,
        renderRightBlockInspector, showToast, widgetRuntime,
        state: {
          get deck() { return deck; },
        }
      });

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
        const edit = (label, fn) => { const snap = copyDeck(deck); fn(); recordHistory(label, snap); renderArtboard(); renderRightBlockInspector(); };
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
        hdr.querySelector('button').addEventListener('click', () => {
          if (el.actions?.length >= IMPORT_LIMITS.actionsPerElement) return showToast('MAXIMUM 20 ACTIONS PER ELEMENT');
          edit('Add Action', () => { (el.actions = el.actions || []).push({ on: 'click', type: 'next' }); });
        });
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
      function canAddSlide() {
        if (deck.slides.length < IMPORT_LIMITS.slides) return true;
        showToast('LIMIT REACHED. MAXIMUM 500 SLIDES PER DECK', 4500);
        return false;
      }

      function canAddElements(slide, count = 1) {
        if (slide.elements.length + count <= IMPORT_LIMITS.elementsPerSlide) return true;
        showToast('LIMIT REACHED. MAXIMUM 2,000 ELEMENTS PER SLIDE', 4500);
        return false;
      }

      function addElementToCurrentSlide(elObj, label) {
        const slide = getCurrentSlide();
        if (!slide) return;
        if (!canAddElements(slide)) return;
        const snap = copyDeck(deck);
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
        const needsStart = !src || src.type === 'arrow';
        if (!canAddElements(slide, (asBranch ? 4 : 2) + Number(needsStart))) return;
        const snap = copyDeck(deck);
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
        const snap = copyDeck(deck);
        let z = Math.max(1, ...slide.elements.map(x => x.z || 1));
        const mkNode = (kind, x, y, w, h, text, bg = '#FBF7F0', txt = '#121212', fixedZ = null) => {
          const el = createShapeElement(findShapeMeta(kind), { hollow: false, x, y, w, h, text, bg, noJitter: true });
          el.style.color = txt;
          el.z = fixedZ !== null ? fixedZ : ++z;
          return el;
        };
        const mkConn = (from, to, opts = {}) => {
          const arr = {
            id: uid('el'), type: 'arrow', x: 0, y: 0, w: 60, h: 30, rot: 0, z: ++z, locked: false,
            style: { color: opts.color || deck.theme.orange, border: deck.theme.black, borderWidth: 2.5, opacity: 1 },
            data: { fromId: from.id, toId: to.id, fromSide: opts.fromSide || 'auto', toSide: opts.toSide || 'auto', curve: opts.curve || 'elbow', lineStyle: opts.lineStyle || 'solid', headStart: opts.headStart || 'none', headEnd: 'arrow', label: opts.label || '' }
          };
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

        if (!canAddElements(slide, created.length)) return;
        slide.elements.push(...created);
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
        const snap = copyDeck(deck);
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
        if (!canAddSlide()) return;
        const snap = copyDeck(deck);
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
        if (!canAddSlide()) return;
        const snap = copyDeck(deck);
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
        const snap = copyDeck(deck);
        const removedSlide = deck.slides[idx];
        (removedSlide?.elements || []).forEach(item => disposeComponentRuntime(item.id, 'slide-deleted'));
        deck.slides.splice(idx, 1);
        const nextIdx = Math.min(idx, deck.slides.length - 1);
        deck.currentSlideId = deck.slides[nextIdx].id;
        setSelection([], null);
        rightInspector.classList.add('hidden');
        recordHistory('Delete Slide', snap);
        renderAll();
        showToast('SLIDE DELETED');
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
        scheduleSave(false);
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
        const snap = copyDeck(deck);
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
          styleDraftSnap = copyDeck(deck);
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
          if (!styleDraftSnap) styleDraftSnap = copyDeck(deck);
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
        const snap = copyDeck(deck);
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
        closeDialog(linkModal);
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
        linkUrlInput?.setAttribute('aria-label', 'Link URL');
        openDialog(linkModal, { initial: linkUrlInput, label: 'Edit link', escape: () => closeLinkModal(true) });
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
          const snap = copyDeck(deck);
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
        const snap = copyDeck(deck);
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
        const snap = copyDeck(deck);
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
      deckTitleInput.addEventListener('focus', () => { titleDraftSnap = copyDeck(deck); });
      deckTitleInput.addEventListener('input', () => { deck.title = deckTitleInput.value; scheduleSave(); });
      deckTitleInput.addEventListener('change', () => {
        if (titleDraftSnap) recordHistory('Rename Deck', titleDraftSnap);
        titleDraftSnap = null;
      });

      let slideTitleSnap = null;
      ctxSlideTitle.addEventListener('focus', () => { slideTitleSnap = copyDeck(deck); });
      ctxSlideTitle.addEventListener('input', () => {
        const slide = getCurrentSlide();
        if (!slide) return;
        slide.title = ctxSlideTitle.value;
        scheduleSave();
        renderFilmstrip();
        renderArtboard();
      });
      ctxSlideTitle.addEventListener('change', () => {
        if (slideTitleSnap) recordHistory('Rename Slide', slideTitleSnap);
        slideTitleSnap = null;
      });

      let slideBgSnap = null;
      ctxSlideBg.addEventListener('pointerdown', () => { slideBgSnap = copyDeck(deck); });
      ctxSlideBg.addEventListener('input', () => {
        const slide = getCurrentSlide();
        if (!slide) return;
        if (!slideBgSnap) slideBgSnap = copyDeck(deck);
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
        const snap = copyDeck(deck);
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

      function activateRail(target, open) {
        if (open && window.innerWidth <= 960 && !rightInspector.classList.contains('hidden')) {
          railAutoCollapsed = false;
          rightInspector.classList.add('hidden');
        }
        if (open) {
          railAutoCollapsed = false;
          railDrawer.classList.remove('hidden');
          btnCollapseRail.innerHTML = '&laquo;';
        }
        document.querySelectorAll('.rail-tab').forEach(t => {
          const active = t.dataset.rail === target;
          t.classList.toggle('bg-obsidian', active);
          t.classList.toggle('text-cream', active);
          t.classList.toggle('hover:bg-cream', !active);
        });
        document.querySelectorAll('[data-rail-panel]').forEach(panel => {
          panel.classList.toggle('hidden', panel.dataset.railPanel !== target);
        });
        if (target === 'vars') renderVarsPanel();
        if (target === 'layers' && layersDirty) renderLayers();
        syncDrawerBackdrop();
        fitArtboard();
      }

      btnCollapseRail.addEventListener('click', () => {
        railAutoCollapsed = false;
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
        el.addEventListener('pointerdown', () => { themeSnap = copyDeck(deck); });
        el.addEventListener('input', () => {
          if (!themeSnap) themeSnap = copyDeck(deck);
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
        const snap = copyDeck(deck);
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
          const snap = copyDeck(deck);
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
            const snap = copyDeck(deck);
            deck.theme.pattern = 'custom';
            recordHistory('Custom Pattern', snap);
          }
          applyThemeToDOM();
        }
      });

      let cpatDraftSnap = null;
      const updateCustomPatternProp = (mutator, commit = false) => {
        if (!cpatDraftSnap) cpatDraftSnap = copyDeck(deck);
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
        try {
          const current = JSON.parse(localStorage.getItem(CUSTOM_PATS_KEY) ?? '[]');
          if (!Array.isArray(current) || current.some(item => typeof item?.name !== 'string')) throw new Error();
          localStorage.setItem(CUSTOM_PATS_KEY, JSON.stringify(list));
          return true;
        } catch {
          showToast('Cannot update saved presets. Check browser storage.', 4500);
          return false;
        }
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
            const snap = copyDeck(deck);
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
            if (!saveCustomPatternsList(next)) return;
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
        if (!saveCustomPatternsList(list)) return;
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
        const snap = copyDeck(deck);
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
      function readCustomThemesState() {
        let raw = null;
        try {
          raw = localStorage.getItem(CUSTOM_THEMES_KEY);
        } catch (_) {
          return {
            ok: false,
            raw: null,
            list: [],
            repairNeeded: false,
            reason: 'read-failed',
            error: 'Cannot read saved themes from browser storage. Original data was left untouched.',
          };
        }
        const parsed = typeof themeHelpers.parseAndValidateCustomThemesRaw === 'function'
          ? themeHelpers.parseAndValidateCustomThemesRaw(raw)
          : { ok: true, raw, list: [], repairNeeded: false, reason: 'ok', error: null };
        if (!parsed.ok) return parsed;
        if (parsed.repairNeeded) {
          try {
            const serialized = JSON.stringify(parsed.list);
            localStorage.setItem(CUSTOM_THEMES_KEY, serialized);
            let committedRaw = serialized;
            try { committedRaw = localStorage.getItem(CUSTOM_THEMES_KEY); } catch (_) {}
            return {
              ok: true,
              raw: committedRaw,
              list: parsed.list,
              repairNeeded: false,
              reason: 'ok',
              error: null,
            };
          } catch (_) {
            return {
              ok: false,
              raw,
              list: parsed.list,
              repairNeeded: true,
              reason: 'repair-write-failed',
              error: 'Storage unavailable. Could not save repaired theme IDs; original data was left untouched. Retry once storage is writable.',
            };
          }
        }
        return parsed;
      }
      function mutateCustomThemes(intent) {
        let currentRaw = null;
        try {
          currentRaw = localStorage.getItem(CUSTOM_THEMES_KEY);
        } catch (_) {
          return {
            ok: false,
            list: [],
            raw: null,
            saved: null,
            removed: null,
            reason: 'read-failed',
            message: 'Storage unavailable. Cannot read saved themes; original data was left untouched.',
          };
        }
        const res = typeof themeHelpers.applyGuardedThemeMutation === 'function'
          ? themeHelpers.applyGuardedThemeMutation(currentRaw, intent)
          : { ok: false, list: [], reason: 'invalid-shape', message: 'Theme storage guard unavailable.' };
        if (!res.ok) {
          return { ...res, raw: currentRaw };
        }
        try {
          const serialized = JSON.stringify(res.list);
          localStorage.setItem(CUSTOM_THEMES_KEY, serialized);
          let committedRaw = serialized;
          try { committedRaw = localStorage.getItem(CUSTOM_THEMES_KEY); } catch (_) {}
          return { ...res, raw: committedRaw };
        } catch (_) {
          return {
            ok: false,
            list: [],
            raw: currentRaw,
            saved: null,
            removed: null,
            reason: 'write-failed',
            message: 'Storage unavailable. Could not save changes — browser storage is unavailable or full.',
          };
        }
      }
      function loadCustomThemes() {
        const snap = readCustomThemesState();
        return snap.ok ? snap.list : [];
      }
      function saveCustomThemes(list) {
        try {
          const currentRaw = localStorage.getItem(CUSTOM_THEMES_KEY);
          const parsed = typeof themeHelpers.parseAndValidateCustomThemesRaw === 'function'
            ? themeHelpers.parseAndValidateCustomThemesRaw(currentRaw)
            : { ok: false, repairNeeded: false };
          if (!parsed.ok || parsed.repairNeeded) throw new Error('storage-locked');
          if (!Array.isArray(list) || !list.every(item => themeHelpers.validateCustomThemeRecord(item))) {
            throw new Error('invalid-list');
          }
          localStorage.setItem(CUSTOM_THEMES_KEY, JSON.stringify(list));
          return true;
        } catch {
          showToast('Cannot update saved presets. Check browser storage.', 4500);
          return false;
        }
      }
      function renderCustomThemes() {
        const listHost = document.getElementById('custom-themes-list');
        if (!listHost) return;
        const snap = readCustomThemesState();
        const themes = snap.list;
        listHost.innerHTML = '';
        if (!snap.ok) {
          const warn = document.createElement('div');
          warn.setAttribute('role', 'alert');
          warn.className = 'text-[10px] leading-snug rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] text-[#B91C1C] p-2 space-y-1.5';
          const msg = document.createElement('div');
          msg.textContent = `${snap.error || 'Cannot read saved themes.'} Changes are paused to protect existing data.`;
          const retryBtn = document.createElement('button');
          retryBtn.type = 'button';
          retryBtn.className = 'px-2 py-0.5 rounded border border-[#B91C1C] bg-white text-[#B91C1C] font-bold text-[10px] cursor-pointer';
          retryBtn.textContent = 'Retry';
          retryBtn.addEventListener('click', () => {
            renderCustomThemes();
            window.KineticThemeStudio?.refreshSavedThemes?.();
          });
          warn.append(msg, retryBtn);
          listHost.appendChild(warn);
          if (!themes.length) return;
        }
        if (!themes.length) {
          listHost.innerHTML = '<div class="text-[10px] text-muted leading-snug">Customize colors below, name it, and click SAVE to build reusable themes.</div>';
          return;
        }
        const capturedRaw = snap.raw;
        themes.forEach((rawTh) => {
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
            useFeature('Theme Studio', themeStudio, api => api.openWithTheme(rawTh));
          });
          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'px-2 py-1.5 rounded-lg border border-obsidian bg-cream hover:bg-soft text-[#D92626] font-bold text-[11px] cursor-pointer disabled:opacity-40';
          delBtn.title = 'Delete custom theme';
          delBtn.dataset.themeId = String(rawTh?.id || '');
          delBtn.disabled = !snap.ok;
          delBtn.textContent = '×';
          delBtn.addEventListener('click', () => {
            const res = mutateCustomThemes({ type: 'delete', id: rawTh?.id, expectedRaw: capturedRaw });
            if (!res.ok) {
              renderCustomThemes();
              window.KineticThemeStudio?.refreshSavedThemes?.();
              showToast(res.message || 'Could not delete custom theme.', 4500);
              return;
            }
            renderCustomThemes();
            window.KineticThemeStudio?.refreshSavedThemes?.();
            showToast('REMOVED CUSTOM THEME');
          });
          row.append(applyBtn, editBtn, delBtn);
          listHost.appendChild(row);
        });
      }
      renderCustomThemes();
      __lc.on(window, 'storage', (e) => {
        if (!e || e.key === CUSTOM_THEMES_KEY || e.key === null) {
          renderCustomThemes();
          window.KineticThemeStudio?.refreshSavedThemes?.();
        }
      });

      // Mount dedicated Builder Hall Theme Studio
      const themeStudio = loadOnce(async () => {
        const mountThemeStudioUI = deps.mountThemeStudioUI || (await deps.loadTheme()).mountThemeStudioUI;
        if (__disposed) return;
          mountThemeStudioUI({
            lifecycle: __lc,
            themeHelpers,
            patternHelpers,
            themeStudioHelpers,
            getActiveTheme: () => deck.theme,
            getDeckSlidesSnapshot: () => deepClone(deck.slides || []),
            getCurrentSlideIndex: () => getSlideIndex(),
            renderSlideSnapshot: (slideSnap, themeToPreview, targetEl, opts = {}) => {
              if (!targetEl || !slideSnap) return () => {};
              const safeSlide = deepClone(slideSnap);
              const prevThemeCfg = themeHelpers.resolveThemeConfig(deck.theme);
              const rawPreviewTheme = deepClone(themeToPreview || deck.theme);
              const safeThemeCfg = themeHelpers.resolveThemeConfig(rawPreviewTheme);
              const safeTheme = {
                ...rawPreviewTheme,
                ...safeThemeCfg,
                themeStudio: Boolean(rawPreviewTheme.themeStudio || opts.useThemeStudioStyles),
              };
              const scopeId = String(opts.scopeId || 'ts-myslide').replace(/[^a-zA-Z0-9_-]/g, '');

              // Remap theme-linked colors strictly on the cloned preview slide (never mutates live deck or fixed colors).
              const bindRolesByElId = new Map();
              if (safeSlide.bg) {
                safeSlide.bg = themeHelpers.mapElementColorWithRole(safeSlide.bg, safeSlide.bgRole, prevThemeCfg, safeThemeCfg);
              }
              const previewEls = Array.isArray(safeSlide.elements) ? safeSlide.elements : [];
              previewEls.forEach((el) => {
                if (!el || typeof el !== 'object') return;
                const st = el.style || {};
                const inferredColorRole = st.colorRole || themeHelpers.inferSemanticRoleFromTheme(st.color, prevThemeCfg);
                const inferredBgRole = st.bgRole || themeHelpers.inferSemanticRoleFromTheme(st.bg, prevThemeCfg);
                const inferredBorderRole = st.borderRole || themeHelpers.inferSemanticRoleFromTheme(st.border, prevThemeCfg);
                bindRolesByElId.set(String(el.id || ''), {
                  colorRole: inferredColorRole,
                  bgRole: inferredBgRole,
                  borderRole: inferredBorderRole,
                });
                if (el.style) {
                  if (st.bg) el.style.bg = themeHelpers.mapElementColorWithRole(st.bg, st.bgRole, prevThemeCfg, safeThemeCfg);
                  if (st.color) el.style.color = themeHelpers.mapElementColorWithRole(st.color, st.colorRole, prevThemeCfg, safeThemeCfg);
                  if (st.border) el.style.border = themeHelpers.mapElementColorWithRole(st.border, st.borderRole, prevThemeCfg, safeThemeCfg);
                }
              });

              const savedVars = typeof iRuntime !== 'undefined' && iRuntime && iRuntime.vars ? deepClone(iRuntime.vars) : null;
              const savedSlideOverride = renderSlideOverride;
              const savedThemeOverride = renderThemeOverride;
              const savedSlideIdxOverride = renderSlideIndexOverride;
              const savedIsolation = renderPreviewIsolation;
              const slideIdxResolved = Number.isInteger(opts.slideIndex) ? opts.slideIndex : -1;
              const isolation = {
                timers: [],
                runtimeIds: [],
                vars: savedVars ? deepClone(savedVars) : {},
                shown: {},
                theme: safeTheme,
                slide: safeSlide,
                slideIndex: slideIdxResolved,
                slides: Array.isArray(opts.slides) ? opts.slides : deck.slides,
                activeSlideId: safeSlide.id,
                onNavigate: typeof opts.onNavigate === 'function' ? opts.onNavigate : null,
              };

              targetEl.innerHTML = '';
              applyPresentationThemeLayers(targetEl, safeTheme, {
                scopeId,
                includeLayoutGrid: Boolean(opts.includeLayoutGrid),
                allowMotion: Boolean(opts.allowMotion),
                motionPaused: Boolean(opts.motionPaused),
                slideBgOverride: safeSlide.bg || '',
              });
              const canvas = document.createElement('div');
              canvas.className = 'ts-myslide-canvas';
              canvas.style.cssText = 'position:absolute;left:0;top:0;width:1280px;height:720px;transform-origin:top left;z-index:1;';
              targetEl.appendChild(canvas);

              const classifyPreviewBinding = (el, roles) => {
                const st = el.style || {};
                const baseFs = Number(st.fontSize) || 16;
                const weight = Number(st.fontWeight || 500);
                const isMono = st.fontFamily === 'JetBrains Mono' || el.type === 'code-walk';
                if (el.type === 'text') {
                  const isHeading = !isMono && (baseFs >= 28 || (weight >= 700 && baseFs >= 22));
                  return {
                    kind: isHeading ? 'heading' : 'body',
                    label: isHeading ? 'Heading' : 'Text',
                    role: roles?.colorRole && roles.colorRole !== 'fixed' ? roles.colorRole : (isHeading ? 'ink' : 'muted'),
                  };
                }
                if (el.type === 'pill') {
                  return {
                    kind: 'button',
                    label: 'Badge / Button',
                    role: roles?.bgRole && roles.bgRole !== 'fixed' ? roles.bgRole : (roles?.colorRole && roles.colorRole !== 'fixed' ? roles.colorRole : 'accent'),
                  };
                }
                if (el.type === 'divider') {
                  return {
                    kind: 'divider',
                    label: 'Divider',
                    role: roles?.borderRole && roles.borderRole !== 'fixed' ? roles.borderRole : 'border',
                  };
                }
                if (['chart-block', 'data-graph', 'graph-plot', 'network-graph'].includes(el.type)) {
                  return {
                    kind: 'chart',
                    label: 'Chart',
                    role: roles?.bgRole && roles.bgRole !== 'fixed' ? roles.bgRole : 'surface-soft',
                  };
                }
                return {
                  kind: 'card',
                  label: el.type === 'image' ? 'Image' : el.type === 'shape' ? 'Shape' : el.type === 'arrow' ? 'Arrow' : 'Card',
                  role: roles?.bgRole && roles.bgRole !== 'fixed'
                    ? roles.bgRole
                    : (roles?.colorRole && roles.colorRole !== 'fixed' ? roles.colorRole : 'surface-soft'),
                };
              };

              renderSlideOverride = safeSlide;
              renderThemeOverride = safeTheme;
              renderSlideIndexOverride = Number.isInteger(opts.slideIndex) ? opts.slideIndex : -1;
              renderPreviewIsolation = isolation;

              try {
                // Match renderArtboard's connector geometry resolution on the cloned slide.
                const elementsById = new Map(previewEls.map(item => [item.id, item]));
                previewEls.forEach(el => {
                  if (el.type !== 'arrow') return;
                  if (el.data?.fromId && el.data?.toId && computeConnectorPts(el, safeSlide, elementsById)) return;
                  getArrowStagePts(el);
                  syncArrowBoxFromPts(el);
                });

                const sorted = [...previewEls].sort((a, b) => (a.z || 0) - (b.z || 0));
                const backgroundCandidates = previewEls
                  .filter(item => item.style?.bg)
                  .sort((a, b) => (b.z || 1) - (a.z || 1));

                sorted.forEach((src) => {
                  const origId = String(src.id || '');
                  const el = deepClone(src);
                  el.id = `${scopeId}-${origId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
                  previewElementIsolation.set(el, isolation);
                  const n = document.createElement('div');
                  n.className = 'el-node ts-myslide-el';
                  n.dataset.origElId = origId;
                  n.dataset.elType = el.type || '';
                  n.style.position = 'absolute';
                  n.style.boxSizing = 'border-box';
                  applyElementBoxStyle(n, el, safeSlide, backgroundCandidates);
                  n.style.zIndex = String((el.z || 0) + 1);

                  const c = document.createElement('div');
                  c.className = 'el-content w-full h-full';
                  c.style.cssText = 'width:100%;height:100%;position:relative;z-index:1';
                  n.appendChild(c);
                  canvas.appendChild(n);

                  try { buildElementContent(el, c); } catch (_) { c.style.background = '#8882'; }
                  // Prevent autoplay external media in preview
                  c.querySelectorAll('video,audio').forEach((m) => {
                    try { m.autoplay = false; m.removeAttribute('autoplay'); m.pause?.(); } catch (_) {}
                  });
                  if (Array.isArray(el.actions) && el.actions.some(a => (a.on || 'click') === 'click')) {
                    n.addEventListener('click', (ev) => {
                      if (!n.closest('.is-interact-mode')) return;
                      if (ev.target.closest('button,input,select,textarea,a')) return;
                      runActions(el, 'click', 0, { preserveDom: true });
                    });
                  }

                  // Stamp real direct-customization bindings on actual slide elements
                  const bindMeta = classifyPreviewBinding(src, bindRolesByElId.get(origId));
                  n.dataset.bindKind = bindMeta.kind;
                  n.dataset.bindLabel = bindMeta.label;
                  n.dataset.bindRole = bindMeta.role;
                  n.dataset.bindElId = origId;
                  if (opts.interactiveBindings !== false) {
                    n.tabIndex = 0;
                    n.setAttribute('role', 'button');
                    n.setAttribute('aria-label', `${bindMeta.label}: customize`);
                  }
                });
              } finally {
                renderSlideOverride = savedSlideOverride;
                renderThemeOverride = savedThemeOverride;
                renderSlideIndexOverride = savedSlideIdxOverride;
                renderPreviewIsolation = savedIsolation;
                if (savedVars && typeof iRuntime !== 'undefined' && iRuntime) {
                  iRuntime.vars = savedVars;
                }
              }

              const fit = () => {
                const w = targetEl.clientWidth || 640;
                const h = targetEl.clientHeight || 360;
                const s = Math.min(w / 1280, h / 720);
                canvas.style.transform = `translate(${Math.round((w - 1280 * s) / 2)}px, ${Math.round((h - 720 * s) / 2)}px) scale(${s})`;
              };
              fit();
              const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(fit) : null;
              ro?.observe(targetEl);
              return () => {
                ro?.disconnect();
                isolation.timers.forEach((id) => clearTimeout(id));
                isolation.timers.length = 0;
                isolation.runtimeIds.forEach((id) => disposeComponentRuntime(id, 'preview-dispose'));
                isolation.runtimeIds.length = 0;
                canvas.querySelectorAll('video,audio').forEach((m) => { try { m.pause?.(); } catch (_) {} });
                targetEl.innerHTML = '';
              };
            },
            applyThemeToPresentation: (entry) => applyThemePreset(entry),
            applyPresentationLayers: applyPresentationThemeLayers,
            loadCustomThemes,
            saveCustomThemes,
            readCustomThemesState,
            mutateCustomThemes,
            renderCustomThemesRail: renderCustomThemes,
            showToast,
          });

        return window.KineticThemeStudio;
      });
      __lc.on(document.getElementById('btn-open-theme-studio'), 'click', () =>
        useFeature('Theme Studio', themeStudio, api => api.open()));

      const customThemeNameInput = document.getElementById('custom-theme-name');
      const saveActiveCustomTheme = () => {
        const snap = readCustomThemesState();
        if (!snap.ok) {
          renderCustomThemes();
          showToast(snap.error || 'Storage unavailable. Check browser storage.', 4500);
          return;
        }
        const rawName = (customThemeNameInput?.value || '').trim();
        const name = rawName || `Custom ${snap.list.length + 1}`;
        const entry = themeHelpers.serializeCustomThemeEntry(name, deck.theme);
        if (deck.theme.fx) entry.fx = deck.theme.fx;
        const result = mutateCustomThemes({ type: 'create', entry, expectedRaw: snap.raw });
        if (!result.ok) {
          renderCustomThemes();
          window.KineticThemeStudio?.refreshSavedThemes?.();
          showToast(result.message || 'Could not save theme.', 4500);
          return;
        }
        if (customThemeNameInput) customThemeNameInput.value = '';
        renderCustomThemes();
        window.KineticThemeStudio?.refreshSavedThemes?.();
        showToast(result.duplicateNameCount > 0 ? `SAVED COPY: ${name.toUpperCase()}` : `SAVED THEME: ${name.toUpperCase()}`);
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
              const snap = copyDeck(deck);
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
            inp.addEventListener('focus', () => { snap = copyDeck(deck); });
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
        const snap = copyDeck(deck);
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
          try { if (presenter.laserActive) presenter.setLaser(false); } catch (_) {}
          try { if (presenter.wbOpen) presenter.setWhiteboard(false); } catch (_) {}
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
        if (!presenter.timerRunning && presenter.timerElapsed === 0) presenter.toggleTimer();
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
      speakerTextarea.addEventListener('focus', () => { scriptSnap = copyDeck(deck); });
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

      function describePopover(button, panel) {
        button.setAttribute('aria-controls', panel.id);
        const sync = () => button.setAttribute('aria-expanded', String(!panel.hidden && !panel.classList.contains('hidden')));
        const observer = new MutationObserver(sync);
        observer.observe(panel, { attributes: true, attributeFilter: ['class', 'hidden'] });
        __lc.add(() => observer.disconnect());
        sync();
      }
      describePopover(document.getElementById('btn-file-menu'), fileDropdown);
      describePopover(document.getElementById('btn-timer'), timerPopover);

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
        const original = deck;
        const tools = await exportTools().catch(() => null);
        if (original !== deck) return;
        if (!tools || __disposed) return showToast("Could not load export tools. Please retry.");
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
          const model = serializeDeckModel(targetSlides);
          if (mode !== 'edit') delete model.mediaLibrary;
          const payload = copyDeck(model);
          const usedDeclarative = payload.declarativeComponents;
          const addedDeclTypes = new Set(usedDeclarative.map(record => record.type));
          if (typeof tools.componentExportHelpers?.resolveDeclarativeRecordForExport === 'function') {
            usedTypes.forEach(t => {
              if (BUILTIN_COMPONENT_TYPES.has(t) || addedDeclTypes.has(t)) return;
              const resolved = tools.componentExportHelpers.resolveDeclarativeRecordForExport({
                type: t,
                records: usedDeclarative,
                getVisualModel: (typeKey) => window.KineticComponentManager?.getVisualModel?.(typeKey),
              });
              if (resolved.status === 'found' && !addedDeclTypes.has(resolved.record.type)) {
                addedDeclTypes.add(resolved.record.type);
                usedDeclarative.push(resolved.record);
              }
            });
          }
          const exportMode = mode === 'edit' ? 'edit' : mode === 'present' ? 'present' : 'play';
          const exportedRevision = editRevision;
          const out = await tools.buildStandaloneHtml({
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
          if (!onlySlideId && exportMode === 'edit') markBackupDone(exportedRevision);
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
        if (editingTextId) finishInlineTextEdit();
        const { blob, error } = createJsonBackup(serializeDeckModel());
        if (error) {
          fileDropdown.classList.add('hidden');
          openConfirm('JSON backup unavailable', error + ' Download an editable HTML backup instead?', () => exportPlayableHtml('edit'));
          return;
        }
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
        if (file.size > IMPORT_LIMITS.bytes) { showToast('FILE TOO LARGE TO IMPORT (40 MiB LIMIT). IMPORT CANCELLED', 4500); fileImportInput.value = ''; return; }
        fileImportInput.value = '';
        const original = deck;
        const reader = new FileReader();
        reader.onerror = () => showToast('COULD NOT READ THAT FILE');
        reader.onload = () => {
          if (!isCurrentDeck(original)) return;
          let parsed;
          try {
            parsed = JSON.parse(String(reader.result));
          } catch (_) {
            showToast('NOT VALID JSON. IMPORT CANCELLED');
            return;
          }
          const limit = deckLimitError(parsed);
          if (limit) return showToast(limit + ' Import cancelled.', 5500);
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
          delete fixed._studio;
          delete fixed.savedAt;
          libraryUI.importDeck(fixed, report.dropped);
        };
        reader.readAsText(file);
      });

      document.getElementById('file-new-blank').addEventListener('click', () => {
        fileDropdown.classList.add('hidden');
        libraryUI.createNewDeckInLibrary('blank');
      });

      document.getElementById('file-reset-demo').addEventListener('click', () => {
        fileDropdown.classList.add('hidden');
        libraryUI.createNewDeckInLibrary('starter');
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

      const presenter = mountPresenterTools({ HEX6, TIMER_LIMIT_KEY, WB_SIZE_KEY, __lc, clamp, fileDropdown, hexToRgba, showToast, timerPopover });
      /* ----------------------------------------------------------------------
         16. GLOBAL KEYBOARD SHORTCUTS & STUDIO BOOTSTRAP
         ---------------------------------------------------------------------- */
      __lc.on(document, 'keydown', (e) => {
        if (isStudioModalOpen()) return;
        const active = document.activeElement;
        if (active?.closest('#sel-pill, #left-studio, #ctx-toolbar, #app-header, #canvas-nav, #zoom-ctl') &&
            active.matches('button') && (e.key === 'Enter' || e.key === ' ')) return;
        const tag = active?.tagName;
        const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || active?.isContentEditable;

        if (presenter.wbOpen) return presenter.handleBoardKey(e, active);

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
          if (connectModeState.active) { toggleConnectMode(false); return; }
          if (presenter.laserActive) { presenter.setLaser(false); return; }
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
            const snap = copyDeck(deck);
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
          presenter.setLaser(!presenter.laserActive);
        } else if (presenting && e.key.toLowerCase() === 'd') {
          e.preventDefault();
          presenter.setWhiteboard(true);
        } else if (e.key.toLowerCase() === 't') {
          e.preventDefault();
          presenter.toggleTimer();
        } else if (presenting && (e.key.toLowerCase() === 'b' || e.key === '.')) {
          e.preventDefault();
          presenter.setBlackout('#000');
        } else if (presenting && (e.key.toLowerCase() === 'w' || e.key === ',')) {
          e.preventDefault();
          presenter.setBlackout('#fff');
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
      // Replacing the model (including undo/redo) invalidates pending reads.
      function isCurrentDeck(original, slideId = original.currentSlideId) {
        if (__disposed) return false;
        if (deck === original && !libraryUI.busy && deck.currentSlideId === slideId) return true;
        showToast('IMPORT CANCELLED. THE DESTINATION CHANGED.', 4000);
        return false;
      }

      async function insertUploadedImageFile(file, asHotspot = false) {
        if (!isImageFile(file)) {
          showToast('SELECT AN IMAGE OR SVG DIAGRAM');
          return;
        }
        try {
          const original = deck, slideId = deck.currentSlideId;
          const src = await compressImageFile(file);
          if (!isCurrentDeck(original, slideId)) return;
          if (!canAddElements(getCurrentSlide())) return;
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
        if (!isEditMode || isFullView || isStudioModalOpen()) return;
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
            if (fixed) {
              deck = fixed;
              deckBlocks?.activate(deck.declarativeComponents);
            }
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
            const restored = await library.restore(deck, seedEl?.textContent);
            deck = restored.model;
            deckBlocks?.activate(deck.declarativeComponents);
            restoreBackupStatus(restored.backup);
            libraryReady = true;
            if (!library.entries.length) await saveCurrentDeck();
            if (library.restoredStarter && !seedEl && !saveFailed && !__disposed) mountWelcome(library.restoredStarter);
          } catch (error) {
            // Do not persist a starter deck over an unreadable library.
            console.warn('Could not load saved deck', error);
            saveFailed = true;
            __lc.setTimeout(() => showToast('SAVED DECK UNREADABLE. AUTOSAVE PAUSED. RELOAD OR EXPORT A COPY', 6000), 400);
          }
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
          libraryReady = false;
          saveFailed = true;
          try { deck = createStarterDeck(); invalidateFilmstripThumbs(); applyThemeToDOM(); renderAll(); } catch (_) {}
          __lc.setTimeout(() => showToast('DECK FAILED TO RENDER. AUTOSAVE PAUSED, FALLBACK LOADED', 6000), 400);
        }
        updateHistoryUI();
        fitArtboard();
        refreshSaveStatus();

        // Narrow screens: start with the drawer closed, and keep side panels below the toolbar
        if (window.innerWidth <= 960 && !railDrawer.classList.contains('hidden')) btnCollapseRail.click();
        syncDrawerBackdrop();
        let previousWidth = window.innerWidth;
        const placePanels = () => {
          const action = panelTransition(previousWidth, window.innerWidth, !rightInspector.classList.contains('hidden'), railAutoCollapsed);
          previousWidth = window.innerWidth;
          if (action === 'collapse' && !railDrawer.classList.contains('hidden')) {
            if (railDrawer.contains(document.activeElement)) btnCollapseRail.focus();
            btnCollapseRail.click();
            railAutoCollapsed = true;
          } else if (action === 'restore') {
            if (railDrawer.classList.contains('hidden')) btnCollapseRail.click();
            railAutoCollapsed = false;
          }
          const b = document.getElementById('ctx-toolbar').getBoundingClientRect().bottom;
          if (b > 0) document.documentElement.style.setProperty('--studio-top', b + 'px');
          syncDrawerBackdrop();
          fitArtboard();
        };
        __lc.on(window, 'resize', placePanels);
        const inspectorObserver = __lc.observe(new MutationObserver(placePanels));
        inspectorObserver.observe(rightInspector, { attributes: true, attributeFilter: ['class'] });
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
      __lc.on(window, 'keydown', e => {
        if (e.key !== 'Escape' || isStudioModalOpen()) return;
        const tools = document.getElementById('more-menu');
        const panel = document.getElementById('ctx-more-panel');
        if (menuEl) closeMenu();
        else if (!timerPopover.classList.contains('hidden')) {
          timerPopover.classList.add('hidden');
          document.getElementById('btn-timer').focus();
        } else if (!fileDropdown.classList.contains('hidden')) {
          fileDropdown.classList.add('hidden');
          document.getElementById('btn-file-menu').focus();
        } else if (tools && !tools.hidden) {
          tools.hidden = true;
          tools.previousElementSibling.focus();
        } else if (panel && !panel.classList.contains('hidden')) {
          panel.classList.add('hidden');
          document.getElementById('ctx-toolbar').classList.remove('more-open');
          document.getElementById('ctx-more-btn').focus();
        } else return;
        e.preventDefault();
        e.stopImmediatePropagation();
      }, true);

      function reorder(mode) {
        const slide = getCurrentSlide(), snap = copyDeck(deck);
        const list = [...slide.elements].sort((a, b) => (a.z || 0) - (b.z || 0));
        const moving = item => selectedIds.has(item.id) && !item.locked;
        const sel = list.filter(moving), rest = list.filter(item => !moving(item));
        if (!sel.length) return;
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
          ['Save as component', () => handlePillAction('save-block'), none],
          ['Delete', deleteSelectedElement, none || locked]]);
      });
      function mutateLock(v) {
        const snap = copyDeck(deck);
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
          if (!canAddSlide()) return;
          const snap = copyDeck(deck), id = uid('s');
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
        if (!isEditMode || e.target.closest('#sel-pill,#canvas-nav,#zoom-ctl')) return;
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
        const snap = copyDeck(deck);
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
        if (deck.slides.some(s => !s.elements.some(e => e.data?.pageNumber) && !canAddElements(s))) return;
        const snap = copyDeck(deck);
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
        let lastText = null;
        syncTextRailContext = () => {
          const list = getSelectedElements();
          const textual = list.some(t => ['text', 'pill', 'rect', 'circle', 'shape'].includes(t.type));
          group.classList.toggle('hidden', !textual); group.classList.toggle('flex', textual);
          colour.style.display = textual ? '' : 'none';
          const id = list.find(t => t.type === 'text' || t.type === 'pill')?.id || null;
          document.getElementById('quick-type')?.classList.toggle('hidden', !textual);
          if (window.innerWidth <= 1050 && id && id !== lastText && !railDrawer.classList.contains('hidden')) tab.click();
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
        const item = (id, text, fn) => {
          const button = Object.assign(document.createElement('button'), {
            id, type: 'button', textContent: text, className: anchor.className, onclick: fn,
          });
          anchor.before(button);
        };

        const pick = document.createElement('select');
        pick.className = 'bg-cream text-obsidian border border-obsidian rounded px-1 py-0.5 text-xs font-bold'; pick.setAttribute('aria-label', 'Slide transition');
        ['none', 'fade', 'slide', 'zoom'].forEach(v => pick.add(new Option('Transition: ' + v, v)));
        pick.onclick = e => e.stopPropagation();
        pick.onchange = () => {
          const slide = getCurrentSlide();
          if (!slide || (slide.transition || 'none') === pick.value) return;
          const before = copyDeck(deck);
          slide.transition = pick.value;
          recordHistory('Change Slide Transition', before);
          play();
        };
        const dock = Object.assign(document.createElement('div'), { style: 'display:flex;flex:none;align-items:center;gap:8px' });
        dock.appendChild(pick); document.getElementById('ctx-slide-bg-clear').after(dock);
        dock.appendChild(Object.assign(document.createElement('button'), { type: 'button', textContent: 'Apply to all', className: 'ctx-btn text-[10px] font-bold' })).onclick = (() => {
          if (!deck.slides.some(s => (s.transition || 'none') !== pick.value)) return;
          const before = copyDeck(deck);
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

        item('file-export-png', 'Export slide as PNG', async () => {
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
        item('file-presenter', 'Open presenter window (notes)', () => {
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
        dlg.setAttribute('aria-label', 'Keyboard shortcuts');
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
        save.id = 'editor-backup';
        const stateLabel = document.createElement('span');
        stateLabel.id = 'editor-save-state';
        stateLabel.setAttribute('role', 'status');
        document.getElementById('btn-file-menu').parentElement.before(stateLabel, save);
        const status = () => {
          if (isPlayerOnly) { stateLabel.remove(); save.remove(); return; }
          const due = saveFailed || !lastBackupAt || editsSinceBackup > 0;
          const label = saveLabel(saveFailed, pendingSaves, saveTimer, lastSaveAt);
          const stateText = label + (!due && !saveTimer && !pendingSaves ? ' · Backed up' : '');
          if (stateLabel.textContent !== stateText) stateLabel.textContent = stateText;
          stateLabel.dataset.failed = String(saveFailed);
          stateLabel.dataset.backupDue = String(due);
          stateLabel.dataset.saved = String(label === 'Saved locally');
          if (window.innerWidth > 1050) {
            if (save.textContent !== 'Download backup') save.textContent = 'Download backup';
            save.style.fontStyle = '';
            return;
          }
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
        describePopover(btn, menu);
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
          const snap = copyDeck(deck);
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
              const snap = copyDeck(deck);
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
          const original = deck;
          const pending = [];
          for (const file of accepted.slice(0, 30)) {
            if (file.size > 20 * 1024 * 1024) { showToast(`${file.name}: FILE OVER 20 MB SKIPPED`, 3000); continue; }
            try {
              const src = await compressImageFile(file);
              if (!isCurrentDeck(original)) return;
              if (!safeImgSrcOrStarter(src)) continue;
              pending.push({ id: uid('m'), name: (file.name || 'Image').replace(/\.[^.]+$/, '').slice(0, 160), src, type: 'image', addedAt: Date.now() });
            } catch (_) { /* Skip unreadable files. */ }
          }
          if (!isCurrentDeck(original)) return;
          if (pending.length) {
            const snap = copyDeck(deck);
            deck.mediaLibrary = [...(deck.mediaLibrary || []), ...pending];
            recordHistory('Add Media to Library', snap);
            renderMediaLibrary();
            showToast(`${pending.length} IMAGE${pending.length === 1 ? '' : 'S'} ADDED TO LIBRARY`);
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
        const thumbnailObserver = observeThumbnails();
        __lc.add(() => thumbnailObserver.disconnect());
        function closeSlideOverview() {
          thumbnailObserver.disconnect();
          overviewModal.classList.remove('open');
          closeDialog(overviewModal);
        }
        function renderSlideOverview() {
          thumbnailObserver.disconnect();
          overviewGrid.replaceChildren();
          const current = getSlideIndex();
          overviewModal.querySelector('#overview-subtitle').textContent = `${deck.slides.length} slides · Drag cards to reorder`;
          deck.slides.forEach((slide, idx) => {
            const card = document.createElement('div'); card.className = 'kds-overview-card' + (idx === current ? ' active' : ''); card.draggable = true;
            const preview = document.createElement('div'); preview.className = 'kds-overview-preview';
            preview.appendChild(thumbOf(slide));
            thumbnailObserver.observe(preview);
            const meta = document.createElement('div'); meta.className = 'flex items-center justify-between gap-2 mb-1.5';
            const number = document.createElement('span'); number.className = 'font-mono-code text-[10px] font-bold text-orange'; number.textContent = String(idx + 1).padStart(2, '0');
            const title = document.createElement('span'); title.className = 'text-xs font-bold truncate flex-1'; title.textContent = slide.title || `Slide ${idx + 1}`;
            meta.append(number, title);
            const actions = document.createElement('div'); actions.className = 'kds-overview-actions';
            const open = document.createElement('button'); open.type = 'button'; open.textContent = 'OPEN'; open.dataset.action = 'open';
            const duplicate = document.createElement('button'); duplicate.type = 'button'; duplicate.textContent = 'DUPLICATE'; duplicate.dataset.action = 'duplicate';
            const del = document.createElement('button'); del.type = 'button'; del.textContent = 'DELETE'; del.dataset.action = 'delete'; del.disabled = deck.slides.length < 2;
            for (const button of [open, duplicate, del]) {
              button.setAttribute('aria-label', button.textContent + ' slide ' + (idx + 1) + ' ' + title.textContent);
            }
            actions.append(open, duplicate, del); card.append(preview, meta, actions);
            card.addEventListener('click', e => {
              const action = e.target.closest('button')?.dataset.action;
              if (action === 'duplicate' || action === 'delete') {
                if (action === 'duplicate') duplicateSlide(idx);
                else deleteSlide(idx);
                overviewGrid.children[Math.min(idx, deck.slides.length - 1)]?.querySelector('[data-action=open]')?.focus();
                return;
              }
              if (action === 'open' || !action) { goToSlideById(slide.id); closeSlideOverview(); }
            });
            card.addEventListener('dragstart', e => { overviewDragIndex = idx; card.classList.add('opacity-50'); e.dataTransfer?.setData('text/plain', String(idx)); if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'; });
            card.addEventListener('dragover', e => { if (overviewDragIndex !== null && overviewDragIndex !== idx) { e.preventDefault(); card.style.outline = '2px dashed var(--accent-orange)'; } });
            card.addEventListener('dragleave', () => { card.style.outline = ''; });
            card.addEventListener('drop', e => { e.preventDefault(); card.style.outline = ''; if (overviewDragIndex !== null && overviewDragIndex !== idx) moveSlide(overviewDragIndex, idx); overviewDragIndex = null; });
            card.addEventListener('dragend', () => { overviewDragIndex = null; card.classList.remove('opacity-50'); card.style.outline = ''; });
            overviewGrid.appendChild(card);
          });
        }
        function openSlideOverview() { renderSlideOverview(); overviewModal.classList.add('open'); openDialog(overviewModal, { escape: closeSlideOverview }); }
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
        function closeDiagnostics() { diagnosticsModal.classList.remove('open'); closeDialog(diagnosticsModal); }
        function openDiagnostics() { renderDiagnostics(); diagnosticsModal.classList.add('open'); openDialog(diagnosticsModal, { escape: closeDiagnostics }); }
        diagnosticsModal.querySelector('[data-diagnostics-close]').addEventListener('click', closeDiagnostics);
        diagnosticsModal.querySelector('#diagnostics-rescan').addEventListener('click', renderDiagnostics);
        diagnosticsModal.addEventListener('click', e => { if (e.target === diagnosticsModal) closeDiagnostics(); });
        document.getElementById('btn-slide-diagnostics')?.addEventListener('click', openDiagnostics);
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
            if (!canAddElements(getCurrentSlide())) return null;
            const element = createRegisteredComponentElement(type, overrides);
            addElementToCurrentSlide(element, `Add ${definition.name}`);
            return element.id;
          },
          remove(elementId) {
            const id = String(elementId || '');
            let owner = null;
            for (const slide of deck.slides || []) if ((slide.elements || []).some(el => el.id === id)) { owner = slide; break; }
            if (!owner) return false;
            const snap = copyDeck(deck);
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
        deckBlocks = mountMyBlocks({
          registerComponent,
          BLOCK_CATALOG, BUILTIN_COMPONENT_TYPES, COMPONENT_DISABLED_TYPES,
          COMPONENT_REGISTRY, INTERACTIVE_TYPES, INTERNAL_DECLARATIVE_TOKEN, LEGACY_TYPES,
          appendRegisteredComponentToCatalog, createDeclarativeRuntime, declarativeHelpers,
          deepClone, disposeComponentRuntime, getComponentDefinition, openConfirm,
          openLibraryComponentExportModal, recordHistory, renderAll, renderDeclarativeVisualBlock,
          safeImgSrc, showToast,
          state: {
            get deck() { return deck; },
          }
        });

        /* Visual Component Builder: theme-aware, template-driven, multi-action no-code component studio. */

        const builder = loadOnce(async () => {
          const mountBuilder = deps.mountBuilder || (await deps.loadBuilder()).mountBuilder;
          if (!__disposed) return mountBuilder({ __lc, createDeclarativeRuntime, declarativeHelpers, escHtml, openConfirm, renderDeclarativeVisualBlock, safeImgSrc, visualBuilderHelpers, state: { get deck() { return deck; } } });
        });
        const builderApi = Object.freeze(Object.fromEntries(['create','edit','duplicate','openFromModel'].map(method =>
          [method, (...args) => useFeature('Visual Builder', builder, api => api[method](...args))])));
        window.KineticVisualBuilder = builderApi;
        __lc.add(() => { if (window.KineticVisualBuilder === builderApi) delete window.KineticVisualBuilder; });


        /* Close the block panel once something has been added from it */
        const drawer = document.getElementById('rail-drawer');
        let before = 0;
        drawer.addEventListener('click', () => { before = getCurrentSlide().elements.length; }, true);
        drawer.addEventListener('click', () => {
          if (getCurrentSlide().elements.length <= before) return;
          const activePanel = drawer.querySelector('[data-rail-panel]:not(.hidden)')?.dataset.railPanel;
          // Keep My Blocks open after inserting a reusable component so the library remains in reach.
          if (activePanel === 'components') return;
          if (drawer.contains(document.activeElement)) btnCollapseRail.focus();
          drawer.classList.add('hidden');
          syncDrawerBackdrop();
          document.getElementById('btn-collapse-rail').innerHTML = '&raquo;';
          fitArtboard();
        });
      })();

      if (!isPlayerOnly) {
        mountNavigation({ lifecycle: __lc, activate: activateRail, fit: fitArtboard });
        desktopActions = mountSelection({ lifecycle: __lc, run: handlePillAction, refresh: updateSelectionOverlay });
        mountWorkspace({
          lifecycle: __lc, fit: fitArtboard, updateStatus: refreshSaveStatus,
          context: () => { syncTextRailContext?.(); fitContextBar(true); },
        });
      }

      // Prepare embedded definitions on read and publish only for the active deck.
      initStudio();

  return () => {
    if (__disposed) return;
    __disposed = true;
    __intervals.forEach(id => __lc.clearInterval(id));
    __intervals.length = 0;
    try { delete window.KineticThemeStudio; } catch (_) {}
    try { __lc.dispose(); } catch (_) {}
  };
}
