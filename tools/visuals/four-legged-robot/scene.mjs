import { makeDog } from '@site/three/models/dog.js';
import { HIPS, ROBOT, inverse } from '@site/systems/four-legged-robot/leg.ts';
import { M, mat, rbox } from '@site/three/parts.js';
import { DOG, W, bodyAt, spotAt } from './model.mjs';
import { PALETTE, lesson } from '../lib/scene.mjs';

/* the push goes toward -z, which is to the right on the screen. Positions along the push are positive meters here; 1 meter is 10 units */
const SLOW = 5, U = 10, LEAD = [0, 2], TRAIL = [1, 3], ease = s => s * s * (3 - 2 * s), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
lesson({
  size: 11.4, cameras: { hero: { position: [21, 8.4, 5.6], target: [0, 1.75, -.5] } },
  make({ stage, THREE, part }) {
    const dog = makeDog(PALETTE), { set, body, legs } = dog.userData, tip = new THREE.Group(), root = new THREE.Group(); stage.root.add(root); tip.add(dog); root.add(tip); root.position.y = -.4;
    const floor = new THREE.Group(), slab = mat(0x222a30, { roughness: .82, clearcoat: 0 }), pale = new THREE.MeshBasicMaterial({ color: 0x5d6a73, transparent: true, opacity: .55 });
    floor.add(M(rbox(11, .3, 19, .1), slab, [0, -.16, -4.4])); for (let i = -4; i <= 13; i++) { const l = new THREE.Mesh(new THREE.BoxGeometry(i % 5 ? 9.6 : 10.6, .005, i % 5 ? .02 : .05), pale); l.position.set(0, .002, -i); floor.add(l); }
    /* the ground between the feet, where the robot can press */
    const zone = new THREE.Group(), pad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: PALETTE.cap, transparent: true, opacity: .3, depthWrite: false })); pad.position.y = .012; zone.add(pad);
    /* the spot: where a foot has to stand */
    const spot = new THREE.Group(), teal = new THREE.MeshBasicMaterial({ color: 0x4fc1b0, transparent: true, opacity: 1 });
    spot.add(new THREE.Mesh(new THREE.BoxGeometry(9.4, .02, .07), teal)); for (const x of [-3.1, 3.1]) { const r = new THREE.Mesh(new THREE.TorusGeometry(.62, .055, 12, 56).rotateX(Math.PI / 2), teal); r.position.x = x; spot.add(r); } spot.position.y = .035;
    const push = new THREE.Group(), gold = mat(PALETTE.cap, { roughness: .35 }); push.add(M(new THREE.CylinderGeometry(.17, .17, 2.2, 28).rotateX(Math.PI / 2), gold, [0, 0, 1.75]), M(new THREE.ConeGeometry(.46, .95, 36).rotateX(-Math.PI / 2), gold, [0, 0, .3]));
    root.add(floor, zone, spot, push);
    const near = new THREE.Group(); root.add(near);
    part('robot', tip, { accent: 'gold', anchor: [0, 5.4, 0] }); part('floor', floor); part('zone', zone, { accent: 'gold' }); part('spot', spot, { accent: 'teal', anchor: [4.7, 0, 0] }); part('push', push, { accent: 'gold' }); part('feet', near, { accent: 'gold' });

    const place = (z, feet, up) => { body.position.z = -z * U; set([0, 1, 2, 3].flatMap(i => inverse(i, [0, -(DOG.height - ROBOT.radius) + up[i], -feet[i] - (-z + HIPS[i][2])]))); };
    let t = -.55, key = '', z = 0, v = 0, turn = 0, rate = 0, hold = 0;
    const again = () => { t = -.55; z = v = turn = rate = hold = 0; };
    return {
      update(dt, sim) {
        const k = `${sim.speed}|${sim.time}|${sim.outcome}`; if (k !== key) { key = k; again(); }
        const real = dt / SLOW, T = sim.time, L = sim.land, late = sim.steps && !sim.stands, edge = sim.steps ? sim.body + DOG.side + DOG.reach : DOG.side, home = i => (LEAD.includes(i) ? DOG.side : -DOG.side), feet = [0, 1, 2, 3].map(home), up = [0, 0, 0, 0]; t += real;
        const fallsFrom = sim.stands ? Infinity : sim.steps ? T : 0;
        if (t >= 0 && sim.outcome === 'leans') z = sim.speed * t * Math.exp(-W * t);
        else if (t >= 0 && sim.steps) {
          const land = late ? edge : L, s = clamp(t / T, 0, 1); for (const i of LEAD) { feet[i] = DOG.side + (land - DOG.side) * ease(s); up[i] = Math.sin(Math.PI * s) * .075; }
          if (t < T) { z = bodyAt(sim.speed, t); v = sim.speed * Math.cosh(W * t) - DOG.side * W * Math.sinh(W * t); }
          else if (!late) { const c = L - DOG.side, w = W * 1.15; v += (-2 * w * v - w * w * (z - c)) * real; z += v * real; const q = clamp((t - T - .05) / .22, 0, 1); for (const i of TRAIL) { feet[i] = -DOG.side + (L - 2 * DOG.side + DOG.side) * ease(q); up[i] = Math.sin(Math.PI * q) * .07; } }
        }
        place(z, feet, up);
        /* nothing under the center any more: it turns over its outer feet */
        if (t > fallsFrom) { if (!turn && !rate) rate = (late ? v : sim.speed) * DOG.height / (DOG.height ** 2 + DOG.side ** 2) * .9; const r = Math.hypot(DOG.height, DOG.side), lean = turn - Math.atan2(Math.max(.02, edge - z), DOG.height); rate += DOG.g / r * Math.sin(lean) * real; turn = Math.max(0, turn + rate * real); if (turn > 1.36) { turn = 1.36; rate = 0; } }
        tip.position.set(0, 0, 0); tip.rotation.x = 0; if (turn) { const e = -edge * U, c = Math.cos(turn), s = Math.sin(turn); tip.rotation.x = -turn; tip.position.set(0, e * -s + .12 * turn, e - e * c); }
        const lo = Math.min(...feet), hi = Math.max(...feet), dark = t > fallsFrom + .05; pad.scale.set(7.4, 1, (hi - lo) * U + .56); pad.position.z = -(hi + lo) / 2 * U;
        const seen = t >= 0; spot.visible = seen; spot.position.z = -(sim.needed ? sim.steps ? spotAt(sim.speed, clamp(t, 0, T)) : spotAt(sim.speed, clamp(t, 0, .3)) : sim.start) * U; near.position.set(4.2, .05, -(sim.needed ? DOG.side : -DOG.side) * U);
        const a = clamp((t + .55) / .55, 0, 1); push.position.set(0, 4.75, 1.5 + (1 - ease(a)) * 3.6); push.scale.setScalar(t < .02 ? 1 : Math.max(.001, 1 - (t - .02) / .07)); push.position.z += t > .02 ? (t - .02) * 6 : 0;
        const end = sim.outcome === 'falls' ? turn >= 1.36 : t > (sim.outcome === 'leans' ? .75 : T + .75); if (end) hold += dt; if (hold > 1.5) again();
      }
    };
  }
});
