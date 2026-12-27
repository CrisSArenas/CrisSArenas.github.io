/* The arm at its table. A selected joint moves gently, to show what it is for. */
import type { StageApi, StageOptions } from '@/three/stage';
import { ARM_STAGE, setupArm, type ArmView } from '@/systems/robotic-arm/view';
import { gap, type Pose } from '@/systems/robotic-arm/sim.ts';
import { calm, near, onPick, partOf, type Handle, type Point } from './motion';

export const HOME_ARM: StageOptions = { ...ARM_STAGE, width: 14, look: [-.2, 2.7, 1.4] };
export interface ArmHandle extends Handle { view: ArmView }
/* which angle moves, and how far to each side */
const SWING: Record<string, [number, number]> = { base: [0, .42], shoulder: [1, .17], elbow: [2, .24], wrist: [3, .5] };
const ORDER = ['base', 'shoulder', 'elbow', 'wrist'];

export function setupHomeArm(s: StageApi, on: { ready(v: ArmView): void; picked(id: string | null): void }): ArmHandle {
  let view!: ArmView;
  setupArm(s, v => { view = v; });
  const { arm } = view, J: any[] = arm.userData.J, still = calm(), v3 = new s.THREE.Vector3();
  arm.userData.part = 'base'; J[0].userData.part = 'base'; J[1].userData.part = 'shoulder'; J[2].userData.part = 'elbow'; J[3].userData.part = J[4].userData.part = 'wrist'; J[5].userData.part = 'gripper';
  let chosen: string | null = null, shown: string | null = null, k = 0, room = 1, t = 0;
  const bent = (id: string, by: number) => { const q = [...view.run.pose] as Pose, w = SWING[id]; if (w) q[w[0]]! += w[1] * by; return q; };
  /* the largest swing that stays clear of the table and of everything on it */
  const clear = (id: string) => [1, .7, .45, .25, .1].find(a => [-1, -.5, .5, 1].every(x => gap(bent(id, a * x), view.run.world, [], 0) > .15)) ?? 0;
  s.onTick(dt => {
    const moving = view.run.status === 'moving', goal = chosen && chosen === shown && !moving && !still ? 1 : 0;
    k = near(k, goal, dt, 7);
    if (!k && !goal) { if (shown !== chosen && !moving) { shown = chosen; t = 0; room = shown && SWING[shown] ? clear(shown) : 1; return true; } return false; }
    t += dt;
    const by = k * room * Math.sin(t * 1.9);
    arm.userData.set(bent(shown!, by));
    if (!moving) arm.userData.setGrip(.29 + .14 * (shown === 'gripper' ? view.run.opening * (1 - k * (.5 - .5 * Math.cos(t * 2.4))) : view.run.opening));
    s.touch();
    return true;
  });
  onPick(s, () => [arm], o => { if (view.run.status !== 'moving') on.picked(partOf(o)); });
  on.ready(view);
  return {
    view,
    pin(id): Point {
      if (id === 'base') return [.7, .62, .5];
      const i = ORDER.indexOf(id), j = i < 0 ? J[5] : J[i];
      v3.set(id === 'gripper' ? 1.05 : 0, 0, id === 'gripper' ? 0 : i === 2 ? .1 : .9);
      j.updateWorldMatrix(true, false); j.localToWorld(v3);
      return [v3.x, v3.y, v3.z];
    },
    select(id) { chosen = id; s.touch(); }
  };
}
