// Compare only authored data. Never serialize preview runtime or editor selections.
export function componentDraftKey({name, width, height, title, subtitle, variables, elements}: {
  name: string, width: number, height: number, title?: string, subtitle?: string,
  variables: unknown[], elements: unknown[]
}) {
  return JSON.stringify([name, width, height, title, subtitle, variables, elements]);
}

export function needsDraftConfirmation(changed: boolean, replacing: boolean, populated: boolean) {
  return changed || (replacing && populated);
}

export function themeDestinations(saved: boolean, applied: boolean, available: boolean) {
  const library = !available ? 'Library unavailable' : saved ? 'Saved in My themes' : 'Not saved in My themes';
  return library + (applied ? ' · Applied to deck' : ' · Not applied to deck');
}

export function showWelcome(fresh: boolean, desktop: boolean, deepLink: boolean, dismissed: boolean) {
  return fresh && desktop && !deepLink && !dismissed;
}

// File readiness is independent of the sandboxed preview's load and retry cycle.
export function exportFileState(state: 'blocked' | 'building' | 'failed' | 'ready', filename = '', size = '') {
  if (state === 'ready' && filename && size) return { filename, size, disabled: false, label:'Download HTML' };
  const pending = state === 'building';
  return {
    filename:'', disabled:true, label:pending ? 'Preparing…' : 'Export Blocked',
    size:pending ? 'Measuring...' : state === 'blocked' ? 'Blocked' : 'Unavailable',
  };
}
