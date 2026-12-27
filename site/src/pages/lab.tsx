import { motion } from 'motion/react';
import { mount } from '@/lib/mount';
import { Arrow, Reveal, SectionHead, staggerItem, staggerParent } from '@/components/ui';
import { LAB } from '@/data/projects';
import { EXPERIMENTS } from '@/data/lab';
import { ENGINEERING, type EngProject } from '@/data/engineering';
import { AgentTable } from '@/components/home/AgentsSection';
import { AStarDemo } from '@/components/lab/AStarDemo';
import '@/components/home/home.css';

const NAV2 = LAB.find(l => l.slug === 'ros2-nav2');

const AREAS = [
  { anchor: 'robotics', title: 'Robotics', text: 'Machines that decide how to move, and that check the decision before they act on it. Each one runs live: command it, push it, break it.', group: 'Robotics', lab: ['autonomous-robot', 'ros2-nav2', 'slam'] },
  { anchor: 'embedded', title: 'Embedded systems', text: 'Firmware, schedulers and control loops, where a late answer is a wrong answer.', group: 'Embedded', lab: ['sensor-fusion', 'freertos', 'stm32'] },
  { anchor: 'edge-ai', title: 'Edge AI', text: 'Models that run on the device itself, with no server and no connection.', group: 'Edge AI', lab: ['edge-ml-stm32', 'tinyml'] }
] as const;
const SECTIONS = [
  { href: '#robotics', label: 'Robotics' }, { href: '#embedded', label: 'Embedded systems' }, { href: '#edge-ai', label: 'Edge AI' },
  { href: '#lessons', label: '3D lessons' }, { href: '#pathfinding', label: 'Path planning, hands on' }
];

function Hero() {
  return (
    <section className="relative overflow-hidden" aria-labelledby="lab-title">
      <div className="dot-bg pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_70%_10%,black,transparent_65%)]" aria-hidden="true" />
      <motion.div variants={staggerParent} initial="hidden" animate="show" className="wrap relative pb-6 pt-32 sm:pt-40">
        <motion.div variants={staggerItem} className="eyebrow">Independent projects</motion.div>
        <motion.h1 variants={staggerItem} id="lab-title" className="display mt-6 max-w-[17ch] text-[clamp(2.3rem,5.4vw,4.4rem)] text-ink">Embedded systems, robotics and edge AI</motion.h1>
        <motion.p variants={staggerItem} className="lede mt-7 max-w-[62ch]">This is my passion, and it is separate from my professional work. I build these projects independently, to understand machines from the arithmetic up to the way they move, with the same attention to security, testing and reliability.</motion.p>
        <motion.nav variants={staggerItem} aria-label="On this page" className="mt-9 flex flex-wrap gap-2">
          {SECTIONS.map(x => <a key={x.href} href={x.href} className="rounded-full px-4 py-2 text-[13.5px] text-muted no-underline ring-1 ring-inset ring-line-strong transition-colors hover:text-ink hover:ring-teal">{x.label}</a>)}
        </motion.nav>
      </motion.div>
    </section>
  );
}

const FADE = { maskImage: 'radial-gradient(ellipse 62% 66% at 50% 50%, #000 62%, transparent 100%)', WebkitMaskImage: 'radial-gradient(ellipse 62% 66% at 50% 50%, #000 62%, transparent 100%)' };
function Machine({ p, first }: { p: EngProject; first: boolean }) {
  return (
    <motion.a variants={staggerItem} href={p.url} className={`group block no-underline ${first ? 'sm:col-span-2 lg:grid lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:items-center lg:gap-14' : ''}`}>
      {p.poster && <span className={`flex items-end justify-center ${first ? 'h-[340px] sm:h-[480px]' : 'h-[260px] sm:h-[330px]'}`}><img src={p.poster} alt="" loading={first ? undefined : 'lazy'} className="max-h-full max-w-full object-contain transition-transform duration-700 group-hover:scale-[1.03] motion-reduce:transition-none" style={FADE} /></span>}
      <span className={`block ${first ? '' : p.poster ? 'mt-5' : 'border-t border-line pt-6'}`}>
        <span className={`flex items-center gap-2.5 font-semibold tracking-[-.025em] text-ink ${first ? 'text-[clamp(1.6rem,3vw,2.3rem)]' : 'text-[1.4rem]'}`}>{p.title}<Arrow className="text-teal" /></span>
        <span className={`mt-2 block max-w-[46ch] leading-relaxed text-muted ${first ? 'text-[17px]' : 'text-[15.5px]'}`}>{p.line}</span>
        {p.real && <span className="mt-3 block text-[14px] text-sand-ink">Real project</span>}
      </span>
    </motion.a>
  );
}

function Areas() {
  return (
    <>
      {AREAS.map((g, i) => {
        const list = ENGINEERING.filter(e => e.group === g.group);
        return (
          <section key={g.anchor} id={g.anchor} className={`scroll-mt-16 ${i % 2 ? 'border-y border-line bg-tint' : ''}`} aria-labelledby={`${g.anchor}-h`}>
            <div className="wrap py-20 sm:py-28">
              <SectionHead id={`${g.anchor}-h`} title={g.title} intro={g.text} />
              <motion.div variants={staggerParent} initial="hidden" whileInView="show" viewport={{ once: true, margin: '0px 0px -8% 0px' }} className="grid gap-x-10 gap-y-16 sm:grid-cols-2">{list.map((e, k) => <Machine key={e.slug} p={e} first={k === 0 && !!e.poster && list.length % 2 === 1} />)}</motion.div>
              <h3 className="mt-20 text-[17px] font-semibold text-ink">Earlier work and simulators</h3>
              <ul className="mt-4 border-b border-line">{g.lab.map(s => { const l = LAB.find(x => x.slug === s)!; return <li key={s} className="border-t border-line"><a href={l.href} className="group flex items-baseline justify-between gap-8 py-4 no-underline"><span><span className="flex items-center gap-2 text-[16px] font-medium text-ink">{l.title}<Arrow className="text-teal" /></span><span className="mt-1 block max-w-[78ch] text-[14.5px] leading-relaxed text-muted">{l.summary}</span></span></a></li>; })}</ul>
            </div>
          </section>
        );
      })}
      <section className="border-t border-line" aria-labelledby="hw-agents-h"><div className="wrap py-20 sm:py-28"><SectionHead id="hw-agents-h" title="Agents for hardware and robotics" intro="Agents with tools and strict limits, at work on circuits, firmware, a fleet and a launch. Follow each one step by step." /><AgentTable group="hardware" label="Agents for hardware and robotics" /></div></section>
    </>
  );
}

/* each one answers a single question about a machine above, with the same model and the same numbers */
function Lessons() {
  return (
    <section id="lessons" className="scroll-mt-16 border-t border-line" aria-labelledby="lessons-h">
      <div className="wrap py-20 sm:py-28">
        <SectionHead id="lessons-h" title="The one idea behind each machine" intro="Short 3D lessons. Each one asks a question, shows the answer in five steps, and lets you try it. Turn the machine around while you read." />
        <motion.ul variants={staggerParent} initial="hidden" whileInView="show" viewport={{ once: true, margin: '0px 0px -8% 0px' }} className="grid gap-x-14 gap-y-12 lg:grid-cols-2">
          {ENGINEERING.filter(e => e.lesson).map(e => (
            <motion.li key={e.slug} variants={staggerItem}>
              <a href={e.lesson!.href} className="group grid items-center gap-x-7 gap-y-4 no-underline sm:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
                <img src={`/assets/images/lessons/${e.slug}.webp`} alt="" width={840} height={560} loading="lazy" className="block h-auto w-full rounded-xl transition-transform duration-500 group-hover:scale-[1.02] motion-reduce:transition-none" />
                <span className="block">
                  <span className="block text-[1.2rem] font-semibold leading-snug tracking-[-.02em] text-ink">{e.lesson!.title}</span>
                  <span className="mt-1.5 block max-w-[34ch] text-[15px] leading-relaxed text-muted">{e.lesson!.line}</span>
                  <span className="mt-2.5 flex items-center gap-2 text-[13.5px] text-faint">{e.title}<Arrow className="text-teal" /></span>
                </span>
              </a>
            </motion.li>
          ))}
        </motion.ul>
      </div>
    </section>
  );
}

function PathSection() {
  return (
    <section id="pathfinding" className="scroll-mt-16 border-t border-line" aria-labelledby="path-title">
      <div className="wrap py-20 sm:py-28">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-end lg:gap-16">
          <SectionHead id="path-title" title="How a robot finds the shortest way around"
            intro="Draw walls and watch A* search the grid. It always expands the cell with the lowest cost so far plus an estimate of the distance left, so the search leans toward the goal and still returns a shortest path." />
          <Reveal className="mb-12 grid gap-3 text-[14px] leading-relaxed text-muted">
            <p>Switch to Dijkstra to drop the estimate: the path is just as short, but the search spreads out evenly and explores far more cells.</p>
            <p>The <a href={NAV2?.href} className="link">ROS 2 Nav2 Simulator</a> runs the same planner on an inflated costmap, then hands the path to a pure pursuit controller and replans when obstacles appear.</p>
          </Reveal>
        </div>
        <Reveal><AStarDemo /></Reveal>
        <p className="mt-4 text-[12.5px] text-faint">Moves go in eight directions, diagonals cost √2 and may not cut a wall corner. Keyboard: arrow keys move the cursor, Space toggles a wall, S and G place the start and goal, F runs the search.</p>
      </div>
    </section>
  );
}

function Experiments() {
  return (
    <section className="border-t border-line" aria-labelledby="exp-title">
      <div className="wrap flex flex-col gap-6 py-14 md:flex-row md:items-center md:justify-between">
        <h2 id="exp-title" className="text-[17px] font-semibold text-ink">An experiment, written from scratch</h2>
        <ul className="flex flex-col gap-3 sm:flex-row sm:gap-4">
          {EXPERIMENTS.map(e => (
            <li key={e.href}>
              <a href={e.href} className="group flex items-center justify-between gap-6 rounded-2xl border border-line bg-card px-5 py-4 no-underline transition-colors hover:border-[color-mix(in_srgb,var(--c-green)_45%,var(--c-border))] sm:max-w-[320px]">
                <span><span className="block text-[14.5px] font-medium text-ink">{e.title}</span><span className="mt-0.5 block text-[12.5px] leading-snug text-faint">{e.desc}</span></span>
                <span className="text-teal"><Arrow /></span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

mount(<><Hero /><Areas /><Lessons /><PathSection /><Experiments /></>);
