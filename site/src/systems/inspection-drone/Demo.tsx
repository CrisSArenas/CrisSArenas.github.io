import { useCallback, useEffect, useRef, useState } from 'react';
import { LiveView } from '@/three/LiveView';
import { STAGE, setupDrone, type DroneView, type Look, type Picture } from './view';
import { battery, say, where } from './say.ts';
import { RULES } from './sim.ts';
import { SHOTS } from './plan.ts';

const small = 'h-9 rounded-full px-3.5 text-[13px] ring-1 ring-inset transition-colors disabled:opacity-40', quiet = 'text-ink ring-line-strong hover:ring-teal disabled:hover:ring-line-strong';
const LOOKS: [Look, string][] = [['follow', 'Follow the drone'], ['whole', 'Whole turbine'], ['drone', 'Its own camera']];

const focusOnce = (b: HTMLButtonElement | null) => b?.focus({ preventScroll: true });

function useDrone() {
  const view = useRef<DroneView | null>(null), [, beat] = useState(0), [pictures, setPictures] = useState<Picture[]>([]), [wind, setWind] = useState(6), [look, setLook] = useState<Look>('follow'), [real, setReal] = useState(false);
  const ready = useCallback((v: DroneView) => { view.current = v; v.onChange(() => beat(n => n + 1)); v.onPicture(p => setPictures(l => [...l, p].sort((a, b) => a.n - b.n))); beat(n => n + 1); if (matchMedia('(prefers-reduced-motion: reduce)').matches) setLook('whole'); }, []);
  const run = view.current?.run ?? null;
  return {
    view, ready, run, pictures, wind, look, real,
    go() { const v = view.current; if (!v) return; if (v.run.flying) { v.run.recall('person'); return; } if (v.run.next >= SHOTS.length || v.run.phase === 'crashed') { v.reset(); setPictures([]); } v.start(); },
    blow(v: number) { const r = view.current?.run; setWind(v); if (r) { r.wind.target = v; if (r.phase === 'refused' && v <= RULES.takeoff) r.phase = r.photos.length ? 'landed' : 'ready'; } },
    see(m: Look) { setLook(m); view.current?.look(m); },
    time(on: boolean) { setReal(on); view.current?.pace(on ? 1 : 2); },
    reset() { view.current?.reset(); setPictures([]); }
  };
}

/* a bar for the battery; the gold part is what the way home costs from where the drone is now */
function Battery({ left, home, back, flying }: { left: number; home: number; /* on the way home, or standing: the limit no longer matters */ back: boolean; flying: boolean }) {
  const l = Math.round(left * 100), h = Math.round(home * 100);
  return (
    <div className="mt-6">
      <div className="flex items-baseline justify-between gap-4 text-[14px]"><span className="font-medium text-ink">Battery</span><span className="num text-muted"><span className="text-ink">{l}%</span>{back ? ' left' : <> left, <span className="text-sand-ink">{h}%</span> needed to fly home</>}</span></div>
      <div className="relative mt-2.5 h-2.5 overflow-hidden rounded-full bg-line" role="img" aria-label={back ? `Battery ${l} percent` : `Battery ${l} percent. The way home needs ${h} percent.`}>
        <div className="absolute inset-y-0 left-0 rounded-full bg-teal transition-[width] duration-200" style={{ width: `${left * 100}%` }} />
        <div className="absolute inset-y-0 left-0 bg-sand transition-[width] duration-200" style={{ width: `${back && !flying ? 0 : Math.min(left, home) * 100}%` }} />
      </div>
    </div>
  );
}

export default function DroneDemo() {
  const d = useDrone(), { run } = d, [open, setOpen] = useState<{ n: number; near?: boolean } | null>(null), strip = useRef<HTMLUListElement>(null), from = useRef<HTMLElement | null>(null), large = useRef<HTMLElement>(null), shown = d.pictures.find(p => p.n === open?.n), near = !!open?.near && !!shown?.close, at = run ? say(run) : { now: 'Ready to inspect.', why: '', tone: 'calm' as const }, flying = !!run?.flying, next = run?.next ?? 0, disturb = run?.phase === 'inspect';
  const screen = useCallback((c: HTMLCanvasElement | null) => { d.view.current?.screen(c); }, [d.view, run]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const el = strip.current; if (el) el.scrollTo({ left: el.scrollWidth, behavior: 'smooth' }); }, [d.pictures.length]);
  useEffect(() => { if (open === null) return; const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(null); from.current?.focus(); } }; window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key); }, [open]);
  /* on a phone the list is far below the picture */
  useEffect(() => { if (open) large.current?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }, [open?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  const show = (o: { n: number; near?: boolean }) => { from.current = document.activeElement as HTMLElement | null; setOpen(o); }, hide = () => { setOpen(null); from.current?.focus(); };
  const about = (p: Picture) => p.found.length ? p.found.map(where).join('. ') : `Blade ${p.blade + 1}, ${p.side > 0 ? 'front' : 'back'}, ${Math.round(p.r)} m from the hub. No damage`;
  return (
    <div>
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-12">
        <div className="min-w-0">
          <div className="relative">
            <LiveView options={STAGE} setup={s => setupDrone(s, d.ready)} poster="/assets/images/machines/drone.webp" label="A drone in front of a stopped wind turbine with three blades" className="h-[430px] sm:h-[650px]" />
            {d.look !== 'drone' && !shown && (
              <figure className="pointer-events-none absolute right-0 top-0 w-[128px] sm:w-[216px]">
                <canvas ref={screen} width={432} height={288} className="block w-full rounded-md ring-1 ring-line-strong" aria-hidden="true" />
                <figcaption className="absolute bottom-0 left-0 rounded-bl-md rounded-tr-md bg-black/55 px-2 py-1 text-[11.5px] leading-none text-white">Drone camera</figcaption>
              </figure>
            )}
            {shown && (
              <figure ref={large} className="absolute inset-0 flex scroll-mt-24 flex-col justify-center bg-page" aria-live="polite">
                <img src={near ? shown.close : shown.url} alt={about(shown)} className="max-h-[calc(100%-56px)] w-full rounded-md object-contain" />
                <figcaption className="mt-3 flex items-center justify-between gap-4 text-[14px]"><span className={shown.found.length ? 'text-sand-ink' : 'text-muted'}>{about(shown)}</span><span className="flex shrink-0 gap-2">{shown.close && <button type="button" onClick={() => setOpen({ n: shown.n, near: !near })} className={`${small} ${quiet}`}>{near ? 'Whole picture' : 'Closer'}</button>}<button type="button" ref={focusOnce} onClick={hide} className={`${small} ${quiet}`}>Close</button></span></figcaption>
              </figure>
            )}
          </div>
          <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="View">
            {LOOKS.map(([m, label]) => <button key={m} type="button" aria-pressed={d.look === m} onClick={() => { setOpen(null); d.see(m); }} className={`${small} ${d.look === m ? 'text-teal ring-teal' : quiet}`}>{label}</button>)}
            <span className="flex gap-2 sm:ml-auto" role="group" aria-label="Speed">{([[true, 'Real speed'], [false, 'Twice as fast']] as const).map(([k, label]) => <button key={label} type="button" aria-pressed={d.real === k} onClick={() => d.time(k)} className={`${small} ${d.real === k ? 'text-teal ring-teal' : 'text-muted ring-line-strong hover:text-ink'}`}>{label}</button>)}</span>
          </div>
        </div>

        <div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3"><button type="button" onClick={d.go} disabled={!run || (flying && run.phase !== 'inspect')} className={`h-12 w-full rounded-xl px-6 text-[15px] font-medium transition-opacity disabled:opacity-50 sm:w-auto ${flying ? 'bg-page text-ink ring-1 ring-inset ring-line-strong' : 'bg-btn text-btn-ink'}`}>
            {flying ? 'Call it home' : next >= SHOTS.length ? 'Inspect again' : next > 0 ? 'Change the battery and continue' : 'Start the inspection'}
          </button>
          {!flying && next > 0 && next < SHOTS.length && <button type="button" onClick={d.reset} className="py-1 text-[14px] text-muted underline decoration-line-strong underline-offset-4 transition-colors hover:text-ink hover:decoration-teal">Start over</button>}</div>
          <div className="mt-5 min-h-[112px] sm:min-h-[92px]">
            <p aria-live="polite" className={`text-[19px] font-medium leading-snug tracking-[-.01em] ${at.tone === 'care' ? 'text-sand-ink' : 'text-ink'}`}>{at.now}</p>
            <p className="mt-1.5 text-[14.5px] leading-relaxed text-muted">{at.why}</p>
          </div>
          <Battery {...(run ? battery(run) : { left: 1, home: 0 })} back={run?.phase !== 'inspect'} flying={flying} />
          <label className="mt-6 block text-[14px]">
            <span className="flex items-baseline justify-between gap-4"><span className="font-medium text-ink">Wind</span><span className={`num ${d.wind > RULES.takeoff ? 'text-sand-ink' : 'text-muted'}`}><span className={d.wind > RULES.takeoff ? '' : 'text-ink'}>{d.wind} m/s</span>, limit {RULES.takeoff}</span></span>
            <input type="range" min={0} max={15} step={1} value={d.wind} onChange={e => d.blow(Number(e.target.value))} aria-valuetext={`${d.wind} meters per second, limit ${RULES.takeoff}`} className="frontier-range mt-3 w-full" style={{ ['--fill' as string]: `${d.wind / 15 * 100}%` }} />
          </label>
          <p className="mt-6 text-[14px] font-medium text-ink">Disturb it</p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <button type="button" disabled={!flying || (run?.wind.gustT ?? -1) >= 0} onClick={() => run?.wind.gust()} className={`${small} ${quiet}`}>Send a gust</button>
            <button type="button" disabled={!disturb || !!run?.extra} onClick={() => run?.weaken()} className={`${small} ${quiet}`}>Drain the battery faster</button>
            <button type="button" disabled={!disturb || (run?.linkLost ?? -1) >= 0} onClick={() => run?.cutLink()} className={`${small} ${quiet}`}>Cut the link</button>
            <button type="button" disabled={!disturb || !!run?.drift || (run?.p[1] ?? 0) < 20} onClick={() => run?.disturb()} className={`${small} ${quiet}`}>Falsify its position</button>
          </div>
          {!!run?.found.length && (
            <ul className="mt-6 border-b border-line" aria-label="Damage found">
              {run.found.map(f => { const p = d.pictures.find(x => x.found.includes(f) && x.close) ?? d.pictures.find(x => x.found.includes(f)); return (
                <li key={f.id} className="border-t border-line">
                  <button type="button" disabled={!p} onClick={() => p && show({ n: p.n, near: true })} className="group flex w-full items-center gap-4 py-2 text-left">
                    {p ? <img src={p.close ?? p.url} alt="" className="h-11 w-[66px] shrink-0 rounded object-cover" /> : <span className="h-11 w-[66px] shrink-0" />}
                    <span className="text-[14px] leading-snug text-ink underline decoration-transparent underline-offset-4 transition-colors group-hover:decoration-teal">{where(f)}</span>
                  </button>
                </li>); })}
            </ul>
          )}
        </div>
      </div>

      <div className="mt-8 border-t border-line pt-4">
        <p className="num flex flex-wrap items-baseline justify-between gap-x-6 text-[14px] text-muted"><span><span className="font-medium text-ink">Pictures</span> {d.pictures.length} of {SHOTS.length}</span>{!!run && run.photos.length > 0 && <span>{Math.round(run.coverage * 100)}% of the blades photographed</span>}</p>
        <ul ref={strip} className="mt-3 flex h-[70px] gap-1.5 overflow-x-auto pb-1.5 [scrollbar-width:thin]" aria-label="Pictures taken" tabIndex={0}>
          {d.pictures.map(p => (
            <li key={p.n} className="shrink-0"><button type="button" onClick={() => show({ n: p.n })} aria-label={`Picture ${p.n}. ${about(p)}`} className={`block rounded ${p.found.length ? 'ring-2 ring-inset ring-sand' : ''}`}><img src={p.url} alt="" className={`h-[60px] w-[90px] rounded object-cover ${p.found.length ? 'p-[2px]' : 'opacity-80 transition-opacity hover:opacity-100'}`} /></button></li>
          ))}
          {!d.pictures.length && <li className="self-center text-[14px] text-faint">Each picture appears here the moment it is taken. Damage is marked in gold.</li>}
        </ul>
      </div>
    </div>
  );
}
