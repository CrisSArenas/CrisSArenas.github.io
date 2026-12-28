import { useCallback, useEffect, useRef, useState } from 'react';
import { LiveView } from '@/three/LiveView';
import { ARM_STAGE, JOINT_STAGE, PARTS, setupArm, setupJoint, type ArmView, type JointView } from './view';
import { type Check, type Status } from './sim.ts';
import { INSTRUCTIONS, carryOut } from './tasks.ts';
import { InstructionList } from './InstructionList';

const small = 'h-9 rounded-full px-3.5 text-[13px] ring-1 ring-inset transition-colors';

function useArm() {
  const view = useRef<ArmView | null>(null), [status, setStatus] = useState<Status>('ready'), [note, setNote] = useState(''), [checks, setChecks] = useState<Check[]>([]), [time, setTime] = useState(0);
  const sync = useCallback(() => { const r = view.current!.run; setStatus(r.status); setNote(r.status === 'stopped' ? `${r.reason}. It stopped in ${Math.round(r.stopTime * 1000)} ms and is holding still.` : r.note); }, []);
  const ready = useCallback((v: ArmView) => { view.current = v; v.onChange(sync); }, [sync]);
  const send = (id: string) => {
    const v = view.current;
    if (!v || v.run.status === 'moving') return;
    const made = carryOut(id, v.run);
    setChecks(made.checks); setTime(made.seconds);
    if (v.run.start(made)) v.showPath();
    sync();
  };
  return { ready, send, status, note, checks, time, halt: (w: 'stop' | 'link') => view.current?.run.halt(w), reset: () => { view.current?.reset(); setChecks([]); }, reach: (on: boolean) => view.current?.showReach(on) };
}

function Command({ arm }: { arm: ReturnType<typeof useArm> }) {
  const [last, setLast] = useState<string | null>(null), moving = arm.status === 'moving';
  return (
    <div className="flex gap-2">
      <InstructionList chosen={INSTRUCTIONS.find(i => i.id === last)?.label ?? null} disabled={moving} onPick={id => { setLast(id); arm.send(id); }} />
      {moving && <button type="button" onClick={() => arm.halt('stop')} className="h-12 shrink-0 rounded-xl bg-neg px-6 text-[15px] font-medium text-page">Stop</button>}
    </div>
  );
}
const IDLE: Check[] = [{ name: 'Load', ok: true, detail: 'Can it carry the weight?' }, { name: 'Path', ok: true, detail: 'Is the whole way there clear?' }, { name: 'Marked zone', ok: true, detail: 'Does it stay away from people?' }];
function Checks({ arm }: { arm: ReturnType<typeof useArm> }) {
  const idle = !arm.checks.length, bad = arm.checks.find(c => !c.ok);
  return (
    <div aria-live="polite">
      <p className={`mt-5 text-[14.5px] font-medium ${bad || arm.status === 'stopped' ? 'text-sand-ink' : 'text-ink'}`}>
        {bad ? 'Refused. Nothing moved.' : arm.status === 'stopped' ? arm.note : idle ? 'Before anything moves, it checks' : arm.status === 'moving' ? `Checked, now moving. ${arm.note}` : `Done in ${arm.time.toFixed(1)} seconds.`}
      </p>
      <ul className="mt-3 border-b border-line">
        {(idle ? IDLE : arm.checks).map(c => (
          <li key={c.name} className="flex items-baseline justify-between gap-6 border-t border-line py-2.5 text-[14px]">
            <span className={`shrink-0 font-medium ${idle ? 'text-ink' : c.ok ? 'text-teal' : 'text-sand-ink'}`}>{c.name}</span><span className={`text-right ${c.ok ? 'text-muted' : 'text-ink'}`}>{c.detail}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* the small version, for the opening of the homepage */
export function ArmPanel() {
  const arm = useArm();
  return (
    <div>
      <LiveView options={{ ...ARM_STAGE, width: 13.5, look: [-.3, 2.7, 1.4] }} setup={s => setupArm(s, arm.ready)} poster="/assets/images/machines/arm.webp" label="A six-joint robotic arm at a table with colored cubes" className="-mx-2 h-[300px] sm:h-[330px]" />
      <div className="mt-3"><Command arm={arm} /></div>
      <Checks arm={arm} />
    </div>
  );
}

function JointView3D() {
  const view = useRef<JointView | null>(null), [open, setOpen] = useState(1), [part, setPart] = useState<number | null>(8);
  const choose = (i: number | null) => { setPart(i); view.current?.focus(i); };
  useEffect(() => { view.current?.focus(part); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div>
      <LiveView options={JOINT_STAGE} setup={s => setupJoint(s, v => { view.current = v; v.onPick(choose); })} poster="/assets/images/machines/joint.webp" label="One joint of the arm, taken apart" className="h-[260px] sm:h-[400px]" edge={false} />
      <label className="mt-2 flex items-center gap-4 text-[14px] text-muted"><span>Closed</span><input type="range" min={0} max={1} step={.01} value={open} aria-label="Open the joint" onChange={e => { const v = Number(e.target.value); setOpen(v); view.current?.open(v); }} className="frontier-range w-full" style={{ ['--fill' as string]: `${open * 100}%` }} /><span>Apart</span></label>
      <div className="mt-5 flex flex-wrap gap-2">{PARTS.map(([n], i) => <button key={n} type="button" aria-pressed={part === i} onClick={() => choose(i)} className={`${small} ${part === i ? 'text-teal ring-teal' : 'text-muted ring-line-strong hover:text-ink'}`}>{n}</button>)}</div>
      <p className="mt-4 min-h-[3.2em] text-[16px] leading-relaxed text-ink" aria-live="polite">{part === null ? 'Choose a part to see what it does.' : <><span className="font-medium text-teal">{PARTS[part]![0]}. </span>{PARTS[part]![1]}</>}</p>
    </div>
  );
}

/* the full version, for the project's own page */
export default function ArmDemo() {
  const arm = useArm(), [tab, setTab] = useState<'arm' | 'joint'>('arm'), [reachOn, setReach] = useState(false);
  if (tab === 'joint') return (
    <div>
      <button type="button" className={`${small} mb-2 text-ink ring-line-strong hover:ring-teal`} onClick={() => { setTab('arm'); setReach(false); }}>← Back to the arm</button>
      <JointView3D />
    </div>
  );
  return (
    <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-12">
      <div className="min-w-0">
        <LiveView options={ARM_STAGE} setup={s => setupArm(s, arm.ready)} poster="/assets/images/machines/arm.webp" label="A six-joint robotic arm at a table with colored cubes" className="h-[360px] sm:h-[560px]" />
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className={`${small} text-ink ring-line-strong hover:ring-teal`} onClick={() => setTab('joint')}>Take a joint apart</button>
          <button type="button" aria-pressed={reachOn} className={`${small} ${reachOn ? 'text-teal ring-teal' : 'text-ink ring-line-strong hover:ring-teal'}`} onClick={() => { setReach(!reachOn); arm.reach(!reachOn); }}>Show its reach</button>
          <button type="button" disabled={arm.status !== 'moving'} className={`${small} text-ink ring-line-strong hover:ring-teal disabled:opacity-40`} onClick={() => arm.halt('link')}>Cut the connection</button>
          <button type="button" className={`${small} text-muted ring-line-strong hover:text-ink`} onClick={arm.reset}>Start again</button>
        </div>
      </div>
      <div><Command arm={arm} /><Checks arm={arm} /></div>
    </div>
  );
}
