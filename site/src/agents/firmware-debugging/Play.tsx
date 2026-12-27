import { useMemo, useState } from 'react';
import { Slider } from '@/components/agents/Slider';
import { useWidth } from '@/components/home/useSize';
import type { Run } from '../core';
import { finalCode } from './spec';
import { CODE, FIXED, board, runTests } from './world';

const runs = import.meta.glob<{ default: Run }>('./run.json', { eager: true }), END = 100;
export default function Play() {
  const [hot, setHot] = useState(68), [ref, W] = useWidth<HTMLDivElement>(900), H = 118, L = 4, x = (s: number) => L + s / END * (W - 2 * L), y = (t: number) => 92 - (t / 10 - 25) / 35 * 78;
  const good = useMemo(() => { const run = Object.values(runs)[0]?.default, c = run ? finalCode(run.steps) : FIXED; return runTests(c).failures.length ? FIXED : c; }, []);
  const rows = useMemo(() => [{ name: 'Before', code: CODE }, { name: 'After the repair', code: good }].map(r => ({ ...r, s: board(r.code, END, ms => ({ reading: ms < hot * 1000 ? 300 : 550, valid: true }), 250) })), [hot, good]);
  const late = rows.map(r => { const on = r.s.find(p => p.s >= hot && p.values[1]); return on ? on.s - hot : null; });
  return (
    <div>
      <div className="max-w-[420px]"><Slider label="The battery gets hot at second" value={hot} min={5} max={90} step={1} show={String(hot)} onChange={setHot} /></div>
      <div ref={ref} className="mt-8">{rows.map((r, k) => (
        <div key={r.name} className="mb-7"><div className="flex items-baseline justify-between gap-6 text-[15px]"><span className="font-medium text-ink">{r.name}</span><span className={late[k] !== null && late[k]! < 3 ? 'text-teal' : 'text-sand-ink'}>{late[k] === null ? 'The pump never starts' : `The pump starts after ${late[k]!.toFixed(1)} seconds`}</span></div>
          <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${r.name}: temperature the controller believes, and the pump`} className="mt-2 block">
            <line x1={x(65.536)} x2={x(65.536)} y1="0" y2="96" stroke="var(--c-gold)" strokeDasharray="3 4" />{k === 0 && <text x={x(65.536) - 7} y="11" textAnchor="end" className="fill-sand-ink text-[12.5px]">The timer starts again</text>}
            <path d={r.s.map((p, i) => `${i ? 'L' : 'M'}${x(p.s).toFixed(1)} ${y(p.reading).toFixed(1)}`).join('')} fill="none" className="stroke-graphite" strokeWidth="1.5" /><path d={r.s.map((p, i) => `${i ? 'L' : 'M'}${x(p.s).toFixed(1)} ${y(p.values[0]!).toFixed(1)}`).join('')} fill="none" stroke="var(--c-green)" strokeWidth="2.2" />
            {r.s.map((p, i) => (p.values[1] ? <rect key={i} x={x(p.s)} y="102" width={(W - 2 * L) / END * .25 + .6} height="9" fill="var(--c-green)" /> : null))}<line x1={L} x2={W - L} y1="111" y2="111" className="stroke-line" />
          </svg></div>))}</div>
      <p className="max-w-[70ch] text-[14px] text-faint">Gray is the real temperature, green what the controller believes. The bar below shows when the pump runs. The time axis covers {END} seconds.</p>
    </div>
  );
}
