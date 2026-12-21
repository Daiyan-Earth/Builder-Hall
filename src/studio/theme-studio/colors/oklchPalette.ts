import {
  contrastRatio,
  deriveAccentInk,
  deriveHoverAccent,
  deriveMutedInk,
  ensureContrast,
  hexToRgb,
  mixHex,
  normalizeHex,
  pickAccessibleForeground,
  relativeLuminance,
  rgbToHex,
  SEMANTIC_TOKEN_KEYS,
  type PaletteGenerationConfig,
  type PaletteStyleId,
  type SemanticThemeTokens,
  type SemanticTokenKey,
  type ThemeConfig,
} from '../../theme.ts';

export interface OklchColor {
  L: number; // 0..1
  C: number; // >= 0
  H: number; // 0..360 degrees
}

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function linearToSrgb(c: number): number {
  return c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055;
}

export function hexToOklch(hex: string): OklchColor {
  const { r, g, b } = hexToRgb(normalizeHex(hex, '#2563EB'));
  const lr = srgbToLinear(r / 255);
  const lg = srgbToLinear(g / 255);
  const lb = srgbToLinear(b / 255);

  const l = 0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb;
  const m = 0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb;
  const s = 0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb;

  const l_ = Math.cbrt(Math.max(0, l));
  const m_ = Math.cbrt(Math.max(0, m));
  const s_ = Math.cbrt(Math.max(0, s));

  const L = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_;
  const A = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_;
  const B = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_;

  const C = Math.hypot(A, B);
  let H = (Math.atan2(B, A) * 180) / Math.PI;
  if (H < 0) H += 360;
  return { L: clamp(L, 0, 1), C: Math.max(0, C), H: C < 1e-4 ? 0 : H };
}

function oklchToLinearRgb(L: number, C: number, H: number): [number, number, number] {
  const rad = (H * Math.PI) / 180;
  const A = C * Math.cos(rad);
  const B = C * Math.sin(rad);

  const l_ = L + 0.3963377774 * A + 0.2158037573 * B;
  const m_ = L - 0.1055613458 * A - 0.0638541728 * B;
  const s_ = L - 0.0894841775 * A - 1.291485548 * B;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

function inSrgbGamut(rgb: [number, number, number]): boolean {
  return (
    rgb[0] >= -0.0005 && rgb[0] <= 1.0005 &&
    rgb[1] >= -0.0005 && rgb[1] <= 1.0005 &&
    rgb[2] >= -0.0005 && rgb[2] <= 1.0005
  );
}

/**
 * Converts OKLCH to valid sRGB hex using binary-search chroma reduction
 * to stay strictly inside the sRGB display gamut while preserving lightness and hue.
 */
export function oklchToHex(L: number, C: number, H: number): string {
  const safeL = clamp(L, 0, 1);
  const safeH = ((H % 360) + 360) % 360;
  let safeC = Math.max(0, C);

  let rgb = oklchToLinearRgb(safeL, safeC, safeH);
  if (!inSrgbGamut(rgb)) {
    let lo = 0;
    let hi = safeC;
    for (let i = 0; i < 14; i++) {
      const mid = (lo + hi) * 0.5;
      if (inSrgbGamut(oklchToLinearRgb(safeL, mid, safeH))) lo = mid;
      else hi = mid;
    }
    safeC = lo;
    rgb = oklchToLinearRgb(safeL, safeC, safeH);
  }

  return rgbToHex({
    r: clamp(linearToSrgb(clamp(rgb[0], 0, 1)) * 255, 0, 255),
    g: clamp(linearToSrgb(clamp(rgb[1], 0, 1)) * 255, 0, 255),
    b: clamp(linearToSrgb(clamp(rgb[2], 0, 1)) * 255, 0, 255),
  });
}

function mulberry32(seed: number): () => number {
  let a = (Math.round(seed) >>> 0) || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface PaletteConflict {
  pair: string;
  fgKey: SemanticTokenKey;
  bgKey: SemanticTokenKey;
  ratio: number;
  target: number;
  message: string;
}

export interface SmartPaletteResult {
  tokens: SemanticThemeTokens;
  vizPalette: string[];
  paletteConfig: PaletteGenerationConfig;
  conflicts: PaletteConflict[];
  preservedKeys: SemanticTokenKey[];
}

export interface GeneratePaletteInput {
  primaryColor: string;
  style?: PaletteStyleId;
  mode?: 'light' | 'dark';
  seed?: number;
  currentTokens?: Partial<SemanticThemeTokens>;
  lockedTokens?: SemanticTokenKey[];
  manualOverrides?: SemanticTokenKey[];
  protectReadability?: boolean;
}

interface StyleRecipe {
  surfL: number;
  surfC: number;
  bgDeltaL: number;
  softDeltaL: number;
  elevL: number;
  inkL: number;
  inkC: number;
  borderL: number;
  borderC: number;
  hueDrift: number;
  accentCBoost: number;
  selectionShift: number;
  warm: boolean;
}

function getStyleRecipe(style: PaletteStyleId, isDark: boolean): StyleRecipe {
  if (isDark) {
    switch (style) {
      case 'minimal':
        return { surfL: 0.16, surfC: 0.01, bgDeltaL: -0.04, softDeltaL: 0.045, elevL: 0.22, inkL: 0.94, inkC: 0.01, borderL: 0.30, borderC: 0.015, hueDrift: 0, accentCBoost: 0.9, selectionShift: 0, warm: false };
      case 'vibrant':
        return { surfL: 0.15, surfC: 0.035, bgDeltaL: -0.045, softDeltaL: 0.06, elevL: 0.23, inkL: 0.96, inkC: 0.018, borderL: 0.33, borderC: 0.045, hueDrift: 12, accentCBoost: 1.15, selectionShift: 38, warm: false };
      case 'pastel':
        return { surfL: 0.20, surfC: 0.025, bgDeltaL: -0.035, softDeltaL: 0.055, elevL: 0.26, inkL: 0.93, inkC: 0.018, borderL: 0.35, borderC: 0.03, hueDrift: 8, accentCBoost: 0.72, selectionShift: 28, warm: false };
      case 'monochrome':
        return { surfL: 0.15, surfC: 0.008, bgDeltaL: -0.04, softDeltaL: 0.045, elevL: 0.21, inkL: 0.95, inkC: 0.006, borderL: 0.31, borderC: 0.012, hueDrift: 0, accentCBoost: 0.5, selectionShift: 0, warm: false };
      case 'editorial':
        return { surfL: 0.17, surfC: 0.02, bgDeltaL: -0.04, softDeltaL: 0.05, elevL: 0.23, inkL: 0.93, inkC: 0.022, borderL: 0.32, borderC: 0.025, hueDrift: -10, accentCBoost: 0.95, selectionShift: 24, warm: true };
      case 'dark':
      case 'professional':
      default:
        return { surfL: 0.16, surfC: 0.022, bgDeltaL: -0.04, softDeltaL: 0.05, elevL: 0.22, inkL: 0.95, inkC: 0.012, borderL: 0.31, borderC: 0.025, hueDrift: 0, accentCBoost: 0.95, selectionShift: 18, warm: false };
    }
  }
  switch (style) {
    case 'minimal':
      return { surfL: 0.99, surfC: 0.004, bgDeltaL: -0.035, softDeltaL: -0.03, elevL: 1.0, inkL: 0.19, inkC: 0.012, borderL: 0.89, borderC: 0.01, hueDrift: 0, accentCBoost: 0.92, selectionShift: 0, warm: false };
    case 'vibrant':
      return { surfL: 0.975, surfC: 0.018, bgDeltaL: -0.045, softDeltaL: -0.04, elevL: 0.998, inkL: 0.21, inkC: 0.04, borderL: 0.87, borderC: 0.032, hueDrift: 12, accentCBoost: 1.15, selectionShift: 42, warm: false };
    case 'pastel':
      return { surfL: 0.972, surfC: 0.024, bgDeltaL: -0.04, softDeltaL: -0.035, elevL: 0.996, inkL: 0.25, inkC: 0.045, borderL: 0.88, borderC: 0.035, hueDrift: 10, accentCBoost: 0.72, selectionShift: 32, warm: false };
    case 'monochrome':
      return { surfL: 0.985, surfC: 0.005, bgDeltaL: -0.045, softDeltaL: -0.035, elevL: 1.0, inkL: 0.17, inkC: 0.012, borderL: 0.86, borderC: 0.012, hueDrift: 0, accentCBoost: 0.48, selectionShift: 0, warm: false };
    case 'editorial':
      return { surfL: 0.97, surfC: 0.016, bgDeltaL: -0.045, softDeltaL: -0.038, elevL: 0.995, inkL: 0.20, inkC: 0.028, borderL: 0.86, borderC: 0.025, hueDrift: -10, accentCBoost: 0.96, selectionShift: 26, warm: true };
    case 'dark':
    case 'professional':
    default:
      return { surfL: 0.98, surfC: 0.012, bgDeltaL: -0.04, softDeltaL: -0.032, elevL: 1.0, inkL: 0.20, inkC: 0.028, borderL: 0.88, borderC: 0.02, hueDrift: 0, accentCBoost: 1.0, selectionShift: 18, warm: false };
  }
}

export function detectLockedConflicts(
  tokens: SemanticThemeTokens,
  protectedSet: Set<SemanticTokenKey>,
): PaletteConflict[] {
  const checks: Array<{ pair: string; fg: SemanticTokenKey; bg: SemanticTokenKey; min: number }> = [
    { pair: 'Main text on Surface', fg: 'ink', bg: 'surface', min: 4.5 },
    { pair: 'Secondary text on Surface', fg: 'muted', bg: 'surface', min: 4.5 },
    { pair: 'Button text on Primary', fg: 'onAccent', bg: 'accent', min: 4.5 },
    { pair: 'Focus ring on Surface', fg: 'focusRing', bg: 'surface', min: 3.0 },
  ];
  const conflicts: PaletteConflict[] = [];
  for (const ch of checks) {
    const ratio = contrastRatio(tokens[ch.fg], tokens[ch.bg]);
    if (ratio < ch.min && protectedSet.has(ch.fg) && protectedSet.has(ch.bg)) {
      conflicts.push({
        pair: ch.pair,
        fgKey: ch.fg,
        bgKey: ch.bg,
        ratio: Number(ratio.toFixed(2)),
        target: ch.min,
        message: `${ch.pair} is ${ratio.toFixed(2)}:1 (below ${ch.min}:1), and both colors are locked or manually edited. Unlock ${ch.fg} or ${ch.bg} to adjust automatically.`,
      });
    }
  }
  return conflicts;
}

/**
 * Generates a deterministic, perceptually balanced 16-token palette in OKLCH
 * while strictly preserving locked and manually overridden tokens.
 */
export function generateSmartPalette(input: GeneratePaletteInput): SmartPaletteResult {
  const primaryHex = normalizeHex(input.primaryColor, '#7C3AED');
  const style: PaletteStyleId = input.style || 'professional';
  const mode: 'light' | 'dark' = style === 'dark' ? 'dark' : (input.mode === 'dark' ? 'dark' : 'light');
  const seed = Number.isFinite(input.seed) ? Math.max(0, Math.min(999999, Math.round(input.seed as number))) : 1;
  const rand = mulberry32(seed + 17);
  const protect = input.protectReadability !== false;

  const base = hexToOklch(primaryHex);
  const isDark = mode === 'dark';
  const rec = getStyleRecipe(style, isDark);

  // Subtle deterministic variation controlled strictly by seed (seed 1 stays crisp & centered).
  const seedJitterH = seed === 1 ? 0 : (rand() - 0.5) * 20;
  const seedJitterC = seed === 1 ? 0 : (rand() - 0.5) * 0.014;
  const baseH = ((rec.warm ? (base.H * 0.78 + 52 * 0.22) : base.H) + rec.hueDrift + seedJitterH + 360) % 360;
  const surfC = clamp(rec.surfC + (seed === 1 ? 0 : rand() * 0.012), 0, 0.055);
  const inkC = clamp(rec.inkC + (base.C > 0.05 ? 0.012 : 0), 0, 0.07);

  const generatedAccent =
    style === 'monochrome'
      ? oklchToHex(clamp(isDark ? 0.72 : 0.42, 0.2, 0.85), clamp(base.C * rec.accentCBoost, 0.01, 0.09), base.H)
      : style === 'pastel'
        ? oklchToHex(clamp(isDark ? 0.78 : Math.max(base.L, 0.62), 0.52, 0.84), clamp(base.C * rec.accentCBoost, 0.08, 0.16), base.H)
        : style === 'vibrant'
          ? oklchToHex(clamp(isDark ? 0.72 : base.L, 0.44, 0.78), clamp(base.C * rec.accentCBoost + seedJitterC, 0.14, 0.28), base.H)
          : primaryHex;

  const surface = oklchToHex(rec.surfL, surfC, baseH);
  const background = oklchToHex(clamp(rec.surfL + rec.bgDeltaL, 0.06, 0.99), clamp(surfC * 1.45, 0, 0.07), baseH);
  const surfaceSoft = oklchToHex(clamp(rec.surfL + rec.softDeltaL, 0.08, 0.99), clamp(surfC * 1.35, 0, 0.065), baseH);
  const surfaceElevated = oklchToHex(rec.elevL, clamp(surfC * 0.45, 0, 0.025), baseH);
  const ink = oklchToHex(rec.inkL, inkC, baseH);
  const border = oklchToHex(rec.borderL, clamp(rec.borderC + surfC * 0.4, 0, 0.06), baseH);
  const borderStrong = oklchToHex(clamp(isDark ? rec.borderL + 0.16 : rec.borderL - 0.22, 0.2, 0.82), clamp(rec.borderC * 1.4, 0, 0.08), baseH);

  const generated: SemanticThemeTokens = {
    background,
    surface,
    surfaceSoft,
    surfaceElevated,
    ink,
    muted: deriveMutedInk(ink, surface),
    accent: generatedAccent,
    accentHover: deriveHoverAccent(generatedAccent, surface),
    onAccent: pickAccessibleForeground(generatedAccent, [ink, surface], 4.5),
    border,
    borderStrong,
    success: ensureContrast(isDark ? '#6EE7B7' : '#166534', surface, 4.5, isDark ? '#6EE7B7' : '#15803D'),
    warning: ensureContrast(isDark ? '#FCD34D' : '#92400E', surface, 4.5, isDark ? '#FBBF24' : '#92400E'),
    danger: ensureContrast(isDark ? '#FCA5A5' : '#B42318', surface, 4.5, isDark ? '#FCA5A5' : '#B91C1C'),
    selection: oklchToHex(
      clamp(isDark ? 0.62 : 0.84, 0.35, 0.92),
      clamp(style === 'monochrome' ? 0.03 : base.C * 0.48 + 0.04, 0.02, 0.14),
      (base.H + rec.selectionShift + 360) % 360,
    ),
    focusRing: ensureContrast(
      contrastRatio(generatedAccent, surface) >= 3.2 ? generatedAccent : ink,
      surface,
      3.0,
      ink,
    ),
  };

  // Preserve locked and manually overridden tokens strictly.
  const protectedSet = new Set<SemanticTokenKey>([
    ...(input.lockedTokens || []),
    ...(input.manualOverrides || []),
  ]);
  const preservedKeys: SemanticTokenKey[] = [];
  const tokens: SemanticThemeTokens = { ...generated };
  if (input.currentTokens) {
    for (const key of SEMANTIC_TOKEN_KEYS) {
      if (protectedSet.has(key) && input.currentTokens[key]) {
        tokens[key] = normalizeHex(input.currentTokens[key], generated[key]);
        preservedKeys.push(key);
      }
    }
  }

  // If readability protection is enabled, adjust eligible UNLOCKED tokens first.
  if (protect) {
    if (!protectedSet.has('ink') && contrastRatio(tokens.ink, tokens.surface) < 4.5) {
      tokens.ink = ensureContrast(tokens.ink, tokens.surface, 4.5, isDark ? '#F8FAFC' : '#0F172A');
    }
    if (!protectedSet.has('muted') && contrastRatio(tokens.muted, tokens.surface) < 4.5) {
      tokens.muted = deriveMutedInk(tokens.ink, tokens.surface);
    }
    if (!protectedSet.has('onAccent') && contrastRatio(tokens.onAccent, tokens.accent) < 4.5) {
      tokens.onAccent = pickAccessibleForeground(tokens.accent, [tokens.ink, tokens.surface], 4.5);
    }
    if (!protectedSet.has('focusRing') && contrastRatio(tokens.focusRing, tokens.surface) < 3.0) {
      tokens.focusRing = ensureContrast(
        contrastRatio(tokens.accent, tokens.surface) >= 3.0 ? tokens.accent : tokens.ink,
        tokens.surface,
        3.0,
        tokens.ink,
      );
    }
    if (!protectedSet.has('borderStrong') && contrastRatio(tokens.borderStrong, tokens.surface) < 3.0) {
      tokens.borderStrong = ensureContrast(tokens.borderStrong, tokens.surface, 3.0, tokens.ink);
    }
    if (!protectedSet.has('accentHover')) {
      tokens.accentHover = deriveHoverAccent(tokens.accent, tokens.surface);
    }
  }

  const conflicts = detectLockedConflicts(tokens, protectedSet);

  const vizHues = style === 'monochrome'
    ? [baseH, baseH, baseH, baseH, baseH, baseH]
    : [base.H, base.H + 38, base.H + 165, base.H + 210, base.H + 295, base.H + 115];
  const vizPalette = vizHues.map((vh, idx) => {
    const raw =
      idx === 0
        ? tokens.accent
        : oklchToHex(
            clamp(isDark ? 0.72 - idx * 0.03 : 0.46 + (idx % 2) * 0.08, 0.3, 0.8),
            clamp(style === 'monochrome' ? 0.03 : Math.max(0.11, base.C * 0.82), 0.02, 0.2),
            vh + (seed === 1 ? 0 : idx * 7),
          );
    return ensureContrast(raw, tokens.surface, 3.2, tokens.ink);
  });

  return {
    tokens,
    vizPalette,
    paletteConfig: {
      primaryColor: primaryHex,
      style,
      mode,
      seed,
    },
    conflicts,
    preservedKeys,
  };
}

/**
 * Applies a coordinated Simple-mode change while respecting locks and manual overrides.
 */
export function applyLinkedColorEdit(
  theme: ThemeConfig,
  control: 'background' | 'mainText' | 'secondaryText' | 'primary' | 'cards' | 'decorations',
  hex: string,
  matchRelated = true,
): { theme: ThemeConfig; modifiedRoles: SemanticTokenKey[] } {
  const color = normalizeHex(hex);
  const protectedSet = new Set<SemanticTokenKey>([
    ...(theme.lockedTokens || []),
    ...(theme.manualOverrides || []),
  ]);
  const nextTokens: SemanticThemeTokens = { ...theme.tokens };
  const modifiedRoles: SemanticTokenKey[] = [];
  const isDark = relativeLuminance(control === 'background' ? color : nextTokens.surface) < 0.22;

  const setIfAllowed = (key: SemanticTokenKey, value: string, force = false) => {
    if (!force && protectedSet.has(key)) return;
    nextTokens[key] = normalizeHex(value);
    modifiedRoles.push(key);
  };

  switch (control) {
    case 'background': {
      setIfAllowed('surface', color, true);
      if (matchRelated) {
        const bgShift = isDark ? '#000000' : mixHex(color, '#121212', 0.92);
        setIfAllowed('background', isDark ? mixHex(color, '#000000', 0.78) : bgShift);
        setIfAllowed('surfaceSoft', isDark ? mixHex(color, '#FFFFFF', 0.93) : mixHex(color, nextTokens.border, 0.65));
        setIfAllowed('surfaceElevated', isDark ? mixHex(color, '#FFFFFF', 0.88) : mixHex('#FFFFFF', color, 0.7));
      }
      break;
    }
    case 'mainText':
      setIfAllowed('ink', color, true);
      if (matchRelated) {
        setIfAllowed('muted', deriveMutedInk(color, nextTokens.surface));
      }
      break;
    case 'secondaryText':
      setIfAllowed('muted', color, true);
      break;
    case 'primary':
      setIfAllowed('accent', color, true);
      if (matchRelated) {
        setIfAllowed('accentHover', deriveHoverAccent(color, nextTokens.surface));
        setIfAllowed('onAccent', pickAccessibleForeground(color, [nextTokens.ink, nextTokens.surface], 4.5));
        setIfAllowed('selection', mixHex(color, nextTokens.surface, isDark ? 0.55 : 0.28));
        setIfAllowed('focusRing', ensureContrast(deriveAccentInk(color, nextTokens.ink, nextTokens.surface), nextTokens.surface, 3.0, nextTokens.ink));
      }
      break;
    case 'cards':
      setIfAllowed('surfaceSoft', color, true);
      if (matchRelated) {
        setIfAllowed('surfaceElevated', isDark ? mixHex(color, '#FFFFFF', 0.90) : mixHex('#FFFFFF', color, 0.62));
      }
      break;
    case 'decorations':
      setIfAllowed('selection', color, true);
      break;
  }

  return {
    theme: {
      ...theme,
      cream: nextTokens.surface,
      black: nextTokens.ink,
      orange: nextTokens.accent,
      border: nextTokens.border,
      tokens: nextTokens,
    },
    modifiedRoles,
  };
}

export function convertPaletteMode(
  theme: ThemeConfig,
  targetMode: 'light' | 'dark',
  protectReadability = true,
): SmartPaletteResult {
  const prevStyle = theme.paletteConfig?.style || 'professional';
  const nextStyle: PaletteStyleId =
    targetMode === 'dark'
      ? (prevStyle === 'minimal' || prevStyle === 'monochrome' || prevStyle === 'vibrant' || prevStyle === 'pastel' || prevStyle === 'editorial' ? prevStyle : 'dark')
      : (prevStyle === 'dark' ? 'professional' : prevStyle);
  return generateSmartPalette({
    primaryColor: theme.paletteConfig?.primaryColor || theme.tokens.accent,
    style: nextStyle,
    mode: targetMode,
    seed: theme.paletteConfig?.seed ?? 1,
    currentTokens: theme.tokens,
    lockedTokens: theme.lockedTokens,
    manualOverrides: theme.manualOverrides,
    protectReadability,
  });
}
