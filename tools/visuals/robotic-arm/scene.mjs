import { makeJoint } from '@site/three/models/joint.js';
import { G, M, cyl, mat, metal, pipe, rbox, rod, turned } from '@site/three/parts.js';
import { PALETTE, lesson } from '../lib/scene.mjs';

const IDS = ['cap', 'sensor', 'brake', 'magnets', 'coils', 'housing', 'oval', 'cup', 'ring', 'bearing', 'flange'], TOP = .95, LOW = -.95, BEND = .042;
lesson({
  size: 5.4, floor: { y: -2.35, radius: 4.2 },
  cameras: {
    hero: { position: [7.4, 3.2, 9], target: [.55, -.12, -.7] }, motor: { position: [-4.6, 2.9, 10.6], target: [-.95, -.15, 0] },
    gear: { position: [-11.4, 1.7, 2.6], target: [.3, -.12, 0] }, brake: { position: [-6.4, 3, 9.4], target: [-.5, -.15, 0] }, lift: { position: [9, 2.5, 7.4], target: [.8, -.1, -.8] }
  },
  make({ stage, THREE, part }) {
    const joint = makeJoint({ ...PALETTE, cut: true }), whole = makeJoint({ ...PALETTE, cut: false }).userData.parts[8], P = joint.userData.parts, all = new THREE.Group();
    all.add(joint, whole); stage.root.add(all);
    whole.position.set(.32, 0, 0); joint.position.set(0, 0, 0);
    /* a gold mark on the cup and one on the ring: they meet when the arm has turned once */
    const gold = mat(PALETTE.cap, { roughness: .35 }), cup = P[7].children[0], dot = M(new THREE.SphereGeometry(.036, 24, 16), gold), pin = M(cyl(.034, .03, .008, 24), gold);
    cup.add(dot); whole.add(pin); pin.position.set(0, -.13, .83);
    /* the lever with its load, on the output flange */
    const arm = new THREE.Group(), steel = metal(0xaeb6bd, .32), shell = mat(PALETTE.shell, { roughness: .38 }), load = new THREE.Group(), hub = M(pipe(.52, .2, .22, .04), shell, [0, 0, 0], [0, 0, Math.PI / 2]);
    load.add(M(turned([[0, -.3], [.27, -.3, .05], [.3, -.1, .04], [.3, .24, .05], [.12, .34, .05], [0, .34]]), gold));
    arm.add(hub, rod([0, 0, -.4], [0, 0, -2.3], .13, shell), M(cyl(.2, .3, .03), steel, [0, 0, -2.32], [0, 0, Math.PI / 2]));
    load.children[0].position.y = -.72; load.add(rod([0, 0, 0], [0, -.42, 0], .03, steel));
    arm.add(load); load.position.set(0, 0, -2.32);
    P.forEach((p, i) => part(IDS[i], p, { accent: i === 6 || i === 4 ? 'gold' : 'teal', ...(i === 4 ? { anchor: [-.9, 0, 0] } : i === 7 ? { anchor: [0, -.36, -.64] } : {}) }));
    part('whole_ring', whole, { accent: 'gold', anchor: [0, -.12, .83] });
    part('lever', arm, { accent: 'gold', anchor: [0, 0, -1.9] });
    all.add(arm);

    /* the thin cup takes the shape of the oval inside it, most at its open end */
    const soft = [];
    cup.traverse(o => { if (o.isMesh && o !== dot) { const a = o.geometry.attributes.position; a.setUsage(THREE.DynamicDrawUsage); soft.push({ a, rest: Float32Array.from(a.array) }); o.frustumCulled = false; } });
    const bend = turn => {
      for (const { a, rest } of soft) {
        const p = a.array;
        for (let i = 0; i < p.length; i += 3) {
          const x = rest[i], y = rest[i + 1], z = rest[i + 2], r = Math.hypot(x, z), k = Math.min(1, Math.max(0, (.3 - y) / .54));
          if (r < .5) continue;
          const c = x / r, s = z / r, w = BEND * k * ((c * c - s * s) * Math.cos(2 * turn) - 2 * c * s * Math.sin(2 * turn));
          p[i] = x + c * w; p[i + 2] = z + s * w;
        }
        a.needsUpdate = true;
      }
      dot.position.set(0, -.375, .64 + BEND * -Math.cos(2 * turn));
    };
    let swing = 0, way = 1, open = 0, size = 1;
    return {
      update(dt, sim) {
        open += ((sim.apart ?? 0) / 100 - open) * Math.min(1, dt * 5);
        joint.userData.setOpen(open);
        whole.position.x = P[8].position.x;
        arm.position.x = P[10].position.x + .32;
        if (sim.power && !sim.lifts) swing += (LOW - swing) * Math.min(1, dt * 3);
        else swing += way * (sim.armDegPerSec ?? 0) * Math.PI / 180 / (sim.slow || 1) * dt;
        if (swing > TOP) way = -1; else if (swing <= LOW + .01) way = 1;
        const motor = -swing * 50;
        joint.userData.spin(motor); bend(motor * 1.02);
        arm.rotation.x = swing; load.rotation.x = -swing;
        const s = .55 + .62 * Math.cbrt((sim.loadKg ?? 0) / 4); size += (s - size) * Math.min(1, dt * 8); load.scale.setScalar(size); load.visible = (sim.loadKg ?? 0) > 0;
      }
    };
  }
});
