import { showWelcome } from './workspaceState.ts';
import { destinationFor, destinations, selectionActions, selectionPlacement } from './editorLayout.ts';

const byId = id => document.getElementById(id);
const button = (text, title) => {
  const el = document.createElement('button');
  el.type = 'button';
  el.textContent = text;
  if (title) el.title = title;
  return el;
};

// Share the live panels, listeners and search fields with the compact rail.
export function mountNavigation({ lifecycle, activate, fit }) {
  const drawer = byId('rail-drawer');
  const collapse = byId('btn-collapse-rail');
  const strip = collapse.parentElement;
  const tabs = [...strip.querySelectorAll('.rail-tab')];
  const tabFor = key => tabs.find(t => t.dataset.rail === key);
  const last = new Map();
  const scroll = new Map();
  const desktop = matchMedia('(min-width: 1051px)');
  const heading = document.createElement('div');
  heading.className = 'editor-panel-head';
  const title = document.createElement('strong');
  const sections = document.createElement('div');
  sections.className = 'editor-sections';
  const hint = document.createElement('p');
  heading.append(title, sections, hint);
  drawer.prepend(heading);
  const groups = new Map();
  for (const group of destinations) {
    const keys = Object.keys(group.sections);
    const main = tabFor(keys[0]);
    if (keys.length === 1) {
      groups.set(group, main);
      continue;
    }
    const trigger = button(group.name);
    trigger.dataset.destination = keys[0];
    trigger.className = 'editor-destination';
    trigger.prepend(main.querySelector('svg').cloneNode(true));
    trigger.onclick = () => tabFor(last.get(group) || keys[0]).click();
    main.before(trigger);
    groups.set(group, trigger);
  }
  let current = drawer.querySelector('[data-rail-panel]:not(.hidden)')?.dataset.railPanel || 'blocks';
  function sync() {
    const expanded = !drawer.classList.contains('hidden');
    collapse.setAttribute('aria-expanded', String(expanded));
    collapse.setAttribute('aria-label', expanded ? 'Collapse panel' : 'Expand panel');
    collapse.title = collapse.getAttribute('aria-label');
    for (const [group, trigger] of groups) {
      const active = destinationFor(current) === group && expanded;
      trigger.setAttribute('aria-controls', 'rail-drawer');
      trigger.setAttribute('aria-expanded', String(active));
    }
  }
  function select(key, open = true) {
    if (open) byId("studio-welcome")?.remove();
    const group = destinationFor(key);
    if (!group) return;
    if (!drawer.classList.contains('hidden')) scroll.set(current, drawer.scrollTop);
    const changed = sections.dataset.destination !== group.name;
    last.set(group, key);
    current = key;
    if (desktop.matches) {
      title.textContent = group.name;
      if (changed) {
        sections.dataset.destination = group.name;
        sections.replaceChildren();
        const entries = Object.entries(group.sections);
        if (entries.length > 1) for (const [id, name] of entries) {
          const choice = button(name);
          choice.dataset.sectionKey = id;
          choice.onclick = () => tabFor(id).click();
          sections.append(choice);
        }
      }
      for (const choice of sections.children)
        choice.setAttribute('aria-pressed', String(choice.dataset.sectionKey === key));
      hint.textContent = ({
        charts: 'Compare values and categories.', graphs: 'Plot points or functions.',
        blocks: 'Add a quiz, slider or other activity.', components: 'Build and reuse your own components.',
      })[key] || '';
    }
    activate(key, open);
    sync();
    drawer.scrollTop = scroll.get(key) || 0;
  }
  for (const tab of tabs) tab.addEventListener('click', () => select(tab.dataset.rail));
  const observer = new MutationObserver(sync);
  observer.observe(drawer, { attributes: true, attributeFilter: ['class'] });
  lifecycle.add(() => observer.disconnect());
  const compactLabels = new Map(tabs.map(t => [t, t.querySelector('span')?.textContent]));
  const helpLabels = {
    Text: 'Insert → Text', Shapes: 'Insert → Shapes', Flow: 'Insert → Flowchart', Media: 'Insert → Media',
    'My Blocks': 'Components → My components', Blocks: 'Components → Interactive',
    Charts: 'Data → Charts', Graphs: 'Data → Graphs', Theme: 'Design', Vars: 'Variables',
    Hand: 'Pan', Check: 'Check slides', '▶ TRY': 'Test', DONE: 'Stop testing', 'Saved / Back up': 'Download backup',
  };
  mountGuide(drawer, tabFor);
  const help = new Map([...drawer.querySelectorAll('[data-rail-panel=help] b')].map(b => [b, b.textContent]));
  const search = drawer.querySelector('[data-rail-panel=blocks] .find');
  const compactSearch = search.placeholder;
  const oldTitles = new Map(tabs.map(t => [t, t.title]));
  function setMode() {
    const active = document.activeElement;
    tabFor(desktop.matches ? 'templates' : 'vars').before(tabFor('theme'));
    for (const [el, label] of help) el.textContent = desktop.matches ? helpLabels[label] || label : label;
    search.placeholder = desktop.matches ? 'Search components' : compactSearch;
    search.setAttribute('aria-label', search.placeholder);
    for (const t of tabs) {
      const group = destinationFor(t.dataset.rail);
      t.classList.toggle('editor-subtool', Object.keys(group.sections).length > 1);
      const label = t.querySelector('span');
      t.title = desktop.matches ? group.sections[t.dataset.rail] : oldTitles.get(t);
      if (label) label.textContent = desktop.matches ? group.sections[t.dataset.rail] : compactLabels.get(t);
    }
    select(current, false);
    if (strip.contains(active) && !active.offsetWidth)
      (desktop.matches ? groups.get(destinationFor(current)) : tabFor(current)).focus();
    fit();
  }
  lifecycle.on(desktop, 'change', setMode);
  setMode();
}

// Position in viewport pixels, independently of the slide's zoom and rotation.
export function mountSelection({ lifecycle, run, refresh }) {
  const desktop = matchMedia('(min-width: 1051px)');
  const pill = byId('sel-pill');
  const overlay = byId('selection-overlay');
  const canvas = byId('artboard-wrapper');
  const popup = document.createElement('div');
  popup.id = 'selection-options';
  popup.hidden = true;
  let trigger;
  let signature;
  let pending = false;
  function place() {
    if (pending || !desktop.matches) return;
    pending = true;
    lifecycle.raf(() => {
      pending = false;
      if (!desktop.matches || !pill.offsetWidth) return;
      const rect = canvas.getBoundingClientRect();
      const pos = selectionPlacement(overlay.getBoundingClientRect(), rect, pill.offsetWidth, pill.offsetHeight);
      pill.style.left = pos.left + 'px';
      pill.style.top = pos.top + 'px';
      if (!popup.hidden) {
        popup.style.left = Math.max(0, Math.min(trigger.offsetLeft, rect.width - pos.left - popup.offsetWidth - 8)) + 'px';
        popup.classList.toggle('open-above', pos.opensUp);
      }
    });
  }
  function dismiss(restore = false) {
    if (!trigger) return;
    popup.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
    if (restore) trigger.focus();
    trigger = null;
  }
  function setMode() {
    dismiss();
    signature = null;
    pill.removeAttribute('style');
    if (desktop.matches) canvas.append(pill);
    else overlay.prepend(pill);
    refresh();
  }
  const observer = new ResizeObserver(place);
  observer.observe(pill);
  observer.observe(canvas);
  lifecycle.add(() => observer.disconnect());
  lifecycle.on(desktop, 'change', setMode);
  setMode();
  lifecycle.on(pill, 'pointerdown', e => { if (desktop.matches) e.stopPropagation(); });
  lifecycle.on(document, 'pointerdown', e => { if (!pill.contains(e.target)) dismiss(); }, true);
  lifecycle.on(document, 'focusin', e => { if (!pill.contains(e.target)) dismiss(); });
  lifecycle.on(window, 'keydown', e => {
    if (!trigger || e.key !== 'Escape') return;
    e.preventDefault();
    e.stopImmediatePropagation();
    dismiss(true);
  }, true);
  lifecycle.on(pill, 'click', e => {
    if (!desktop.matches) return;
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const action = btn.dataset.act;
    const toggling = trigger === btn;
    dismiss(popup.contains(btn));
    if (action !== 'more' && action !== 'arrange') {
      run(action);
      return;
    }
    if (toggling) return;
    trigger = btn;
    trigger.setAttribute('aria-expanded', 'true');
    for (const item of popup.children) item.hidden = item.dataset.section !== action;
    popup.hidden = false;
    place();
    popup.querySelector('button:not([hidden])')?.focus();
  });
  function add(key, text, section = '') {
    const el = button(text);
    el.dataset.act = key;
    if (section) {
      el.dataset.section = section;
      popup.append(el);
    } else {
      if (key === 'arrange' || key === 'more') {
        el.setAttribute('aria-controls', popup.id);
        el.setAttribute('aria-expanded', 'false');
      }
      pill.append(el);
    }
    return el;
  }
  return function draw(list, editing, widget, testing) {
    if (!desktop.matches) return false;
    if (!list.length) {
      dismiss();
      signature = null;
      return true;
    }
    const el = list[0];
    const { multi, locked, reusable, exportable } = selectionActions(list);
    const next = JSON.stringify([list.map(item => [item.id, item.type, item.locked, item.groupId]), testing]);
    pill.classList.toggle('editing', !!editing);
    place();
    if (signature === next) return true;
    signature = next;
    const focused = pill.contains(document.activeElement) ? document.activeElement.dataset.act : null;
    dismiss();
    const parts = pill.querySelector('#sel-parts');
    pill.replaceChildren();
    popup.replaceChildren();
    if (!locked && multi) {
      add('align-cx','Align centers');
      add('group','Group');
      if (list.some(item => item.groupId)) add('ungroup','Ungroup');
    } else if (!locked) {
      if (widget) {
        add('customize','Customize');
        add('test',testing ? 'Stop testing' : 'Test').setAttribute('aria-pressed', String(testing));
      } else if (el.type === 'arrow' || el.type === 'shape') {
        add('customize', el.type === 'arrow' ? 'Edit connector' : 'Edit shape');
      } else if (['text','pill','rect','circle'].includes(el.type)) add('edit','Edit text');
    }
    if (locked) add('lock','Unlock');
    add('dup','Duplicate').title = 'Duplicate (Ctrl+D)';
    const extra = !multi && widget ? 'more' : '';
    if (!locked) {
      add('arrange','Arrange');
      for (const [key, label] of [['front','Bring to front'],['up','Bring forward'],['down','Send backward'],['back','Send to back']])
        add(key, label, 'arrange');
      add('lock','Lock', extra);
      add('del','Delete', extra).title = 'Delete (Del)';
    }
    if (reusable)
      add('save-block','Save as component','more');
    if (exportable) add('export','Export component','more');
    if (popup.querySelector('[data-section=more]')) add('more','More ▾');
    pill.append(popup);
    if (parts) pill.append(parts);
    if (focused) {
      const nextButton = pill.querySelector(`[data-act="${CSS.escape(focused)}"]:not([data-section])`);
      (nextButton || pill.querySelector('button'))?.focus({ preventScroll: true });
    }
    return true;
  };
}

export function mountWorkspace({ lifecycle, fit, context, updateStatus }) {
  const desktop = matchMedia('(min-width: 1051px)');
  const file = byId('btn-file-menu').parentElement;
  const title = byId('deck-title-input');
  title.setAttribute('aria-label', 'Presentation title');
  const backup = byId('editor-backup');
  const tools = byId('more-menu').parentElement;
  const preview = byId('btn-mode-toggle');
  const deck = byId('btn-deck-library');
  const film = byId('filmstrip-bar');
  const nav = byId('canvas-nav');
  const toggle = button('Slides', 'Hide thumbnails');
  toggle.id = 'editor-thumbnails';
  toggle.setAttribute('aria-controls', film.id);
  nav.append(toggle);
  const zoom = byId('zoom-ctl');
  const wrapper = byId('artboard-wrapper');
  const typography = byId('ctx-typo-group');
  const quick = document.createElement('div');
  quick.id = 'quick-type';
  const basic = [byId('ctx-font'), byId('ctx-fs-input').parentElement, byId('ctx-bold'), byId('ctx-italic'), byId('ctx-underline')];
  const bar = byId('ctx-toolbar');
  const format = button('Text options', 'Open text formatting');
  format.onclick = () => document.querySelector('.rail-tab[data-rail=text]').click();
  let collapsed = false;
  function syncFilm() {
    const hidden = desktop.matches && collapsed;
    film.classList.toggle('thumbnails-hidden', hidden);
    toggle.setAttribute('aria-expanded', String(!hidden));
    toggle.title = hidden ? 'Show thumbnails' : 'Hide thumbnails';
    toggle.setAttribute('aria-label', toggle.title);
    toggle.textContent = toggle.title;
    fit();
  }
  toggle.onclick = () => { collapsed = !collapsed; syncFilm(); };
  for (const [id, label] of Object.entries({
    'btn-prev': 'Previous slide', 'btn-next': 'Next slide', 'btn-undo': 'Undo', 'btn-redo': 'Redo',
    'ctx-fs-inc': 'Increase font size', 'ctx-fs-dec': 'Decrease font size',
  })) byId(id).setAttribute('aria-label', label);
  for (const node of zoom.querySelectorAll('button[title^=Zoom]')) node.setAttribute('aria-label', node.title);
  const hand = zoom.querySelector('[title^="Drag anywhere"]');
  const fileMenu = prepareFileMenu();
  function layout() {
    const wide = desktop.matches;
    fileMenu(wide);
    if (bar._items) {
      byId('ctx-el-controls').append(...bar._items);
      delete bar._items;
    }
    if (wide) {
      title.before(file);
      title.after(byId('editor-save-state'));
      tools.after(preview);
      // Editable standalone files omit the deck library. Tools is present in both shells.
      tools.before(backup);
      wrapper.append(zoom);
      quick.append(...basic, format);
      byId('ctx-el-badge').after(quick);
    } else {
      (deck || tools).before(preview);
      tools.before(byId('editor-save-state'), backup, file);
      wrapper.parentElement.append(zoom);
      typography.prepend(...basic);
      quick.remove();
    }
    if (hand) hand.textContent = wide ? 'Pan' : 'Hand';
    byId('btn-slide-diagnostics').textContent = wide ? 'Check slides' : 'Check';
    byId('btn-quick-add-slide').querySelector('span').textContent = wide ? '+ Add slide' : '+ Slide';
    byId('ctx-slide-bg').closest('label').querySelector('span').textContent = wide ? 'Background' : 'Slide BG';
    delete bar.dataset.fit;
    updateStatus();
    syncFilm();
    context();
  }
  lifecycle.on(desktop, 'change', layout);
  layout();
  const observer = new ResizeObserver(fit);
  observer.observe(wrapper);
  lifecycle.add(() => observer.disconnect());

  // Provide the same shortcut hints to pointer and keyboard users.
  const tip = document.createElement('div');
  tip.id = 'editor-hint';
  tip.setAttribute('role', 'tooltip');
  tip.hidden = true;
  document.body.append(tip);
  let owner, timer;
  function hide() {
    clearTimeout(timer);
    tip.hidden = true;
    if (owner) owner.removeAttribute('aria-describedby');
    owner = null;
  }
  function show(event) {
    if (!desktop.matches || (event.type === 'focusin' && !event.target.matches(':focus-visible'))) return;
    const target = event.target.closest?.('button[title]');
    if (!target?.title || target === owner || target.hasAttribute('aria-describedby') ||
        !target.closest('#app-header,#left-studio,#ctx-toolbar,#canvas-nav,#zoom-ctl,#sel-pill,#filmstrip-bar,#right-inspector')) return;
    hide();
    owner = target;
    timer = setTimeout(() => {
      if (!target.isConnected || !target.getClientRects().length || target.closest('[inert]')) return hide();
      const r = target.getBoundingClientRect();
      tip.textContent = target.title;
      tip.hidden = false;
      target.setAttribute('aria-describedby', tip.id);
      tip.style.left = Math.max(6, Math.min(innerWidth - tip.offsetWidth - 6, r.left + (r.width - tip.offsetWidth) / 2)) + 'px';
      tip.style.top = (r.bottom + tip.offsetHeight + 10 > innerHeight ? r.top - tip.offsetHeight - 6 : r.bottom + 6) + 'px';
    }, 400);
  }
  for (const type of ['focusin', 'pointerover']) lifecycle.on(document, type, show);
  for (const type of ['focusout', 'pointerout']) lifecycle.on(document, type, e => {
    if (owner?.contains(e.target) && !owner.contains(e.relatedTarget)) hide();
  });
  for (const type of ['resize','scroll','pointerdown']) lifecycle.on(window, type, hide, true);
  lifecycle.on(window, 'keydown', e => { if (e.key === 'Escape') hide(); }, true);
  lifecycle.add(() => { hide(); tip.remove(); });
}

const welcomeKey = 'builder-hall:welcome-dismissed:v1';

export function mountWelcome(fresh) {
  let dismissed = false;
  try { dismissed = localStorage.getItem(welcomeKey) === '1'; } catch { /* Optional preference. */ }
  if (!showWelcome(fresh, matchMedia('(min-width:1051px)').matches, !!location.hash, dismissed)) return;
  const drawer = byId('rail-drawer');
  if (!drawer || drawer.classList.contains('hidden') || byId('studio-welcome')) return;
  const card = document.createElement('section');
  card.id = 'studio-welcome';
  card.className = 'studio-guide';
  card.setAttribute('aria-label','Getting started');
  card.innerHTML = '<h3>Start a presentation</h3><p>This example is yours to explore. Decks save in this browser.</p>';
  const dismiss = () => {
    card.remove();
    try { localStorage.setItem(welcomeKey,'1'); } catch { /* Closing still works. */ }
  };
  for (const [name,id] of [['Start blank','file-new-blank'],['Explore the example','btn-slide-overview'],['Open a file','file-import'],['Dismiss','']]) {
    const choice = button(name);
    choice.onclick = () => {
      dismiss();
      const target = byId(id);
      // Supply a visible focus return target for Overview and native file pickers.
      (id === 'btn-slide-overview' ? target : byId('btn-file-menu')).focus({preventScroll:true});
      target?.click();
    };
    card.append(choice);
  }
  drawer.prepend(card);
}

function mountGuide(drawer, tabFor) {
  const guide = document.createElement('details');
  guide.className = 'studio-guide';
  guide.innerHTML = '<summary>Make your first presentation</summary><p>Choose a step to find the control. You decide when to make a change.</p>';
  for (const [label, panel, selector] of [
    ['Add a heading', 'text', '#tx-panel .tx-add'],
    ['Try an activity', 'blocks', '#blocks-catalog button'],
    ['Change the design', 'theme', '#btn-open-theme-studio'],
    ['Present your slides', '', '#btn-full-view'],
  ]) {
    const step = button(label);
    step.onclick = () => {
      if (panel) tabFor(panel).click();
      const target = [...document.querySelectorAll(selector)].find(el => el.offsetWidth && !el.disabled);
      (target || drawer.querySelector('[data-rail-panel=blocks] .find'))?.focus();
    };
    guide.append(step);
  }
  guide.insertAdjacentHTML('beforeend', '<p>Use Download backup to keep a copy outside this browser. Open a JSON backup from File.</p><p>In Theme Studio, Save to My themes keeps a reusable copy. Apply to deck changes your slides.</p><p>Find saved activities in Components → My components. Choose Insert or Export, or select an activity on a slide and choose More → Export component.</p>');
  drawer.querySelector('[data-rail-panel=help]').prepend(guide);
}

// Move existing buttons so both the application and editable HTML retain their handlers.
function prepareFileMenu() {
  const menu = byId('file-dropdown');
  const original = [...menu.childNodes];
  const labels = new Map([...menu.querySelectorAll('button')].map(el => [el,[...el.childNodes]]));
  const groups = [
    ['Decks', [
      ['#file-deck-library','All saved decks'],
      ['#file-new-blank','New blank deck'],
      ['#file-reset-demo','New example deck'],
      ['#file-presenter','Open presenter window (notes)'],
    ]],
    ['Backup and restore', [
      ['#file-export','Download backup','Reopen JSON here. Large decks may need editable HTML.'],
      ['#file-import','Open a JSON backup'],
    ]],
    ['Share or print', [
      ['[data-export=present]','Present only','HTML without speaker notes'],
      ['#file-export-html','Playable deck','HTML with speaker notes'],
      ['#file-export-slide-html','Current slide','Playable HTML for one slide'],
      ['#file-export-edit-html','Editable deck','HTML with editor, components and notes'],
      ['#file-export-png','Export slide as PNG'],
      ['#file-print','Print or save as PDF'],
    ]],
  ];
  return wide => {
    if (!wide) {
      for (const [el,nodes] of labels) el.replaceChildren(...nodes);
      menu.replaceChildren(...original);
      return;
    }
    for (const [name,items] of groups) {
      const title = document.createElement('h3');
      title.className = 'file-heading';
      title.textContent = name;
      menu.append(title);
      for (const [selector,label,hint] of items) {
        const el = menu.querySelector(selector);
        if (!el) continue;
        el.textContent = label;
        if (hint) {
          const detail = document.createElement('small');
          detail.textContent = hint;
          el.append(detail);
        }
        menu.append(el);
      }
    }
    // Legacy alias invokes the same editable HTML export handler.
    menu.querySelector('[data-export=edit]')?.remove();
  };
}
