// A four-legged robot, designed for this site: two hip modules joined by a slim battery spine. Every leg has two hip motors and a knee motor.
// Units: 1 = 100 mm. The joints are where the simulation has them: see systems/four-legged-robot/leg.ts.
import * as THREE from 'three';
import { G, M, at, bake, cyl, ext, mat, metal, pipe, rbox, turned } from '../parts.js';
const HIP = [3.1, 0, 0.9], SIDE = 1.2, THIGH = 3.1, SHANK = 3.2, FOOT = 0.28, Z = Math.PI / 2;
const poly = (pts) => {
  const s = new THREE.Shape();
  pts.forEach((p, i) => (i ? (p.length === 4 ? s.quadraticCurveTo(...p) : s.lineTo(...p)) : s.moveTo(...p)));
  return s;
};
function makeDog({ shell = 0xe8edef, cap = 0xc8a66b, dark = 0x46515b, seam = 0x4fc1b0, pose = [0, -0.79, 1.57] } = {}) {
  const S = mat(shell, { roughness: 0.38 }), C = mat(cap, { roughness: 0.36 }), D = mat(dark, { roughness: 0.52 }), K = mat(0x1b2024, { roughness: 0.6, clearcoat: 0.1 }), A = metal(0xc3c8cd, 0.3), B = metal(0x7b848c, 0.4), R = mat(0x121517, { roughness: 0.92, clearcoat: 0 });
  const L = new THREE.MeshPhysicalMaterial({ color: 0x07090b, roughness: 0.07, clearcoat: 1 }), T = new THREE.MeshStandardMaterial({ color: seam, emissive: seam, emissiveIntensity: 0.8, roughness: 0.4 });
  const dog = new THREE.Group(), body = new THREE.Group(), legs = [];
  dog.add(body);

  // plain rings and bolts: small parts seen from far away do not need rounded edges
  const fin = pipe(0.6, 0.54, 0.05, 0, 48), bolt = new THREE.CylinderGeometry(0.035, 0.035, 0.035, 10).rotateX(Z);

  // ---- the spine: battery, cooling ribs, a light line on each side, two rails for tools
  body.add(M(ext(poly([[-2.3, -0.42], [2.3, -0.42], [2.3, 0.5], [2.1, 0.72], [-2.1, 0.72], [-2.3, 0.5]]), 1.3, 0.1, 8), S, [0, 0.06, 0]));
  body.add(M(rbox(4.3, 0.5, 1.24, 0.08, 2), K, [0, -0.55, 0]));
  for (let i = 0; i < 13; i++) body.add(M(rbox(0.09, 0.42, 1.4, 0.03, 1), B, [-1.56 + i * 0.26, -0.6, 0]));
  body.add(M(rbox(3.4, 0.16, 1.02, 0.06, 2), D, [0, -0.9, 0]));
  for (const s of [-1, 1]) {
    body.add(M(rbox(3.3, 0.05, 0.03, 0.012, 2), T, [0, 0.2, s * 0.755]));
    body.add(M(rbox(3.9, 0.12, 0.16, 0.04, 2), D, [0, 0.95, s * 0.44]));
    for (const x of [-1.7, -0.85, 0, 0.85, 1.7]) body.add(M(new THREE.CylinderGeometry(0.045, 0.045, 0.05, 6), A, [x, 1.02, s * 0.44]));
  }
  body.add(M(rbox(1.15, 0.06, 0.5, 0.02, 2), D, [-0.8, 0.9, 0]), M(cyl(0.12, 0.09, 0.02), C, [1.2, 0.9, 0]));

  // ---- two hip modules, the front one with the sensors
  for (const e of [1, -1]) {
    const m = new THREE.Group();
    m.add(M(ext(poly([[-0.95, -0.62], [0.62, -0.62], [1.02, -0.2], [1.02, 0.18, ], [0.6, 0.72], [-0.95, 0.72]]), 1.18, 0.16, 10), S, [0, 0.02, 0]));
    m.add(M(rbox(1.7, 0.1, 1.05, 0.04, 2), D, [-0.05, -0.8, 0]), M(rbox(0.05, 1.36, 1.44, 0.02, 1), D, [-1.08, 0.06, 0]));
    // the sideways motors lie along the body, one on each side
    for (const s of [-1, 1]) {
      const y = 0, z = s * 0.9;
      m.add(M(turned([[0, -0.86], [0.5, -0.86, 0.05], [0.56, -0.78, 0.04], [0.56, 0.62, 0.05], [0.5, 0.72, 0.03], [0, 0.72]], 48), D, [0, y, z], [0, 0, -Z]));
      for (const x of [-0.5, -0.36, -0.22, 0.22, 0.36]) m.add(M(fin, K, [x, y, z], [0, 0, -Z]));
      m.add(M(turned([[0, 0], [0.42, 0], [0.42, 0.06, 0.03], [0.3, 0.12, 0.04], [0, 0.12]], 48), C, [0.72, y, z], [0, 0, -Z]));
    }
    m.position.x = e * HIP[0];
    if (e < 0) m.rotation.y = Math.PI;
    body.add(m);
  }
  const front = HIP[0] + 1.1;
  // a dark glass band with two depth cameras behind it, and a small turning scanner on top
  body.add(M(rbox(0.16, 0.34, 1.06, 0.07), L, [front + 0.06, 0.02, 0]), M(rbox(0.06, 0.035, 0.8, 0.012, 2), T, [front + 0.1, -0.24, 0]));
  for (const z of [-0.34, 0.34]) body.add(M(cyl(0.1, 0.05, 0.015, 40), B, [front + 0.13, 0.03, z], [0, 0, Z]), M(cyl(0.068, 0.06, 0.02, 40), L, [front + 0.135, 0.03, z], [0, 0, Z]));
  body.add(M(turned([[0, 0], [0.46, 0, 0.03], [0.42, 0.12, 0.04], [0.33, 0.14, 0.02], [0.33, 0.4, 0.01], [0.39, 0.42, 0.03], [0.39, 0.5, 0.06], [0, 0.52]], 48), D, [2.75, 0.88, 0]), M(pipe(0.345, 0.3, 0.2, 0.01), L, [2.75, 1.15, 0]));
  body.add(M(rbox(0.05, 0.3, 0.7, 0.02, 2), K, [-front - 0.02, 0.05, 0]), M(rbox(0.04, 0.04, 0.5, 0.012, 2), T, [-front - 0.04, 0.05, 0]));

  // ---- legs
  const thighPlate = ext(poly([[-0.52, 0.12], [-0.5, -0.5, -0.3, -1.25], [-0.2, -2.7], [-0.16, -3.32, 0.02, -3.36], [0.24, -3.32, 0.25, -2.95], [0.32, -1.5], [0.6, -0.6, 0.56, 0.12], [0.44, 0.62, 0.02, 0.62], [-0.42, 0.62, -0.52, 0.12]]), 0.2, 0.07, 28);
  const inlay = ext(poly([[-0.14, -1.05], [-0.09, -2.45], [0.1, -2.45], [0.2, -1.05], [0.04, -0.86, -0.14, -1.05]]), 0.05, 0.02, 12);
  const shin = turned([[0, 0.2], [0.2, 0.16, 0.05], [0.235, -0.3, 0.2], [0.15, -1.3, 0.4], [0.115, -2.86, 0.1], [0.115, -2.98], [0, -2.98]], 32).scale(1.12, 1, 0.8);
  [[1, -1], [1, 1], [-1, -1], [-1, 1]].forEach(([e, s]) => {
    // moves with the sideways motor
    const hip = at(new THREE.Group(), [e * HIP[0], 0, s * HIP[2]]);
    hip.add(M(rbox(1.22, 0.98, 0.3, 0.12, 3), D, [0, 0, s * 0.6]), M(rbox(1.36, 0.42, 0.62, 0.1, 2), D, [0, 0, s * 0.42]));
    hip.add(M(turned([[0, 0.5], [0.6, 0.5, 0.05], [0.68, 0.6, 0.05], [0.68, 0.96, 0.05], [0, 0.96]], 56), D, [0, 0, 0], [s * Z, 0, 0]));
    hip.add(M(pipe(0.7, 0.6, 0.06, 0, 56), T, [0, 0, s * 0.62], [Z, 0, 0]));
    // moves with the thigh motor
    const thigh = at(new THREE.Group(), [0, 0, s * SIDE]);
    thigh.add(M(thighPlate, S, [0, 0, 0]), M(inlay, D, [0, 0, s * 0.17]));
    thigh.add(M(turned([[0, 0], [0.45, 0], [0.45, 0.08, 0.03], [0.36, 0.15, 0.05], [0, 0.15]], 48), C, [0, 0, s * 0.16], [s * Z, 0, 0]));
    for (let i = 0; i < 6; i++) thigh.add(M(bolt, A, [0.51 * Math.cos(i * 1.0472), 0.51 * Math.sin(i * 1.0472), s * 0.18]));
    thigh.add(M(cyl(0.29, 0.62, 0.05, 40), D, [0, -THIGH, -s * 0.06], [Z, 0, 0]), M(turned([[0, 0], [0.2, 0], [0.2, 0.05, 0.02], [0, 0.07]], 32), C, [0, -THIGH, s * 0.25], [s * Z, 0, 0]));
    // moves with the knee motor
    const shank = at(new THREE.Group(), [0, -THIGH, 0]);
    shank.add(M(shin, D), M(cyl(0.24, 0.17, 0, 36), D, [0, 0, 0], [Z, 0, 0]));
    shank.add(M(pipe(0.15, 0.1, 0.12, 0, 28), B, [0, -2.9, 0]), M(new THREE.SphereGeometry(FOOT, 32, 20), R, [0, -SHANK, 0]), M(pipe(0.285, 0.2, 0.05, 0, 32), B, [0, -SHANK + 0.1, 0]));
    thigh.add(shank);
    hip.add(thigh);
    body.add(hip);
    legs.push([hip, thigh, shank]);
  });
  // one mesh for each material and moving part
  for (const [hip, thigh, shank] of legs) { bake(shank); bake(thigh, [shank]); bake(hip, [thigh]); }
  bake(body, legs.map((l) => l[0]));

  // joint angles in the order of the simulation: sideways (outward), thigh, knee, for each leg
  const set = (q) => legs.forEach(([hip, thigh, shank], i) => {
    hip.rotation.x = (i % 2 ? -1 : 1) * q[3 * i];
    thigh.rotation.z = q[3 * i + 1];
    shank.rotation.z = q[3 * i + 2];
  });
  set([0, 1, 2, 3].flatMap(() => pose));
  Object.assign(dog.userData, { set, legs, body });
  // without a simulation it simply stands on the ground
  body.position.y = THIGH * Math.cos(pose[1]) + SHANK * Math.cos(pose[1] + pose[2]) + FOOT;
  return dog;
}
export {
  makeDog
};
