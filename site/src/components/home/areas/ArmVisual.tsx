import { useRef, useState } from 'react';
import { parse, plan, type Plan } from '@/systems/robotic-arm/sim.ts';
import { JOINTS, TASKS, UNSAFE } from './arm';
import { HOME_ARM, setupHomeArm, type ArmHandle } from './arm-view';
import { Note, Stage3D, main, quiet } from './Stage3D';

type State = { is: 'idle' } | { is: 'moving' | 'done'; task: string; plan: Plan } | { is: 'refused'; task: string; why: string };
export default function ArmVisual() {
  const [id, setId] = useState<string | null>(null), [state, setState] = useState<State>({ is: 'idle' }), handle = useRef<ArmHandle | null>(null), next = useRef({ task: 0, unsafe: 0 });
  const joint = JOINTS.find(j => j.id === id), moving = state.is === 'moving';
  const choose = (x: string | null) => { setId(x); if (x) setState(s => s.is === 'moving' ? s : { is: 'idle' }); };
  const ask = (task: string) => {
    const v = handle.current?.view;
    if (!v) return;
    setId(null);
    const p = parse(task);
    if (!p.ok) { setState({ is: 'refused', task, why: p.reason.split('. ')[0]! }); return; }
    const made = plan(p.action, v.run.world, v.run.tip);
    if (!v.run.start(made)) { setState({ is: 'refused', task, why: made.checks.at(-1)!.detail }); return; }
    v.showPath(); setState({ is: 'moving', task, plan: made });
  };
  const facts = (p: Plan): [string, string][] => [['Smallest gap on the way', `${Math.round(p.clearance * 100)} mm`], ['Time', `${p.seconds.toFixed(1)} s`]];
  return (
    <>
      <Stage3D options={HOME_ARM} side="right" chosen={id} onChoose={choose} hidden={moving} className="h-[380px] sm:h-[460px]" poster="/assets/images/machines/arm.webp" pins={JOINTS}
        setup={s => (handle.current = setupHomeArm(s, { picked: choose, ready: v => v.onChange(() => { if (v.run.status === 'done') setState(x => x.is === 'moving' ? { ...x, is: 'done' } : x); }) }))}
        label="A six-joint robotic arm at a table with colored cubes and a marked zone it may not enter." />
      <div className="mb-4 flex min-h-[42px] flex-wrap items-center gap-3">
        <button type="button" disabled={moving} onClick={() => ask(TASKS[next.current.task++ % TASKS.length]!)} className={main}>Give it a task</button>
        <button type="button" disabled={moving} onClick={() => ask(UNSAFE[next.current.unsafe++ % UNSAFE.length]!)} className={quiet}>Ask for something unsafe</button>
      </div>
      {joint ? <Note title={joint.name} text={joint.text} facts={[joint.fact]} />
        : state.is === 'moving' ? <Note title={`“${state.task}”`} text="The whole path has been checked, so now it moves. The teal line is the way it takes." facts={facts(state.plan)} />
        : state.is === 'done' ? <Note tone="good" title="Done, exactly as checked" text={`The task was “${state.task}”. Not one motor turned before every check had passed.`} facts={facts(state.plan)} />
        : state.is === 'refused' ? <Note tone="bad" title="Refused. Nothing moved." text={`The task was “${state.task}”. The answer of the arm: ${state.why}.`} />
        : <Note title="A robotic arm that checks before it moves" text="Choose a joint to see what it does. Or give the arm a task: it checks the whole way first, and refuses what is not safe." />}
    </>
  );
}
