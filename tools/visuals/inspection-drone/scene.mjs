import { makeDrone } from '@site/three/models/drone.js';
import { M, cyl, mat, metal, pipe, rbox } from '@site/three/parts.js';
import { DRONE, leanFor, windForce } from './model.mjs';
import { PALETTE, lesson } from '../lib/scene.mjs';

/* the drone looks into the wind, which comes from the right */
const RAD = Math.PI / 180, N = .115, R = 6.1, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
lesson({
  size: 11.6, cameras: { hero: { position: [6.5, 5.2, 24], target: [.2, 1.75, 0] } },
  make({ stage, THREE, part }) {
    const drone = makeDrone({ ...PALETTE }), move = drone.userData, craft = new THREE.Group(), root = new THREE.Group(); stage.root.add(root); craft.add(drone); root.add(craft);
    const box = new THREE.Box3().setFromObject(drone), size = box.getSize(new THREE.Vector3()), k = 6.6 / Math.max(size.x, size.z); drone.scale.setScalar(k);
    /* the triangle of forces above the drone */
    const arrow = (color, r) => { const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color }), rod = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 24).translate(0, .5, 0), m), tip = new THREE.Mesh(new THREE.ConeGeometry(r * 2.7, .42, 32).translate(0, -.21, 0), m); g.add(rod, tip); g.userData.long = l => { g.visible = l > .06; const t = Math.min(1, l / .5); tip.scale.setScalar(t); rod.scale.y = Math.max(.001, l - .36 * t); tip.position.y = l; }; return g; };
    const push = arrow(PALETTE.cap, .075), lift = arrow(0xdfe6e9, .05), side = arrow(0x4fc1b0, .075), from = .55; root.add(push, lift, side);
    /* how far it may lean */
    const dial = new THREE.Group(), arc = new THREE.Mesh(new THREE.TorusGeometry(R, .022, 8, 90, DRONE.maxLean * RAD), new THREE.MeshBasicMaterial({ color: 0x6d7a83 })), stop = new THREE.Mesh(new THREE.BoxGeometry(.07, .62, .07), new THREE.MeshBasicMaterial({ color: 0xe0564a })), zero = new THREE.Mesh(new THREE.BoxGeometry(.04, .4, .04), new THREE.MeshBasicMaterial({ color: 0x9aa6af })), needle = new THREE.Mesh(new THREE.SphereGeometry(.13, 24, 16), new THREE.MeshBasicMaterial({ color: PALETTE.cap }));
    arc.rotation.z = Math.PI / 2 - DRONE.maxLean * RAD; stop.position.set(R * Math.sin(DRONE.maxLean * RAD), R * Math.cos(DRONE.maxLean * RAD), 0); stop.rotation.z = -DRONE.maxLean * RAD; zero.position.y = R; dial.add(arc, stop, zero, needle); dial.position.y = -.35; root.add(dial);
    /* the wind */
    const COUNT = 80, streaks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, .022, .022), new THREE.MeshBasicMaterial({ color: 0x8fb9c4, transparent: true, opacity: .5, depthWrite: false }), COUNT), m4 = new THREE.Matrix4(), seed = Array.from({ length: COUNT }, (_, i) => [((i * 7919) % 1009) / 1009, ((i * 104729) % 997 / 997 - .42) * 9.5, ((i * 1301) % 503 / 503 - .75) * 9]);
    streaks.frustumCulled = false; root.add(streaks);
    const look = new THREE.Group(), blow = new THREE.Group(); root.add(look, blow);
    part('drone', craft, { accent: 'gold' }); part('push', push, { accent: 'gold', anchor: [0, 3, 0] }); part('lift', lift, { anchor: [0, 2, 0] }); part('against', side, { accent: 'teal', anchor: [0, .5, 0] }); part('limit', dial, { accent: 'ember', anchor: [R * Math.sin(DRONE.maxLean * RAD), R * Math.cos(DRONE.maxLean * RAD), 0] }); part('wind', streaks); part('camera', look, { accent: 'teal' }); part('source', blow);

    const q = new THREE.Quaternion(), axis = new THREE.Vector3(0, 0, 1); let lean = 0, clock = 0, flow = 0, x = 0, vx = 0, lost = 0, key = '';
    return {
      update(dt, sim, _params, _step, still) {
        const nk = `${sim.wind}|${sim.gust}|${sim.way}`; if (nk !== key) { key = nk; x = vx = lost = 0; clock = 0; }
        clock += dt; const swell = sim.gust ? .5 * (1 - Math.cos(2 * Math.PI * clock / 4.5)) : 0, air = sim.steady + sim.gust * swell, want = leanFor(air), held = Math.min(want, DRONE.maxLean);
        lean += (held - lean) * Math.min(1, dt * 5);
        const short = windForce(air) - DRONE.mass * DRONE.g * Math.tan(DRONE.maxLean * RAD);
        /* more wind than it can lean against: it is carried away, and the scene begins again */
        if (short > 0 || lost) { lost += dt; vx -= Math.max(.8, short) * dt * 1.4; x += vx * dt; if (x < -12) { x = vx = lost = 0; clock = 0; } }
        const a = lean * RAD, W = DRONE.mass * DRONE.g, bob = still ? 0 : Math.sin(clock * 1.7) * .04; craft.rotation.z = -a; craft.position.set(x, bob, 0);
        q.setFromAxisAngle(axis, a); move.look?.(q); move.spin(440 * Math.sqrt(1 / Math.cos(a)), dt); move.lights?.(clock);
        const up = W * N, across = W * Math.tan(a) * N; lift.position.set(x, from + bob, 0); lift.userData.long(up); side.position.set(x, from + bob + up, 0); side.rotation.z = -Math.PI / 2; side.userData.long(across); push.position.set(x, from + bob, 0); push.rotation.z = -a; push.userData.long(Math.hypot(up, across));
        needle.position.set(R * Math.sin(a), R * Math.cos(a), 0); dial.position.x = x; look.position.set(x + 1.55, -.75, 0); blow.position.set(6.3, 1.9, 0);
        flow = (flow + dt * air * .02) % 1; streaks.material.opacity = clamp(air / 16, 0, .62); streaks.visible = air > .5; seed.forEach(([p, y, z], i) => { m4.makeScale(.25 + air * .11, 1, 1).setPosition(13 - ((p + flow * (1 + i % 4 * .2)) % 1) * 26, y, z); streaks.setMatrixAt(i, m4); }); streaks.instanceMatrix.needsUpdate = true;
      }
    };
  }
});
