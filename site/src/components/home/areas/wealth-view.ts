/* The wealth of a family as blocks: the height is the money. Teal can be sold within 30 days, gold is locked in. */
import type { StageApi, StageOptions } from '@/three/stage';
import { M, mat, rbox } from '@/three/parts.js';
import { BLOCKS } from './wealth';
import { calm, near, onPick, partOf, smooth, type Handle } from './motion';

export const WEALTH_STAGE: StageOptions = { eye: [6, 8.1, 10.1], look: [0, 1.12, .1], fov: 30, width: 7, floor: 5.4, floorY: -.2, span: 5, polar: [.45, 1.3], key: [-4, 9, 5] };
export interface WealthHandle extends Handle { crisis(on: boolean): void }
const STEP = 1.72, SIDE = 1.5, SCALE = 3.3 / 134, BASE = .34;

export function setupWealth(s: StageApi, picked: (id: string | null) => void): WealthHandle {
  const { THREE, scene, controls } = s, still = calm();
  controls.minAzimuthAngle = -.35; controls.maxAzimuthAngle = 1.35;
  const plate = mat(0x1a2228, { roughness: .7 });
  scene.add(M(rbox(STEP * 3 + .3, .2, STEP * 3 + .3, .08), plate, [0, -.1, 0]));
  const items = BLOCKS.map((b, i) => {
    /* only the upper half of the corners moves, so the rounding stays the same at every height */
    const geo = rbox(SIDE, BASE, SIDE, .07, 4), y0 = Float32Array.from({ length: geo.attributes.position.count }, (_, k) => geo.attributes.position.getY(k));
    const m = mat(0xffffff, { roughness: .5 }), mesh = M(geo, m, [(i % 3 - 1) * STEP, 0, (Math.floor(i / 3) - 1) * STEP]), full = b.value * SCALE;
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(SIDE - .04, full, SIDE - .04)), new THREE.LineBasicMaterial({ transparent: true, opacity: 0 }));
    edge.position.set(mesh.position.x, full / 2, mesh.position.z);
    mesh.userData.part = b.id;
    scene.add(mesh, edge);
    const set = (h: number) => { const p = geo.attributes.position; for (let k = 0; k < p.count; k++) p.setY(k, y0[k]! > 0 ? y0[k]! + h - BASE / 2 : y0[k]! + BASE / 2); p.needsUpdate = true; geo.computeBoundingSphere(); geo.computeBoundingBox(); };
    set(still ? full : BASE);
    return { b, m, mesh, edge, full, set, h: still ? full : BASE, lit: 0 };
  });
  let chosen: string | null = null, fallen = false, age = 0, wasDark: boolean | null = null;
  const teal = new THREE.Color(), gold = new THREE.Color(), glow = new THREE.Color();
  s.onTick(dt => {
    age += dt;
    let busy = false;
    if (wasDark !== s.dark) {
      wasDark = s.dark; busy = true;
      teal.set(s.dark ? 0x348a7f : 0x2a7f74); gold.set(s.dark ? 0xa98753 : 0xb18c4e); plate.color.set(s.dark ? 0x1a2228 : 0xd9dedd);
      for (const it of items) { it.m.color.copy(it.b.quick ? teal : gold); it.edge.material.color.set(s.dark ? 0xe06c5c : 0xb23a2b); }
    }
    items.forEach((it, i) => {
      /* the blocks rise one after the other when the picture first appears */
      const goal = it.full * (1 + (fallen ? it.b.crisis : 0)), h = age < i * .07 ? it.h : near(it.h, goal, still ? 9 : dt, 5), lit = near(it.lit, it.b.id === chosen ? 1 : 0, still ? 9 : dt);
      if (h !== it.h) { it.h = h; it.set(h); busy = true; } else if (age < i * .07) busy = true;
      if (lit !== it.lit) { it.lit = lit; it.m.emissive.copy(glow.copy(it.m.color).multiplyScalar(.55 * smooth(lit))); it.mesh.position.y = .16 * smooth(lit); busy = true; }
      const o = near(it.edge.material.opacity, fallen && it.b.crisis ? .8 : 0, still ? 9 : dt);
      if (o !== it.edge.material.opacity) { it.edge.material.opacity = o; busy = true; }
    });
    if (busy) s.touch();
    return busy;
  });
  onPick(s, () => items.map(i => i.mesh), o => picked(partOf(o)));
  return {
    pin(id) { const it = items.find(x => x.b.id === id)!; return [it.mesh.position.x, it.h + it.mesh.position.y, it.mesh.position.z]; },
    select(id) { chosen = id; s.touch(); },
    crisis(on) { fallen = on; s.touch(); }
  };
}
