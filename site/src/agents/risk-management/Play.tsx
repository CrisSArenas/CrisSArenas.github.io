import { useState } from 'react';
import { Slider } from '@/components/agents/Slider';
import { sum } from '../stats';
import { AI_HOLDINGS, HEDGES, HOLDINGS, SHOCKS, total, world } from './world';

const PICK = ['Sell broad stock futures', 'Sell technology futures'] as const;
export default function Play() {
  const [hard, setHard] = useState(100), [size, setSize] = useState(0), [which, setWhich] = useState<(typeof PICK)[number]>(PICK[0]), T = total(world()), m = SHOCKS['AI spending stops'].map(v => v * hard / 100);
  const loss = (b: number[]) => sum(b.slice(0, 5).map((x, k) => x * m[k]!)) / 100, rows = HOLDINGS.map(h => ({ name: h.name, v: loss(h.beta) * h.million })), help = loss(HEDGES[which]!.beta) * size, all = (sum(rows.map(r => r.v)) + help) / T * 100, big = Math.max(...rows.map(r => Math.abs(r.v)), Math.abs(help), 26), ok = all >= -8;
  const Row = ({ name, v, tone }: { name: string; v: number; tone: string }) => <li className="grid grid-cols-[minmax(0,1fr)_3.6rem] items-center gap-x-4 gap-y-1 py-1.5 sm:grid-cols-[11.5rem_minmax(0,1fr)_3.6rem]"><span className="text-[14px] text-muted max-sm:col-span-2">{name}</span><span className="block h-3"><span className={`block h-3 transition-[width] duration-200 ${tone}`} style={{ width: `${Math.abs(v) / big * 100}%` }} /></span><span className="num text-right text-[14px] text-ink">{v < -.05 ? '−' : v > .05 ? '+' : ''}{Math.abs(v).toFixed(1)}</span></li>;
  return (
    <div className="grid items-start gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <div><p className="mb-2 text-[14px] text-faint">Gain or loss of each holding, in $ million</p><ul>{rows.map(r => <Row key={r.name} name={r.name} v={r.v} tone={r.v >= 0 ? 'bg-teal' : AI_HOLDINGS.includes(r.name) ? 'bg-sand' : 'bg-graphite'} />)}{size > 0 && <Row name="Your hedge" v={help} tone="bg-teal" />}</ul></div>
      <div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Hedge">{PICK.map(p => <button key={p} type="button" aria-pressed={which === p} onClick={() => { setWhich(p); if (!size) setSize(80); }} className={`h-9 rounded-full px-4 text-[13.5px] ring-1 ring-inset transition-colors ${which === p ? 'text-teal ring-teal' : 'text-muted ring-line-strong hover:text-ink'}`}>{p}</button>)}</div>
        <div className="mt-7 space-y-7"><Slider label="Size of your hedge" value={size} min={0} max={200} step={5} show={`$${size} million`} onChange={setSize} /><Slider label="How hard AI spending falls" value={hard} min={0} max={140} step={5} show={hard === 0 ? 'Not at all' : hard === 100 ? 'It stops' : hard > 100 ? 'Worse than a stop' : `${hard}% of a stop`} onChange={setHard} /></div>
        <p className="mt-8 text-[19px] leading-[1.5] tracking-[-.01em] text-ink" aria-live="polite">The portfolio {all < 0 ? 'loses' : 'gains'} <span className={ok ? 'text-teal' : 'text-sand-ink'}>{Math.abs(all).toFixed(1)}%</span>. The limit is a loss of 8%. {ok ? 'You are inside it.' : size && which === PICK[0] ? 'Broad stocks hardly depend on AI spending, so this hedge protects against the wrong thing.' : 'You need a hedge that falls for the same reason.'}</p>
      </div>
    </div>
  );
}
