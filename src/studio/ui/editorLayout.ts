export const destinations = [
  { name: 'Insert', sections: { text: 'Text', elements: 'Shapes', media: 'Media', flowchart: 'Flowchart' } },
  { name: 'Components', sections: { blocks: 'Interactive', components: 'My components' } },
  { name: 'Data', sections: { charts: 'Charts', graphs: 'Graphs' } },
  { name: 'Design', sections: { theme: 'Design' } },
  { name: 'Slides', sections: { templates: 'Slides' } },
  { name: 'Layers', sections: { layers: 'Layers' } },
  { name: 'Variables', sections: { vars: 'Variables' } },
  { name: 'Help', sections: { help: 'Help' } },
];

export function destinationFor(key: string) {
  return destinations.find(group => Object.hasOwn(group.sections, key));
}

export function saveLabel(failed: boolean, saving: boolean, queued: boolean, saved: boolean) {
  if (failed) return 'Save failed';
  if (queued) return 'Unsaved changes';
  if (saving) return 'Saving…';
  return saved ? 'Saved locally' : 'Ready';
}

export function selectionPlacement(box: DOMRect, canvas: DOMRect, width: number, height: number) {
  const center = box.left + box.width / 2 - canvas.left;
  const left = Math.max(6, Math.min(center - width / 2, canvas.width - width - 6));
  const above = box.top - canvas.top - height - 12;
  const below = box.bottom - canvas.top + 42;
  const limit = canvas.height - height - 54;
  // Avoid the rotation handle below the selection and the navigation row below.
  const top = above >= 6 ? above : below <= limit ? below : 6;
  return { left, top: Math.max(6, Math.min(top, limit)), opensUp: top > canvas.height / 2 };
}

export function panelTransition(previous: number, width: number, inspector: boolean, automatic: boolean) {
  const threshold = inspector ? 1400 : 961;
  if (width < threshold && (previous >= threshold || (previous > 960 && width <= 960))) return 'collapse';
  if (automatic && width >= threshold) return 'restore';
  return 'keep';
}

export function selectionActions(items: {type: string, locked?: boolean}[]) {
  const multi = items.length > 1;
  const locked = items.every(item => item.locked);
  const reusable = items.some(item => ['text','rect','circle','shape','divider','image','triangle'].includes(item.type));
  return { multi, locked, reusable, exportable: items.length === 1 };
}

// Control groups are ordered from essential to advanced. Keep the selection badge.
export function overflowIndex(rightEdges: number[], limit: number) {
  return rightEdges.findIndex((edge, index) => index > 0 && edge > limit + 0.5);
}
