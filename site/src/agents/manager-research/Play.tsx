import { useState } from 'react';
import { Slider } from '@/components/agents/Slider';
import { useWidth } from '@/components/home/useSize';
import { phi } from '../stats';

/* yearly noise of a typical long/short manager around its benchmark, in percent */
const NOISE = 4.3;

export default function Play() {
  const [skill, setSkill] = useState(2), [years, setYears] = useState(5), [ref, W] = useWidth<HTMLDivElement>(700);
  const se = NOISE / Math.sqrt(years), chance = 1 - phi(skill / se), need = Math.ceil((1.645 * NOISE / skill) ** 2), one = Math.round(1 / Math.max(chance, .0005));
  const H = 260, B = 30, span = 9, x = (v: number) => (v + span) / (2 * span) * W, dens = (v: number) => Math.exp(-((v / se) ** 2) / 2) / se, top = Math.max(1 / se, .42), y = (d: number) => H - B - d / top * (H - B - 40), pts = Array.from({ length: 241 }, (_, i) => -span + i / 240 * 2 * span);
  const area = (from: number) => { const p = pts.filter(v => v >= from); return `M${x(from).toFixed(1)} ${H - B} L${x(from).toFixed(1)} ${y(dens(from)).toFixed(1)} ${p.map(v => `L${x(v).toFixed(1)} ${y(dens(v)).toFixed(1)}`).join(' ')} L${x(span)} ${H - B}Z`; };
  return (
    <div className="grid items-center gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <div ref={ref}><svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`About one in ${one} managers without skill looks at least as good`} className="block">
        <path d={area(-span)} fill="var(--c-green)" opacity=".4" /><path d={area(skill)} fill="var(--c-gold)" /><line x1="0" x2={W} y1={H - B} y2={H - B} className="stroke-graphite" />
        {[-8, -4, 0, 4, 8].map(v => <text key={v} x={x(v)} y={H - 8} textAnchor="middle" className="num fill-faint text-[12.5px]">{v > 0 ? `+${v}` : String(v).replace('-', '−')}%</text>)}
        <line x1={x(skill)} x2={x(skill)} y1="16" y2={H - B} stroke="var(--c-gold)" strokeWidth="2.5" /><circle cx={x(skill)} cy="16" r="5" fill="var(--c-gold)" /><text x={x(skill) + 12} y="21" className="fill-ink text-[14px] font-medium">Your manager</text>
      </svg></div>
      <div>
        <div className="space-y-7"><Slider label="Real skill" value={skill} min={.5} max={6} step={.5} show={`${skill}% a year`} onChange={setSkill} /><Slider label="Years you have watched" value={years} min={1} max={25} step={1} show={String(years)} onChange={setYears} /></div>
        <p className="mt-8 text-[19px] leading-[1.5] tracking-[-.01em] text-ink" aria-live="polite">{one <= 1 ? 'Almost every' : one > 1000 ? 'Fewer than one in 1,000' : `About one in ${one}`} managers without skill {one > 1 ? 'looks' : 'look'} just as good.{years >= need ? ' That is enough to be fairly sure.' : ` You would need about ${need} years to be fairly sure.`}</p>
      </div>
    </div>
  );
}
