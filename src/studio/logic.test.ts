import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { createLifecycle } from './lifecycle.ts';
import {
  evalSafeFormula,
  compileGraphExpr,
  graphNiceStep,
  graphFmt,
  netParseEdges,
  netModel,
  netShortestPath,
  highlightCodeLine,
} from './math.ts';
import {
  escHtml,
  sanitizeSafeHref,
  sanitizeSafeColor,
  sanitizeSafeFontSize,
  sanitizeRichHtml,
  safeImgSrc,
  toEmbedUrl,
  embedSandbox,
  hexToRgba,
} from './sanitize.ts';
import { edgePointForBox, computeConnectorPts, syncArrowBoxFromPts } from './geometry.ts';
import { normalizeCustomPattern, buildCustomPatternCss } from './patterns.ts';
import {
  STARTER_TEMPLATES,
  slugifyComponentType,
  interpolateTemplate,
  normalizeActions,
  resolveThemeRoleCss,
  resolveThemeRoleHex,
  computeSnapGuides,
  computeSelectionBounds,
  scalePartsProportionally,
  expandSelectionWithGroups,
  computeMarqueeHits,
  clonePartsWithRemap,
  convertSlideElementsToVisualModel,
} from './visualBuilder.ts';

describe('evalSafeFormula', () => {
  it('evaluates arithmetic, precedence, and val', () => {
    assert.equal(evalSafeFormula('val * 2 + 10', 5), 20);
    assert.equal(evalSafeFormula('round(val / 3)', 10), 3);
    assert.equal(evalSafeFormula('pow(2, 4) - sqrt(9)', 0), 13);
    assert.equal(evalSafeFormula('max(val, 10, min(20, 15))', 7), 15);
  });

  it('handles hyphenated variable names vs subtraction', () => {
    assert.equal(evalSafeFormula('base-rate * 2', 0, { 'base-rate': 12 }), 24);
    assert.equal(evalSafeFormula('base-rate - 4', 0, { base: 10, rate: 3 }), 3);
  });

  it('returns null on division by zero or invalid syntax', () => {
    assert.equal(evalSafeFormula('val / 0', 10), null);
    assert.equal(evalSafeFormula('alert(1)', 10), null);
    assert.equal(evalSafeFormula('2 + * 3', 10), null);
    assert.equal(evalSafeFormula('', 10), null);
  });
});

describe('compileGraphExpr', () => {
  it('handles implicit multiplication, trig, constants, and params', () => {
    const c1 = compileGraphExpr('y = 2x + 3(x + 1)');
    assert.equal(c1.err, '');
    assert.equal(c1.fn?.({ x: 2 }), 13);

    const c2 = compileGraphExpr('a * sin(pi * x) + |x - 1|');
    assert.equal(c2.err, '');
    assert.deepEqual(c2.ids, ['a']);
    assert.ok(Math.abs((c2.fn?.({ x: 0.5, a: 2 }) ?? 0) - 2.5) < 1e-9);
  });

  it('rejects unknown functions and malformed expressions', () => {
    const bad = compileGraphExpr('evilFn(x)');
    assert.equal(bad.fn, null);
    assert.ok(bad.err?.includes('Unknown function'));

    const unclosed = compileGraphExpr('|x + 1');
    assert.equal(unclosed.fn, null);
    assert.ok(unclosed.err?.includes('Missing "|"'));
  });

  it('supports nested absolute value bars and implicit multiplication around them', () => {
    const nested = compileGraphExpr('||x| - 1|');
    assert.equal(nested.err, '');
    assert.equal(nested.fn?.({ x: -3 }), 2);
    assert.equal(nested.fn?.({ x: 0 }), 1);

    const mulRight = compileGraphExpr('|x|2');
    assert.equal(mulRight.err, '');
    assert.equal(mulRight.fn?.({ x: -4 }), 8);

    const mulParen = compileGraphExpr('|x|(x + 1)');
    assert.equal(mulParen.err, '');
    assert.equal(mulParen.fn?.({ x: -3 }), -6);

    const mulLeft = compileGraphExpr('2|x|');
    assert.equal(mulLeft.err, '');
    assert.equal(mulLeft.fn?.({ x: -5 }), 10);

    const mulBars = compileGraphExpr('|x||x - 2|');
    assert.equal(mulBars.err, '');
    assert.equal(mulBars.fn?.({ x: -1 }), 3);
  });

  it('formats ticks nicely', () => {
    assert.equal(graphNiceStep(10, 5), 2);
    assert.equal(graphFmt(0.0000000001), '0');
    assert.equal(graphFmt(12.345), '12.3');
  });
});

describe('network graph helpers', () => {
  it('parses directed/weighted edges and computes shortest path', () => {
    const edges = netParseEdges('A -> B : 2\nB -> C : 3\nA -> C : 10\n');
    assert.equal(edges.length, 3);
    assert.equal(edges[0].dir, true);
    const model = netModel({ edges });
    const path = netShortestPath(model, 0, 2);
    assert.ok(path);
    assert.equal(path.cost, 5);
    assert.equal(path.hasNegativeWeights, false);
    assert.deepEqual(path.path, [0, 1, 2]);
  });

  it('flags negative edge weights in shortest-path results', () => {
    const edges = netParseEdges('A -> B : -2\nB -> C : 3');
    const model = netModel({ edges });
    const path = netShortestPath(model, 0, 2);
    assert.ok(path);
    assert.equal(path.hasNegativeWeights, true);
    assert.equal(path.cost, 3);
  });

  it('returns null when no path exists', () => {
    const edges = netParseEdges('A -> B : 1\nC -> D : 1');
    const model = netModel({ edges });
    assert.equal(netShortestPath(model, 0, 3), null);
  });
});

describe('sanitize helpers', () => {
  it('escapes HTML and blocks dangerous URLs/tags', () => {
    assert.equal(escHtml('<img onerror=1>'), '&lt;img onerror=1&gt;');
    assert.equal(sanitizeSafeHref('javascript:alert(1)'), '');
    assert.equal(sanitizeSafeHref('https://example.com/path'), 'https://example.com/path');
    assert.equal(sanitizeSafeColor('#FF5500'), '#FF5500');
    assert.equal(sanitizeSafeColor('url(evil)'), '');
    assert.equal(sanitizeSafeFontSize('18px'), '18px');
    assert.equal(sanitizeSafeFontSize('expression(1)'), '');
    assert.equal(hexToRgba('#FF5500', 50), 'rgba(255,85,0,0.50)');
  });

  it('sanitizes rich HTML while preserving safe inline formatting', () => {
    const cleaned = sanitizeRichHtml(
      '<b>Hi</b> <script>alert(1)</script><a href="javascript:alert(1)">bad</a><a href="https://example.com">ok</a><span style="color:#ff5500;font-size:20px" onclick="x()">styled</span>',
    );
    assert.ok(cleaned.includes('<b>Hi</b>'));
    assert.ok(!cleaned.includes('<script'));
    assert.ok(!cleaned.includes('javascript:'));
    assert.ok(!cleaned.includes('onclick'));
    assert.ok(cleaned.includes('href="https://example.com/"'));
    assert.ok(cleaned.includes('color:#ff5500;font-size:20px'));
  });

  it('validates image sources, embeds, and sandbox flags', () => {
    assert.equal(safeImgSrc('data:image/png;base64,abc'), 'data:image/png;base64,abc');
    assert.equal(safeImgSrc('data:image/svg+xml;utf8,<svg onload=alert(1)></svg>'), '');
    assert.equal(safeImgSrc('javascript:evil'), '');
    assert.equal(toEmbedUrl('https://youtu.be/dQw4w9WgXcQ'), 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
    const ytSandbox = embedSandbox('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
    assert.ok(ytSandbox.includes('allow-presentation'));
    assert.ok(!ytSandbox.includes('allow-same-origin'));
    assert.equal(embedSandbox('https://example.com/embed'), 'allow-scripts');
    assert.equal(highlightCodeLine('const x = 42;').includes('tok-kw'), true);
  });
});

describe('geometry helpers', () => {
  it('computes rotated box edge points and connector bounding boxes', () => {
    const rotated = edgePointForBox({ x: 0, y: 0, w: 100, h: 100, rot: 90 }, 'right');
    assert.ok(Math.abs(rotated.x - 50) < 1e-6);
    assert.ok(Math.abs(rotated.y - 100) < 1e-6);

    const arrow = { x: 0, y: 0, w: 0, h: 0, data: { fromId: 'a', toId: 'b', curve: 'straight' } };
    const slide = {
      elements: [
        { id: 'a', x: 100, y: 100, w: 100, h: 60 },
        { id: 'b', x: 350, y: 100, w: 100, h: 60 },
      ],
    };
    const pts = computeConnectorPts(arrow, slide);
    assert.ok(pts);
    assert.equal(arrow.x + pts.x1, 200);
    assert.equal(arrow.x + pts.x2, 350);

    const curved = { x: 0, y: 0, w: 0, h: 0, data: { pts: { x1: 0, y1: 0, x2: 100, y2: 0 }, curve: 'curved', bend: 40 } };
    syncArrowBoxFromPts(curved);
    assert.ok(curved.h >= 104);

    const curvedConn = { x: 0, y: 0, w: 0, h: 0, data: { fromId: 'a', toId: 'b', curve: 'curved', bend: 50 } };
    const cPts = computeConnectorPts(curvedConn, slide);
    assert.ok(cPts);
    assert.ok(curvedConn.h >= 124);
  });
});

describe('pattern helpers', () => {
  it('normalizes invalid custom pattern values and builds SVG/gradient CSS', () => {
    const norm = normalizeCustomPattern({ kind: 'nope', color: 'bad', opacity: 90, size: 2, weight: 99, angle: 999 });
    assert.equal(norm.kind, 'dots');
    assert.equal(norm.color, '#121212');
    assert.equal(norm.opacity, 50);
    assert.equal(norm.size, 12);
    assert.equal(norm.weight, 8);
    assert.equal(norm.angle, 180);

    const zeroed = normalizeCustomPattern({ kind: 'dots', opacity: 0, size: 0, weight: 0, angle: 0 });
    assert.equal(zeroed.opacity, 4);
    assert.equal(zeroed.size, 12);
    assert.equal(zeroed.weight, 1);
    assert.equal(zeroed.angle, 0);

    const stripes = buildCustomPatternCss({ kind: 'stripes', color: '#FF5500', opacity: 20, size: 24, weight: 2, angle: 45 });
    assert.ok(stripes.backgroundImage.includes('repeating-linear-gradient(45deg'));
    const hex = buildCustomPatternCss({ kind: 'hex', color: '#121212', opacity: 15, size: 40, weight: 1, angle: 0 });
    assert.ok(hex.backgroundImage.startsWith('url("data:image/svg+xml,'));
  });
});

describe('visualBuilder helpers', () => {
  it('generates unique component slugs without collisions', () => {
    assert.equal(slugifyComponentType('Score Counter!', []), 'visual-score-counter');
    assert.equal(slugifyComponentType('Score Counter', ['visual-score-counter']), 'visual-score-counter-2');
    assert.equal(slugifyComponentType('Score Counter', ['visual-score-counter', 'visual-score-counter-2']), 'visual-score-counter-3');
    assert.equal(slugifyComponentType('Score Counter', ['visual-score-counter'], 'visual-score-counter'), 'visual-score-counter');
  });

  it('interpolates {{var}} templates safely while preserving unknown tokens', () => {
    assert.equal(interpolateTemplate('Score: {{score}} / {{ goal }}', { score: 3, goal: 5 }), 'Score: 3 / 5');
    assert.equal(interpolateTemplate('Hi {{name}} ({{missing}})', { name: 'Ada' }), 'Hi Ada ({{missing}})');
    assert.equal(interpolateTemplate('Zero={{n}}', { n: 0 }), 'Zero=0');
  });

  it('migrates legacy single action into normalized actions array', () => {
    const migrated = normalizeActions({ action: { type: 'increment', variable: 'score', amount: 2 } });
    assert.equal(migrated.length, 1);
    assert.equal(migrated[0].type, 'increment');
    assert.equal(migrated[0].amount, 2);
    assert.equal(migrated[0].condition, 'always');
  });

  it('resolves semantic theme roles to CSS vars and hex values', () => {
    assert.equal(resolveThemeRoleCss('accent', '#000'), 'var(--theme-accent, var(--accent-orange))');
    assert.equal(resolveThemeRoleCss('', '#123456'), '#123456');
    assert.equal(resolveThemeRoleHex('surface', { cream: '#2A1463' }), '#2A1463');
  });

  it('snaps moving elements to canvas center and sibling edges', () => {
    const centered = computeSnapGuides({ x: 303, y: 152, w: 200, h: 100 }, [], 800, 400, 6);
    assert.equal(centered.x, 300);
    assert.equal(centered.y, 150);
    assert.equal(centered.guides.length, 2);

    const sibling = computeSnapGuides({ x: 104, y: 50, w: 100, h: 40 }, [{ x: 100, y: 200, w: 120, h: 60 }], 800, 400, 6);
    assert.equal(sibling.x, 100);
    assert.ok(sibling.guides.some(g => g.axis === 'x' && g.pos === 100));
  });

  it('converts selected slide elements into a padded theme-roled visual model', () => {
    const model = convertSlideElementsToVisualModel(
      [
        { id: 'a', type: 'rect', x: 100, y: 100, w: 200, h: 120, z: 1, style: { bg: '#FBF7F0', color: '#121212', border: '#121212', borderWidth: 2, radius: 12 }, data: { text: 'Hello' } },
        { id: 'b', type: 'text', x: 120, y: 110, w: 160, h: 40, z: 2, style: { color: '#FF5500', fontSize: 24, fontWeight: 700 }, data: { text: 'Title' } },
      ],
      'Slide Card',
      { cream: '#FBF7F0', black: '#121212', orange: '#FF5500', border: '#EAE3D5' },
    );
    assert.equal(model.elements.length, 2);
    assert.equal(model.elements[0].bgRole, 'surface');
    assert.equal(model.elements[1].colorRole, 'accent');
    assert.equal(model.elements[0].x, 24);
    assert.equal(model.elements[0].y, 24);
    assert.equal(STARTER_TEMPLATES.length, 5);
  });

  it('computes selection bounds and scales grouped parts proportionally including font size', () => {
    const origins = [
      { id: 'card', type: 'card', x: 100, y: 100, w: 200, h: 100, fontSize: 16 },
      { id: 'label', type: 'text', x: 120, y: 120, w: 160, h: 40, fontSize: 20 },
      { id: 'line', type: 'divider', x: 120, y: 180, w: 160, h: 4, fontSize: 12 },
    ];
    const bounds = computeSelectionBounds(origins);
    assert.deepEqual(bounds, { x: 100, y: 100, w: 200, h: 100 });
    assert.equal(computeSelectionBounds([]), null);

    const doubled = scalePartsProportionally(origins, bounds!, { x: 50, y: 50, w: 400, h: 200 });
    assert.deepEqual(doubled[0], { id: 'card', x: 50, y: 50, w: 400, h: 200, fontSize: 32 });
    assert.deepEqual(doubled[1], { id: 'label', x: 90, y: 90, w: 320, h: 80, fontSize: 40 });
    assert.equal(doubled[2].h, 8);

    const shrunk = scalePartsProportionally(origins, bounds!, { x: 100, y: 100, w: 20, h: 10 });
    assert.equal(shrunk[2].h, 2);
    assert.equal(shrunk[1].w, 16);
    assert.equal(shrunk[1].fontSize, 8);
  });

  it('expands selections with group members and computes marquee hits', () => {
    const parts = [
      { id: 'a', x: 10, y: 10, w: 50, h: 50, groupId: 'g1' },
      { id: 'b', x: 200, y: 200, w: 50, h: 50, groupId: 'g1' },
      { id: 'c', x: 300, y: 300, w: 50, h: 50 },
    ];
    assert.deepEqual(expandSelectionWithGroups(parts, ['a']), ['a', 'b']);
    assert.deepEqual(expandSelectionWithGroups(parts, ['c']), ['c']);

    // Reverse marquee drag touching only 'a' expands to include 'b' when expandGroups is true
    assert.deepEqual(computeMarqueeHits(parts, { x: 80, y: 80, w: -60, h: -60 }, true), ['a', 'b']);
    assert.deepEqual(computeMarqueeHits(parts, { x: 80, y: 80, w: -60, h: -60 }, false), ['a']);
    assert.deepEqual(computeMarqueeHits(parts, { x: 400, y: 400, w: 50, h: 50 }, true), []);
  });

  it('clones parts with remapped IDs, independent groupIds, action targets, and canvas clamping', () => {
    let seq = 0;
    const uidFn = (prefix = 'id') => `${prefix}_${++seq}`;
    const src = [
      {
        id: 'btn1', type: 'button' as const, x: 700, y: 380, w: 80, h: 40,
        text: 'Toggle', color: '', bg: '', border: '', fontSize: 14, bold: true,
        align: 'center' as const, radius: 6, borderWidth: 1, placeholder: '',
        min: 0, max: 100, value: '', bind: '', src: '', alt: '', hidden: false,
        groupId: 'grp-orig',
        actions: [{ type: 'toggle' as const, target: 'txt1' }, { type: 'show' as const, target: 'external' }],
      },
      {
        id: 'txt1', type: 'text' as const, x: 650, y: 340, w: 120, h: 30,
        text: 'Note', color: '', bg: '', border: '', fontSize: 14, bold: false,
        align: 'left' as const, radius: 0, borderWidth: 0, placeholder: '',
        min: 0, max: 100, value: '', bind: '', src: '', alt: '', hidden: true,
        groupId: 'grp-orig',
      },
    ];
    const cloned = clonePartsWithRemap(src, 40, 40, 800, 450, uidFn);
    assert.equal(cloned.length, 2);
    assert.notEqual(cloned[0].id, 'btn1');
    assert.notEqual(cloned[1].id, 'txt1');
    assert.ok(cloned[0].groupId && cloned[0].groupId !== 'grp-orig');
    assert.equal(cloned[0].groupId, cloned[1].groupId);
    assert.equal(cloned[0].actions?.[0].target, cloned[1].id);
    assert.equal(cloned[0].actions?.[1].target, 'external');
    // Offset (40, 40) clamped so bounding box right (780 -> 800 max = dx 20) and bottom (420 -> 450 max = dy 30)
    assert.equal(cloned[0].x, 720);
    assert.equal(cloned[0].y, 410);
  });

  it('loads all multi-part starter templates pre-grouped', () => {
    const multiPart = STARTER_TEMPLATES.filter(t => t.model.elements.length > 1);
    assert.equal(multiPart.length, 4);
    for (const tpl of multiPart) {
      const gids = new Set(tpl.model.elements.map(p => p.groupId).filter(Boolean));
      assert.equal(gids.size, 1, `Expected template "${tpl.id}" to share one groupId`);
      assert.ok(tpl.model.elements.every(p => !!p.groupId), `Expected all parts in "${tpl.id}" to have a groupId`);
    }
  });
});

describe('lifecycle & export template parity', () => {
  it('cleans up listeners, observers, timers, and custom disposers once', () => {
    const lc = createLifecycle();
    const target = new EventTarget();
    let clicks = 0;
    lc.on(target, 'click', () => { clicks++; });
    let disconnected = 0;
    lc.observe({ disconnect() { disconnected++; } });
    let customCalls = 0;
    lc.add(() => { customCalls++; });
    let fired = 0;
    lc.setTimeout(() => { fired++; }, 1000);
    lc.setInterval(() => { fired++; }, 1000);

    target.dispatchEvent(new Event('click'));
    assert.equal(clicks, 1);

    lc.dispose();
    lc.dispose();
    target.dispatchEvent(new Event('click'));
    assert.equal(clicks, 1);
    assert.equal(disconnected, 1);
    assert.equal(customCalls, 1);
    assert.equal(fired, 0);
    assert.equal(lc.disposed, true);
  });

  it('keeps standalone export template synced without dead __unused_ functions', () => {
    const tplPath = path.resolve(import.meta.dirname, '../../public/assets/aistudio/presentation-v59_9d3051d9.html');
    const html = fs.readFileSync(tplPath, 'utf8');
    [
      'viz-series',
      'addInspVizColor',
      'scalePartsProportionally',
      'computeMarqueeHits',
      'vb-group',
      'vb-zoom-fit',
      'hasNegativeWeights',
      'allow-presentation',
    ].forEach(tok => {
      assert.ok(html.includes(tok), `Export template missing synced token "${tok}"`);
    });
    assert.equal(html.includes('function __unused_'), false);
  });
});

