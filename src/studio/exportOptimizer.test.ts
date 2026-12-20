import assert from 'node:assert/strict';
import test from 'node:test';
import {
  collectUsedFontSpecs,
  isEditorOnlySelector,
  trimFontStyleBlock,
  trimEditorOnlyCss,
  optimizeComponentStyles,
} from './exportOptimizer.ts';

const SAMPLE_FONT_CSS = [
  '@font-face { font-family: "Inter"; font-style: normal; src: url(data:font/woff2;base64,AAAA); }',
  '@font-face { font-family: "Space Grotesk"; font-style: normal; src: url(data:font/woff2;base64,BBBB); }',
  '@font-face { font-family: "JetBrains Mono"; font-style: normal; src: url(data:font/woff2;base64,CCCC); }',
  '@font-face { font-family: "JetBrains Mono"; font-style: italic; src: url(data:font/woff2;base64,DDDD); }',
  '@font-face { font-family: "Playfair Display"; font-style: normal; src: url(data:font/woff2;base64,EEEE); }',
  '@font-face { font-family: "Playfair Display"; font-style: italic; src: url(data:font/woff2;base64,FFFF); }',
  '@font-face { font-family: "Syne"; font-style: normal; src: url(data:font/woff2;base64,GGGG); }',
  '@font-face { font-family: "Custom Brand Font"; font-style: normal; src: url(data:font/woff2;base64,HHHH); }',
].join('\n');

test('collectUsedFontSpecs always includes Space Grotesk and adds JetBrains Mono for interactive/code types', () => {
  const textSpec = collectUsedFontSpecs({ element: { type: 'text', html: 'Hello' }, theme: {} });
  assert.equal(textSpec.families.has('space grotesk'), true);
  assert.equal(textSpec.families.has('jetbrains mono'), false);
  assert.equal(textSpec.wantsItalic, false);

  const codeSpec = collectUsedFontSpecs({ element: { type: 'code-walk' }, theme: {} });
  assert.equal(codeSpec.families.has('space grotesk'), true);
  assert.equal(codeSpec.families.has('jetbrains mono'), true);
  assert.equal(codeSpec.wantsItalic, true);

  const quizSpec = collectUsedFontSpecs({ element: { type: 'quiz-poll' }, theme: {} });
  assert.equal(quizSpec.families.has('jetbrains mono'), true);
  assert.equal(quizSpec.wantsItalic, false);
});

test('collectUsedFontSpecs detects theme typography, element styles, declarative parts, and italics', () => {
  const spec = collectUsedFontSpecs({
    theme: { fontHeading: 'Playfair Display', cssVars: { '--ts-body-font': 'Inter' } },
    element: { type: 'text', html: '<p><em>Editorial</em> quote</p>' },
    declarativeComponent: { parts: [{ style: { fontFamily: 'Syne' } }] },
  });
  assert.equal(spec.families.has('playfair display'), true);
  assert.equal(spec.families.has('inter'), true);
  assert.equal(spec.families.has('syne'), true);
  assert.equal(spec.wantsItalic, true);
});

test('trimFontStyleBlock removes unused known fonts and retains unknown fonts defensively', () => {
  const spec = collectUsedFontSpecs({ element: { type: 'text', html: 'Plain' }, theme: {} });
  const trimmed = trimFontStyleBlock(SAMPLE_FONT_CSS, spec);
  assert.match(trimmed.css, /Space Grotesk/);
  assert.match(trimmed.css, /Custom Brand Font/);
  assert.doesNotMatch(trimmed.css, /Inter/);
  assert.doesNotMatch(trimmed.css, /Playfair Display/);
  assert.doesNotMatch(trimmed.css, /Syne/);
  assert.doesNotMatch(trimmed.css, /JetBrains Mono/);
  assert.ok(trimmed.droppedFonts.length >= 5);
});

test('trimEditorOnlyCss drops purely editor-only rules while preserving mixed lists, runtime rules, and at-rules', () => {
  const css = [
    ':root { --theme-accent: #ff5500; }',
    '#left-studio { width: 260px; }',
    '#app-header, #right-inspector .panel { display: flex; }',
    '#app-header, .el-node { box-sizing: border-box; }',
    '#kds-theme-studio-modal .btn { color: red; }',
    '.kds-component-only { margin: 0; }',
    '@keyframes pulse { from { opacity: 0; } to { opacity: 1; } }',
    '@container kds-comp (max-width: 420px) { .el-node { padding: 8px; } }',
    '@media (max-width: 760px) { #right-inspector { display: none; } }',
    '.kds-ts-swatch { width: 20px; }',
  ].join('\n');

  const res = trimEditorOnlyCss(css);
  assert.equal(res.droppedRulesCount, 4);
  assert.doesNotMatch(res.css, /#left-studio\s*\{/);
  assert.doesNotMatch(res.css, /#kds-theme-studio-modal/);
  assert.doesNotMatch(res.css, /\.kds-ts-swatch/);
  // Mixed selector list MUST be preserved because it includes .el-node.
  assert.match(res.css, /#app-header, \.el-node/);
  assert.match(res.css, /:root/);
  assert.match(res.css, /\.kds-component-only/);
  assert.match(res.css, /@keyframes pulse/);
  assert.match(res.css, /@container kds-comp/);
  assert.match(res.css, /@media/);
});

test('isEditorOnlySelector never marks protected runtime or component selectors as editor-only', () => {
  assert.equal(isEditorOnlySelector('#app-header'), true);
  assert.equal(isEditorOnlySelector('#kds-component-reset'), false);
  assert.equal(isEditorOnlySelector('#app-header .kds-component-reset'), false);
  assert.equal(isEditorOnlySelector('html'), false);
  assert.equal(isEditorOnlySelector('body'), false);
  assert.equal(isEditorOnlySelector(':root'), false);
  assert.equal(isEditorOnlySelector('#artboard-wrapper'), true);
  assert.equal(isEditorOnlySelector('#artboard'), false);
});

test('optimizeComponentStyles reports accurate before/after byte counts and respects enabled=false', () => {
  const blocks = [
    { id: 'fonts', text: SAMPLE_FONT_CSS },
    { id: 'studio', text: '#left-studio { width: 200px; }\n.el-node { position: relative; }' },
  ];
  const off = optimizeComponentStyles(blocks, { element: { type: 'text' }, theme: {} }, false);
  assert.equal(off.fontBytesBefore, off.fontBytesAfter);
  assert.equal(off.cssBytesBefore, off.cssBytesAfter);
  assert.equal(off.droppedRulesCount, 0);

  const on = optimizeComponentStyles(blocks, { element: { type: 'text' }, theme: {} }, true);
  assert.ok(on.fontBytesAfter < on.fontBytesBefore);
  assert.ok(on.cssBytesAfter < on.cssBytesBefore);
  assert.equal(on.droppedRulesCount, 1);
});
