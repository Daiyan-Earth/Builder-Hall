/**
 * Deterministic, conservative font and editor-only CSS optimizer for
 * standalone component exports (Builder Hall Release 3, Milestone 3.4).
 *
 * Pure TypeScript with zero Node-only APIs so it runs identically in the
 * browser exporter, unit tests, and the bundled standalone export template.
 */
import { utf8ByteLength } from './componentExport.ts';

export interface FontUsageSpec {
  families: Set<string>;
  wantsItalic: boolean;
}

export interface StyleBlockInput {
  id?: string;
  text: string;
}

export interface OptimizedStylesResult {
  styles: StyleBlockInput[];
  fontBytesBefore: number;
  fontBytesAfter: number;
  cssBytesBefore: number;
  cssBytesAfter: number;
  keptFonts: string[];
  droppedFonts: string[];
  droppedRulesCount: number;
}

const KNOWN_EMBEDDED_FONTS = [
  'space grotesk',
  'jetbrains mono',
  'inter',
  'playfair display',
  'syne',
] as const;

/** Built-in component types whose renderers emit mono labels, readouts, or code blocks. */
const MONO_COMPONENT_TYPES = new Set([
  'quiz-poll',
  'slider-calc',
  'diff-slider',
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
  'pill',
]);

/**
 * Explicit denylist of selectors that exist EXCLUSIVELY in the Studio editor chrome
 * or Studio modals and are never rendered inside a standalone component export.
 *
 * Rules are dropped ONLY when EVERY comma-separated selector in the rule matches
 * this denylist and contains zero protected runtime/component tokens.
 */
export const EDITOR_ONLY_SELECTOR_TOKENS: readonly string[] = Object.freeze([
  '#app-header',
  '#left-studio',
  '#right-inspector',
  '#filmstrip-bar',
  '#filmstrip-list',
  '#ctx-toolbar',
  '#ctx-more-panel',
  '#ctx-more-btn',
  '#ctx-el-controls',
  '#selection-overlay',
  '#snap-guides-layer',
  '#kds-theme-studio-modal',
  '#kds-visual-builder-modal',
  '#component-export-modal',
  '#slide-overview-modal',
  '#slide-diagnostics-modal',
  '#deck-library-modal',
  '#confirm-modal',
  '#link-modal',
  '#file-dropdown',
  '#timer-popover',
  '#speaker-drawer',
  '#whiteboard',
  '#laser-canvas',
  '#laser-hud',
  '#blackout',
  '#print-root',
  '#tx-panel',
  '#blocks-catalog',
  '#charts-catalog',
  '#data-graphs-catalog',
  '#fn-graphs-catalog',
  '#net-graphs-catalog',
  '#layers-list',
  '#artboard-wrapper',
  '#fullview-hud',
  '#deck-title-input',
  '#btn-open-theme-studio',
  '#saved-custom-pats',
  '#vars-inspector-list',
  '#theme-presets-list',
  '#custom-themes-list',
  '#fc-nodes-grid',
  '#fc-templates-list',
  '#shapes-2d-grid',
  '#shapes-3d-grid',
  '#shapes-lines-grid',
  '#block-insp-body',
  '.kds-deck-card',
  '.kds-overview-',
  '.kds-media-card',
  '.kds-diagnostic-row',
  '.kds-ts-',
  '.kds-vb-',
  '.kds-export-modal',
  '.kds-inspector',
  '.filmstrip-thumb',
  '.sel-handle',
  '.sel-rot-handle',
  '.marquee-box',
  '.ctx-pop',
  '.ctx-btn',
  '.studio-tab',
]);

/** If any selector mentions one of these, never drop the rule under any circumstance. */
const PROTECTED_SELECTOR_TOKENS: readonly string[] = Object.freeze([
  ':root',
  '.kds-component-',
  '.kds-target-',
  '.kds-bg-',
  '#kds-component-',
  '.el-node',
  '.el-content',
  '.diff-range',
  '.font-display',
  '.font-mono',
  '.present-mode',
  '.player-only',
  '.theme-',
]);

function normalizeFontFamilyName(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/^['"]+|['"]+$/g, '')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function scanValueForFonts(value: unknown, families: Set<string>, state: { wantsItalic: boolean }, depth = 0): void {
  if (depth > 10 || value == null) return;
  if (typeof value === 'string') {
    const lower = value.toLowerCase();
    for (const known of KNOWN_EMBEDDED_FONTS) {
      if (lower.includes(known)) families.add(known);
    }
    if (lower.includes('font-mono') || lower.includes('--font-mono') || lower.includes('--ts-mono-font')) {
      families.add('jetbrains mono');
    }
    if (
      lower.includes('<em') ||
      lower.includes('<i ') ||
      lower.includes('<i>') ||
      /font-style\s*:\s*italic/i.test(lower) ||
      /\bitalic\b/.test(lower)
    ) {
      state.wantsItalic = true;
    }
    return;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < Math.min(value.length, 300); i++) {
      scanValueForFonts(value[i], families, state, depth + 1);
    }
    return;
  }
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    if (typeof obj.fontStyle === 'string' && obj.fontStyle.toLowerCase() === 'italic') {
      state.wantsItalic = true;
    }
    if (obj.italic === true) {
      state.wantsItalic = true;
    }
    for (const key of Object.keys(obj)) {
      if (key === 'layoutGrid') continue;
      if (key === 'data' && typeof obj[key] === 'string' && (obj[key] as string).length > 5000) {
        continue; // Skip large base64 data URLs.
      }
      const val = obj[key];
      if (typeof val === 'string' && val.startsWith('data:')) continue;
      scanValueForFonts(val, families, state, depth + 1);
    }
  }
}

/**
 * Determines which embedded font families and italic variants are needed for a
 * component export payload, accounting for theme typography, element styles,
 * declarative components, CSS custom property names, and component defaults.
 */
export function collectUsedFontSpecs(payload: {
  element?: Record<string, unknown> | null;
  theme?: Record<string, unknown> | null;
  declarativeComponent?: unknown;
}): FontUsageSpec {
  const families = new Set<string>(['space grotesk']);
  const state = { wantsItalic: false };

  const elType = String(payload?.element?.type || '').trim().toLowerCase();
  if (MONO_COMPONENT_TYPES.has(elType)) {
    families.add('jetbrains mono');
  }
  if (elType === 'code-walk') {
    state.wantsItalic = true;
  }

  scanValueForFonts(payload?.theme, families, state);
  scanValueForFonts(payload?.element, families, state);
  scanValueForFonts(payload?.declarativeComponent, families, state);

  return { families, wantsItalic: state.wantsItalic };
}

/**
 * Finds the matching closing brace index for an opening '{' at `openIdx`,
 * properly ignoring braces inside quoted strings and CSS comments.
 */
function findMatchingBrace(css: string, openIdx: number): number {
  let depth = 0;
  let i = openIdx;
  const n = css.length;
  while (i < n) {
    const ch = css[i];
    if (ch === '/' && css[i + 1] === '*') {
      const end = css.indexOf('*/', i + 2);
      i = end === -1 ? n : end + 2;
      continue;
    }
    if (ch === '"' || ch === "'") {
      const quote = ch;
      i++;
      while (i < n) {
        if (css[i] === '\\') {
          i += 2;
          continue;
        }
        if (css[i] === quote) {
          i++;
          break;
        }
        i++;
      }
      continue;
    }
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return i;
    }
    i++;
  }
  return -1;
}

/**
 * Splits a CSS selector list on top-level commas, respecting (...) and [...] nesting.
 */
function splitSelectorList(selectorText: string): string[] {
  const out: string[] = [];
  let buf = '';
  let paren = 0;
  let bracket = 0;
  for (let i = 0; i < selectorText.length; i++) {
    const ch = selectorText[i];
    if (ch === '(') paren++;
    else if (ch === ')' && paren > 0) paren--;
    else if (ch === '[') bracket++;
    else if (ch === ']' && bracket > 0) bracket--;
    if (ch === ',' && paren === 0 && bracket === 0) {
      const trimmed = buf.trim();
      if (trimmed) out.push(trimmed);
      buf = '';
      continue;
    }
    buf += ch;
  }
  const tail = buf.trim();
  if (tail) out.push(tail);
  return out;
}

function isTokenBoundaryMatch(selector: string, token: string): boolean {
  let start = 0;
  while (start < selector.length) {
    const idx = selector.indexOf(token, start);
    if (idx === -1) return false;
    // Prefix tokens ending in '-' match any suffix (e.g. '.kds-ts-').
    if (token.endsWith('-')) return true;
    const after = selector[idx + token.length];
    if (!after || !/[a-zA-Z0-9_-]/.test(after)) return true;
    start = idx + 1;
  }
  return false;
}

/**
 * Returns true ONLY when a single selector exclusively targets known editor chrome
 * or modals and contains no protected runtime/component selector tokens.
 */
export function isEditorOnlySelector(selector: string): boolean {
  const trimmed = selector.trim();
  if (!trimmed) return false;
  if (trimmed === '*' || trimmed === 'html' || trimmed === 'body') return false;
  for (const safe of PROTECTED_SELECTOR_TOKENS) {
    if (trimmed.includes(safe)) return false;
  }
  for (const editorTok of EDITOR_ONLY_SELECTOR_TOKENS) {
    if (isTokenBoundaryMatch(trimmed, editorTok)) return true;
  }
  return false;
}

/**
 * Trims unused `@font-face` blocks from a stylesheet while keeping all non-font
 * rules intact and preserving any unrecognized font families defensively.
 */
export function trimFontStyleBlock(
  css: string,
  specs: FontUsageSpec,
): { css: string; keptFonts: string[]; droppedFonts: string[] } {
  const keptFonts: string[] = [];
  const droppedFonts: string[] = [];
  let out = '';
  let i = 0;
  const n = css.length;

  while (i < n) {
    const atIdx = css.indexOf('@font-face', i);
    if (atIdx === -1) {
      out += css.slice(i);
      break;
    }
    out += css.slice(i, atIdx);
    const openIdx = css.indexOf('{', atIdx);
    if (openIdx === -1) {
      out += css.slice(atIdx);
      break;
    }
    const closeIdx = findMatchingBrace(css, openIdx);
    if (closeIdx === -1) {
      out += css.slice(atIdx);
      break;
    }

    const block = css.slice(atIdx, closeIdx + 1);
    const body = css.slice(openIdx + 1, closeIdx);
    const famMatch = body.match(/font-family\s*:\s*([^;}]+)/i);
    const styleMatch = body.match(/font-style\s*:\s*([^;}]+)/i);
    const famLabel = famMatch ? famMatch[1].trim().replace(/^['"]+|['"]+$/g, '') : 'unknown';
    const famNorm = normalizeFontFamilyName(famLabel);
    const styleNorm = (styleMatch ? styleMatch[1].trim() : 'normal').toLowerCase();
    const isItalic = styleNorm === 'italic' || styleNorm === 'oblique';
    const labelWithStyle = isItalic ? `${famLabel} (italic)` : famLabel;

    const isKnown = KNOWN_EMBEDDED_FONTS.includes(famNorm as (typeof KNOWN_EMBEDDED_FONTS)[number]);
    const shouldKeep =
      !isKnown || (specs.families.has(famNorm) && (!isItalic || specs.wantsItalic));

    if (shouldKeep) {
      out += block;
      keptFonts.push(labelWithStyle);
    } else {
      droppedFonts.push(labelWithStyle);
    }
    i = closeIdx + 1;
  }

  return { css: out, keptFonts, droppedFonts };
}

/**
 * Conservatively removes top-level CSS rules whose selector list exclusively
 * targets editor-only chrome/modals. All at-rules (`@keyframes`, `@media`,
 * `@container`, `@property`, `@font-face`, `@layer`, `@supports`), CSS variables,
 * base rules, and component/runtime styles are preserved verbatim.
 */
export function trimEditorOnlyCss(css: string): { css: string; droppedRulesCount: number } {
  let out = '';
  let droppedRulesCount = 0;
  let i = 0;
  const n = css.length;

  while (i < n) {
    // Preserve leading whitespace and comments.
    const start = i;
    while (i < n && /\s/.test(css[i])) i++;
    if (css[i] === '/' && css[i + 1] === '*') {
      const end = css.indexOf('*/', i + 2);
      const next = end === -1 ? n : end + 2;
      out += css.slice(start, next);
      i = next;
      continue;
    }
    const preludeStart = i;
    out += css.slice(start, preludeStart);
    if (i >= n) break;

    // Scan until top-level '{' or ';', respecting quotes and comments.
    let delimIdx = -1;
    while (i < n) {
      const ch = css[i];
      if (ch === '/' && css[i + 1] === '*') {
        const end = css.indexOf('*/', i + 2);
        i = end === -1 ? n : end + 2;
        continue;
      }
      if (ch === '"' || ch === "'") {
        const q = ch;
        i++;
        while (i < n) {
          if (css[i] === '\\') {
            i += 2;
            continue;
          }
          if (css[i] === q) {
            i++;
            break;
          }
          i++;
        }
        continue;
      }
      if (ch === '{' || ch === ';') {
        delimIdx = i;
        break;
      }
      i++;
    }

    if (delimIdx === -1) {
      out += css.slice(preludeStart);
      break;
    }

    if (css[delimIdx] === ';') {
      out += css.slice(preludeStart, delimIdx + 1);
      i = delimIdx + 1;
      continue;
    }

    const closeIdx = findMatchingBrace(css, delimIdx);
    if (closeIdx === -1) {
      out += css.slice(preludeStart);
      break;
    }

    const prelude = css.slice(preludeStart, delimIdx).trim();
    const fullRule = css.slice(preludeStart, closeIdx + 1);

    if (prelude.startsWith('@')) {
      // Keep all at-rules intact (safe & predictable).
      out += fullRule;
    } else {
      const selectors = splitSelectorList(prelude);
      const allEditorOnly = selectors.length > 0 && selectors.every(isEditorOnlySelector);
      if (allEditorOnly) {
        droppedRulesCount++;
      } else {
        out += fullRule;
      }
    }
    i = closeIdx + 1;
  }

  return { css: out, droppedRulesCount };
}

/**
 * Optimizes style blocks for a standalone component export by trimming unused
 * `@font-face` blocks and explicitly editor-only CSS rules.
 */
export function optimizeComponentStyles(
  styleBlocks: StyleBlockInput[],
  payload: {
    element?: Record<string, unknown> | null;
    theme?: Record<string, unknown> | null;
    declarativeComponent?: unknown;
  },
  enabled = true,
): OptimizedStylesResult {
  const fontSpecs = collectUsedFontSpecs(payload);
  let fontBytesBefore = 0;
  let fontBytesAfter = 0;
  let cssBytesBefore = 0;
  let cssBytesAfter = 0;
  const keptFonts: string[] = [];
  const droppedFonts: string[] = [];
  let droppedRulesCount = 0;
  const styles: StyleBlockInput[] = [];

  for (const block of styleBlocks) {
    const rawText = String(block.text || '');
    const before = utf8ByteLength(rawText);
    const hasFontFace = /@font-face/i.test(rawText);

    if (!enabled) {
      if (hasFontFace) {
        fontBytesBefore += before;
        fontBytesAfter += before;
      } else {
        cssBytesBefore += before;
        cssBytesAfter += before;
      }
      styles.push({ id: block.id, text: rawText });
      continue;
    }

    if (hasFontFace) {
      fontBytesBefore += before;
      const trimmed = trimFontStyleBlock(rawText, fontSpecs);
      const after = utf8ByteLength(trimmed.css);
      fontBytesAfter += after;
      keptFonts.push(...trimmed.keptFonts);
      droppedFonts.push(...trimmed.droppedFonts);
      if (trimmed.css.trim()) {
        styles.push({ id: block.id, text: trimmed.css });
      }
    } else {
      cssBytesBefore += before;
      const trimmed = trimEditorOnlyCss(rawText);
      const after = utf8ByteLength(trimmed.css);
      cssBytesAfter += after;
      droppedRulesCount += trimmed.droppedRulesCount;
      if (trimmed.css.trim()) {
        styles.push({ id: block.id, text: trimmed.css });
      }
    }
  }

  return {
    styles,
    fontBytesBefore,
    fontBytesAfter,
    cssBytesBefore,
    cssBytesAfter,
    keptFonts,
    droppedFonts,
    droppedRulesCount,
  };
}
