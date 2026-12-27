import type { StageApi, StageOptions } from '@/three/stage';
import { makeMotor } from '@/three/models/motor.js';
import { KNOCKS, type Fault } from './signal.ts';

export const MOTOR_STAGE: StageOptions = { eye: [8.6, 3.4, 9.4], look: [.35, -.1, 0], fov: 24, width: 8, floor: 5.4, floorY: -1.84, span: 5, polar: [.5, 1.5], key: [5, 7, 6] };
export interface MotorView { set(fault: Fault, damage: number, speed: number): void; onKnock(fn: () => void): void }
/* the shaft turns twenty-five times slower than it really would, so that the eye can follow the knocks */
export const SLOWER = 25;
export function setupMotor(s: StageApi, view: (v: MotorView) => void) {
  const { THREE, scene } = s, m = makeMotor({ shell: 0xe8edef, cap: 0xc8a66b, dark: 0x46515b } as object), still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  scene.add(m);
  const wave = new THREE.Mesh(new THREE.TorusGeometry(1, .02, 10, 80), new THREE.MeshBasicMaterial({ color: 0xc8a66b, transparent: true, opacity: 0 }));
  wave.rotation.y = Math.PI / 2; wave.position.set(1.76, 0, 0); scene.add(wave);
  let fault: Fault = 'healthy', damage = 0, speed = 25, angle = 0, count = 0, pulse = 0, knock = () => {};
  s.onTick(dt => {
    if (still) return false;
    const d = dt * speed / SLOWER; angle += d * 2 * Math.PI;
    m.userData.turn(angle, KNOCKS.cage);
    const rate = fault === 'outer' ? KNOCKS.outer : fault === 'inner' ? KNOCKS.inner : 0;
    count += rate * d;
    if (count >= 1) { count %= 1; pulse = 1; knock(); }
    pulse = Math.max(0, pulse - dt * 4.5);
    wave.scale.setScalar(.95 + (1 - pulse) * 1.1); wave.material.opacity = pulse * (.25 + .6 * damage);
    /* what the housing does, enlarged so that it can be seen */
    const swing = fault === 'imbalance' ? .035 * damage : 0;
    m.position.set((pulse * .012 * damage) * Math.sin(count * 60), swing * Math.cos(angle), swing * Math.sin(angle));
    return true;
  });
  view({ set(f, d, v) { fault = f; damage = d; speed = v; m.userData.setDamage(f, d); s.touch(); }, onKnock(fn) { knock = fn; } });
}
