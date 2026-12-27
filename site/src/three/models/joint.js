// One joint of the arm, taken apart along its axis (local x). Every part is what a real joint module holds:
// cap, encoder board, brake, frameless motor (stator with copper windings, rotor with magnets), strain-wave gear
// (wave generator, flexspline, circular spline), crossed-roller bearing, output flange, housing.
import * as THREE from 'three';
import { G, M, at, bake, cyl, ext, gearShape, mat, metal, pipe, rbox, screws, turned } from '../parts.js';
const NAMES = ['Cap', 'Encoder', 'Brake', 'Rotor', 'Stator', 'Housing', 'Wave generator', 'Flexspline', 'Circular spline', 'Bearing', 'Output flange'];
// a turned part with a quarter taken out, and the two cut faces closed
function cutaway(pts, m, from, len) {
  const v = pts.map(([r, y]) => new THREE.Vector2(r, y)), face = new THREE.ShapeGeometry(new THREE.Shape(v)), g = G(M(new THREE.LatheGeometry(v, 72, from, len), m)), two = m.clone();
  two.side = THREE.DoubleSide;
  for (const a of [from, from + len]) g.add(M(face, two, [0, 0, 0], [0, a - Math.PI / 2, 0]));
  return g;
}
// the parts where they sit when the joint is closed, along its axis
const CLOSED = [-1.0, -0.86, -0.6, -0.1, -0.1, 0, 0.32, 0.56, 0.32, 1.06, 1.27];
function makeJoint({ cut = false, shell = 0xe9ebec, cap = 0xf0562b, dark = 0x22272c, gap = 1, mono = false } = {}) {
  const S = mat(shell, { roughness: 0.38 }), C = mat(cap, { roughness: 0.36 }), D = mat(dark, { roughness: 0.55 }), A = metal(0xccd1d6, 0.26), B = metal(0x858c93, 0.38), Cu = metal(0xc9713a, 0.3), Au = metal(0xd9a441, 0.3), P = mat(0x1d5a45, { roughness: 0.5 }), K = mat(0x16181b, { roughness: 0.6 });
  const FULL = Math.PI * 1.5, ring = (ro, ri, h) => [[ri, -h / 2], [ro, -h / 2], [ro, h / 2], [ri, h / 2], [ri, -h / 2]];
  const X = (o) => at(G(o), [0, 0, 0], [0, 0, -Math.PI / 2]), parts = [];
  parts.push([X(G(M(turned([[0, 0], [1.02, 0, 0.05], [1.02, 0.1, 0.05], [0.82, 0.19, 0.06], [0.74, 0.15, 0.03], [0, 0.15]]), C, [0, 0, 0], [Math.PI, 0, 0]), at(screws(6, 0.91, 0.055, A, 0.118), [0, 0, 0], [Math.PI, 0, 0]))), 0.2]);
  const chip = (x2, z, w, d, h = 0.05) => M(rbox(w, h, d, 0.008, 2), K, [x2, 0.055, z]);
  const pcb = G(M(pipe(0.86, 0.2, 0.05, 0.005), P));
  [[-0.5, 0.1, 0.24, 0.24], [0.42, -0.42, 0.3, 0.2], [0.4, 0.42, 0.16, 0.16], [-0.1, -0.6, 0.14, 0.22], [-0.2, 0.58, 0.2, 0.12], [0.62, 0.05, 0.1, 0.22]].forEach((c) => pcb.add(chip(...c)));
  for (let i = 0; i < 26; i++) {
    const a = i * 2.399, r = 0.3 + 0.5 * (i * 0.37 % 1);
    pcb.add(M(rbox(0.05, 0.03, 0.025, 0.004, 1), i % 3 ? A : Au, [r * Math.cos(a), 0.04, r * Math.sin(a)], [0, a, 0]));
  }
  pcb.add(M(pipe(0.34, 0.2, 0.03, 0.003), Au, [0, 0.035, 0]));
  parts.push([X(at(pcb, [0, 0, 0], [Math.PI, 0, 0])), 0.16]);
  parts.push([X(G(M(turned([[0.24, -0.16], [0.74, -0.16, 0.03], [0.74, 0.16, 0.03], [0.24, 0.16], [0.24, -0.16]]), B), M(pipe(0.75, 0.7, 0.05, 0.004), Cu, [0, 0, 0]), screws(3, 0.5, 0.045, A, -0.17), at(screws(3, 0.5, 0.045, A, 0.165), [0, 0, 0], [Math.PI, 0, 0]))), 0.34]);
  const mag = G(M(pipe(0.5, 0.24, 0.62, 0.02), B));
  for (let i = 0; i < 20; i++) {
    const a = i / 20 * 6.2832;
    mag.add(M(rbox(0.045, 0.5, 0.148, 0.012, 2), i % 2 ? A : metal(0x9aa2ab, 0.22), [0.52 * Math.cos(a), 0, 0.52 * Math.sin(a)], [0, -a, 0]));
  }
  parts.push([X(mag), 0.62]);
  const st = G(cut ? cutaway(ring(0.93, 0.8, 0.56), B, 0, FULL) : M(pipe(0.93, 0.8, 0.56, 0.012), B));
  for (let i = 0; i < 18; i++) {
    if (cut && i > 8.6 && i < 13.6) continue;
    const a = i / 18 * 6.2832, t = G(M(rbox(0.24, 0.5, 0.07, 0.008, 1), B, [0.7, 0, 0]), M(rbox(0.035, 0.54, 0.16, 0.01, 2), B, [0.585, 0, 0]));
    for (let j = 0; j < 6; j++) {
      const w = M(new THREE.TorusGeometry(0.06, 0.02, 10, 28), Cu, [0.63 + j * 0.034, 0, 0], [0, Math.PI / 2, 0]);
      w.scale.set(1.12, 5.1, 1);
      t.add(w);
    }
    t.rotation.y = a;
    st.add(t);
  }
  parts.push([X(st), 0.66]);
  const shellProfile = [[0.95, -0.95], [1.02, -0.95], [1.06, -0.92], [1.08, -0.87], [1.08, 0.87], [1.06, 0.92], [1.02, 0.95], [0.95, 0.95], [0.95, -0.95]];
  const housing = cut ? cutaway(shellProfile, S, 0, FULL) : G(M(turned([[0.95, -0.62], [1.02, -0.62, 0.03], [1.08, -0.54, 0.05], [1.08, 0.54, 0.05], [1.02, 0.62, 0.03], [0.95, 0.62], [0.95, -0.62]]), S), M(pipe(1.085, 1, 0.04, 0.004), D, [0, 0.3, 0]));
  parts.push([X(G(housing, M(turned([[0, 0], [0.34, 0, 0.03], [0.34, 0.36, 0.03], [0, 0.36]]), S, [0, 0, -1.02], [-Math.PI / 2, 0, 0]), M(pipe(0.27, 0.16, 0.1, 0.02), D, [0, 0, -1.4], [Math.PI / 2, 0, 0]))), 1.3]);
  const e = new THREE.Shape();
  for (let i = 0; i <= 90; i++) {
    const a = i / 90 * 6.2832, q = [0.5 * Math.cos(a), 0.45 * Math.sin(a)];
    i ? e.lineTo(...q) : e.moveTo(...q);
  }
  const hole = new THREE.Path();
  hole.absarc(0, 0, 0.17, 0, 6.2832);
  e.holes.push(hole);
  const wg = G(M(ext(e, 0.16, 0.015, 40), A, [0, 0, 0], [Math.PI / 2, 0, 0]));
  for (let i = 0; i < 26; i++) {
    const a = i / 26 * 6.2832;
    wg.add(M(new THREE.SphereGeometry(0.045, 20, 14), A, [0.555 * Math.cos(a), 0, 0.505 * Math.sin(a)]));
  }
  const race = M(pipe(0.63, 0.595, 0.12, 0.01), B);
  race.scale.set(1, 1, 0.92);
  wg.add(race);
  parts.push([X(wg), 0.24]);
  const teeth = (r, n, h, m) => {
    const s = gearShape(r, n, 0.035), i = new THREE.Path();
    i.absarc(0, 0, r * 0.93, 0, 6.2832, true);
    s.holes.push(i);
    return M(ext(s, h, 0.004, 6), m, [0, 0, 0], [Math.PI / 2, 0, 0]);
  };
  parts.push([X(G(M(turned([[0.62, -0.36], [0.655, -0.36], [0.655, 0.28, 0.04], [0.56, 0.36, 0.06], [0.3, 0.36, 0.01], [0.3, 0.32], [0.54, 0.32, 0.05], [0.625, 0.26, 0.03], [0.62, -0.36]]), A), at(G(teeth(0.672, 100, 0.2, A)), [0, -0.24, 0]), screws(6, 0.42, 0.035, B, 0.37))), 0.72]);
  const cs = G(cut ? cutaway(ring(0.92, 0.74, 0.24), B, 0, FULL) : M(pipe(0.92, 0.74, 0.24, 0.012), B));
  for (let i = 0; i < 102; i++) {
    const a = i / 102 * 6.2832;
    if (cut && a > 1.571 && a < 3.142) continue;
    cs.add(M(rbox(0.035, 0.23, 0.02, 0.004, 1), B, [0.735 * Math.cos(a), 0, 0.735 * Math.sin(a)], [0, -a, 0]));
  }
  if (!cut) cs.add(screws(12, 0.84, 0.032, A, 0.125));
  parts.push([X(cs), 0.26]);
  const br = G(M(pipe(1, 0.88, 0.22, 0.012), A), M(pipe(0.76, 0.62, 0.22, 0.012), A));
  for (let i = 0; i < 40; i++) {
    const a = i / 40 * 6.2832;
    br.add(M(cyl(0.052, 0.1, 0.006, 20), i % 2 ? A : metal(0xf0f2f4, 0.15), [0.82 * Math.cos(a), 0, 0.82 * Math.sin(a)], [i % 2 ? 0.78 : -0.78, -a, 0]));
  }
  parts.push([X(br), 0.24]);
  parts.push([X(G(M(turned([[0.2, -0.1], [0.98, -0.1, 0.03], [0.98, 0.06, 0.03], [0.62, 0.12, 0.05], [0.5, 0.2, 0.03], [0.2, 0.2], [0.2, -0.1]]), S), screws(8, 0.8, 0.055, A, 0.1), M(pipe(0.36, 0.2, 0.03, 0.004), C, [0, 0.205, 0]))), 0.3]);
  const g = new THREE.Group(), xs = [];
  let x = 0;
  for (const [p, w] of parts) {
    x += w / 2;
    p.position.x = x;
    xs.push(x);
    g.add(p);
    x += w / 2 + 0.34 * gap;
  }
  const mid = (x - 0.34 * gap) / 2;
  g.children.forEach((c) => {
    c.position.x -= mid;
  });
  const open = xs.map((v) => v - mid);
  // 0 is closed, 1 is fully apart
  const setOpen = (k) => parts.forEach(([p], i) => {
    p.position.x = CLOSED[i] + (open[i] - CLOSED[i]) * k;
  });
  // 100 teeth on the flexible gear against 102 on the ring: fifty turns in, one turn out, the other way
  const spin = (a) => {
    parts[3][0].children[0].rotation.y = parts[6][0].children[0].rotation.y = a;
    parts[7][0].children[0].rotation.y = parts[10][0].children[0].rotation.y = -a / 50;
  };
  parts.forEach(([p], i) => {
    p.userData.part = i;
    bake([3, 6, 7, 10].includes(i) ? p.children[0] : p);
  });
  g.userData = { xs: open, length: x, setOpen, spin, parts: parts.map(([p]) => p) };
  return g;
}
export {
  NAMES,
  makeJoint
};
