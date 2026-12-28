/* Runs the C source of the flight controller. It understands the same part of C as lib/tinyc.ts, with the same results
   to the last bit, but it writes JavaScript instead of walking through the program: the interpreter needs about 0.2 ms for
   one run, too much for a phone at 500 runs a second. It can also note which lines of the source have just run.
   firmware/flight-controller/check.mjs compares both with a real C compiler. */
import { CError, Program } from '../../lib/tinyc.ts';

type Type = 'u8' | 'i8' | 'u16' | 'i16' | 'u32' | 'i32' | 'f32' | 'void';
const TYPES: Record<string, Type> = { uint8_t: 'u8', int8_t: 'i8', uint16_t: 'u16', int16_t: 'i16', uint32_t: 'u32', int32_t: 'i32', int: 'i32', float: 'f32', void: 'void' };
const ARRAY: Record<string, string> = { u8: 'Uint8Array', i8: 'Int8Array', u16: 'Uint16Array', i16: 'Int16Array', u32: 'Uint32Array', i32: 'Int32Array', f32: 'Float32Array' };
interface Tok { t: string; line: number; n?: { v: number; t: Type } }
/* one expression: JavaScript text, its C type, the same as a yes-or-no question, and where it can be stored */
interface Ex { js: string; t: Type; b?: string; spot?: boolean }

export interface Chip { call(name: string, args?: number[]): number; read(name: string, i?: number): number }
/* for every line of the source, the run in which it was last carried out (0 = never), and where its statement ends */
export interface Trace { run: Uint32Array; seen: Uint32Array; end: Uint32Array }
export const trace = (source: string): Trace => { const n = source.split('\n').length + 2; return { run: new Uint32Array(1), seen: new Uint32Array(n), end: new Uint32Array(n) }; };

const ROOT = { sqrtf: { type: 'f32' as const, call: (x: number) => Math.sqrt(x) } };
/* the reference: slower, and used by the tests and wherever a browser does not allow new code */
export const interpret = (source: string): Chip => new Program(source, ROOT);

function lex(text: string): Tok[] {
  /* Windows ends its lines with two characters; the C code must read the same either way */
  const source = text.replace(/\r/g, '');
  const defines = new Map<string, Tok[]>(), out: Tok[] = [];
  const scan = (s: string, line: number): Tok[] => {
    const list: Tok[] = [], re = /(\s+)|(\d+\.\d*(?:[eE][-+]?\d+)?[fF]?)|(0[xX][0-9a-fA-F]+[uUlL]*|\d+[uUlL]*)|([A-Za-z_]\w*)|(<<=|>>=|\+\+|--|\+=|-=|\*=|\/=|%=|&=|\|=|\^=|<<|>>|<=|>=|==|!=|&&|\|\||[-+*/%=<>!&|^~?:;,()[\]{}])/gy;
    while (re.lastIndex < s.length) {
      const from = re.lastIndex, m = re.exec(s);
      if (!m) throw new CError(`line ${line}: cannot read "${s.slice(from, from + 10)}"`);
      if (m[2]) list.push({ t: '#', line, n: { v: Math.fround(parseFloat(m[2])), t: 'f32' } });
      else if (m[3]) { const v = Number(m[3].replace(/[uUlL]+$/, '')); list.push({ t: '#', line, n: { v, t: /[uU]/.test(m[3]) || v > 0x7fffffff ? 'u32' : 'i32' } }); } else if (!m[1]) list.push({ t: m[0], line });
    }
    return list;
  };
  source.replace(/\/\*[\s\S]*?\*\//g, c => c.replace(/[^\n]/g, ' ')).split('\n').forEach((raw, i) => {
    const l = raw.replace(/\/\/.*$/, ''), d = /^\s*#\s*define\s+(\w+)\s+(.*)$/.exec(l);
    if (d) defines.set(d[1]!, scan(d[2]!, i + 1));
    else if (!/^\s*#/.test(l)) for (const t of scan(l, i + 1)) { const m = defines.get(t.t); if (m) out.push(...m.map(x => ({ ...x, line: t.line }))); else out.push(t); }
  });
  out.push({ t: '<end>', line: source.split('\n').length });
  return out;
}

const promote = (t: Type): Type => (t === 'f32' || t === 'u32' ? t : 'i32'), common = (a: Type, b: Type): Type => { const x = promote(a), y = promote(b); return x === 'f32' || y === 'f32' ? 'f32' : x === 'u32' || y === 'u32' ? 'u32' : 'i32'; };
const RANGE: Record<string, [number, number]> = { u8: [0, 255], i8: [-128, 127], u16: [0, 65535], i16: [-32768, 32767], u32: [0, 4294967295], i32: [-2147483648, 2147483647] };
function cast(e: Ex, to: Type): string {
  const { js, t: from } = e;
  if (from === to || to === 'void') return js;
  if (to === 'f32') return /^-?\d+$/.test(js) && Math.fround(Number(js)) === Number(js) ? js : `F(${js})`;
  if (from !== 'f32' && RANGE[from]![0] >= RANGE[to]![0] && RANGE[from]![1] <= RANGE[to]![1]) return js;
  return { u8: `(${js}&255)`, i8: `(${js}<<24>>24)`, u16: `(${js}&65535)`, i16: `(${js}<<16>>16)`, u32: `(${js}>>>0)`, i32: `(${js}|0)` }[to as 'u8'];
}

export function translate(source: string, marks = false): { js: string; ends: [number, number][] } {
  const T = lex(source), scopes: Map<string, { t: Type; size: number; fixed: boolean }>[] = [new Map()], fns = new Map<string, { t: Type; args: Type[] }>(), hoisted: string[] = [], ends: [number, number][] = [];
  let p = 0, inside = '', count = 0;
  const cur = () => T[p]!, fail = (m: string): never => { throw new CError(`line ${cur().line}: ${m}`); }, is = (t: string) => cur().t === t, take = (t: string) => is(t) && (p++, true), need = (t: string) => { if (!take(t)) fail(`expected "${t}", found "${cur().n?.v ?? cur().t}"`); };
  const name = () => { const t = cur().t; if (!/^[A-Za-z_]\w*$/.test(t)) fail(`expected a name, found "${t}"`); p++; return t; };
  const typeNext = (k = p) => { while (T[k]!.t === 'static' || T[k]!.t === 'const') k++; return T[k]!.t in TYPES; };
  const type = () => { let fixed = false; while (is('static') || is('const')) { if (is('const')) fixed = true; p++; } const n = cur().t; if (!(n in TYPES)) fail(`the type "${n}" is not supported`); p++; return { t: TYPES[n]!, fixed }; };
  const known = (n: string) => { for (let i = scopes.length - 1; i >= 0; i--) { const v = scopes[i]!.get(n); if (v) return v; } return fail(`"${n}" is not declared`); };
  const yes = (e: Ex) => e.b ?? e.js, ask = (b: string): Ex => ({ js: `+(${b})`, t: 'i32', b });

  const apply = (op: string, a: Ex, b: Ex, line: number): Ex => {
    if (op === '<<' || op === '>>') { const t = promote(a.t); return { js: cast({ js: `(${a.js}${op === '>>' && t === 'u32' ? '>>>' : op}(${b.js}&31))`, t: 'f32' }, t), t }; }
    const t = common(a.t, b.t), x = cast(a, t), y = cast(b, t);
    if (['==', '!=', '<', '<=', '>', '>='].includes(op)) return ask(`${x}${op === '==' ? '===' : op === '!=' ? '!==' : op}${y}`);
    if (t === 'f32') { if (!'+-*/'.includes(op)) fail(`"${op}" needs whole numbers`); return { js: `F(${x}${op} ${y})`, t }; }
    const end = t === 'u32' ? '>>>0' : '|0';
    if (op === '*') return { js: t === 'u32' ? `(I(${x},${y})>>>0)` : `I(${x},${y})`, t };
    if (op === '/' || op === '%') return { js: `(${x}${op}Z(${y},${line})${end})`, t };
    return { js: `(${x}${op} ${y}${end})`, t };
  };
  function primary(): Ex {
    const k = cur();
    if (k.n) { p++; return { js: String(k.n.v), t: k.n.t }; }
    if (take('(')) { if (typeNext()) { const { t } = type(); need(')'); return { js: cast(unary(), t), t }; } const e = assign(); need(')'); return { ...e, js: `(${e.js})`, b: e.b && `(${e.b})`, spot: false }; }
    const n = name();
    if (take('(')) {
      const args: Ex[] = []; if (!take(')')) { do args.push(assign()); while (take(',')); need(')'); }
      if (n === 'sqrtf') return { js: `F(Math.sqrt(${cast(args[0]!, 'f32')}))`, t: 'f32' };
      const f = fns.get(n);
      if (!f) return fail(`the function "${n}" is not declared`);
      if (n === inside) fail('a function that calls itself is not allowed here');
      if (f.args.length !== args.length) fail(`"${n}" needs ${f.args.length} values`);
      return { js: `f_${n}(${args.map((a, i) => cast(a, f.args[i]!)).join(',')})`, t: f.t };
    }
    const v = known(n);
    if (take('[')) { const i = assign(); need(']'); if (!v.size) fail(`"${n}" is not an array`); return { js: `v_${n}[X(${i.js},${v.size},${k.line})]`, t: v.t, spot: !v.fixed }; }
    if (v.size) fail(`"${n}" is an array and needs an index`);
    return { js: `v_${n}`, t: v.t, spot: !v.fixed };
  }
  const store = (to: Ex, e: Ex): Ex => { if (!to.spot) fail('this cannot be changed'); if (/=[^=]/.test(to.js.replace(/[=!<>]==?/g, ''))) fail('the index is too complicated'); return { js: `(${to.js}=${cast(e, to.t)})`, t: to.t }; };
  const step = (e: Ex, by: string, line: number) => store(e, apply(by, e, { js: '1', t: 'i32' }, line));
  function postfix(): Ex { const e = primary(), op = cur().t, line = cur().line; if (op !== '++' && op !== '--') return e; p++; if (e.t === 'f32') fail(`"${op}" is for whole numbers here`); /* the old value is the new one, one step back */ return { js: cast(apply(op === '++' ? '-' : '+', step(e, op[0]!, line), { js: '1', t: 'i32' }, line), e.t), t: e.t }; }
  function unary(): Ex {
    const op = cur().t, line = cur().line;
    if (op === '++' || op === '--') { p++; return step(unary(), op[0]!, line); }
    if (op === '!') { p++; return ask(`!(${yes(unary())})`); }
    if (op === '-' || op === '~' || op === '+') { p++; const e = unary(), t = promote(e.t); if (op === '-' && /^\d[\d.e-]*$/.test(e.js) && e.js !== '0') return { js: `-${e.js}`, t }; return { js: op === '+' ? e.js : t === 'f32' ? `(-${e.js})` : cast({ js: `(${op} ${e.js})`, t: 'f32' }, t), t }; }
    return postfix();
  }
  const LEVELS = [['||'], ['&&'], ['|'], ['^'], ['&'], ['==', '!='], ['<', '<=', '>', '>='], ['<<', '>>'], ['+', '-'], ['*', '/', '%']];
  function level(l: number): Ex { if (l === LEVELS.length) return unary(); let a = level(l + 1); while (LEVELS[l]!.includes(cur().t)) { const { t: op, line } = cur(); p++; const b = level(l + 1); a = op === '&&' || op === '||' ? ask(`((${yes(a)})${op}(${yes(b)})?true:false)`) : apply(op, a, b, line); } return a; }
  function assign(): Ex {
    const e = level(0), { t: op, line } = cur();
    if (take('?')) { const a = assign(); need(':'); const b = assign(), t = a.t === b.t ? a.t : common(a.t, b.t); return { js: `(${yes(e)}?${cast(a, t)}:${cast(b, t)})`, t }; }
    if (op === '=') { p++; return store(e, assign()); }
    if (/^(<<|>>|[-+*/%&|^])=$/.test(op)) { p++; return store(e, apply(op.slice(0, -1), e, assign(), line)); }
    return e;
  }

  /* variables, inside a function or outside. Local arrays live outside, because no function here can call itself */
  function declare(local: boolean): string {
    const { t, fixed } = type(), out: string[] = [];
    do {
      const n = name(); let size = 0;
      if (take('[')) { size = Number(assign().js); need(']'); if (!(size > 0)) fail('the size of an array must be a number'); }
      const v = `v_${n}`;
      let init: string[] | null = null;
      if (take('=')) { if (take('{')) { init = []; do init.push(cast(assign(), t)); while (take(',')); need('}'); } else init = [cast(assign(), t)]; }
      if (size && local) { const h = `a${count++}`; hoisted.push(`const ${h}=new ${ARRAY[t]}(${size});`); out.push(`const ${v}=${h};${v}.fill(0);${(init ?? []).map((x, i) => `${v}[${i}]=${x};`).join('')}`); }
      else if (size) out.push(`const ${v}=new ${ARRAY[t]}(${size});${(init ?? []).map((x, i) => `${v}[${i}]=${x};`).join('')}`);
      else out.push(`let ${v}=${init ? init[0] : local ? cast({ js: '2779096485', t: 'f32' }, t) : 0};`);
      scopes.at(-1)!.set(n, { t, size, fixed });
    } while (take(','));
    need(';');
    return out.join('');
  }
  const mark = (line: number) => (marks ? `L[${line}]=R[0];` : ''), until = (line: number) => { const e = T[p - 1]!.line; if (marks) ends.push([line, e]); };
  function block(): string { need('{'); scopes.push(new Map()); let s = ''; while (!take('}')) { if (is('<end>')) fail('"}" is missing'); s += statement(); } scopes.pop(); return `{${s}}`; }
  const branch = (): string => { const s = statement(); return `{${s}}`; };
  function statement(): string {
    const line = cur().line, m = mark(line);
    if (is('{')) return block();
    if (take(';')) return ';';
    if (typeNext()) { const s = declare(true); until(line); return m + s; }
    if (take('if')) { need('('); const c = yes(assign()); need(')'); until(line); const a = branch(), b = take('else') ? `else ${branch()}` : ''; return `${m}if(${c})${a}${b}`; }
    if (take('while')) { need('('); const c = yes(assign()); need(')'); until(line); return `${m}while(${c})${branch()}`; }
    if (take('for')) { need('('); scopes.push(new Map()); const a = typeNext() ? declare(true) : (e => `${e.js};`)(assign()); if (!T[p - 1]!.t.includes(';')) need(';'); const c = yes(assign()); need(';'); const s = assign().js; need(')'); until(line); const b = branch(); scopes.pop(); return `${m}for(${a}${c};${s})${b}`; }
    if (take('return')) { const e = is(';') ? null : assign(); need(';'); until(line); return `${m}return ${e ? cast(e, fns.get(inside)!.t) : ''};`; }
    if (is('break') || is('continue')) { const w = name(); need(';'); return `${m}${w};`; }
    const e = assign(); need(';'); until(line); return `${m}${e.js};`;
  }

  let body = ''; const calls: string[] = [], reads: string[] = [];
  while (!is('<end>')) {
    const start = p, { t } = type(), n = name();
    if (!take('(')) { p = start; body += `${declare(false)}\n`; continue; }
    const args: { n: string; t: Type }[] = [];
    if (is('void') && T[p + 1]!.t === ')') p += 2; else if (!take(')')) { do { const q = type(); args.push({ n: name(), t: q.t }); } while (take(',')); need(')'); }
    fns.set(n, { t, args: args.map(a => a.t) }); inside = n;
    scopes.push(new Map(args.map(a => [a.n, { t: a.t, size: 0, fixed: false }])));
    body += `function f_${n}(${args.map(a => `v_${a.n}`).join(',')})${block()}\n`;
    scopes.pop(); inside = '';
    calls.push(`${n}(${args.map((_, i) => `x${i}`).join(',')}){return f_${n}(${args.map((a, i) => cast({ js: `x${i}`, t: a.t === 'f32' ? 'i32' : 'f32' }, a.t)).join(',')})}`);
  }
  for (const [n, v] of scopes[0]!) reads.push(`${n}:${v.size ? `i=>v_${n}[i]` : `()=>v_${n}`}`);
  return { ends, js: `"use strict";const F=Math.fround,I=Math.imul,X=(i,n,l)=>{if(i<0||i>=n)throw new Error("line "+l+": outside the array");return i},Z=(y,l)=>{if(y===0)throw new Error("line "+l+": division by zero");return y};\n${hoisted.join('')}\n${body}return{calls:{${calls.join(',')}},reads:{${reads.join(',')}}}` };
}

export function load(source: string, t?: Trace): Chip {
  const { js, ends } = translate(source, !!t);
  for (const [a, b] of ends) if (t) t.end[a] = Math.max(t.end[a]!, b);
  let made: { calls: Record<string, (...a: number[]) => number>; reads: Record<string, (i: number) => number> };
  try { made = new Function('L', 'R', js)(t?.seen, t?.run); } catch (e) { if (e instanceof EvalError) return interpret(source); throw e; }
  return { call: (n, a = []) => made.calls[n]!(...a), read: (n, i = 0) => made.reads[n]!(i) };
}
