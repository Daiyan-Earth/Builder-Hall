import {
  contrastRatio,
  deriveMutedInk,
  ensureContrast,
  hexToRgb,
  normalizeHex,
  pickAccessibleForeground,
  relativeLuminance,
  rgbToHex,
  type SemanticThemeTokens,
  type SemanticTokenKey,
  type ThemeConfig,
} from '../../theme.ts';

export type ReadabilitySeverity = 'pass' | 'warning' | 'fail' | 'review';

export interface ReadabilityItem {
  id: string;
  label: string;
  fgKey: SemanticTokenKey;
  bgKey: SemanticTokenKey;
  fg: string;
  bg: string;
  ratio: number;
  target: number;
  severity: ReadabilitySeverity;
  lockedConflict: boolean;
  note: string;
}

export interface UncertainContrastNotice {
  id: string;
  label: string;
  reason: string;
}

export interface ReadabilityReport {
  items: ReadabilityItem[];
  uncertain: UncertainContrastNotice[];
  failingCount: number;
  lockedConflictCount: number;
  allPassing: boolean;
}

/**
 * Composites a foreground color with alpha (0..1) over an opaque background hex.
 */
export function compositeAlphaOver(fgHex: string, alpha: number, bgHex: string): string {
  const a = Math.max(0, Math.min(1, alpha));
  const fg = hexToRgb(normalizeHex(fgHex, '#000000'));
  const bg = hexToRgb(normalizeHex(bgHex, '#FFFFFF'));
  return rgbToHex({
    r: fg.r * a + bg.r * (1 - a),
    g: fg.g * a + bg.g * (1 - a),
    b: fg.b * a + bg.b * (1 - a),
  });
}

export function detectUncertainContrast(theme: ThemeConfig): UncertainContrastNotice[] {
  const notices: UncertainContrastNotice[] = [];
  const cv = theme.canvas;
  if (cv?.mode === 'image' && cv.imageUrl) {
    notices.push({
      id: 'canvas-image',
      label: 'Text over background image',
      reason: 'Background image colors vary across the slide. Review legibility visually or increase overlay dimming.',
    });
  } else if (cv?.mode === 'gradient' && (cv.stops?.length || 0) >= 3) {
    notices.push({
      id: 'canvas-complex-gradient',
      label: 'Text over multi-stop gradient',
      reason: 'Multi-stop gradients change luminance across the slide. Confirm headings and body text stay readable everywhere.',
    });
  }
  const hasTranslucentGlow = (theme.decorations || []).some(
    (l) => l.visible && l.opacity >= 25 && (l.shape === 'glow-orb' || l.shape === 'radial-glow' || l.shape === 'light-spot'),
  );
  if (hasTranslucentGlow) {
    notices.push({
      id: 'translucent-glow',
      label: 'Text over translucent glow layers',
      reason: 'Overlapping soft glows shift perceived contrast behind text. Review titles against the brightest glow area.',
    });
  }
  return notices;
}

export function evaluateThemeReadability(theme: ThemeConfig): ReadabilityReport {
  const t = theme.tokens;
  const protectedSet = new Set<SemanticTokenKey>([
    ...(theme.lockedTokens || []),
    ...(theme.manualOverrides || []),
  ]);

  const defs: Array<{ id: string; label: string; fg: SemanticTokenKey; bg: SemanticTokenKey; target: number; kind: string }> = [
    { id: 'ink-surface', label: 'Main text on slide', fg: 'ink', bg: 'surface', target: 4.5, kind: 'Normal text (4.5:1)' },
    { id: 'muted-surface', label: 'Secondary text on slide', fg: 'muted', bg: 'surface', target: 4.5, kind: 'Normal text (4.5:1)' },
    { id: 'on-accent', label: 'Button text on primary', fg: 'onAccent', bg: 'accent', target: 4.5, kind: 'Button text (4.5:1)' },
    { id: 'ink-soft', label: 'Main text on cards', fg: 'ink', bg: 'surfaceSoft', target: 4.5, kind: 'Normal text (4.5:1)' },
    { id: 'focus-ring', label: 'Focus ring on slide', fg: 'focusRing', bg: 'surface', target: 3.0, kind: 'Focus indicator (3:1)' },
    { id: 'border-strong', label: 'Control border on slide', fg: 'borderStrong', bg: 'surface', target: 3.0, kind: 'Boundary (3:1)' },
    { id: 'accent-surface', label: 'Primary accent on slide', fg: 'accent', bg: 'surface', target: 3.0, kind: 'Large text/UI (3:1)' },
  ];

  const items: ReadabilityItem[] = defs.map((d) => {
    const fg = t[d.fg];
    const bg = t[d.bg];
    const ratio = Number(contrastRatio(fg, bg).toFixed(2));
    const pass = ratio >= d.target;
    const lockedConflict = !pass && protectedSet.has(d.fg) && protectedSet.has(d.bg);
    return {
      id: d.id,
      label: d.label,
      fgKey: d.fg,
      bgKey: d.bg,
      fg,
      bg,
      ratio,
      target: d.target,
      severity: pass ? 'pass' : 'fail',
      lockedConflict,
      note: pass
        ? `Meets ${d.kind}.`
        : lockedConflict
          ? `Below ${d.target}:1. Both ${d.fg} and ${d.bg} are protected — unlock one to auto-fix.`
          : `Below ${d.target}:1 (${d.kind}). Review the suggested colors to adjust.`,
    };
  });

  const uncertain = detectUncertainContrast(theme);
  const failingCount = items.filter((i) => i.severity === 'fail').length;
  const lockedConflictCount = items.filter((i) => i.lockedConflict).length;

  return {
    items,
    uncertain,
    failingCount,
    lockedConflictCount,
    allPassing: failingCount === 0,
  };
}

export interface ReadabilityFixResult {
  tokens: SemanticThemeTokens;
  changedKeys: SemanticTokenKey[];
  unresolvedConflicts: ReadabilityItem[];
  requiresApproval: SemanticTokenKey[];
}

/**
 * Automatically adjusts eligible (unlocked, non-manual) roles to satisfy WCAG targets.
 * Never silently overwrites locked or manually overridden colors unless explicitly allowed.
 */
export function applyReadabilityFixes(
  theme: ThemeConfig,
  options: { allowLockedChanges?: boolean } = {},
): ReadabilityFixResult {
  const tokens: SemanticThemeTokens = { ...theme.tokens };
  const protectedSet = options.allowLockedChanges
    ? new Set<SemanticTokenKey>()
    : new Set<SemanticTokenKey>([...(theme.lockedTokens || []), ...(theme.manualOverrides || [])]);
  const changed = new Set<SemanticTokenKey>();
  const requiresApproval = new Set<SemanticTokenKey>();

  const adjustFg = (fgKey: SemanticTokenKey, bgKey: SemanticTokenKey, minRatio: number) => {
    if (contrastRatio(tokens[fgKey], tokens[bgKey]) >= minRatio) return;
    if (protectedSet.has(fgKey)) {
      requiresApproval.add(fgKey);
      return;
    }
    const isDarkBg = relativeLuminance(tokens[bgKey]) < 0.22;
    const next =
      fgKey === 'onAccent'
        ? pickAccessibleForeground(tokens[bgKey], [tokens.ink, tokens.surface], minRatio)
        : fgKey === 'muted'
          ? deriveMutedInk(tokens.ink, tokens[bgKey])
          : ensureContrast(tokens[fgKey], tokens[bgKey], minRatio, isDarkBg ? '#F8FAFC' : '#0F172A');
    if (next !== tokens[fgKey]) {
      tokens[fgKey] = next;
      changed.add(fgKey);
    }
  };

  adjustFg('ink', 'surface', 4.5);
  adjustFg('muted', 'surface', 4.5);
  adjustFg('onAccent', 'accent', 4.5);
  adjustFg('ink', 'surfaceSoft', 4.5);
  adjustFg('focusRing', 'surface', 3.0);
  adjustFg('borderStrong', 'surface', 3.0);

  const afterReport = evaluateThemeReadability({ ...theme, tokens });
  const unresolvedConflicts = afterReport.items.filter((i) => i.severity === 'fail');

  return {
    tokens,
    changedKeys: Array.from(changed),
    unresolvedConflicts,
    requiresApproval: Array.from(requiresApproval),
  };
}
