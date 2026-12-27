import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { motion, useInView, useReducedMotion } from 'motion/react';
import { Arrow, Button, Reveal } from '@/components/ui';
import { replayGently, type AgentSpec, type Run, type Step, type View } from '@/agents/core';
import { PLAYS, STAGES } from '@/agents/registry';
import type { AgentText } from '@/agents/types';
import { AGENTS, agentUrl } from '@/data/agents';
import { ViewCard } from './ViewCard';
import '@/components/home/home.css';

const H = ({ id, children }: { id: string; children: string }) => <h2 id={id} className="display text-[clamp(1.8rem,3.4vw,2.7rem)] text-ink">{children}</h2>;
const Rule = () => <div aria-hidden="true" className="absolute inset-x-0 top-0 h-px bg-line" />;
const ctl = 'inline-flex h-10 items-center rounded-full px-4 text-[13.5px] font-medium text-ink ring-1 ring-inset ring-line-strong transition-colors hover:ring-teal disabled:opacity-40';
const day = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

function evidence(spec: AgentSpec<any, any>, s: Step, world: unknown): View {
  const tool = spec.tools.find(t => t.name === s.tool);
  if (s.tool === 'finish' && s.kind === 'blocked') return { type: 'text', title: 'Not yet', body: s.reason };
  if (s.kind !== 'call') return { type: 'facts', title: s.kind === 'blocked' ? 'Refused by the gate' : 'The tool reported a problem', items: [['What it asked for', s.tool.replaceAll('_', ' ')], ...Object.entries(s.args).slice(0, 4).map(([k, v]) => [k, String(v).slice(0, 160)] as [string, string]), ['Answer', s.reason]] };
  if (tool?.view) return tool.view(s.result, s.args, world);
  return { type: 'code', title: 'Result', lang: 'json', body: JSON.stringify(s.result, null, 1) };
}

/* The recorded run, one step at a time, with the evidence each step produced. */
function Player({ spec, run, onEnd }: { spec: AgentSpec<any, any>; run: Run; onEnd: () => void }) {
  const N = run.steps.length, reduce = useReducedMotion(), box = useRef<HTMLDivElement>(null), seen = useInView(box, { once: true, margin: '-15% 0px' }), list = useRef<HTMLOListElement>(null);
  const [k, setK] = useState(1), [at, setAt] = useState(0), [playing, setPlaying] = useState(false), world = useMemo(() => spec.world(), [spec]);
  useEffect(() => { if (seen && !reduce) setPlaying(true); }, [seen, reduce]);
  useEffect(() => { if (reduce) { setK(N); onEnd(); } }, [reduce]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!playing) return;
    if (k >= N) { setPlaying(false); onEnd(); return; }
    const id = window.setTimeout(() => { setK(k + 1); setAt(k); }, 2300);
    return () => window.clearTimeout(id);
  }, [playing, k, N]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const l = list.current, li = l?.children[at] as HTMLElement | undefined; if (l && li) l.scrollTo({ top: li.offsetTop - l.clientHeight / 2 + li.clientHeight / 2, behavior: reduce ? 'auto' : 'smooth' }); }, [at, k, reduce]);
  const s = run.steps[at]!, name = (x: Step) => (x.tool === 'finish' ? 'Wants to stop too early' : spec.tools.find(t => t.name === x.tool)?.plain(x.args) ?? x.tool.replaceAll('_', ' '));
  return (
    <div ref={box} className="grid gap-x-14 gap-y-8 lg:grid-cols-[minmax(0,.8fr)_minmax(0,1.2fr)]">
      <div className="min-w-0">
        <ol ref={list} aria-label="Steps of the run" className="relative border-b border-line lg:max-h-[500px] lg:overflow-y-auto [scrollbar-width:thin] max-lg:max-h-[270px] max-lg:overflow-y-auto">
          {run.steps.slice(0, k).map((x, i) => (
            <li key={i} className="border-t border-line">
              <button type="button" aria-current={i === at ? 'step' : undefined} onClick={() => { setPlaying(false); setAt(i); }} className="flex w-full items-baseline gap-4 py-3 text-left text-[15px]">
                <span className={`num w-6 shrink-0 text-[13px] ${i === at ? 'text-teal' : 'text-faint'}`}>{i + 1}</span><span className={x.kind === 'blocked' ? 'text-sand-ink' : i === at ? 'font-medium text-ink' : 'text-muted'}>{name(x)}{x.kind === 'blocked' && ', and is refused'}</span>
              </button>
            </li>
          ))}
        </ol>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <button type="button" className={ctl} onClick={() => { if (playing) setPlaying(false); else { if (k >= N) { setK(1); setAt(0); } setPlaying(true); } }}>{playing ? 'Pause' : k >= N ? 'Watch again' : 'Play'}</button>
          <button type="button" className={ctl} disabled={k >= N} onClick={() => { setPlaying(false); setK(N); setAt(N - 1); onEnd(); }}>Go to the end</button>
          <span className="num ml-2 text-[13.5px] text-faint">Step {at + 1} of {N}</span>
        </div>
      </div>
      <motion.div key={at} initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: .35 }} className="min-w-0 lg:min-h-[500px]">
        <p className="mb-7 text-[15px] leading-relaxed text-muted"><span className="text-faint">{run.scripted ? 'Why: ' : 'Its reason, in its own words: '}</span>{s.why}</p>
        <ViewCard view={evidence(spec, s, world)} />
      </motion.div>
    </div>
  );
}

function Decision({ text }: { text: AgentText }) {
  const [said, setSaid] = useState<'yes' | 'no' | null>(null), d = text.decision;
  return (
    <div className="mt-10 border-t border-line pt-6" aria-live="polite">
      <p className="text-[16px] font-medium text-sand-ink">{said ? (said === 'yes' ? d.afterYes : d.afterNo) : d.waiting}</p>
      <div className="mt-4 flex flex-wrap gap-3">
        {said ? <button type="button" className={ctl} onClick={() => setSaid(null)}>Decide again</button> : <>
          <button type="button" onClick={() => setSaid('yes')} className="h-11 rounded-full bg-sand px-6 text-[15px] font-medium text-[#14181c] transition-opacity hover:opacity-90">{d.yes}</button>
          <button type="button" onClick={() => setSaid('no')} className="h-11 rounded-full px-6 text-[15px] font-medium text-ink ring-1 ring-inset ring-line-strong transition-colors hover:ring-teal">{d.no}</button></>}
      </div>
    </div>
  );
}

/* the visitor's own browser does every step of the recorded run again, once this comes into view */
function Recalculated({ spec, run }: { spec: AgentSpec<any, any>; run: Run }) {
  const box = useRef<HTMLSpanElement>(null), seen = useInView(box, { once: true, margin: '200px' }), [n, setN] = useState(0), [bad, setBad] = useState<string[] | null>(null);
  useEffect(() => { if (!seen) return; let off = false; void replayGently(spec, run, setN, () => off).then(b => { if (!off) setBad(b); }); return () => { off = true; }; }, [seen, spec, run]);
  return <span ref={box}>{bad ? (bad.length ? `${bad.length} differ` : 'All identical') : `Calculating, ${n} of ${run.steps.length}`}</span>;
}

export function AgentPage({ spec, text, run }: { spec: AgentSpec<any, any>; text: AgentText; run: Run | null }) {
  const me = AGENTS.findIndex(a => a.slug === text.slug), next = AGENTS[(me + 1) % AGENTS.length]!, Play = PLAYS[text.slug], Stage = STAGES[text.slug], [ended, setEnded] = useState(false);
  const found = useMemo(() => (run?.report ? spec.check(run.report, spec.world(), run.steps) : []), [spec, run]), out = run?.report ? text.present(run.report) : null, right = found.filter(f => f.ok).length;
  const may = spec.tools.filter(t => t.risk !== 'act');
  return (
    <>
      <section className="relative overflow-hidden pb-16 pt-28 md:pb-20 md:pt-32" aria-labelledby="agent-h">
        <div className="home-hero-wash pointer-events-none absolute inset-0 -z-10" aria-hidden="true" />
        <div className="wrap">
          <nav aria-label="Breadcrumb" className="mb-8 text-[13.5px]"><a href="/ai/#agents" className="text-muted no-underline transition-colors hover:text-ink">← Agents</a></nav>
          <h1 id="agent-h" className="display max-w-[20ch] text-[clamp(2.5rem,5.6vw,4.4rem)] text-ink">{text.title}</h1>
          <p className="lede mt-5 max-w-[56ch]">{text.line}</p>
          {run && <p className="mt-4 text-[14.5px] text-faint">{run.scripted ? 'A scripted demo on fictional data: the steps were written by hand, and every result is calculated by real code.' : `A recorded run of a language model from ${day(run.date)}, on fictional data. Nothing runs while you read.`}</p>}
          <div className="mt-12">{run ? (Stage ? <Suspense fallback={<div className="min-h-[520px]" />}><Stage run={run} onEnd={() => setEnded(true)} /></Suspense> : <Player spec={spec} run={run} onEnd={() => setEnded(true)} />) : <p className="text-muted">This demo is not available.</p>}</div>
        </div>
      </section>

      {run && out && (
        <section className="relative py-20 md:py-24" aria-labelledby="report-h">
          <Rule />
          <div className={`wrap grid gap-x-16 gap-y-14 transition-opacity duration-700 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] ${ended ? '' : 'opacity-90'}`}>
            <div>
              <p className="text-[15px] text-muted">What it reported</p>
              <h2 id="report-h" className="display mt-3 max-w-[22ch] text-[clamp(1.9rem,3.8vw,3rem)] text-ink">{out.headline}</h2>
              <p className="mt-6 max-w-[62ch] text-[17px] leading-[1.7] text-ink">{out.summary}</p>
              <dl className="mt-8 border-b border-line">{out.points.map(([a, b]) => <div key={a} className="grid gap-x-8 gap-y-1 border-t border-line py-4 text-[15.5px] sm:grid-cols-[minmax(0,.6fr)_minmax(0,1.4fr)]"><dt className="text-faint">{a}</dt><dd className="leading-relaxed text-ink">{b}</dd></div>)}</dl>
              {out.list && <div className="mt-8"><h3 className="text-[17px] font-semibold text-ink">{out.list.title}</h3><ol className="mt-3 border-b border-line">{out.list.items.map((q, i) => <li key={i} className="flex gap-4 border-t border-line py-3.5 text-[15.5px] leading-relaxed text-ink"><span className="num text-teal">{i + 1}</span>{q}</li>)}</ol></div>}
              <Decision text={text} />
            </div>
            {!run.scripted && <div>
              <h3 className="text-[1.35rem] font-semibold tracking-[-.02em] text-ink">Was it right?</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-muted">The truth behind this sample is known, so the report can be marked. {right === found.length ? 'It got everything right.' : `It got ${right} of ${found.length} right.`}</p>
              <ul className="mt-5 border-b border-line">{found.map(f => <li key={f.what} className="border-t border-line py-3.5"><span className={`block text-[15px] font-medium ${f.ok ? 'text-teal' : 'text-sand-ink'}`}>{f.ok ? 'Right' : 'Wrong'}<span className="text-ink">: {f.what[0]!.toLowerCase() + f.what.slice(1)}</span></span><span className="mt-1 block text-[14.5px] leading-relaxed text-muted">{f.detail}</span></li>)}</ul>
            </div>}
          </div>
        </section>
      )}

      {Play && text.play && (
        <section className="relative bg-tint py-20 md:py-24" aria-labelledby="play-h">
          <Rule />
          <div className="wrap"><Reveal><H id="play-h">{text.play.title}</H><p className="lede mt-4 max-w-[60ch]">{text.play.intro}</p></Reveal><div className="mt-10"><Suspense fallback={<div className="min-h-[360px]" />}><Play /></Suspense></div></div>
        </section>
      )}

      <section className="relative py-20 md:py-24" aria-labelledby="how">
        <Rule />
        <div className="wrap">
          <Reveal><H id="how">How it works</H><p className="mt-6 max-w-[64ch] text-[clamp(1.1rem,1.6vw,1.3rem)] leading-[1.6] tracking-[-.01em] text-ink">{text.plain}</p></Reveal>
          <ol className={`mt-14 grid gap-x-8 gap-y-10 sm:grid-cols-2 ${text.steps.length === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-4'}`}>{text.steps.map(s => <li key={s.title} className="border-t border-teal/60 pt-5"><h3 className="text-[1.2rem] font-semibold tracking-[-.02em] text-ink">{s.title}</h3><p className="mt-2 text-[14.5px] leading-relaxed text-muted">{s.text}</p></li>)}</ol>
        </div>
      </section>

      <section id="security" className="relative bg-tint py-20 md:py-24" aria-labelledby="sec-h">
        <Rule />
        <div className="wrap">
          <Reveal><H id="sec-h">What it may do, and what it never can</H><p className="mt-4 max-w-[62ch] text-[16px] leading-relaxed text-muted">The agent proposes a step. A gate made of ordinary code decides whether it happens. The gate does not read what the agent says about itself, so no document and no clever sentence can widen this list.</p></Reveal>
          <div className="mt-10 grid gap-x-16 gap-y-12 lg:grid-cols-2">
            <div><h3 className="text-[16px] font-medium text-teal">May</h3><ul className="mt-3 border-b border-line">{may.map(t => <li key={t.name} className="flex flex-wrap items-baseline justify-between gap-x-6 border-t border-line py-3 text-[15px]"><span className="text-ink">{t.name.replaceAll('_', ' ').replace(/^./, c => c.toUpperCase())}</span><span className="text-faint">{{ read: 'reads', compute: 'calculates', propose: 'proposes', act: '' }[t.risk]}</span></li>)}</ul></div>
            <div><h3 className="text-[16px] font-medium text-sand-ink">Never</h3><ul className="mt-3 border-b border-line">{text.never.map(t => <li key={t} className="border-t border-line py-3 text-[15px] text-ink">{t}</li>)}</ul></div>
          </div>
        </div>
      </section>

      <section className="relative py-20 md:py-24" aria-labelledby="proof-h">
        <Rule />
        <div className="wrap grid gap-14 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <Reveal><H id="proof-h">Proof</H>
            {run && <dl className="mt-6 border-b border-line">
              {([[`Every step of this run, done again in your browser`, <Recalculated key="again" spec={spec} run={run} />], ['Steps refused by the gate', String(run.steps.filter(s => s.kind === 'blocked').length)], ...(run.scripted ? [['How this demo was made', 'Steps written by hand'], ['Checks passed', `${right} of ${found.length}`]] : [['Points marked against the truth', `${right} of ${found.length} right`], ['Time for the whole run', `${Math.floor(run.seconds / 60)} min ${run.seconds % 60} s on a laptop`], ['What the model read and wrote', `${run.tokensIn.toLocaleString('en-US')} and ${run.tokensOut.toLocaleString('en-US')} tokens`]])] as [string, React.ReactNode][]).map(([a, b]) => <div key={a} className="flex flex-wrap items-baseline justify-between gap-x-10 gap-y-1 border-t border-line py-4"><dt className="text-[15.5px] text-muted">{a}</dt><dd className="num text-[16px] font-medium text-ink">{b}</dd></div>)}
            </dl>}
          </Reveal>
          <Reveal><H id="limits">Limits</H><ul className="mt-6 border-b border-line">{text.limits.map(t => <li key={t} className="border-t border-line py-4 text-[15.5px] leading-[1.7] text-muted">{t}</li>)}</ul></Reveal>
        </div>
        <div className="wrap mt-16 flex flex-wrap items-center justify-between gap-5"><Button href={agentUrl(next.slug)} variant="outline" className="group">Next: {next.title} <Arrow /></Button><Button href="/contact/" variant="ghost">Get in touch</Button></div>
      </section>
    </>
  );
}
