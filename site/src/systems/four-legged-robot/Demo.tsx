import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { LiveView } from '@/three/LiveView';
import { DOG_STAGE, MAX_PUSH, setupDog, type DogView } from './view';
import { ROBOT, describe, type Ground, type Shove } from './sim.ts';

const small = 'h-9 rounded-full px-3.5 text-[13px] ring-1 ring-inset transition-colors';
const on = 'text-teal ring-teal', off = 'text-ink ring-line-strong hover:ring-teal';
const WAYS: [string, number][] = [['Forward', 0], ['Backward', Math.PI], ['To its left', -Math.PI / 2], ['To its right', Math.PI / 2]];
const force = (n: number) => n < 14 ? 'A nudge' : n < 36 ? 'A firm shove' : n < 60 ? 'A hard shove' : n < 90 ? 'Someone running into it' : 'More than it can take from most sides';

function useDog() {
  const view = useRef<DogView | null>(null), busy = useRef(false), [now, setNow] = useState<ReturnType<typeof describe>>({ text: 'Standing still.', tone: 'calm' }), [shove, setShove] = useState<Shove | null>(null), [up, setUp] = useState(true);
  const tag = useRef<HTMLDivElement>(null), [strength, setStrength] = useState(30);
  const strong = useCallback((n: number) => { setStrength(n); if (view.current) view.current.strength = n; }, []);
  const ready = useCallback((v: DogView) => {
    view.current = v;
    if (import.meta.env.DEV) (window as unknown as { dog: DogView }).dog = v;
    v.onChange(() => { setUp(v.robot.mode === 'standing' || v.robot.mode === 'stepping'); setNow(describe(v.robot)); setShove(v.robot.shove ? { ...v.robot.shove } : null); });
    /* the strength of a pull is shown beside the finger */
    v.onAim((a, x, y) => {
      busy.current = true;
      const t = tag.current;
      if (!t) return;
      t.style.opacity = a ? '1' : '0';
      if (a) { t.textContent = `${a.strength} N·s`; t.style.transform = `translate(${x + 14}px, ${y - 38}px)`; strong(a.strength); }
    });
  }, [strong]);
  /* one push by itself, so that the first thing a visitor sees is what this machine does */
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = setTimeout(() => { if (!busy.current) view.current?.push(Math.PI / 2 * .86, 30); }, 2600);
    return () => clearTimeout(id);
  }, []);
  const act = (fn: (v: DogView) => void) => { busy.current = true; if (view.current) fn(view.current); };
  return { ready, now, shove, up, tag, strength, strong, act };
}

function Slider({ label, value, text, note, min, max, step, onChange }: { label: string; value: number; text: string; note?: string; min: number; max: number; step: number; onChange: (n: number) => void }) {
  const id = useId();
  return (
    <div>
      <div className="flex items-baseline justify-between gap-4"><label htmlFor={id} className="text-[14px] font-medium text-ink">{label}</label><span className="num text-[14px] text-ink">{text}</span></div>
      <input id={id} type="range" min={min} max={max} step={step} value={value} aria-valuetext={text} onChange={e => onChange(Number(e.target.value))} className="frontier-range mt-1 w-full" style={{ ['--fill' as string]: `${(value - min) / (max - min) * 100}%` }} />
      {note && <p className="text-[13px] text-muted">{note}</p>}
    </div>
  );
}

/* the robot from above, facing right as in the picture, with one button on each side */
const SIDES: [string, number, string, number][] = [['forward', 0, 'right-0 top-1/2 -translate-y-1/2', 0], ['to its right', Math.PI / 2, 'bottom-0 left-1/2 -translate-x-1/2', 90], ['backward', Math.PI, 'left-0 top-1/2 -translate-y-1/2', 180], ['to its left', -Math.PI / 2, 'left-1/2 top-0 -translate-x-1/2', 270]];
function Pad({ push, ready }: { push: (angle: number) => void; ready: boolean }) {
  return (
    <div className="relative size-[164px] shrink-0" role="group" aria-label="Push the robot">
      <svg viewBox="0 0 164 164" className="absolute inset-0 size-full" aria-hidden="true">
        <g className="fill-none stroke-faint" strokeWidth="1.5"><path d="M64 71v-9M64 93v9M96 71v-9M96 93v9" /><rect x="54" y="71" width="52" height="22" rx="6" /></g>
        <g className="fill-muted"><circle cx="64" cy="60" r="3.2" /><circle cx="64" cy="104" r="3.2" /><circle cx="96" cy="60" r="3.2" /><circle cx="96" cy="104" r="3.2" /></g>
        <path d="M102 76v12" className="stroke-teal" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
      {SIDES.map(([name, a, at, turn]) => (
        <button key={name} type="button" aria-disabled={!ready} aria-label={`Push it ${name}`} title={`Push it ${name}`} onClick={() => push(a)} className={`absolute ${at} grid size-12 place-items-center rounded-full bg-btn text-btn-ink transition-opacity ${ready ? 'hover:opacity-85' : 'cursor-default opacity-35'}`}>
          <svg viewBox="0 0 16 16" className="size-[18px]" style={{ transform: `rotate(${turn}deg)` }} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4" /></svg>
        </button>
      ))}
    </div>
  );
}

const IDLE: [string, string][] = [['A small push', 'It leans, and its feet stay'], ['A larger push', 'It steps to where it can stop'], ['Too much', 'It falls, and gets up again']];
function rows(s: Shove): [string, string][] {
  return [
    ['Steps', s.steps ? String(s.steps) : 'None'],
    [s.walking ? 'Steady again after' : 'Still again after', `${s.time.toFixed(1)} s`],
    ['Carried along', `${Math.round(s.moved * 100)} cm`],
    ['Busiest motor', `${Math.round(s.motor * 100)}% of its limit`]
  ];
}

export default function DogDemo() {
  const dog = useDog(), { act, shove, now } = dog, [ground, setGround] = useState<Ground>('dry'), [pace, setPace] = useState(0), [way, setWay] = useState(0), [slow, setSlow] = useState(false), [forces, setForces] = useState(false);
  const walk = (speed: number, k: number) => { setPace(speed); setWay(k); const a = WAYS[k]![1]; act(v => v.walk(Math.round(Math.cos(a)) * speed, Math.round(Math.sin(a)) * speed)); };
  const done = shove && (shove.result === 'held' || shove.result === 'caught') ? rows(shove) : null;
  return (
    <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)] lg:gap-12">
      <div className="min-w-0">
        <LiveView options={DOG_STAGE} setup={s => setupDog(s, dog.ready)} poster="/assets/images/machines/dog.webp" label="A four-legged robot that keeps its balance when it is pushed" className="h-[320px] sm:h-[500px]">
          <div ref={dog.tag} aria-hidden="true" className="num pointer-events-none absolute left-0 top-0 text-[15px] font-semibold text-sand-ink opacity-0" />
        </LiveView>
        <p aria-live="polite" className={`mt-2 min-h-[3.2em] max-w-[46ch] text-[clamp(1.05rem,1.5vw,1.25rem)] leading-[1.55] tracking-[-.01em] ${now.tone === 'warn' ? 'text-sand-ink' : now.tone === 'good' ? 'text-teal' : 'text-ink'}`}>
          {now.text}{!shove && ' Press on it and drag, and it has to catch itself.'}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" aria-pressed={slow} className={`${small} ${slow ? on : off}`} onClick={() => { setSlow(!slow); act(v => v.slow(!slow)); }}>Slow motion</button>
          <button type="button" aria-pressed={forces} className={`${small} ${forces ? on : off}`} onClick={() => { setForces(!forces); act(v => v.forces(!forces)); }}>Show the forces</button>
          <button type="button" className={`${small} text-muted ring-line-strong hover:text-ink`} onClick={() => act(v => v.reset())}>Start again</button>
        </div>
      </div>
      <div className="space-y-7">
        <div>
          <p className="text-[14px] font-medium text-ink">Push it</p>
          <div className="mt-3 flex items-center gap-6">
            <Pad ready={dog.up} push={a => act(v => v.push(a, dog.strength))} />
            <div className="min-w-0 flex-1"><Slider label="Strength" value={dog.strength} text={`${dog.strength} N·s`} note={`${force(dog.strength)}. It changes its speed by ${(dog.strength / ROBOT.mass).toFixed(1)} m/s.`} min={5} max={MAX_PUSH} step={1} onChange={dog.strong} /></div>
          </div>
        </div>
        <div>
          <p className="text-[14px] font-medium text-ink" id="dog-ground">Ground</p>
          <div className="mt-2 flex gap-2" role="group" aria-labelledby="dog-ground">
            {(['dry', 'ice'] as const).map(g => <button key={g} type="button" aria-pressed={ground === g} onClick={() => { setGround(g); act(v => v.setGround(g)); }} className={`${small} ${ground === g ? on : off}`}>{g === 'dry' ? 'Dry floor' : 'Ice'}</button>)}
          </div>
        </div>
        <div>
          <Slider label="Walking" value={pace} text={pace ? `${pace.toFixed(1)} m/s` : 'Standing'} min={0} max={1} step={.1} onChange={n => walk(n, way)} />
          {pace > 0 && <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Walking direction">
            {WAYS.map(([name], k) => <button key={name} type="button" aria-pressed={way === k} onClick={() => walk(pace, k)} className={`${small} ${way === k ? on : off}`}>{name}</button>)}
          </div>}
        </div>
        <dl className="border-b border-line">
          {(done ?? IDLE).map(([a, b]) => <div key={a} className="flex items-baseline justify-between gap-6 border-t border-line py-2.5 text-[14px]"><dt className="shrink-0 font-medium text-ink">{a}</dt><dd className="num text-right text-muted">{b}</dd></div>)}
        </dl>
      </div>
    </div>
  );
}
