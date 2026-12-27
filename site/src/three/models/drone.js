// An inspection drone, designed for this site. 1 unit = 250 mm: 4.4 units from motor to motor across the corner.
// x points forward, y up, z right. userData moves it: spin(), look(), lights().
import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { G, M, at, bake, cyl, mat, metal, pipe, rbox as box, rod, turned } from '../parts.js';
const rbox = (w, h, d, r) => box(w, h, d, r, 3);
const ARM = [1.64, 1.48], HIGH = 0.3, BLADE = 0.92;
/* a skin through a list of rings with the same number of points */
function skin(rings, closed = true, crease = 0.6) {
  const n = rings[0].length, pos = [], idx = [];
  rings.forEach((r) => r.forEach((p) => pos.push(...p)));
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < (closed ? n : n - 1); j++) {
    const a = i * n + j, b = i * n + (j + 1) % n;
    idx.push(a, a + n, b, b, a + n, b + n);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return crease ? toCreasedNormals(g, crease) : g;
}
/* the body: a smooth hull whose upper shell and lower tray are two parts */
const hull = (x) => {
  const t = (x + 1.3) / 2.62, e = Math.max(0, 1 - Math.abs(2 * t - 1) ** 3.4) ** 0.5;
  return { w: 0.03 + 0.57 * e * (1 - 0.16 * (t - 0.42) ** 2 * 4), up: 0.02 + 0.33 * e * (1 - 0.34 * t * t), down: 0.02 + 0.25 * e };
};
function shellPart(from, to, grow = 0, top = true) {
  const rings = [];
  for (let i = 0; i <= 40; i++) {
    const s = i / 40, x = from + (to - from) * (0.5 - 0.5 * Math.cos(Math.PI * s)), h = hull(x), ring = [];
    for (let j = 0; j <= 22; j++) {
      const a = Math.PI * j / 22, c = Math.cos(a), k = Math.sin(a), q = 0.72;
      ring.push([x, (top ? 1 : -1) * (Math.abs(k) ** q * ((top ? h.up : h.down) + grow)) + (top ? 0.012 : -0.012), (top ? -1 : 1) * Math.sign(c) * Math.abs(c) ** q * (h.w + grow)]);
    }
    rings.push(ring);
  }
  return skin(rings, false, 0);
}
/* one propeller: two twisted, tapered blades */
function prop(way) {
  const half = (dir) => {
    const rings = [];
    for (let i = 0; i <= 26; i++) {
      const r = 0.05 + (BLADE - 0.05) * i / 26, t = i / 26, c = (0.075 + 0.1 * Math.sin(Math.PI * Math.min(1, t * 1.45) ** 0.8) * (1 - 0.45 * t)) * (t > 0.93 ? Math.sqrt(Math.max(0.02, 1 - ((t - 0.93) / 0.072) ** 2)) : 1), a = 0.5 - 0.36 * t, h = 0.014 * (1 - 0.6 * t), ring = [];
      for (let j = 0; j < 14; j++) {
        const u = j / 14 * 2 * Math.PI, z = -Math.cos(u) * c * 0.5 + c * 0.12, y = Math.sin(u) * h + 0.02 * t;
        ring.push([dir * r, y + z * Math.sin(a) * way * dir, z * Math.cos(a)]);
      }
      rings.push(dir > 0 ? ring : ring.reverse());
    }
    return skin(rings, true, 0);
  };
  return [half(1), half(-1)];
}
/* what the eye sees of a fast propeller: two soft fans and a faint rim */
function blurPicture() {
  const c = document.createElement('canvas');
  c.width = c.height = 320;
  const g = c.getContext('2d'), d = g.createImageData(320, 320);
  for (let y = 0; y < 320; y++) for (let x = 0; x < 320; x++) {
    const X = (x - 159.5) / 156, Y = (y - 159.5) / 156, r = Math.hypot(X, Y), i = (y * 320 + x) * 4;
    if (r > 1) continue;
    let a = Math.atan2(Y, X) / Math.PI;
    a = ((a % 1) + 1) % 1;
    const fan = Math.exp(-a * 3.1) * 0.62 + Math.exp(-(1 - a) * 22) * 0.62, chord = 0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, r * 1.1) ** 0.8), rim = Math.exp(-(((r - 0.972) / 0.014) ** 2)) * 0.34;
    d.data[i] = d.data[i + 1] = d.data[i + 2] = 255;
    d.data[i + 3] = 255 * Math.min(1, (0.13 + fan * 0.5) * chord * Math.min(1, r * 7) * (r > 0.975 ? (1 - r) / 0.025 : 1) + rim * (0.4 + fan));
  }
  g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  return t;
}
function makeDrone({ shell = 0xe9ebec, cap = 0xf0562b, dark = 0x22272c, seam = 0x4fc1b0, spin = true } = {}) {
  const S = mat(shell, { roughness: 0.34, clearcoat: 0.5, side: THREE.DoubleSide }), C = mat(cap, { roughness: 0.36 }), D = mat(dark, { roughness: 0.5, side: THREE.DoubleSide }), K = mat(0x1b2025, { roughness: 0.62, clearcoat: 0.1 }), A = metal(0xc3c8cd, 0.3), B = metal(0x59626a, 0.4), glass = new THREE.MeshPhysicalMaterial({ color: 0x0a0d10, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.04, reflectivity: 0.9 }), rubber = mat(0x14171a, { roughness: 0.9, clearcoat: 0 });
  const live = (color) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.1, roughness: 0.4 }), teal = live(seam), white = live(0xffffff), warm = live(cap);
  const body = G(
    M(shellPart(-1.3, 1.32, 0, true), S), M(shellPart(-1.3, 1.32, 0, false), D),
    // battery pack: slides in from the back, with a latch and four charge lights
    M(rbox(1.02, 0.24, 0.56, 0.075), K, [-0.44, 0.315, 0]), M(rbox(0.86, 0.02, 0.4, 0.008), D, [-0.44, 0.437, 0]), M(rbox(0.09, 0.07, 0.3, 0.02), C, [-0.945, 0.33, 0]),
    [0, 1, 2, 3].map((i) => M(rbox(0.05, 0.02, 0.05, 0.006), teal, [-0.2 - i * 0.085, 0.443, 0.12])),
    // satellite antenna on its mast
    M(cyl(0.022, 0.3, 0.004, 16), B, [0.3, 0.42, 0]), M(turned([[0, 0], [0.15, 0, 0.02], [0.155, 0.045, 0.03], [0.1, 0.085, 0.05], [0, 0.09]], 48), S, [0.3, 0.56, 0]), M(pipe(0.157, 0.14, 0.016, 0.003, 48), C, [0.3, 0.578, 0]),
    // two eyes in front, one on each side
    [-1, 1].map((s) => G(M(rbox(0.1, 0.13, 0.17, 0.035), K, [1.17, 0.045, s * 0.24], [0, s * 0.12, 0]), M(cyl(0.045, 0.03, 0.006, 28), glass, [1.222, 0.045, s * 0.25], [0, s * 0.12, Math.PI / 2]))),
    [-1, 1].map((s) => G(M(rbox(0.5, 0.035, 0.03, 0.01), K, [-0.1, 0.06, s * 0.595]), M(rbox(0.5, 0.035, 0.03, 0.01), K, [-0.1, 0.125, s * 0.585]))),
    M(rbox(0.05, 0.026, 0.3, 0.01), teal, [-1.255, 0.04, 0])
  );
  // landing gear: two legs and a skid on each side
  for (const s of [-1, 1]) {
    body.add(M(rbox(0.62, 0.09, 0.14, 0.03), K, [-0.08, -0.22, s * 0.36]), rod([-0.62, -1.16, s * 0.86], [0.7, -1.16, s * 0.86], 0.036, K));
    for (const x of [-0.3, 0.16]) body.add(rod([x, -0.2, s * 0.38], [x + (x < 0 ? -0.08 : 0.1), -1.15, s * 0.86], 0.03, D), M(cyl(0.055, 0.11, 0, 20), K, [x + (x < 0 ? -0.08 : 0.1), -1.15, s * 0.86], [0, 0, Math.PI / 2]));
    for (const x of [-0.62, 0.7]) body.add(M(cyl(0.052, 0.13, 0.02, 18), rubber, [x, -1.16, s * 0.86], [0, 0, Math.PI / 2]));
  }
  const rotors = [], picture = spin ? blurPicture() : null, props = { 1: prop(1), [-1]: prop(-1) };
  for (const [sx, sz, way] of [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]]) {
    const e = [sx * ARM[0], HIGH, sz * ARM[1]], a = [sx * 0.62, 0.03, sz * 0.4], d = new THREE.Vector3(e[0] - a[0], 0.12, e[2] - a[2]).normalize(), on = (k) => [a[0] + d.x * k, a[1] + d.y * k, a[2] + d.z * k], turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d), len = Math.hypot(e[0] - a[0], e[2] - a[2]);
    // folding joint, tapered carbon tube, motor mount
    const tube = M(turned([[0, 0], [0.112, 0], [0.076, len], [0, len]], 40), D, a), hinge = M(turned([[0, -0.15], [0.15, -0.15, 0.03], [0.15, 0.1, 0.03], [0.118, 0.17, 0.02], [0, 0.17]], 32), K, on(0.12)), clip = M(pipe(0.124, 0.1, 0.05, 0, 32), C, on(0.35));
    [tube, hinge, clip].forEach((x) => { x.quaternion.copy(turn); body.add(x); });
    body.add(at(G(M(turned([[0, -0.2], [0.11, -0.2, 0.03], [0.17, -0.1, 0.04], [0.17, -0.02, 0.01], [0, -0.02]], 40), K), M(turned([[0.1, 0], [0.186, 0, 0.012], [0.186, 0.135, 0.03], [0.09, 0.175, 0.02], [0, 0.175]], 44), B), M(pipe(0.189, 0.15, 0.03, 0, 44), C, [0, 0.055, 0])), e));
    const light = M(turned([[0, -0.262], [0.05, -0.25, 0.02], [0.07, -0.205], [0, -0.205]], 28), sx > 0 ? teal : warm, e);
    light.castShadow = false;
    body.add(light);
    const hub = G(M(cyl(0.062, 0.05, 0.01, 32), K, [0, 0.03, 0]), M(turned([[0, 0.05], [0.04, 0.05], [0.032, 0.09, 0.012], [0, 0.098]], 28), A)), blades = G(props[way].map((g) => M(g, D, [0, 0.03, 0])));
    bake(blades);
    bake(hub);
    const r = at(G(hub, blades), [e[0], e[1] + 0.175, e[2]]);
    r.rotation.y = 0.6 + sx * 0.9 + sz * 0.5;
    let disc = null;
    if (spin) {
      disc = new THREE.Mesh(new THREE.CircleGeometry(BLADE * 1.01, 72), new THREE.MeshBasicMaterial({ color: 0x93a0aa, map: picture, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
      disc.rotation.x = -Math.PI / 2;
      disc.position.y = 0.045;
      disc.scale.y = -way;
      disc.renderOrder = 3;
      r.add(disc);
    }
    rotors.push({ r, blades, disc, way });
  }
  // the camera hangs on soft mounts and turns on three motors: heading, roll, pitch
  const ball = [[-0.13, -0.13], [0.13, -0.13], [-0.13, 0.13], [0.13, 0.13]].map(([x, z]) => M(new THREE.SphereGeometry(0.042, 16, 12), rubber, [0.66 + x, -0.245, z]));
  body.add(M(rbox(0.4, 0.035, 0.4, 0.015), B, [0.66, -0.205, 0]), M(rbox(0.36, 0.03, 0.36, 0.012), K, [0.66, -0.285, 0]), ...ball);
  const tilt = G(
    M(rbox(0.36, 0.3, 0.34, 0.07), S, [0, 0, 0]), M(rbox(0.05, 0.25, 0.29, 0.02), K, [0.165, 0, 0]),
    M(turned([[0.05, 0], [0.115, 0], [0.115, 0.11, 0.015], [0.092, 0.115, 0.006], [0.085, 0.09]], 48), K, [0.17, 0.025, -0.055], [0, 0, -Math.PI / 2]), M(pipe(0.117, 0.1, 0.02, 0.003, 48), C, [0.235, 0.025, -0.055], [0, 0, -Math.PI / 2]),
    M(turned([[0, 0], [0.088, 0], [0.07, 0.022, 0.02], [0, 0.034]], 40), glass, [0.262, 0.025, -0.055], [0, 0, -Math.PI / 2]), M(cyl(0.04, 0.03, 0.006, 28), glass, [0.192, 0.06, 0.09], [0, 0, Math.PI / 2]), M(cyl(0.026, 0.03, 0.006, 24), glass, [0.192, -0.055, 0.09], [0, 0, Math.PI / 2]),
    M(cyl(0.09, 0.07, 0.015, 40), B, [0, 0, 0.2], [Math.PI / 2, 0, 0])
  );
  const roll = G(M(cyl(0.085, 0.09, 0.015, 40), B, [-0.27, 0, 0], [0, 0, Math.PI / 2]), M(rbox(0.07, 0.12, 0.32, 0.03), D, [-0.235, 0, 0.13]), M(rbox(0.31, 0.12, 0.06, 0.028), D, [-0.11, 0, 0.255]), tilt);
  const pan = at(G(M(cyl(0.1, 0.09, 0.015, 40), B, [0, -0.045, 0]), M(rbox(0.4, 0.07, 0.12, 0.03), D, [-0.17, -0.1, 0]), M(rbox(0.07, 0.29, 0.12, 0.03), D, [-0.335, -0.215, 0]), at(roll, [0, -0.33, 0])), [0.66, -0.3, 0]);
  const eye = new THREE.Object3D();
  eye.position.set(0.3, 0.025, -0.055);
  tilt.add(eye);
  bake(tilt, [eye]);
  bake(roll, [tilt]);
  bake(pan, [roll]);
  const g = G(body, pan, rotors.map((r) => r.r));
  bake(body);
  const lamps = [teal, warm, white], e = new THREE.Euler();
  g.userData = {
    rotors, eye, gear: 1.21,
    /* turn the propellers by real speeds in rad/s; above walking pace the blades dissolve into a blur that drifts slowly, as it does on film */
    spin(omega, dt) {
      rotors.forEach(({ r, blades, disc, way }, i) => {
        const w = Array.isArray(omega) ? omega[i] : omega, k = Math.min(1, Math.max(0, (w - 30) / 120));
        r.rotation.y -= way * (k < 1 ? w * (1 - k) + 9 * k : 9 + (w - 440) * 0.02) * dt;
        blades.visible = k < 0.75;
        if (disc) { disc.visible = k > 0; disc.material.opacity = 0.85 * k; }
      });
    },
    /* point the camera: a rotation relative to the body, split over the three motors */
    look(q) { e.setFromQuaternion(q, 'YXZ'); pan.rotation.y = e.y; roll.rotation.x = e.x; tilt.rotation.z = e.z; },
    lights(t, on = 1) { const flash = t % 1.2 < 0.07 || (t % 1.2 > 0.16 && t % 1.2 < 0.23); lamps[1].emissiveIntensity = on * (flash ? 3 : 0.5); lamps[0].emissiveIntensity = 0.5 + 0.7 * on; }
  };
  g.userData.spin(spin ? 440 : 0, 0);
  return g;
}
export {
  makeDrone
};
