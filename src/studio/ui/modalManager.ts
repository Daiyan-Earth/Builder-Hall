// A layer owns keyboard dismissal and the original opener. Keep ancestor
// containers interactive so a dialog may live inside another dialog.
type Options = {
  escape: () => void;
  initial?: HTMLElement | null;
  opener?: HTMLElement | null;
  label?: string;
};
type Layer = Options & { root: HTMLElement };
const layers: Layer[] = [];
const isolated = new Set<HTMLElement>();
export const activeDialog = () => layers.at(-1)?.root;

function isolate() {
  for (const el of isolated) el.inert = false;
  isolated.clear();
  let child = activeDialog();
  document.body.classList.toggle('studio-dialog-open', !!child);
  while (child && child !== document.body && child.parentElement) {
    for (const sibling of child.parentElement.children) {
      if (sibling === child || !(sibling instanceof HTMLElement) || sibling.inert ||
          sibling.matches('script,style,link,#studio-toast')) continue;
      sibling.inert = true;
      isolated.add(sibling);
    }
    child = child.parentElement;
  }
}

function available(el?: HTMLElement | null): el is HTMLElement {
  return !!el?.isConnected && !el.closest('[inert],[hidden]') && !el.matches(':disabled') &&
    !!el.getClientRects().length && getComputedStyle(el).visibility === 'visible';
}
function stops(root: HTMLElement) {
  return Array.from(root.querySelectorAll<HTMLElement>(
    'a[href],button,input,select,textarea,iframe,summary,[tabindex],[contenteditable=true]'
  )).filter(el => el.tabIndex >= 0 && available(el));
}

export function nextChoice(key: string, index: number, length: number, vertical: boolean) {
  if (index < 0 || index >= length) return null;
  if (key === 'Home') return 0;
  if (key === 'End') return length - 1;
  if (key === 'ArrowRight' || (vertical && key === 'ArrowDown')) return (index + 1) % length;
  if (key === 'ArrowLeft' || (vertical && key === 'ArrowUp')) return (index + length - 1) % length;
  return null;
}

function onKey(event: KeyboardEvent) {
  const layer = layers.at(-1);
  if (!layer || event.isComposing || event.defaultPrevented) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    event.stopImmediatePropagation();
    if (!event.repeat && !document.body.inert) layer.escape();
    return;
  }
  const target = event.target;
  if (target instanceof HTMLButtonElement && !event.altKey && !event.ctrlKey && !event.metaKey) {
    const group = target.closest('[role=tablist],[role=radiogroup]');
    if (group && target.matches('[role=tab],[role=radio]')) {
      const choices = Array.from(group.querySelectorAll<HTMLButtonElement>('button[role=tab],button[role=radio]')).filter(available);
      const index = choices.indexOf(target);
      const next = nextChoice(event.key, index, choices.length, target.matches('[role=radio]'));
      if (next !== null) {
        event.preventDefault();
        choices[next].focus();
        choices[next].click();
        return;
      }
    }
  }
  if (event.key !== 'Tab') return;
  const items = stops(layer.root);
  const index = items.findIndex(item => item === document.activeElement);
  if (index < 0 || (event.shiftKey ? index === 0 : index === items.length - 1)) {
    event.preventDefault();
    ((event.shiftKey ? items.at(-1) : items[0]) || layer.root).focus();
  }
}

function redirectFocus(e: FocusEvent) {
  const root = activeDialog();
  if (root && e.target instanceof Node && !root.contains(e.target)) (stops(root)[0] || root).focus();
}

export function openDialog(root: HTMLElement, options: Options) {
  if (layers.some(layer => layer.root === root)) return;
  const opener = options.opener ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
  if (!layers.length) {
    window.addEventListener('keydown', onKey, true);
    document.addEventListener('focusin', redirectFocus, true);
  }
  layers.push({ ...options, root, opener });
  if (!root.hasAttribute('role')) root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  if (options.label) root.setAttribute('aria-label', options.label);
  root.tabIndex = -1;
  isolate();
  (available(options.initial) ? options.initial : stops(root)[0] || root).focus();
}

export function closeDialog(root: HTMLElement) {
  const index = layers.findIndex(layer => layer.root === root);
  if (index < 0) return;
  const [{opener}] = layers.splice(index);
  if (!layers.length) {
    window.removeEventListener('keydown', onKey, true);
    document.removeEventListener('focusin', redirectFocus, true);
  }
  isolate();
  const parent = activeDialog();
  function restore() {
    if (activeDialog() !== parent) return;
    if (available(opener) && (!parent || parent.contains(opener))) opener.focus();
    else if (parent) (stops(parent)[0] || parent).focus();
    else document.getElementById('btn-deck-library')?.focus();
  }
  // Deck switches hold body.inert until the transaction finishes.
  if (document.body.inert) requestAnimationFrame(restore);
  else restore();
}

export function disposeDialogs() {
  if (layers.length) closeDialog(layers[0].root);
}
