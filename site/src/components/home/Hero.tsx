import { lazy, Suspense, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Button, Tabs } from '@/components/ui';
import { NAME, TITLE, HERO_LINE, EMAIL, LINKEDIN } from '@/data/site';
import { AgentsPanel } from './AgentsPanel';
import { FrontierPanel } from './FrontierPanel';
import { HardwarePanel } from './HardwarePanel';
import { BreakItPanel } from './BreakItPanel';
import { HeroPhoto } from './HeroPhoto';

const ArmPanel = lazy(() => import('@/systems/robotic-arm/Demo.tsx').then(m => ({ default: m.ArmPanel })));
const ease = [.25, 1, .5, 1] as const;
/* the approved intro, word for word, set as two paragraphs: the profession, then the passion */
const cut = HERO_LINE.indexOf('Beyond my professional work');
const WORK_LINE = HERO_LINE.slice(0, cut).trim(), PASSION_LINE = HERO_LINE.slice(cut);
const rise = (delay: number) => ({ initial: { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 }, transition: { duration: .7, delay, ease } });

export function MailIcon({ className = 'size-[18px]' }: { className?: string }) {
  return <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2.5" /><path d="M4 7l8 6 8-6" /></svg>;
}
export function LinkedInIcon({ className = 'size-[17px]' }: { className?: string }) {
  return <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true"><path d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM3 9.5h4V21H3zM9.5 9.5h3.8v1.6h.05c.53-1 1.83-2.05 3.77-2.05 4.03 0 4.78 2.65 4.78 6.1V21h-4v-5.1c0-1.22-.02-2.78-1.7-2.78-1.7 0-1.96 1.33-1.96 2.7V21h-4z" /></svg>;
}

type PanelTab = 'ai' | 'portfolio' | 'security' | 'robotics' | 'hardware';
const TABS: { id: PanelTab; label: string; title: string }[] = [
  { id: 'ai', label: 'AI engineering', title: 'Agents that check each other' },
  { id: 'portfolio', label: 'Portfolio', title: 'Build a portfolio' },
  { id: 'security', label: 'AI security', title: 'Try to break it' },
  { id: 'robotics', label: 'Robotics', title: 'Give the arm an instruction' },
  { id: 'hardware', label: 'Hardware', title: 'Inside a flight controller' }
];

export function Hero() {
  const [tab, setTab] = useState<PanelTab>('ai');
  return (
    <section aria-labelledby="hero-name" className="relative overflow-hidden pb-12 pt-[88px] sm:pt-24 lg:pb-16 lg:pt-20">
      <div aria-hidden="true" className="home-hero-wash pointer-events-none absolute inset-0" />
      <div aria-hidden="true" className="grid-bg home-hero-grid pointer-events-none absolute inset-0" />
      <div className="wrap relative grid items-center gap-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-14">
        <div className="mx-auto max-w-xl text-center lg:pt-8">
          <HeroPhoto />
          <motion.div {...rise(.04)} className="eyebrow mb-6 flex items-center justify-center gap-3 max-sm:text-[10.5px] max-sm:tracking-[.1em]">
            <span className="hidden h-px w-6 bg-teal/60 sm:block" aria-hidden="true" />Secure agentic AI · Institutional investing<span className="hidden h-px w-6 bg-teal/60 sm:block" aria-hidden="true" />
          </motion.div>
          <motion.h1 id="hero-name" {...rise(.08)} className="display text-[clamp(2.9rem,7vw,4.9rem)] text-ink">{NAME}</motion.h1>
          <motion.p {...rise(.12)} className="mt-5 text-[clamp(1.08rem,1.6vw,1.3rem)] font-medium leading-snug tracking-[-.01em] text-ink/90 [text-wrap:balance]">{TITLE}</motion.p>
          <motion.p {...rise(.18)} className="lede mx-auto mt-6 max-w-[34rem]">{WORK_LINE}</motion.p>
          <motion.p {...rise(.22)} className="mx-auto mt-4 max-w-[34rem] text-[15.5px] leading-relaxed text-faint">{PASSION_LINE}</motion.p>
          <motion.div {...rise(.26)} className="mt-9 grid grid-cols-1 gap-3 sm:flex sm:flex-wrap sm:justify-center">
            <Button href="#investing" variant="primary">AI applied to investing</Button>
            <Button href="#ai" variant="sand">Selected projects</Button>
            <Button href="/research/" variant="outline">Research</Button>
          </motion.div>
          <motion.div {...rise(.34)} className="mt-7 flex items-center justify-center gap-1 text-muted">
            <a href={`mailto:${EMAIL}`} aria-label={`Email ${NAME}`} className="grid size-10 place-items-center rounded-full transition-colors hover:bg-panel hover:text-ink"><MailIcon /></a>
            <a href={LINKEDIN} target="_blank" rel="noopener" aria-label={`${NAME} on LinkedIn (opens in a new tab)`} className="grid size-10 place-items-center rounded-full transition-colors hover:bg-panel hover:text-ink"><LinkedInIcon /></a>
            <span className="ml-2 hidden h-4 w-px bg-line-strong sm:block" aria-hidden="true" />
            <span className="ml-3 hidden font-mono sm:inline text-[11px] uppercase tracking-[.12em] text-faint">Everything here runs in your browser</span>
          </motion.div>
        </div>

        <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .9, delay: .2, ease }}
          className="surface relative min-w-0 p-4 shadow-[0_30px_80px_-40px_var(--c-shade-2)] sm:p-6">
          <div aria-hidden="true" className="dot-bg pointer-events-none absolute inset-0 rounded-[20px] opacity-50 [mask-image:linear-gradient(to_bottom,#000,transparent_45%)]" />
          <div className="relative">
            <div className="mb-4 [&_[role=tab]]:px-3 [&_[role=tab]]:text-[13px] max-sm:[&_[role=tablist]]:flex-wrap max-sm:[&_[role=tablist]]:rounded-[22px]">
              <Tabs<PanelTab> label="What I work on" value={tab} onChange={setTab} tabs={TABS.map(({ id, label }) => ({ id, label }))} />
              <h2 className="mt-5 text-[19px] font-semibold tracking-[-.015em] text-ink">{TABS.find(t => t.id === tab)!.title}</h2>
            </div>
            <div className="sm:min-h-[620px]" role="tabpanel" aria-label={TABS.find(t => t.id === tab)!.label}>
              <AnimatePresence mode="wait" initial={false}>
                <motion.div key={tab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: .28, ease }}>
                  {tab === 'ai' ? <AgentsPanel /> : tab === 'portfolio' ? <FrontierPanel /> : tab === 'robotics' ? <Suspense fallback={<img src="/assets/images/machines/arm.webp" alt="" className="mx-auto h-[330px] object-contain" />}><ArmPanel /></Suspense> : tab === 'hardware' ? <HardwarePanel /> : <BreakItPanel title={false} />}
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
