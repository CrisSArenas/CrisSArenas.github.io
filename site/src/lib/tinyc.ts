/* A small interpreter for the kind of C that runs on a microcontroller: fixed-width integers that really overflow,
   floats that are really 32 bits wide, globals, functions, arrays, if, while, for. The same source also compiles
   with an ordinary C compiler, and both give the same result (see tools/firmware/check.mjs). */

export class CError extends Error {}
type IntType = 'u8' | 'i8' | 'u16' | 'i16' | 'u32' | 'i32'; type Type = IntType | 'f32' | 'void';
const TYPES: Record<string, Type> = { uint8_t: 'u8', int8_t: 'i8', uint16_t: 'u16', int16_t: 'i16', uint32_t: 'u32', int32_t: 'i32', int: 'i32', bool: 'u8', float: 'f32', void: 'void' };
const wrap = (v: number, t: Type): number => { switch (t) { case 'u8': return v & 255; case 'i8': return (v << 24) >> 24; case 'u16': return v & 65535; case 'i16': return (v << 16) >> 16; case 'u32': return v >>> 0; case 'i32': return v | 0; case 'f32': return Math.fround(v); default: return 0; } };
/* a float that becomes an integer is cut, not rounded */
const cast = (v: number, from: Type, to: Type) => (to === 'f32' ? Math.fround(v) : wrap(from === 'f32' ? Math.trunc(v) : v, to));
/* C first turns every small integer into int, then finds the common type of both sides */
const promote = (t: Type): Type => (t === 'f32' || t === 'u32' ? t : 'i32'), common = (a: Type, b: Type): Type => { const x = promote(a), y = promote(b); return x === 'f32' || y === 'f32' ? 'f32' : x === 'u32' || y === 'u32' ? 'u32' : 'i32'; };

interface Val { v: number; t: Type } interface Cell { t: Type; v: number[]; size: number; const: boolean }
type Ex = (f: Frame) => Val; type Flow = 'next' | 'break' | 'continue' | 'return'; type St = (f: Frame) => Flow;
interface Frame { vars: Map<string, Cell>[]; ret: Val }
interface Fn { type: Type; params: { n: string; t: Type }[]; body: St | null; line: number }
interface Tok { t: string; line: number; n?: Val }

function lex(text: string): { toks: Tok[]; defines: Map<string, Tok[]> } {
  /* Windows ends its lines with two characters; the C code must read the same either way */
  const src = text.replace(/\r/g, '');
  const defines = new Map<string, Tok[]>(), toks: Tok[] = [];
  const scan = (s: string, line: number): Tok[] => {
    const out: Tok[] = [], re = /(\s+)|(\d+\.\d*(?:[eE][-+]?\d+)?[fF]?|\.\d+[fF]?)|(0[xX][0-9a-fA-F]+[uUlL]*|\d+[uUlL]*)|([A-Za-z_]\w*)|('(?:\\.|[^'])')|(<<=|>>=|\+\+|--|\+=|-=|\*=|\/=|%=|&=|\|=|\^=|<<|>>|<=|>=|==|!=|&&|\|\||[-+*/%=<>!&|^~?:;,.()[\]{}])/gy;
    while (re.lastIndex < s.length) { const at = re.lastIndex, m = re.exec(s); if (!m) throw new CError(`line ${line}: cannot read "${s.slice(at, at + 10)}"`); if (m[2]) out.push({ t: '#', line, n: { v: Math.fround(parseFloat(m[2])), t: 'f32' } }); else if (m[3]) { const v = Number(m[3].replace(/[uUlL]+$/, '')); out.push({ t: '#', line, n: { v, t: /[uU]/.test(m[3]) || v > 0x7fffffff ? 'u32' : 'i32' } }); } else if (m[5]) out.push({ t: '#', line, n: { v: m[5].charCodeAt(m[5][1] === '\\' ? 2 : 1), t: 'i32' } }); else if (!m[1]) out.push({ t: m[0], line }); }
    return out;
  };
  src.replace(/\/\*[\s\S]*?\*\//g, c => c.replace(/[^\n]/g, ' ')).split('\n').forEach((raw, i) => {
    const l = raw.replace(/\/\/.*$/, ''), d = /^\s*#\s*define\s+(\w+)\s+(.*)$/.exec(l);
    if (d) defines.set(d[1]!, scan(d[2]!, i + 1)); else if (!/^\s*#/.test(l)) for (const t of scan(l, i + 1)) { const m = defines.get(t.t); if (m) toks.push(...m.map(x => ({ ...x, line: t.line }))); else toks.push(t); }
  });
  toks.push({ t: '<end>', line: src.split('\n').length });
  return { toks, defines };
}

export type Native = (...a: number[]) => number;
export class Program {
  readonly globals = new Map<string, Cell>(); private fns = new Map<string, Fn>(); private fuel = 0; private native: Record<string, { type: Type; call: Native }>;
  constructor(src: string, native: Record<string, { type: Type; call: Native }> = {}) {
    this.native = native;
    const { toks: T } = lex(src); let p = 0; const self = this, scopes: Map<string, Type>[] = [new Map()], arrays = new Set<string>();
    const cur = () => T[p]!, fail = (m: string): never => { throw new CError(`line ${cur().line}: ${m}`); }, is = (t: string) => cur().t === t, take = (t: string) => (is(t) ? (p++, true) : false), need = (t: string) => { if (!take(t)) fail(`expected "${t}", found "${cur().n ? cur().n!.v : cur().t}"`); }, ident = () => { const t = cur().t; if (!/^[A-Za-z_]\w*$/.test(t)) fail(`expected a name, found "${t}"`); p++; return t; };
    const typeAhead = () => { let k = p; while (['static', 'const', 'volatile', 'extern', 'inline', 'unsigned', 'signed'].includes(T[k]!.t)) k++; return T[k]!.t in TYPES || T[k]!.t === 'char'; };
    const type = (): { t: Type; c: boolean } => { let c = false, u = false; while (['static', 'const', 'volatile', 'extern', 'inline', 'unsigned', 'signed'].includes(cur().t)) { if (is('const')) c = true; if (is('unsigned')) u = true; p++; } const n = cur().t; if (!(n in TYPES)) fail(`the type "${n}" is not supported`); p++; const t = TYPES[n]!; return { t: u && t === 'i32' ? 'u32' : t, c }; };
    const known = (n: string): Type => { for (let i = scopes.length - 1; i >= 0; i--) if (scopes[i]!.has(n)) return scopes[i]!.get(n)!; return fail(`"${n}" is not declared`); };
    const cell = (f: Frame, n: string): Cell => { for (let i = f.vars.length - 1; i >= 0; i--) { const c = f.vars[i]!.get(n); if (c) return c; } return self.globals.get(n)!; };
    const at = (c: Cell, i: number, n: string, line: number) => { if (i < 0 || i >= c.size) throw new CError(`line ${line}: ${n}[${i}] is outside the array`); return i; };

    const LEVELS = [['||'], ['&&'], ['|'], ['^'], ['&'], ['==', '!='], ['<', '<=', '>', '>='], ['<<', '>>'], ['+', '-'], ['*', '/', '%']];
    const apply = (op: string, a: Val, b: Val, line: number): Val => {
      if (op === '<<' || op === '>>') { const t = promote(a.t), s = b.v & 31; return { v: op === '<<' ? wrap(a.v << s, t) : t === 'u32' ? a.v >>> s : a.v >> s, t }; }
      const t = common(a.t, b.t), x = cast(a.v, a.t, t), y = cast(b.v, b.t, t);
      switch (op) {
        case '==': return { v: +(x === y), t: 'i32' }; case '!=': return { v: +(x !== y), t: 'i32' }; case '<': return { v: +(x < y), t: 'i32' }; case '<=': return { v: +(x <= y), t: 'i32' }; case '>': return { v: +(x > y), t: 'i32' }; case '>=': return { v: +(x >= y), t: 'i32' };
        case '+': return { v: wrap(x + y, t), t }; case '-': return { v: wrap(x - y, t), t }; case '*': return { v: t === 'f32' ? Math.fround(x * y) : wrap(Math.imul(x, y), t), t };
        case '/': if (t !== 'f32' && y === 0) throw new CError(`line ${line}: division by zero`); return { v: t === 'f32' ? Math.fround(x / y) : wrap(Math.trunc(x / y), t), t };
        case '%': if (y === 0) throw new CError(`line ${line}: division by zero`); return { v: wrap(x % y, t), t }; case '&': return { v: wrap(x & y, t), t }; case '|': return { v: wrap(x | y, t), t }; default: return { v: wrap(x ^ y, t), t };
      }
    };
    function primary(): Ex {
      const k = cur(), line = k.line;
      if (k.n) { p++; const n = k.n; return () => n; }
      if (take('true')) return () => ({ v: 1, t: 'i32' }); if (take('false')) return () => ({ v: 0, t: 'i32' });
      if (is('(')) { p++; if (typeAhead()) { const { t } = type(); need(')'); const e = unary(); return f => { const a = e(f); return { v: cast(a.v, a.t, t), t }; }; } const e = comma(); need(')'); return e; }
      const n = ident();
      if (take('(')) {
        const args: Ex[] = []; if (!take(')')) { do args.push(assign()); while (take(',')); need(')'); }
        const nat = self.native[n]; if (nat) return f => ({ v: wrap(nat.call(...args.map(a => a(f).v)), nat.type), t: nat.type });
        if (!self.fns.has(n)) fail(`the function "${n}" is not declared`);
        return f => { const d = self.fns.get(n)!; if (!d.body) throw new CError(`line ${line}: "${n}" has no body`); if (args.length !== d.params.length) throw new CError(`line ${line}: "${n}" needs ${d.params.length} values`); const m = new Map<string, Cell>(); d.params.forEach((q, i) => { const a = args[i]!(f); m.set(q.n, { t: q.t, v: [cast(a.v, a.t, q.t)], size: 1, const: false }); }); const g: Frame = { vars: [m], ret: { v: 0, t: d.type } }; d.body(g); return g.ret; };
      }
      const t = known(n);
      if (take('[')) { const i = comma(); need(']'); const r: Ex & { at?: (f: Frame) => { c: Cell; i: number } } = f => { const c = cell(f, n); return { v: c.v[at(c, i(f).v, n, line)]!, t }; }; r.at = f => { const c = cell(f, n); return { c, i: at(c, i(f).v, n, line) }; }; return r; }
      if (arrays.has(n)) fail(`"${n}" is an array and needs an index`);
      const r: Ex & { at?: (f: Frame) => { c: Cell; i: number } } = f => ({ v: cell(f, n).v[0]!, t }); r.at = f => ({ c: cell(f, n), i: 0 }); return r;
    }
    const place = (e: Ex) => (e as Ex & { at?: (f: Frame) => { c: Cell; i: number } }).at ?? fail('this cannot be assigned');
    const store = (f: Frame, w: (f: Frame) => { c: Cell; i: number }, a: Val, line: number): Val => { const { c, i } = w(f); if (c.const) throw new CError(`line ${line}: this value is const`); c.v[i] = cast(a.v, a.t, c.t); return { v: c.v[i]!, t: c.t }; };
    function postfix(): Ex { const e = primary(), line = cur().line; if (is('++') || is('--')) { const d = is('++') ? 1 : -1; p++; const w = place(e); return f => { const old = e(f); store(f, w, apply('+', old, { v: d, t: 'i32' }, line), line); return old; }; } return e; }
    function unary(): Ex { const t = cur().t, line = cur().line; if (t === '++' || t === '--') { p++; const e = unary(), w = place(e); return f => store(f, w, apply('+', e(f), { v: t === '++' ? 1 : -1, t: 'i32' }, line), line); } if (['-', '!', '~', '+'].includes(t)) { p++; const e = unary(); return f => { const a = e(f), k = promote(a.t); return t === '!' ? { v: a.v ? 0 : 1, t: 'i32' } : { v: t === '-' ? wrap(-a.v, k) : t === '~' ? wrap(~a.v, k) : a.v, t: k }; }; } return postfix(); }
    function level(l: number): Ex { if (l === LEVELS.length) return unary(); let a = level(l + 1); while (LEVELS[l]!.includes(cur().t)) { const op = cur().t, line = cur().line; p++; const x = a, y = level(l + 1); a = op === '&&' ? f => ({ v: x(f).v && y(f).v ? 1 : 0, t: 'i32' }) : op === '||' ? f => ({ v: x(f).v || y(f).v ? 1 : 0, t: 'i32' }) : f => apply(op, x(f), y(f), line); } return a; }
    function assign(): Ex { const e = level(0), t = cur().t, line = cur().line; if (take('?')) { const a = assign(); need(':'); const b = assign(); return f => (e(f).v ? a(f) : b(f)); } if (t === '=') { p++; const w = place(e), r = assign(); return f => store(f, w, r(f), line); } if (/^(<<|>>|[-+*/%&|^])=$/.test(t)) { p++; const w = place(e), r = assign(), op = t.slice(0, -1); return f => store(f, w, apply(op, e(f), r(f), line), line); } return e; }
    function comma(): Ex { let e = assign(); while (take(',')) { const a = e, b = assign(); e = f => { a(f); return b(f); }; } return e; }

    const local = (): St => { const { t, c } = type(), list: { n: string; size: number; init: Ex[] | null; arr: boolean; line: number }[] = []; do { const line = cur().line, n = ident(); let size = 1, arr = false; if (take('[')) { arr = true; size = comma()({ vars: [], ret: { v: 0, t: 'void' } }).v; need(']'); } let init: Ex[] | null = null; if (take('=')) { if (take('{')) { init = []; if (!is('}')) do init.push(assign()); while (take(',') && !is('}')); need('}'); } else init = [assign()]; } scopes.at(-1)!.set(n, t); if (arr) arrays.add(n); else arrays.delete(n); list.push({ n, size, init, arr, line }); } while (take(',')); need(';'); return f => { for (const d of list) { const v = Array<number>(d.size).fill(d.init || d.arr ? 0 : wrap(0xa5a5a5a5, t)); d.init?.forEach((e, i) => { const a = e(f); v[i] = cast(a.v, a.t, t); }); f.vars.at(-1)!.set(d.n, { t, v, size: d.size, const: c }); } return 'next'; }; };
    function block(): St { need('{'); scopes.push(new Map()); const list: St[] = []; while (!take('}')) { if (is('<end>')) fail('"}" is missing'); list.push(statement()); } scopes.pop(); return f => { f.vars.push(new Map()); try { for (const s of list) { const r = s(f); if (r !== 'next') return r; } return 'next'; } finally { f.vars.pop(); } }; }
    function statement(): St {
      const line = cur().line; if (is('{')) return block(); if (take(';')) return () => 'next'; if (typeAhead()) return local();
      if (take('if')) { need('('); const c = comma(); need(')'); const a = statement(), b = take('else') ? statement() : null; return f => (c(f).v ? a(f) : b ? b(f) : 'next'); }
      const turn = (line: number) => { if (--self.fuel < 0) throw new CError(`line ${line}: this loop does not end. The board hangs here`); };
      if (take('while')) { need('('); const c = comma(); need(')'); const b = statement(); return f => { while (c(f).v) { turn(line); const r = b(f); if (r === 'break') break; if (r === 'return') return r; } return 'next'; }; }
      if (take('do')) { const b = statement(); need('while'); need('('); const c = comma(); need(')'); need(';'); return f => { do { turn(line); const r = b(f); if (r === 'break') break; if (r === 'return') return r; } while (c(f).v); return 'next'; }; }
      if (take('for')) { need('('); scopes.push(new Map()); const a: St = typeAhead() ? local() : is(';') ? (p++, () => 'next') : (() => { const e = comma(); need(';'); return (f: Frame) => { e(f); return 'next' as Flow; }; })(), c = is(';') ? null : comma(); need(';'); const s = is(')') ? null : comma(); need(')'); const b = statement(); scopes.pop(); return f => { f.vars.push(new Map()); try { for (a(f); !c || c(f).v; s?.(f)) { turn(line); const r = b(f); if (r === 'break') break; if (r === 'return') return r; } return 'next'; } finally { f.vars.pop(); } }; }
      if (take('return')) { const e = is(';') ? null : comma(); need(';'); return f => { if (e) { const a = e(f); f.ret = { v: cast(a.v, a.t, f.ret.t), t: f.ret.t }; } return 'return'; }; }
      if (take('break')) { need(';'); return () => 'break'; } if (take('continue')) { need(';'); return () => 'continue'; }
      if (['switch', 'goto', 'struct', 'union', 'enum', 'typedef'].includes(cur().t)) fail(`"${cur().t}" is not supported here`);
      const e = comma(); need(';'); return f => { e(f); return 'next'; };
    }
    while (!is('<end>')) {
      const { t, c } = type(), line = cur().line, n = ident();
      if (take('(')) { const params: Fn['params'] = []; if (!take(')')) { if (is('void') && T[p + 1]!.t === ')') p += 2; else { do { const q = type(); params.push({ t: q.t, n: ident() }); } while (take(',')); need(')'); } } if (take(';')) { if (!this.fns.has(n)) this.fns.set(n, { type: t, params, body: null, line }); continue; } const fn: Fn = { type: t, params, body: null, line }; this.fns.set(n, fn); scopes.push(new Map(params.map(q => [q.n, q.t]))); fn.body = block(); scopes.pop(); continue; }
      let name = n; do { let size = 1; if (name === '') name = ident(); const arr = take('['); if (arr) { size = is(']') ? 0 : comma()({ vars: [], ret: { v: 0, t: 'void' } }).v; need(']'); } let v: number[] = []; if (take('=')) { const one = () => { const a = assign()({ vars: [], ret: { v: 0, t: 'void' } }); return cast(a.v, a.t, t); }; if (take('{')) { if (!is('}')) do v.push(one()); while (take(',') && !is('}')); need('}'); } else v = [one()]; } size = size || v.length; while (v.length < size) v.push(0); this.globals.set(name, { t, v, size, const: c }); scopes[0]!.set(name, t); if (arr) arrays.add(name); name = ''; } while (take(',')); need(';');
    }
  }
  /* run one function; `fuel` limits the loop turns, so a program that hangs is reported instead of hanging the page */
  call(name: string, args: number[] = [], fuel = 200000): number {
    const d = this.fns.get(name); if (!d?.body) throw new CError(`there is no function "${name}"`);
    this.fuel = fuel; const m = new Map<string, Cell>(); d.params.forEach((q, i) => m.set(q.n, { t: q.t, v: [wrap(args[i] ?? 0, q.t)], size: 1, const: false })); const f: Frame = { vars: [m], ret: { v: 0, t: d.type } }; d.body(f); return f.ret.v;
  }
  read(name: string, i = 0): number { const c = this.globals.get(name); if (!c) throw new CError(`there is no global variable "${name}"`); return c.v[i]!; }
}
