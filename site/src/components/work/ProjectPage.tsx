import { Suspense } from 'react';
import { motion } from 'motion/react';
import { Arrow, Button, Reveal } from '@/components/ui';
import { Safeguards } from '@/components/work/Safeguards';
import { ENGINEERING, type EngProject } from '@/data/engineering';
import { DEMOS } from '@/systems/demos';
import PROOFS from '@/systems/proofs.json';
import '@/components/work/work.css';
import '@/components/home/home.css';

const ease = [.25, 1, .5, 1] as const;
const H = ({ id, children }: { id: string; children: string }) => <h2 id={id} className="display text-[clamp(1.8rem,3.4vw,2.7rem)] text-ink">{children}</h2>;
const Line = () => <div aria-hidden="true" className="absolute inset-x-0 top-0 h-px bg-line" />;

/* Every project page has the same four steps: see it, try it, how it works, proof. */
export function ProjectPage({ p }: { p: EngProject }) {
  const next = ENGINEERING[(ENGINEERING.indexOf(p) + 1) % ENGINEERING.length]!, Demo = DEMOS[p.slug], proof = (PROOFS as unknown as Record<string, [string, string][]>)[p.slug];
  return (
    <>
      <section className="relative overflow-hidden pb-16 pt-28 md:pb-20 md:pt-32" aria-labelledby="proj-h">
        <div className="home-hero-wash pointer-events-none absolute inset-0 -z-10" aria-hidden="true" />
        <div className="wrap">
          <nav aria-label="Breadcrumb" className="mb-8 text-[13.5px]"><a href={p.back.href} className="text-muted no-underline transition-colors hover:text-ink">← {p.back.label}</a></nav>
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .7, ease }} className="flex flex-wrap items-end justify-between gap-x-12 gap-y-4">
            <div><h1 id="proj-h" className="display max-w-[18ch] text-[clamp(2.5rem,5.6vw,4.4rem)] text-ink">{p.title}</h1><p className="lede mt-5 max-w-[56ch]">{p.line}</p></div>
            <p className="text-[14px] text-sand-ink">{p.real ? 'Real project, built independently' : 'Independent project'}</p>
          </motion.div>
          {Demo && <div className="mt-10 md:mt-12"><Suspense fallback={<div className="min-h-[560px]" />}><Demo /></Suspense></div>}
        </div>
      </section>

      <section className="relative py-20 md:py-24" aria-labelledby="how">
        <Line />
        <div className="wrap">
          <Reveal className="flex flex-wrap items-end justify-between gap-6"><H id="how">How it works</H>{p.lesson && <Button href={p.lesson.href} variant="sand" size="sm" className="group">{p.lesson.label} <Arrow /></Button>}</Reveal>
          <Reveal className="mt-6 max-w-[68ch] space-y-4">{[p.plain, ...p.why].map((t, k) => <p key={k} className={k ? 'text-[16px] leading-[1.75] text-muted' : 'text-[clamp(1.1rem,1.6vw,1.3rem)] leading-[1.6] tracking-[-.01em] text-ink'}>{t}</p>)}</Reveal>
          <ol className={`mt-14 grid gap-x-8 gap-y-10 sm:grid-cols-2 ${p.steps.length === 5 ? 'lg:grid-cols-5' : p.steps.length === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-4'}`}>
            {p.steps.map(s => <li key={s.title} className="border-t border-teal/60 pt-5"><h3 className="text-[1.2rem] font-semibold tracking-[-.02em] text-ink">{s.title}</h3><p className="mt-2 text-[14.5px] leading-relaxed text-muted">{s.text}</p></li>)}
          </ol>
        </div>
      </section>

      <section id="security" className="relative bg-tint py-20 md:py-24" aria-labelledby="security-h">
        <Line />
        <div className="wrap"><Reveal className="mb-10"><H id="security-h">Security and safety</H></Reveal><Safeguards items={p.safeguards} /></div>
      </section>

      {proof && (
        <section id="proof" className="relative py-20 md:py-24" aria-labelledby="proof-h">
          <Line />
          <div className="wrap">
            <Reveal><H id="proof-h">Proof</H><p className="mt-4 max-w-[60ch] text-[16px] leading-relaxed text-muted">Measured on the same code that runs on this page, and measured again by a test every time the site is built.</p></Reveal>
            <dl className="mt-10 border-b border-line">{proof.map(([a, b]) => <div key={a} className="flex flex-wrap items-baseline justify-between gap-x-10 gap-y-1 border-t border-line py-5"><dt className="text-[16px] text-muted">{a}</dt><dd className="text-[16.5px] font-medium text-ink">{b}</dd></div>)}</dl>
          </div>
        </section>
      )}

      <section className="relative py-20 md:py-24" aria-labelledby="limits">
        <Line />
        <div className="wrap grid gap-14 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <Reveal><H id="limits">Limits</H><ul className="mt-6 max-w-[64ch] border-b border-line">{p.limits.map(t => <li key={t} className="border-t border-line py-4 text-[16px] leading-[1.7] text-muted">{t}</li>)}</ul></Reveal>
          <Reveal><H id="facts">Built with</H><dl className="mt-6 border-b border-line">{p.facts.map(([k, v]) => <div key={k} className="flex justify-between gap-8 border-t border-line py-4 text-[15px]"><dt className="text-faint">{k}</dt><dd className="text-right text-ink">{v}</dd></div>)}</dl></Reveal>
        </div>
        <div className="wrap mt-16 flex flex-wrap items-center justify-between gap-5"><Button href={next.url} variant="outline" className="group">Next: {next.title} <Arrow /></Button><Button href="/contact/" variant="ghost">Get in touch</Button></div>
      </section>
    </>
  );
}
