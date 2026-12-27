import { Arrow, Button, Reveal } from '@/components/ui';
import { ABOUT, EMAIL, LINKEDIN, PAPER, PAPER2 } from '@/data/site';
import { MailIcon, LinkedInIcon } from './Hero';

const PAPERS = [
  { kind: 'Working paper', title: PAPER2.title, href: PAPER2.summary, pdf: PAPER2.pdf, line: 'Gives a portfolio or a robot a budget for risk and a backup plan to fall back on, and measures when even that is not enough.' },
  { kind: 'Published paper', title: PAPER.title, href: PAPER.summary, pdf: PAPER.pdf, line: 'Tests whether a network that learns market regimes and portfolio weights together builds better portfolios.' }
];

export function ResearchSection() {
  return (
    <section id="research" aria-labelledby="research-h" className="relative bg-tint py-16 sm:py-20">
      <div aria-hidden="true" className="absolute inset-x-0 top-0 h-px bg-line" />
      <Reveal className="wrap">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <h2 id="research-h" className="display text-[clamp(1.9rem,3.4vw,2.7rem)] text-ink">Research</h2>
          <Button href="/research/" variant="outline" size="sm" className="group">All research <Arrow /></Button>
        </div>
        <ul className="mt-8 border-b border-line">
          {PAPERS.map(p => (
            <li key={p.href} className="group relative grid gap-x-10 gap-y-2 border-t border-line py-6 md:grid-cols-[8.5rem_minmax(0,1fr)_auto] md:items-baseline">
              <span className="text-[13.5px] text-sand-ink">{p.kind}</span>
              <span className="block">
                <a href={p.href} className="text-[17px] font-semibold leading-snug tracking-[-.015em] text-ink no-underline after:absolute after:inset-0 after:content-['']">{p.title}</a>
                <span className="mt-1.5 block text-[14.5px] leading-relaxed text-muted">{p.line}</span>
              </span>
              <a href={p.pdf} target="_blank" rel="noopener" aria-label={`PDF: ${p.title} (opens in a new tab)`} className="relative z-10 justify-self-start py-1 text-[14px] font-medium text-teal no-underline hover:underline">PDF</a>
            </li>
          ))}
        </ul>
      </Reveal>
    </section>
  );
}

/* who this is and how to reach him, together */
export function AboutSection() {
  return (
    <section id="about" aria-labelledby="about-h" className="relative py-16 sm:py-20">
      <div aria-hidden="true" className="absolute inset-x-0 top-0 h-px bg-line" />
      <Reveal className="wrap grid gap-10 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:gap-20">
        <div>
          <h2 id="about-h" className="display text-[clamp(1.9rem,3.4vw,2.7rem)] text-ink">Background</h2>
          <p className="mt-5 text-[17px] leading-relaxed text-muted">{ABOUT[0]}</p>
          <a href="/about/" className="group mt-5 inline-flex items-center gap-1.5 text-[15px] text-teal no-underline">More about my background <Arrow /></a>
        </div>
        <div id="contact">
          <h2 className="text-[1.35rem] font-semibold tracking-[-.02em] text-ink lg:mt-2">Get in touch</h2>
          <p className="mt-3 text-[15.5px] leading-relaxed text-muted">If you have a question about the work, or would like to talk about AI engineering, AI security or investing, email reaches me fastest.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button href={`mailto:${EMAIL}`} variant="primary"><MailIcon className="size-4" />Send an email</Button>
            <Button href={LINKEDIN} variant="outline" external><LinkedInIcon className="size-4" />LinkedIn</Button>
          </div>
        </div>
      </Reveal>
    </section>
  );
}
