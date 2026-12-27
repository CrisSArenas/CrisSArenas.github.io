/* A simulator for a useful part of Verilog: one module, up to 32 bits a signal, one clock.
   Registers start with random contents, as in a real chip, so a circuit that forgets its reset is caught. */
import { random } from '../stats.ts';

type Expr =
  | { k: 'num'; v: number; w: number } | { k: 'id'; n: string } | { k: 'bit'; n: string; i: Expr } | { k: 'part'; n: string; a: number; b: number }
  | { k: 'un'; op: string; a: Expr } | { k: 'bin'; op: string; a: Expr; b: Expr } | { k: 'if'; c: Expr; a: Expr; b: Expr } | { k: 'cat'; a: Expr[] };
type Lhs = { n: string; i?: Expr; a?: number; b?: number }[];
type Stmt = { k: 'set'; to: Lhs; e: Expr; later: boolean; line: number } | { k: 'if'; c: Expr; a: Stmt[]; b: Stmt[] } | { k: 'case'; e: Expr; wild: boolean; items: { m: Expr[] | null; s: Stmt[]; masks: (number | null)[] }[] };
interface Signal { w: number; dir: 'in' | 'out' | 'local'; reg: boolean }
export interface Circuit { name: string; signals: Map<string, Signal>; comb: Stmt[][]; clocked: { body: Stmt[]; reset: string | null; clock: string }[]; flipFlops: number; operations: number }
export class CircuitError extends Error {}
const mask = (w: number) => (w >= 32 ? 0xffffffff : (1 << w) - 1) >>> 0;

interface Tok { t: string; line: number; num?: { v: number; w: number; any: number } }
function lex(src: string): Tok[] {
  const out: Tok[] = [], re = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|(\s+)|(\d*)'(s?[bdhoBDHO])([0-9a-fA-F_xXzZ?]+)|(\d[\d_]*)|([A-Za-z_$][\w$]*)|(<<<|>>>|===|!==|<=|>=|==|!=|&&|\|\||<<|>>|~\^|~&|~\||[-+*/%!~&|^<>?:;,.()[\]{}=@#])/gy;
  let line = 1, m: RegExpExecArray | null;
  while (re.lastIndex < src.length) {
    const at = re.lastIndex; m = re.exec(src);
    if (!m) throw new CircuitError(`line ${line}: cannot read "${src.slice(at, at + 12).split('\n')[0]}"`);
    const s = m[0];
    if (m[4]) { const base = { b: 2, d: 10, h: 16, o: 8 }[m[4].toLowerCase().replace('s', '')]!, dig = m[5]!.replace(/_/g, ''), w = m[3] ? Number(m[3]) : 32, any = /[xz?]/i.test(dig) ? parseInt(dig.replace(/[^xz?]/gi, '0').replace(/[xz?]/gi, (base - 1).toString(base)), base) >>> 0 : 0; out.push({ t: '#', line, num: { v: (parseInt(dig.replace(/[xz?]/gi, '0'), base) & mask(w)) >>> 0, w, any } }); } else if (m[6]) out.push({ t: '#', line, num: { v: Number(m[6].replace(/_/g, '')) >>> 0, w: 32, any: 0 } }); else if (m[7] || m[8]) out.push({ t: s, line });
    line += s.split('\n').length - 1;
  }
  out.push({ t: '<end>', line });
  return out;
}

const LEVEL: string[][] = [['||'], ['&&'], ['|', '~|'], ['^', '~^'], ['&', '~&'], ['==', '!=', '===', '!=='], ['<', '<=', '>', '>='], ['<<', '>>', '<<<', '>>>'], ['+', '-'], ['*', '/', '%']];
/* A value that a clocked block first writes with "=" and only then reads, and that nobody else reads, passes through within one edge. It needs wires, not a flip-flop. */
function passing(n: string, signals: Map<string, Signal>, comb: Stmt[][], clocked: Circuit['clocked']): boolean {
  if (signals.get(n)!.dir !== 'local') return false;
  const seen: ('read' | 'write' | 'keep')[] = [];
  const read = (e: Expr): void => { switch (e.k) { case 'id': case 'part': if (e.n === n) seen.push('read'); break; case 'bit': read(e.i); if (e.n === n) seen.push('read'); break; case 'un': read(e.a); break; case 'bin': read(e.a); read(e.b); break; case 'if': read(e.c); read(e.a); read(e.b); break; case 'cat': e.a.forEach(read); } };
  const walk = (list: Stmt[]): void => list.forEach(x => {
    if (x.k === 'if') { read(x.c); walk(x.a); walk(x.b); } else if (x.k === 'case') { read(x.e); x.items.forEach(i => { i.m?.forEach(read); walk(i.s); }); } else { read(x.e); for (const t of x.to) { if (t.i) read(t.i); if (t.n === n) seen.push(x.later || t.i || t.a !== undefined ? 'keep' : 'write'); } }
  });
  comb.forEach(walk); if (seen.length) return false;
  return clocked.every(c => { seen.length = 0; walk(c.body); return !seen.length || (seen[0] === 'write' && !seen.includes('keep')); }) && clocked.filter(c => { seen.length = 0; walk(c.body); return seen.length; }).length === 1;
}
export function compile(src: string): Circuit {
  const T = lex(src), consts = new Map<string, { v: number; w: number }>(), signals = new Map<string, Signal>(), comb: Stmt[][] = [], clocked: Circuit['clocked'] = [];
  let p = 0, operations = 0;
  const cur = () => T[p]!, fail = (m: string): never => { throw new CircuitError(`line ${cur().line}: ${m}`); }, is = (t: string) => cur().t === t, take = (t: string) => (is(t) ? (p++, true) : false), need = (t: string) => { if (!take(t)) fail(`expected "${t}", found "${cur().num ? cur().num!.v : cur().t}"`); }, name = () => { const t = cur().t; if (!/^[A-Za-z_]/.test(t) || t === '<end>') fail(`expected a name, found "${t}"`); p++; return t; };
  const sig = (n: string): Signal => signals.get(n) ?? fail(`"${n}" is not declared`);

  function primary(): Expr {
    const t = cur();
    if (t.num) { p++; return { k: 'num', v: t.num.v, w: t.num.w }; }
    if (take('(')) { const e = expr(); need(')'); return e; }
    if (take('{')) {
      const first = expr();
      if (is('{')) { const n = constant(first); p++; const inner = [expr()]; while (take(',')) inner.push(expr()); need('}'); need('}'); return { k: 'cat', a: Array.from({ length: n }, () => inner).flat() }; }
      const a = [first]; while (take(',')) a.push(expr()); need('}'); return { k: 'cat', a };
    }
    const n = name();
    if (n.startsWith('$')) fail(`${n} is not supported`);
    if (consts.has(n)) {
      const c = consts.get(n)!; if (!take('[')) return { k: 'num', ...c };
      const hi = constant(expr()), lo = take(':') ? constant(expr()) : hi; need(']'); if (hi < lo || hi > 31) fail(`${n}[${hi}:${lo}] is outside the number`);
      return { k: 'num', v: (c.v >>> lo) & (hi - lo === 31 ? -1 : (1 << (hi - lo + 1)) - 1), w: hi - lo + 1 };
    }
    const s = sig(n);
    if (take('[')) { const a = expr(); if (take(':')) { const b = expr(); need(']'); const hi = constant(a), lo = constant(b); if (hi < lo || hi >= s.w) fail(`${n}[${hi}:${lo}] is outside the signal`); return { k: 'part', n, a: hi, b: lo }; } if (take('+')) fail('indexed part-select is not supported'); need(']'); return { k: 'bit', n, i: a }; }
    return { k: 'id', n };
  }
  function unary(): Expr { const t = cur().t; if (['!', '~', '-', '&', '|', '^', '~&', '~|', '~^', '+'].includes(t)) { p++; operations++; const a = unary(); return t === '+' ? a : { k: 'un', op: t, a }; } return primary(); }
  function level(l: number): Expr { if (l === LEVEL.length) return unary(); let a = level(l + 1); while (LEVEL[l]!.includes(cur().t)) { const op = cur().t; p++; operations++; a = { k: 'bin', op, a, b: level(l + 1) }; } return a; }
  function expr(): Expr { const c = level(0); if (!take('?')) return c; operations++; const a = expr(); need(':'); return { k: 'if', c, a, b: expr() }; }
  const constant = (e: Expr): number => { try { return evaluate(e, 32, () => { throw new Error(); }, new Map()); } catch { return fail('this must be a constant'); } };
  const range = (): number => { if (!take('[')) return 1; const a = constant(expr()); need(':'); const b = constant(expr()); need(']'); if (b !== 0 || a > 31) fail('use ranges like [N:0], up to 32 bits'); return a + 1; };
  const lhs = (): Lhs => { if (take('{')) { const a = [...lhs()]; while (take(',')) a.push(...lhs()); need('}'); return a; } const n = name(), s = sig(n); if (s.dir === 'in') fail(`"${n}" is an input and cannot be assigned`); if (take('[')) { const a = expr(); if (take(':')) { const b = expr(); need(']'); return [{ n, a: constant(a), b: constant(b) }]; } need(']'); return [{ n, i: a }]; } return [{ n }]; };

  function block(): Stmt[] { if (take('begin')) { if (take(':')) name(); const out: Stmt[] = []; while (!take('end')) { if (is('<end>')) fail('"end" is missing'); out.push(...block()); } return out; } return stmt(); }
  function stmt(): Stmt[] {
    if (take(';')) return [];
    if (take('if')) { need('('); const c = expr(); need(')'); operations++; const a = block(), b = take('else') ? block() : []; return [{ k: 'if', c, a, b }]; }
    if (is('case') || is('casez') || is('casex')) {
      const wild = !is('case'); p++; need('('); const e = expr(); need(')'); const items: Extract<Stmt, { k: 'case' }>['items'] = [];
      while (!take('endcase')) { if (is('<end>')) fail('"endcase" is missing'); if (take('default')) { take(':'); items.push({ m: null, s: block(), masks: [] }); continue; } const m: Expr[] = [], masks: (number | null)[] = []; do { masks.push(cur().num?.any ?? 0); m.push(expr()); } while (take(',')); need(':'); operations++; items.push({ m, s: block(), masks }); }
      return [{ k: 'case', e, wild, items }];
    }
    if (is('for')) return loop();
    if (['while', 'repeat', 'forever', 'initial', 'wait', 'function', 'task'].includes(cur().t)) fail(`"${cur().t}" is not supported`);
    const line = cur().line, to = lhs(), later = is('<='); if (!take('<=')) need('='); const e = expr(); need(';');
    return [{ k: 'set', to, e, later, line }];
  }
  /* loops with fixed bounds are written out, as a synthesis tool does */
  function loop(): Stmt[] {
    need('for'); need('('); take('integer'); take('int'); const v = name(); need('='); let i = constant(expr()); need(';'); const cond = p, out: Stmt[] = [];
    for (let n = 0; ; n++) {
      if (n > 64) fail('this loop does not end');
      consts.set(v, { v: i, w: 32 }); p = cond; const go = constant(expr()); need(';'); const n2 = name(); if (n2 !== v) fail('the loop must change its own variable'); let next = i; if (take('+')) { need('+'); next = i + 1; } else if (take('-')) { need('-'); next = i - 1; } else { need('='); next = constant(expr()); } need(')');
      const body = p; if (!go) { const before = operations; block(); operations = before; break; }
      p = body; out.push(...block()); i = next | 0;
    }
    consts.delete(v);
    return out;
  }
  const declare = (n: string, s: Signal) => { if (signals.has(n)) { const o = signals.get(n)!; if (o.dir !== 'local' && s.dir === 'local' && (o.w === s.w || s.w === 1)) { o.reg = o.reg || s.reg; return; } fail(`"${n}" is declared twice`); } signals.set(n, s); };
  const parameter = () => { range(); do { const n = name(); need('='); const e = expr(); consts.set(n, { v: constant(e), w: widthOf(e, signals) }); } while (take(',')); };

  need('module'); const title = name();
  if (take('#')) { need('('); do { take('parameter'); take('integer'); range(); const n = name(); need('='); consts.set(n, { v: constant(expr()), w: 32 }); } while (take(',')); need(')'); }
  need('('); let dir: 'in' | 'out' = 'in', reg = false, w = 1;
  /* the older style lists only names here, and says in the body which way each one goes */
  const names = new Set<string>(), old = !is('input') && !is('output') && !is(')');
  while (!take(')')) { if (is('input') || is('output')) { if (old) fail('either give every port a direction here, or none'); dir = is('input') ? 'in' : 'out'; p++; reg = false; if (take('reg') || take('logic')) reg = true; else take('wire'); take('signed'); w = range(); } if (old) names.add(name()); else declare(name(), { w, dir, reg }); if (!take(',') && !is(')')) fail('expected "," or ")"'); }
  need(';');
  while (!take('endmodule')) {
    const t = cur().t;
    if (t === '<end>') fail('"endmodule" is missing');
    if (old && (is('input') || is('output'))) {
      const out = is('output'); p++; const held = take('reg') || take('logic'); if (!held) take('wire'); take('signed'); const wide = range();
      do { const n = name(); if (!names.delete(n)) fail(`"${n}" is not a port of this module`); declare(n, { w: wide, dir: out ? 'out' : 'in', reg: held }); } while (take(',')); need(';');
    } else if (take('localparam') || take('parameter')) { take('integer'); parameter(); need(';'); } else if (is('wire') || is('reg') || is('logic') || is('integer') || is('int')) {
      p++; take('signed'); const r = t === 'integer' || t === 'int' ? 32 : range();
      do { const n = name(); if (is('[')) fail('arrays are not supported'); declare(n, { w: r, dir: 'local', reg: t !== 'wire' }); if (take('=')) { const e = expr(); if (t === 'wire') comb.push([{ k: 'set', to: [{ n }], e, later: false, line: cur().line }]); } } while (take(',')); need(';');
    } else if (take('assign')) { do { const line = cur().line, to = lhs(); need('='); comb.push([{ k: 'set', to, e: expr(), later: false, line }]); } while (take(',')); need(';'); } else if (is('always') || is('always_comb') || is('always_ff')) {
      const kind = t; p++; let clock = '', reset: string | null = null;
      if (kind !== 'always_comb') { need('@'); if (!take('*')) { need('('); if (!take('*')) { do { if (take('posedge')) { const n = name(); sig(n); if (!clock) clock = n; else reset = n; } else if (is('negedge')) fail('use an active-high reset and "posedge"'); else { name(); } } while (take('or') || take(',')); } need(')'); } }
      const body = block(); if (clock) clocked.push({ body, reset, clock }); else comb.push(body);
    } else fail(`"${t}" is not supported here`);
  }
  if (names.size) fail(`port "${[...names][0]}" has no direction`);
  /* every signal has one source */
  const by = new Map<string, string>(), targets = (s: Stmt[], out = new Set<string>()): Set<string> => { for (const x of s) if (x.k === 'set') x.to.forEach(l => out.add(l.n)); else if (x.k === 'if') { targets(x.a, out); targets(x.b, out); } else x.items.forEach(i => targets(i.s, out)); return out; };
  const claim = (s: Stmt[], who: string) => targets(s).forEach(n => { if (by.has(n) && by.get(n) !== who && !(who.startsWith('assign') && by.get(n)!.startsWith('assign'))) throw new CircuitError(`"${n}" is driven from two places`); by.set(n, who); });
  comb.forEach((s, i) => claim(s, s.length === 1 && s[0]!.k === 'set' ? `assign ${i}` : `always ${i}`)); clocked.forEach((c, i) => claim(c.body, `clock ${i}`));
  for (const [n, s] of signals) if (s.dir === 'out' && !by.has(n)) throw new CircuitError(`output "${n}" is never assigned`);
  const kept = new Set<string>(); clocked.forEach(c => targets(c.body).forEach(n => kept.add(n)));
  return { name: title, signals, comb, clocked, flipFlops: [...kept].filter(n => !passing(n, signals, comb, clocked)).reduce((a, n) => a + signals.get(n)!.w, 0), operations };
}

type Get = (n: string) => number;
function widthOf(e: Expr, S: Map<string, Signal>): number {
  switch (e.k) {
    case 'num': return e.w; case 'id': return S.get(e.n)!.w; case 'bit': return 1; case 'part': return e.a - e.b + 1; case 'cat': return e.a.reduce((s, x) => s + widthOf(x, S), 0); case 'if': return Math.max(widthOf(e.a, S), widthOf(e.b, S));
    case 'un': return ['!', '&', '|', '^', '~&', '~|', '~^'].includes(e.op) ? 1 : widthOf(e.a, S);
    case 'bin': return ['||', '&&', '==', '!=', '===', '!==', '<', '<=', '>', '>='].includes(e.op) ? 1 : ['<<', '>>', '<<<', '>>>'].includes(e.op) ? widthOf(e.a, S) : Math.max(widthOf(e.a, S), widthOf(e.b, S));
  }
}
/* `w` is the width the surroundings ask for: Verilog widens the operands before it calculates */
function evaluate(e: Expr, w: number, get: Get, S: Map<string, Signal>): number {
  const self = (x: Expr) => evaluate(x, widthOf(x, S), get, S), M = mask(w);
  switch (e.k) {
    case 'num': return e.v; case 'id': return get(e.n); case 'bit': { const i = self(e.i); return i > 31 ? 0 : (get(e.n) >>> i) & 1; } case 'part': return (get(e.n) >>> e.b) & mask(e.a - e.b + 1);
    case 'cat': return e.a.reduce((s, x) => { const n = widthOf(x, S); return (((n >= 32 ? 0 : s << n) | (self(x) & mask(n))) >>> 0); }, 0);
    case 'if': return self(e.c) ? evaluate(e.a, w, get, S) : evaluate(e.b, w, get, S);
    case 'un': { const n = widthOf(e.a, S); if (e.op === '~') return (~evaluate(e.a, w, get, S) & M) >>> 0; if (e.op === '-') return (-evaluate(e.a, w, get, S) & M) >>> 0; const v = self(e.a), parity = () => { let x = v, q = 0; while (x) { q ^= 1; x = (x & (x - 1)) >>> 0; } return q; }; return { '!': v ? 0 : 1, '&': v === mask(n) ? 1 : 0, '~&': v === mask(n) ? 0 : 1, '|': v ? 1 : 0, '~|': v ? 0 : 1, '^': parity(), '~^': parity() ^ 1 }[e.op]!; }
    case 'bin': {
      if (e.op === '&&') return self(e.a) && self(e.b) ? 1 : 0; if (e.op === '||') return self(e.a) || self(e.b) ? 1 : 0;
      if (['==', '!=', '===', '!==', '<', '<=', '>', '>='].includes(e.op)) { const n = Math.max(widthOf(e.a, S), widthOf(e.b, S)), a = evaluate(e.a, n, get, S), b = evaluate(e.b, n, get, S); return { '==': a === b, '===': a === b, '!=': a !== b, '!==': a !== b, '<': a < b, '<=': a <= b, '>': a > b, '>=': a >= b }[e.op] ? 1 : 0; }
      if (['<<', '<<<'].includes(e.op)) { const s = self(e.b); return s > 31 ? 0 : ((evaluate(e.a, w, get, S) << s) & M) >>> 0; } if (['>>', '>>>'].includes(e.op)) { const s = self(e.b); return s > 31 ? 0 : evaluate(e.a, w, get, S) >>> s; }
      const a = evaluate(e.a, w, get, S), b = evaluate(e.b, w, get, S);
      switch (e.op) { case '+': return ((a + b) & M) >>> 0; case '-': return ((a - b) & M) >>> 0; case '*': return (Math.imul(a, b) & M) >>> 0; case '/': return b ? Math.floor(a / b) : M; case '%': return b ? a % b : M; case '&': return (a & b) >>> 0; case '|': return (a | b) >>> 0; case '^': return (a ^ b) >>> 0; case '~^': return (~(a ^ b) & M) >>> 0; default: throw new CircuitError(`"${e.op}" between two values is not supported`); }
    }
  }
}

export class Simulator {
  readonly c: Circuit; private v = new Map<string, number>();
  constructor(c: Circuit, seed = 1) { this.c = c; const r = random(seed); for (const [n, s] of c.signals) this.v.set(n, s.dir === 'in' ? 0 : (Math.floor(r() * 2 ** 32) & mask(s.w)) >>> 0); this.settle(); }
  get(n: string): number { return this.v.get(n)!; }
  set(n: string, x: number): void { this.v.set(n, (x & mask(this.c.signals.get(n)!.w)) >>> 0); }
  private write(to: Lhs, e: Expr, into: Map<string, number>) {
    const S = this.c.signals, get = (n: string) => this.v.get(n)!, size = (l: Lhs[number]) => (l.i ? 1 : l.a !== undefined ? l.a - l.b! + 1 : S.get(l.n)!.w), all = to.reduce((s, l) => s + size(l), 0);
    let x = evaluate(e, Math.max(all, widthOf(e, S)), get, S), left = all;
    for (const l of to) { const n = size(l); left -= n; const part = ((left > 31 ? 0 : x >>> left) & mask(n)) >>> 0, old = into.get(l.n) ?? get(l.n), at = l.i ? evaluate(l.i, widthOf(l.i, S), get, S) : l.b ?? 0; if (l.i || l.a !== undefined) { if (at < S.get(l.n)!.w) into.set(l.n, ((old & ~(mask(n) << at)) | (part << at)) >>> 0); } else into.set(l.n, part); }
    x = 0;
  }
  private exec(s: Stmt[], later: Map<string, number>): void {
    const S = this.c.signals, get = (n: string) => this.v.get(n)!;
    for (const x of s) {
      if (x.k === 'set') this.write(x.to, x.e, x.later ? later : this.v);
      else if (x.k === 'if') this.exec(evaluate(x.c, widthOf(x.c, S), get, S) ? x.a : x.b, later);
      else { const w = Math.max(widthOf(x.e, S), ...x.items.flatMap(i => (i.m ?? []).map(m => widthOf(m, S)))), v = evaluate(x.e, w, get, S), hit = x.items.find(i => i.m?.some((m, k) => { const any = x.wild ? i.masks[k] ?? 0 : 0; return ((v ^ evaluate(m, w, get, S)) & ~any) >>> 0 === 0; })) ?? x.items.find(i => !i.m); if (hit) this.exec(hit.s, later); }
    }
  }
  settle(): void {
    for (let n = 0; n < 60; n++) {
      const before = [...this.v.values()].join();
      for (const b of this.c.comb) { const later = new Map<string, number>(); this.exec(b, later); later.forEach((x, k) => this.v.set(k, x)); }
      for (const k of this.c.clocked) if (k.reset && this.get(k.reset)) { const later = new Map<string, number>(); this.exec(k.body, later); later.forEach((x, s) => this.v.set(s, x)); }
      if ([...this.v.values()].join() === before) return;
    }
    throw new CircuitError('the logic feeds back into itself and never settles');
  }
  /* one rising edge: every block reads the old values, then all registers change together */
  clock(): void { this.settle(); const later = new Map<string, number>(); for (const k of this.c.clocked) this.exec(k.body, later); later.forEach((x, n) => this.v.set(n, x)); this.settle(); }
}
