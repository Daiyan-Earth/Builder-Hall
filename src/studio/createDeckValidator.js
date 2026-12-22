export function createDeckValidator({
  registerBlocks, BASIC_COMPONENT_TYPES, cleanName, createStarterDeck, declarativeHelpers,
  getComponentDefinition, normalizeComponentData, safeImgSrcOrStarter, themeHelpers, uid
}) {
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

    const declarativeComponents = Array.isArray(raw.declarativeComponents)
      ? raw.declarativeComponents
        .slice(0, 100)
        .map(rec => {
          const res = declarativeHelpers?.validateDeclarativeRecord?.(rec);
          return res?.ok ? res.value : null;
        })
        .filter(Boolean)
      : [];
    if (declarativeComponents.length) {
      const referenced = new Set();
      for (const slide of raw.slides.slice(0, IMPORT_LIMITS.slides)) {
        if (!Array.isArray(slide?.elements)) continue;
        for (const el of slide.elements.slice(0, IMPORT_LIMITS.elementsPerSlide)) referenced.add(el?.type);
      }
      registerBlocks?.(declarativeComponents.filter(record => referenced.has(record.type)));
    }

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
  return { HEX6, IMPORT_LIMITS, normalizeDeck };
}
