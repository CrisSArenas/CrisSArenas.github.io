// A warehouse floor with robots that carry shelves to people. Units: 1 = 1 m, in floor plan coordinates (x along the front, z toward the viewer).
// Everything that exists many times is instanced, and every part is one merged geometry with painted vertices, so the whole floor costs a few dozen draw calls.
import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mergeGeometries, turned } from '../parts.js';

const PAL = { shell: 0xe8edef, cap: 0xc8a66b, dark: 0x46515b, deep: 0x232a30, metal: 0xaab2b9, teal: 0x4fc1b0, card: 0xa89579, stop: 0xd4584c };
const O = [0, 0, 0];

// a box with a small chamfer on every edge: 44 triangles, and the edges catch the light. On small screens the shelves use plain boxes.
let plain = false;
function cbox(w, h, d, c = 0.012) {
  if (plain) return new THREE.BoxGeometry(w, h, d);
  const X = w / 2, Y = h / 2, Z = d / 2, v = [], S = [-1, 1];
  const face = (p) => {
    const a = p[0], b = p[1], q = p[2], m = p.reduce((s, r) => [s[0] + r[0], s[1] + r[1], s[2] + r[2]], [0, 0, 0]);
    const n = [(b[1] - a[1]) * (q[2] - a[2]) - (b[2] - a[2]) * (q[1] - a[1]), (b[2] - a[2]) * (q[0] - a[0]) - (b[0] - a[0]) * (q[2] - a[2]), (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0])];
    const o = n[0] * m[0] + n[1] * m[1] + n[2] * m[2] < 0 ? [...p].reverse() : p;
    for (let i = 1; i < o.length - 1; i++) v.push(...o[0], ...o[i], ...o[i + 1]);
  };
  for (const s of S) {
    face([[s * X, -Y + c, -Z + c], [s * X, Y - c, -Z + c], [s * X, Y - c, Z - c], [s * X, -Y + c, Z - c]]);
    face([[-X + c, s * Y, -Z + c], [X - c, s * Y, -Z + c], [X - c, s * Y, Z - c], [-X + c, s * Y, Z - c]]);
    face([[-X + c, -Y + c, s * Z], [X - c, -Y + c, s * Z], [X - c, Y - c, s * Z], [-X + c, Y - c, s * Z]]);
    for (const t of S) {
      face([[s * X, t * (Y - c), -Z + c], [s * X, t * (Y - c), Z - c], [s * (X - c), t * Y, Z - c], [s * (X - c), t * Y, -Z + c]]);
      face([[s * X, -Y + c, t * (Z - c)], [s * X, Y - c, t * (Z - c)], [s * (X - c), Y - c, t * Z], [s * (X - c), -Y + c, t * Z]]);
      face([[-X + c, s * Y, t * (Z - c)], [X - c, s * Y, t * (Z - c)], [X - c, s * (Y - c), t * Z], [-X + c, s * (Y - c), t * Z]]);
      for (const u of S) face([[s * X, t * (Y - c), u * (Z - c)], [s * (X - c), t * Y, u * (Z - c)], [s * (X - c), t * (Y - c), u * Z]]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
}
// a round part with a plain chamfer, for everything that is small on screen
const drum = (r, h, c = 0.004, seg = 14) => turned([[0, -h / 2], [r - c, -h / 2], [r, -h / 2 + c], [r, h / 2 - c], [r - c, h / 2], [0, h / 2]], seg);
const flat = (w, d) => new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), sticker = (w, h, z) => new THREE.PlaneGeometry(w, h).rotateY(z < 0 ? Math.PI : 0);
const tint = new THREE.Color();
// place a geometry and give all its vertices one colour
function P(geo, color, p = O, r = O) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone(), n = g.attributes.position.count, c = new Float32Array(n * 3);
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  tint.set(color);
  for (let i = 0; i < n; i++) c.set([tint.r, tint.g, tint.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  if (r[0] || r[1] || r[2]) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...r)));
  return g.translate(...p);
}
const fuse = (...list) => mergeGeometries(list.flat(9).filter(Boolean), false);
const paint = (o = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0, ...o });
const mesh = (geo, material, cast = true) => {
  const m = new THREE.Mesh(geo, material);
  m.castShadow = cast;
  m.receiveShadow = true;
  return m;
};
function many(geo, material, n, cast = true) {
  const m = new THREE.InstancedMesh(geo, material, n);
  m.castShadow = cast;
  m.receiveShadow = true;
  m.frustumCulled = false;
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  return m;
}
const outline = (w, d, r) => {
  const s = new THREE.Shape(), x = w / 2, y = d / 2;
  s.moveTo(-x + r, -y);
  s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r);
  s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y);
  s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r);
  s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y);
  return s;
};
const slab = (w, d, h, r, b) => {
  const g = new THREE.ExtrudeGeometry(outline(w - 2 * b, d - 2 * b, r), { depth: h - 2 * b, bevelSize: b, bevelThickness: b, bevelSegments: 2, curveSegments: 3 });
  return toCreasedNormals(g.translate(0, 0, b - h / 2), 0.6).rotateX(-Math.PI / 2);
};

/* ---- the robot: 74 by 60 cm and 30 cm high, the same at both ends, so it never has to turn around */
function robotGeometry() {
  const Z = Math.PI / 2, ends = [-1, 1];
  const body = fuse(
    P(slab(0.75, 0.61, 0.09, 0.1, 0.012), PAL.deep, [0, 0.095, 0]),
    P(slab(0.74, 0.6, 0.125, 0.11, 0.022), PAL.shell, [0, 0.215, 0]),
    P(slab(0.5, 0.5, 0.02, 0.08, 0.006), PAL.deep, [0, 0.279, 0]),
    ends.map((s) => [
      P(cbox(0.02, 0.05, 0.36, 0.006), 0x0b0e11, [s * 0.368, 0.232, 0]),
      P(drum(0.03, 0.02, 0.004, 8), 0x0b0e11, [s * 0.374, 0.105, 0.19], [0, 0, Z]),
      P(drum(0.03, 0.02, 0.004, 8), 0x0b0e11, [s * 0.374, 0.105, -0.19], [0, 0, Z]),
      P(cbox(0.2, 0.012, 0.05, 0.004), PAL.cap, [s * 0.18, 0.279, 0.262]),
      P(cbox(0.2, 0.012, 0.05, 0.004), PAL.cap, [s * 0.18, 0.279, -0.262]),
      P(drum(0.088, 0.05, 0.01, 16), 0x15181b, [0, 0.088, s * 0.292], [Z, 0, 0]),
      P(drum(0.05, 0.056, 0.006, 10), PAL.metal, [0, 0.088, s * 0.292], [Z, 0, 0])
    ]),
    P(drum(0.024, 0.03, 0.006, 10), PAL.stop, [0.31, 0.29, 0.235]), P(drum(0.034, 0.012, 0.003, 10), PAL.cap, [0.31, 0.281, 0.235]),
    P(cbox(0.012, 0.018, 0.12, 0.003), 0xb87b4b, [-0.379, 0.15, 0.03])
  );
  const plate = fuse(
    P(turned([[0.05, 0], [0.05, 0.03], [0.219, 0.03], [0.225, 0.035], [0.225, 0.047], [0.219, 0.052], [0.19, 0.052], [0.186, 0.046], [0, 0.046]], 24), PAL.cap),
    [0, 1, 2, 3].map((i) => P(drum(0.016, 0.012, 0.003, 6), PAL.dark, [0.145 * Math.cos(i * Z + 0.785), 0.05, 0.145 * Math.sin(i * Z + 0.785)])),
    P(drum(0.05, 0.008, 0.002, 12), PAL.dark, [0, 0.049, 0])
  );
  const light = fuse(ends.map((s) => [P(cbox(0.012, 0.02, 0.44, 0.003), 0xffffff, [s * 0.37, 0.175, 0]), P(cbox(0.46, 0.02, 0.012, 0.003), 0xffffff, [0, 0.175, s * 0.301]), P(cbox(0.1, 0.008, 0.02, 0.002), 0xffffff, [s * 0.3, 0.279, 0])]));
  return { body, plate, light };
}
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), V1 = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1);
const place = (m, i, x, y, z, yaw = 0, k = 1) => m.setMatrixAt(i, M4.compose(V1.set(x, y, z), Q.setFromAxisAngle(UP, -yaw), k === 1 ? ONE : new THREE.Vector3(k, k, k)));

// digits for the robots' decks, all in one picture
function numbers(n) {
  const cols = 8, rows = Math.ceil(n / cols), c = document.createElement('canvas');
  c.width = cols * 96; c.height = rows * 64;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.font = '600 46px "Inter Var", Inter, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let i = 0; i < n; i++) g.fillText(String(i + 1), (i % cols + 0.5) * 96, (Math.floor(i / cols) + 0.54) * 64);
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  return { t, uv: (i) => { const x = i % cols, y = Math.floor(i / cols); return [x / cols, 1 - (y + 1) / rows, (x + 1) / cols, 1 - y / rows]; } };
}
function makeRobots(n) {
  const geo = robotGeometry(), g = new THREE.Group(), body = many(geo.body, paint({ roughness: 0.4 }), n), plate = many(geo.plate, paint({ roughness: 0.35, metalness: 0.35 }), n), light = many(geo.light, new THREE.MeshBasicMaterial({ toneMapped: false }), n, false);
  const num = numbers(n), quads = new THREE.BufferGeometry(), pos = new Float32Array(n * 12), uv = new Float32Array(n * 8), idx = [];
  for (let i = 0; i < n; i++) {
    const [a, b, c, d] = num.uv(i), k = i * 4;
    uv.set([a, d, c, d, c, b, a, b], i * 8);
    idx.push(k, k + 2, k + 1, k, k + 3, k + 2);
    light.setColorAt(i, tint.set(PAL.teal));
  }
  quads.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  quads.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  quads.setIndex(idx);
  const label = new THREE.Mesh(quads, new THREE.MeshBasicMaterial({ map: num.t, color: 0x1a2026, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  label.frustumCulled = false;
  g.add(body, plate, light, label);
  const corners = [[-0.062, -0.095], [-0.062, 0.095], [0.062, 0.095], [0.062, -0.095]];
  g.userData = {
    set(i, x, z, yaw, lift) {
      place(body, i, x, 0, z, yaw); place(light, i, x, 0, z, yaw); place(plate, i, x, 0.284 + lift * 0.055, z, yaw);
      const c = Math.cos(yaw), s = Math.sin(yaw);
      corners.forEach(([a, b], k) => { const lx = a + 0.29, lz = b - 0.12; pos.set([x + lx * c - lz * s, 0.2815, z + lx * s + lz * c], i * 12 + k * 3); });
    },
    color(i, c) { light.setColorAt(i, tint.set(c)); },
    done() { body.instanceMatrix.needsUpdate = plate.instanceMatrix.needsUpdate = light.instanceMatrix.needsUpdate = light.instanceColor.needsUpdate = quads.attributes.position.needsUpdate = true; }
  };
  return g;
}

/* ---- shelves: an open steel frame, 90 cm square, with goods on three levels. The robot drives underneath. */
const GOODS = [0x9c8d78, 0xa7988a, 0x8d7f6c, 0xaea08c, 0x8b959d, 0x5e6a74, 0x4d5862, 0xd3dade, 0xdfe5e8, 0x357a70, 0xb9995f, 0x707b85];
const LEVELS = [0.4, 0.7, 1], TOP = 1.29;
function shelfGeometry(seed) {
  let q = seed * 7919 + 13;
  const rnd = () => (q = q * 48271 % 2147483647) / 2147483647, out = [], h = 0.425, S = [-1, 1];
  for (const x of S) for (const z of S) out.push(P(cbox(0.04, TOP, 0.04, 0.006), PAL.metal, [x * h, TOP / 2 + 0.02, z * h]), P(new THREE.BoxGeometry(0.07, 0.02, 0.07), PAL.deep, [x * h, 0.012, z * h]));
  for (const y of LEVELS) out.push(P(cbox(0.86, 0.022, 0.86, 0.005), 0x7d8790, [0, y, 0]), ...S.map((s) => P(new THREE.BoxGeometry(0.84, 0.045, 0.014), PAL.dark, [0, y - 0.004, s * 0.436])), ...S.map((s) => P(new THREE.BoxGeometry(0.014, 0.045, 0.84), PAL.dark, [s * 0.436, y - 0.004, 0])));
  for (const s of S) out.push(P(cbox(0.84, 0.03, 0.025, 0.005), PAL.metal, [0, TOP, s * h]), P(cbox(0.025, 0.03, 0.84, 0.005), PAL.metal, [s * h, TOP, 0]));
  for (const y of LEVELS) for (const z of S) {
    /* one row of goods on this side of the shelf: two or three boxes, sometimes a gap */
    const three = rnd() < 0.45, w = three ? 0.25 : 0.38, xs = three ? [-0.27, 0, 0.27] : [-0.2, 0.2];
    for (const x of xs) {
      if (rnd() < 0.09) continue;
      const tall = 0.13 + rnd() * 0.1, c = GOODS[Math.floor(rnd() * GOODS.length)], d = 0.34 + rnd() * 0.05, bin = c === 0x5e6a74 || c === 0x3c8f83 || c === 0x8b959d;
      out.push(P(cbox(w - 0.02, tall, d, 0.01), c, [x, y + 0.011 + tall / 2, z * 0.215]));
      if (bin) out.push(P(cbox(w, 0.024, d + 0.02, 0.006), c, [x, y + tall, z * 0.215]), P(sticker(w * 0.42, 0.05, z), 0xf2f5f6, [x, y + tall * 0.55, z * (0.217 + d / 2)]));
      else out.push(P(flat(w - 0.03, 0.045), 0xc9baa2, [x, y + 0.0125 + tall, z * 0.215]), P(sticker(0.075, 0.05, z), 0xf2f5f6, [x + w * 0.2, y + tall * 0.6, z * (0.217 + d / 2)]));
    }
  }
  return fuse(out);
}
function makeShelves(n, simple = false, kinds = 6) {
  plain = simple;
  const g = new THREE.Group(), material = paint({ roughness: 0.6 }), per = Math.ceil(n / kinds), sets = Array.from({ length: kinds }, (_, k) => many(shelfGeometry(k + 1), material, per));
  plain = false;
  sets.forEach((m, k) => { m.count = Math.max(0, Math.min(per, Math.ceil((n - k) / kinds))); g.add(m); });
  g.userData = {
    set(i, x, z, lift) { const m = sets[i % kinds]; place(m, Math.floor(i / kinds), x, lift * 0.055, z, (Math.floor(i / kinds) % 2) * Math.PI); m.instanceMatrix.needsUpdate = true; }
  };
  return g;
}

/* ---- a person: about 1.75 m, with a high-visibility vest. Joints are separate so that they can walk, reach and turn. */
function makePerson({ skin = 0xc49a78, hair = 0x2a2522, vest = PAL.cap, cloth = 0x3a454e, hat = PAL.shell } = {}, material = paint({ roughness: 0.75 })) {
  const seg = 18, S = [-1, 1], joint = (geo, p) => { const m = mesh(geo, material); m.position.set(...p); return m; };
  const limb = (r1, r2, l, c) => P(turned([[0, -l], [r2 * 0.75, -l], [r2, -l + 0.015], [r1, -0.02], [r1 * 0.75, 0], [0, 0]], 12), c);
  const oval = (pts, c, p, k = 0.62) => { const g = P(turned(pts, seg), c, p); return g.scale(1, 1, k); };
  const torso = joint(fuse(
    oval([[0, 0], [0.13, 0], [0.152, 0.02], [0.165, 0.1], [0.15, 0.16], [0, 0.16]], cloth, O),
    oval([[0, 0.12], [0.16, 0.12], [0.167, 0.13], [0.17, 0.24], [0.18, 0.36], [0.196, 0.44], [0.197, 0.48], [0.182, 0.525], [0.15, 0.557], [0.06, 0.585], [0, 0.585]], vest, O),
    oval([[0.169, 0.2], [0.174, 0.2], [0.176, 0.245], [0.17, 0.245]], 0xf2f5f6, O, 0.63), oval([[0.18, 0.34], [0.187, 0.34], [0.19, 0.38], [0.183, 0.38]], 0xf2f5f6, O, 0.63),
    P(drum(0.048, 0.1, 0.01, 12), skin, [0, 0.61, 0])
  ), [0, 0.88, 0]);
  const head = joint(fuse(
    P(new THREE.SphereGeometry(0.1, 14, 10).scale(0.9, 1.12, 1), skin, [0, 0.1, 0.005]), P(new THREE.SphereGeometry(0.1, 14, 6, 0, 6.3, 0.9, 1.05).scale(0.95, 1.1, 1.04), hair, [0, 0.1, -0.012]),
    P(turned([[0.1, 0.125], [0.124, 0.13], [0.121, 0.175], [0.104, 0.215], [0.07, 0.245], [0.03, 0.26], [0, 0.263]], 18), hat), P(cbox(0.16, 0.014, 0.1, 0.005), hat, [0, 0.137, 0.125]), P(cbox(0.03, 0.02, 0.2, 0.006), hat, [0, 0.253, 0])
  ), [0, 0.63, 0]);
  torso.add(head);
  const arms = S.map((s) => {
    const upper = joint(fuse(limb(0.052, 0.042, 0.29, cloth), P(new THREE.SphereGeometry(0.058, 10, 7), vest)), [s * 0.192, 0.485, 0]);
    const fore = joint(fuse(limb(0.04, 0.032, 0.24, cloth), P(new THREE.SphereGeometry(0.043, 8, 6).scale(0.8, 1.25, 1), skin, [0, -0.28, 0])), [0, -0.29, 0]);
    upper.add(fore); torso.add(upper);
    return [upper, fore];
  });
  const legs = S.map((s) => {
    const thigh = joint(fuse(limb(0.078, 0.06, 0.42, cloth)), [s * 0.085, 0.9, 0]), shin = joint(fuse(limb(0.06, 0.045, 0.4, cloth), P(cbox(0.09, 0.075, 0.25, 0.025), PAL.deep, [0, -0.425, 0.045])), [0, -0.41, 0]);
    thigh.add(shin);
    return [thigh, shin];
  });
  const box = joint(fuse(P(cbox(0.24, 0.16, 0.2, 0.01), PAL.card), P(cbox(0.242, 0.162, 0.045, 0.002), 0xc9baa2)), [0, 0.3, 0.34]);
  torso.add(box);
  box.visible = false;
  const g = new THREE.Group();
  g.add(torso, legs[0][0], legs[1][0]);
  g.userData = {
    /* reach 0..1: both arms from hanging to forward; stride: phase of the walk, amount 0..1 */
    pose({ reach = 0, stride = 0, amount = 0, lean = 0, holding = false }) {
      const w = Math.sin(stride) * amount;
      arms.forEach(([u, f], i) => { u.rotation.x = -reach * 0.95 + (i ? -w : w) * 0.45 * (1 - reach); u.rotation.z = (i ? 1 : -1) * 0.07; f.rotation.x = -reach * 0.55 - 0.16 - amount * 0.25; });
      legs.forEach(([t, s], i) => { const a = i ? w : -w; t.rotation.x = -a * 0.5; s.rotation.x = Math.max(0, Math.sin(stride + (i ? 0.9 : 4.04))) * amount * 0.75; });
      torso.rotation.x = lean;
      box.visible = holding;
    }
  };
  g.userData.pose({});
  return g;
}

/* ---- the building: floor, markings, chargers, packing stations and the belt that takes the parcels away */
function makeSite({ W, D, kind, stations, aisles, crossing, front }) {
  const g = new THREE.Group(), long = W + 1.6, deep = front + 1.6, cx = (W - 1) / 2, cz = (front - 1) / 2 + 0.05;
  const floor = mesh(slab(long, deep, 0.4, 0.5, 0.05), new THREE.MeshStandardMaterial({ color: 0x20272d, roughness: 0.78 }), false);
  floor.position.set(cx, -0.2, cz);
  /* thin marks on the floor, all in one mesh for each colour */
  const pale = [], sand = [], teal = [], strip = (list, x, z, w, d) => list.push(P(flat(w, d), 0xffffff, [x, 0, z]));
  const corner = (list, x, z, r, l, t) => { for (const a of [-1, 1]) for (const b of [-1, 1]) { strip(list, x + a * (r - l / 2), z + b * r, l, t); strip(list, x + a * r, z + b * (r - l / 2), t, l); } };
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
    const k = kind(x, z);
    if (k === 1) { strip(pale, x, z, 0.09, 0.09); }
    if (k === 3) corner(pale, x, z, 0.45, 0.16, 0.022);
    if (k === 4) corner(teal, x, z, 0.47, 0.2, 0.035);
    if (k === 2) corner(pale, x, z, 0.47, 0.07, 0.018);
  }
  for (const x of aisles) for (let i = 0; i < crossing.length * 3 + 1; i++) strip(sand, x, crossing[0] - 0.45 + i * 0.33, 0.8, 0.14);
  strip(sand, cx, D - 0.42, W - 0.6, 0.05);
  const marks = [[pale, 0x9aa6af, 0.5], [sand, PAL.cap, 0.62], [teal, PAL.teal, 0.95]].map(([list, color, opacity]) => { const m = new THREE.Mesh(fuse(list), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false })); m.position.y = 0.006; m.renderOrder = 1; return m; });
  g.add(floor, ...marks);

  /* one charger in front of every dock, with its contact plate toward the robot */
  const post = fuse(P(cbox(0.34, 0.42, 0.13, 0.02), PAL.dark, [0, 0.21, -0.51]), P(cbox(0.24, 0.05, 0.03, 0.006), 0xb87b4b, [0, 0.15, -0.435]), P(cbox(0.36, 0.03, 0.15, 0.008), PAL.shell, [0, 0.43, -0.51]), P(cbox(0.5, 0.02, 0.3, 0.006), PAL.deep, [0, 0.01, -0.5]));
  const lamp = P(cbox(0.2, 0.012, 0.03, 0.003), 0xffffff, [0, 0.45, -0.5]), spots = [];
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) if (kind(x, z) === 3) spots.push([x, z, z === 0 ? 0 : x === 0 ? -Math.PI / 2 : Math.PI / 2]);
  const posts = many(post, paint({ roughness: 0.5 }), spots.length), lamps = many(lamp, new THREE.MeshBasicMaterial({ color: PAL.teal, toneMapped: false }), spots.length, false);
  spots.forEach(([x, z, a], i) => { place(posts, i, x, 0, z, a); place(lamps, i, x, 0, z, a); });
  g.add(posts, lamps);

  /* packing stations: a bench with a screen, a stand with empty boxes, and the belt behind it */
  const fixed = [], screens = [], mats = [], bz = D + 1.55, belt = D + 2.5;
  for (const x of stations) {
    fixed.push(P(cbox(2.7, 0.05, 0.72, 0.012), 0xcfd6da, [x, 0.86, bz]), P(cbox(2.6, 0.06, 0.6, 0.01), PAL.dark, [x, 0.8, bz]), P(cbox(2.5, 0.03, 0.56, 0.008), 0x7d8790, [x, 0.28, bz]));
    for (const a of [-1, 1]) for (const b of [-1, 1]) fixed.push(P(cbox(0.06, 0.82, 0.06, 0.008), PAL.dark, [x + a * 1.22, 0.41, bz + b * 0.27]));
    /* screen on an arm, turned to the person */
    fixed.push(P(drum(0.02, 0.5, 0.004, 12), PAL.metal, [x + 0.95, 1.12, bz + 0.2]), P(cbox(0.52, 0.33, 0.035, 0.012), PAL.deep, [x + 0.95, 1.42, bz + 0.19], [0.16, 0, 0]));
    screens.push(P(cbox(0.46, 0.27, 0.004, 0.001), 0x2f7f76, [x + 0.95, 1.422, bz + 0.168], [0.16, 0, 0]), P(cbox(0.3, 0.03, 0.004, 0.001), 0xbfeee7, [x + 0.89, 1.49, bz + 0.176], [0.16, 0, 0]), P(cbox(0.2, 0.03, 0.004, 0.001), 0x7ed6c9, [x + 0.84, 1.43, bz + 0.166], [0.16, 0, 0]));
    /* flat boxes below, open boxes and tape on the bench */
    fixed.push(P(cbox(0.7, 0.22, 0.46, 0.01), 0xa58b69, [x - 0.7, 0.41, bz]), P(cbox(0.6, 0.16, 0.44, 0.01), PAL.card, [x + 0.3, 0.38, bz]), P(drum(0.07, 0.06, 0.008, 20), PAL.cap, [x - 1.1, 0.915, bz + 0.12]), P(cbox(0.34, 0.2, 0.28, 0.01), PAL.card, [x - 0.78, 0.985, bz + 0.12]), P(cbox(0.36, 0.012, 0.13, 0.003), 0xc9baa2, [x - 0.78, 1.09, bz + 0.12]));
    /* standing mat, and a short post at each side of the person's space */
    mats.push(P(cbox(3.1, 0.02, 0.8, 0.008), 0xffffff, [x, 0.012, D + 0.55]));
    for (const a of [-1, 1]) fixed.push(P(drum(0.05, 0.95, 0.012, 16), PAL.cap, [x + a * 1.72, 0.475, D - 0.2]), P(drum(0.056, 0.12, 0.004, 16), PAL.deep, [x + a * 1.72, 0.7, D - 0.2]));
  }
  const from = -0.6, to = W - 0.45, len = to - from, mid = (from + to) / 2;
  for (const s of [-1, 1]) fixed.push(P(cbox(len, 0.1, 0.05, 0.012), PAL.dark, [mid, 0.62, belt + s * 0.33]), P(cbox(len, 0.014, 0.054, 0.004), PAL.metal, [mid, 0.676, belt + s * 0.33]));
  for (let x = from + 0.5; x < to; x += 2.6) for (const s of [-1, 1]) fixed.push(P(cbox(0.06, 0.6, 0.06, 0.008), PAL.dark, [x, 0.3, belt + s * 0.33]));
  fixed.push(P(cbox(1, 0.86, 0.95, 0.03), PAL.dark, [to - 0.45, 0.96, belt]), P(cbox(1.02, 0.03, 0.97, 0.01), 0x39434c, [to - 0.45, 1.4, belt]), P(cbox(0.02, 0.5, 0.56, 0.004), 0x0b0e11, [to - 0.96, 0.95, belt]));
  const mat = mesh(fuse(mats), new THREE.MeshStandardMaterial({ roughness: 0.9 }), false);
  g.add(mat, mesh(fuse(fixed), paint({ roughness: 0.55 })), mesh(fuse(screens), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), false));
  const count = Math.floor(len / 0.16), rollers = many(P(drum(0.032, 0.6, 0.004, 10), 0x8f99a3, O, [Math.PI / 2, 0, 0]), paint({ roughness: 0.35, metalness: 0.6 }), count, false);
  for (let i = 0; i < count; i++) place(rollers, i, from + (i + 0.5) * 0.16, 0.63, belt);
  g.add(rollers);

  /* aisle numbers, painted where a person walks in */
  const c = document.createElement('canvas');
  c.width = 128 * aisles.length; c.height = 128;
  const q = c.getContext('2d');
  q.fillStyle = '#fff'; q.font = '600 104px "Inter Var", Inter, system-ui, sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle';
  aisles.forEach((_, i) => q.fillText(String(i + 1), 128 * (i + 0.5), 70));
  const picture = new THREE.CanvasTexture(c);
  picture.anisotropy = 8;
  const digits = aisles.map((x, i) => {
    const p = flat(0.95, 0.95), uv = p.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setX(k, (uv.getX(k) + i) / aisles.length);
    return p.translate(x, 0.008, D + 0.05);
  });
  const digit = new THREE.Mesh(mergeGeometries(digits), new THREE.MeshBasicMaterial({ map: picture, color: PAL.cap, transparent: true, depthWrite: false }));
  digit.renderOrder = 2;
  g.add(digit);
  g.userData = {
    belt, bench: bz, end: to - 0.9,
    theme(dark) {
      floor.material.color.set(dark ? 0x222a30 : 0xb0b6b9);
      mat.material.color.set(dark ? 0x323b43 : 0x7f8b93);
      marks[0].material.color.set(dark ? 0x9aa6af : 0x7d8890);
      marks[1].material.color.set(dark ? PAL.cap : 0xb08d50); digit.material.color.set(dark ? PAL.cap : 0x9a783c);
      marks[2].material.color.set(dark ? PAL.teal : 0x0b7a70);
    }
  };
  return g;
}
const makeParcels = (n) => {
  const g = many(fuse(P(cbox(0.34, 0.22, 0.28, 0.012), PAL.card, [0, 0.11, 0]), P(cbox(0.344, 0.222, 0.05, 0.002), 0xc9baa2, [0, 0.11, 0]), P(cbox(0.1, 0.004, 0.07, 0.001), 0xf2f5f6, [0.08, 0.222, 0.08])), paint({ roughness: 0.7 }), n);
  g.count = 0;
  g.userData.set = (i, x, y, z, yaw) => place(g, i, x, y, z, yaw);
  return g;
};

export { makeParcels, makePerson, makeRobots, makeShelves, makeSite };
