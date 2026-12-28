import { useRef, useState } from 'react';
import { JOBS, TEAM, type Job, type Who } from './team';
import { TEAM_STAGE, setupTeam, type TeamHandle } from './team-view';
import { Note, Stage3D, main, quiet } from './Stage3D';

type Phase = 'idle' | 'running' | 'waiting' | 'approved' | 'returned';
export default function TeamVisual() {
  const [job, setJob] = useState<Job | null>(null), [phase, setPhase] = useState<Phase>('idle'), [at, setAt] = useState(0), [sent, setSent] = useState(false), [id, setId] = useState<string | null>(null), view = useRef<TeamHandle | null>(null);
  const running = phase === 'running', step = job && running ? job.steps[at] : undefined, agent = TEAM.find(a => a.id === id);
  /* what is on the table after the steps so far */
  const seen = job ? job.steps.slice(0, running ? at + (sent ? 1 : 0) : job.steps.length) : [], table = new Set<Who>();
  for (const s of seen) { if (s.does === 'add') table.add(s.who); if (s.does === 'reject') s.back!.forEach(w => table.delete(w)); }
  const last = agent && job ? [...job.steps.slice(0, running ? at + 1 : job.steps.length)].reverse().find(s => s.who === agent.id) : undefined;
  const status = (w: Who) => step?.who === w && !(sent && step.does === 'add') ? TEAM.find(a => a.id === w)!.busy : !job ? 'Ready' : table.has(w) || !running ? 'Done' : step?.does === 'reject' && sent && step.back!.includes(w) ? 'Has to redo it' : 'Waiting';
  const start = (j: Job) => { setId(null); setJob(j); setAt(0); setSent(false); setPhase('running'); view.current?.start(j); };
  const decide = (yes: boolean) => { setId(null); setPhase(yes ? 'approved' : 'returned'); view.current?.decide(yes); };
  return (
    <>
      <Stage3D options={TEAM_STAGE} side="on" chosen={id} onChoose={setId} className="h-[330px] sm:h-[410px]"
        setup={s => (view.current = setupTeam(s, { picked: setId, step: i => { setAt(i); setSent(false); }, sent: () => setSent(true), ready: () => setPhase('waiting') }))}
        label="Five AI agents at their desks around a table, where they build an answer together: a reader, an analyst, a lead, a tester and a checker."
        pins={[...TEAM.map(a => ({ id: a.id, name: a.name, sub: status(a.id) })), { id: 'answer', name: 'Answer', sub: `${table.size} of 3 parts` }]} />
      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Give the team a job">
        {JOBS.map(j => <button key={j.id} type="button" disabled={running && job !== j} aria-pressed={job === j} onClick={() => { if (!running) start(j); }}
          className={`min-h-[40px] rounded-full px-4 py-1.5 text-left text-[13.5px] font-medium leading-snug ring-1 ring-inset transition-colors disabled:opacity-45 ${job === j ? 'bg-teal/[.13] text-teal ring-teal/60' : 'text-ink ring-line-strong enabled:hover:ring-teal'}`}>{j.ask}</button>)}
      </div>
      <div className="min-h-[7.8rem] sm:min-h-[6.2rem]">
        {agent ? <Note title={agent.name} text={agent.text + (last ? ` In this job: ${last.text}` : '')} />
          : id === 'answer' ? <Note title="The answer" text="Every finished part of the work lands on this table. When the checker finds a mistake, the part goes back to the agent who made it." />
          : step ? <Note tone={step.does === 'reject' ? 'bad' : step.does === 'accept' ? 'good' : 'calm'} title={step.title} text={step.text} />
          : job && phase !== 'idle' ? <Note tone={phase === 'approved' ? 'good' : 'calm'} title={phase === 'approved' ? `Approved: ${job.answer.title}` : phase === 'returned' ? 'Sent back to the team' : job.answer.title} text={phase === 'returned' ? 'Nothing was carried out. A person always has the last word.' : job.answer.text} facts={phase === 'returned' ? undefined : job.answer.facts} />
          : <Note title="An AI team at work" text="Choose a job, and watch five agents solve it together. Click an agent to see what it does." />}
      </div>
      {job && <div className="mt-2 flex min-h-[42px] flex-wrap items-center gap-3">
        {running ? <button type="button" onClick={() => { setId(null); view.current?.skip(); }} className={quiet}>Skip to the answer</button>
          : phase === 'waiting' ? <><button type="button" onClick={() => decide(true)} className={main}>Approve</button><button type="button" onClick={() => decide(false)} className={quiet}>Send it back</button></> : null}
        {job && !running && <a href={`/ai/agents/${job.page}/`} className="link text-[14px]">See this job step by step</a>}
      </div>}
    </>
  );
}
