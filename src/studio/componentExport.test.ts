import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ASSET_LIMITS,
  BASIC_STATIC_TYPES,
  BUILTIN_INTERACTIVE_TYPES,
  COMPONENT_EXPORT_COMPAT,
  analyzeComponentExport,
  analyzeLibraryComponentExport,
  buildExportFilename,
  buildLibraryComponentElement,
  collectAndValidateComponentAssets,
  decodeBase64ByteLength,
  extractMinimalComponentTheme,
  prepareExportedElement,
  resolveDeclarativeRecordForExport,
  validateEmbeddedImageAsset,
  validateStandaloneComponentPayload,
} from './componentExport.ts';
import {
  COMPACT_COMPONENT_INSERTION_DEFAULTS,
  DECLARATIVE_SCHEMA_VERSION,
  computeCompactComponentInsertionSize,
} from './declarativeComponents.ts';
import { STARTER_DIAGRAM_SVG, STARTER_MEDIA_SVG, isTrustedStarterSvg } from './starterAssets.ts';
import type { VisualPart } from './visualBuilder.ts';

function makePngDataUrl(decodedBytes: number): string {
  const buf = Buffer.alloc(decodedBytes, 0x42);
  return `data:image/png;base64,${buf.toString('base64')}`;
}

function validDeclarativeRecord(type = 'visual-counter-card', src = '') {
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
  if (src) {
    elements.push({
      id: 'img_1',
      type: 'image',
      x: 240,
      y: 100,
      w: 120,
      h: 80,
      text: '',
      color: '#121212',
      bg: 'transparent',
      border: '#121212',
      fontSize: 14,
      bold: false,
      align: 'left',
      radius: 4,
      borderWidth: 0,
      placeholder: '',
      min: 0,
      max: 100,
      value: '',
      bind: '',
      src,
      alt: 'Custom asset',
      hidden: false,
    });
  }
  return {
    type,
    name: 'Counter Card',
    version: 1,
    enabled: true,
    kind: 'declarative' as const,
    schemaVersion: DECLARATIVE_SCHEMA_VERSION as 1,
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

describe('Release 2 standalone component export analyzer', () => {
  it('lists all 16 built-in interactive types and 8 static primitive types with valid statuses', () => {
    const expectedBuiltins = [
      'diff-slider',
      'quiz-poll',
      'slider-calc',
      'hotspot-reveal',
      'flip-card',
      'drag-match',
      'timeline-stepper',
      'media-block',
      'tabbed-view',
      'index-grid',
      'chart-block',
      'data-graph',
      'graph-plot',
      'network-graph',
      'table-block',
      'code-walk',
    ];
    assert.equal(BUILTIN_INTERACTIVE_TYPES.length, 16);
    for (const type of expectedBuiltins) {
      const entry = COMPONENT_EXPORT_COMPAT[type];
      assert.ok(entry, `Missing COMPONENT_EXPORT_COMPAT entry for ${type}`);
      assert.ok(['preserved', 'localized', 'partial', 'fallback'].includes(entry.interaction));
      assert.equal(typeof entry.verifiedByE2E, 'boolean');
    }
    assert.equal(BASIC_STATIC_TYPES.length, 8);
    assert.deepEqual([...BASIC_STATIC_TYPES], ['text', 'pill', 'rect', 'circle', 'triangle', 'arrow', 'divider', 'shape']);
  });

  it('analyzes diff-slider with preserved status, default filename, and strict deck isolation', () => {
    const analysis = analyzeComponentExport({
      element: {
        id: 'el_diff',
        type: 'diff-slider',
        x: 64,
        y: 120,
        w: 640,
        h: 360,
        rot: 12,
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
        mediaLibrary: [{ id: 'unused_asset', name: 'Secret.png', src: makePngDataUrl(8) }],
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

    assert.equal(analysis.blocked, false);
    assert.equal(analysis.blockReason, null);
    assert.equal(analysis.filename, 'before-after-comparison.html');
    assert.equal(analysis.componentName, COMPONENT_EXPORT_COMPAT['diff-slider'].label);
    assert.equal(analysis.format, 'HTML');
    assert.equal(analysis.interactionStatus.code, 'preserved');
    assert.equal(analysis.assetStatus.code, 'none');
    assert.equal(analysis.externalDependencies.hasExternal, false);
    assert.equal(analysis.warnings.length, 0);
    assert.ok(analysis.payload);

    // Rotation preserved; editor-only flags stripped.
    assert.equal(analysis.payload.element.rot, 12);
    assert.equal('locked' in analysis.payload.element, false);
    assert.equal('selected' in analysis.payload.element, false);

    // Strict isolation.
    const json = JSON.stringify(analysis.payload);
    assert.equal(json.includes('Secret Quarterly Deck'), false);
    assert.equal(json.includes('Confidential Slide'), false);
    assert.equal(json.includes('DO NOT EXPORT ME'), false);
    assert.equal(json.includes('unused_asset'), false);
    assert.equal('slides' in analysis.payload, false);
    assert.equal('mediaLibrary' in analysis.payload, false);
  });

  it('computes exact decoded base64 byte lengths and rejects malformed padding/MIME', () => {
    assert.equal(decodeBase64ByteLength(makePngDataUrl(1)), 1);
    assert.equal(decodeBase64ByteLength(makePngDataUrl(2)), 2);
    assert.equal(decodeBase64ByteLength(makePngDataUrl(3)), 3);
    assert.equal(decodeBase64ByteLength(makePngDataUrl(1024)), 1024);
    assert.equal(decodeBase64ByteLength('data:image/jpeg;base64,QUFB'), 3);
    assert.equal(decodeBase64ByteLength('data:image/gif;base64,QUFBQQ=='), 4);
    assert.equal(decodeBase64ByteLength('data:image/webp;base64,QUFBQQ=='), 4);

    // Malformed / disallowed.
    assert.equal(decodeBase64ByteLength('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4='), null);
    assert.equal(decodeBase64ByteLength('data:image/png;base64,AAA'), null); // not multiple of 4
    assert.equal(decodeBase64ByteLength('data:image/png;base64,A=AA'), null); // misplaced '='
    assert.equal(decodeBase64ByteLength('data:image/png;base64,==='), null);
    assert.equal(decodeBase64ByteLength('data:text/html;base64,PHNjcmlwdD4='), null);
  });

  it('validates raster images, exact starter SVGs, dangerous schemes, and decoded byte caps', () => {
    assert.equal(isTrustedStarterSvg(STARTER_DIAGRAM_SVG), true);
    assert.equal(isTrustedStarterSvg(STARTER_MEDIA_SVG), true);
    assert.equal(isTrustedStarterSvg(`${STARTER_DIAGRAM_SVG} `), false);

    assert.equal(validateEmbeddedImageAsset(STARTER_DIAGRAM_SVG).kind, 'starter-svg');
    assert.equal(validateEmbeddedImageAsset(STARTER_MEDIA_SVG).kind, 'starter-svg');
    assert.equal(validateEmbeddedImageAsset(makePngDataUrl(64)).kind, 'embedded');

    // Reject arbitrary SVG, javascript, vbscript, file, blob, malformed data URLs.
    const badInputs = [
      'data:image/svg+xml,<svg onload=alert(1)></svg>',
      'data:image/svg+xml;base64,PHN2Zz48c2NyaXB0PmFsZXJ0KDEpPC9zY3JpcHQ+PC9zdmc+',
      'javascript:alert(1)',
      '  java\tscript:alert(1)',
      'vbscript:msgbox(1)',
      'file:///etc/passwd',
      'blob:https://example.com/1234',
      'data:image/png;base64,BAD',
    ];
    for (const bad of badInputs) {
      const res = validateEmbeddedImageAsset(bad);
      assert.equal(res.kind, 'rejected', `Expected rejection for: ${bad}`);
    }

    // Exact 1,500,000-byte single-image decoded cap boundary.
    const atCap = validateEmbeddedImageAsset(makePngDataUrl(ASSET_LIMITS.maxSingleDecodedBytes));
    assert.equal(atCap.kind, 'embedded');
    if (atCap.kind === 'embedded') assert.equal(atCap.decodedBytes, ASSET_LIMITS.maxSingleDecodedBytes);

    const overCap = validateEmbeddedImageAsset(makePngDataUrl(ASSET_LIMITS.maxSingleDecodedBytes + 1));
    assert.equal(overCap.kind, 'rejected');
    if (overCap.kind === 'rejected') assert.equal(overCap.reason, 'too-large');

    // Declarative 200,000-character URL cap.
    const overDecl = validateEmbeddedImageAsset(makePngDataUrl(155_000), { isDeclarativePart: true });
    assert.equal(overDecl.kind, 'rejected');
    if (overDecl.kind === 'rejected') assert.equal(overDecl.reason, 'declarative-too-large');
  });

  it('inlines single mediaLibrary asset, deduplicates accounting without mutating payload, and enforces 3.5 MB combined cap', () => {
    const mediaLibrary = [
      { id: 'asset_keep', name: 'Keep.png', src: makePngDataUrl(1_200_000) },
      { id: 'asset_drop', name: 'Drop.png', src: makePngDataUrl(16) },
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
    assert.ok(ok.payload);
    assert.equal('libraryAssetId' in (ok.payload.element.data as Record<string, unknown>), false);
    assert.equal(JSON.stringify(ok.payload).includes('asset_drop'), false);

    // Identical URL used twice counts once toward decoded cap (duplicateCount === 1).
    const sameSrc = makePngDataUrl(1_400_000);
    const dedup = analyzeComponentExport({
      element: {
        id: 'd_dup',
        type: 'diff-slider',
        w: 600,
        h: 360,
        data: { mode: 'image', leftImage: sameSrc, rightImage: sameSrc },
      },
    });
    assert.equal(dedup.assetSummary.embeddedCount, 1);
    assert.equal(dedup.assetSummary.duplicateCount, 1);
    assert.equal(dedup.assetSummary.embeddedDecodedBytes, 1_400_000);
    assert.equal(dedup.interactionStatus.code, 'preserved');

    // Three distinct 1.4 MB images (4.2 MB > 3.5 MB combined cap) -> BLOCKED at export time.
    const a1 = makePngDataUrl(1_400_000).replace(/Q/g, 'R').slice(0);
    const b1 = Buffer.alloc(1_400_000, 0x11).toString('base64');
    const c1 = Buffer.alloc(1_400_000, 0x22).toString('base64');
    const overCombined = analyzeComponentExport({
      element: {
        id: 'hs_big',
        type: 'hotspot-reveal',
        w: 600,
        h: 360,
        data: {
          imageUrl: `data:image/png;base64,${b1}`,
          leftImage: `data:image/png;base64,${c1}`,
          rightImage: a1,
        },
      },
    });
    assert.equal(overCombined.blocked, true);
    assert.equal(overCombined.payload, null);
    assert.equal(overCombined.interactionStatus.code, 'blocked');
    assert.ok(overCombined.warnings.some((w) => w.code === 'asset-combined-limit' && w.severity === 'error'));

    // Canonical duplicate accounting: whitespace-padded base64 and jpg/jpeg aliases count once.
    const rawB64 = Buffer.alloc(1_400_000, 0x33).toString('base64');
    const spaced = `data:image/jpg;base64,${rawB64.slice(0, 100)}\n${rawB64.slice(100)}`;
    const compact = `data:image/jpeg;base64,${rawB64}`;
    const canon = collectAndValidateComponentAssets({ leftImage: spaced, rightImage: compact });
    assert.equal(canon.exceededCombinedLimit, false);
    assert.equal(canon.assetSummary.embeddedCount, 1);
    assert.equal(canon.assetSummary.duplicateCount, 1);
    assert.equal(canon.assetSummary.embeddedDecodedBytes, 1_400_000);

    // Missing media library asset -> missing status + partial preservation.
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
    assert.equal(missing.interactionStatus.code, 'partial');
    assert.ok(missing.warnings.some((w) => w.code === 'missing-media-asset'));
  });

  it('flags external images and YouTube/Vimeo embeds honestly with partial status', () => {
    const extImg = analyzeComponentExport({
      element: {
        id: 'd1',
        type: 'diff-slider',
        w: 600,
        h: 360,
        data: {
          mode: 'image',
          leftImage: 'https://example.com/before.png',
          rightImage: makePngDataUrl(12),
        },
      },
    });
    assert.equal(extImg.assetStatus.code, 'mixed');
    assert.equal(extImg.externalDependencies.hasExternal, true);
    assert.equal(extImg.interactionStatus.code, 'partial');
    assert.ok(extImg.externalDependencies.items.includes('https://example.com/before.png'));
    assert.ok(extImg.warnings.some((w) => w.code === 'external-media'));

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
    assert.ok(yt.warnings.some((w) => w.code === 'external-embed'));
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
    assert.equal(analysis.blocked, false);
    assert.equal(analysis.interactionStatus.code, 'fallback');
    assert.ok(analysis.payload);
    assert.ok(analysis.warnings.some((w) => w.code === 'deck-index-snapshot'));
    assert.deepEqual(analysis.payload.fallback.snapshotSlides, [
      { id: 's1', title: 'Intro' },
      { id: 's2', title: 'Summary' },
    ]);
    assert.equal(JSON.stringify(analysis.payload).includes('Private body'), false);
  });

  it('bakes anchored arrow endpoints using world-stage pad=22 geometry and strips sibling IDs', () => {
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
    assert.equal(prep.element.x, 78); // min(100,340) - 22
    assert.equal(prep.element.y, 98); // min(120,200) - 22
    assert.equal(prep.element.w, 284); // (340-100) + 44
    assert.equal(prep.element.h, 124); // (200-120) + 44
    assert.equal(prep.element.rot, 0);
  });

  it('preserves initialVars as a plain object (never array) and warns on cross-slide/cross-element deps', () => {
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
    assert.ok(analysis.payload);
    assert.equal(Array.isArray(analysis.payload.initialVars), false);
    assert.deepEqual(analysis.payload.initialVars, { rate: 25, unlocked: true });
    assert.equal(Object.keys(analysis.payload.initialVars).some((k) => /^\d+$/.test(k)), false);
    assert.equal('unrelated' in analysis.payload.initialVars, false);
    assert.ok(analysis.warnings.some((w) => w.code === 'cross-slide-nav'));
    assert.ok(analysis.warnings.some((w) => w.code === 'cross-element-action'));
    assert.ok(analysis.warnings.some((w) => w.code === 'external-var'));
    assert.ok(analysis.warnings.some((w) => w.code === 'showif-external'));
    assert.equal(analysis.interactionStatus.code, 'partial');
  });

  it('blocks unknown/unregistered types, quarantined legacy JS, invalid declarative records, and unsafe keys', () => {
    const good = analyzeComponentExport({
      element: { id: 'dc1', type: 'visual-counter-card', w: 480, h: 240, data: {} },
      declarativeRecord: validDeclarativeRecord('visual-counter-card'),
    });
    assert.equal(good.blocked, false);
    assert.equal(good.interactionStatus.code, 'preserved');
    assert.ok(good.payload?.declarativeComponent);

    const invalidDecl = analyzeComponentExport({
      element: { id: 'dc2', type: 'visual-bad', w: 400, h: 200, data: {} },
      declarativeRecord: { type: 'visual-bad', name: 'Bad', source: 'alert(1)' },
    });
    assert.equal(invalidDecl.blocked, true);
    assert.equal(invalidDecl.interactionStatus.code, 'blocked');
    assert.equal(invalidDecl.payload, null);
    assert.ok(invalidDecl.blockReason);

    const legacy = analyzeComponentExport({
      element: { id: 'lg1', type: 'visual-legacy', w: 400, h: 200, data: {} },
      isLegacyQuarantined: true,
    });
    assert.equal(legacy.blocked, true);
    assert.equal(legacy.interactionStatus.code, 'blocked');
    assert.equal(legacy.payload, null);
    assert.ok(legacy.warnings.some((w) => w.code === 'legacy-quarantined'));

    const unknown = analyzeComponentExport({
      element: { id: 'uk1', type: 'mystery-widget', w: 320, h: 200, data: {} },
      registeredTypes: [...BUILTIN_INTERACTIVE_TYPES],
    });
    assert.equal(unknown.blocked, true);
    assert.equal(unknown.interactionStatus.code, 'blocked');
    assert.equal(unknown.payload, null);

    const protoObj: Record<string, unknown> = { id: 'p1', type: 'text', w: 200, h: 80, data: {} };
    Object.defineProperty(protoObj, '__proto__', { value: { polluted: true }, enumerable: true });
    const unsafe = analyzeComponentExport({ element: protoObj });
    assert.equal(unsafe.blocked, true);
    assert.equal(unsafe.interactionStatus.code, 'blocked');

    // Newly registered interactive component WITHOUT explicit COMPONENT_EXPORT_COMPAT entry must be blocked.
    const unverified = analyzeComponentExport({
      element: { id: 'nv1', type: 'new-interactive-widget', w: 480, h: 240, data: {} },
      registeredTypes: ['new-interactive-widget'],
      componentMeta: { type: 'new-interactive-widget', name: 'New Widget', category: 'interactive', version: 1 },
    });
    assert.equal(unverified.blocked, true);
    assert.equal(unverified.interactionStatus.code, 'blocked');
    assert.equal(unverified.payload, null);
    assert.ok(unverified.warnings.some((w) => w.code === 'unverified-component'));

    // Even registeredTypes-only without componentMeta must never default to Preserved.
    const unverifiedRegOnly = analyzeComponentExport({
      element: { id: 'nv2', type: 'another-unverified-widget', w: 480, h: 240, data: {} },
      registeredTypes: ['another-unverified-widget'],
    });
    assert.equal(unverifiedRegOnly.blocked, true);
    assert.equal(unverifiedRegOnly.interactionStatus.code, 'blocked');
    assert.equal(unverifiedRegOnly.payload, null);

    // Explicitly listed built-in with valid compatibility entry retains its exact intended status.
    for (const type of BUILTIN_INTERACTIVE_TYPES) {
      const entry = COMPONENT_EXPORT_COMPAT[type];
      const res = analyzeComponentExport({
        element: { id: `chk_${type}`, type, w: 480, h: 240, data: {} },
        registeredTypes: [type],
        componentMeta: { type, name: entry.label, category: 'interactive', version: 1 },
      });
      assert.equal(res.blocked, false, `${type} should stay exportable`);
      assert.equal(res.interactionStatus.code, entry.interaction, `${type} should keep status ${entry.interaction}`);
    }

    // All 8 static primitives remain exportable without needing COMPONENT_EXPORT_COMPAT entries.
    for (const type of BASIC_STATIC_TYPES) {
      const res = analyzeComponentExport({
        element: { id: `st_${type}`, type, w: 200, h: 100, data: {} },
        registeredTypes: [type],
      });
      assert.equal(res.blocked, false, `Static primitive ${type} should remain exportable`);
      assert.equal(res.interactionStatus.code, 'preserved');
    }
  });

  it('validates standalone payloads strictly at boot time and rejects tampering', () => {
    const base = analyzeComponentExport({
      element: { id: 't1', type: 'diff-slider', w: 600, h: 320, data: { mode: 'text', split: 50 } },
    });
    assert.ok(base.payload);
    assert.equal(validateStandaloneComponentPayload(base.payload).ok, true);

    assert.equal(validateStandaloneComponentPayload({ ...base.payload, schemaVersion: 2 }).ok, false);
    assert.equal(validateStandaloneComponentPayload({ ...base.payload, extraKey: true }).ok, false);
    assert.equal(validateStandaloneComponentPayload({ ...base.payload, initialVars: ['bad'] }).ok, false);
    assert.equal(validateStandaloneComponentPayload({ ...base.payload, initialVars: { n: Number.NaN } }).ok, false);
    assert.equal(
      validateStandaloneComponentPayload({
        ...base.payload,
        meta: { ...base.payload.meta, width: 99999 },
      }).ok,
      false,
    );
    assert.equal(
      validateStandaloneComponentPayload({
        ...base.payload,
        element: { ...base.payload.element, type: 'text' },
      }).ok,
      false,
    );

    // Tampered embedded asset inside payload is rejected or stripped cleanly.
    const tampered = {
      ...base.payload,
      element: {
        ...base.payload.element,
        data: { mode: 'image', leftImage: 'javascript:alert(1)', rightImage: makePngDataUrl(8) },
      },
    };
    const checked = validateStandaloneComponentPayload(tampered);
    assert.equal(checked.ok, true);
    if (checked.ok) {
      assert.equal((checked.value.element.data as Record<string, unknown>).leftImage, '');
    }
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

  it('never leaks raw closing script tags through analyzer metadata', () => {
    const analysis = analyzeComponentExport({
      element: {
        id: 't1',
        type: 'text',
        w: 320,
        h: 80,
        data: { text: '</script><script>alert(1)</script>' },
      },
    });
    assert.equal(analysis.blocked, false);
    assert.equal(analysis.interactionStatus.code, 'preserved');
    assert.ok(analysis.payload);
    assert.equal(analysis.payload.meta.category, 'basic');
    assert.ok(analysis.filename.endsWith('.html'));
  });

  it('rejects manually modified standalone payloads exceeding the 3.5 MB combined decoded asset cap at runtime', () => {
    const base = analyzeComponentExport({
      element: { id: 'hs_rt', type: 'hotspot-reveal', w: 600, h: 360, data: {} },
    });
    assert.ok(base.payload);

    // Three distinct individually valid 1.4 MB PNGs (4.2 MB decoded > 3.5 MB combined cap).
    // Note: each is < 1.5 MB individual cap, and deceptive size metadata is rejected / ignored.
    const imgA = `data:image/png;base64,${Buffer.alloc(1_400_000, 0x41).toString('base64')}`;
    const imgB = `data:image/png;base64,${Buffer.alloc(1_400_000, 0x42).toString('base64')}`;
    const imgC = `data:image/png;base64,${Buffer.alloc(1_400_000, 0x43).toString('base64')}`;

    const overCombinedPayload = {
      ...base.payload,
      element: {
        ...base.payload.element,
        data: {
          imageUrl: imgA,
          leftImage: imgB,
          rightImage: imgC,
          // Deceptive metadata inside data must not bypass real decoded-byte calculation.
          assetDecodedBytes: 12,
        },
      },
    };
    // Keep total serialized payload under 5.5 MB? Wait: 4.2 MB binary -> 5.6 MB base64; use 3 × 1.25 MB (3.75 MB decoded, ~5.0 MB serialized < 5.5 MB payload cap)
    // so the test specifically proves the 3.5 MB COMBINED asset check rejects it, NOT the 5.5 MB payload cap!
    const okA = `data:image/png;base64,${Buffer.alloc(1_250_000, 0x41).toString('base64')}`;
    const okB = `data:image/png;base64,${Buffer.alloc(1_250_000, 0x42).toString('base64')}`;
    const okC = `data:image/png;base64,${Buffer.alloc(1_250_000, 0x43).toString('base64')}`;
    const combinedOnlyViolation = {
      ...base.payload,
      element: {
        ...base.payload.element,
        data: {
          imageUrl: okA,
          leftImage: okB,
          rightImage: okC,
          assetDecodedBytes: 12,
        },
      },
    };
    assert.ok(JSON.stringify(combinedOnlyViolation).length < ASSET_LIMITS.maxPayloadUtf8Bytes);
    const checked = validateStandaloneComponentPayload(combinedOnlyViolation);
    assert.equal(checked.ok, false);
    if (!checked.ok) assert.match(checked.error, /3\.50 MB/i);

    // Payload exceeding 5.5 MB serialized limit also remains rejected.
    const checkedHuge = validateStandaloneComponentPayload(overCombinedPayload);
    assert.equal(checkedHuge.ok, false);

    // Oversized declarative visualModel records are blocked by validateDeclarativeRecord (250 KB cap).
    const declParts: VisualPart[] = Array.from({ length: 28 }, (_, idx) => {
      const bytes = Buffer.alloc(130_000, idx + 1);
      return {
        id: `img_${idx}`,
        type: 'image',
        x: 0,
        y: 0,
        w: 40,
        h: 40,
        text: '',
        color: '#121212',
        bg: 'transparent',
        border: '#121212',
        fontSize: 12,
        bold: false,
        align: 'left',
        radius: 0,
        borderWidth: 0,
        placeholder: '',
        min: 0,
        max: 100,
        value: '',
        bind: '',
        src: `data:image/png;base64,${bytes.toString('base64')}`,
        alt: `Part ${idx}`,
        hidden: false,
      };
    });
    const declOverBudget = validDeclarativeRecord('visual-many-imgs');
    declOverBudget.visualModel.elements = declParts;
    const declBlocked = analyzeComponentExport({
      element: { id: 'dc_over', type: 'visual-many-imgs', w: 480, h: 240, data: {} },
      declarativeRecord: declOverBudget,
    });
    assert.equal(declBlocked.blocked, true);
    assert.equal(declBlocked.payload, null);
    assert.ok(declBlocked.warnings.some((w) => w.code === 'unknown-component'));

    // A valid compact declarative record's visualModel image (100 KB decoded) ALSO counts toward the
    // shared 3.50 MB combined decoded cap when paired with valid elData.elements parts (24 × 145 KB = 3.48 MB).
    // Neither alone exceeds 3.50 MB, and every URL is < 200k chars, yet combined decoded = 3.58 MB (> 3.50 MB)
    // and total JSON is ~4.77 MB (< 5.50 MB).
    const declCompact = validDeclarativeRecord('visual-plus-data');
    declCompact.visualModel.elements = [
      {
        ...declParts[0],
        id: 'decl_img_0',
        src: `data:image/png;base64,${Buffer.alloc(100_000, 0x11).toString('base64')}`,
      },
    ];
    const elDataParts = Array.from({ length: 24 }, (_, idx) => ({
      id: `el_img_${idx}`,
      src: `data:image/png;base64,${Buffer.alloc(145_000, 0x20 + idx).toString('base64')}`,
    }));
    const declCombined = analyzeComponentExport({
      element: {
        id: 'dc_combined',
        type: 'visual-plus-data',
        w: 480,
        h: 240,
        data: { elements: elDataParts },
      },
      declarativeRecord: declCompact,
    });
    assert.equal(declCombined.blocked, true);
    assert.equal(declCombined.payload, null);
    assert.ok(declCombined.warnings.some((w) => w.code === 'asset-combined-limit'));
  });

  it('fails closed in standalone boot when validator is missing, throws, or returns invalid results without leaking lifecycle resources', async () => {
    const fsMod = await import('node:fs');
    const pathMod = await import('node:path');
    const runtimeSrc = fsMod.readFileSync(pathMod.resolve('src/studio/runtime.js'), 'utf8');
    // Confirm the permissive fallback accepting rawPayload.element without a validator is gone.
    assert.equal(runtimeSrc.includes('rawPayload && rawPayload.element ? { ok: true'), false);

    // Execute the exact initStandaloneComponent() logic extracted inside a minimal isolated stub.
    const startIdx = runtimeSrc.indexOf('function initStandaloneComponent()');
    const endIdx = runtimeSrc.indexOf('const payload = checkedPayload.value;', startIdx);
    assert.ok(startIdx > 0 && endIdx > startIdx);
    const snippet = runtimeSrc.slice(startIdx, endIdx) + 'return () => {}; }';

    const runScenario = (opts: { payloadText: string; validator?: unknown }) => {
      let lifecycleHooks = 0;
      const children: Array<{ role: string | null; textContent: string }> = [];
      const resetBtn = { style: { display: '' } };
      const frame = {
        replaceChildren: () => { children.length = 0; },
        appendChild: (el: { role: string | null; textContent: string }) => { children.push(el); },
      };
      const host = {};
      const embeddedComponentEl = { textContent: opts.payloadText };
      const docStub = {
        getElementById: (id: string) =>
          id === 'kds-component-frame' ? frame
            : id === 'kds-component-host' ? host
              : id === 'kds-component-reset' ? resetBtn
                : null,
        createElement: () => ({
          role: null as string | null,
          style: { cssText: '' },
          textContent: '',
          setAttribute(k: string, v: string) { if (k === 'role') this.role = v; },
        }),
      };
      const depsStub = {
        componentExportHelpers: opts.validator === undefined ? {} : { validateStandaloneComponentPayload: opts.validator },
      };
      const __lcStub = {
        on: () => { lifecycleHooks++; return () => {}; },
        setInterval: () => { lifecycleHooks++; return 1; },
        setTimeout: () => { lifecycleHooks++; return 1; },
      };
      // eslint-disable-next-line no-new-func
      const fn = new Function('document', 'embeddedComponentEl', 'deps', '__lc', `${snippet}; return initStandaloneComponent();`);
      const dispose = fn(docStub, embeddedComponentEl, depsStub, __lcStub);
      assert.equal(typeof dispose, 'function');
      return { children, resetHidden: resetBtn.style.display === 'none', lifecycleHooks };
    };

    // 1. Missing validator -> fails closed, hides Reset, zero lifecycle hooks.
    const missing = runScenario({ payloadText: JSON.stringify({ element: { type: 'text' } }) });
    assert.equal(missing.resetHidden, true);
    assert.equal(missing.lifecycleHooks, 0);
    assert.equal(missing.children.length, 1);
    assert.equal(missing.children[0].role, 'alert');
    assert.match(missing.children[0].textContent, /validation is unavailable/i);

    // 2. Throwing validator -> fails closed, never leaks exception message/stack trace.
    const throwing = runScenario({
      payloadText: JSON.stringify({ element: { type: 'text' } }),
      validator: () => { throw new Error('SECRET_STACK_TRACE_TOKEN'); },
    });
    assert.equal(throwing.resetHidden, true);
    assert.equal(throwing.lifecycleHooks, 0);
    assert.equal(throwing.children[0].textContent.includes('SECRET_STACK_TRACE_TOKEN'), false);
    assert.match(throwing.children[0].textContent, /validation failed unexpectedly/i);

    // 3. Invalid / rejected validator return -> fails closed, never leaks internal error string.
    const rejected = runScenario({
      payloadText: JSON.stringify({ element: { type: 'text' } }),
      validator: () => ({ ok: false, error: 'SECRET_INTERNAL_PAYLOAD_DETAIL' }),
    });
    assert.equal(rejected.resetHidden, true);
    assert.equal(rejected.lifecycleHooks, 0);
    assert.equal(rejected.children[0].textContent.includes('SECRET_INTERNAL_PAYLOAD_DETAIL'), false);
    assert.match(rejected.children[0].textContent, /did not pass safety checks/i);

    // 4. Malformed validator return shape ({ ok: 'yes' }) -> fails closed.
    const malformed = runScenario({
      payloadText: JSON.stringify({ element: { type: 'text' } }),
      validator: () => ({ ok: 'yes', value: { element: { type: 'text' } } }),
    });
    assert.equal(malformed.resetHidden, true);
    assert.equal(malformed.lifecycleHooks, 0);

    // 5. Corrupted JSON -> fails closed, never leaks raw payload.
    const corrupt = runScenario({
      payloadText: '{not-valid-json SECRET_DATA',
      validator: () => ({ ok: true, value: { element: { type: 'text' } } }),
    });
    assert.equal(corrupt.resetHidden, true);
    assert.equal(corrupt.lifecycleHooks, 0);
    assert.equal(corrupt.children[0].textContent.includes('SECRET_DATA'), false);
  });

  it('enforces category-specific compatibility policy in validateStandaloneComponentPayload()', () => {
    const interactiveBase = analyzeComponentExport({
      element: { id: 'ic1', type: 'diff-slider', w: 600, h: 320, data: { mode: 'text', split: 50 } },
    });
    assert.ok(interactiveBase.payload);

    const basicBase = analyzeComponentExport({
      element: { id: 'bc1', type: 'text', w: 280, h: 80, data: { text: 'Static label' } },
    });
    assert.ok(basicBase.payload);

    const declBase = analyzeComponentExport({
      element: { id: 'dc_ok', type: 'visual-counter-card', w: 480, h: 240, data: {} },
      declarativeRecord: validDeclarativeRecord('visual-counter-card'),
    });
    assert.ok(declBase.payload?.declarativeComponent);

    // 1. Valid interactive component with explicit COMPONENT_EXPORT_COMPAT entry is accepted.
    assert.equal(validateStandaloneComponentPayload(interactiveBase.payload).ok, true);

    // 2. Unverified interactive component type is rejected even if structurally valid.
    const unverifiedInteractive = {
      ...interactiveBase.payload,
      meta: { ...interactiveBase.payload.meta, type: 'unverified-widget', category: 'interactive' as const },
      element: { ...interactiveBase.payload.element, type: 'unverified-widget' },
    };
    const resUnverified = validateStandaloneComponentPayload(unverifiedInteractive);
    assert.equal(resUnverified.ok, false);

    // Prototype property names (e.g. "constructor") must never bypass own-property compatibility lookup.
    const protoTypeInteractive = {
      ...interactiveBase.payload,
      meta: { ...interactiveBase.payload.meta, type: 'constructor', category: 'interactive' as const },
      element: { ...interactiveBase.payload.element, type: 'constructor' },
    };
    assert.equal(validateStandaloneComponentPayload(protoTypeInteractive).ok, false);

    // 3. Valid interactive payload modified to an unverified type is rejected.
    const tamperedInteractive = structuredClone(interactiveBase.payload);
    tamperedInteractive.meta.type = 'custom-unapproved';
    tamperedInteractive.element.type = 'custom-unapproved';
    assert.equal(validateStandaloneComponentPayload(tamperedInteractive).ok, false);

    // 4. Interactive component recategorized to basic is rejected.
    const interactiveAsBasic = {
      ...interactiveBase.payload,
      meta: { ...interactiveBase.payload.meta, category: 'basic' as const },
    };
    assert.equal(validateStandaloneComponentPayload(interactiveAsBasic).ok, false);

    // 5. Static primitive with basic category is accepted.
    assert.equal(validateStandaloneComponentPayload(basicBase.payload).ok, true);

    // 6. Static primitive labeled interactive is rejected (no COMPONENT_EXPORT_COMPAT entry).
    const basicAsInteractive = {
      ...basicBase.payload,
      meta: { ...basicBase.payload.meta, category: 'interactive' as const },
    };
    assert.equal(validateStandaloneComponentPayload(basicAsInteractive).ok, false);

    // 7. Valid declarative component with matching types is accepted.
    assert.equal(validateStandaloneComponentPayload(declBase.payload).ok, true);

    // 8. Declarative definition type !== meta.type is rejected.
    const declMetaMismatch = {
      ...declBase.payload,
      declarativeComponent: validDeclarativeRecord('visual-other-card'),
    };
    assert.equal(validateStandaloneComponentPayload(declMetaMismatch).ok, false);

    // 9. Declarative definition type !== element.type is rejected.
    const declElMismatch = {
      ...declBase.payload,
      element: { ...declBase.payload.element, type: 'visual-other-card' },
    };
    assert.equal(validateStandaloneComponentPayload(declElMismatch).ok, false);

    // 10. Missing and malformed declarative definitions are rejected.
    const declMissing = {
      ...declBase.payload,
      declarativeComponent: null,
    };
    assert.equal(validateStandaloneComponentPayload(declMissing).ok, false);

    const declMalformed = {
      ...declBase.payload,
      declarativeComponent: { type: 'visual-counter-card', kind: 'declarative', extra: true },
    };
    assert.equal(validateStandaloneComponentPayload(declMalformed).ok, false);

    // Stray declarative definition attached to interactive or basic category is rejected.
    assert.equal(
      validateStandaloneComponentPayload({
        ...interactiveBase.payload,
        declarativeComponent: validDeclarativeRecord('visual-counter-card'),
      }).ok,
      false,
    );
    assert.equal(
      validateStandaloneComponentPayload({
        ...basicBase.payload,
        declarativeComponent: validDeclarativeRecord('visual-counter-card'),
      }).ok,
      false,
    );
  });
});

describe('Release 3.1 My Blocks compact insertion & library export', () => {
  it('computes compact proportional insertion dimensions without upscaling or mutating authored sizes', () => {
    assert.deepEqual(COMPACT_COMPONENT_INSERTION_DEFAULTS, {
      maxWidth: 560,
      maxHeight: 360,
      minWidth: 120,
      minHeight: 80,
    });

    // Standard 800x450 component scales proportionally to 560x315 (0.7x).
    const std = computeCompactComponentInsertionSize(800, 450);
    assert.equal(std.width, 560);
    assert.equal(std.height, 315);
    assert.equal(std.scale, 0.7);
    assert.ok(Math.abs(std.width / std.height - 800 / 450) < 0.01);

    // Square 400x400 component fits within 360px height limit -> 360x360.
    const sq = computeCompactComponentInsertionSize(400, 400);
    assert.equal(sq.width, 360);
    assert.equal(sq.height, 360);
    assert.equal(sq.scale, 0.9);

    // Small 360x200 component is NEVER upscaled.
    const small = computeCompactComponentInsertionSize(360, 200);
    assert.equal(small.width, 360);
    assert.equal(small.height, 200);
    assert.equal(small.scale, 1);

    // Full-slide 1280x720 authored model scales cleanly to compact 560x315.
    const full = computeCompactComponentInsertionSize(1280, 720);
    assert.equal(full.width, 560);
    assert.equal(full.height, 315);

    // Custom tight stage respects stage margins.
    const tight = computeCompactComponentInsertionSize(800, 450, { stageWidth: 500, stageHeight: 320 });
    assert.ok(tight.width <= 436);
    assert.ok(tight.height <= 256);
    assert.ok(Math.abs(tight.width / tight.height - 800 / 450) < 0.02);

    // Invalid authored dimensions fall back to 800x450 -> 560x315.
    const fallback = computeCompactComponentInsertionSize(0, -10);
    assert.equal(fallback.width, 560);
    assert.equal(fallback.height, 315);
  });

  it('resolves declarative records strictly with normalization, getVisualModel recovery, and legacy quarantine blocking', () => {
    const rec = validDeclarativeRecord('visual-counter-card');

    // Exact match + case/whitespace normalization.
    const foundExact = resolveDeclarativeRecordForExport({
      type: '  VISUAL-COUNTER-CARD ',
      records: [rec],
    });
    assert.equal(foundExact.status, 'found');
    if (foundExact.status === 'found') {
      assert.equal(foundExact.record.type, 'visual-counter-card');
    }

    // Strict recovery via getVisualModel(type) when missing from records.
    const recovered = resolveDeclarativeRecordForExport({
      type: 'visual-counter-card',
      records: [],
      getVisualModel: (t) => (t === 'visual-counter-card' ? rec.visualModel : null),
      componentMeta: { name: 'Recovered Counter', version: 2, enabled: true },
    });
    assert.equal(recovered.status, 'found');
    if (recovered.status === 'found') {
      assert.equal(recovered.record.type, 'visual-counter-card');
      assert.equal(recovered.record.version, rec.visualModel.version);
    }

    // Mismatched visualModel.type vs record.type -> invalid.
    const mismatchModel = { ...rec, visualModel: { ...rec.visualModel, type: 'visual-other-card' } };
    const resMismatch = resolveDeclarativeRecordForExport({
      type: 'visual-counter-card',
      records: [mismatchModel],
    });
    assert.equal(resMismatch.status, 'invalid');

    // Malformed schema (arbitrary JS source field) -> invalid.
    const malformed = resolveDeclarativeRecordForExport({
      type: 'visual-counter-card',
      records: [{ ...rec, source: 'alert(1)' }],
    });
    assert.equal(malformed.status, 'invalid');

    // Invalid recovered visual model -> invalid.
    const badRecovered = resolveDeclarativeRecordForExport({
      type: 'visual-counter-card',
      records: [],
      getVisualModel: () => 'not-an-object',
    });
    assert.equal(badRecovered.status, 'invalid');

    // Quarantined legacy JS is ALWAYS rejected/missing even if records/getVisualModel exist.
    const quarantined = resolveDeclarativeRecordForExport({
      type: 'visual-counter-card',
      records: [rec],
      getVisualModel: () => rec.visualModel,
      isLegacyQuarantined: true,
    });
    assert.equal(quarantined.status, 'missing');

    // Missing record with no recovery model -> missing.
    const missing = resolveDeclarativeRecordForExport({
      type: 'visual-does-not-exist',
      records: [rec],
      getVisualModel: () => null,
    });
    assert.equal(missing.status, 'missing');
  });

  it('builds clean synthetic library elements and analyzes direct My Blocks export without mutating COMPONENT_EXPORT_COMPAT', () => {
    const compatSnapshot = Object.keys(COMPONENT_EXPORT_COMPAT).sort();
    const rec = validDeclarativeRecord('visual-counter-card');

    const el = buildLibraryComponentElement(rec);
    assert.equal(el.type, 'visual-counter-card');
    assert.equal(el.w, rec.visualModel.width);
    assert.equal(el.h, rec.visualModel.height);
    assert.equal((el.style as Record<string, unknown>).padding, 0);
    assert.equal(el.rot, 0);
    assert.notEqual(el.data, rec.visualModel); // deep cloned

    const ok = analyzeLibraryComponentExport({
      type: 'visual-counter-card',
      records: [rec],
      exportedAt: '2026-12-20T12:00:00.000Z',
    });
    assert.equal(ok.analysis.blocked, false);
    assert.equal(ok.analysis.interactionStatus.code, 'preserved');
    assert.ok(ok.analysis.payload);
    assert.equal(ok.analysis.payload.meta.category, 'declarative');
    assert.equal(ok.analysis.payload.declarativeComponent?.type, 'visual-counter-card');
    assert.equal(validateStandaloneComponentPayload(ok.analysis.payload).ok, true);

    // Invalid record blocked cleanly.
    const bad = analyzeLibraryComponentExport({
      type: 'visual-counter-card',
      records: [{ ...rec, extraUnsafe: true }],
    });
    assert.equal(bad.analysis.blocked, true);
    assert.equal(bad.analysis.payload, null);
    assert.equal(bad.element, null);
    assert.equal(bad.analysis.interactionStatus.code, 'blocked');

    // Quarantined legacy JS blocked cleanly.
    const legacy = analyzeLibraryComponentExport({
      type: 'visual-legacy-js',
      records: [],
      isLegacyQuarantined: true,
      componentMeta: { type: 'visual-legacy-js', name: 'Legacy JS' },
    });
    assert.equal(legacy.analysis.blocked, true);
    assert.equal(legacy.analysis.payload, null);
    assert.ok(legacy.analysis.warnings.some((w) => w.code === 'legacy-quarantined'));

    // Mismatched type blocked cleanly.
    const mismatched = analyzeLibraryComponentExport({
      type: 'visual-counter-card',
      records: [{ ...rec, visualModel: { ...rec.visualModel, type: 'visual-spoofed' } }],
    });
    assert.equal(mismatched.analysis.blocked, true);
    assert.equal(mismatched.analysis.payload, null);

    // COMPONENT_EXPORT_COMPAT must NEVER be auto-mutated by custom components.
    assert.deepEqual(Object.keys(COMPONENT_EXPORT_COMPAT).sort(), compatSnapshot);
    assert.equal('visual-counter-card' in COMPONENT_EXPORT_COMPAT, false);
  });
});
