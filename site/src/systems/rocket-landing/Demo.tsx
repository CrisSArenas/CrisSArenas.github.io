import { useCallback, useRef, useState } from 'react';
import { LiveView } from '@/three/LiveView';
import { LIMITS, START_HEIGHT, WIND_LIMIT, WIND_MAX, cleared, type Result } from './sim.ts';
import { LANDING_STAGE, setupLanding, type LandingView, type Shown } from './view';

const small = 'h-9 rounded-full px-3.5 text-[13px] ring-1 ring-inset transition-colors disabled:opacity-40', quiet = `${small} text-ink ring-line-strong enabled:hover:ring-teal`;
const meters = (v: number) => `${Math.max(0, Math.round(v)).toLocaleString('en-US')} m`;
/* what breaks when the button is pressed: a different fault every time */
const FAULTS = [['jumps', 90], ['freezes', 0], ['jumps', -120], ['drifts', 14]] as const;
/* the scale of the height line is a square root, so that the last meters are not lost */
const place = (h: number) => 100 - 100 * Math.sqrt(Math.min(1, Math.max(0, h / START_HEIGHT)));

type Text = { now: string; why: string; tone: string };
const READY: Text = { now: 'Ready at 3,000 meters', why: 'The stage falls toward the pad at about 750 kilometers per hour. It has one chance to stop.', tone: 'calm' };

function useLanding() {
  const view = useRef<LandingView | null>(null), [mode, setMode] = useState('ready'), [text, setText] = useState<Text>(READY), [result, setResult] = useState<Result | null>(null), [wind, setWind] = useState(6), [slow, setSlow] = useState(false), [broken, setBroken] = useState(false), [starts, setStarts] = useState(0), [refused, setRefused] = useState(false), [lit, setLit] = useState(false);
  const count = useRef(0), said = useRef(''), els = { height: useRef<HTMLSpanElement>(null), speed: useRef<HTMLSpanElement>(null), me: useRef<HTMLDivElement>(null), alt: useRef<HTMLDivElement>(null), sat: useRef<HTMLDivElement>(null), altText: useRef<HTMLSpanElement>(null), satText: useRef<HTMLSpanElement>(null), time: useRef<HTMLInputElement>(null) };
  /* numbers that change sixty times a second go straight to the page */
  const frame = useCallback((s: Shown) => {
    const v = view.current;
    if (!v) return;
    if (els.height.current) els.height.current.textContent = meters(s.height);
    if (els.speed.current) els.speed.current.textContent = `${Math.max(0, Math.round(s.fall))} m/s`;
    els.me.current?.style.setProperty('top', `${place(s.height)}%`);
    const show = v.mode !== 'ready' && !s.down, alt = Number.isFinite(s.alt) ? s.alt : s.height, sat = Number.isFinite(s.sat) ? s.sat : s.height;
    for (const [el, h, t, name] of [[els.alt.current, alt, els.altText.current, 'Altimeter'], [els.sat.current, sat, els.satText.current, 'Satellite']] as const) if (el && t) { el.style.top = `${place(h)}%`; el.style.opacity = show ? '1' : '0'; const label = name === 'Altimeter' && !s.altOk ? 'Altimeter, ignored' : name; if (t.textContent !== label) t.textContent = label; }
    if (els.alt.current) els.alt.current.dataset.bad = String(!s.altOk);
    if (els.time.current && v.mode !== 'live') { els.time.current.max = String(s.length); if (document.activeElement !== els.time.current || v.mode === 'replay') els.time.current.value = String(s.t); els.time.current.style.setProperty('--fill', `${100 * Math.min(1, s.t / s.length)}%`); }
    if (v.mode === 'ready') return;
    if (s.note.now + s.note.why !== said.current) { said.current = s.note.now + s.note.why; setText(s.note); if (v.flight.decided && s.note === v.flight.notes.at(-1)) setResult(v.flight.result); }
    if (v.mode === 'live' && s.phase !== 'fall' && s.phase !== 'start') setLit(true);
    // the refs never change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const ready = useCallback((v: LandingView) => { view.current = v; v.onFrame(frame); v.onMode(setMode); v.prepare(6); }, [frame]);
  const prepare = (w: number, fresh = false) => { view.current?.prepare(w, fresh); said.current = ''; setText(READY); setResult(null); setBroken(false); setStarts(0); setLit(false); setRefused(false); };
  const go = (anyway = false) => {
    const v = view.current;
    if (!v) { setText({ now: 'This browser cannot show the simulation', why: 'It needs WebGL 2 for the 3D view. The results below were measured without it.', tone: 'warn' }); return; }
    /* during a flight the button takes the stage back to the top */
    if (v.mode === 'live') { prepare(wind); return; }
    if (v.mode !== 'ready') prepare(wind, true);
    if (!cleared(wind) && !anyway) { setRefused(true); return; }
    setRefused(false);
    v.start();
  };
  return {
    ready, els, mode, text, result, wind, slow, broken, starts, lit, refused, go,
    turnWind: (w: number) => { setWind(w); if (mode !== 'live') prepare(w); },
    toggleSlow: () => { view.current?.slow(!slow); setSlow(!slow); },
    altimeter: () => { const [kind, by] = FAULTS[count.current++ % FAULTS.length]!; view.current?.failAltimeter(kind, by); setBroken(true); },
    engine: () => { view.current?.failStart(); setStarts(starts + 1); },
    replay: () => { said.current = ''; view.current?.replay(); }, seek: (t: number) => view.current?.seek(t)
  };
}
type Landing = ReturnType<typeof useLanding>;

/* the fall as one line: where the stage is, and what each height sensor says */
function HeightLine({ l }: { l: Landing }) {
  return (
    <div className="pointer-events-none absolute bottom-[13%] right-[74px] top-[9%] w-px bg-line-strong sm:right-[92px]" aria-hidden="true">
      {[3000, 1000, 300, 50].map(h => <span key={h} className="num absolute right-3 -translate-y-1/2 whitespace-nowrap text-[11.5px] text-faint" style={{ top: `${place(h)}%` }}>{h.toLocaleString('en-US')} m</span>)}
      <span className="absolute left-1/2 top-full h-px w-7 -translate-x-1/2 bg-sand" /><span className="absolute right-6 top-full -translate-y-1/2 text-[11.5px] text-sand-ink">Pad</span>
      <div ref={l.els.sat} className="absolute left-0 h-px w-3 bg-ink opacity-0 transition-opacity"><span ref={l.els.satText} className="absolute left-4 top-0 translate-y-[3px] whitespace-nowrap text-[11.5px] leading-none text-muted">Satellite</span></div>
      <div ref={l.els.alt} data-bad="false" className="group absolute left-0 h-px w-3 bg-ink opacity-0 transition-opacity data-[bad=true]:h-0.5 data-[bad=true]:bg-sand"><span ref={l.els.altText} className="absolute bottom-0 left-4 mb-[2px] w-[62px] text-[11.5px] leading-[1.1] text-muted group-data-[bad=true]:text-sand-ink">Altimeter</span></div>
      <div ref={l.els.me} className="absolute left-1/2 size-[9px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-teal ring-4 ring-page" style={{ top: 0 }} />
    </div>
  );
}

function Goals({ r }: { r: Result | null }) {
  const rows: [string, number, number | undefined, string][] = [['Speed downward', LIMITS.down, r?.down, 'm/s'], ['Speed sideways', LIMITS.side, r?.side, 'm/s'], ['Lean', LIMITS.tilt, r?.tilt, '°'], ['Distance from the center', LIMITS.off, r?.off, 'm']];
  return (
    <div aria-live="polite">
      <p className={`mt-7 text-[14.5px] font-medium ${!r ? 'text-ink' : r.landed ? 'text-teal' : 'text-sand-ink'}`}>{!r ? 'A landing counts only inside these limits' : r.landed ? 'Landed inside every limit' : 'This landing does not count'}</p>
      <ul className="mt-3 border-b border-line">
        {rows.map(([name, max, v, unit]) => {
          const u = unit === '°' ? '°' : ` ${unit}`, bad = v !== undefined && v > max;
          return <li key={name} className="flex items-baseline justify-between gap-6 border-t border-line py-2.5 text-[14px]"><span className="text-ink">{name}</span><span className="num text-right text-muted">{v !== undefined && <span className={`mr-2 font-medium ${bad ? 'text-neg' : 'text-teal'}`}>{v < 20 ? v.toFixed(1) : Math.round(v)}{u}</span>}{v === undefined ? `at most ${max}${u}` : `of ${max}${u}`}</span></li>;
        })}
      </ul>
    </div>
  );
}

function Main({ l }: { l: Landing }) {
  const flying = l.mode === 'live';
  return (
    <>
      <button type="button" onClick={() => l.go()} className={`h-12 w-full rounded-xl px-6 text-[15px] font-medium transition-colors ${flying ? 'text-ink ring-1 ring-inset ring-line-strong hover:ring-teal' : 'bg-btn text-btn-ink'}`}>{flying ? 'Back to the start' : l.mode === 'ready' ? 'Start the landing' : 'Fly again'}</button>
      {l.refused && <button type="button" onClick={() => l.go(true)} className="mt-3 text-left text-[14px] text-sand-ink underline decoration-line-strong underline-offset-4 hover:decoration-sand">Switch this check off and try anyway</button>}
    </>
  );
}

export default function LandingDemo() {
  const l = useLanding(), flying = l.mode === 'live', over = l.mode === 'over' || l.mode === 'replay', high = !cleared(l.wind);
  const text: Text = l.refused ? { now: 'It refuses to start', why: `The wind is ${l.wind} m/s and its limit is ${WIND_LIMIT} m/s. Above that it would miss the pad too often.`, tone: 'warn' } : l.text;
  const color = text.tone === 'good' ? 'text-teal' : text.tone === 'warn' ? 'text-sand-ink' : text.tone === 'bad' ? 'text-neg' : 'text-ink';
  return (
    <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)] lg:gap-12">
      <div className="min-w-0">
        <LiveView options={LANDING_STAGE} setup={s => setupLanding(s, l.ready)} label="A rocket stage falls toward a round landing pad and lands on four legs" className="-mx-[18px] h-[440px] sm:mx-0 sm:h-[600px]" edge={false}>
          <HeightLine l={l} />
          <dl className="num pointer-events-none absolute left-[18px] top-[5%] space-y-3 text-ink sm:left-2"><div><dt className="text-[12.5px] text-muted">Height</dt><dd className="text-[22px] font-medium tracking-[-.02em] sm:text-[26px]"><span ref={l.els.height}>3,000 m</span></dd></div><div><dt className="text-[12.5px] text-muted">Falling at</dt><dd className="text-[22px] font-medium tracking-[-.02em] sm:text-[26px]"><span ref={l.els.speed}>205 m/s</span></dd></div></dl>
        </LiveView>
        <div className="mt-4 min-h-[8.1em] sm:min-h-[5.4em]" aria-live="polite"><p className={`text-[20px] font-medium leading-snug tracking-[-.015em] sm:text-[22px] ${color}`}>{text.now}</p><p className="mt-1.5 max-w-[60ch] text-[15px] leading-relaxed text-muted">{text.why}</p></div>
        <div className="mb-4 lg:hidden"><Main l={l} /></div>
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
          <button type="button" aria-pressed={l.slow} onClick={l.toggleSlow} className={`${small} ${l.slow ? 'text-teal ring-teal' : 'text-ink ring-line-strong hover:ring-teal'}`}>Slow motion</button>
          <button type="button" disabled={!over} onClick={l.replay} className={quiet}>Replay from the other side</button>
          <input ref={l.els.time} type="range" min={0} max={30} step={.02} defaultValue={0} disabled={!over} aria-label="Moment of the flight" onChange={e => l.seek(Number(e.target.value))} className={`frontier-range min-w-[140px] flex-1 ${over ? '' : 'invisible max-sm:hidden'}`} />
        </div>
      </div>
      <div>
        <div className="mb-7 hidden lg:block"><Main l={l} /></div>
        <label className="block text-[14px]"><span className="flex justify-between gap-4"><span className="font-medium text-ink">Wind at the pad</span><span className={`num ${high ? 'text-sand-ink' : 'text-muted'}`}>{l.wind} m/s{high ? ', above its limit' : ''}</span></span>
          <input type="range" min={0} max={WIND_MAX} step={1} value={l.wind} disabled={flying} onChange={e => l.turnWind(Number(e.target.value))} className="frontier-range mt-3 w-full disabled:opacity-45" style={{ ['--fill' as string]: `${100 * l.wind / WIND_MAX}%` }} />
          <span className="relative mt-1 block h-5 text-[12.5px] text-faint"><span className="absolute left-0">Calm</span><span className="absolute -translate-x-1/2 text-sand-ink" style={{ left: `${100 * WIND_LIMIT / WIND_MAX}%` }}>Limit</span><span className="absolute right-0">Storm</span></span>
        </label>
        <p className="mt-6 text-[14px] font-medium text-ink">Break something in flight</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" disabled={!flying || l.broken || !!l.result} onClick={l.altimeter} className={quiet}>Fail the altimeter</button>
          <button type="button" disabled={over || l.lit || l.starts > 1} onClick={l.engine} className={quiet}>{l.starts === 0 ? 'Fail the first engine start' : l.starts === 1 ? 'Fail the second start too' : 'The engine will not start'}</button>
        </div>
        <Goals r={l.result} />
      </div>
    </div>
  );
}
