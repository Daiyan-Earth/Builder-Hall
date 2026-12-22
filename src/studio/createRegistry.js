export function createRegistry({ deepClone, readComponentField, writeComponentField }) {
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
  const COMPONENT_DISABLED_TYPES = new Set();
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

    if (options.prepareOnly) return descriptor;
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
  return { BASIC_COMPONENT_TYPES, BLOCK_CATALOG, BUILTIN_COMPONENT_TYPES, COMPONENT_DISABLED_TYPES, COMPONENT_REGISTRY, INTERACTIVE_TYPES, LEGACY_COMPONENT_TYPES, LEGACY_TYPES, getComponentDefinition, normalizeComponentData, registerComponent };
}
