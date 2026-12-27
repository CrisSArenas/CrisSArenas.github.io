import { motion, useReducedMotion } from 'motion/react';
import { SHARPE, METHODS } from '@/data/research';
import { BUDGET, CONTROLLERS } from '@/data/recoverability';

/* Charts for the two research cards. Both draw the papers' own results. */

const frame = 'relative overflow-hidden rounded-2xl border border-line bg-[var(--c-art)] dot-bg';

/* Sharpe ratio by method on the base data-generating process, mean of three seeds (Table 2 of the paper) */
export function ResearchArt() {
  const reduce = useReducedMotion();
  const rows = METHODS.map(m => ({ id: m.id, group: m.group, v: SHARPE.A[m.id][0] }));
  const max = 1.2, W = 520, H = 196, L = 104, top = 14, rh = (H - top - 18) / rows.length;
  const x = (v: number) => L + (Math.max(0, v) / max) * (W - L - 44);
  const fill = (g: string) => (g === 'card' ? 'var(--c-green)' : g === 'neural' ? 'color-mix(in srgb, var(--c-green) 45%, transparent)' : 'var(--c-gold)');
  return (
    <figure className={frame}>
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img"
        aria-label={'Sharpe ratio by method on the base market: ' + rows.map(r => `${r.id} ${r.v.toFixed(2)}`).join(', ')}>
        {[0, 0.5, 1].map(t => (
          <g key={t}>
            <line x1={x(t)} x2={x(t)} y1={top - 4} y2={H - 16} stroke="var(--c-border)" strokeDasharray="2 3" />
            <text x={x(t)} y={H - 4} textAnchor="middle" fontSize="9.5" fill="var(--c-text-3)" fontFamily="var(--font-mono)">{t.toFixed(1)}</text>
          </g>
        ))}
        {rows.map((r, i) => {
          const y = top + i * rh;
          return (
            <g key={r.id}>
              <text x={L - 8} y={y + rh / 2 + 3.5} textAnchor="end" fontSize="10.5" fill={r.group === 'card' ? 'var(--c-text)' : 'var(--c-text-2)'} fontFamily="var(--font-mono)">{r.id}</text>
              <motion.rect x={L} y={y + rh * 0.2} height={rh * 0.6} rx={2} fill={fill(r.group)}
                initial={reduce ? false : { width: 0 }} whileInView={{ width: x(r.v) - L }} viewport={{ once: true }} transition={{ duration: .9, delay: .04 * i, ease: [.25, 1, .5, 1] }} />
              <text x={x(r.v) + 6} y={y + rh / 2 + 3.5} fontSize="10" fill="var(--c-text-2)" fontFamily="var(--font-mono)">{r.v.toFixed(2)}</text>
            </g>
          );
        })}
      </svg>
      <figcaption className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line px-4 py-2.5 font-mono text-[10.5px] uppercase tracking-[.1em] text-faint">
        <span>Sharpe ratio by method</span>
        <span className="flex items-center gap-1.5"><i className="size-2 rounded-sm bg-teal" />This paper</span>
        <span className="flex items-center gap-1.5"><i className="size-2 rounded-sm bg-teal/45" />Other neural</span>
        <span className="flex items-center gap-1.5"><i className="size-2 rounded-sm bg-sand" />Traditional</span>
      </figcaption>
    </figure>
  );
}

/* Collisions per 100 simulated runs when several conditions change at once (the paper's main robotics table) */
export function RecoverabilityArt() {
  const reduce = useReducedMotion();
  const rows = ['mpc', 'ppo', 'threshold', 'cc-mpc', 'shield', 'robust-mpc', 'rmc-robust'].map(id => CONTROLLERS.find(c => c.id === id)!);
  const short: Record<string, string> = { mpc: 'Standard MPC', ppo: 'Learned policy', threshold: 'Threshold shield', 'cc-mpc': 'Chance-constr.', shield: 'Worst-case shield', 'robust-mpc': 'Robust MPC', 'rmc-robust': 'This paper' };
  const W = 520, H = 196, L = 124, top = 14, rh = (H - top - 18) / rows.length, x = (v: number) => L + (v / 100) * (W - L - 40);
  return (
    <figure className={frame}>
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={'Collisions per 100 simulated runs under combined changes: ' + rows.map(r => `${short[r.id]} ${r.rate.combined}`).join(', ')}>
        <line x1={x(BUDGET)} x2={x(BUDGET)} y1={top - 6} y2={H - 16} stroke="var(--c-negative)" strokeDasharray="3 3" />
        <text x={x(BUDGET) + 5} y={H - 4} fontSize="9.5" fill="var(--c-text-3)" fontFamily="var(--font-mono)">risk budget {BUDGET}%</text>
        {rows.map((r, i) => {
          const y = top + i * rh, v = r.rate.combined;
          return (
            <g key={r.id}>
              <text x={L - 8} y={y + rh / 2 + 3.5} textAnchor="end" fontSize="10.5" fill={r.ours ? 'var(--c-text)' : 'var(--c-text-2)'} fontFamily="var(--font-mono)">{short[r.id]}</text>
              <motion.rect x={L} y={y + rh * .2} height={rh * .6} rx={2} fill={r.ours ? 'var(--c-green)' : 'var(--c-gold)'} initial={reduce ? false : { width: 0 }} whileInView={{ width: x(v) - L }} viewport={{ once: true }} transition={{ duration: .9, delay: .04 * i, ease: [.25, 1, .5, 1] }} />
              <text x={x(v) + 6} y={y + rh / 2 + 3.5} fontSize="10" fill="var(--c-text-2)" fontFamily="var(--font-mono)">{v}</text>
            </g>
          );
        })}
      </svg>
      <figcaption className="border-t border-line px-4 py-2.5 font-mono text-[10.5px] uppercase tracking-[.1em] text-faint">Collisions per 100 runs, several changes at once · simulation</figcaption>
    </figure>
  );
}
