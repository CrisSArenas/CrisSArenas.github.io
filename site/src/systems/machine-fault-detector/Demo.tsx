import { useEffect, useMemo, useRef, useState } from 'react';
import { LiveView } from '@/three/LiveView';
import { Slider } from '@/components/agents/Slider';
import { useWidth } from '@/components/home/useSize';
import SOURCE from '../../../../firmware/fault-detector/detector.gen.c?raw';
import { Detector, WINDOW, type Verdict } from './detector.ts';
import { KNOCKS, RATE, vibration, type Fault } from './signal.ts';
import { MOTOR_STAGE, SLOWER, setupMotor, type MotorView } from './view.ts';

const PICK: { id: Fault; name: string }[] = [{ id: 'healthy', name: 'Healthy' }, { id: 'outer', name: 'Damage the outer ring' }, { id: 'inner', name: 'Damage the inner ring' }, { id: 'imbalance', name: 'Put it out of balance' }];
const SAYS: Record<Fault, string> = { healthy: 'This motor is healthy.', outer: 'The outer ring of the bearing is damaged.', inner: 'The inner ring of the bearing is damaged.', imbalance: 'The shaft is out of balance.' };
const DO: Record<Fault, string> = { healthy: 'Nothing to do.', outer: 'Order a bearing, and replace it at the next planned stop.', inner: 'Order a bearing, and replace it at the next planned stop.', imbalance: 'Clean the fan, and balance the rotor.' };

/* how often something knocks for each turn of the shaft: the picture the network judges */
function Rhythm({ v }: { v: Verdict | null }) {
  const [ref, W] = useWidth<HTMLDivElement>(700), H = 190, B = 34, bar = (W - 8) / 48, x = (order: number) => 4 + (order / .25 - .5) * bar, h = (q: number) => Math.max(2, (q + 100) / 200 * (H - B - 26));
  const marks = [[KNOCKS.outer, 'outer ring'], [KNOCKS.inner, 'inner ring']] as const, near = (o: number) => marks.find(([k]) => [1, 2].some(m => Math.abs(o - k * m) < .13));
  return (
    <div ref={ref}><svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Strength of each rhythm, from one quarter knock to twelve knocks for each turn of the shaft" className="block">
      {(v?.rhythm ?? Array<number>(48).fill(-90)).map((q, i) => { const o = (i + 1) * .25, y = h(q); return <rect key={i} x={4 + i * bar + .5} y={H - B - y} width={Math.max(1.5, bar - 1.5)} height={y} fill={near(o) ? 'var(--c-gold)' : 'var(--c-green)'} opacity={near(o) ? 1 : .55} />; })}
      {marks.map(([k, n]) => <text key={n} x={x(k)} y={n === 'outer ring' ? 13 : 28} textAnchor="middle" className="fill-sand-ink text-[12.5px]">{n}</text>)}
      <line x1="0" x2={W} y1={H - B} y2={H - B} className="stroke-graphite" />{[1, 3, 5, 7, 9, 11].map(o => <text key={o} x={x(o)} y={H - 14} textAnchor="middle" className="num fill-faint text-[12px]">{o}</text>)}
      <text x={W - 2} y={H - 1} textAnchor="end" className="fill-faint text-[12px]">knocks for each turn of the shaft</text>
    </svg></div>
  );
}

export default function Demo() {
  const [fault, setFault] = useState<Fault>('outer'), [damage, setDamage] = useState(60), [speed, setSpeed] = useState(25), [noise, setNoise] = useState(20), [v, setV] = useState<Verdict | null>(null), [sound, setSound] = useState(false), [ms, setMs] = useState(0);
  const view = useRef<MotorView | null>(null), box = useRef<HTMLDivElement>(null), audio = useRef<{ c: AudioContext; at: number; g: GainNode } | null>(null), det = useMemo(() => new Detector(SOURCE), []);
  const source = useMemo(() => { const s = vibration({ fault, damage: fault === 'healthy' ? 0 : damage / 100, speed, noise: noise / 100, seed: 17 }); s(600); return s; }, [fault, damage, speed, noise]);
  useEffect(() => { view.current?.set(fault, damage / 100, speed); }, [fault, damage, speed]);
  useEffect(() => {
    let id = 0, shown = false, dead = false, votes: Verdict[] = [];
    const listen = () => {
      if (dead) return;
      if (shown && !document.hidden) {
        const x = source(WINDOW), t = performance.now(), said = det.hear(x, speed); setMs(Math.round(performance.now() - t));
        /* the verdict on the page is the one most of the last three quarters of a second agree on */
        votes = [...votes.slice(-2), said]; const best = votes.reduce((a, b) => (votes.filter(q => q.fault === b.fault).length > votes.filter(q => q.fault === a.fault).length ? b : a), said); setV({ ...best, rhythm: said.rhythm });
        const a = audio.current; if (a) { const b = a.c.createBuffer(1, WINDOW, RATE), d = b.getChannelData(0); for (let i = 0; i < WINDOW; i++) d[i] = x[i]! / 9000; const n = a.c.createBufferSource(); n.buffer = b; n.connect(a.g); a.at = Math.max(a.at, a.c.currentTime + .03); n.start(a.at); a.at += WINDOW / RATE; }
      }
      id = window.setTimeout(listen, audio.current ? Math.max(40, WINDOW / RATE * 1000 - 70) : 520);
    };
    const io = new IntersectionObserver(es => { shown = es.at(-1)!.isIntersecting; }, { rootMargin: '60px' }); io.observe(box.current!); id = window.setTimeout(listen, 60);
    return () => { dead = true; window.clearTimeout(id); io.disconnect(); };
  }, [source, det, speed, sound]);
  useEffect(() => { if (!sound) return; const c = new AudioContext(), g = c.createGain(); g.gain.value = .5; g.connect(c.destination); audio.current = { c, at: 0, g }; return () => { audio.current = null; void c.close(); }; }, [sound]);
  const right = v?.fault === fault;
  return (
    <div ref={box}>
      <div className="grid items-center gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="min-w-0"><LiveView options={MOTOR_STAGE} setup={s => setupMotor(s, m => { view.current = m; m.set(fault, damage / 100, speed); })} poster="/assets/images/machines/motor.webp" label="An electric motor with its front bearing cut open" className="h-[340px] sm:h-[500px]" /><p className="text-center text-[13.5px] text-faint">Shown {SLOWER} times slower than it turns. Drag to look around.</p></div>
        <div className="min-w-0">
          <p className="text-[15px] text-muted">It hears</p>
          <p className={`mt-1 min-h-[2.4em] text-[clamp(1.6rem,2.6vw,2.1rem)] font-semibold leading-[1.18] tracking-[-.025em] ${v && v.fault !== 'healthy' ? 'text-sand-ink' : 'text-teal'}`} aria-live="polite">{v ? SAYS[v.fault] : 'Listening…'}</p>
          <p className="mt-2 min-h-[3em] text-[15px] leading-relaxed text-muted">{v && `${v.sure > .95 ? 'It is sure.' : v.sure > .75 ? 'It is fairly sure.' : 'It is not sure.'} ${v.sure > .75 ? DO[v.fault] : 'It would listen longer before it raises an alarm.'}`}{v && !right && fault !== 'healthy' && <span className="text-ink"> It is wrong here: {damage < 25 ? 'the damage is still too small to hear.' : 'the noise around it hides the pattern.'}</span>}</p>
          <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="Condition of the motor">{PICK.map(p => <button key={p.id} type="button" aria-pressed={fault === p.id} onClick={() => setFault(p.id)} className={`h-9 rounded-full px-4 text-[13.5px] ring-1 ring-inset transition-colors ${fault === p.id ? 'text-teal ring-teal' : 'text-muted ring-line-strong hover:text-ink'}`}>{p.name}</button>)}</div>
          <div className={`mt-7 space-y-6 ${fault === 'healthy' ? '[&>label:first-child]:opacity-35' : ''}`}><Slider label="Damage" value={damage} min={5} max={100} step={5} show={fault === 'healthy' ? 'None' : damage < 25 ? 'Barely there' : damage < 60 ? 'Small' : 'Clear'} onChange={setDamage} /><Slider label="Noise of other machines" value={noise} min={0} max={100} step={5} show={noise < 15 ? 'Quiet' : noise < 60 ? 'A workshop' : 'A loud factory'} onChange={setNoise} /><Slider label="Speed" value={speed} min={18} max={32} step={1} show={`${speed * 60} turns a minute`} onChange={setSpeed} /></div>
          <button type="button" aria-pressed={sound} onClick={() => setSound(!sound)} className="mt-7 h-11 rounded-xl bg-btn px-6 text-[15px] font-medium text-btn-ink">{sound ? 'Stop the sound' : 'Listen to it yourself'}</button>
        </div>
      </div>
      <div className="mt-12 border-t border-line pt-8"><h2 className="text-[1.35rem] font-semibold tracking-[-.02em] text-ink">What it sees in the sound</h2><p className="mb-5 mt-1.5 max-w-[70ch] text-[15px] leading-relaxed text-muted">Each bar is a rhythm. A damaged ring knocks in a rhythm that follows from the shape of the bearing, at the places marked here. The network compares the whole picture.{ms > 0 && ` One decision takes ${ms} ms in this browser.`}</p><Rhythm v={v} /></div>
    </div>
  );
}
