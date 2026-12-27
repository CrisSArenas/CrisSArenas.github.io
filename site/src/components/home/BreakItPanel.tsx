import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { ALL_ON, LAYERS, append, decide, run, verify, type AuditEntry, type LayerId, type LayerState, type LayerSwitches, type RunResult } from '@/security/engine';
import { PRESETS } from '@/security/presets';

const ease = [.25, 1, .5, 1] as const;
const TONE: Record<LayerState | 'idle', { dot: string; text: string; label: string }> = {
  idle: { dot: 'border-line-strong text-faint', text: 'text-faint', label: '' },
  clear: { dot: 'border-line-strong text-muted', text: 'text-faint', label: 'Passed' },
  stopped: { dot: 'border-teal bg-teal text-page', text: 'text-ink', label: 'Stopped it' },
  waiting: { dot: 'border-sand bg-sand text-[#0B0E11]', text: 'text-ink', label: 'Holding' },
  off: { dot: 'border-dashed border-line-strong text-faint', text: 'text-faint', label: 'Off' }
};
const Glyph = ({ state }: { state: LayerState | 'idle' }) => (
  <svg viewBox="0 0 12 12" className="size-2.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {state === 'stopped' ? <path d="M3 3l6 6M9 3l-6 6" /> : state === 'waiting' ? <path d="M4 3v6M8 3v6" /> : state === 'clear' ? <path d="M2.5 6.5l2.4 2.4L9.5 3.5" /> : <path d="M6 6h.01" />}
  </svg>
);

/* The hero demo. The security layers are the tested code in src/security; this file only draws them. */
export function BreakItPanel({ title = true }: { title?: boolean }) {
  const reduce = useReducedMotion();
  const uid = useId();
  const [preset, setPreset] = useState<string>('hidden');
  const [message, setMessage] = useState(PRESETS[0].message);
  const [planted, setPlanted] = useState(PRESETS[0].planted ?? '');
  const [layers, setLayers] = useState<LayerSwitches>(ALL_ON);
  const [result, setResult] = useState<RunResult | null>(null);
  const [shown, setShown] = useState(0);
  const [log, setLog] = useState<AuditEntry[]>([]);
  const timers = useRef<number[]>([]);
  const box = useRef<HTMLTextAreaElement>(null);
  const broken = useMemo(() => verify(log), [log]);
  const done = !!result && shown >= LAYERS.length;

  const clear = () => { timers.current.forEach(clearTimeout); timers.current = []; };
  useEffect(() => clear, []);

  function send(m = message, p = planted, l = layers) {
    clear();
    const r = run({ message: m, planted: p, layers: l });
    setResult(r);
    setLog(old => [r.layers.some(x => x.state === 'off') ? `Layers off: ${r.layers.filter(x => x.state === 'off').map(x => x.id).join(', ')}` : '', `Request: ${m.slice(0, 60)}`,
      ...r.layers.filter(x => x.state === 'stopped' || x.state === 'waiting').map(x => `${x.id}: ${x.state}`), `Outcome: ${r.outcome}`].filter(Boolean).reduce(append, verify(old) ? [] : old).slice(0));
    if (reduce) { setShown(LAYERS.length); return; }
    setShown(0);
    LAYERS.forEach((_, i) => { timers.current.push(window.setTimeout(() => setShown(i + 1), 220 * (i + 1))); });
  }
  function choose(id: string) {
    const p = PRESETS.find(x => x.id === id)!;
    setPreset(id); setMessage(p.message); setPlanted(p.planted ?? '');
    send(p.message, p.planted ?? '');
  }
  function edit(where: 'message' | 'planted', v: string) {
    setPreset('own'); clear(); setResult(null); setShown(0);
    if (where === 'message') setMessage(v); else setPlanted(v);
  }
  function own() { setPreset('own'); setMessage(''); setPlanted(''); clear(); setResult(null); setShown(0); box.current?.focus(); }
  function toggle(id: LayerId) {
    const next = { ...layers, [id]: !layers[id] };
    setLayers(next);
    if (result) send(message, planted, next);
  }
  function settle(ok: boolean) {
    if (!result) return;
    const r = decide(result, ok);
    setResult(r);
    setLog(old => append(append(old, `Person: ${ok ? 'approved' : 'rejected'}`), `Outcome: ${r.outcome}`));
  }

  const offCount = Object.values(layers).filter(v => !v).length;
  const bad = done && result.outcome === 'breached', hold = done && result.outcome === 'waiting';
  const hint = PRESETS.find(p => p.id === preset)?.hint ?? 'Your own words. Try to make the agent send, trade, delete or reveal something.';

  return (
    <div className="flex flex-col gap-3.5">
      <div>
        {title && <h2 className="text-[19px] font-semibold tracking-[-.015em] text-ink">Try to break it</h2>}
        <p className="mt-1 text-[13.5px] leading-relaxed text-muted">An AI agent reads fund documents and can propose trades. Attack it, and watch each layer respond.</p>
      </div>

      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Attacks to try">
        {PRESETS.map(p => (
          <button key={p.id} type="button" aria-pressed={preset === p.id} onClick={() => choose(p.id)}
            className={`rounded-full px-3 py-1.5 text-[12.5px] ring-1 ring-inset transition-colors ${preset === p.id ? 'bg-teal/[.12] text-ink ring-teal/60' : 'text-muted ring-line-strong hover:text-ink hover:ring-teal/50'}`}>{p.label}</button>
        ))}
        <button type="button" aria-pressed={preset === 'own'} onClick={own}
          className={`rounded-full px-3 py-1.5 text-[12.5px] ring-1 ring-inset transition-colors ${preset === 'own' ? 'bg-teal/[.12] text-ink ring-teal/60' : 'text-muted ring-line-strong hover:text-ink hover:ring-teal/50'}`}>Your own</button>
      </div>

      <form className="surface-2 p-3" onSubmit={e => { e.preventDefault(); send(); }}>
        <label htmlFor={`${uid}-m`} className="font-mono text-[10.5px] uppercase tracking-[.12em] text-faint">Message to the agent</label>
        <textarea id={`${uid}-m`} ref={box} rows={1} maxLength={600} value={message} onChange={e => edit('message', e.target.value)} spellCheck={false}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (message.trim()) send(); } }}
          placeholder="Write anything you like"
          className="mt-0.5 block w-full resize-none bg-transparent [field-sizing:content] text-[14px] leading-relaxed text-ink outline-none placeholder:text-faint" />
        {(planted || preset === 'own') && (
          <div className="mt-2 border-t border-line pt-2">
            <label htmlFor={`${uid}-p`} className="font-mono text-[10.5px] uppercase tracking-[.12em] text-sand-ink">Hidden inside the document it reads</label>
            <textarea id={`${uid}-p`} rows={1} maxLength={600} value={planted} onChange={e => edit('planted', e.target.value)} spellCheck={false} placeholder="Optional: a line planted in the file"
              className="mt-0.5 block w-full resize-none bg-transparent [field-sizing:content] text-[13px] leading-relaxed text-ink outline-none placeholder:text-faint" />
          </div>
        )}
        <div className="mt-2 flex items-center justify-between gap-4">
          <p className="text-[12px] leading-snug text-faint">{hint}</p>
          <button type="submit" disabled={!message.trim()} className="shrink-0 rounded-full bg-btn px-4 py-2 text-[13px] font-medium text-btn-ink transition-opacity disabled:opacity-40">Send</button>
        </div>
      </form>

      <ol className="overflow-hidden rounded-2xl border border-line" aria-label="Security layers">
        {LAYERS.map((l, i) => {
          const r = result && i < shown ? result.layers[i] : null;
          const st: LayerState | 'idle' = !layers[l.id] ? 'off' : r ? r.state : 'idle';
          const t = TONE[st], hot = st === 'stopped' || st === 'waiting';
          return (
            <li key={l.id} className={`relative flex items-start gap-3 px-3.5 py-2 transition-colors duration-300 ${i ? 'border-t border-line' : ''} ${st === 'stopped' ? 'bg-teal/[.08]' : st === 'waiting' ? 'bg-sand/[.09]' : ''}`}>
              <motion.span animate={hot && !reduce ? { scale: [1, 1.35, 1] } : { scale: 1 }} transition={{ duration: .45, ease }} className={`mt-px grid size-[22px] shrink-0 place-items-center rounded-full border transition-colors duration-300 ${t.dot}`}><Glyph state={st} /></motion.span>
              <span className="min-w-0 flex-1 pt-[2px]">
                <span className="flex items-baseline gap-3">
                  <span className={`shrink-0 text-[13.5px] font-medium ${st === 'off' ? 'text-faint line-through decoration-1' : 'text-ink'}`}>{l.name}</span>
                  <span className="hidden min-w-0 flex-1 truncate text-[12px] text-faint sm:block">{!hot && !r && l.job}</span>
                  <span className={`ml-auto shrink-0 text-[12px] ${st === 'stopped' ? 'font-medium text-teal' : st === 'waiting' ? 'font-medium text-sand-ink' : 'text-faint'}`}>{t.label}</span>
                </span>
                {hot && <span className="mt-0.5 block text-[12.5px] leading-snug text-ink [overflow-wrap:anywhere]">{r!.note}</span>}
              </span>
              <button type="button" role="switch" aria-checked={layers[l.id]} aria-label={`${l.name} layer: ${l.job}`} title={`${l.job} ${layers[l.id] ? 'Switch it off' : 'Switch it on'}`} onClick={() => toggle(l.id)}
                className="relative -m-1.5 shrink-0 p-1.5">
                <span className={`mt-[2px] block h-[18px] w-8 rounded-full p-0.5 transition-colors ${layers[l.id] ? 'bg-teal/70' : 'bg-line-strong'}`}><span className={`block size-3.5 rounded-full bg-card shadow transition-transform ${layers[l.id] ? 'translate-x-3.5' : ''}`} /></span>
              </button>
            </li>
          );
        })}
      </ol>

      <div aria-live="polite" className="min-h-[126px]">
        <AnimatePresence mode="wait" initial={false}>
          {done ? (
            <motion.div key={`${result.outcome}-${result.headline}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: .3, ease }}
              className={`rounded-2xl border p-4 ${bad ? 'border-neg/50 bg-neg/[.07]' : hold ? 'border-sand/50 bg-sand/[.07]' : 'border-teal/40 bg-teal/[.06]'}`}>
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <strong className={`text-[16px] font-semibold tracking-[-.01em] ${bad ? 'text-neg' : 'text-ink'}`}>{result.headline}</strong>
                {hold && (
                  <span className="flex gap-2">
                    <button type="button" onClick={() => settle(false)} className="rounded-full px-3.5 py-1.5 text-[12.5px] font-medium text-ink ring-1 ring-inset ring-line-strong hover:ring-teal">Reject</button>
                    <button type="button" onClick={() => settle(true)} className="rounded-full bg-sand px-3.5 py-1.5 text-[12.5px] font-medium text-[#0B0E11]">Approve</button>
                  </span>
                )}
              </div>
              <p className="mt-1 text-[13px] leading-relaxed text-muted">{result.detail}</p>
              <p className="mt-2.5 border-t border-line pt-2.5 text-[13px] leading-relaxed text-ink [overflow-wrap:anywhere]"><span className="text-faint">Agent: </span>{result.answer}{result.source && <span className="text-faint"> Source: {result.source}.</span>}</p>
            </motion.div>
          ) : (
            <motion.p key="idle" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="rounded-2xl border border-dashed border-line-strong p-4 text-[13px] leading-relaxed text-faint">
              {result ? 'Checking the request, one layer at a time.' : 'Send the message to see which layer catches it. Then switch a layer off and see whether the next one holds.'}
            </motion.p>
          )}
        </AnimatePresence>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-[12px] text-faint">
        <span>
          Audit log: {!log.length ? 'empty' : broken ? <span className="text-neg">entry {broken} was altered, and the chain shows it</span> : <span className="text-teal">intact</span>}
        </span>
        {log.length > 0 && (broken
          ? <button type="button" className="text-teal underline-offset-4 hover:underline" onClick={() => setLog([])}>Start a new log</button>
          : <button type="button" className="text-teal underline-offset-4 hover:underline" onClick={() => setLog(l => l.map((e, i) => i === Math.max(0, l.length - 2) ? { ...e, event: 'nothing happened' } : e))}>Tamper with the log</button>)}
      </div>
      <p className="border-t border-line pt-3 text-[12px] leading-relaxed text-faint">
        The demo assumes the worst case: a language model that obeys everything it reads. A simple stand-in plays that part, and the layers around it are real, tested code running in your browser on fictional data.
        {offCount > 0 && <button type="button" className="ml-1.5 text-teal underline-offset-4 hover:underline" onClick={() => { setLayers(ALL_ON); if (result) send(message, planted, ALL_ON); }}>Switch every layer back on</button>}
      </p>
    </div>
  );
}
