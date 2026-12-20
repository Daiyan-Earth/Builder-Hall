import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  COMPONENT_MIN_SIZES,
  EXPORT_TARGETS,
  EXPORT_TARGET_IDS,
  applyTargetFilenameSuffix,
  buildPreviewPresets,
  computeIntrinsicDimensions,
  evaluateDimensionWarnings,
  getExportTargetProfile,
  normalizeExportTargetOptions,
} from './exportTargets.ts';

describe('Release 3 export targets and intrinsic geometry', () => {
  it('defines standalone-html, portable-component, and experimental canva-html-import with distinct defaults', () => {
    assert.deepEqual([...EXPORT_TARGET_IDS], ['standalone-html', 'portable-component', 'canva-html-import']);

    assert.equal(EXPORT_TARGETS['standalone-html'].usesViewportShell, true);
    assert.equal(EXPORT_TARGETS['standalone-html'].defaultOuterBackground, 'theme');
    assert.equal(EXPORT_TARGETS['standalone-html'].defaultIncludeReset, true);
    assert.equal(EXPORT_TARGETS['standalone-html'].compatibilityStatus, 'verified');

    assert.equal(EXPORT_TARGETS['portable-component'].usesViewportShell, false);
    assert.equal(EXPORT_TARGETS['portable-component'].defaultOuterBackground, 'transparent');
    assert.equal(EXPORT_TARGETS['portable-component'].defaultIncludeReset, true);

    assert.equal(EXPORT_TARGETS['canva-html-import'].usesViewportShell, false);
    assert.equal(EXPORT_TARGETS['canva-html-import'].defaultOuterBackground, 'transparent');
    assert.equal(EXPORT_TARGETS['canva-html-import'].defaultIncludeReset, false);
    assert.equal(EXPORT_TARGETS['canva-html-import'].compatibilityStatus, 'experimental');
    assert.match(EXPORT_TARGETS['canva-html-import'].notice, /full-page/i);
    assert.match(EXPORT_TARGETS['canva-html-import'].notice, /code content/i);
    assert.ok(EXPORT_TARGETS['canva-html-import'].importSteps.length >= 3);
  });

  it('normalizes unknown target values safely and uses own-property lookup', () => {
    assert.equal(getExportTargetProfile('constructor').id, 'standalone-html');
    assert.equal(getExportTargetProfile('__proto__').id, 'standalone-html');
    assert.equal(getExportTargetProfile('nonexistent').id, 'standalone-html');

    const opts = normalizeExportTargetOptions({ target: 'canva-html-import' });
    assert.deepEqual(opts, {
      target: 'canva-html-import',
      outerBackground: 'transparent',
      includeReset: false,
    });

    const custom = normalizeExportTargetOptions({
      target: 'portable-component',
      outerBackground: 'theme',
      includeReset: false,
    });
    assert.deepEqual(custom, {
      target: 'portable-component',
      outerBackground: 'theme',
      includeReset: false,
    });
  });

  it('computes intrinsic dimensions from element geometry (never presentation 1920x1080) and handles rotation', () => {
    const small = computeIntrinsicDimensions({ type: 'quiz-poll', w: 420, h: 300, rot: 0 });
    assert.equal(small.width, 420);
    assert.equal(small.height, 300);
    assert.equal(small.minWidth, COMPONENT_MIN_SIZES['quiz-poll'].minWidth);
    assert.equal(small.aspectRatio, 1.4);

    // 90-degree rotation swaps bounding width & height.
    const rotated = computeIntrinsicDimensions({ type: 'diff-slider', w: 600, h: 300, rot: 90 });
    assert.equal(rotated.width, 300);
    assert.equal(rotated.height, 600);
    assert.equal(rotated.rawWidth, 600);
    assert.equal(rotated.rawHeight, 300);

    // Declarative fallback uses visual model size instead of deck size.
    const decl = computeIntrinsicDimensions(
      { type: 'visual-counter' },
      { isDeclarative: true, declarativeWidth: 360, declarativeHeight: 200 },
    );
    assert.equal(decl.width, 360);
    assert.equal(decl.height, 200);
    assert.ok(decl.minWidth < 360 && decl.minWidth >= 180);
  });

  it('produces target-specific filename suffixes safely without duplication or path traversal', () => {
    assert.equal(applyTargetFilenameSuffix('before-after-comparison.html', 'standalone-html'), 'before-after-comparison.html');
    assert.equal(applyTargetFilenameSuffix('before-after-comparison.html', 'portable-component'), 'before-after-comparison-portable.html');
    assert.equal(applyTargetFilenameSuffix('before-after-comparison-canva.html', 'canva-html-import'), 'before-after-comparison-canva.html');
    assert.equal(applyTargetFilenameSuffix('../../Evil<Name>?.html', 'portable-component'), 'evil-name-portable.html');
  });

  it('emits accurate minimum-size warnings without silently altering user sizes', () => {
    assert.deepEqual(evaluateDimensionWarnings('quiz-poll', 480, 360), []);

    const chartWarn = evaluateDimensionWarnings('chart-block', 240, 180);
    assert.ok(chartWarn.some(w => w.code === 'tight-chart'));
    assert.ok(chartWarn.some(w => w.code === 'below-min-height'));

    const hardWarn = evaluateDimensionWarnings('code-walk', 120, 80);
    assert.equal(hardWarn.length, 1);
    assert.equal(hardWarn[0].code, 'below-hard-min');
  });

  it('builds Original, Compact, Medium, and Wide preview presets from intrinsic geometry', () => {
    const intrinsic = computeIntrinsicDimensions({ type: 'diff-slider', w: 640, h: 320 });
    const presets = buildPreviewPresets(intrinsic);
    assert.deepEqual(presets.map(p => p.id), ['original', 'compact', 'medium', 'wide']);
    assert.equal(presets[0].width, 640);
    assert.equal(presets[0].height, 320);
    assert.ok(presets[1].width < presets[0].width);
    assert.ok(presets[3].width >= presets[0].width);
  });
});
