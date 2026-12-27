import { useCallback, useEffect, useRef, useState } from 'react';
import { LiveView } from '@/three/LiveView';
import { webgl, type StageApi, type StageOptions } from '@/three/stage';
import type { Handle } from './motion';

export interface Pin { id: string; name: string; sub?: string }
/* where the label sits: on the point itself, to its left, or to its right with a short line */
type Side = 'on' | 'left' | 'right';
const SHIFT: Record<Side, string> = { on: 'translate(-50%,-50%)', left: 'translate(calc(-100% - 10px),-50%)', right: 'translate(0,-50%)' };

/* A live 3D view whose parts carry real buttons, so that they work with a mouse, a finger and a keyboard. */
export function Stage3D<H extends Handle>({ options, setup, label, pins, side, chosen, onChoose, hidden = false, className = '', poster }: {
  options: StageOptions; setup: (s: StageApi) => H; label: string; pins: Pin[]; side: Side; chosen: string | null; onChoose: (id: string | null) => void; hidden?: boolean; className?: string; poster?: string;
}) {
  const refs = useRef(new Map<string, HTMLButtonElement>()), handle = useRef<H | null>(null), [flat, setFlat] = useState(false);
  useEffect(() => { setFlat(!webgl()); }, []);
  const build = useCallback((s: StageApi) => {
    const h = handle.current = setup(s), v = new s.THREE.Vector3(), was = new Map<string, string>();
    s.onTick(() => {
      const w = s.canvas.clientWidth, t = s.canvas.clientHeight;
      const spots = [...refs.current].map(([id, el]) => { const p = h.pin(id); if (p) v.set(...p).project(s.camera); return { id, el, out: !p || Math.abs(v.x) > 1.02 || Math.abs(v.y) > .98, x: v.x, y: v.y }; });
      /* labels on the left stand in one column, and never leave the picture on a narrow screen */
      if (side === 'left') { const x = Math.max(Math.min(...spots.map(p => p.x)), (Math.max(...spots.map(p => p.el.offsetWidth)) + 11) / w * 2 - 1); for (const p of spots) p.x = x; }
      for (const { id, el, out, x, y } of spots) {
        const now = out ? 'off' : `${((x + 1) / 2 * w).toFixed(1)}px,${((1 - y) / 2 * t).toFixed(1)}px`;
        if (was.get(id) === now) continue;
        was.set(id, now);
        el.style.visibility = out ? 'hidden' : 'visible';
        if (!out) el.style.transform = `translate(${now}) ${SHIFT[side]}`;
      }
      return false;
    });
    // the scene is built once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { handle.current?.select(chosen); }, [chosen]);
  const button = (p: Pin) => (
    <button key={p.id} type="button" aria-pressed={p.id === chosen} onClick={() => onChoose(p.id === chosen ? null : p.id)}
      ref={el => { if (el && !flat) refs.current.set(p.id, el); else refs.current.delete(p.id); }}
      className={flat ? `rounded-full px-3.5 py-2 text-[13px] ring-1 ring-inset ${p.id === chosen ? 'text-teal ring-teal' : 'text-ink ring-line-strong'}` : `area-pin area-pin-${side}`} style={flat ? undefined : { visibility: 'hidden' }}>
      <span className="area-pin-text">{p.name}{p.sub && <span className="area-pin-sub">{p.sub}</span>}</span>
    </button>
  );
  if (flat) return <div>{poster && <img src={poster} alt={label} className="mx-auto h-[320px] object-contain" />}<div className="flex flex-wrap gap-2 py-4">{pins.map(button)}</div></div>;
  return (
    <div className={`relative ${className}`}>
      <LiveView options={options} setup={build} label={label} className="size-full" />
      <div className={`pointer-events-none absolute inset-0 overflow-hidden transition-opacity duration-300 ${hidden ? 'opacity-0' : ''}`}>{pins.map(button)}</div>
    </div>
  );
}

/* the line under a visual: what is selected, in words and figures. Its height is fixed so that nothing below it jumps. */
export function Note({ title, text, facts, tone = 'calm' }: { title: string; text: string; facts?: [string, string][]; tone?: 'calm' | 'bad' | 'good' }) {
  return (
    <div aria-live="polite" className="min-h-[7.6rem] sm:min-h-[5.4rem]">
      <p className={`text-[16.5px] font-semibold tracking-[-.015em] ${tone === 'bad' ? 'text-neg' : tone === 'good' ? 'text-teal' : 'text-ink'}`}>{title}</p>
      <p className="mt-1 max-w-[62ch] text-[14.5px] leading-relaxed text-muted">{text}</p>
      {facts && <dl className="mt-3 flex flex-wrap gap-x-7 gap-y-1.5">{facts.map(([k, v]) => <div key={k} className="flex items-baseline gap-2 text-[13.5px]"><dt className="text-faint">{k}</dt><dd className="num font-medium text-ink">{v}</dd></div>)}</dl>}
    </div>
  );
}
export const action = 'inline-flex min-h-[42px] items-center justify-center rounded-full px-5 text-[14px] font-medium transition-[background-color,box-shadow,transform] active:scale-[.97] disabled:pointer-events-none disabled:opacity-45';
export const main = `${action} bg-teal/[.13] text-teal ring-1 ring-inset ring-teal/60 hover:bg-teal/[.2]`;
export const quiet = `${action} text-ink ring-1 ring-inset ring-line-strong hover:ring-teal`;
