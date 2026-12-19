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

function stripControlChars(s: string): string {
  return s.replace(/[\u0000-\u001F\u007F]/g, '');
}

export function sanitizeSafeHref(raw: unknown): string {
  const s = stripControlChars(String(raw || '')).trim();
  if (!s) return '';
  // Guard against obfuscated schemes like "java\tscript:" after whitespace removal.
  const compact = s.replace(/\s+/g, '').toLowerCase();
  if (compact.startsWith('javascript:') || compact.startsWith('vbscript:') || compact.startsWith('data:')) {
    return '';
  }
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
  const s = stripControlChars(String(raw || '')).trim();
  if (/^#[0-9a-fA-F]{3,8}$/.test(s)) return s;
  if (/^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(\s*,\s*(?:0|1|0?\.\d+))?\s*\)$/i.test(s)) return s;
  if (/^var\(\s*--[a-zA-Z0-9-]+(?:\s*,\s*#[0-9a-fA-F]{3,8})?\s*\)$/.test(s)) return s;
  if (/^[a-zA-Z]{3,20}$/.test(s)) return s;
  return '';
}

export function sanitizeSafeFontSize(raw: unknown): string {
  const s = stripControlChars(String(raw || '')).trim();
  return /^\d+(\.\d+)?(px|em|rem|%)$/.test(s) ? s : '';
}

export function sanitizeSafeCssFilter(raw: unknown): string {
  const s = stripControlChars(String(raw || 'none')).trim();
  if (!s || s === 'none') return 'none';
  // Allow only standard CSS filter functions with numeric/unit arguments.
  const ok = /^(?:(?:blur|brightness|contrast|grayscale|hue-rotate|invert|opacity|saturate|sepia)\(\s*[-+]?\d*\.?\d+(?:px|deg|%|rad)?\s*\)\s*)+$/i.test(s);
  return ok ? s : 'none';
}

export function sanitizeSafeObjectPos(raw: unknown): string {
  const s = stripControlChars(String(raw || '50% 50%')).trim();
  const ok = /^(?:left|center|right|top|bottom|\d{1,3}(?:\.\d+)?%)(?:\s+(?:left|center|right|top|bottom|\d{1,3}(?:\.\d+)?%))?$/i.test(s);
  return ok ? s : '50% 50%';
}

export function hexToRgba(hex: string, alphaPct: number): string {
  const h = String(hex || '#121212').trim();
  const clean = /^#[0-9a-fA-F]{6}$/.test(h)
    ? h.slice(1)
    : /^#[0-9a-fA-F]{3}$/.test(h)
      ? `${h[1]}${h[1]}${h[2]}${h[2]}${h[3]}${h[3]}`
      : '121212';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const pct = Number.isFinite(Number(alphaPct)) ? clamp(Number(alphaPct), 0, 100) : 100;
  return `rgba(${r},${g},${b},${(pct / 100).toFixed(2)})`;
}

export function safeImgSrc(raw: unknown): string {
  const s = stripControlChars(String(raw || '')).trim();
  if (!s) return '';
  if (/^data:image\/(?:png|jpeg|jpg|gif|webp);/i.test(s)) return s;
  if (s.startsWith('blob:')) return s;
  try {
    const u = new URL(s);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : '';
  } catch {
    return '';
  }
}

const YOUTUBE_ID_RE = /^[a-zA-Z0-9_-]{6,20}$/;
const VIMEO_ID_RE = /^\d{4,16}$/;

export interface EmbedClassification {
  allowed: boolean;
  provider: 'youtube' | 'vimeo' | 'external' | 'blocked';
  embedUrl: string;
  safeLink: string;
}

export function classifyEmbedUrl(raw: unknown): EmbedClassification {
  const s = stripControlChars(String(raw || '')).trim();
  if (!s) return { allowed: false, provider: 'blocked', embedUrl: '', safeLink: '' };
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    return { allowed: false, provider: 'blocked', embedUrl: '', safeLink: '' };
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') {
    return { allowed: false, provider: 'blocked', embedUrl: '', safeLink: '' };
  }
  const host = u.hostname.replace(/^www\./, '').toLowerCase();
  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
    let vid = '';
    if (u.pathname === '/watch') vid = u.searchParams.get('v') || '';
    else {
      const m = u.pathname.match(/^\/(?:embed|shorts)\/([^/?#]+)/);
      if (m) vid = m[1];
    }
    if (vid && YOUTUBE_ID_RE.test(vid)) {
      const embedUrl = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(vid)}`;
      return { allowed: true, provider: 'youtube', embedUrl, safeLink: `https://www.youtube.com/watch?v=${encodeURIComponent(vid)}` };
    }
  }
  if (host === 'youtu.be') {
    const id = u.pathname.replace(/^\//, '').split('/')[0] || '';
    if (id && YOUTUBE_ID_RE.test(id)) {
      const embedUrl = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}`;
      return { allowed: true, provider: 'youtube', embedUrl, safeLink: `https://www.youtube.com/watch?v=${encodeURIComponent(id)}` };
    }
  }
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const m = u.pathname.match(/^\/(?:video\/)?(\d+)/);
    if (m && VIMEO_ID_RE.test(m[1])) {
      const embedUrl = `https://player.vimeo.com/video/${m[1]}`;
      return { allowed: true, provider: 'vimeo', embedUrl, safeLink: `https://vimeo.com/${m[1]}` };
    }
  }
  // Only allowlisted YouTube/Vimeo URLs embed inline; other HTTPS URLs downgrade to a safe external link card.
  return {
    allowed: false,
    provider: 'external',
    embedUrl: '',
    safeLink: u.protocol === 'https:' ? u.toString() : '',
  };
}

export function toEmbedUrl(raw: unknown): string {
  const info = classifyEmbedUrl(raw);
  return info.allowed ? info.embedUrl : '';
}

export function embedSandbox(url: unknown): string {
  const info = classifyEmbedUrl(url);
  if (info.allowed && (info.provider === 'youtube' || info.provider === 'vimeo')) {
    return 'allow-scripts allow-presentation';
  }
  return 'allow-scripts';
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
const DROP_SUBTREE_TAGS = new Set([
  'SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'SVG', 'MATH',
  'LINK', 'META', 'BASE', 'FORM', 'INPUT', 'TEXTAREA', 'SELECT',
  'BUTTON', 'TEMPLATE', 'NOSCRIPT', 'HEAD', 'TITLE',
]);

function extractSafeAttr(attrs: string, name: string): string {
  const lower = name.toLowerCase();
  let i = 0;
  while (i < attrs.length) {
    while (i < attrs.length && /\s/.test(attrs[i])) i++;
    const nameStart = i;
    while (i < attrs.length && /[^\s=/>]/.test(attrs[i])) i++;
    const key = attrs.slice(nameStart, i).toLowerCase();
    while (i < attrs.length && /\s/.test(attrs[i])) i++;
    let val = '';
    if (attrs[i] === '=') {
      i++;
      while (i < attrs.length && /\s/.test(attrs[i])) i++;
      if (attrs[i] === '"' || attrs[i] === "'") {
        const q = attrs[i++];
        const vStart = i;
        while (i < attrs.length && attrs[i] !== q) i++;
        val = attrs.slice(vStart, i);
        if (attrs[i] === q) i++;
      } else {
        const vStart = i;
        while (i < attrs.length && !/[\s>]/.test(attrs[i])) i++;
        val = attrs.slice(vStart, i);
      }
    }
    if (key === lower) return val;
  }
  return '';
}

function decodeBasicEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);?/gi, (_, h: string) => {
      const code = parseInt(h, 16);
      return Number.isFinite(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);?/g, (_, d: string) => {
      const code = parseInt(d, 10);
      return Number.isFinite(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>');
}

function fallbackSanitizeRichHtml(html: string): string {
  // Deterministic character-level state machine for non-DOM environments (SSR / unit tests).
  // Drops forbidden element subtrees completely, balances allowed tags, and escapes all text.
  let out = '';
  const dropStack: string[] = [];
  const openStack: string[] = [];
  let i = 0;
  while (i < html.length) {
    const lt = html.indexOf('<', i);
    if (lt === -1) {
      if (!dropStack.length) out += escHtml(html.slice(i));
      break;
    }
    if (lt > i && !dropStack.length) {
      out += escHtml(html.slice(i, lt));
    }
    // Skip HTML comments safely.
    if (html.startsWith('<!--', lt)) {
      const endComment = html.indexOf('-->', lt + 4);
      i = endComment === -1 ? html.length : endComment + 3;
      continue;
    }
    // Find closing '>' respecting quoted attribute values.
    let gt = lt + 1;
    let quote = '';
    while (gt < html.length) {
      const ch = html[gt];
      if (quote) {
        if (ch === quote) quote = '';
      } else if (ch === '"' || ch === "'") {
        quote = ch;
      } else if (ch === '>') {
        break;
      }
      gt++;
    }
    if (gt >= html.length) {
      if (!dropStack.length) out += escHtml(html.slice(lt));
      break;
    }
    const rawInside = html.slice(lt + 1, gt).trim();
    i = gt + 1;
    const isClose = rawInside.startsWith('/');
    const isSelfClose = rawInside.endsWith('/');
    const body = (isClose ? rawInside.slice(1) : isSelfClose ? rawInside.slice(0, -1) : rawInside).trim();
    const mName = body.match(/^([a-zA-Z][a-zA-Z0-9]*)/);
    if (!mName) continue;
    const tag = mName[1].toUpperCase();
    const attrs = body.slice(mName[1].length);

    if (DROP_SUBTREE_TAGS.has(tag)) {
      if (isClose) {
        const idx = dropStack.lastIndexOf(tag);
        if (idx !== -1) dropStack.length = idx;
      } else if (!isSelfClose && tag !== 'LINK' && tag !== 'META' && tag !== 'BASE' && tag !== 'INPUT') {
        dropStack.push(tag);
      }
      continue;
    }
    if (dropStack.length) continue;

    if (tag === 'BR') {
      if (!isClose) out += '<br>';
      continue;
    }
    if (tag === 'DIV' || tag === 'P') {
      if (isClose && out && !out.endsWith('<br>')) out += '<br>';
      continue;
    }
    if (tag in INLINE_MAP) {
      const mapped = INLINE_MAP[tag];
      if (isClose) {
        const idx = openStack.lastIndexOf(mapped);
        if (idx !== -1) {
          out += `</${mapped}>`;
          openStack.splice(idx, 1);
        }
      } else {
        out += `<${mapped}>`;
        openStack.push(mapped);
      }
      continue;
    }
    if (BLOCK_TAGS.has(tag)) {
      const mapped = tag.toLowerCase();
      if (isClose) {
        const idx = openStack.lastIndexOf(mapped);
        if (idx !== -1) {
          out += `</${mapped}>`;
          openStack.splice(idx, 1);
        }
      } else {
        out += `<${mapped}>`;
        openStack.push(mapped);
      }
      continue;
    }
    if (tag === 'A') {
      if (isClose) {
        const idx = openStack.lastIndexOf('a');
        if (idx !== -1) {
          out += '</a>';
          openStack.splice(idx, 1);
        }
      } else {
        const rawHref = decodeBasicEntities(extractSafeAttr(attrs, 'href'));
        const safe = sanitizeSafeHref(rawHref);
        if (safe) {
          out += `<a href="${escHtml(safe)}" target="_blank" rel="noopener noreferrer">`;
          openStack.push('a');
        }
      }
      continue;
    }
    if (tag === 'SPAN') {
      if (isClose) {
        const idx = openStack.lastIndexOf('span');
        if (idx !== -1) {
          out += '</span>';
          openStack.splice(idx, 1);
        }
      } else {
        const styleStr = decodeBasicEntities(extractSafeAttr(attrs, 'style'));
        const safeCss: string[] = [];
        const colMatch = styleStr.match(/(?:^|;)\s*color\s*:\s*([^;]+)/i);
        const fsMatch = styleStr.match(/(?:^|;)\s*font-size\s*:\s*([^;]+)/i);
        const col = colMatch ? sanitizeSafeColor(colMatch[1]) : '';
        const fs = fsMatch ? sanitizeSafeFontSize(fsMatch[1]) : '';
        if (col) safeCss.push(`color:${col}`);
        if (fs) safeCss.push(`font-size:${fs}`);
        out += safeCss.length ? `<span style="${escHtml(safeCss.join(';'))}">` : '<span>';
        openStack.push('span');
      }
    }
  }
  while (openStack.length) {
    out += `</${openStack.pop()}>`;
  }
  return out;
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
    if (DROP_SUBTREE_TAGS.has(tag)) return '';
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
      return `<a href="${escHtml(href)}" target="_blank" rel="noopener noreferrer">${inner}</a>`;
    }
    if (tag === 'SPAN') {
      const st = el.style;
      let out = inner;
      const safeCss: string[] = [];
      const col = sanitizeSafeColor(st?.color);
      const fs = sanitizeSafeFontSize(st?.fontSize);
      if (col) safeCss.push(`color:${col}`);
      if (fs) safeCss.push(`font-size:${fs}`);
      if (safeCss.length) out = `<span style="${escHtml(safeCss.join(';'))}">${out}</span>`;
      const bg = sanitizeSafeColor(st?.backgroundColor);
      if (bg && bg.toLowerCase() !== 'transparent') out = `<mark>${out}</mark>`;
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
