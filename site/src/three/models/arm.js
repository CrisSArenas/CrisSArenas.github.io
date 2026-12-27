// A six-joint arm, designed for this site. Units: 1 = 100 mm. Joint barrels hold motor, strain-wave gear and encoder.
import * as THREE from 'three';
import { G, M, at, bake, cyl, ext, mat, metal, pipe, rbox, screws, tubeAlong, turned } from '../parts.js';
const Z = [Math.PI / 2, 0, 0];
function makeArm({ pose = [0.5, -0.55, 1.75, -0.35, 0, 0], shell = 0xe9ebec, cap = 0xf0562b, dark = 0x22272c, seam = null, open = 0.34 } = {}) {
  const S = mat(shell, { roughness: 0.38 }), C = mat(cap, { roughness: 0.36 }), D = mat(dark, { roughness: 0.55 }), A = metal(0xc3c8cd, 0.3), B = metal(0x6d747b, 0.42), R = mat(0x15181b, { roughness: 0.85, clearcoat: 0 }), Q = seam ? new THREE.MeshStandardMaterial({ color: seam, emissive: seam, emissiveIntensity: 0.75, roughness: 0.4 }) : D;
  // a joint barrel along local y: body, dark seam, coloured end cap with a shallow dish and screws
  const barrel = (r, len, { top = true, bottom = true } = {}) => G(
    M(turned([[0, -len / 2], [r * 0.93, -len / 2, 0.05], [r, -len / 2 + 0.09, 0.04], [r, len / 2 - 0.09, 0.04], [r * 0.93, len / 2, 0.05], [0, len / 2]]), S),
    M(pipe(r * 1.006, r * 0.9, seam ? 0.05 : 0.035, 0.004), Q, [0, len / 2 - 0.2, 0]),
    top && M(turned([[0, 0], [r * 0.9, 0], [r * 0.9, 0.07, 0.04], [r * 0.72, 0.13, 0.05], [r * 0.66, 0.1, 0.03], [0, 0.1]]), C, [0, len / 2 - 0.005, 0]),
    top && screws(6, r * 0.79, r * 0.055, A, len / 2 + 0.105),
    bottom && M(turned([[0, 0], [r * 0.86, 0], [r * 0.82, 0.05, 0.03], [0, 0.05]]), D, [0, -len / 2 + 0.005, 0], [Math.PI, 0, 0])
  );
  // a link tube with clamped collars at both ends
  const tube = (r, len) => G(M(turned([[r * 0.9, 0], [r * 1.16, 0, 0.03], [r * 1.16, 0.26, 0.05], [r, 0.42, 0.12], [r, len - 0.42, 0.12], [r * 1.12, len - 0.26, 0.05], [r * 1.12, len, 0.03], [r * 0.9, len]]), S), M(pipe(r * 1.165, r, 0.03, 0.004), D, [0, 0.3, 0]), M(pipe(r * 1.125, r, 0.03, 0.004), D, [0, len - 0.3, 0]));
  const base = G(M(turned([[0, 0], [1.12, 0, 0.03], [1.12, 0.16, 0.05], [0.86, 0.24, 0.1], [0.76, 0.36, 0.06], [0, 0.36]]), B), screws(8, 0.985, 0.062, A, 0.2), M(turned([[0, 0.34], [0.74, 0.34], [0.74, 1.05, 0.05], [0, 1.05]]), S), M(pipe(0.748, 0.7, 0.035, 0.004), D, [0, 0.95, 0]), M(rbox(0.34, 0.42, 0.16, 0.04), D, [0, 0.62, -0.74]), M(cyl(0.075, 0.2, 0.02), A, [0, 0.62, -0.88], Z));
  const j1 = at(G(M(turned([[0, 0], [0.72, 0, 0.04], [0.72, 0.5, 0.1], [0.62, 0.95, 0.1], [0, 0.95]]), S), at(barrel(0.68, 1.5), [0, 0.98, 0], [-Math.PI / 2, 0, 0])), [0, 1.06, 0]);
  const j2 = at(G(at(barrel(0.66, 0.96, { bottom: false }), [0, 0, 0.5], Z), at(tube(0.43, 4.15), [0, 0.52, 0.5]), at(barrel(0.56, 1, { bottom: false }), [0, 5, 0.5], Z)), [0, 0.98, 0.77]);
  const j3 = at(G(at(barrel(0.54, 0.82), [0, 0, -0.42], [-Math.PI / 2, 0, 0]), at(tube(0.35, 3.35), [0, 0.42, -0.42]), at(barrel(0.42, 0.86, { bottom: false }), [0, 4.05, -0.42], [-Math.PI / 2, 0, 0])), [0, 5, 0]);
  const j4 = at(G(at(barrel(0.42, 0.78, { top: false }), [0, 0, 0.4], Z), at(barrel(0.42, 0.9, { bottom: false }), [0, 0.3, 0.46], [0, 0, 0])), [0, 4.05, -0.42]);
  const j5 = at(G(at(barrel(0.41, 0.8, { bottom: false }), [0, 0, 0], [0, 0, -Math.PI / 2]), M(cyl(0.36, 0.16, 0.03), B, [0.46, 0, 0], [0, 0, Math.PI / 2])), [0, 1, 0.46]);
  // two-finger gripper with parallel jaws on rails
  const jaw = (s) => {
    const h = new THREE.Shape();
    h.moveTo(-0.17, 0);
    h.lineTo(0.17, 0);
    h.lineTo(0.17, 0.3);
    h.quadraticCurveTo(0.17, 0.48, 0.06, 0.56);
    h.lineTo(0.06, 1.02);
    h.lineTo(-0.11, 1.02);
    h.lineTo(-0.17, 0.5);
    h.closePath();
    const f = M(ext(h, 0.3, 0.02), D, [0, 0, 0], [0, s > 0 ? Math.PI : 0, 0]);
    return at(G(f, M(rbox(0.05, 0.42, 0.27, 0.015), R, [s > 0 ? -0.075 : 0.075, 0.8, 0])), [s * (open + 0.1), 0.52, 0]);
  };
  const jaws = [jaw(-1), jaw(1)];
  const grip = at(G(M(cyl(0.36, 0.12, 0.02), A, [0, 0.06, 0]), M(rbox(1.02, 0.42, 0.52, 0.07), S, [0, 0.32, 0]), M(rbox(0.9, 0.06, 0.34, 0.015), A, [0, 0.54, 0]), M(rbox(0.36, 0.16, 0.02, 0.01), C, [0, 0.34, 0.262]), ...jaws), [0.54, 0, 0], [0, 0, -Math.PI / 2]);
  const j6 = at(G(grip), [0, 0, 0]);
  j5.add(j6);
  j4.add(j5);
  j3.add(j4);
  j2.add(j3);
  j1.add(j2);
  const hose = tubeAlong([[-0.72, 0.98, 0.2], [-1.25, 1.7, 0.9], [-0.86, 3, 1.27], [-0.62, 4.6, 1.27]], 0.055, R);
  const J = [j1, j2, j3, j4, j5, j6], ax = ['y', 'z', 'z', 'z', 'y', 'x'];
  const set = (p) => p.forEach((v, i) => {
    J[i].rotation[ax[i]] = v;
  });
  set(pose);
  const g = G(base, j1);
  // one mesh per material and moving part
  bake(base);
  J.forEach((j, i) => bake(j, i < 5 ? [J[i + 1]] : [...jaws]));
  jaws.forEach((j) => bake(j));
  // half the gap between the fingers
  const setGrip = (half) => jaws.forEach((j, i) => {
    j.position.x = (i ? 1 : -1) * (half + 0.1);
  });
  g.userData = { set, setGrip, J, hose };
  return g;
}
export {
  makeArm
};
