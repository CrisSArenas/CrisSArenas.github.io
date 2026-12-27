import { useCallback, useEffect, useRef, useState } from 'react';
import { LiveView } from '@/three/LiveView';
import { STAGE, STAGE_TALL, START, setupFleet, type FleetView } from './view';
import { AISLES, aisleCells, crossingCells } from './floor.ts';
import { MAX_ROBOTS, type Robot } from './sim.ts';
import { SIZES, measured } from './measure.ts';
import { count, tell } from './words.ts';

const small = 'h-9 rounded-full px-3.5 text-[13px] ring-1 ring-inset transition-colors', LEAST = SIZES[0]!, TOP = 1500;
const num = (n: number) => n.toLocaleString('en-US');
const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* Every fleet size, measured on this device while the visitor watches. The sizes that shape the curve come first. */
const ORDER = [24, 4, 51, 12, 36, 20, 8, 16, 28];
function useCurve() {
  const [curve, setCurve] = useState<[number, number][]>([]);
  useEffect(() => {
    let worker: Worker | null = null, id = 0;
    const add = (p: [number, number]) => setCurve(c => [...c.filter(q => q[0] !== p[0]), p].sort((a, b) => a[0] - b[0]));
    /* without a second thread: one size at a time, with a pause between them */
    const slowly = (k: number) => { if (k < ORDER.length) id = window.setTimeout(() => { add([ORDER[k]!, measured(ORDER[k]!)]); slowly(k + 1); }, 400); };
    id = window.setTimeout(() => {
      try {
        worker = new Worker(new URL('./measure.worker.ts', import.meta.url), { type: 'module' });
        worker.onmessage = (e: MessageEvent<[number, number]>) => add(e.data);
        worker.onerror = () => { worker?.terminate(); slowly(0); };
        worker.postMessage(ORDER);
      } catch { slowly(0); }
    }, 1000);
    return () => { window.clearTimeout(id); worker?.terminate(); };
  }, []);
  return curve;
}
function between(curve: [number, number][], n: number): number | null {
  const i = curve.findIndex(c => c[0] >= n);
  if (i < 0) return null;
  const [x1, y1] = curve[i]!;
  if (x1 === n || !i) return x1 === n ? y1 : null;
  const [x0, y0] = curve[i - 1]!;
  return Math.round((y0 + (y1 - y0) * (n - x0) / (x1 - x0)) / 10) * 10;
}

function FleetSize({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const curve = useCurve(), full = curve.length === SIZES.length, best = full ? curve.reduce((a, b) => b[1] > a[1] ? b : a) : null, last = curve[curve.length - 1]!, now = between(curve, value);
  const x = (n: number) => (n - LEAST) / (MAX_ROBOTS - LEAST) * 100, y = (v: number) => 100 - v / TOP * 100;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-4"><label htmlFor="fleet-size" className="text-[14px] font-medium text-ink">How many robots?</label><span className="num text-[14px] text-muted">{value}</span></div>
      <div className="relative mt-9 h-[84px]" aria-hidden="true">
        <div className="absolute inset-x-[10px] inset-y-0">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
            <line x1="0" x2="100" y1="100" y2="100" stroke="var(--c-border)" vectorEffect="non-scaling-stroke" />
            <polyline points={curve.map(([n, v]) => `${x(n)},${y(v)}`).join(' ')} fill="none" stroke="var(--c-green)" strokeWidth="1.6" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            <line x1={x(value)} x2={x(value)} y1={now === null ? 60 : y(now)} y2="100" stroke="var(--c-text-2)" strokeDasharray="2 3" vectorEffect="non-scaling-stroke" />
          </svg>
          {curve.map(([n, v]) => <i key={n} className="absolute size-[7px] -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ left: `${x(n)}%`, top: `${y(v)}%`, background: best && n === best[0] ? 'var(--c-gold)' : 'var(--c-green)', transform: best && n === best[0] ? 'scale(1.5)' : undefined }} />)}
          {now !== null && <span className="num absolute -translate-x-1/2 whitespace-nowrap text-[12.5px] text-ink" style={{ left: `clamp(66px, ${x(value)}%, calc(100% - 66px))`, top: `calc(${y(now)}% - 27px)` }}>{num(now)} orders an hour</span>}
        </div>
      </div>
      <input id="fleet-size" type="range" min={LEAST} max={MAX_ROBOTS} step={1} value={value} onChange={e => onChange(Number(e.target.value))} className="frontier-range block w-full" style={{ ['--fill' as string]: `calc(10px + (100% - 20px) * ${(value - LEAST) / (MAX_ROBOTS - LEAST)})` }} aria-valuetext={`${value} robots${now === null ? '' : `, about ${num(now)} orders an hour`}`} />
      <p className="mt-1.5 min-h-[3em] text-[13.5px] leading-relaxed text-muted">{best ? <><span className="text-sand-ink">{best[0]} robots deliver the most.</span> With {last[0]}, it is {num(best[1] - last[1])} orders an hour less: the extra robots only wait, or stand in the way.</> : 'Orders delivered per hour. Your browser is measuring every fleet size now.'}</p>
    </div>
  );
}

export default function FleetDemo() {
  const view = useRef<FleetView | null>(null);
  const [said, setSaid] = useState<string[]>([]), [size, setSize] = useState(START), [broken, setBroken] = useState<number[]>([]), [around, setAround] = useState(0), [shut, setShut] = useState<boolean[]>(AISLES.map(() => false)), [tail, setTail] = useState<number | null>(null), [routes, setRoutes] = useState(false), [paused, setPaused] = useState(false), [speed, setSpeed] = useState(2), [live, setLive] = useState(false), [waits, setWaits] = useState('');
  const sync = useCallback(() => {
    const f = view.current!.fleet, b = f.robots.filter(r => r.phase === 'broken');
    setBroken(o => o.join() === b.map(r => r.id).join() ? o : b.map(r => r.id));
    setAround(b.reduce((s, r) => s + r.around, 0));
    /* a robot that broke down inside keeps the person out */
    const inside = (k: number, r: Robot) => r.book.some(q => q.to === Infinity && [...aisleCells(k), ...crossingCells(k)].includes(q.cell));
    const i = f.aisles.findIndex((a, k) => a.stage === 'clearing' && b.some(r => inside(k, r))), who = b.find(r => i >= 0 && inside(i, r));
    setWaits(who ? ` The person waits, because robot ${who.id + 1} stands in the way.` : '');
    setShut(o => { const n = f.aisles.map(a => a.again || (a.stage !== 'open' && !a.wantOpen)); return n.join() === o.join() ? o : n; });
  }, []);
  const ready = useCallback((v: FleetView) => {
    view.current = v;
    window.setTimeout(() => setLive(true), 60);
    v.onEvent(e => { setSaid(s => e ? [tell(e), ...s].slice(0, 3) : []); sync(); });
    if (still()) { v.pause(true); setPaused(true); }
    if (import.meta.env.DEV) (window as unknown as { fleet: FleetView }).fleet = v;
  }, [sync]);
  useEffect(() => { const id = window.setInterval(() => { if (view.current) sync(); }, 400); return () => window.clearInterval(id); }, [sync]);

  const play = (on: boolean) => { setPaused(!on); view.current?.pause(!on); };
  const act = (fn: (v: FleetView) => void) => {
    const v = view.current;
    if (!v) return;
    const n = v.fleet.events.length;
    if (paused) play(true);
    fn(v);
    const fresh = v.fleet.events.slice(n).map(tell).reverse();
    if (fresh.length) setSaid(s => [...fresh, ...s].slice(0, 3));
    sync();
  };
  const follow = (id: number | null) => { setTail(id); view.current?.follow(id); };
  const tall = typeof window !== 'undefined' && window.innerWidth < 640, on = 'text-teal ring-teal', off = 'text-ink ring-line-strong hover:ring-teal';
  return (
    <div>
      <div className="relative -mx-[18px] -mt-7 sm:-mx-6 sm:-mt-6 lg:-mx-14">
        {/* the still picture has another shape than the view, so it is placed here and cropped to the same frame */}
        <img src="/assets/images/machines/warehouse.webp" alt="" className={`stage-edge absolute inset-0 size-full object-cover transition-opacity duration-500 ${live ? 'opacity-0' : ''}`} />
        <LiveView options={tall ? STAGE_TALL : STAGE} setup={s => setupFleet(s, ready)} label="A warehouse seen from above. Robots drive under shelves, lift them and carry them to five people who pack orders." className="h-[520px] sm:h-[590px]" />
      </div>
      <div className="relative grid gap-x-14 gap-y-10 md:grid-cols-2 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <div>
          <p className="min-h-[4.6em] text-[17px] leading-[1.55] text-ink"><span aria-live="polite">{said[0] ?? `${size} robots are at work. Click any of them to break it down.`}</span>{broken.length > 0 && around > 0 && <span className="text-sand-ink"> Since then, {count(around)} {around === 1 ? 'robot has' : 'robots have'} driven around {broken.length === 1 ? 'it' : 'them'}.</span>}{waits && <span className="text-sand-ink">{waits}</span>}</p>
          <ul className="mt-3 space-y-1.5 text-[13.5px] leading-relaxed text-faint">{said.slice(1).map((t, i) => <li key={`${i}${t}`} className={i ? 'hidden sm:list-item' : undefined}>{t}</li>)}</ul>
        </div>
        <div>
          <div className="flex flex-wrap gap-2">
            {broken.length > 0
              ? <button type="button" onClick={() => act(v => broken.forEach(id => v.fleet.repair(id)))} className="h-11 rounded-xl bg-btn px-5 text-[14.5px] font-medium text-btn-ink">{broken.length === 1 ? `Repair robot ${broken[0]! + 1}` : 'Repair them all'}</button>
              : <button type="button" onClick={() => act(v => v.fleet.break(tail ?? v.busy()))} className="h-11 rounded-xl bg-btn px-5 text-[14.5px] font-medium text-btn-ink">Break {tail === null ? 'a robot' : `robot ${tail + 1}`}</button>}
            <button type="button" aria-pressed={tail !== null} onClick={() => follow(tail === null ? view.current?.busy() ?? null : null)} className="h-11 rounded-xl px-5 text-[14.5px] font-medium text-ink ring-1 ring-inset ring-line-strong transition-colors hover:ring-teal">{tail === null ? 'Ride along' : 'Whole floor'}</button>
          </div>
          <fieldset className="mt-5"><legend className="text-[14px] font-medium text-ink">Send a person into an aisle</legend>
            <div className="mt-2 flex flex-wrap gap-2">{shut.map((s, i) => <button key={i} type="button" aria-pressed={s} aria-label={`Aisle ${i + 1}`} onClick={() => act(v => s ? v.fleet.openAisle(i) : v.fleet.closeAisle(i))} className={`${small} min-w-11 ${s ? 'text-sand-ink ring-sand' : off}`}>{i + 1}</button>)}</div>
          </fieldset>
          <div className="mt-5 flex flex-wrap gap-2">
            <button type="button" aria-pressed={routes} onClick={() => { setRoutes(!routes); view.current?.routes(!routes); }} className={`${small} ${routes ? on : off}`}>Show every route</button>
            <button type="button" onClick={() => play(paused)} className={`${small} ${off}`}>{paused ? 'Play' : 'Pause'}</button>
            <button type="button" aria-label={`Speed: ${speed} times real time. Change it`} onClick={() => { const n = speed === 1 ? 2 : speed === 2 ? 6 : 1; setSpeed(n); view.current?.speed(n); }} className={`${small} num ${off}`}>{speed}× speed</button>
            <button type="button" onClick={() => { view.current?.restart(); setSize(START); setTail(null); setSaid([]); }} className={`${small} text-muted ring-line-strong hover:text-ink`}>Start again</button>
          </div>
        </div>
        <FleetSize value={size} onChange={n => { setSize(n); act(v => v.fleet.setRobots(n)); }} />
      </div>
    </div>
  );
}
