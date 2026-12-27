import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LiveView } from '@/three/LiveView';
import source from '../../../../firmware/flight-controller/flight.c?raw';
import { Code } from './Code';
import { BOARD_STAGE, DRONE_STAGE, PARTS, setupBoard, setupFlight, type BoardView, type FlightView, type Part } from './view';
import { MODE } from './sim.ts';
import { look, say, type State } from './say.ts';
import './demo.css';

const C = source.replace(/\r/g, '');
const small = 'h-9 rounded-full px-3.5 text-[13px] ring-1 ring-inset transition-colors disabled:opacity-40', quiet = 'text-ink ring-line-strong hover:ring-teal disabled:hover:ring-line-strong', broken = 'text-sand-ink ring-sand';
type Tab = 'drone' | 'board' | 'code';
const TABS: [Tab, string][] = [['drone', 'The drone'], ['board', 'The board'], ['code', 'The C code']];
const deg = (r: number) => `${Math.round(r * 180 / Math.PI)}°`;

function Board({ view }: { view: () => FlightView | null }) {
  const board = useRef<BoardView | null>(null), [part, setPart] = useState<Part>('gyro'), choose = (p: Part) => { setPart(p); board.current?.focus(p); };
  useEffect(() => { board.current?.focus(part); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const it = PARTS.find(p => p[0] === part)!;
  return (
    <div className="min-w-0">
      <LiveView options={BOARD_STAGE} setup={s => setupBoard(s, () => view()?.flight ?? null, v => { board.current = v; v.onPick(choose); })} poster="/assets/images/machines/board.webp" label="The flight controller board. Its lights and motor outputs follow the drone." className="h-[300px] sm:h-[500px]" />
      <div className="mt-4 flex flex-wrap gap-2">{PARTS.map(([p, n]) => <button key={p} type="button" aria-pressed={part === p} onClick={() => choose(p)} className={`${small} ${part === p ? 'text-teal ring-teal' : 'text-muted ring-line-strong hover:text-ink'}`}>{n}</button>)}</div>
      <p className="mt-4 min-h-[3.2em] max-w-[60ch] text-[16px] leading-relaxed text-ink" aria-live="polite"><span className="font-medium text-teal">{it[1]}. </span>{it[2]}</p>
    </div>
  );
}

function Facts({ s }: { s: State }) {
  const row = (name: string, value: string, bad = false) => <li key={name} className="flex items-baseline justify-between gap-6 border-t border-line py-2.5 text-[14px]"><span className="shrink-0 font-medium text-ink">{name}</span><span className={`num text-right ${bad ? 'text-sand-ink' : 'text-muted'}`}>{value}</span></li>;
  return (
    <ul className="mt-5 border-b border-line">
      {row('Tilt', deg(s.tilt), s.tilt > .26)}
      {row('Height', `${s.height.toFixed(1)} m`)}
      {row('Radio', s.heard ? 'Connected' : `Silent for ${s.silent > 59 ? 'a minute' : `${s.silent.toFixed(1)} s`}`, !s.heard)}
      {row('Gyros', s.gyros[0] && s.gyros[1] ? 'Both working' : s.gyros[0] || s.gyros[1] ? `Gyro ${s.gyros[0] ? 2 : 1} rejected, gyro ${s.gyros[0] ? 1 : 2} in use` : 'Both rejected', !s.gyros[0] || !s.gyros[1])}
      {row('Motors', s.mode === MODE.off ? 'Off' : s.weak ? `Motor ${s.weak} is weak` : 'On', s.weak > 0)}
    </ul>
  );
}

export default function FlightDemo() {
  const view = useRef<FlightView | null>(null), [s, setState] = useState<State | null>(null), [tab, setTab] = useState<Tab>('drone'), draw = useRef<(() => void) | null>(null), [slow, setSlow] = useState(false);
  const calm = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const sync = useCallback(() => { if (view.current) setState(look(view.current.flight)); draw.current?.(); }, []);
  const ready = useCallback((v: FlightView) => { view.current = v; v.onBeat(sync); sync(); }, [sync]);
  const act = (fn: (v: FlightView) => void) => () => { if (view.current) { fn(view.current); sync(); } };
  const f = view.current?.flight, on = !!s && s.mode !== MODE.off, air = on && s.airborne, now = s && say(s), dead = f ? f.gyros.map(g => g !== 'ok') : [false, false], weak = !!f && f.strength.some(x => x < 1);
  const over = !!s && !on && (s.wrecked || !s.gyros[0] || !s.gyros[1] || (s.refused === 1));
  return (
    <div>
      <div role="tablist" aria-label="View" className="mb-5 flex gap-7 border-b border-line">
        {TABS.map(([id, name]) => <button key={id} role="tab" type="button" aria-selected={tab === id} onClick={() => setTab(id)} className={`-mb-px border-b-2 pb-3 text-[15px] font-medium transition-colors ${tab === id ? 'border-teal text-ink' : 'border-transparent text-muted hover:text-ink'}`}>{name}</button>)}
      </div>
      <div className={`grid items-start gap-x-12 gap-y-5 ${tab === 'code' ? 'lg:grid-cols-[minmax(0,1.95fr)_minmax(0,1fr)]' : 'lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]'} ${tab === 'drone' ? '' : 'lg:grid-rows-[auto_1fr]'}`}>
        {tab !== 'drone' && <div className="min-w-0 lg:col-start-1 lg:row-span-2 lg:row-start-1">{tab === 'board' ? <Board view={() => view.current} /> : <Code source={C} lines={() => view.current?.lines ?? null} beat={fn => { draw.current = fn; }} />}</div>}
        <div className={`min-w-0 ${tab === 'drone' ? '' : 'lg:col-start-2 lg:row-start-1'}`}>
          <LiveView options={DRONE_STAGE} setup={st => setupFlight(st, C, calm, ready)} poster="/assets/images/machines/drone.webp" label="A drone with four propellers, held level by the C program. A line over each motor shows how hard it pulls." className={tab === 'drone' ? 'h-[380px] sm:h-[560px]' : 'h-[190px] sm:h-[270px]'} />
          {tab === 'drone' && <div className="mt-2 flex flex-wrap items-center justify-between gap-x-6 gap-y-3"><p className="text-[13px] text-muted">The line over each motor shows how hard it pulls. Click the drone to push it there.</p><button type="button" aria-pressed={slow} onClick={() => { setSlow(!slow); view.current?.slow(!slow); }} className={`${small} ${slow ? 'text-teal ring-teal' : quiet}`}>Slow motion</button></div>}
        </div>
        <div className={`min-w-0 ${tab === 'drone' ? '' : 'lg:col-start-2 lg:row-start-2'}`}>
          {over ? <button type="button" onClick={act(v => v.restart())} className="h-12 rounded-xl bg-btn px-6 text-[15px] font-medium text-btn-ink">Repair it and start again</button>
            : on || !s?.started || (f && f.time < 2.2) ? <button type="button" disabled={!air} onClick={act(v => v.shove())} className="h-12 rounded-xl bg-btn px-6 text-[15px] font-medium text-btn-ink disabled:opacity-50">Push it</button>
              : <button type="button" onClick={act(v => { v.flight.radio = true; v.flight.takeOff(); })} className="h-12 rounded-xl bg-btn px-6 text-[15px] font-medium text-btn-ink">Take off again</button>}
          <div aria-live="polite" className="mt-5 min-h-[6.4em]">
            <p className={`text-[19px] font-semibold tracking-[-.02em] ${now?.tone === 'warn' ? 'text-sand-ink' : now?.tone === 'busy' ? 'text-teal' : 'text-ink'}`}>{now?.title ?? 'Starting.'}</p>
            <p className="mt-1.5 text-[15px] leading-relaxed text-muted">{now?.text}</p>
          </div>
          <p className="mt-4 text-[14px] font-medium text-ink">Now break something</p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <button type="button" aria-pressed={!!s && !s.radio} disabled={!on && !!s?.radio} className={`${small} ${s && !s.radio ? broken : quiet}`} onClick={act(v => { v.flight.radio = !v.flight.radio; })}>{s && !s.radio ? 'Radio on again' : 'Cut the radio'}</button>
            <button type="button" disabled={!air || (dead[0] && dead[1])} className={`${small} ${quiet}`} onClick={act(v => v.flight.failGyro(v.flight.gyros[0] === 'ok' ? 0 : 1, 'wrong'))}>{dead[0] ? 'Break gyro 2 as well' : 'Break a gyro'}</button>
            <button type="button" aria-pressed={weak} disabled={!on} className={`${small} ${weak ? broken : quiet}`} onClick={act(v => { v.flight.strength[1] = weak ? 1 : .6; })}>{weak ? 'Repair the motor' : 'Weaken a motor'}</button>
            <button type="button" disabled={!air} className={`${small} ${quiet}`} onClick={act(v => v.flight.letGo())}>Balance off for a moment</button>
            <button type="button" className={`${small} text-muted ring-line-strong hover:text-ink`} onClick={act(v => v.restart())}>Start again</button>
          </div>
          {s && <Facts s={s} />}
        </div>
      </div>
    </div>
  );
}
