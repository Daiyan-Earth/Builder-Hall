import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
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
    assert.deepEqual(path.path, [0, 1, 2]);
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
    assert.equal(safeImgSrc('javascript:evil'), '');
    assert.equal(toEmbedUrl('https://youtu.be/dQw4w9WgXcQ'), 'https://www.youtube.com/embed/dQw4w9WgXcQ');
    assert.ok(embedSandbox('https://www.youtube.com/embed/abc').includes('allow-presentation'));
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
    assert.equal(resolveThemeRoleCss('accent', '#000'), 'var(--accent-orange)');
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
});

