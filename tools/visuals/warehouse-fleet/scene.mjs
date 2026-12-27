import { makeRobots, makeShelves } from '@site/three/models/warehouse.js';
import { M, mat, rbox } from '@site/three/parts.js';
import { FLOOR, booking } from './model.mjs';
import { lesson } from '../lib/scene.mjs';

const S = .75, TEAL = 0x4fc1b0, GOLD = 0xd3ac66, RED = 0xe0564a, N = FLOOR.cells;
lesson({
  size: 9.4, cameras: { hero: { position: [15.5, 12.5, 21], target: [3, 1.35, 3.2] }, tall: { position: [15.5, 13.5, 21], target: [3, 1.5, 3.2] } },
  make({ stage, THREE, part }) {
    const root = new THREE.Group(); root.position.set(0, -.6, 0); stage.root.add(root);
    /* the floor: one-meter squares, the shared one marked */
    const floor = new THREE.Group(), slab = mat(0x222a30, { roughness: .82, clearcoat: 0 }), line = new THREE.MeshBasicMaterial({ color: 0x5d6a73, transparent: true, opacity: .55 });
    floor.add(M(rbox(N + .5, .24, N + .5, .08), slab, [3, -.125, 3]));
    for (let i = 0; i <= N; i++) { const a = new THREE.Mesh(new THREE.BoxGeometry(N, .004, .016), line), b = new THREE.Mesh(new THREE.BoxGeometry(.016, .004, N), line); a.position.set(3, .001, i - .5); b.position.set(i - .5, .001, 3); floor.add(a, b); }
    const crossing = new THREE.Group(), sign = new THREE.Mesh(new THREE.PlaneGeometry(.94, .94).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: .4 })); sign.position.set(3, .006, 3); crossing.add(sign);
    const robots = makeRobots(2), R = robots.userData, shelves = makeShelves(10), L = shelves.userData, spots = [[0, 0], [1, 0], [5, 0], [6, 0], [0, 1], [1, 1], [5, 1], [6, 1], [0, 6]];
    spots.forEach(([x, z], i) => L.set(i + 1, x, z, 0)); R.color(0, TEAL); R.color(1, GOLD);
    robots.traverse(o => { o.frustumCulled = false; }); shelves.traverse(o => { o.frustumCulled = false; });
    /* bookings: a block above each square, as tall as the time it is booked */
    const box = new THREE.BoxGeometry(.96, 1, .96).translate(0, .5, 0), rim = new THREE.EdgesGeometry(box), blocks = (n, color, opacity) => { const g = new THREE.Group(); for (let i = 0; i < n; i++) { const b = new THREE.Group(); b.add(new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false })), new THREE.LineSegments(rim, new THREE.LineBasicMaterial({ color, transparent: true, opacity: .95 }))); g.add(b); } return g; };
    const first = blocks(N, TEAL, .2), second = blocks(N, GOLD, .22), conflict = blocks(1, RED, .72); conflict.children[0].children[0].scale.set(1.02, 1, 1.02); conflict.children[0].children[0].renderOrder = 5;
    root.add(floor, crossing, robots, shelves, first, second, conflict);
    part('floor', floor); part('crossing', crossing, { accent: 'gold', anchor: [3.4, 0, 3] }); part('robots', robots, { accent: 'teal' }); part('shelves', shelves);
    part('first', first, { accent: 'teal' }); part('second', second, { accent: 'gold' }); part('conflict', conflict, { accent: 'ember' });
    /* labels ride on the blocks they name */
    const tops = ['first_top', 'second_top', 'red_mark'].map(id => { const g = new THREE.Group(); root.add(g); part(id, g); return g; });

    const show = (b, x, z, t0, t1, now) => { const y0 = Math.max(0, t0 - now) * S, y1 = (t1 - now) * S; b.visible = y1 - y0 > .01; if (b.visible) { b.position.set(x, y0 + .004, z); b.scale.set(1, y1 - y0, 1); } };
    let t = -1.4, was = -1, glow = 0, clock = 0;
    return {
      update(dt, sim) {
        const wait = sim.wait ?? 0, m = sim.margin ?? .15; clock += dt;
        if (wait !== was) { was = wait; t = -1.4; }
        t += dt; const stop = sim.touches ? sim.touchExact : Infinity, end = sim.touches ? stop + 2.6 : wait + N + .8; if (t > end) t = -1.4;
        const now = Math.max(0, Math.min(t, stop)), ax = Math.min(N - 1, now), bz = N - 1 - Math.min(N - 1, Math.max(0, now - wait)), hit = t > stop;
        R.set(0, ax, 3, 0, 1); R.set(1, 3, bz, Math.PI / 2, 0); L.set(0, ax, 3, 1);
        R.color(0, hit ? RED : TEAL); R.color(1, hit ? RED : GOLD); R.done();
        for (let k = 0; k < N; k++) { show(first.children[k], k, 3, ...booking(k, 0, m), now); show(second.children[k], 3, N - 1 - k, ...booking(k, wait, m), now); }
        const a = booking(FLOOR.cross, 0, m), b = booking(FLOOR.cross, wait, m); show(conflict.children[0], 3, 3, Math.max(a[0], b[0]), sim.free ? -99 : Math.min(a[1], b[1]), now);
        tops[0].position.set(N - 1, Math.max(.3, (booking(N - 1, 0, m)[1] - now) * S), 3); tops[1].position.set(3, Math.max(.3, (booking(N - 1, wait, m)[1] - now) * S), 0);
        const red = conflict.children[0]; tops[2].position.set(3.5, red.visible ? red.position.y + red.scale.y * .55 : .1, 3.2);
        glow += ((hit ? 1 : 0) - glow) * Math.min(1, dt * 6); sign.material.color.set(hit ? RED : GOLD); sign.material.opacity = .34 + .2 * Math.sin(clock * 2.4) * (1 - glow) + .4 * glow;
      }
    };
  }
});
