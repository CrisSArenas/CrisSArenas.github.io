// An electric motor on its foot, with the front bearing cut open: housing with cooling fins, terminal box, fan cover,
// shaft, and a ball bearing whose balls really roll. One unit is 60 mm. The shaft lies along x.
import * as THREE from 'three';
import { G, M, at, bake, cyl, ext, mat, metal, pipe, rbox, screws, turned } from '../parts.js';

// a turned part with a wedge taken out, and the two cut faces closed
function open(pts, m, from, len, seg = 96) {
  const v = pts.map(([r, y]) => new THREE.Vector2(r, y)), two = m.clone();
  two.side = THREE.DoubleSide;
  const g = G(M(new THREE.LatheGeometry(v, seg, from, len), two)), face = new THREE.ShapeGeometry(new THREE.Shape(v));
  for (const a of [from, from + len]) g.add(M(face, two, [0, 0, 0], [0, a - Math.PI / 2, 0]));
  return g;
}

export const BALLS = 8;
export function makeMotor({ shell = 0xe8edef, cap = 0xc8a66b, dark = 0x46515b } = {}) {
  const S = mat(shell, { roughness: 0.4 }), C = mat(cap, { roughness: 0.38 }), D = mat(dark, { roughness: 0.55 });
  const A = metal(0xcfd4d8, 0.24), B = metal(0x99a1a8, 0.34), F = metal(0xe6eaed, 0.12), K = mat(0x15181b, { roughness: 0.7 });
  const X = (o) => at(G(o), [0, 0, 0], [0, 0, -Math.PI / 2]), fixed = new THREE.Group();

  // body with cooling fins that run along it
  fixed.add(X(M(turned([[0, -2.1], [1.32, -2.1, 0.06], [1.32, 1.3, 0.05], [1.2, 1.3], [1.2, 1.25], [0, 1.25]]), S)));
  const fin = new THREE.Shape();
  fin.moveTo(-0.035, 0); fin.lineTo(-0.02, 0.3); fin.lineTo(0.02, 0.3); fin.lineTo(0.035, 0); fin.closePath();
  const finGeo = ext(fin, 2.9, 0.008, 4);
  for (let i = 0; i < 40; i++) {
    const a = i / 40 * Math.PI * 2;
    if (Math.sin(a) > 0.9 || Math.sin(a) < -0.86) continue;
    const f = M(finGeo, S);
    f.rotation.set(0, Math.PI / 2, 0);
    fixed.add(at(G(at(G(f), [-0.4, 1.3, 0])), [0, 0, 0], [a - Math.PI / 2, 0, 0]));
  }
  // terminal box, name plate, feet
  fixed.add(M(rbox(1.25, 0.62, 1.05, 0.07), S, [-0.45, 1.66, 0]), M(rbox(1.17, 0.05, 0.97, 0.02), C, [-0.45, 1.985, 0]));
  fixed.add(at(G(screws(4, 0.62, 0.05, A, 0)), [-0.45, 2.02, 0], [0, 0.72, 0]), M(cyl(0.16, 0.3, 0.03), D, [-0.45, 1.62, 0.62], [Math.PI / 2, 0, 0]), M(pipe(0.12, 0.08, 0.1, 0.01), K, [-0.45, 1.62, 0.8], [Math.PI / 2, 0, 0]));
  fixed.add(M(rbox(1.0, 0.42, 0.02, 0.005), B, [-0.5, 0.42, 1.63], [-0.26, 0, 0]));
  for (const x of [-1.5, 0.7]) for (const z of [-1, 1]) fixed.add(M(rbox(0.62, 0.16, 0.95, 0.04), S, [x, -1.62, z * 1.02]), M(rbox(0.2, 0.62, 0.62, 0.05), S, [x, -1.36, z * 0.82]), M(cyl(0.12, 0.12, 0.02, 6), A, [x, -1.5, z * 1.26]));
  fixed.add(M(rbox(3.5, 0.14, 3.2, 0.04), D, [-0.4, -1.77, 0]));
  // fan cover at the back, with its grille
  fixed.add(X(M(turned([[1.36, -2.95], [1.5, -2.85, 0.1], [1.5, -2.0, 0.03], [1.44, -2.0], [1.44, -2.8, 0.08], [1.3, -2.88]]), D)));
  for (let i = 0; i < 6; i++) fixed.add(X(M(pipe(1.4 - i * 0.22, 1.33 - i * 0.22, 0.05, 0.01), D, [0, -2.9, 0])));
  for (let i = 0; i < 4; i++) fixed.add(at(G(M(rbox(0.045, 2.8, 0.06, 0.01), D)), [-2.9, 0, 0], [i * Math.PI / 4, 0, 0]));

  // front shield with the seat of the bearing; a wedge toward the viewer is open
  const from = Math.PI * 0.02, len = Math.PI * 1.42;
  fixed.add(X(open([[0.98, 1.3], [1.36, 1.3], [1.36, 1.5], [1.22, 1.62], [1.16, 2.16], [0.98, 2.16], [0.98, 1.3]], S, from, len)));
  // outer ring of the bearing
  const outer = X(open([[0.82, 1.52], [0.97, 1.52], [0.97, 2.0], [0.82, 2.0], [0.82, 1.9], [0.86, 1.84], [0.875, 1.76], [0.86, 1.68], [0.82, 1.62], [0.82, 1.52]], A, from, len, 128));
  fixed.add(outer);
  // vibration sensor on the housing, with a teal light and its cable
  const sensor = G(M(cyl(0.2, 0.26, 0.03, 6), A), M(cyl(0.17, 0.2, 0.03), D, [0, 0.2, 0]), M(cyl(0.045, 0.03, 0.005), new THREE.MeshStandardMaterial({ color: 0x4fc1b0, emissive: 0x4fc1b0, emissiveIntensity: 1.5 }), [0.09, 0.31, 0]));
  fixed.add(at(sensor, [1.42, 1.5, 0], [0, 0, -0.35]));
  bake(fixed);

  // the part that turns: shaft with keyway, inner ring, fan
  const rotor = new THREE.Group();
  rotor.add(X(M(turned([[0, -2.6], [0.24, -2.6, 0.02], [0.24, -2.1], [0.46, -2.1], [0.46, 2.12, 0.02], [0.38, 2.12, 0.02], [0.38, 3.35, 0.05], [0, 3.35]]), F)), M(rbox(0.75, 0.13, 0.16, 0.04), B, [2.82, 0.37, 0]));
  rotor.add(X(M(turned([[0.46, 1.52], [0.62, 1.52, 0.015], [0.62, 1.62], [0.585, 1.68], [0.57, 1.76], [0.585, 1.84], [0.62, 1.9], [0.62, 2.0, 0.015], [0.46, 2.0]], 128), A)));
  for (let i = 0; i < 9; i++) rotor.add(at(G(M(rbox(0.36, 0.9, 0.05, 0.015), D, [0, 0.72, 0], [0, 0.5, 0])), [-2.5, 0, 0], [i / 9 * Math.PI * 2, 0, 0]));
  bake(rotor);

  // balls and their cage
  const cage = new THREE.Group(), balls = [], ring = metal(0xc79a4c, 0.32);
  for (let i = 0; i < BALLS; i++) {
    const a = i / BALLS * Math.PI * 2, b = M(new THREE.SphereGeometry(0.146, 40, 28), F, [1.76, 0.722 * Math.cos(a), 0.722 * Math.sin(a)]);
    balls.push(b);
    cage.add(b);
  }
  cage.add(X(M(pipe(0.755, 0.69, 0.03, 0.006, 96), ring, [0, 1.76 - 0.14, 0])), X(M(pipe(0.755, 0.69, 0.03, 0.006, 96), ring, [0, 1.76 + 0.14, 0])));

  // damage: a rough dark spot that can sit on the outer or on the inner ring, and a weight that puts the rotor out of balance
  const rough = mat(0x2a1410, { roughness: 0.95, clearcoat: 0 }), chipGeo = new THREE.IcosahedronGeometry(1, 2), pos = chipGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) { const k = 0.72 + 0.4 * Math.abs(Math.sin(i * 12.9898) * 43758.5453 % 1); pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) * k, pos.getZ(i) * k); }
  chipGeo.computeVertexNormals();
  const spotOuter = M(chipGeo, rough), spotInner = M(chipGeo, rough), weight = M(rbox(0.2, 0.26, 0.42, 0.04), mat(0xb5483a, { roughness: 0.5 }), [3.0, 0.5, 0]);
  rotor.add(spotInner, weight);
  const g = G(fixed, rotor, cage, spotOuter);

  const setDamage = (kind, amount) => {
    const s = 0.05 + 0.12 * amount;
    spotOuter.visible = kind === 'outer'; spotInner.visible = kind === 'inner'; weight.visible = kind === 'imbalance';
    spotOuter.scale.set(s * 1.3, s * 0.3, s); spotOuter.position.set(1.76, -0.866 * Math.cos(0.42), 0.866 * Math.sin(0.42)); spotOuter.rotation.x = -0.42;
    spotInner.scale.set(s * 1.3, s * 0.3, s); spotInner.position.set(1.76, 0.578, 0);
    weight.scale.setScalar(0.6 + 0.6 * amount);
  };
  // the cage turns slower than the shaft, and the balls roll between the rings
  const turn = (angle, slow) => {
    rotor.rotation.x = -angle;
    cage.rotation.x = -angle * slow;
    balls.forEach((b) => { b.rotation.x = angle * 2.1; });
  };
  setDamage('healthy', 0);
  g.userData = { turn, setDamage, fixed, rotor, sensor: [1.42, 1.5, 0], bearing: [1.76, 0, 0] };
  return g;
}
