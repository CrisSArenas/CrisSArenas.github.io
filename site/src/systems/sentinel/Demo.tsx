import { useEffect, useMemo, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import { CASES, TRICKS, computer, metadata, scan, type Case, type Program, type Trick } from './sim.ts';
import EXPLAINED from './explained.json';

const quiet = 'h-9 rounded-full px-4 text-[13.5px] ring-1 ring-inset transition-colors';
const starts = (p: Program) => (p.starts ? p.starts[0]!.toUpperCase() + p.starts.slice(1) : 'No');
const LEVEL = { high: 'Act now', medium: 'Look at this', low: 'Worth a look' };

export default function Demo() {
  const reduce = useReducedMotion(), [which, setWhich] = useState<Case>('thief'), [tricks, setTricks] = useState<Trick[]>([]), [at, setAt] = useState(-1), [seen, setSeen] = useState(false), [away, setAway] = useState(false), timer = useRef(0);
  const list = useMemo(() => computer(which, tricks), [which, tricks]), found = useMemo(() => scan(list), [list]), done = at >= list.length, inc = done ? found[0] : undefined;
  const run = () => { window.clearInterval(timer.current); setAway(false); if (reduce) { setAt(list.length); return; } setAt(0); let k = 0; timer.current = window.setInterval(() => { setAt(++k); if (k >= list.length) window.clearInterval(timer.current); }, 150); };
  useEffect(() => { run(); return () => window.clearInterval(timer.current); }, [list]); // eslint-disable-line react-hooks/exhaustive-deps
  const said = (EXPLAINED.cases as Record<string, { likely: string; innocent: string; next: string[] } | undefined>)[which];
  return (
    <div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Choose a computer">{CASES.map(c => <button key={c.id} type="button" aria-pressed={which === c.id} onClick={() => { setWhich(c.id); setTricks([]); setSeen(false); }} className={`${quiet} ${which === c.id ? 'text-teal ring-teal' : 'text-muted ring-line-strong hover:text-ink'}`}>{c.name}</button>)}</div>
      <div className="mt-8 grid items-start gap-x-14 gap-y-12 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <div className="flex items-baseline justify-between gap-4"><h2 className="text-[17px] font-semibold text-ink">Programs on this computer</h2><button type="button" onClick={run} className="text-[14px] text-teal underline-offset-4 hover:underline">Scan again</button></div>
          <ul className="mt-3 border-b border-line">
            {list.map((p, i) => {
              const hit = at > i && found.some(f => f.program.id === p.id), gone = away && p.id === 'bad';
              return (
                <li key={p.id} className={`relative border-t border-line py-2.5 transition-opacity duration-300 ${gone ? 'opacity-40' : at > i || at < 0 ? '' : 'opacity-55'}`}>
                  {at === i && <span aria-hidden="true" className="absolute inset-x-0 -top-px h-px bg-teal" />}
                  <span className="flex items-baseline justify-between gap-4"><span className={`text-[15px] font-medium ${hit ? 'text-sand-ink' : 'text-ink'} ${gone ? 'line-through' : ''}`}>{p.name}</span><span className={`text-right text-[13.5px] ${hit ? 'text-sand-ink' : at > i ? 'text-teal' : 'text-faint'}`}>{gone ? 'Locked away' : hit ? 'Suspicious' : at > i ? 'Fine' : ''}</span></span>
                  <span className="mt-0.5 block truncate text-[13px] text-faint">{p.folder}</span>
                  <span className="mt-0.5 block text-[13px] text-muted">{p.signer ? `Signed by ${p.signer}` : 'Not signed'}{p.uses.length > 0 && ` · uses ${p.uses.join(', ')}`}{p.starts && ` · starts: ${starts(p).toLowerCase()}`}</span>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="min-w-0 max-lg:order-first max-lg:min-h-[240px]" aria-live="polite">
          {!done ? <p className="text-[17px] text-muted">Checking every program…</p> : !inc ? <><h2 className="text-[1.7rem] font-semibold tracking-[-.025em] text-ink">Nothing suspicious</h2><p className="mt-3 max-w-[46ch] text-[16px] leading-relaxed text-muted">Every program is signed or known, shows itself, and sits where it belongs. The unsigned notes program is old, visible and quiet, so it raises no alarm.</p></> : (
            <>
              <p className="text-[15px] font-medium text-sand-ink">{LEVEL[inc.level]}: {inc.score} of 100</p>
              <h2 className="mt-2 text-[1.9rem] font-semibold leading-tight tracking-[-.025em] text-ink">{inc.kind}</h2>
              <ul className="mt-6 border-b border-line">{inc.findings.map(f => <li key={f.rule} className="flex gap-5 border-t border-line py-3"><span className="min-w-0 flex-1"><span className="block text-[15px] font-medium text-ink">{f.rule}</span><span className="mt-0.5 block text-[14px] leading-relaxed text-muted">{f.why}</span></span><span className="num text-[15px] text-sand-ink">+{f.points}</span></li>)}</ul>
              {tricks.length === 0 && said && <div className="mt-6"><h3 className="text-[15px] font-medium text-ink">In plain words</h3><p className="mt-1.5 text-[15px] leading-relaxed text-muted">{said.likely}</p><p className="mt-2 text-[15px] leading-relaxed text-muted"><span className="text-ink">If it is innocent: </span>{said.innocent}</p><ol className="mt-4 border-b border-line">{said.next.map((x, i) => <li key={x} className="flex gap-3 border-t border-line py-2 text-[15px] leading-relaxed text-ink"><span className="num text-teal">{i + 1}</span>{x}</li>)}</ol></div>}
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button type="button" onClick={() => setAway(!away)} className={away ? `${quiet} h-11 text-ink ring-line-strong` : 'h-11 rounded-full bg-sand px-6 text-[15px] font-medium text-[#14181c] transition-opacity hover:opacity-90'}>{away ? 'Bring it back' : 'Lock it away'}</button>
                <button type="button" aria-expanded={seen} onClick={() => setSeen(!seen)} className={`${quiet} h-11 text-ink ring-line-strong hover:ring-teal`}>{seen ? 'Hide this' : 'What does the AI get to see?'}</button>
              </div>
              <p className="mt-3 text-[14px] text-faint">{away ? 'Encrypted and switched off. Nothing was deleted, so a mistake can be undone.' : 'Nothing happens until you decide.'}</p>
              {seen && <dl className="mt-5 border-b border-line">{Object.entries(metadata(inc)).map(([k, v]) => <div key={k} className="grid grid-cols-[minmax(0,.8fr)_minmax(0,1.6fr)] gap-4 border-t border-line py-2 text-[13.5px]"><dt className="text-faint">{k}</dt><dd className="min-w-0 break-words text-ink">{v.split(/(\[[^\]]+\])/).map((s, i) => (s.startsWith('[') ? <span key={i} className="text-teal">{s}</span> : s))}</dd></div>)}</dl>}
            </>
          )}
        </div>
      </div>

      {which !== 'clean' && (
        <fieldset className="mt-14 border-t border-line pt-8">
          <legend className="float-left mb-1 w-full text-[1.35rem] font-semibold tracking-[-.02em] text-ink">Now try to hide it</legend>
          <p className="clear-both text-[15px] text-muted">Use the tricks real attackers use, and scan again.</p>
          <div className="mt-5 grid gap-x-10 border-b border-line sm:grid-cols-2">
            {TRICKS.map(t => { const on = tricks.includes(t.id); return <label key={t.id} className="flex cursor-pointer items-center justify-between gap-5 border-t border-line py-3.5"><span><span className="block text-[15px] font-medium text-ink">{t.name}</span><span className="block text-[13.5px] text-muted">{t.does}</span></span><input type="checkbox" role="switch" checked={on} onChange={() => setTricks(on ? tricks.filter(x => x !== t.id) : [...tricks, t.id])} className="switch" /></label>; })}
          </div>
          {done && tricks.length > 0 && <p className="mt-5 text-[16px] text-ink" aria-live="polite">{inc ? `Still found, with ${inc.score} of 100 points. It can change its name, but it cannot stop doing what it is there to do.` : 'Not found.'}</p>}
        </fieldset>
      )}
    </div>
  );
}
