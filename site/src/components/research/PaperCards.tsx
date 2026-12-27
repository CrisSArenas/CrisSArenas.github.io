import { Arrow, Button, KindBadge, Reveal } from '@/components/ui';
import { PAPER, PAPER2 } from '@/data/site';
import { RecoverabilityArt, ResearchArt } from '@/components/home/CardArt';

const ext = <svg viewBox="0 0 16 16" className="size-3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><path d="M5 11l6-6M6 5h5v5" /></svg>;
const card = 'surface relative flex h-full flex-col p-7 sm:p-9';
const title = 'mt-4 text-[clamp(1.2rem,1.9vw,1.5rem)] font-semibold leading-[1.25] tracking-[-.02em] text-ink';

/* the papers, side by side; used on the homepage and at the top of the research page */
export function PaperCards({ detailHref = PAPER.summary }: { detailHref?: string }) {
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Reveal>
        <article className={card}>
          <KindBadge kind="Working paper" />
          <h3 className={title}>{PAPER2.title}</h3>
          <p className="mt-4 text-[15px] leading-relaxed text-muted">A decision can pass every risk limit today and still leave no way back tomorrow. This paper gives a controller a budget for risk and a backup plan it can always fall back on, and tests it on a portfolio and on a simulated robot crossing hidden ice.</p>
          <div className="my-7"><RecoverabilityArt /></div>
          <div className="mt-auto flex flex-wrap items-center gap-2.5">
            <Button href={PAPER2.summary} variant="primary" size="sm" className="group">Read the summary <Arrow /></Button>
            <Button href={PAPER2.pdf} variant="outline" size="sm" external>PDF {ext}</Button>
          </div>
        </article>
      </Reveal>
      <Reveal delay={.08}>
        <article className={card}>
          <KindBadge kind="Published paper" />
          <h3 className={title}>{PAPER.title}</h3>
          <p className="mt-4 text-[15px] leading-relaxed text-muted">It tests whether a transformer that learns market regimes and portfolio weights together builds better multi-asset portfolios, on simulated markets where the true regimes are known.</p>
          <div className="my-7"><ResearchArt /></div>
          <div className="mt-auto flex flex-wrap items-center gap-2.5">
            <Button href={detailHref} variant="primary" size="sm" className="group">Read the summary <Arrow /></Button>
            <Button href={PAPER.ssrn} variant="outline" size="sm" external>SSRN {ext}</Button>
            <Button href={PAPER.pdf} variant="outline" size="sm" external>PDF {ext}</Button>
          </div>
        </article>
      </Reveal>
    </div>
  );
}
