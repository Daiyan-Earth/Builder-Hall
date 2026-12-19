/**
 * Pure escaping, sanitization, and URL-safety utilities for Kinetic Deck Studio.
 */

export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

export const uid = (p = 'el'): string =>
  `${p}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

export const deepClone = <T>(o: T): T => JSON.parse(JSON.stringify(o));

export const escHtml = (s: unknown): string =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export function sanitizeSafeHref(raw: unknown): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  try {
    const base = typeof location !== 'undefined' && location.href ? location.href : 'https://example.invalid/';
    const u = new URL(s, base);
    if (u.protocol === 'https:' || u.protocol === 'http:' || u.protocol === 'mailto:') {
      return u.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function sanitizeSafeColor(raw: unknown): string {
  const s = String(raw || '').trim();
  if (/^#[0-9a-fA-F]{3,8}$/.test(s)) return s;
  if (/^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(\s*,\s*[0-9.]+)?\s*\)$/i.test(s)) return s;
  if (/^[a-zA-Z]{3,20}$/.test(s)) return s;
  return '';
}

export function sanitizeSafeFontSize(raw: unknown): string {
  const s = String(raw || '').trim();
  return /^\d+(\.\d+)?(px|em|rem|%)$/.test(s) ? s : '';
}

export function hexToRgba(hex: string, alphaPct: number): string {
  const h = String(hex || '#121212').trim();
  const clean = /^#[0-9a-fA-F]{6}$/.test(h) ? h.slice(1) : '121212';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${(clamp(Number(alphaPct), 1, 100) / 100).toFixed(2)})`;
}

export function safeImgSrc(raw: unknown): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (s.startsWith('data:image/')) return s;
  if (s.startsWith('blob:')) return s;
  try {
    const u = new URL(s);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : '';
  } catch {
    return '';
  }
}

export function toEmbedUrl(raw: unknown): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    return '';
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
  const host = u.hostname.replace(/^www\./, '').toLowerCase();
  if (host === 'youtube.com' || host === 'm.youtube.com') {
    if (u.pathname === '/watch' && u.searchParams.get('v')) {
      return `https://www.youtube.com/embed/${encodeURIComponent(u.searchParams.get('v')!)}`;
    }
    const m = u.pathname.match(/^\/(embed|shorts)\/([^/?#]+)/);
    if (m) return `https://www.youtube.com/embed/${encodeURIComponent(m[2])}`;
  }
  if (host === 'youtu.be') {
    const id = u.pathname.replace(/^\//, '').split('/')[0];
    if (id) return `https://www.youtube.com/embed/${encodeURIComponent(id)}`;
  }
  if (host === 'vimeo.com') {
    const m = u.pathname.match(/^\/(\d+)/);
    if (m) return `https://player.vimeo.com/video/${m[1]}`;
  }
  return u.toString();
}

export function embedSandbox(url: unknown): string {
  let host = '';
  try {
    host = new URL(String(url || '')).hostname.toLowerCase();
  } catch {
    return 'allow-scripts allow-same-origin';
  }
  if (/(^|\.)(youtube\.com|youtube-nocookie\.com|vimeo\.com)$/.test(host)) {
    return 'allow-scripts allow-same-origin allow-presentation';
  }
  return 'allow-scripts allow-same-origin';
}

const INLINE_MAP: Record<string, string> = {
  B: 'b',
  STRONG: 'b',
  I: 'i',
  EM: 'i',
  U: 'u',
  MARK: 'mark',
  S: 's',
  STRIKE: 's',
  DEL: 's',
  SUB: 'sub',
  SUP: 'sup',
  CODE: 'code',
};

const BLOCK_TAGS = new Set(['UL', 'OL', 'LI']);

function fallbackSanitizeRichHtml(html: string): string {
  // Pure JS allowlist sanitizer for non-DOM environments (unit tests / SSR).
  const withoutDangerous = html
    .replace(/<(script|style|iframe|object|embed|svg|math)[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<(script|style|iframe|object|embed|svg|math)[^>]*\/?>/gi, '');

  return withoutDangerous.replace(/<(\/?)([a-zA-Z0-9]+)([^>]*)>/g, (_full, slash: string, rawTag: string, attrs: string) => {
    const tag = rawTag.toUpperCase();
    if (tag === 'BR') return slash ? '' : '<br>';
    if (tag in INLINE_MAP) {
      return `<${slash}${INLINE_MAP[tag]}>`;
    }
    if (BLOCK_TAGS.has(tag)) {
      return `<${slash}${tag.toLowerCase()}>`;
    }
    if (tag === 'A') {
      if (slash) return '</a>';
      const hrefMatch = attrs.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      const rawHref = hrefMatch ? (hrefMatch[1] ?? hrefMatch[2] ?? hrefMatch[3] ?? '') : '';
      const safe = sanitizeSafeHref(rawHref);
      if (!safe) return '';
      return `<a href="${safe.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}" target="_blank" rel="noopener noreferrer">`;
    }
    if (tag === 'SPAN') {
      if (slash) return '</span>';
      const styleMatch = attrs.match(/\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
      const styleStr = styleMatch ? (styleMatch[1] ?? styleMatch[2] ?? '') : '';
      const safeCss: string[] = [];
      const colMatch = styleStr.match(/(?:^|;)\s*color\s*:\s*([^;]+)/i);
      const fsMatch = styleStr.match(/(?:^|;)\s*font-size\s*:\s*([^;]+)/i);
      const col = colMatch ? sanitizeSafeColor(colMatch[1]) : '';
      const fs = fsMatch ? sanitizeSafeFontSize(fsMatch[1]) : '';
      if (col) safeCss.push(`color:${col}`);
      if (fs) safeCss.push(`font-size:${fs}`);
      return safeCss.length ? `<span style="${safeCss.join(';')}">` : '<span>';
    }
    return '';
  });
}

export function sanitizeRichHtml(html: unknown): string {
  const s = String(html ?? '');
  if (!s) return '';
  if (typeof DOMParser === 'undefined') {
    return fallbackSanitizeRichHtml(s);
  }
  const doc = new DOMParser().parseFromString(s, 'text/html');
  const walk = (node: Node): string => {
    if (node.nodeType === 3) return escHtml(node.textContent || '');
    if (node.nodeType !== 1) return '';
    const el = node as HTMLElement;
    const tag = el.tagName.toUpperCase();
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'IFRAME' || tag === 'OBJECT' || tag === 'EMBED') return '';
    if (tag === 'BR') return '<br>';
    let inner = '';
    el.childNodes.forEach(ch => {
      inner += walk(ch);
    });
    if (tag === 'DIV' || tag === 'P') {
      return inner ? (el.previousSibling ? '<br>' + inner : inner) : '';
    }
    if (INLINE_MAP[tag]) {
      const t = INLINE_MAP[tag];
      return `<${t}>${inner}</${t}>`;
    }
    if (BLOCK_TAGS.has(tag)) {
      const t = tag.toLowerCase();
      return `<${t}>${inner}</${t}>`;
    }
    if (tag === 'A') {
      const href = sanitizeSafeHref(el.getAttribute('href'));
      if (!href) return inner;
      const escHref = href.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
      return `<a href="${escHref}" target="_blank" rel="noopener noreferrer">${inner}</a>`;
    }
    if (tag === 'SPAN') {
      const st = el.style;
      let out = inner;
      const safeCss: string[] = [];
      const col = sanitizeSafeColor(st?.color);
      const fs = sanitizeSafeFontSize(st?.fontSize);
      if (col) safeCss.push(`color:${col}`);
      if (fs) safeCss.push(`font-size:${fs}`);
      if (safeCss.length) out = `<span style="${safeCss.join(';')}">${out}</span>`;
      if (st?.backgroundColor && st.backgroundColor !== 'transparent') out = `<mark>${out}</mark>`;
      if (st?.textDecorationLine?.includes('underline') || st?.textDecoration?.includes('underline')) out = `<u>${out}</u>`;
      if (st?.fontStyle === 'italic') out = `<i>${out}</i>`;
      if (st?.fontWeight === 'bold' || Number(st?.fontWeight) >= 700) out = `<b>${out}</b>`;
      return out;
    }
    return inner;
  };
  let res = '';
  doc.body.childNodes.forEach(ch => {
    res += walk(ch);
  });
  return res;
}

export const HAS_RICH_TAG_RE = /<(b|strong|i|em|u|mark|s|strike|del|ul|ol|li|sub|sup|a|span|code)\b/i;
