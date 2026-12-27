import { motion } from 'motion/react';
import { mount } from '@/lib/mount';
import { Arrow, Button, KindBadge, Reveal, SectionHead, staggerItem, staggerParent } from '@/components/ui';
import { PROJECTS } from '@/data/projects';
import { AppCard, CardGrid } from '@/components/lab/LabCards';
import { ArchExplorer } from '@/components/lab/ArchExplorer';
import { AgentTable } from '@/components/home/AgentsSection';
import { AiSection } from '@/components/home/AiSection';
import { AgentsPanel } from '@/components/home/AgentsPanel';
import { BreakItPanel } from '@/components/home/BreakItPanel';
import { engBySlug } from '@/data/engineering';
import '@/components/home/home.css';

const AI_APPS = PROJECTS.filter(p => p.area === 'ai');
const sentinel = engBySlug('sentinel')!;

/* the deep dive's six chapters, each linking straight to its section on /ai-systems.html */
const CHAPTERS = [
  { id: 'architecture', title: 'Reference architecture', text: 'The layers every system follows, from a gateway that knows who people are to an orchestrator that stops for a person before anything consequential happens.' },
  { id: 'multi-agent', title: 'Agentic AI systems', text: 'Agents with narrow jobs that do the first pass on work an analyst would otherwise start from a blank page.' },
  { id: 'documents', title: 'Document intelligence', text: 'Reading investment documents, pulling out the figures and terms a team needs, and linking every value to the page and line it came from.' },
  { id: 'data', title: 'Data foundations', text: 'Portfolio, accounting, market and document data in one tested, reconciled place that the investment and operations teams sign off on.' },
  { id: 'production', title: 'Running it in production', text: 'The engineering that makes these systems safe to rely on.' },
  { id: 'lifecycle', title: 'From idea to production', text: 'The full lifecycle, from the first conversation with the team to a system they rely on, with a person in the loop at every stage.' }
];

function Hero() {
  const index = [
    { href: '#agents', label: 'Agents', n: 'step by step' },
    { href: '#security', label: 'AI security', n: 'live demo' },
    { href: '#applications', label: 'Applications', n: 'case studies' },
    { href: '#layers', label: 'How the systems are built', n: 'layer by layer' },
    { href: '#architecture', label: 'Reference architecture', n: 'interactive diagram' },
    { href: '#deep-dive', label: 'Deep dive', n: 'design to production' }
  ];
  return (
    <section className="relative overflow-hidden border-b border-line" aria-labelledby="ai-title">
      <div className="dot-bg pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_70%_10%,black,transparent_65%)]" aria-hidden="true" />
      <motion.div variants={staggerParent} initial="hidden" animate="show" className="wrap relative grid gap-12 pb-20 pt-32 sm:pt-40 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:items-end lg:gap-16 lg:pb-28">
        <div>
          <motion.div variants={staggerItem} className="eyebrow">AI Engineering & Security</motion.div>
          <motion.h1 variants={staggerItem} id="ai-title" className="display mt-6 max-w-[18ch] text-[clamp(2.3rem,4.8vw,3.9rem)] text-ink">Secure agentic AI, built for investment work</motion.h1>
          <motion.p variants={staggerItem} className="lede mt-7 max-w-2xl">
            How I design, secure and run agentic systems: agents you can follow step by step, one you can attack, working applications, and the architecture behind them. Permissions, approval gates and every calculation are real code running in your browser.
          </motion.p>
        </div>
        <motion.nav variants={staggerItem} aria-label="On this page" className="surface p-2">
          <ul>
            {index.map((x, i) => (
              <li key={x.href} className={i ? 'border-t border-line' : ''}>
                <a href={x.href} className="group flex items-center justify-between gap-4 rounded-xl px-4 py-3.5 no-underline transition-colors hover:bg-panel">
                  <span className="flex items-baseline gap-3">
                    <span className="num font-mono text-[11px] text-faint">{String(i + 1).padStart(2, '0')}</span>
                    <span className="text-[14.5px] text-ink">{x.label}</span>
                  </span>
                  <span className="flex items-center gap-3 text-[12px] text-faint"><span className="hidden sm:inline">{x.n}</span><span className="text-teal"><Arrow /></span></span>
                </a>
              </li>
            ))}
          </ul>
        </motion.nav>
      </motion.div>
    </section>
  );
}

const PRINCIPLES = [
  { title: 'Assume the model can be fooled', text: 'Some attacks will always get past a filter. Security has to hold even when the model believes every word of one.' },
  { title: 'Give it as little as possible', text: 'Each agent sees only what its user may see, and holds only the tools its job needs. What it does not have, it cannot leak or misuse.' },
  { title: 'Put a person before consequences', text: 'Anything that moves money, changes a record or reaches someone outside waits for a person, who sees exactly what will happen.' },
  { title: 'Leave a trail nobody can edit quietly', text: 'Every step goes into a hash chain. If someone changes the past, the log shows where.' },
  { title: 'Attack it before anyone else does', text: 'Planted injections, forbidden requests and altered logs are part of the tests, together with thousands of random attacks.' }
];
function Security() {
  return (
    <section id="security" className="wrap scroll-mt-16 py-20 sm:py-28" aria-labelledby="sec-title">
      <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-16">
        <div>
          <SectionHead id="sec-title" title="Security is part of the design" intro="An agent reads documents it did not write, and can take actions with consequences. That makes every document a possible attack." />
          <ol className="-mt-2">
            {PRINCIPLES.map(p => <li key={p.title} className="border-t border-line py-5"><h3 className="text-[16.5px] font-semibold tracking-[-.01em] text-ink">{p.title}</h3><p className="mt-1.5 text-[14.5px] leading-relaxed text-muted">{p.text}</p></li>)}
          </ol>
        </div>
        <Reveal className="surface h-fit p-4 sm:p-6"><BreakItPanel /></Reveal>
      </div>
    </section>
  );
}

function Agents() {
  return (
    <section id="agents" className="wrap scroll-mt-16 py-20 sm:py-28" aria-labelledby="agents-title">
      <SectionHead id="agents-title" title="Agents with a job, a limit, and a record" intro="Follow each one step by step: what it does, why, and what it is not allowed to do. The tools and the limits are ordinary code, and your browser calculates every result." />
      <h3 className="mb-5 text-[1.35rem] font-semibold tracking-[-.02em] text-ink">For investing</h3><AgentTable group="investing" label="Agents for investing" />
      <h3 className="mb-5 mt-16 text-[1.35rem] font-semibold tracking-[-.02em] text-ink">For hardware and robotics</h3><AgentTable group="hardware" label="Agents for hardware and robotics" />
    </section>
  );
}

function Applications() {
  return (
    <section id="applications" className="border-t border-line scroll-mt-16" aria-labelledby="apps-title">
      <div className="wrap py-20 sm:py-28">
      <SectionHead id="apps-title" title="Agentic systems, opened up"
        intro="Working applications that show an agentic system from the inside. Each runs in your browser on synthetic data and has a case study behind it." />
      <CardGrid className="grid gap-5 lg:grid-cols-2">
        {AI_APPS.map(p => <AppCard key={p.slug} p={p} />)}
      </CardGrid>
      <Reveal className="mt-5">
        <a href={sentinel.url} className="work-card surface group grid gap-6 p-6 no-underline sm:p-7 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:items-end">
          <span><KindBadge kind="Independent project" /><span className="mt-5 block text-[1.3rem] font-semibold tracking-tight text-ink">{sentinel.title}</span><span className="mt-2 block max-w-[62ch] text-[14.5px] leading-relaxed text-muted">{sentinel.summary}</span></span>
          <span className="lg:text-right"><span className="block text-[1.5rem] font-semibold tracking-tight text-ink">{sentinel.result.value}</span><span className="mt-1.5 block text-[12.5px] leading-snug text-faint">{sentinel.result.label}</span></span>
        </a>
      </Reveal>
      </div>
    </section>
  );
}

function Architecture() {
  return (
    <section id="architecture" className="border-y border-line bg-tint scroll-mt-24" aria-labelledby="arch-title">
      <div className="wrap py-24 sm:py-32">
        <SectionHead id="arch-title" title="The layers every agentic system here is built on"
          intro="People reach the system through a gateway that knows who they are. An orchestrator splits the work between narrow agents and stops for a person before anything consequential happens. Select a component to see its job and the failure it is there to prevent." />
        <Reveal><ArchExplorer /></Reveal>
        <Reveal className="surface mt-6 p-5 sm:p-8"><AgentsPanel /></Reveal>
      </div>
    </section>
  );
}

function DeepDive() {
  return (
    <section id="deep-dive" className="wrap scroll-mt-24 py-24 sm:py-32" aria-labelledby="dd-title">
      <SectionHead id="dd-title" title="How these systems are designed, built and run"
        intro="Each chapter is in plain English, with the technical detail one click away. Open any chapter to go straight to it." />
      <motion.ol variants={staggerParent} initial="hidden" whileInView="show" viewport={{ once: true, margin: '0px 0px -8% 0px' }} className="m-0 list-none border-b border-line p-0">
        {CHAPTERS.map(c => (
          <motion.li key={c.id} variants={staggerItem} className="border-t border-line">
            <a href={`/ai-systems.html#${c.id}`} className="group grid gap-x-10 gap-y-1.5 py-6 no-underline sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
              <span className="inline-flex items-center gap-2 text-[1.15rem] font-semibold tracking-tight text-ink group-hover:text-teal">{c.title} <Arrow /></span>
              <span className="max-w-[64ch] text-[15px] leading-relaxed text-muted">{c.text}</span>
            </a>
          </motion.li>
        ))}
      </motion.ol>
      <Reveal className="mt-10 flex flex-wrap items-center gap-3">
        <Button href="/ai-systems.html" className="group">Read the whole deep dive <Arrow /></Button>
        <Button href="/contact/" variant="outline">Get in touch</Button>
      </Reveal>
    </section>
  );
}

function Page() {
  return (
    <>
      <Hero />
      <Agents />
      <div aria-hidden="true" className="h-px bg-line" />
      <Security />
      <Applications />
      <AiSection id="layers" onPage />
      <Architecture />
      <DeepDive />
    </>
  );
}

mount(<Page />);
