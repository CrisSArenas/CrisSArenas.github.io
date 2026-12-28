import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { GROUPS, INSTRUCTIONS } from './tasks.ts';

/* A list of everything the arm can do. Choosing an entry sends it to the arm at once. */
export function InstructionList({ chosen, disabled = false, onPick }: { chosen: string | null; disabled?: boolean; onPick: (id: string) => void }) {
  const [open, setOpen] = useState(false), [at, setAt] = useState(0), [fit, setFit] = useState({ up: false, room: 296 }), box = useRef<HTMLDivElement>(null), list = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null), id = useId();
  /* the list opens where there is room for it, inside the screen and inside its section */
  const show = () => {
    const b = button.current!.getBoundingClientRect(), end = Math.min(window.innerHeight, box.current!.closest('section')?.getBoundingClientRect().bottom ?? Infinity), below = end - b.bottom - 14, above = b.top - 76, up = below < 250 && above > below;
    setFit({ up, room: Math.max(150, Math.min(296, up ? above : below)) }); setOpen(true);
  };
  const close = (focus = true) => { setOpen(false); if (focus) button.current?.focus({ preventScroll: true }); };
  const pick = (i: number) => { close(); onPick(INSTRUCTIONS[i]!.id); };
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', away);
    list.current?.focus({ preventScroll: true });
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  /* keep the marked entry in sight, without moving the page */
  useEffect(() => {
    const l = list.current, el = l?.querySelector<HTMLElement>(`[data-at="${at}"]`);
    if (!open || !l || !el) return;
    if (el.offsetTop < l.scrollTop + 34) l.scrollTop = el.offsetTop - 34; else if (el.offsetTop + el.offsetHeight > l.scrollTop + l.clientHeight) l.scrollTop = el.offsetTop + el.offsetHeight - l.clientHeight + 6;
  }, [at, open]);
  const keys = (e: KeyboardEvent) => {
    const n = INSTRUCTIONS.length, to = e.key === 'ArrowDown' ? (at + 1) % n : e.key === 'ArrowUp' ? (at + n - 1) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1;
    if (to >= 0) { e.preventDefault(); setAt(to); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(at); }
    else if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (e.key === 'Tab') setOpen(false);
  };
  return (
    <div ref={box} className="relative min-w-0 flex-1">
      <button ref={button} type="button" disabled={disabled} aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => open ? setOpen(false) : show()}
        onKeyDown={e => { if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); show(); } }}
        className="flex h-12 w-full items-center justify-between gap-4 rounded-xl border border-teal/60 bg-teal/[.1] px-4 text-left text-[15px] font-medium text-ink transition-colors enabled:hover:bg-teal/[.17] disabled:border-line-strong disabled:bg-transparent disabled:text-muted">
        <span className="truncate">{chosen ?? 'Choose an instruction'}</span>
        <svg viewBox="0 0 16 16" className={`size-4 shrink-0 text-teal transition-transform ${open ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3.5 6l4.5 4.5L12.5 6" /></svg>
      </button>
      {open && (
        <div ref={list} id={id} role="listbox" aria-label="Instructions for the arm" tabIndex={-1} style={{ maxHeight: fit.room }} aria-activedescendant={`${id}-${at}`} onKeyDown={keys}
          className={`absolute inset-x-0 z-30 overflow-y-auto overscroll-contain rounded-xl border border-line-strong bg-card py-1.5 shadow-[0_24px_60px_-20px_rgba(0,0,0,.55)] outline-none ${fit.up ? 'bottom-[calc(100%+6px)]' : 'top-[calc(100%+6px)]'}`}>
          {GROUPS.map(g => (
            <div key={g} role="group" aria-label={g}>
              <div aria-hidden="true" className={`sticky -top-1.5 z-10 bg-card px-4 pb-1 pt-2.5 text-[12.5px] font-medium ${g === 'Something unsafe' ? 'text-neg' : 'text-teal'}`}>{g}</div>
              {INSTRUCTIONS.map((i, k) => i.group === g && (
                <div key={i.id} id={`${id}-${k}`} data-at={k} role="option" aria-selected={k === at} onPointerMove={() => setAt(k)} onClick={() => pick(k)}
                  className={`mx-1.5 cursor-pointer rounded-lg px-2.5 py-2 text-[14.5px] leading-snug ${k === at ? 'bg-teal/[.14] text-ink' : 'text-muted'}`}>{i.label}</div>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
