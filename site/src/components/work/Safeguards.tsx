import { Reveal } from '@/components/ui';
import type { Safeguard } from '@/data/engineering';

/* The security section every AI and robotics project shares: what could go wrong, what prevents it, how it was tested. */
export function Safeguards({ items }: { items: Safeguard[] }) {
  return (
    <Reveal>
      <div className="hidden grid-cols-[minmax(0,.8fr)_minmax(0,1.25fr)_minmax(0,1fr)] gap-8 pb-3 font-mono text-[10.5px] uppercase tracking-[.12em] text-faint md:grid" aria-hidden="true">
        <span>What could go wrong</span><span>What prevents it</span><span>How it was tested</span>
      </div>
      <ul className="border-b border-line">
        {items.map(s => (
          <li key={s.risk} className="grid gap-3 border-t border-line py-6 md:grid-cols-[minmax(0,.8fr)_minmax(0,1.25fr)_minmax(0,1fr)] md:gap-8">
            <h3 className="text-[16px] font-semibold leading-snug tracking-[-.01em] text-ink">{s.risk}</h3>
            <p className="text-[14.5px] leading-relaxed text-muted"><span className="mb-1 block font-mono text-[10.5px] uppercase tracking-[.12em] text-faint md:hidden">What prevents it</span>{s.prevents}</p>
            <p className="text-[14.5px] leading-relaxed text-muted"><span className="mb-1 block font-mono text-[10.5px] uppercase tracking-[.12em] text-faint md:hidden">How it was tested</span>{s.tested}</p>
          </li>
        ))}
      </ul>
    </Reveal>
  );
}
