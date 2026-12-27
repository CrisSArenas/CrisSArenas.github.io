import { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { BALLS, makeMotor } from '@site/three/models/motor.js';
import { PALETTE, lesson } from '../lib/scene.mjs';

const N = 420, WIDE = 2.5, SECONDS = 4;
lesson({
  size: 6, floor: { y: -1.86, radius: 4.4 },
  cameras: { hero: { position: [8.4, 3.6, 9], target: [.1, -.02, 0] }, bearing: { position: [12.6, 2.5, 4.2], target: [1.76, .02, -.5] } },
  make({ stage, THREE, part }) {
    const motor = makeMotor(PALETTE), { fixed, rotor, turn, setDamage } = motor.userData, cage = motor.children[2], spot = motor.children[3], pit = new THREE.Group();
    motor.add(pit); pit.add(spot); stage.root.add(motor);
    setDamage('outer', .6);
    part('body', fixed, { accent: 'teal', anchor: [1.5, 1.86, 0] }); part('shaft', rotor, { accent: 'gold', anchor: [2.75, 0, 0] });
    part('balls', cage, { accent: 'gold', anchor: [1.76, 0, 0] }); part('pit', pit, { accent: 'gold', anchor: [2.1, -1.04 * Math.cos(.42), 1.04 * Math.sin(.42)] });
    /* the balls travel around, so their label points at a place they pass */
    const mark = new THREE.Group(); mark.position.set(1.95, .3, .66); motor.add(mark); part('ball_path', mark, { accent: 'gold' });
    const trace = new THREE.Group(), teal = new LineMaterial({ color: 0x4fc1b0, linewidth: .034, worldUnits: true }), quiet = new LineMaterial({ color: 0x5b6670, linewidth: .012, worldUnits: true }), at = i => (i / (N - 1) - .5) * WIDE;
    const pts = new Float32Array(N * 3), line = new Line2(new LineGeometry(), teal), base = new Line2(new LineGeometry(), quiet);
    for (let i = 0; i < N; i++) pts[i * 3] = at(i);
    line.geometry.setPositions(pts); base.geometry.setPositions([-WIDE / 2, 0, 0, WIDE / 2, 0, 0]); line.frustumCulled = base.frustumCulled = false;
    trace.add(base, line); trace.rotation.y = Math.atan2(10.84, 4.2); stage.root.add(trace);
    part('trace', trace, { accent: 'teal', anchor: [0, .55, 0] });
    /* the knock runs through the steel */
    const wave = new THREE.Mesh(new THREE.TorusGeometry(1, .035, 12, 64), new THREE.MeshBasicMaterial({ color: 0x4fc1b0, transparent: true, depthWrite: false, depthTest: false })); wave.rotation.y = Math.PI / 2; wave.visible = false; wave.renderOrder = 9; motor.add(wave);

    const past = new Float32Array(N); let angle = 0, was = null, kind = '', ring = 0, phase = 0, age = 9, carry = 0, noise = 1;
    const knock = (load, y, z) => { ring = load; phase = 0; age = 0; wave.position.set(1.76, y, z); };
    return {
      update(dt, sim) {
        /* beside the motor on a wide screen, above it on a phone */
        const c0 = stage.renderer?.domElement ?? document.querySelector('canvas'); if (c0.clientWidth > c0.clientHeight) trace.position.set(1.76, .35, -3.15); else trace.position.set(1.76, 2.2, 0);
        const slow = sim.slow || 50, share = sim.cageExact ?? .38125, hit = (sim.damage ?? 0) / 100;
        if (kind !== sim.where) { kind = sim.where; was = null; }
        setDamage(kind, hit); spot.scale.multiplyScalar(1.7); angle += dt * (sim.speed ?? 40) / slow * 2 * Math.PI; turn(angle, share);
        const c = angle * share, met = kind === 'outer' ? c + Math.PI - .42 : kind === 'inner' ? angle - c : null;
        if (met !== null) {
          const n = Math.floor(met / (2 * Math.PI / BALLS));
          if (was !== null && n > was) kind === 'outer' ? knock(hit, -.866 * Math.cos(.42), .866 * Math.sin(.42)) : knock(hit * Math.max(.12, .5 - .62 * Math.cos(angle)), .6 * Math.cos(angle), -.6 * Math.sin(angle));
          was = n;
        }
        /* the last seconds of the vibration, newest on the right */
        carry += dt / SECONDS * N;
        while (carry >= 1) {
          carry--; const step = SECONDS / N; phase += step; noise = noise * 48271 % 2147483647;
          past.copyWithin(0, 1); past[N - 1] = ring * Math.exp(-phase / .13) * Math.sin(phase * 2 * Math.PI * 13) * .56 + (noise / 2147483647 - .5) * .035;
        }
        for (let i = 0; i < N; i++) pts[i * 3 + 1] = past[i];
        line.geometry.setPositions(pts);
        age += dt; wave.visible = age < .45 && kind !== 'healthy'; if (wave.visible) { wave.scale.setScalar(.12 + age * 1.5); wave.material.opacity = (1 - age / .45) * Math.min(1, .35 + ring); }
      }
    };
  }
});
