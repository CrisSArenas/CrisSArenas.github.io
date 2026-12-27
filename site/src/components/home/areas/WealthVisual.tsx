import { useRef, useState } from 'react';
import { AFTER, BLOCKS, QUICK, TOTAL } from './wealth';
import { WEALTH_STAGE, setupWealth, type WealthHandle } from './wealth-view';
import { Note, Stage3D, main } from './Stage3D';

const m = (v: number) => `$${Math.round(v)}m`, pct = (v: number) => `${Math.round(v * 100)}%`;
export default function WealthVisual() {
  const [id, setId] = useState<string | null>(null), [crisis, setCrisis] = useState(false), view = useRef<WealthHandle | null>(null), b = BLOCKS.find(x => x.id === id);
  const turn = () => { view.current?.crisis(!crisis); setCrisis(!crisis); };
  return (
    <>
      <Stage3D options={WEALTH_STAGE} setup={s => (view.current = setupWealth(s, setId))} side="on" chosen={id} onChoose={setId} className="h-[380px] sm:h-[460px]"
        label="The wealth of a fictional family as nine blocks. The higher a block, the more money it holds."
        pins={BLOCKS.map(x => ({ id: x.id, name: x.name, sub: m(x.value * (crisis ? 1 + x.crisis : 1)) }))} />
      <div className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-3">
        <button type="button" onClick={turn} aria-pressed={crisis} className={main}>{crisis ? 'Back to today' : 'Show a crisis'}</button>
        <span className="flex items-center gap-2 text-[13.5px] text-muted"><span className="size-3 rounded-[3px] bg-teal" />Can be sold in 30 days</span>
        <span className="flex items-center gap-2 text-[13.5px] text-muted"><span className="size-3 rounded-[3px] bg-sand" />Locked in for longer</span>
      </div>
      {b ? <Note title={b.name} text={b.text} facts={[['Size', `${m(b.value)}, ${(b.value / TOTAL * 100).toFixed(1)}%`], ['Typical swing in a year', `±${b.swing < .1 ? (b.swing * 100).toFixed(b.swing * 1000 % 10 ? 1 : 0) + '%' : pct(b.swing)}`], ['In a crisis', b.crisis ? `−${m(-b.value * b.crisis)}` : 'Keeps its value']]} />
        : crisis ? <Note title={`A crisis like 2008 takes ${m(TOTAL - AFTER)}`} text="The red outlines show what each block has lost. Municipal bonds and cash hold, and they pay for the spending while the rest recovers." facts={[['Before', m(TOTAL)], ['After', m(AFTER)], ['Loss', pct((TOTAL - AFTER) / TOTAL)]]} tone="bad" />
        : <Note title="Everything one family owns" text="A fictional family with a complex portfolio. The higher the block, the more money is in it. Choose a block, or test all of them at once." facts={[['Total', m(TOTAL)], ['Can be sold in 30 days', pct(QUICK / TOTAL)]]} />}
    </>
  );
}
