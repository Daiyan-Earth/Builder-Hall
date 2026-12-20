import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  COMPONENT_EXPORT_COMPAT,
  analyzeComponentExport,
  buildExportFilename,
  extractMinimalComponentTheme,
  prepareExportedElement,
} from './componentExport.ts';
import { DECLARATIVE_SCHEMA_VERSION } from './declarativeComponents.ts';
import type { VisualPart } from './visualBuilder.ts';

function validDeclarativeRecord(type = 'visual-counter-card') {
  const elements: VisualPart[] = [
    {
      id: 'lbl_1',
      type: 'text',
      x: 32,
      y: 32,
      w: 240,
      h: 48,
      text: 'Count: {{count}}',
      color: '#121212',
      bg: '#FBF7F0',
      border: '#121212',
      colorRole: 'ink',
      bgRole: 'surface',
      borderRole: 'border',
      fontSize: 22,
      bold: true,
      align: 'left',
      radius: 8,
      borderWidth: 2,
      placeholder: '',
      min: 0,
      max: 100,
      value: '',
      bind: 'count',
      src: '',
      alt: '',
      hidden: false,
    },
    {
      id: 'btn_1',
      type: 'button',
      x: 32,
      y: 100,
      w: 160,
      h: 44,
      text: '+1',
      color: '#FFFFFF',
      bg: '#FF5500',
      border: '#121212',
      fontSize: 16,
      bold: true,
      align: 'center',
      radius: 8,
      borderWidth: 2,
      placeholder: '',
      min: 0,
      max: 100,
      value: '',
      bind: '',
      src: '',
      alt: '',
      hidden: false,
      actions: [{ type: 'increment', variable: 'count', amount: 1, condition: 'always' }],
    },
  ];
  return {
    type,
    name: 'Counter Card',
    version: 1,
    enabled: true,
    kind: 'declarative' as const,
    schemaVersion: DECLARATIVE_SCHEMA_VERSION,
    installedAt: '2026-01-01T00:00:00.000Z',
    visualModel: {
      name: 'Counter Card',
      type,
      width: 480,
      height: 240,
      title: 'Counter',
      subtitle: 'Local state demo',
      version: 1,
      variables: [{ name: 'count', value: 0 }],
      elements,
    },
  };
}

describe('standalone component export analyzer', () => {
  it('analyzes diff-slider with full preservation, default filename, and strict deck isolation', () => {
    const analysis = analyzeComponentExport({
      element: {
        id: 'el_diff',
        type: 'diff-slider',
        x: 64,
        y: 120,
        w: 640,
        h: 360,
        rot: 0,
        locked: true,
        selected: true,
        style: { bg: '#FBF7F0', color: '#121212', border: '#121212', borderWidth: 2, radius: 12, opacity: 1 },
        data: {
          mode: 'text',
          leftTitle: 'Before',
          leftBody: 'Legacy workflow',
          rightTitle: 'After',
          rightBody: 'Automated workflow',
          split: 50,
        },
      },
      deck: {
        title: 'Secret Quarterly Deck',
        mediaLibrary: [{ id: 'unused_asset', name: 'Secret.png', src: 'data:image/png;base64,AAAA' }],
        slides: [
          {
            id: 'slide_1',
            title: 'Confidential Slide',
            elements: [
              { id: 'sibling_el', type: 'text', data: { text: 'DO NOT EXPORT ME' } },
              { id: 'el_diff', type: 'diff-slider', data: {} },
            ],
          },
        ],
      },
      exportedAt: '2026-12-19T12:00:00.000Z',
    });

    assert.equal(analysis.filename, 'before-after-comparison.html');
    assert.equal(analysis.componentName, COMPONENT_EXPORT_COMPAT['diff-slider'].label);
    assert.equal(analysis.format, 'HTML');
    assert.equal(analysis.interactionStatus.code, 'full');
    assert.equal(analysis.assetStatus.code, 'none');
    assert.equal(analysis.externalDependencies.hasExternal, false);
    assert.equal(analysis.warnings.length, 0);

    // Editor-only flags stripped from exported element.
    assert.equal('locked' in analysis.payload.element, false);
    assert.equal('selected' in analysis.payload.element, false);

    // Strict isolation: payload contains zero sibling elements, slides, or mediaLibrary.
    const json = JSON.stringify(analysis.payload);
    assert.equal(json.includes('Secret Quarterly Deck'), false);
    assert.equal(json.includes('Confidential Slide'), false);
    assert.equal(json.includes('DO NOT EXPORT ME'), false);
    assert.equal(json.includes('unused_asset'), false);
    assert.equal('slides' in analysis.payload, false);
    assert.equal('mediaLibrary' in analysis.payload, false);
  });

  it('inlines only the single referenced mediaLibrary asset and warns when missing', () => {
    const mediaLibrary = [
      { id: 'asset_keep', name: 'Keep.png', src: 'data:image/png;base64,QUFBQQ==' },
      { id: 'asset_drop', name: 'Drop.png', src: 'data:image/png;base64,QkJCQg==' },
    ];
    const ok = analyzeComponentExport({
      element: {
        id: 'm1',
        type: 'media-block',
        w: 400,
        h: 300,
        data: { mediaType: 'image', libraryAssetId: 'asset_keep', alt: 'Demo image' },
      },
      deck: { mediaLibrary },
    });
    assert.equal(ok.assetStatus.code, 'embedded');
    assert.equal(ok.payload.element.data && (ok.payload.element.data as Record<string, unknown>).src, 'data:image/png;base64,QUFBQQ==');
    assert.equal('libraryAssetId' in (ok.payload.element.data as Record<string, unknown>), false);
    assert.equal(JSON.stringify(ok.payload).includes('asset_drop'), false);

    const missing = analyzeComponentExport({
      element: {
        id: 'm2',
        type: 'media-block',
        w: 400,
        h: 300,
        data: { mediaType: 'image', libraryAssetId: 'does_not_exist' },
      },
      deck: { mediaLibrary },
    });
    assert.equal(missing.assetStatus.code, 'missing');
    assert.ok(missing.warnings.some(w => w.code === 'missing-media-asset'));
  });

  it('flags external images and YouTube/Vimeo embeds honestly', () => {
    const extImg = analyzeComponentExport({
      element: {
        id: 'd1',
        type: 'diff-slider',
        w: 600,
        h: 360,
        data: {
          mode: 'image',
          leftImage: 'https://example.com/before.png',
          rightImage: 'data:image/png;base64,AAAA',
        },
      },
    });
    assert.equal(extImg.assetStatus.code, 'mixed');
    assert.equal(extImg.externalDependencies.hasExternal, true);
    assert.ok(extImg.externalDependencies.items.includes('https://example.com/before.png'));
    assert.ok(extImg.warnings.some(w => w.code === 'external-media'));

    const yt = analyzeComponentExport({
      element: {
        id: 'm_yt',
        type: 'media-block',
        w: 560,
        h: 315,
        data: { mediaType: 'embed', embedUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' },
      },
    });
    assert.equal(yt.externalDependencies.hasExternal, true);
    assert.ok(yt.externalDependencies.items.includes('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ'));
    assert.ok(yt.warnings.some(w => w.code === 'external-embed'));
  });

  it('falls back safely for index-grid with title-only snapshotSlides', () => {
    const analysis = analyzeComponentExport({
      element: { id: 'idx1', type: 'index-grid', w: 720, h: 400, data: {} },
      deck: {
        slides: [
          { id: 's1', title: 'Intro', elements: [{ id: 'secret', type: 'text', data: { text: 'Private body' } }] },
          { id: 's2', title: 'Summary', elements: [] },
        ],
      },
    });
    assert.equal(analysis.interactionStatus.code, 'fallback');
    assert.ok(analysis.warnings.some(w => w.code === 'deck-index-snapshot'));
    assert.deepEqual(analysis.payload.fallback.snapshotSlides, [
      { id: 's1', title: 'Intro' },
      { id: 's2', title: 'Summary' },
    ]);
    assert.equal(JSON.stringify(analysis.payload).includes('Private body'), false);
  });

  it('bakes anchored arrow endpoints locally and strips sibling element IDs', () => {
    const prep = prepareExportedElement(
      {
        id: 'arr1',
        type: 'arrow',
        x: 0,
        y: 0,
        w: 100,
        h: 40,
        rot: 15,
        data: { fromId: 'el_a', toId: 'el_b', curve: 'straight' },
      },
      { bakedArrowPts: { x1: 100, y1: 120, x2: 340, y2: 200 } },
    );
    assert.equal(prep.detachedArrow, true);
    const data = prep.element.data as Record<string, unknown>;
    assert.equal('fromId' in data, false);
    assert.equal('toId' in data, false);
    assert.deepEqual(data.pts, { x1: 100, y1: 120, x2: 340, y2: 200 });
    assert.equal(prep.element.rot, 0);

    const analysis = analyzeComponentExport({
      element: { id: 'arr1', type: 'arrow', x: 0, y: 0, w: 100, h: 40, data: { fromId: 'a', toId: 'b' } },
      bakedArrowPts: { x1: 10, y1: 20, x2: 210, y2: 120 },
    });
    assert.ok(analysis.warnings.some(w => w.code === 'detached-arrow'));
  });

  it('warns on cross-slide navigation, cross-element triggers, and external var writers', () => {
    const analysis = analyzeComponentExport({
      element: {
        id: 'calc1',
        type: 'slider-calc',
        w: 480,
        h: 220,
        data: { varName: 'rate', defaultValue: 15, formula: '{{rate}} * 2' },
        showIf: { name: 'unlocked', op: 'eq', value: true },
        actions: [
          { on: 'change', type: 'goto', slideId: 's5' },
          { on: 'change', type: 'show', target: 'other_el' },
        ],
      },
      currentVars: { rate: 25, unlocked: true, unrelated: 'ignore-me' },
      externalVarWriters: ['rate', 'unlocked'],
    });
    assert.deepEqual(analysis.payload.initialVars, { rate: 25, unlocked: true });
    assert.equal('unrelated' in analysis.payload.initialVars, false);
    assert.ok(analysis.warnings.some(w => w.code === 'cross-slide-nav'));
    assert.ok(analysis.warnings.some(w => w.code === 'cross-element-action'));
    assert.ok(analysis.warnings.some(w => w.code === 'external-var'));
    assert.ok(analysis.warnings.some(w => w.code === 'showif-external'));
    assert.equal(analysis.interactionStatus.code, 'partial');
  });

  it('validates declarative components and quarantines legacy JS or unknown types', () => {
    const good = analyzeComponentExport({
      element: { id: 'dc1', type: 'visual-counter-card', w: 480, h: 240, data: {} },
      declarativeRecord: validDeclarativeRecord('visual-counter-card'),
    });
    assert.equal(good.interactionStatus.code, 'full');
    assert.equal(good.payload.meta.category, 'declarative');
    assert.ok(good.payload.declarativeComponent);

    const invalidDecl = analyzeComponentExport({
      element: { id: 'dc2', type: 'visual-bad', w: 400, h: 200, data: {} },
      declarativeRecord: { type: 'visual-bad', name: 'Bad', source: 'alert(1)' },
    });
    assert.equal(invalidDecl.interactionStatus.code, 'fallback');
    assert.equal(invalidDecl.payload.declarativeComponent, null);
    assert.ok(invalidDecl.warnings.some(w => w.code === 'unknown-component'));

    const legacy = analyzeComponentExport({
      element: { id: 'lg1', type: 'visual-legacy', w: 400, h: 200, data: {} },
      isLegacyQuarantined: true,
    });
    assert.equal(legacy.interactionStatus.code, 'fallback');
    assert.ok(legacy.warnings.some(w => w.code === 'legacy-quarantined'));
  });

  it('strips deck-wide chrome from minimal theme and sanitizes filenames', () => {
    const theme = extractMinimalComponentTheme({
      cream: '#FBF7F0',
      black: '#121212',
      orange: '#FF5500',
      pattern: 'dots',
      layoutGrid: { kind: 'columns', columns: 12 },
      decorations: { enabled: true },
      canvas: { mode: 'gradient' },
      motion: { preset: 'snappy' },
    } as Record<string, unknown>);
    assert.equal(theme.pattern, 'solid');
    assert.equal('layoutGrid' in theme, false);
    assert.equal('decorations' in theme, false);
    assert.equal('canvas' in theme, false);
    assert.equal('motion' in theme, false);

    assert.equal(buildExportFilename({ type: 'diff-slider', data: {} }, 'Before / After'), 'before-after-comparison.html');
    assert.equal(
      buildExportFilename({ type: 'text', data: { text: '../../Evil: <Name>?*' } }, 'Text'),
      'evil-name.html',
    );
  });

  it('never leaks raw unescaped closing script tags via analyzer metadata', () => {
    const analysis = analyzeComponentExport({
      element: {
        id: 't1',
        type: 'text',
        w: 320,
        h: 80,
        data: { text: '</script><script>alert(1)</script>' },
      },
    });
    assert.equal(analysis.interactionStatus.code, 'full');
    assert.equal(analysis.payload.meta.category, 'basic');
    assert.ok(analysis.filename.endsWith('.html'));
  });
});
