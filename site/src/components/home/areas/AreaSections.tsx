import { lazy, Suspense, useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { Arrow, Button, Reveal } from '@/components/ui';
import { bySlug, statFor } from '@/data/projects';
import { engBySlug } from '@/data/engineering';

/* the 3D code is fetched only when the visitor comes close to it; the space for it is there from the start */
const Wealth = lazy(() => import('./WealthVisual')), Agents = lazy(() => import('./AgentsVisual')), Arm = lazy(() => import('./ArmVisual'));
function Close({ children, className }: { children: ReactNode; className: string }) {
  const box = useRef<HTMLDivElement>(null), [close, setClose] = useState(false);
  useEffect(() => {
    if (!box.current || close) return;
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) setClose(true); }, { rootMargin: '700px 0px' });
    io.observe(box.current);
    return () => io.disconnect();
  }, [close]);
  return <div ref={box} className={className}>{close && <Suspense fallback={null}>{children}</Suspense>}</div>;
}

interface Card { title: string; text: string; href: string; real?: boolean; stat?: { value: string; label: string } }
const work = (slug: string): Card => { const p = bySlug(slug)!; return { title: p.title, text: p.summary, href: `/work/${slug}/`, stat: statFor(p) }; };
const built = (slug: string, long = false): Card => { const e = engBySlug(slug)!; return { title: e.title, text: long ? e.summary : e.line, href: e.url, real: e.real, stat: e.result }; };

interface Area { id: string; title: string; intro: string; cards: Card[]; all: { href: string; label: string }; open: { href: string; label: string }; Visual: ComponentType; room: string }
const AREAS: Area[] = [
  { id: 'investing', title: 'AI applied to investing',
    intro: 'Tools for the decisions of investment teams and wealthy families: what to own, which managers earn their fees, and where the risk really sits. Each one runs in your browser on synthetic data.',
    cards: ['family-office-portfolio', 'manager-selection-copilot', 'portfolio-risk-performance'].map(work), all: { href: '/work/', label: 'See all investing projects' }, open: { href: '/family-office-portfolio.html', label: 'Open the full family office tool' }, Visual: Wealth, room: 'min-h-[620px] sm:min-h-[640px]' },
  { id: 'ai', title: 'AI engineering & security',
    intro: 'Agents that plan, calculate and check each other, inside limits they cannot change. Security is part of the design from the first day: few permissions, protection against hidden instructions, and a person who decides.',
    cards: [work('ai-engineering-lab'), work('agentic-portfolio-monitor'), built('sentinel', true)], all: { href: '/ai/', label: 'See all AI projects' }, open: { href: '/ai-engineering-lab.html', label: 'Look inside a complete agent system' }, Visual: Agents, room: 'min-h-[660px] sm:min-h-[680px]' },
  { id: 'robotics', title: 'Embedded systems, robotics and edge AI',
    intro: 'Beyond my professional work, this is my passion. I pursue it through independent engineering projects, with the same attention to security and testing.',
    cards: [built('robotic-arm'), built('rocket-landing'), built('flight-controller', true)], all: { href: '/lab/', label: 'See all robotics projects' }, open: { href: '/lab/robotic-arm/', label: 'Give it your own commands, or take a joint apart' }, Visual: Arm, room: 'min-h-[620px] sm:min-h-[640px]' }
];

function ProjectCard({ c, first }: { c: Card; first: boolean }) {
  return (
    <a href={c.href} className={`work-card surface group block no-underline ${first ? 'p-5 sm:p-6' : 'px-5 py-4 sm:px-6'}`}>
      <span className={`flex items-start justify-between gap-4 font-semibold leading-snug tracking-[-.015em] text-ink ${first ? 'text-[19px]' : 'text-[16.5px]'}`}>{c.title}<Arrow className="mt-1.5 shrink-0 text-teal" /></span>
      <span className="mt-1.5 block text-[14.5px] leading-relaxed text-muted">{c.text}</span>
      {c.real && <span className="mt-2 block text-[13.5px] text-sand-ink">Real project</span>}
      {first && c.stat && <span className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1 border-t border-line pt-4"><span className="num text-[22px] font-semibold leading-none tracking-tight text-ink">{c.stat.value}</span><span className="text-[13.5px] leading-snug text-muted">{c.stat.label}</span></span>}
    </a>
  );
}

export function AreaSections() {
  return AREAS.map(({ Visual, ...a }, i) => (
    <section key={a.id} id={a.id} aria-labelledby={`${a.id}-h`} className={`relative scroll-mt-14 py-16 sm:py-20 ${i % 2 ? 'bg-tint' : ''}`}>
      <div aria-hidden="true" className="absolute inset-x-0 top-0 h-px bg-line" />
      <div className={`wrap grid gap-10 lg:items-center lg:gap-14 ${i % 2 ? 'lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]' : 'lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]'}`}>
        <div className={`contents lg:block ${i % 2 ? 'lg:order-2' : ''}`}>
          <Reveal className="order-1">
            <h2 id={`${a.id}-h`} className="display text-[clamp(1.9rem,3.4vw,2.7rem)] text-ink">{a.title}</h2>
            <p className="mt-4 text-[16.5px] leading-relaxed text-muted">{a.intro}</p>
          </Reveal>
          <Reveal className="order-3 lg:mt-7">
            <div className="grid gap-3">{a.cards.map((c, k) => <ProjectCard key={c.href} c={c} first={!k} />)}</div>
            <div className="mt-6"><Button href={a.all.href} variant="primary" className="group">{a.all.label} <Arrow /></Button></div>
          </Reveal>
        </div>
        <div className={`order-2 min-w-0 ${i % 2 ? 'lg:order-1' : ''}`}>
          <Close className={a.room}><Visual /></Close>
          <a href={a.open.href} className="link mt-2 inline-block text-[14.5px]">{a.open.label}</a>
        </div>
      </div>
    </section>
  ));
}
