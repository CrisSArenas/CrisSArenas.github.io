import type { StageApi } from '@/three/stage';

export type Point = [number, number, number];
/* what a visual gives back to the page around it */
export interface Handle { /* where the label of a part belongs, or null to hide it */ pin(id: string): Point | null; select(id: string | null): void }
export const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
export const smooth = (k: number) => { const x = Math.min(1, Math.max(0, k)); return x * x * (3 - 2 * x); };
/* moves a value toward its goal at the same pace on every screen; returns true while it is still moving */
export const near = (a: number, b: number, dt: number, pace = 9) => Math.abs(b - a) < 1e-3 ? b : a + (b - a) * (1 - Math.exp(-pace * dt));

/* a click on the drawing, but not the end of a turn with the mouse */
export function onPick(s: StageApi, targets: () => any[], hit: (o: any | null, at?: { x: number; y: number; z: number }) => void) {
  let x = 0, y = 0;
  const down = (e: PointerEvent) => { x = e.clientX; y = e.clientY; };
  const up = (e: PointerEvent) => { if (Math.hypot(e.clientX - x, e.clientY - y) > 6) return; const h = s.pick(e, targets()); hit(h?.object ?? null, h?.point); };
  const move = (e: PointerEvent) => { if (e.pointerType === 'mouse' && !e.buttons) s.canvas.style.cursor = s.pick(e, targets()) ? 'pointer' : ''; };
  s.canvas.addEventListener('pointerdown', down); s.canvas.addEventListener('pointerup', up); s.canvas.addEventListener('pointermove', move);
}
/* the part a mesh belongs to: the nearest parent that carries a name */
export const partOf = (o: any | null): string | null => { for (let x = o; x; x = x.parent) if (x.userData?.part) return x.userData.part; return null; };
