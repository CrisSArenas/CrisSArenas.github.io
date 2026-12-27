import { useState } from 'react';
import MARKS from '@/data/board-marks.json';

const SIDES = { maskImage: 'linear-gradient(to right, transparent, #000 12%, #000 88%, transparent)', WebkitMaskImage: 'linear-gradient(to right, transparent, #000 12%, #000 88%, transparent)' };
/* the flight controller board: choose a part and see what it does */
const PARTS = [
  { id: 'gyro', name: 'Gyroscope', does: 'Feels every rotation' },
  { id: 'baro', name: 'Pressure sensor', does: 'Knows how high it is' },
  { id: 'cpu', name: 'Processor', does: 'Works out the correction' },
  { id: 'motors', name: 'Motor outputs', does: 'Set the speed of four motors' }
] as const;
export function HardwarePanel() {
  const [id, setId] = useState<(typeof PARTS)[number]['id']>('gyro');
  const [x, y, w, h] = MARKS[id] as [number, number, number, number];
  return (
    <div>
      <p className="text-[14px] leading-relaxed text-muted">The board that keeps a drone level. Choose a part to see what it does.</p>
      <div className="relative -mx-2 mt-2">
        <img src="/assets/images/machines/board.webp" alt="A flight controller board with a processor, a gyroscope, a pressure sensor, connectors and four motor outputs" className="block w-full" style={SIDES} />
        <span aria-hidden="true" className="pointer-events-none absolute rounded-lg border-2 border-teal transition-all duration-500 ease-[cubic-bezier(.25,1,.5,1)]"
          style={{ left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%` }} />
      </div>
      <ul className="border-b border-line">
        {PARTS.map(p => (
          <li key={p.id} className="border-t border-line">
            <button type="button" aria-pressed={p.id === id} onClick={() => setId(p.id)} onMouseEnter={() => setId(p.id)} className="flex w-full items-baseline justify-between gap-6 py-3 text-left text-[14.5px]">
              <span className={`font-medium transition-colors ${p.id === id ? 'text-teal' : 'text-ink'}`}>{p.name}</span><span className={`text-right transition-colors ${p.id === id ? 'text-ink' : 'text-muted'}`}>{p.does}</span>
            </button>
          </li>
        ))}
      </ul>
      <a href="/lab/flight-controller/" className="link mt-4 inline-block text-[14px]">See the firmware fly a drone</a>
    </div>
  );
}
