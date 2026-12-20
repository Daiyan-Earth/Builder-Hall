export function createVisualRenderer({
  declarativeHelpers, safeImgSrc, sanitizeSafeColor, visualBuilderHelpers
}) {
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

  return { createDeclarativeRuntime, renderDeclarativeVisualBlock };
}
