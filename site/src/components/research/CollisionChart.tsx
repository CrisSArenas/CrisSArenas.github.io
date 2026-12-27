import { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Tabs } from '@/components/ui';
import { BUDGET, CONDITIONS, CONTROLLERS, type Condition } from '@/data/recoverability';

/* what the chart shows for each condition; every number is in the table it reads from */
const READING: Record<Condition, string> = {
  nominal: 'Even when the world is exactly as modeled, a planner that does not know about hidden ice crashes in 60 runs of 100. Every version of the method stays at zero.',
  ice: 'The standard planner reaches 84. The versions that plan for the worst case, and the method, stay at zero or one.',
  traction: 'The first separation. Trusting a single model of the world costs 13 collisions, and worst-case planning 9 to 11. The robust version stays at zero.',
  sensing: 'Noisier measurements hurt the controllers that rely on an estimate at each moment. The robust version stays at zero.',
  actuation: 'Slower motors make most controllers drive more carefully. The learned policy avoids collisions here and takes twice as long to arrive.',
  combined: 'The clearest result. Every alternative is at 27 or above, and the robust version is at 3, inside the 5% budget.',
  severe: 'The limit of the method. When the ice is far worse than anything in its model, it crashes in 27 to 29 runs of 100. A guarantee is only as good as the model behind it.'
};

export function CollisionChart() {
  const reduce = useReducedMotion();
  const [c, setC] = useState<Condition>('combined');
  const rows = [...CONTROLLERS].sort((a, b) => a.rate[c] - b.rate[c] || Number(b.ours) - Number(a.ours));
  const cond = CONDITIONS.find(x => x.id === c)!;
  return (
    <div className="surface p-5 sm:p-8">
      <div className="min-w-0 max-w-full"><Tabs<Condition> label="Test condition" value={c} onChange={setC} tabs={CONDITIONS.map(x => ({ id: x.id, label: x.label }))} /></div>
      <p className="mt-4 text-[14px] text-faint">{cond.plain}</p>
      <ul className="mt-7 grid gap-3.5" aria-label={`Collisions per 100 runs, ${cond.label}`}>
        {rows.map(r => {
          const v = r.rate[c], over = v > BUDGET;
          return (
            <motion.li key={r.id} layout={!reduce} transition={{ duration: .5, ease: [.25, 1, .5, 1] }} className="grid grid-cols-[minmax(0,1fr)_3.2rem] items-center gap-x-4 gap-y-1.5 sm:grid-cols-[15.5rem_minmax(0,1fr)_3.2rem]">
              <span className="col-span-2 min-w-0 sm:col-span-1">
                <span className={`block text-[14px] leading-snug ${r.ours ? 'font-semibold text-teal' : 'text-ink'}`}>{r.name}</span>
                <span className="block text-[12px] leading-snug text-faint">{r.plain}</span>
              </span>
              <span className="relative h-5 rounded bg-panel">
                <motion.span className={`absolute inset-y-0 left-0 rounded ${r.ours ? 'bg-teal' : 'bg-sand/80'}`} initial={false} animate={{ width: `${Math.max(v, .6)}%` }} transition={{ duration: reduce ? 0 : .6, ease: [.25, 1, .5, 1] }} />
                <span className="absolute inset-y-[-3px] w-px bg-neg" style={{ left: `${BUDGET}%` }} aria-hidden="true" />
              </span>
              <span className={`num text-right font-mono text-[14px] ${over ? 'text-ink' : 'text-teal'}`}>{v}</span>
            </motion.li>
          );
        })}
      </ul>
      <p className="mt-7 border-t border-line pt-5 text-[15px] leading-relaxed text-ink" aria-live="polite">{READING[c]}</p>
      <p className="mt-3 text-[12.5px] leading-relaxed text-faint">Collisions per 100 runs. The red line is the 5% risk budget each run is allowed. 150 simulated runs for each cell on the same tracks, 450 for the learned policy. Simulation in MuJoCo, with no hardware involved.</p>
    </div>
  );
}
