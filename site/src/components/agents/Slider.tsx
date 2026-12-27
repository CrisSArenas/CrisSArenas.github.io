export function Slider({ label, value, min, max, step, show, onChange }: { label: string; value: number; min: number; max: number; step: number; show: string; onChange: (v: number) => void }) {
  return (
    <label className="block"><span className="flex items-baseline justify-between gap-4 text-[15px]"><span className="text-muted">{label}</span><span className="num text-[17px] font-medium text-ink">{show}</span></span>
      <input type="range" min={min} max={max} step={step} value={value} aria-valuetext={show} onChange={e => onChange(Number(e.target.value))} className="frontier-range mt-2 w-full" style={{ ['--fill' as string]: `${(value - min) / (max - min) * 100}%` }} /></label>
  );
}
