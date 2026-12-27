import { makeDrone } from '@site/three/models/drone.js';
import { PALETTE, lesson } from '../lib/scene.mjs';

/* seen from behind and above: left is left, and the nose points away */
const PLACES = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]], ARM = [.41, .37], TALL = 3.5;
lesson({
  size: 10.4, floor: { y: -2.7, radius: 4.6 },
  cameras: { hero: { position: [-17, 11.5, 5.5], target: [0, .75, 0] } },
  make({ stage, THREE, part }) {
    const drone = makeDrone({ ...PALETTE }), move = drone.userData, craft = new THREE.Group(), K = 8.2; stage.root.add(craft); craft.add(drone);
    /* the drone model stands on its rotors: scale it so that they sit at the real arm lengths */
    const probe = move.rotors[0].r.position, k = K * ARM[0] / Math.abs(probe.x); drone.scale.setScalar(k); const spots = move.rotors.map(({ r }) => r.position.clone().multiplyScalar(k));
    const pulls = new THREE.Group(), rings = new THREE.Group(); craft.add(pulls, rings);
    const arrows = spots.map(p => { const m = new THREE.MeshBasicMaterial({ color: 0x4fc1b0 }), g = new THREE.Group(), rod = new THREE.Mesh(new THREE.CylinderGeometry(.075, .075, 1, 24).translate(0, .5, 0), m), tip = new THREE.Mesh(new THREE.ConeGeometry(.21, .46, 32), m), most = new THREE.Mesh(new THREE.TorusGeometry(.3, .018, 8, 40).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x6d7a83 })); most.position.y = TALL; const line = new THREE.Mesh(new THREE.CylinderGeometry(.011, .011, TALL, 8).translate(0, TALL / 2, 0), most.material); g.add(rod, tip, most, line); g.position.copy(p); pulls.add(g); return { g, rod, tip, m }; });
    /* which way each propeller turns: three arcs with a point, on a ring that turns the same way */
    const turners = spots.map((p, i) => { const way = -PLACES[i][2], g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: way > 0 ? 0xd3ac66 : 0xaebcc6, transparent: true, opacity: .95 }), R = 1.98; for (let j = 0; j < 3; j++) { const a = j * Math.PI * 2 / 3, arc = new THREE.Mesh(new THREE.TorusGeometry(R, .026, 8, 40, 1.35).rotateX(-Math.PI / 2), m), cone = new THREE.Mesh(new THREE.ConeGeometry(.1, .3, 20).rotateX(Math.PI / 2), m); arc.rotation.y = a; const e = way > 0 ? a + 1.35 : a; cone.position.set(R * Math.cos(e), 0, -R * Math.sin(e)); cone.rotation.y = e + (way > 0 ? Math.PI : 0); g.add(arc, cone); } g.position.copy(p).add(new THREE.Vector3(0, .05, 0)); rings.add(g); return { g, way }; });
    const marks = ['left', 'right', 'diagonal', 'strongest'].map(id => { const g = new THREE.Group(); craft.add(g); return [id, g]; });
    part('drone', drone, { accent: 'gold' }); part('pulls', pulls); part('rings', rings); for (const [id, g] of marks) part(id, g);

    const now = [.4, .4, .4, .4]; let roll = 0, pitch = 0, yaw = 0, y = 0, clock = 0; const calm = new THREE.Color(0x4fc1b0), top = new THREE.Color(0xe0564a);
    return {
      update(dt, sim, _p, _s, still) {
        clock += dt; const e = Math.min(1, dt * 4), m = sim.motors ?? now; for (let i = 0; i < 4; i++) now[i] += (m[i] - now[i]) * e;
        arrows.forEach(({ rod, tip, m: paint }, i) => { const l = Math.max(.02, now[i] * TALL); rod.scale.y = Math.max(.01, l - .4); tip.position.y = l - .23; tip.scale.setScalar(Math.min(1, l / .5)); paint.color.lerpColors(calm, top, Math.max(0, Math.min(1, (now[i] - .93) / .06))); });
        roll += ((sim.gotRoll ?? 0) * 1.25 - roll) * e; pitch += ((sim.gotPitch ?? 0) * 1.25 - pitch) * e;
        /* it turns slowly enough to watch, and comes back to the start when nobody asks for a turn */
        const rate = (sim.gotYaw ?? 0) * 5; if (Math.abs(rate) > .01) yaw += rate * dt; else yaw += (Math.round(yaw / (2 * Math.PI)) * 2 * Math.PI - yaw) * e * .6;
        y += (Math.max(-1.2, Math.min(1.1, ((sim.gotLift ?? 40) - 40) / 22)) - y) * e * .5;
        craft.rotation.set(0, 0, 0); craft.rotateY(yaw); craft.rotateX(roll); craft.rotateZ(-pitch); craft.position.y = y * .55 + (still ? 0 : Math.sin(clock * 1.6) * .04);
        move.spin(now.map(s => 180 + 420 * Math.sqrt(s)), dt); move.lights?.(clock); turners.forEach(({ g, way }) => { g.rotation.y += way * dt * 1.5; });
        const tipOf = (i, share = 1) => new THREE.Vector3(spots[i].x, spots[i].y + now[i] * TALL * share, spots[i].z), best = now.indexOf(Math.max(...now));
        marks[0][1].position.copy(tipOf(3, .8)); marks[1][1].position.copy(tipOf(0, .8)); marks[2][1].position.copy(tipOf(0, .8)); marks[3][1].position.copy(tipOf(best, .95));
      }
    };
  }
});
