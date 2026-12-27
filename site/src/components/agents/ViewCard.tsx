/* Draws the evidence of one step. Every agent uses the same handful of simple forms. */
import { useWidth } from '@/components/home/useSize';
import type { View } from '@/agents/core';

const TONE = { main: 'var(--c-green)', second: 'var(--c-graphite-2)', warn: 'var(--c-gold)' } as const;
const fmt = (v: number) => (Math.abs(v) >= 1000 ? v.toLocaleString('en-US', { maximumFractionDigits: 0 }) : String(Number(v.toFixed(2)))).replace('-', '−');
function ticks(lo: number, hi: number, n = 4): number[] {
  const raw = (hi - lo) / n, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map(k => k * p).find(s => s >= raw)!, out: number[] = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) out.push(Number(v.toFixed(10)));
  return out;
}

function Line({ v, W }: { v: Extract<View, { type: 'line' }>; W: number }) {
  const H = 250, L = 44, R = v.series.length > 1 ? 74 : 56, T = 14, B = 28, all = v.series.flatMap(s => s.y).filter((y): y is number => y !== null);
  let lo = Math.min(...all, v.zero ? 0 : Infinity), hi = Math.max(...all, v.zero ? 0 : -Infinity);
  const pad = (hi - lo || 1) * .08; lo -= pad; hi += pad;
  const n = v.x.length, x = (i: number) => L + i / Math.max(1, n - 1) * (W - L - R), y = (q: number) => T + (hi - q) / (hi - lo) * (H - T - B), every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor((W - L - R) / 72))));
  /* end labels never sit on top of each other */
  const ends = v.series.map((s, k) => ({ k, name: s.name, last: s.y.at(-1) ?? 0, at: y(s.y.at(-1) ?? 0) })).sort((a, b) => a.at - b.at);
  for (let i = 1; i < ends.length; i++) if (ends[i]!.at - ends[i - 1]!.at < 32) ends[i]!.at = ends[i - 1]!.at + 32;
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${v.title}. ${v.series.map(s => `${s.name} ends at ${fmt(s.y.at(-1) ?? 0)}`).join(', ')}`} className="block">
      {ticks(lo, hi).map(t => <g key={t}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className="stroke-line" /><text x={L - 8} y={y(t) + 4} textAnchor="end" className="num fill-faint text-[12px]">{fmt(t)}</text></g>)}
      {v.zero && <line x1={L} x2={W - R} y1={y(0)} y2={y(0)} className="stroke-graphite" />}
      {v.x.map((l, i) => (i % every === 0 && i < n - every * .6 ? <text key={i} x={x(i)} y={H - 8} textAnchor={i ? 'middle' : 'start'} className="fill-faint text-[12px]">{String(l).slice(0, 7)}</text> : null))}
      {v.series.map(s => <path key={s.name} d={s.y.map((q, i) => (q === null ? '' : `${i && s.y[i - 1] !== null ? 'L' : 'M'}${x(i).toFixed(1)} ${y(q).toFixed(1)}`)).join('')} fill="none" stroke={TONE[s.tone ?? 'main']} strokeWidth={s.tone === 'second' ? 1.6 : 2.2} strokeLinejoin="round" />)}
      {v.mark && v.mark.x !== undefined && (() => { const i = v.x.indexOf(v.mark.x); return i < 0 ? null : <g><line x1={x(i)} x2={x(i)} y1={T} y2={H - B} stroke="var(--c-gold)" strokeDasharray="3 4" /><text x={x(i) + 6} y={T + 10} className="fill-sand-ink text-[12.5px]">{v.mark.label}</text></g>; })()}
      {ends.map(e => { const s = v.series[e.k]!; return <g key={e.k}><circle cx={x(n - 1)} cy={y(e.last)} r="4" fill={TONE[s.tone ?? 'main']} /><text x={x(n - 1) + 10} y={e.at + 1} className="num fill-ink text-[13px] font-medium">{fmt(e.last)}{v.unit ?? ''}</text>{v.series.length > 1 && <text x={x(n - 1) + 10} y={e.at + 15} className="fill-faint text-[12px]">{s.name}</text>}</g>; })}
    </svg>
  );
}
function Bars({ v, W }: { v: Extract<View, { type: 'bars' }>; W: number }) {
  const long = Math.max(...v.items.map(i => i.name.length)) * 7.1, room = Math.max(...v.items.map(i => `${fmt(i.value)}${v.unit ?? ''}`.length)) * 8.2 + 14;
  /* names stand beside the bars, or above them when the screen is narrow */
  const above = long > W * .46, row = above ? 52 : 34, low = above ? 18 : 0, name = above ? -10 : Math.min(260, Math.max(long, 90)), vals = v.items.map(i => i.value), lo = Math.min(0, ...vals), hi = Math.max(0, ...vals, v.limit?.value ?? 0), S = W - name - 10 - room, x = (q: number) => name + 10 + (q - lo) / (hi - lo || 1) * S, H = v.items.length * row + (v.limit ? 24 : 6);
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${v.title}. ${v.items.map(i => `${i.name} ${fmt(i.value)}${v.unit ?? ''}`).join(', ')}`} className="block">
      {v.items.map((i, k) => <g key={i.name} transform={`translate(0 ${k * row})`}><text x="0" y={above ? 15 : 21} className="fill-muted text-[13.5px]">{i.name}</text><rect x={Math.min(x(0), x(i.value))} y={9 + low} width={Math.max(2, Math.abs(x(i.value) - x(0)))} height="16" fill={TONE[i.tone ?? 'main']} /><text x={(i.value < 0 ? x(0) : x(i.value)) + 8} y={21.5 + low} className="num fill-ink text-[13.5px] font-medium">{fmt(i.value)}{v.unit ?? ''}</text></g>)}
      {v.limit && <g><line x1={x(v.limit.value)} x2={x(v.limit.value)} y1="2" y2={H - 20} stroke="var(--c-gold)" strokeWidth="1.5" strokeDasharray="4 4" /><text x={Math.min(W - 4, x(v.limit.value))} y={H - 5} textAnchor={x(v.limit.value) > W * .7 ? 'end' : 'middle'} className="fill-sand-ink text-[12.5px]">{v.limit.label}</text></g>}
    </svg>
  );
}
function Hist({ v, W }: { v: Extract<View, { type: 'hist' }>; W: number }) {
  const H = 250, T = 48, B = 30, lo = v.edges[0]!, hi = v.edges.at(-1)!, x = (q: number) => 8 + (q - lo) / (hi - lo) * (W - 16), top = Math.max(...v.counts), y = (c: number) => H - B - c / top * (H - T - B), m = x(v.mark.value), right = m > W * .68;
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${v.title}. ${v.mark.label} is at ${fmt(v.mark.value)}${v.unit ?? ''}`} className="block">
      {v.counts.map((c, i) => c > 0 && <rect key={i} x={x(v.edges[i]!) + .75} y={y(c)} width={Math.max(1, x(v.edges[i + 1]!) - x(v.edges[i]!) - 1.5)} height={H - B - y(c)} fill={v.edges[i]! >= v.mark.value ? TONE.warn : TONE.main} opacity={v.edges[i]! >= v.mark.value ? 1 : .55} />)}
      <line x1="8" x2={W - 8} y1={H - B} y2={H - B} className="stroke-graphite" />
      {ticks(lo, hi, 6).map(t => <text key={t} x={Math.min(W - 16, Math.max(14, x(t)))} y={H - 9} textAnchor="middle" className="num fill-faint text-[12px]">{fmt(t)}{v.unit ?? ''}</text>)}
      <line x1={m} x2={m} y1="16" y2={H - B} stroke={TONE.warn} strokeWidth="2.5" /><circle cx={m} cy="16" r="5" fill={TONE.warn} />
      <text x={m + (right ? -12 : 12)} y="17" textAnchor={right ? 'end' : 'start'} className="fill-ink text-[14px] font-medium">{v.mark.label}</text><text x={m + (right ? -12 : 12)} y="35" textAnchor={right ? 'end' : 'start'} className="num fill-muted text-[13px]">{fmt(v.mark.value)}{v.unit ?? ''}</text>
    </svg>
  );
}
/* digital signals over clock cycles: single wires as steps, groups of wires as labelled boxes */
export function Waves({ v, W }: { v: Extract<View, { type: 'waves' }>; W: number }) {
  const n = Math.max(1, ...v.signals.map(s => s.values.length)), L = 86, row = 38, cell = Math.min(64, Math.max(26, (W - L - 4) / n)), H = v.signals.length * row + 24, wide = L + cell * n + 4;
  return (
    <div className="overflow-x-auto"><svg width={Math.max(W, wide)} height={H} viewBox={`0 0 ${Math.max(W, wide)} ${H}`} role="img" aria-label={`${v.title}. ${v.signals.map(s => `${s.name}: ${s.values.join(' ')}`).join('. ')}`} className="block">
      {v.wrong !== undefined && <rect x={L + v.wrong * cell} y="0" width={cell} height={H - 20} fill="var(--c-gold)" opacity=".16" />}
      {Array.from({ length: n }, (_, i) => <g key={i}><line x1={L + i * cell} x2={L + i * cell} y1="0" y2={H - 20} className="stroke-line" /><text x={L + (i + .5) * cell} y={H - 5} textAnchor="middle" className="num fill-faint text-[11.5px]">{i}</text></g>)}
      {v.signals.map((s, k) => { const y = k * row + 6, c = TONE[s.tone ?? 'main'], one = s.values.every(x => x.length === 1); return (
        <g key={s.name}><text x="0" y={y + 17} className="fill-muted text-[13px]">{s.name}</text>
          {one ? <path d={s.values.map((x, i) => { const h = y + (x === '1' ? 3 : 23); return `${i ? `L${L + i * cell} ${h}` : `M${L} ${h}`}L${L + (i + 1) * cell} ${h}`; }).join('')} fill="none" stroke={c} strokeWidth="1.8" />
            : s.values.map((x, i) => <g key={i}>{(!i || s.values[i - 1] !== x) && <line x1={L + i * cell} x2={L + i * cell} y1={y + 2} y2={y + 24} stroke={c} strokeWidth="1.4" />}<path d={`M${L + i * cell} ${y + 2}H${L + (i + 1) * cell}M${L + i * cell} ${y + 24}H${L + (i + 1) * cell}`} stroke={c} strokeWidth="1.4" /><text x={L + (i + .5) * cell} y={y + 17.5} textAnchor="middle" className={`font-mono ${cell < 34 ? 'text-[9.5px]' : 'text-[12px]'} ${/1/.test(x) ? 'fill-ink' : 'fill-faint'}`}>{x}</text></g>)}</g>); })}
    </svg></div>
  );
}
function Marked({ body, mark = [] }: { body: string; mark?: string[] }) {
  const hits = mark.filter(m => body.includes(m)).sort((a, b) => body.indexOf(a) - body.indexOf(b)), out: React.ReactNode[] = [];
  let at = 0;
  hits.forEach((m, i) => { const k = body.indexOf(m, at); if (k < 0) return; out.push(body.slice(at, k), <mark key={i} className="bg-sand/20 text-ink">{m}</mark>); at = k + m.length; });
  return <>{out}{body.slice(at)}</>;
}

export function ViewCard({ view }: { view: View }) {
  const [ref, W] = useWidth<HTMLDivElement>(480);
  return (
    <figure className="m-0 min-w-0">
      <figcaption className="mb-4 text-[15px] font-medium text-ink">{view.title}</figcaption>
      <div ref={ref} className="min-w-0">
        {view.type === 'line' && <Line v={view} W={W} />}
        {view.type === 'bars' && <Bars v={view} W={W} />}
        {view.type === 'hist' && <Hist v={view} W={W} />}
        {view.type === 'waves' && <Waves v={view} W={W} />}
        {view.type === 'text' && <blockquote className="m-0 whitespace-pre-line border-l-2 border-line-strong pl-5 text-[15.5px] leading-[1.75] text-muted"><Marked body={view.body} mark={view.mark} /></blockquote>}
        {view.type === 'facts' && <dl className="border-b border-line">{view.items.map(([a, b], i) => <div key={i} className="flex items-baseline justify-between gap-6 border-t border-line py-2.5 text-[14.5px]"><dt className="text-muted">{a}</dt><dd className="num text-right font-medium text-ink">{b}</dd></div>)}</dl>}
        {view.type === 'table' && (
          <div className="overflow-x-auto"><table className="num w-full border-collapse text-[14px]"><thead><tr>{view.cols.map((c, i) => <th key={c} scope="col" className={`pb-2 font-normal text-faint ${i ? 'pl-4 text-right' : 'text-left'}`}>{c}</th>)}</tr></thead>
            <tbody>{view.rows.map((r, k) => <tr key={k} className="border-t border-line">{r.map((c, i) => <td key={i} className={`py-2 ${i ? 'pl-4 text-right' : 'text-left'} ${view.hot?.includes(k) ? 'text-sand-ink' : i ? 'text-ink' : 'text-muted'}`}>{typeof c === 'number' ? fmt(c) : c}</td>)}</tr>)}</tbody></table></div>
        )}
        {view.type === 'code' && (
          <pre className="m-0 max-h-[420px] overflow-auto border-y border-line py-3 font-mono text-[12.5px] leading-[1.7] [scrollbar-width:thin]" tabIndex={0}>{view.body.split('\n').map((l, i) => <span key={i} className={`block min-w-max pr-4 ${view.mark?.includes(i + 1) ? 'bg-sand/15 text-ink' : 'text-muted'}`}><span className="num mr-4 inline-block w-7 select-none text-right text-faint">{i + 1}</span>{l || ' '}</span>)}</pre>
        )}
      </div>
    </figure>
  );
}
