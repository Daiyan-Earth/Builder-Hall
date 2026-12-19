/**
 * Pure safe math formula evaluator, function graph parser, and network graph algorithms.
 * Zero eval() / new Function() usage.
 */
import { escHtml } from './sanitize.ts';

export function evalSafeFormula(
  expr: unknown,
  val: number,
  vars: Record<string, unknown> = {},
): number | null {
  const src = String(expr || '').trim();
  if (!src) return null;
  type Tok = { t: 'num'; v: number } | { t: 'id'; v: string } | { t: 'op'; v: string };
  const tokens: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let j = i;
      while (j < src.length && /[0-9.]/.test(src[j])) j++;
      const num = Number(src.slice(i, j));
      if (!Number.isFinite(num)) return null;
      tokens.push({ t: 'num', v: num });
      i = j;
      continue;
    }
    if (/[a-zA-Z_]/.test(ch)) {
      let j = i;
      while (j < src.length && /[\w-]/.test(src[j])) j++;
      let id = src.slice(i, j);
      // Hyphen belongs to the identifier only when a variable with that exact name exists.
      while (id.includes('-') && !Object.prototype.hasOwnProperty.call(vars, id)) {
        id = id.slice(0, id.lastIndexOf('-'));
      }
      j = i + id.length;
      tokens.push({ t: 'id', v: id });
      i = j;
      continue;
    }
    if ('+-*/%^(),'.includes(ch)) {
      tokens.push({ t: 'op', v: ch });
      i++;
      continue;
    }
    return null;
  }
  let pos = 0;
  const peek = () => tokens[pos];
  const next = () => tokens[pos++];
  const FNS: Record<string, (...args: number[]) => number> = {
    round: Math.round,
    floor: Math.floor,
    ceil: Math.ceil,
    abs: Math.abs,
    min: Math.min,
    max: Math.max,
    sqrt: Math.sqrt,
    pow: Math.pow,
  };

  function parseExpr(): number {
    let left = parseTerm();
    while (peek()?.t === 'op' && (peek().v === '+' || peek().v === '-')) {
      const op = next().v;
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }
  function parseTerm(): number {
    let left = parseUnary();
    while (peek()?.t === 'op' && (peek().v === '*' || peek().v === '/' || peek().v === '%')) {
      const op = next().v;
      const right = parseUnary();
      if (op === '*') left *= right;
      else if (op === '/') left = right === 0 ? NaN : left / right;
      else left = right === 0 ? NaN : left % right;
    }
    return left;
  }
  function parsePow(): number {
    const base = parsePrimary();
    if (peek()?.t === 'op' && peek().v === '^') {
      next();
      return Math.pow(base, parseUnary());
    }
    return base;
  }
  function parseUnary(): number {
    if (peek()?.t === 'op' && peek().v === '-') {
      next();
      return -parseUnary();
    }
    if (peek()?.t === 'op' && peek().v === '+') {
      next();
      return parseUnary();
    }
    return parsePow();
  }
  function parsePrimary(): number {
    const tok = peek();
    if (!tok) return NaN;
    if (tok.t === 'num') {
      next();
      return tok.v;
    }
    if (tok.t === 'id') {
      next();
      const id = tok.v;
      if (peek()?.t === 'op' && peek().v === '(') {
        const fn = FNS[id.toLowerCase()];
        if (!fn) return NaN;
        next(); // (
        const args: number[] = [];
        if (!(peek()?.t === 'op' && peek().v === ')')) {
          args.push(parseExpr());
          while (peek()?.t === 'op' && peek().v === ',') {
            next();
            args.push(parseExpr());
          }
        }
        if (!(peek()?.t === 'op' && peek().v === ')')) return NaN;
        next(); // )
        return fn(...args);
      }
      if (id === 'val') return Number(val);
      if (Object.prototype.hasOwnProperty.call(vars, id)) {
        const n = Number(vars[id]);
        return Number.isFinite(n) ? n : 0;
      }
      return NaN;
    }
    if (tok.t === 'op' && tok.v === '(') {
      next();
      const v = parseExpr();
      if (!(peek()?.t === 'op' && peek().v === ')')) return NaN;
      next();
      return v;
    }
    return NaN;
  }

  try {
    const out = parseExpr();
    if (pos !== tokens.length || !Number.isFinite(out)) return null;
    return out;
  } catch {
    return null;
  }
}

export const GRAPH_FNS: Record<string, (...args: number[]) => number> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  asin: Math.asin,
  acos: Math.acos,
  atan: Math.atan,
  sinh: Math.sinh,
  cosh: Math.cosh,
  tanh: Math.tanh,
  sqrt: Math.sqrt,
  cbrt: Math.cbrt,
  abs: Math.abs,
  ln: Math.log,
  log: Math.log10,
  log2: Math.log2,
  exp: Math.exp,
  floor: Math.floor,
  ceil: Math.ceil,
  round: Math.round,
  sign: Math.sign,
  min: Math.min,
  max: Math.max,
  pow: Math.pow,
  atan2: Math.atan2,
  mod: (a: number, b: number) => a % b,
};

export const GRAPH_CONSTS: Record<string, number> = {
  pi: Math.PI,
  e: Math.E,
  tau: Math.PI * 2,
};

type GNode =
  | { k: 'num'; v: number }
  | { k: 'id'; v: string }
  | { k: 'un'; op: string; a: GNode }
  | { k: 'bin'; op: string; a: GNode; b: GNode }
  | { k: 'call'; fn: (...args: number[]) => number; args: GNode[] };

export function parseGraphExpr(raw: unknown): { ast: GNode; vars: string[] } | { error: string } {
  const src = String(raw || '')
    .trim()
    .replace(/^\s*(?:y|[a-zA-Z]\s*\(\s*x\s*\))\s*=\s*/, '')
    .replace(/[−–—]/g, '-')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/π/g, 'pi')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3');
  if (!src) return { error: 'Enter an expression' };

  type Tok = { t: 'num'; v: number } | { t: 'id'; v: string } | { t: 'op'; v: string };
  const rawToks: Tok[] = [];
  let openBars = 0;
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let j = i;
      while (j < src.length && /[0-9.]/.test(src[j])) j++;
      if (j < src.length && (src[j] === 'e' || src[j] === 'E') && /[0-9+-]/.test(src[j + 1] || '')) {
        j++;
        if (src[j] === '+' || src[j] === '-') j++;
        while (j < src.length && /[0-9]/.test(src[j])) j++;
      }
      const n = Number(src.slice(i, j));
      if (!Number.isFinite(n)) return { error: `Bad number "${src.slice(i, j)}"` };
      rawToks.push({ t: 'num', v: n });
      i = j;
      continue;
    }
    if (/[a-zA-Z_]/.test(ch)) {
      let j = i;
      while (j < src.length && /[a-zA-Z0-9_]/.test(src[j])) j++;
      rawToks.push({ t: 'id', v: src.slice(i, j) });
      i = j;
      continue;
    }
    if ('+-*/^(),|'.includes(ch)) {
      if (ch === '|') {
        const prev = rawToks[rawToks.length - 1];
        const prevEndsVal =
          !!prev &&
          (prev.t === 'num' ||
            (prev.t === 'op' && (prev.v === ')' || prev.v === '|close')) ||
            (prev.t === 'id' && !GRAPH_FNS[prev.v.toLowerCase()]));
        if (openBars > 0 && prevEndsVal) {
          rawToks.push({ t: 'op', v: '|close' });
          openBars--;
        } else {
          rawToks.push({ t: 'op', v: '|open' });
          openBars++;
        }
      } else {
        rawToks.push({ t: 'op', v: ch });
      }
      i++;
      continue;
    }
    return { error: `Unexpected "${ch}"` };
  }

  // Insert implicit multiplication: 2x, 2(x), )x, )(, x(, pi x, 2|x|, |x|2, |x||y|
  const toks: Tok[] = [];
  for (let k = 0; k < rawToks.length; k++) {
    const cur = rawToks[k];
    const prev = toks[toks.length - 1];
    if (prev) {
      const prevEndsVal =
        prev.t === 'num' ||
        (prev.t === 'op' && (prev.v === ')' || prev.v === '|close')) ||
        (prev.t === 'id' && !GRAPH_FNS[prev.v.toLowerCase()]);
      const prevIsFn = prev.t === 'id' && !!GRAPH_FNS[prev.v.toLowerCase()];
      const curStartsVal =
        cur.t === 'num' ||
        cur.t === 'id' ||
        (cur.t === 'op' && (cur.v === '(' || cur.v === '|open'));
      if (
        (prevEndsVal && curStartsVal && !(prev.t === 'id' && cur.t === 'op' && cur.v === '(')) ||
        (prevIsFn && cur.t === 'num')
      ) {
        toks.push({ t: 'op', v: '*' });
      }
    }
    toks.push(cur);
  }

  let pos = 0;
  const peek = () => toks[pos];
  const next = () => toks[pos++];
  const vars = new Set<string>();
  const dispTok = (v: string | number) => (v === '|open' || v === '|close' ? '|' : String(v));

  const parseExpr = (): GNode => {
    let a = parseTerm();
    while (peek()?.t === 'op' && (peek().v === '+' || peek().v === '-')) {
      const tok = next();
      const op = String(tok.v);
      a = { k: 'bin', op, a, b: parseTerm() };
    }
    return a;
  };
  const parseTerm = (): GNode => {
    let a = parseUnary();
    while (peek()?.t === 'op' && (peek().v === '*' || peek().v === '/')) {
      const tok = next();
      const op = String(tok.v);
      a = { k: 'bin', op, a, b: parseUnary() };
    }
    return a;
  };
  const parseUnary = (): GNode => {
    if (peek()?.t === 'op' && peek().v === '-') {
      next();
      return { k: 'un', op: '-', a: parseUnary() };
    }
    if (peek()?.t === 'op' && peek().v === '+') {
      next();
      return parseUnary();
    }
    return parsePow();
  };
  const parsePow = (): GNode => {
    const a = parsePrimary();
    if (peek()?.t === 'op' && peek().v === '^') {
      next();
      return { k: 'bin', op: '^', a, b: parseUnary() };
    }
    return a;
  };
  const parsePrimary = (): GNode => {
    const t = peek();
    if (!t) throw new Error('Expression ended early');
    if (t.t === 'num') {
      next();
      return { k: 'num', v: t.v };
    }
    if (t.t === 'id') {
      next();
      const low = t.v.toLowerCase();
      if (peek()?.t === 'op' && peek().v === '(') {
        const fn = GRAPH_FNS[low];
        if (!fn) throw new Error(`Unknown function "${t.v}"`);
        next();
        const args: GNode[] = [];
        if (!(peek()?.t === 'op' && peek().v === ')')) {
          args.push(parseExpr());
          while (peek()?.t === 'op' && peek().v === ',') {
            next();
            args.push(parseExpr());
          }
        }
        if (!(peek()?.t === 'op' && peek().v === ')')) throw new Error('Missing ")"');
        next();
        return { k: 'call', fn, args };
      }
      if (GRAPH_CONSTS[low] !== undefined) return { k: 'num', v: GRAPH_CONSTS[low] };
      if (t.v !== 'x') vars.add(t.v);
      return { k: 'id', v: t.v };
    }
    if (t.t === 'op' && t.v === '(') {
      next();
      const a = parseExpr();
      if (!(peek()?.t === 'op' && peek().v === ')')) throw new Error('Missing ")"');
      next();
      return a;
    }
    if (t.t === 'op' && t.v === '|open') {
      next();
      const a = parseExpr();
      if (!(peek()?.t === 'op' && peek().v === '|close')) throw new Error('Missing "|"');
      next();
      return { k: 'call', fn: Math.abs, args: [a] };
    }
    throw new Error(`Unexpected "${dispTok(t.v)}"`);
  };

  try {
    const ast = parseExpr();
    if (pos !== toks.length) return { error: `Unexpected "${dispTok(toks[pos].v)}"` };
    return { ast, vars: [...vars] };
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Invalid expression' };
  }
}

export function evalGraphAst(node: GNode, env: Record<string, number>): number {
  switch (node.k) {
    case 'num':
      return node.v;
    case 'id':
      return Number(env[node.v] ?? 0);
    case 'un':
      return -evalGraphAst(node.a, env);
    case 'bin': {
      const a = evalGraphAst(node.a, env);
      const b = evalGraphAst(node.b, env);
      if (node.op === '+') return a + b;
      if (node.op === '-') return a - b;
      if (node.op === '*') return a * b;
      if (node.op === '/') return b === 0 ? NaN : a / b;
      return Math.pow(a, b);
    }
    case 'call':
      return node.fn(...node.args.map(arg => evalGraphAst(arg, env)));
  }
}

export interface CompiledGraphExpr {
  fn: ((scope: Record<string, number>) => number) | null;
  err: string;
  ids: string[];
}

export function compileGraphExpr(raw: unknown): CompiledGraphExpr {
  const parsed = parseGraphExpr(raw);
  if ('error' in parsed) return { fn: null, err: parsed.error, ids: [] };
  const { ast, vars } = parsed;
  return {
    fn: (scope: Record<string, number>) => {
      const y = evalGraphAst(ast, scope || {});
      return Number.isFinite(y) && Math.abs(y) < 1e9 ? y : NaN;
    },
    err: '',
    ids: vars,
  };
}

export function graphNiceStep(span: number, target = 8): number {
  const raw = Math.abs(span) / Math.max(1, target);
  if (!raw || !Number.isFinite(raw)) return 1;
  const pow = Math.pow(10, Math.floor(Math.log10(raw)));
  const r = raw / pow;
  return (r <= 1 ? 1 : r <= 2 ? 2 : r <= 5 ? 5 : 10) * pow;
}

export function graphFmt(v: number): string {
  if (!Number.isFinite(v)) return '—';
  const a = Math.abs(v);
  if (a < 1e-9) return '0';
  if (a >= 10000 || a < 0.001) return v.toExponential(2);
  return String(Number(v.toFixed(a < 1 ? 3 : a < 10 ? 2 : 1)));
}

export function mulberry32(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface NetEdgeParsed {
  a: string;
  b: string;
  dir: boolean;
  w: number;
}

export interface NetModel {
  nodes: Array<{ label: string; note: string }>;
  edges: Array<{ a: number; b: number; w: number; dir: boolean }>;
}

export function netParseEdges(text: unknown): NetEdgeParsed[] {
  const out: NetEdgeParsed[] = [];
  String(text || '')
    .split('\n')
    .forEach(line => {
      const l = line.trim();
      if (!l) return;
      let m = /^(.+?)\s*(<->|->|--)\s*(.+?)\s*(?::\s*(-?\d*\.?\d+))?$/.exec(l);
      let a: string;
      let b: string;
      let dir: boolean;
      let w: string | undefined;
      if (m) {
        a = m[1];
        b = m[3];
        dir = m[2] === '->';
        w = m[4];
      } else {
        m = /^(.+?)\s+-\s+(.+?)\s*(?::\s*(-?\d*\.?\d+))?$/.exec(l);
        if (!m) return;
        a = m[1];
        b = m[2];
        dir = false;
        w = m[3];
      }
      a = a.trim();
      b = b.trim();
      if (!a || !b) return;
      out.push({ a, b, dir, w: w !== undefined ? Number(w) : 1 });
    });
  return out;
}

export function netModel(d: {
  nodes?: Array<{ label?: string; note?: string }>;
  edges?: NetEdgeParsed[];
}): NetModel {
  const nodes: Array<{ label: string; note: string }> = [];
  const idx = new Map<string, number>();
  const add = (label: unknown, note?: unknown): number => {
    const k = String(label ?? '').trim();
    if (!k) return -1;
    const key = k.toLowerCase();
    if (!idx.has(key)) {
      idx.set(key, nodes.length);
      nodes.push({ label: k, note: String(note || '') });
    } else if (note && !nodes[idx.get(key)!].note) {
      nodes[idx.get(key)!].note = String(note);
    }
    return idx.get(key)!;
  };
  (d.nodes || []).forEach(n => add(n && n.label, n && n.note));
  const edges: Array<{ a: number; b: number; w: number; dir: boolean }> = [];
  (d.edges || []).forEach(e => {
    if (!e) return;
    const a = add(e.a);
    const b = add(e.b);
    if (a < 0 || b < 0 || a === b) return;
    const w = Number(e.w);
    edges.push({ a, b, w: Number.isFinite(w) ? w : 1, dir: !!e.dir });
  });
  return {
    nodes: nodes.slice(0, 40),
    edges: edges.filter(e => e.a < 40 && e.b < 40).slice(0, 120),
  };
}

export function netShortestPath(
  model: NetModel,
  from: number,
  to: number,
): { path: number[]; cost: number; hasNegativeWeights: boolean } | null {
  const n = model.nodes.length;
  if (from < 0 || to < 0 || from >= n || to >= n) return null;
  const hasNegativeWeights = model.edges.some(e => e.w < 0);
  const dist = Array<number>(n).fill(Infinity);
  const prev = Array<number>(n).fill(-1);
  const done = Array<boolean>(n).fill(false);
  dist[from] = 0;
  for (let it = 0; it < n; it++) {
    let u = -1;
    for (let i = 0; i < n; i++) {
      if (!done[i] && (u < 0 || dist[i] < dist[u])) u = i;
    }
    if (u < 0 || dist[u] === Infinity) break;
    done[u] = true;
    model.edges.forEach(e => {
      const w = Math.max(0, e.w);
      if (e.a === u && dist[u] + w < dist[e.b]) {
        dist[e.b] = dist[u] + w;
        prev[e.b] = u;
      }
      if (!e.dir && e.b === u && dist[u] + w < dist[e.a]) {
        dist[e.a] = dist[u] + w;
        prev[e.a] = u;
      }
    });
  }
  if (dist[to] === Infinity) return null;
  const path: number[] = [];
  for (let c = to; c !== -1; c = prev[c]) path.unshift(c);
  return { path, cost: dist[to], hasNegativeWeights };
}

export function highlightCodeLine(raw: string): string {
  const re =
    /(\/\/.*|#(?!include|define).*)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)|\b(abstract|and|as|async|await|bool|break|case|catch|char|class|const|continue|def|do|double|elif|else|except|export|extends|false|False|final|finally|float|fn|for|from|func|function|if|implements|import|in|int|interface|let|new|None|not|null|or|private|protected|public|return|static|struct|switch|this|throw|throws|true|True|try|type|var|void|while|with|yield)\b|\b(\d+(?:\.\d+)?)\b|(@\w+)/g;
  const cls = ['tok-cmt', 'tok-str', 'tok-kw', 'tok-num', 'tok-kw underline'];
  let out = '';
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw))) {
    const k = m.slice(1).findIndex(v => v !== undefined);
    out += escHtml(raw.slice(last, m.index)) + `<span class="${cls[k]}">${escHtml(m[0])}</span>`;
    last = re.lastIndex;
  }
  return out + escHtml(raw.slice(last));
}

export function codeSteps(data: { steps?: Array<Record<string, unknown>> }): Array<Record<string, unknown>> {
  return Array.isArray(data?.steps) ? data.steps : [];
}
