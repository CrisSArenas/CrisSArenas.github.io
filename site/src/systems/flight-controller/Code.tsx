import { useEffect, useMemo, useRef } from 'react';
import { load, trace, type Trace } from './chip.ts';
import { flying } from './sim.ts';

const KEY = /\b(static|const|void|int|float|if|else|for|return|uint8_t|uint16_t|uint32_t|int16_t|int32_t)\b/;
/* comments, numbers and the words of C, each in its own quiet color */
function paint(line: string, inside: boolean): { parts: [string, string][]; inside: boolean } {
  const parts: [string, string][] = []; let rest = line;
  while (rest) {
    if (inside) { const e = rest.indexOf('*/'); if (e < 0) { parts.push(['note', rest]); return { parts, inside }; } parts.push(['note', rest.slice(0, e + 2)]); rest = rest.slice(e + 2); inside = false; continue; }
    const c = rest.indexOf('/*'), code = c < 0 ? rest : rest.slice(0, c);
    for (const t of code.split(/(\b[A-Za-z_]\w*\b)/)) if (t) parts.push([KEY.test(t) ? 'key' : 'code', t]);
    if (c < 0) break;
    rest = rest.slice(c); inside = true;
  }
  return { parts, inside };
}
/* The lines that run in an ordinary flight, from the ground to a quiet hover. Everything beyond them is running for a reason. */
function ordinary(source: string): Uint32Array { const t = trace(source); t.run[0] = 1; flying(load(source, t), 1, 5); return t.seen; }

const PLACES: [string, string][] = [['Which way is up', '/* ---- which way is up'], ['Balance', '/* ---- balance'], ['Four motors', '/* ---- four motors'], ['Failing gyro', '/* ---- can the gyros'], ['Silent radio', 'static void supervise'], ['Safe start', '/* ---- may it start'], ['One run', '/* ---- one run']];

export function Code({ source, lines, beat }: { source: string; lines: () => Trace | null; /* called again and again while the drone flies */ beat: (fn: (() => void) | null) => void }) {
  const box = useRef<HTMLDivElement>(null), text = useMemo(() => { let inside = false; return source.replace(/\n$/, '').split('\n').map(l => { const p = paint(l, inside); inside = p.inside; return p.parts; }); }, [source]);
  const usual = useMemo(() => ordinary(source), [source]);
  const go = (line: number, near = false) => { const b = box.current, row = b?.querySelectorAll<HTMLElement>('[data-n]')[line - 1]; if (b && row) b.scrollTo({ top: row.offsetTop - (near ? b.clientHeight * .3 : 10), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); };
  const find = (s: string) => source.slice(0, source.indexOf(s)).split('\n').length;
  useEffect(() => {
    const rows = [...box.current!.querySelectorAll<HTMLElement>('[data-n]')], state = rows.map(() => ''), b = box.current!; let touched = -1e9, looked = -1e9;
    /* never pull the text away from somebody who is reading or scrolling */
    const hands = () => { touched = performance.now(); };
    for (const e of ['wheel', 'pointerdown', 'touchmove', 'keydown']) b.addEventListener(e, hands, { passive: true });
    b.scrollTop = Math.max(0, (rows[find('/* ---- balance') - 1]?.offsetTop ?? 0) - 12);
    const draw = () => {
      const t = lines(); if (!t) return;
      const now = t.run[0]!, next = rows.map(() => ''), odd: number[] = [];
      for (let n = 1; n <= rows.length; n++) {
        const seen = t.seen[n]!; if (!seen) continue;
        const rare = !usual[n], age = now - seen;
        if (age > (rare ? 2400 : 160)) continue;
        for (let k = n; k <= Math.max(n, t.end[n]!); k++) if (next[k - 1] !== 'rare') next[k - 1] = rare ? 'rare' : 'run';
        if (rare) odd.push(n);
      }
      next.forEach((v, i) => { if (v !== state[i]) { state[i] = v; if (v) rows[i]!.dataset.s = v; else delete rows[i]!.dataset.s; } });
      /* something out of the ordinary is running and nobody can see it: go to where most of it is */
      const time = performance.now(), high = rows[0]!.offsetHeight, top = b.scrollTop / high, fits = Math.floor(b.clientHeight / high) - 4;
      if (!odd.length || odd.some(n => n > top && n < top + fits) || time - touched < 6000 || time - looked < 900) return;
      let best = odd[0]!, most = 0;
      for (const n of odd) { const k = odd.filter(m => m >= n && m < n + fits * .7).length; if (k > most) { most = k; best = n; } }
      looked = time; go(best, true);
    };
    draw(); beat(draw);
    return () => { beat(null); for (const e of ['wheel', 'pointerdown', 'touchmove', 'keydown']) b.removeEventListener(e, hands); };
    // the rows are drawn once and then marked directly, eight times a second
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-[13px]">
        <span className="font-medium text-ink">flight.c</span>
        {PLACES.map(([t, s]) => <button key={t} type="button" onClick={() => go(find(s))} className="py-0.5 text-muted underline decoration-line-strong underline-offset-4 transition-colors hover:text-ink hover:decoration-teal">{t}</button>)}
      </div>
      <div ref={box} tabIndex={0} role="region" aria-label="The C source of the flight controller. Lines that are running are marked." className="fc-source relative mt-3 h-[280px] overflow-auto overscroll-contain border-y border-line py-3 font-mono text-[11.5px] leading-[1.62] sm:h-[600px] sm:text-[12.5px]">
        <pre className="m-0 w-max min-w-full font-[inherit]">{text.map((parts, i) => <div key={i} data-n={i + 1}><span className="fc-n" aria-hidden="true">{i + 1}</span>{parts.length ? parts.map(([k, t], j) => <span key={j} className={`fc-${k}`}>{t}</span>) : ' '}</div>)}</pre>
      </div>
      <p className="mt-3 text-[13px] leading-relaxed text-muted"><span className="font-medium text-teal">Teal lines</span> are running now. <span className="font-medium text-sand-ink">Gold lines</span> run only because something is wrong.</p>
    </div>
  );
}
