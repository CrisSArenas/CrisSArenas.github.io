import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { BENCH, META, SAMPLES, TRUSTED, best, infer, toDigits } from '@/edge/engine';

const G = 64; /* the drawing is kept on a 64 x 64 grid of ink or no ink */
const kb = (b: number) => `${(b / 1024).toFixed(1)} KB`;

function DigitPad({ onInk, clearKey }: { onInk: (ink: Uint8Array) => void; clearKey: number }) {
  const ref = useRef<HTMLCanvasElement>(null), ink = useRef(new Uint8Array(G * G)), last = useRef<[number, number] | null>(null);
  const paint = () => {
    const c = ref.current; if (!c) return;
    const x = c.getContext('2d')!, k = c.width / G;
    x.clearRect(0, 0, c.width, c.height); x.fillStyle = getComputedStyle(c).color;
    for (let i = 0; i < G * G; i++) if (ink.current[i]) x.fillRect((i % G) * k, Math.floor(i / G) * k, k + .6, k + .6);
  };
  useEffect(() => { ink.current.fill(0); paint(); }, [clearKey]);
  const at = (e: PointerEvent): [number, number] => { const r = ref.current!.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * G, (e.clientY - r.top) / r.height * G]; };
  const dab = (a: [number, number], b: [number, number]) => {
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 2)), R = 3.1;
    for (let i = 0; i <= n; i++) {
      const cx = a[0] + (b[0] - a[0]) * i / n, cy = a[1] + (b[1] - a[1]) * i / n;
      for (let y = Math.max(0, Math.floor(cy - R)); y <= Math.min(G - 1, cy + R); y++) for (let x = Math.max(0, Math.floor(cx - R)); x <= Math.min(G - 1, cx + R); x++)
        if (Math.hypot(x + .5 - cx, y + .5 - cy) <= R) ink.current[y * G + x] = 1;
    }
  };
  return (
    <canvas ref={ref} width={320} height={320} role="img" aria-label="Drawing pad. Draw a digit from 0 to 9, or choose one of the examples below it."
      className="aspect-square w-full max-w-[320px] cursor-crosshair touch-none rounded-2xl border border-line-strong bg-panel text-ink"
      onPointerDown={e => { ref.current!.setPointerCapture(e.pointerId); last.current = at(e); dab(last.current, last.current); paint(); onInk(ink.current); }}
      onPointerMove={e => { if (!last.current) return; const p = at(e); dab(last.current, p); last.current = p; paint(); onInk(ink.current); }}
      onPointerUp={() => { last.current = null; }} onPointerCancel={() => { last.current = null; }} />
  );
}

/* Draw a digit; the 8-bit network runs in the browser. Beside it, the measured cost of 8-bit against 32-bit. */
export function EdgeBench() {
  if (!TRUSTED) return <p className="surface p-8 text-[15px] text-ink">The model file does not match its recorded fingerprint, so it was not used.</p>;
  return <Bench />;
}

function Bench() {
  const reduce = useReducedMotion();
  const [img, setImg] = useState<number[]>(SAMPLES[3].x), [truth, setTruth] = useState<number | null>(SAMPLES[3].y), [key, setKey] = useState(0), [us, setUs] = useState<number | null>(null);
  const { scores } = useMemo(() => infer(img), [img]);
  const empty = img.every(v => !v), top = best(scores), lo = Math.min(...scores), hi = Math.max(...scores);

  useEffect(() => {
    /* time it on the visitor's own device: the median of short batches, after a warm-up */
    const t = window.setTimeout(() => {
      const x = SAMPLES[0].x; for (let i = 0; i < 300; i++) infer(x);
      const runs = Array.from({ length: 15 }, () => { const s = performance.now(); for (let i = 0; i < 40; i++) infer(x); return (performance.now() - s) / 40 * 1000; }).sort((a, b) => a - b);
      setUs(runs[7]);
    }, 900);
    return () => window.clearTimeout(t);
  }, []);

  const rows: [string, string, string][] = [
    ['Accuracy on unseen images', `${(META.floatAcc * 100).toFixed(1)}%`, `${(META.int8Acc * 100).toFixed(1)}%`],
    ['Size of the network', kb(META.floatBytes), kb(META.int8Bytes)],
    ['Time for one image, laptop', `${BENCH.floatUs} µs`, `${BENCH.int8Us} µs`],
    ['Needs floating-point hardware', 'Yes', 'No']
  ];
  return (
    <div className="grid overflow-hidden rounded-[20px] border border-line bg-card lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
      <div className="p-5 sm:p-8">
        <h2 className="text-[19px] font-semibold tracking-[-.015em] text-ink">Draw a digit</h2>
        <p className="mt-1.5 max-w-[52ch] text-[13.5px] leading-relaxed text-muted">The network runs in this page as you draw, using whole numbers only, the way it would on a microcontroller. Nothing you draw is sent anywhere.</p>
        <div className="mt-5 grid gap-6 sm:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
          <div>
            <DigitPad clearKey={key} onInk={ink => { const d = toDigits(ink, G); if (d) { setImg(d); setTruth(null); } }} />
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <button type="button" onClick={() => { setKey(k => k + 1); setImg(new Array(64).fill(0)); setTruth(null); }} className="rounded-full px-3 py-1.5 text-[12.5px] text-ink ring-1 ring-inset ring-line-strong hover:ring-teal">Clear</button>
              {SAMPLES.slice(0, 10).map((s, i) => <button key={i} type="button" aria-label={`Example of a ${s.y}`} onClick={() => { setKey(k => k + 1); setImg(s.x); setTruth(s.y); }} className="num size-8 rounded-full text-[12.5px] text-muted ring-1 ring-inset ring-line hover:text-ink hover:ring-teal/60">{s.y}</button>)}
            </div>
          </div>
          <div className="grid content-start gap-5">
            <div className="flex items-end gap-5">
              <div>
                <span className="text-[12px] text-faint">What it sees</span>
                <div className="mt-1.5 grid size-24 grid-cols-8 overflow-hidden rounded-lg border border-line" aria-hidden="true">{img.map((v, i) => <span key={i} style={{ background: `color-mix(in srgb, var(--c-text) ${v / 16 * 92}%, var(--c-panel))` }} />)}</div>
              </div>
              <div aria-live="polite">
                <span className="text-[12px] text-faint">Answer</span>
                <div className="num text-[64px] font-semibold leading-none tracking-tight text-ink">{empty ? '–' : top}</div>
              </div>
            </div>
            <ul className="grid gap-1" aria-label="Score for each digit">
              {scores.map((s, d) => (
                <li key={d} className="grid grid-cols-[1rem_minmax(0,1fr)] items-center gap-2">
                  <span className={`num font-mono text-[11.5px] ${d === top && !empty ? 'text-ink' : 'text-faint'}`}>{d}</span>
                  <span className="h-2.5 rounded-sm bg-panel"><motion.span className={`block h-full rounded-sm ${d === top ? 'bg-teal' : 'bg-line-strong'}`} initial={false} animate={{ width: empty ? '0%' : `${Math.max(2, (s - lo) / (hi - lo || 1) * 100)}%` }} transition={{ duration: reduce ? 0 : .25 }} /></span>
                </li>
              ))}
            </ul>
            <p className="text-[12.5px] leading-relaxed text-faint">{us === null ? 'Timing your device.' : `One image takes about ${us < 100 ? Math.round(us) : Math.round(us / 10) * 10} µs on your device.`}{truth !== null && truth !== top ? ` The correct answer is ${truth}.` : ''}</p>
          </div>
        </div>
      </div>

      <div className="border-t border-line bg-tint p-5 sm:p-8 lg:border-l lg:border-t-0">
        <h2 className="text-[19px] font-semibold tracking-[-.015em] text-ink">What 8 bits cost, measured</h2>
        <table className="num mt-5 w-full border-collapse text-left text-[14px]">
          <thead><tr className="border-b border-line-strong text-[12.5px] text-faint"><th className="py-2.5 pr-3 font-normal"><span className="sr-only">Measure</span></th><th className="py-2.5 pr-3 text-right font-normal">32-bit</th><th className="py-2.5 text-right font-normal text-teal">8-bit</th></tr></thead>
          <tbody>{rows.map(([a, b, c]) => <tr key={a} className="border-b border-line"><th scope="row" className="py-3.5 pr-3 font-normal leading-snug text-muted">{a}</th><td className="py-3.5 pr-3 text-right text-ink">{b}</td><td className="py-3.5 text-right font-medium text-ink">{c}</td></tr>)}</tbody>
        </table>
        <p className="mt-5 text-[14px] leading-relaxed text-ink">The surprise is the third row. On a laptop the 8-bit version is slower, because a PC is built for floating point. What it gains is a network a quarter of the size, which runs on a chip with no floating-point unit at all.</p>
        <p className="mt-4 text-[12.5px] leading-relaxed text-faint">Timing: plain C, {BENCH.cpu}, {BENCH.compiler}, median. {META.test} test images that the network never saw. The C, Python and browser versions give identical outputs on every one of them.</p>
      </div>
    </div>
  );
}
