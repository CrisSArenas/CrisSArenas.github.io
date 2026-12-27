import { makeExhaust, makeRocket } from '@site/three/models/rocket.js';
import { M, cyl, mat, metal, pipe, rbox } from '@site/three/parts.js';
import { PALETTE, lesson } from '../lib/scene.mjs';

const UNIT = 12 / 47, FASTER = 3, TOP = 3400, TALL = 11, LOW = -6.2, V = 200, up = h => LOW + h / TOP * TALL;
lesson({
  size: 15.6, cameras: { hero: { position: [9, 5.2, 42], target: [1.7, -.9, 0] } },
  make({ stage, THREE, part }) {
    const rocket = makeRocket({ ...PALETTE, dark: 0x3b454e, legs: 0 }), move = rocket.userData, fire = makeExhaust(), craft = new THREE.Group(), nozzle = new THREE.Group();
    craft.add(rocket); fire.flame.position.y = move.exit; move.swivel.add(fire.flame); craft.position.set(-1.6, LOW, 0);
    nozzle.position.set(-1.6, LOW + .4, 0);
    /* the pad, far below at first */
    const pad = new THREE.Group(), dark = mat(0x2a3238, { roughness: .8, clearcoat: 0 }), gold = mat(PALETTE.cap, { roughness: .4 }), steel = metal(0x9aa3aa, .4), teal = new THREE.MeshBasicMaterial({ color: 0x4fc1b0 });
    pad.add(M(cyl(5.6, .3, .04, 96), dark, [0, -.15, 0]), M(pipe(3.4, 3.22, .03, .004, 96), gold, [0, .02, 0]), M(rbox(1.5, .03, .16, .01), gold, [0, .02, 0]), M(rbox(.16, .03, 1.5, .01), gold, [0, .02, 0]), fire.splash);
    pad.position.set(-1.6, LOW, 0);
    /* its height, on a scale beside it: the braking way in teal, the start of the engine in gold */
    const scale = new THREE.Group(), X = 5.1, mark = new THREE.Group(), here = new THREE.Group(), way = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, 1, 24), new THREE.MeshBasicMaterial({ color: 0x4fc1b0 }));
    scale.add(M(cyl(.055, TALL, .01, 24), steel, [0, LOW + TALL / 2, 0]), M(cyl(.5, .1, .03), dark, [0, LOW - .05, 0]));
    for (let h = 0; h <= 3000; h += 500) scale.add(M(rbox(h % 1000 ? .34 : .62, .05, .05, .01), steel, [0, up(h), .02]));
    mark.add(M(pipe(.34, .1, .16, .03), gold)); here.add(M(cyl(.11, .5, .03), mat(PALETTE.shell, { roughness: .4 }), [0, .25, 0]), new THREE.Mesh(new THREE.ConeGeometry(.07, .26, 20).rotateX(Math.PI).translate(0, -.14, 0), teal));
    const side = new THREE.Group(); side.position.x = X; side.add(scale, way, mark, here); stage.root.add(craft, nozzle, pad, side);
    /* air rushing past */
    const N = 90, streaks = new THREE.InstancedMesh(new THREE.BoxGeometry(.018, 1, .018), new THREE.MeshBasicMaterial({ color: 0x8b98a1, transparent: true, opacity: .5, depthWrite: false }), N), m4 = new THREE.Matrix4(), seeds = Array.from({ length: N }, (_, i) => [((i * 7919) % 997 / 997 - .5) * 15 - 1.6, (i * 104729) % 1009 / 1009, -1.5 - (i * 1301) % 503 / 503 * 7]);
    streaks.frustumCulled = false; stage.root.add(streaks);

    part('stage', craft, { accent: 'gold', anchor: [-.5, 7.5, 0] }); part('engine', nozzle, { accent: 'gold' }); part('pad', pad, { accent: 'teal' });
    part('scale', scale, { accent: 'teal', anchor: [0, LOW + 1, 0] }); part('mark', mark, { accent: 'gold', anchor: [.3, 0, 0] }); part('here', here, { accent: 'teal' });
    const lamp = new THREE.PointLight(0xffa35c, 0, 26, 1.6); craft.add(lamp); lamp.position.set(0, -1.2, 2.2);

    let t = 0, clock = 0, key = '', legs = 0, flow = 0, tip = 0;
    return {
      update(dt, sim, params, step, still) {
        const k = `${sim.startAt}|${sim.power}`; if (k !== key) { key = k; t = 0; tip = 0; }
        const wide = innerWidth > innerHeight; side.position.x = wide ? X : 2.5; craft.position.x = nozzle.position.x = pad.position.x = wide ? -1.6 : -1.9;
        const from = sim.startAt + 380, fall = 380 / V, brake = sim.brake, burn = sim.seconds, end = fall + burn; t += dt * FASTER; clock += dt;
        if (t > end + 9) { t = 0; tip = 0; }
        const b = Math.min(Math.max(t - fall, 0), burn), falling = t < fall, h = Math.max(0, falling ? from - V * t : sim.startAt - V * b + brake * b * b / 2), v = t > end ? 0 : falling ? V : Math.max(0, V - brake * b), down = t >= end, on = !falling && !(down && !sim.stopsAt);
        /* the last hundred metres are to scale: the pad comes up to the stage */
        const gap = h * UNIT; pad.position.y = LOW - gap - (sim.stopsAt ? 40 : 0); pad.visible = gap < 14;
        const want = h < 260 && !sim.stopsAt ? 1 : 0; legs += (want - legs) * Math.min(1, dt * 3); move.setLegs(legs);
        const power = on ? (down && sim.stopsAt ? .38 : sim.power) : 0; fire.set(power * (.95 + .05 * Math.sin(clock * 40)), clock, gap + .5 + move.exit, false); lamp.intensity = power * 160;
        const a = Math.max(-.35, Math.min(.35, v / 500)); move.setFins([a * Math.sin(clock * 1.3) * .5, -a * Math.sin(clock * 1.3) * .5, a * .4, -a * .4]);
        /* a stage that arrives too fast does not stay upright */
        tip += ((down && sim.hitsAt ? 1 : 0) - tip) * Math.min(1, dt * 1.6); rocket.rotation.z = tip * 1.42; rocket.position.set(0, tip * .75 - .06 * legs, 0);
        craft.position.y = LOW + .06;
        mark.position.y = up(sim.startAt); here.position.y = up(h) + .28; const s0 = up(sim.startAt), s1 = up(h); way.visible = !falling && s0 - s1 > .02; way.scale.y = Math.max(.01, s0 - s1); way.position.y = (s0 + s1) / 2;
        flow = (flow + dt * v / V * 1.5) % 1; const n = still ? 0 : v / V; streaks.visible = n > .02; streaks.material.opacity = .42 * n;
        seeds.forEach(([x, y, z], i) => { m4.makeScale(1, .25 + 2.2 * n, 1).setPosition(x, -9 + ((y + flow * (1 + i % 3 * .25)) % 1) * 19, z); streaks.setMatrixAt(i, m4); }); streaks.instanceMatrix.needsUpdate = true;
      }
    };
  }
});
