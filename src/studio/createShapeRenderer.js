export function createShapeRenderer({ clamp, escHtml }) {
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
  return buildShapeSvgMarkup;
}
