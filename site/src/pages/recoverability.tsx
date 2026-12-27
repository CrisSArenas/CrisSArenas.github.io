import { motion } from 'motion/react';
import { mount } from '@/lib/mount';
import { PAPER2 } from '@/data/site';
import { Button, KindBadge, Reveal, SectionHead, staggerItem, staggerParent } from '@/components/ui';
import { CollisionChart } from '@/components/research/CollisionChart';

const IDEA = [
  { title: 'Keep a way out', text: 'Before each decision, the controller asks how likely its backup plan is to fail if it started now. For the robot the backup is braking to a stop. For a portfolio it is selling down to cash at a pace the market can absorb.' },
  { title: 'Spend a budget', text: 'The whole run is allowed a fixed chance of failure, such as 5%. Part of it is set aside for the backup plan. The rest is a margin, and every risky action is charged for how much harder it makes the way back.' },
  { title: 'Doubt the model', text: 'The world is never exactly as modeled, and part of it is hidden. The robust version has to hold for a whole set of possible worlds, and for an estimate of the hidden state that may be wrong.' }
];
/* figures from the paper's portfolio tables (tables/fin_overlays.tex and tables/ext_fin_hist.tex) */
const FINANCE = [
  { name: 'Volatility target, no overlay', breaches: 21, drawdown: '30.4%', sharpe: '0.72' },
  { name: 'RMC, robust', breaches: 5, drawdown: '25.0%', sharpe: '0.76', ours: true },
  { name: 'RMC with stress scenarios', breaches: 3, drawdown: '15.1%', sharpe: '0.77', ours: true },
  { name: 'Portfolio insurance rule (CPPI)', breaches: 1, drawdown: '13.8%', sharpe: '0.77' }
];
const WEAK = [
  { title: 'The portfolio target was missed', text: 'The goal was at most one breach year in twenty. The method missed it, because a model estimated on calm markets understated how bad a crisis can be.' },
  { title: 'A simpler rule did better', text: 'A classic portfolio insurance rule, which uses no model at all, had fewer breaches of the drawdown limit.' },
  { title: 'More recovery options did not mean more safety', text: 'Given a faster way out, the controller spent it on speed and return instead of keeping it in reserve.' },
  { title: 'Outside the model, the promise ends', text: 'With ice far more slippery than any case considered, the robot crashed in 29 of 100 runs. The robot results are simulation only.' }
];

function Page() {
  return (
    <>
      <section className="relative overflow-hidden border-b border-line" aria-labelledby="rmc-title">
        <div className="grid-bg pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_30%_20%,black,transparent_70%)]" aria-hidden="true" />
        <motion.div variants={staggerParent} initial="hidden" animate="show" className="wrap relative pb-20 pt-28 md:pt-40 lg:pb-24">
          <motion.nav variants={staggerItem} aria-label="Breadcrumb" className="mb-10 text-[13px]"><a href="/research/" className="text-muted no-underline hover:text-ink">← Research</a></motion.nav>
          <motion.div variants={staggerItem}><KindBadge kind="Working paper" /></motion.div>
          <motion.h1 variants={staggerItem} id="rmc-title" className="display mt-6 text-[clamp(2.4rem,6vw,4.8rem)] text-ink">{PAPER2.short}</motion.h1>
          <motion.p variants={staggerItem} className="mt-5 max-w-[70ch] text-[15px] leading-relaxed text-faint">{PAPER2.title.split(': ')[1]}. Cristian Miguel Sanchez Arenas, independent researcher, December 2026.</motion.p>
          <motion.div variants={staggerItem} className="mt-12 grid gap-10 md:grid-cols-2 md:gap-16">
            <div>
              <h2 className="text-[17px] font-semibold text-ink">The question</h2>
              <p className="mt-3 text-[17px] leading-relaxed text-muted">A robot can follow a perfectly safe path and still be going too fast to stop when the road turns to ice. A leveraged portfolio can pass today’s risk limits and be impossible to sell tomorrow. Can a controller make sure it always keeps a way back, when it cannot see everything and its model is imperfect?</p>
            </div>
            <div>
              <h2 className="text-[17px] font-semibold text-ink">What it found</h2>
              <p className="mt-3 text-[17px] leading-relaxed text-muted">Yes, within the limits of its model. With several conditions changing at once, a simulated robot using the robust method collided in 3 of 100 runs, against 27 to 90 for the alternatives, and arrived almost as quickly as the careful ones. In a portfolio it prevented most breaches of a drawdown limit, but it missed its target.</p>
            </div>
          </motion.div>
          <motion.div variants={staggerItem} className="mt-10 flex flex-wrap gap-3">
            <Button href={PAPER2.pdf} external>Read the paper (PDF)</Button>
            <Button href="#results" variant="outline">See the results</Button>
          </motion.div>
        </motion.div>
      </section>

      <section className="wrap pt-20 sm:pt-28" aria-labelledby="idea-h">
        <SectionHead id="idea-h" title="The idea" />
        <ol className="grid gap-10 md:grid-cols-3">
          {IDEA.map((s, i) => (
            <li key={s.title} className="border-t border-line pt-5"><span className="num font-mono text-[12px] text-teal">{i + 1}</span><h3 className="mt-2 text-[1.2rem] font-semibold tracking-[-.02em] text-ink">{s.title}</h3><p className="mt-3 text-[15px] leading-relaxed text-muted">{s.text}</p></li>
          ))}
        </ol>
      </section>

      <section id="results" className="wrap pt-20 sm:pt-28" aria-labelledby="results-h">
        <SectionHead id="results-h" title="Results on the robot" intro="Choose what goes wrong. Each bar shows how many runs in a hundred ended in a collision." />
        <Reveal><CollisionChart /></Reveal>
      </section>

      <section className="mt-20 border-y border-line bg-tint sm:mt-28" aria-labelledby="fin-h">
        <div className="wrap py-20 sm:py-28">
          <SectionHead id="fin-h" title="Results on a portfolio" intro="A walk-forward backtest on fund data from 1999 to 2026, with a 10% limit on losses from the one-year peak. Costs are included." />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] border-collapse text-left text-[14.5px]">
              <thead><tr className="border-b border-line-strong text-[12.5px] text-faint"><th className="py-3 pr-4 font-normal">Rule</th><th className="py-3 pr-4 text-right font-normal">Breaches of the limit</th><th className="py-3 pr-4 text-right font-normal">Largest loss</th><th className="py-3 text-right font-normal">Sharpe ratio</th></tr></thead>
              <tbody className="num">{FINANCE.map(f => <tr key={f.name} className="border-b border-line"><th scope="row" className={`py-4 pr-4 font-medium ${f.ours ? 'text-teal' : 'text-ink'}`}>{f.name}</th><td className="py-4 pr-4 text-right text-ink">{f.breaches}</td><td className="py-4 pr-4 text-right text-ink">{f.drawdown}</td><td className="py-4 text-right text-ink">{f.sharpe}</td></tr>)}</tbody>
            </table>
          </div>
          <p className="mt-5 max-w-[70ch] text-[13px] leading-relaxed text-faint">Backtested results, which do not predict future returns. The stress scenarios were built from past episodes only.</p>
        </div>
      </section>

      <section className="wrap pt-20 sm:pt-28" aria-labelledby="weak-h">
        <SectionHead id="weak-h" title="What did not work" intro="The paper reports these next to the results that did. “The guarantee is as good as the scenario model behind the certificate, and no better.”" />
        <ul className="grid gap-x-16 gap-y-10 md:grid-cols-2">
          {WEAK.map(w => <li key={w.title} className="border-t border-line pt-5"><h3 className="text-[1.1rem] font-semibold tracking-[-.015em] text-ink">{w.title}</h3><p className="mt-2 text-[15px] leading-relaxed text-muted">{w.text}</p></li>)}
        </ul>
        <div className="mt-14 flex flex-wrap gap-3"><Button href={PAPER2.pdf} external>Read the paper (PDF)</Button><Button href="/research/" variant="outline">All research</Button></div>
      </section>
    </>
  );
}
mount(<Page />);
