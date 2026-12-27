import { useMemo, useState } from 'react';
import { Slider } from '@/components/agents/Slider';
import { measure, world } from './world';

const signed = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)}%`;
/* how strongly each asset follows stocks and bonds; private assets are revalued late, so they hardly move at first */
const STOCKS = [1, 1.02, 1.12, 0, .12, .15, .1, 0], BONDS = [0, 0, 0, 1, .95, 0, 0, 0];

export default function Play() {
  const [stocks, setStocks] = useState(-20), [bonds, setBonds] = useState(5), w = useMemo(world, []);
  /* start from the policy itself, so that only the market moves the weights */
  const m = measure(w, w.assets.map((a, i) => a.policy * 12 * (1 + (STOCKS[i]! * stocks + BONDS[i]! * bonds) / 100))), out = w.assets.filter(a => m.outside.includes(a.name));
  return (
    <div className="grid items-start gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <ul aria-label="Weight of each asset inside its allowed range">
        {w.assets.map((a, i) => { const v = m.weights[i]!, bad = m.outside.includes(a.name), max = 40, x = (q: number) => `${q / max * 100}%`; return (
          <li key={a.name} className="grid grid-cols-[minmax(0,1fr)_3.4rem] items-center gap-x-5 py-2.5 sm:grid-cols-[11rem_minmax(0,1fr)_3.4rem]">
            <span className={`text-[14.5px] max-sm:col-span-2 ${bad ? 'text-sand-ink' : 'text-muted'}`}>{a.name}</span>
            <span className="relative block h-5"><span className="absolute top-1/2 h-px w-full bg-line" /><span className="absolute top-1/2 h-2.5 -translate-y-1/2 bg-line-strong" style={{ left: x(a.low), width: x(a.high - a.low) }} /><span className={`absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full transition-[left] duration-200 ${bad ? 'bg-sand' : 'bg-teal'}`} style={{ left: x(v) }} /></span>
            <span className={`num text-right text-[14.5px] font-medium ${bad ? 'text-sand-ink' : 'text-ink'}`}>{v.toFixed(1)}%</span>
          </li>); })}
      </ul>
      <div>
        <div className="space-y-7"><Slider label="Stocks" value={stocks} min={-50} max={50} step={1} show={signed(stocks)} onChange={setStocks} /><Slider label="Bonds" value={bonds} min={-20} max={20} step={1} show={signed(bonds)} onChange={setBonds} /></div>
        <p className="mt-8 text-[19px] leading-[1.5] tracking-[-.01em] text-ink" aria-live="polite">{out.length ? `${out.map(a => a.name).join(out.length > 2 ? ', ' : ' and ')} ${out.length > 1 ? 'are' : 'is'} outside the limits. The agent would draft a trade.` : 'Every weight is still inside its range. The agent would do nothing, which is often the right trade.'}</p>
      </div>
    </div>
  );
}
