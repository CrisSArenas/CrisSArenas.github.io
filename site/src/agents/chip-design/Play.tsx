import { useMemo, useState } from 'react';
import { Waves } from '@/components/agents/ViewCard';
import { useWidth } from '@/components/home/useSize';
import type { Run } from '../core';
import { finalCode } from './spec';
import { Simulator } from './verilog';
import { ANSWER, build } from './world';

const runs = import.meta.glob<{ default: Run }>('./run.json', { eager: true });
interface Tick { req: string; hold: string; grant: string }
export default function Play() {
  const sim = useMemo(() => { const run = Object.values(runs)[0]?.default, s = new Simulator(build((run && finalCode(run.steps)) || ANSWER)); s.set('rst', 1); s.clock(); s.set('rst', 0); return s; }, []);
  const [req, setReq] = useState([true, true, false, true]), [hold, setHold] = useState(false), [log, setLog] = useState<Tick[]>([]), [ref, W] = useWidth<HTMLDivElement>(700), grant = log.at(-1)?.grant ?? '0000', who = [0, 1, 2, 3].find(i => grant[3 - i] === '1');
  const tick = () => { const r = req.reduce((s, on, i) => s | (on ? 1 << i : 0), 0); sim.set('req', r); sim.set('hold', hold ? 1 : 0); sim.clock(); setLog([...log.slice(-11), { req: r.toString(2).padStart(4, '0'), hold: hold ? '1' : '0', grant: sim.get('grant').toString(2).padStart(4, '0') }]); };
  return (
    <div className="grid items-start gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
      <div>
        <ul className="border-b border-line">{req.map((on, i) => <li key={i} className="flex items-center justify-between gap-6 border-t border-line py-3.5"><span className={`text-[16px] font-medium ${who === i ? 'text-teal' : 'text-ink'}`}>Unit {i}{who === i && <span className="ml-3 text-[14px] font-normal">has the memory</span>}</span><label className="flex cursor-pointer items-center gap-3 text-[14px] text-muted">asks<input type="checkbox" role="switch" className="switch" checked={on} aria-label={`Unit ${i} asks`} onChange={() => setReq(req.map((v, k) => (k === i ? !v : v)))} /></label></li>)}</ul>
        <div className="mt-6 flex flex-wrap items-center gap-6"><button type="button" onClick={tick} className="h-12 rounded-xl bg-btn px-7 text-[15px] font-medium text-btn-ink">Next clock tick</button><label className="flex cursor-pointer items-center gap-3 text-[14.5px] text-muted"><input type="checkbox" role="switch" className="switch" checked={hold} onChange={() => setHold(!hold)} />Let it keep the memory</label></div>
      </div>
      <div ref={ref} className="min-w-0" aria-live="polite">
        {log.length ? <Waves W={W} v={{ type: 'waves', title: 'Your clock cycles', signals: [{ name: 'asks', values: log.map(t => t.req), tone: 'second' }, { name: 'keep', values: log.map(t => t.hold), tone: 'second' }, { name: 'granted', values: log.map(t => t.grant) }] }} /> : <p className="text-[16px] text-muted">Press the clock to see the signals.</p>}
        <p className="mt-6 text-[17px] leading-relaxed text-ink">{log.length === 0 ? 'Nothing has happened yet. A chip only acts when its clock ticks.' : who === undefined ? 'Nobody asked, so nobody got it.' : hold && log.length > 1 && log.at(-2)!.grant === grant ? `Unit ${who} still needs it, and keeps it.` : `Unit ${who} got it. The next search starts behind it, so everybody gets a turn.`}</p>
        <p className="mt-2 text-[13.5px] text-faint">The digits are the units 3, 2, 1, 0, as a chip designer writes them.</p>
      </div>
    </div>
  );
}
