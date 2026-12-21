import type { SemanticTokenKey, ThemeConfig } from '../../theme.ts';

export function cloneThemeSnapshot<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/**
 * Deterministic structural key for comparing two drafts cleanly without
 * including transient UI state (selection, panel, mode, or preview slide).
 */
export function themeSnapshotKey(theme: ThemeConfig | null | undefined): string {
  if (!theme) return '';
  const clean: Record<string, unknown> = {
    id: theme.id || '',
    name: theme.name || '',
    cream: theme.cream,
    black: theme.black,
    orange: theme.orange,
    border: theme.border,
    radius: theme.radius,
    shadow: theme.shadow,
    pattern: theme.pattern,
    tokens: theme.tokens,
    customPattern: theme.customPattern || null,
    vizPalette: theme.vizPalette || null,
    lockedTokens: theme.lockedTokens || [],
    manualOverrides: theme.manualOverrides || [],
    paletteConfig: theme.paletteConfig || null,
    canvas: theme.canvas || null,
    layoutGrid: theme.layoutGrid || null,
    decorations: theme.decorations || [],
    motion: theme.motion || null,
    typography: theme.typography || null,
    geometry: theme.geometry || null,
    fx: theme.fx || '',
  };
  return JSON.stringify(clean);
}

export interface DraftSession {
  draft: ThemeConfig;
  savedSnapshot: ThemeConfig;
  appliedSnapshot: ThemeConfig;
  savedKey: string;
  appliedKey: string;
}

export function createDraftSession(
  initialTheme: ThemeConfig,
  savedTheme?: ThemeConfig | null,
): DraftSession {
  const draft = cloneThemeSnapshot(initialTheme);
  const appliedSnapshot = cloneThemeSnapshot(initialTheme);
  const savedSnapshot = cloneThemeSnapshot(savedTheme || initialTheme);
  return {
    draft,
    savedSnapshot,
    appliedSnapshot,
    savedKey: themeSnapshotKey(savedSnapshot),
    appliedKey: themeSnapshotKey(appliedSnapshot),
  };
}

export function isDraftDirtyVsSaved(session: DraftSession): boolean {
  return themeSnapshotKey(session.draft) !== session.savedKey;
}

export function isDraftDirtyVsApplied(session: DraftSession): boolean {
  return themeSnapshotKey(session.draft) !== session.appliedKey;
}

export function hasUnsavedChanges(session: DraftSession): boolean {
  return isDraftDirtyVsSaved(session) && isDraftDirtyVsApplied(session);
}

export function markDraftSaved(session: DraftSession, savedTheme?: ThemeConfig): void {
  const snap = cloneThemeSnapshot(savedTheme || session.draft);
  session.savedSnapshot = snap;
  session.savedKey = themeSnapshotKey(snap);
}

export function markDraftApplied(session: DraftSession, appliedTheme?: ThemeConfig): void {
  const snap = cloneThemeSnapshot(appliedTheme || session.draft);
  session.appliedSnapshot = snap;
  session.appliedKey = themeSnapshotKey(snap);
}

export function recordManualOverride(draft: ThemeConfig, key: SemanticTokenKey): void {
  const next = new Set(draft.manualOverrides || []);
  next.add(key);
  draft.manualOverrides = Array.from(next);
}

export function clearManualOverride(draft: ThemeConfig, key: SemanticTokenKey): void {
  if (!draft.manualOverrides?.length) return;
  draft.manualOverrides = draft.manualOverrides.filter((k) => k !== key);
}

export function listProtectedTokens(draft: ThemeConfig): SemanticTokenKey[] {
  return Array.from(new Set([...(draft.lockedTokens || []), ...(draft.manualOverrides || [])]));
}

export function clearAllOverridesAndLocks(draft: ThemeConfig): SemanticTokenKey[] {
  const cleared = listProtectedTokens(draft);
  draft.lockedTokens = [];
  draft.manualOverrides = [];
  return cleared;
}
