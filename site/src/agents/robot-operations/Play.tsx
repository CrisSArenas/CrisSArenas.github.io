import { useRef, useState } from 'react';
import { Slider } from '@/components/agents/Slider';
import { BEST } from './spec';
import { CHARGE_TIMES, REPAIR_TIMES, ROBOTS, Shift, TRUCKS, clock, type Outcome, type Plan } from './world';

export default function Play() {
  const [plan, setPlan] = useState<Plan>({ robots: 45, charge_robots: 0, charge_at: '06:10', repair_at: '06:00' }), [shift, setShift] = useState<{ now: number; packed: number[] } | null>(null), [out, setOut] = useState<Outcome | null>(null), run = useRef(0);
  const set = (p: Partial<Plan>) => { run.current++; setPlan({ ...plan, ...p }); setShift(null); setOut(null); };
  const go = () => {
    const me = ++run.current, s = new Shift({ ...plan, charge_robots: Math.min(plan.charge_robots, plan.robots) }); setOut(null);
    /* two minutes of the shift at a time, so that the page stays quick while the robots drive */
    const step = () => { if (run.current !== me) return; for (let i = 0; i < 4 && !s.over; i++) { s.fleet.run(.5); s.look(); } setShift({ now: s.now, packed: TRUCKS.map((_, k) => s.packed(k)) }); if (s.over) setOut(s.outcome()); else window.setTimeout(step, 30); };
    step();
  };
  const busy = !!shift && !out;
  return (
    <div className="grid items-start gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
      <div>
        <div className="space-y-7">
          <Slider label="Robots at work" value={plan.robots} min={ROBOTS.least} max={ROBOTS.most} step={1} show={String(plan.robots)} onChange={v => set({ robots: v })} />
          <Slider label="How many of them charge" value={Math.min(plan.charge_robots, plan.robots)} min={0} max={plan.robots} step={1} show={String(Math.min(plan.charge_robots, plan.robots))} onChange={v => set({ charge_robots: v })} />
          <Slider label="Charging starts at" value={CHARGE_TIMES.indexOf(plan.charge_at)} min={0} max={CHARGE_TIMES.length - 1} step={1} show={plan.charge_at} onChange={v => set({ charge_at: CHARGE_TIMES[v]! })} />
          <Slider label="The repair starts at" value={REPAIR_TIMES.indexOf(plan.repair_at)} min={0} max={REPAIR_TIMES.length - 1} step={1} show={plan.repair_at} onChange={v => set({ repair_at: REPAIR_TIMES[v]! })} />
        </div>
        <button type="button" onClick={go} disabled={busy} className="mt-8 h-12 rounded-xl bg-btn px-7 text-[15px] font-medium text-btn-ink disabled:opacity-60">{busy ? `It is ${clock(shift.now)}` : 'Run the shift'}</button>
      </div>
      <div aria-live="polite">
        <ul className="border-b border-line">{TRUCKS.map((t, k) => { const n = shift?.packed[k] ?? 0, gone = !!shift && shift.now >= t.leaves, res = out?.trucks[k], bad = res ? res.late > 0 : gone && n < t.orders; return (
          <li key={t.name} className="border-t border-line py-4"><span className="flex items-baseline justify-between gap-6 text-[15.5px]"><span className="font-medium text-ink">{t.name} <span className="font-normal text-faint">leaves at {clock(t.leaves)}</span></span><span className={bad ? 'text-sand-ink' : n === t.orders ? 'text-teal' : 'text-muted'}>{res ? (res.late ? `Leaves without ${res.late} orders` : `Ready ${Math.max(0, Math.round(res.spare * 10) / 10)} minutes early`) : `${n} of ${t.orders}`}</span></span>
            <span className="mt-2.5 block h-1.5 bg-line"><span className={`block h-1.5 transition-[width] duration-100 ${bad ? 'bg-sand' : 'bg-teal'}`} style={{ width: `${n / t.orders * 100}%` }} /></span></li>); })}</ul>
        <p className="mt-6 min-h-[3em] text-[18px] leading-[1.5] tracking-[-.01em] text-ink">{!out ? busy ? 'The robots are driving.' : 'Three trucks, one closed aisle, and every third battery is low.' : out.ok ? `It works, with ${out.spare} minutes to spare.${out.spare >= BEST.spare - .3 ? ' That is as good as the best plan known.' : ` The best plan known has ${BEST.spare}, and needs only ${BEST.plan.robots} robots.`}` : `${out.wrong[0]}.${out.waiting > 35 ? ` The robots stood and waited for each other for ${out.waiting} percent of the time. Fewer would be faster.` : out.empty ? ' Some of them needed to charge earlier.' : ''}`}</p>
      </div>
    </div>
  );
}
