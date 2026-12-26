import { componentDraftKey, needsDraftConfirmation } from './ui/workspaceState.ts';
import { openDialog, closeDialog, activeDialog } from './ui/modalManager.ts';
export function mountBuilder({
  __lc, createDeclarativeRuntime, declarativeHelpers, escHtml, openConfirm,
  renderDeclarativeVisualBlock, safeImgSrc, visualBuilderHelpers, state
}) {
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
    @media(max-width:1050px){
      #kds-visual-builder-modal .vb-window{width:100%;height:96dvh;overflow-y:auto}
      #kds-visual-builder-modal .vb-header{flex-wrap:wrap;gap:5px;padding:8px}
      #kds-visual-builder-modal .vb-header>div{max-width:100%;flex-wrap:wrap}
      #kds-visual-builder-modal .vb-main{display:flex;flex-direction:column;flex:none}
      #kds-visual-builder-modal .vb-panel{max-height:210px;overflow:auto}
      #kds-visual-builder-modal .vb-center{min-height:clamp(260px,60vw,480px)}
      #kds-visual-builder-modal .vb-center-bar,#kds-visual-builder-modal .vb-footer{flex-wrap:wrap}
      #kds-visual-builder-modal .vb-main>*{min-width:0}
    }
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
      <div style="display:flex;align-items:center;gap:5px;margin-left:auto;flex-shrink:0">
        <button type="button" class="vb-btn" id="vb-templates" title="Start from a ready-made template">Templates</button>
        <button type="button" class="vb-btn" id="vb-undo" title="Undo (Ctrl+Z)" disabled>Undo</button>
        <button type="button" class="vb-btn" id="vb-redo" title="Redo (Ctrl+Y)" disabled>Redo</button>
        <button type="button" class="vb-btn" id="vb-preview">Preview</button>
        <button type="button" class="vb-btn primary" id="vb-save">Save component</button>
        <button type="button" class="vb-btn" id="vb-close">Close</button>
      </div>
    </header>
    <main class="vb-main">
      <aside id="vb-parts" class="vb-panel">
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
          <button type="button" class="vb-btn vb-fold" aria-controls="vb-parts" aria-expanded="true">Parts</button>
      <div class="vb-dims" style="display:flex;align-items:center;gap:4px;flex-shrink:0">
        <input id="vb-width" aria-label="Width" type="number" min="240" max="1280" value="800" style="width:60px" title="Width (px)">
        <span class="vb-muted">×</span>
        <input id="vb-height" aria-label="Height" type="number" min="160" max="720" value="450" style="width:60px" title="Height (px)">
      </div>
          <span id="vb-canvas-label">800 × 450</span>
          <div class="vb-zoom-bar" aria-label="Canvas zoom">
            <button type="button" class="vb-btn" id="vb-zoom-out" title="Zoom out (Ctrl+-)">−</button>
            <button type="button" class="vb-btn" id="vb-zoom-reset" title="Reset zoom to 100% (Ctrl+0)">100%</button>
            <button type="button" class="vb-btn" id="vb-zoom-in" title="Zoom in (Ctrl++)">+</button>
            <button type="button" class="vb-btn" id="vb-zoom-fit" title="Fit canvas to window">Fit</button>
          </div>
        <button type="button" class="vb-btn" id="vb-group" title="Group selected parts (Ctrl+G)" disabled>Group</button>
        <button type="button" class="vb-btn" id="vb-ungroup" title="Ungroup selected parts (Ctrl+Shift+G)" disabled>Ungroup</button>
        <button type="button" class="vb-btn active" id="vb-snap" title="Toggle snap-to-guides and dot grid">Snap</button>
          <span id="vb-mode-label">Edit mode · Drag to select or move</span>
          <button type="button" class="vb-btn vb-fold" aria-controls="vb-properties" aria-expanded="true">Properties</button>
        </div>
        <div class="vb-canvas-wrap" id="vb-canvas-wrap">
          <div class="vb-canvas-stage" id="vb-canvas-stage">
            <div id="vb-canvas" class="vb-canvas show-grid" aria-label="Component design canvas"></div>
          </div>
        </div>
        <div class="vb-muted" style="text-align:center;flex-shrink:0">Ctrl+Z/Y undo/redo · Ctrl+C/X/V/D copy/cut/paste/dup · Ctrl+G/Shift+G group/ungroup · Ctrl+A all · Double-click group member · Ctrl+Wheel zoom</div>
      </section>
      <aside id="vb-properties" class="vb-panel">
        <div class="vb-sec-title">Properties</div>
        <div id="vb-inspector" class="vb-muted">Select a part on the canvas or in Layers to customize it.</div>
        <div class="vb-sec-title" style="margin-top:16px">Layers</div>
        <div id="vb-layers" class="grid gap-1"></div>
      </aside>
    </main>
    <div id="vb-unsaved" hidden role="alertdialog" aria-modal="true" aria-labelledby="vb-question">
      <div>
        <h3 id="vb-question">Save your component before closing?</h3>
        <p>Discarding removes the changes you made in this session.</p>
        <div class="vb-choices">
          <button class="vb-btn" id="vb-keep">Keep editing</button>
          <button class="vb-btn" id="vb-discard">Discard changes</button>
          <button class="vb-btn primary" id="vb-confirm-save">Save component</button>
        </div>
      </div>
    </div>
    <footer class="vb-footer">
      <span id="vb-status" role="status">Ready.</span>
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
    fitActive = false;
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
    fitActive = true;
  };
  let fitActive = true;
  const sizing = new ResizeObserver(() => {
    if (fitActive && modal.classList.contains('open') && canvasWrap.clientWidth) fitZoom();
  });
  sizing.observe(canvasWrap);
  __lc.add(() => sizing.disconnect());
  for (const btn of win.querySelectorAll('.vb-fold')) {
    btn.onclick = () => {
      const collapsed = win.classList.toggle(btn.getAttribute('aria-controls') + '-closed');
      btn.setAttribute('aria-expanded', String(!collapsed));
    };
  }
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
  let openingDraft = '';
  const question = $('#vb-unsaved');
  function needsConfirmation(replacing) {
    // A dimension input may still have focus when Escape is pressed.
    const current = componentDraftKey({
      ...model, name: $('#vb-name').value,
      width: Number($('#vb-width').value), height: Number($('#vb-height').value),
    });
    return needsDraftConfirmation(current !== openingDraft, replacing,
      model.elements.length > 0 || model.variables.length > 0);
  }
  function keepEditing() {
    closeDialog(question);
    question.hidden = true;
  }
  function requestClose() {
    if (!question.hidden) return;
    if (!needsConfirmation(false)) return closeBuilder();
    question.hidden = false;
    $('#vb-confirm-save').textContent = $('#vb-save').textContent;
    openDialog(question, { initial: $('#vb-keep'), escape: keepEditing });
  }
  $('#vb-keep').onclick = keepEditing;
  $('#vb-discard').onclick = () => { keepEditing(); closeBuilder(); };
  $('#vb-confirm-save').onclick = () => { keepEditing(); saveComponent(); };
  const closeBuilder = () => {
    if (!question.hidden) keepEditing();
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
    closeDialog(modal);
    editingType = null;
  };
  const syncHistoryBtns = () => {
    $('#vb-undo').disabled = preview || !undoStack.length;
    $('#vb-redo').disabled = preview || !redoStack.length;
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
    if (needsConfirmation(true)) {
      openConfirm('Replace the current component?', `This replaces the current parts and variables with “${tpl.name}”. You can undo this change.`, doApply);
    } else {
      doApply();
    }
  }

  function closeTemplateModal() {
    if (templateModal) { closeDialog(templateModal); templateModal.remove(); templateModal = null; }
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
    openDialog(templateModal, { label: 'Starter templates', initial: closeBtn, escape: closeTemplateModal });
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
    const currentHex = p[roleKey] ? VBH.resolveThemeRoleHex(p[roleKey], state.deck.theme, p[hexKey] || '#121212') : (p[hexKey] || '#121212');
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
      input.setAttribute('aria-label', label);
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
    kicker.textContent = `Content · ${p.type}`;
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

    const heading = text => {
      const label = document.createElement('h4');
      label.className = 'vb-sec-title';
      label.textContent = text;
      inspector.append(label);
    };
    heading('Appearance');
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
        const summarize = () => {
          const trigger = p.type === 'toggle' ? 'When toggled' : 'When clicked';
          const description = act.type === 'increment' ? `add ${act.amount ?? 1} to ${act.variable || 'a variable'}`
            : act.type === 'decrement' ? `subtract ${act.amount ?? 1} from ${act.variable || 'a variable'}`
            : [actionLabels[act.type] || act.type, act.variable || act.target || act.value].filter(Boolean).join(' ');
          title.textContent = `${trigger}, ${description}${act.condition && act.condition !== 'always' ? ' (conditional)' : ''}`;
          title.style.fontSize = '12px';
        };
        card.addEventListener('input', summarize);
        card.addEventListener('change', summarize);
        summarize();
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
      (VBH.STARTER_TEMPLATES || []).filter(t => t.id !== 'blank').slice(0, 3).forEach(tpl => {
        const c = document.createElement('button'); c.type = 'button'; c.className = 'vb-tpl-card';
        c.innerHTML = `<div style="font-size:11px;font-weight:800">${escHtml(tpl.name)}</div><div class="vb-muted">${escHtml(tpl.desc)}</div>`;
        c.addEventListener('click', () => applyTemplate(tpl));
        grid.appendChild(c);
      });
      empty.appendChild(grid);
      const choices = document.createElement('div');
      choices.className = 'vb-choices';
      for (const [label, action] of [['Browse all templates', openTemplateModal], ['Start blank', () => {
        win.classList.remove('vb-parts-closed');
        win.querySelector('[aria-controls=vb-parts]').setAttribute('aria-expanded', 'true');
        win.querySelector('[data-add=text]').focus();
        status('Choose a part to add it to your blank canvas.');
      }]]) {
        const button = document.createElement('button');
        button.className = 'vb-btn';
        button.textContent = label;
        button.onclick = action;
        choices.append(button);
      }
      empty.appendChild(choices);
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
    const fake = { id: 'vb-preview', type: 'visual-preview', data: snapshotModel() };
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
    syncPreviewControls();
    $('#vb-save').textContent = editingType ? 'Save changes' : 'Save component';
    openingDraft = componentDraftKey(model);
    $('#vb-save').title = editingType ? 'Update the library definition and linked instances' : 'Create a reusable component in My components';
    $('#vb-mode-label').textContent = 'Edit mode';
    syncVariables(); draw(); modal.classList.add('open');
    openDialog(modal, {
      initial: $('#vb-close'),
      escape() {
        if (selectedIds.size) { setSelection([]); status('Deselected.'); return; }
        requestClose();
      },
    });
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

  function syncPreviewControls() {
    $('#vb-parts').inert = preview;
    $('#vb-properties').inert = preview;
    for (const id of ['vb-name', 'vb-templates', 'vb-width', 'vb-height', 'vb-snap']) {
      $('#' + id).disabled = preview;
    }
    syncHistoryBtns();
    $('#vb-preview').textContent = preview ? 'Return to editing' : 'Preview';
    $('#vb-preview').setAttribute('aria-pressed', String(preview));
    $('#vb-preview').classList.toggle('active', preview);
  }

  let editView;
  function setPreview(on) {
    preview = !!on;
    syncPreviewControls();
    if (preview) status('Testing only. Return to editing to change the component.');
    else status('Editing your component. Preview values have been reset.');
    $('#vb-mode-label').textContent = preview ? 'Preview mode · Test interactions live' : 'Edit mode · Drag to select or move';
    syncToolbarSelectionState();
    if (preview) {
      if (selectionBoxEl) selectionBoxEl.style.display = 'none';
      if (marqueeBoxEl) marqueeBoxEl.style.display = 'none';
      editView = { zoom:canvasZoom, fit:fitActive, left:canvasWrap.scrollLeft, top:canvasWrap.scrollTop,
        inspector:$('#vb-properties').scrollTop };
      previewRuntime = createDeclarativeRuntime({ data: snapshotModel() });
      renderPreview();
    } else {
      previewRuntime = null;
      draw();
      if (editView.fit) fitZoom(); else applyZoom(editView.zoom);
      canvasWrap.scrollTo(editView.left, editView.top);
      $('#vb-properties').scrollTop = editView.inspector;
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
    // Validation and clamping must leave the live draft intact on failure.
    const model = snapshotModel();
    const name = String($('#vb-name').value || '').trim();
    if (!name) throw new Error('Enter a component name.');
    model.name = name;
    if (!editingType) model.type = VBH.slugifyComponentType(name, existingTypes(), null);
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
      closeBuilder();
      // A previous library search can hide a new or renamed component.
      const search = document.getElementById('kds-components-search');
      if (search?.value && !document.querySelector(`[data-export-component="${CSS.escape(type)}"]`)) {
        search.value = '';
        window.KineticComponentManager.refresh();
      }
      const saved = document.querySelector(`[data-export-component="${CSS.escape(type)}"]`);
      if (saved?.offsetWidth) {
        saved.closest('div')?.scrollIntoView({block:'nearest'});
        saved.focus({ preventScroll:true });
      }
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
  $('#vb-close').addEventListener('click', requestClose);
  $('#vb-width').addEventListener('change', () => { pushUndo(); model.width = clampLocal($('#vb-width').value, 240, 1280); $('#vb-width').value = model.width; draw(); fitZoom(); });
  $('#vb-height').addEventListener('change', () => { pushUndo(); model.height = clampLocal($('#vb-height').value, 160, 720); $('#vb-height').value = model.height; draw(); fitZoom(); });
  let renaming = false;
  $('#vb-name').addEventListener('blur', () => { renaming = false; });
  $('#vb-name').addEventListener('input', () => {
    if (!renaming) pushUndo();
    renaming = true;
    model.name = $('#vb-name').value; if (!editingType) syncUniqueSlug(); });
  modal.addEventListener('click', event => { if (event.target === modal) requestClose(); });
  __lc.on(document, 'keydown', event => {
    if (activeDialog() !== modal) return;
    const k = event.key.toLowerCase();
    const tag = document.activeElement?.tagName;
    const inInput = !!(tag && /^(INPUT|TEXTAREA|SELECT)$/.test(tag));
    const mod = event.ctrlKey || event.metaKey;
    if (mod && (k === '=' || k === '+')) { event.preventDefault(); event.stopPropagation(); applyZoom(canvasZoom * 1.15); return; }
    if (mod && k === '-') { event.preventDefault(); event.stopPropagation(); applyZoom(canvasZoom / 1.15); return; }
    if (mod && k === '0') { event.preventDefault(); event.stopPropagation(); applyZoom(1); return; }
    if (inInput || preview) return;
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
  __lc.add(() => {
    closeBuilder();
    modal.remove();
    builderStyle.remove();
  });
  return Object.freeze({
    create: () => openBuilder(''),
    edit: type => openBuilder(String(type || '')),
    duplicate: type => duplicateComponent(String(type || '')),
    openFromModel: m => openBuilderWithModel({ ...cloneModelFast(m), version: 1 }, null),
  });
}
