import { Arrow } from '@/components/ui';
import { AGENTS, agentUrl, type AgentInfo } from '@/data/agents';

/* Agents as a table: what each one does, and what it is never allowed to do. On a phone each row stacks. */
export function AgentTable({ group, label }: { group: AgentInfo['group']; label: string }) {
  return (
    <div role="table" aria-label={label} className="border-b border-line">
      <div role="row" className="hidden grid-cols-[minmax(0,1.1fr)_minmax(0,1.7fr)_minmax(0,.8fr)] gap-10 pb-3 text-[14px] text-faint md:grid"><span role="columnheader">Agent</span><span role="columnheader">What it does</span><span role="columnheader">What it can never do</span></div>
      {AGENTS.filter(a => a.group === group).map(a => (
        <div role="row" key={a.slug} className="group relative grid gap-x-10 gap-y-2 border-t border-line py-6 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1.7fr)_minmax(0,.8fr)] md:items-baseline">
          <span role="cell"><a href={agentUrl(a.slug)} className="inline-flex items-center gap-2.5 text-[1.35rem] font-semibold tracking-[-.02em] text-ink no-underline after:absolute after:inset-0 after:content-['']">{a.title}<Arrow className="text-teal" /></a></span>
          <span role="cell" className="text-[16px] leading-relaxed text-muted">{a.does}</span>
          <span role="cell" className="text-[16px] text-sand-ink"><span className="text-faint md:hidden">Never: </span>{a.never}</span>
        </div>
      ))}
    </div>
  );
}
