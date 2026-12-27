import { useState } from 'react';
import { FORECAST, RULES, TIMES, type Time } from './world';

const ROWS: { name: string; value: (t: Time) => number; limit: number; unit: string; least?: boolean }[] = [
  { name: 'Wind at the pad', value: t => FORECAST.find(f => f.time === t)!.ground, limit: RULES.ground, unit: ' m/s' }, { name: 'Wind shear', value: t => FORECAST.find(f => f.time === t)!.shear, limit: RULES.shear, unit: '%' },
  { name: 'Lightning', value: t => FORECAST.find(f => f.time === t)!.lightning, limit: RULES.lightning, unit: ' km', least: true }, { name: 'Wind at the landing site', value: t => FORECAST.find(f => f.time === t)!.landing, limit: RULES.landing, unit: ' m/s' }
];
export default function Play() {
  const [i, setI] = useState(0), [fixed, setFixed] = useState(false), [said, setSaid] = useState(false), t = TIMES[i]!, ok = (r: (typeof ROWS)[number], x: Time) => (r.least ? r.value(x) > r.limit : r.value(x) <= r.limit), sensor = fixed && i >= 1, broken = [...ROWS.filter(r => !ok(r, t)).map(r => r.name.toLowerCase()), ...(sensor ? [] : ['the helium sensors'])];
  const move = (k: number) => { setI(k); setSaid(false); }, cell = (good: boolean, on: boolean) => `block h-9 transition-colors ${good ? on ? 'bg-teal' : 'bg-teal/25' : on ? 'bg-sand' : 'bg-sand/20'}`;
  return (
    <div>
      <div className="overflow-x-auto"><table className="w-full min-w-[620px] border-separate border-spacing-x-1 border-spacing-y-1.5 text-left">
        <thead><tr><th scope="col" className="w-[210px]"><span className="sr-only">Rule</span></th>{TIMES.map((x, k) => <th key={x} scope="col" className="p-0"><button type="button" aria-pressed={k === i} onClick={() => move(k)} className={`num w-full py-2 text-[14.5px] transition-colors ${k === i ? 'font-semibold text-ink' : 'text-faint hover:text-ink'}`}>{x}</button></th>)}<th scope="col" className="w-[120px]"><span className="sr-only">Now chosen</span></th></tr></thead>
        <tbody>{ROWS.map(r => <tr key={r.name}><th scope="row" className="pr-4 text-[14.5px] font-normal text-muted">{r.name}</th>{TIMES.map((x, k) => <td key={x} className="p-0"><button type="button" tabIndex={-1} aria-label={`${r.name} at ${x}: ${ok(r, x) ? 'holds' : 'broken'}`} onClick={() => move(k)} className={`w-full ${cell(ok(r, x), k === i)}`} /></td>)}<td className={`num pl-4 text-[14.5px] ${ok(r, t) ? 'text-ink' : 'text-sand-ink'}`}>{r.value(t)}{r.unit}</td></tr>)}
          <tr><th scope="row" className="pr-4 text-[14.5px] font-normal text-muted">Helium sensors</th>{TIMES.map((x, k) => <td key={x} className="p-0"><span className={cell(fixed && k >= 1, k === i)} /></td>)}<td className={`pl-4 text-[14.5px] ${sensor ? 'text-ink' : 'text-sand-ink'}`}>{sensor ? 'Agree' : 'Disagree'}</td></tr></tbody>
      </table></div>
      <div className="mt-8 flex flex-wrap items-center gap-x-8 gap-y-5"><button type="button" onClick={() => setSaid(true)} className="h-12 rounded-xl bg-btn px-8 text-[16px] font-medium text-btn-ink">Go for {t}</button><label className="flex cursor-pointer items-center gap-3 text-[15px] text-ink"><input type="checkbox" role="switch" className="switch" checked={fixed} onChange={() => { setFixed(!fixed); setSaid(false); }} />Send the technician to switch out sensor B <span className="text-muted">(ready at 13:30)</span></label></div>
      <p className={`mt-6 min-h-[2em] text-[19px] leading-[1.5] tracking-[-.01em] ${said ? (broken.length ? 'text-sand-ink' : 'text-teal') : 'text-muted'}`} aria-live="polite">{!said ? 'Teal holds, gold is broken.' : broken.length ? `No launch. Still broken: ${broken.join(', ')}.` : t === '14:30' ? 'Go. Every rule holds, with more room than at any other time.' : 'Go. Every rule holds, but the landing wind is almost at its limit. Half an hour earlier would have been better.'}</p>
    </div>
  );
}
