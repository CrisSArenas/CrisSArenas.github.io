// A stopped wind turbine, designed for this site. Real size: 1 unit = 1 m.
// The blades are built from the functions the simulation measures distance with, so what you see is what the drone avoids.
import * as THREE from 'three';
import { G, M, at, bake, cyl, ext, mat, metal, pipe, rbox as box, rod, turned } from '../parts.js';
const AROUND = 26, rbox = (w, h, d, r) => box(w, h, d, r, 2);
/* one blade skin: rings of points from the trailing edge, over the front, around the leading edge, and back */
function bladeSkin(spec, colors) {
  const { length, root } = spec.TURBINE, rs = [], bands = [22.3, 23.5];
  for (let r = root - 0.35; r < length; r += r < 6 ? 0.22 : r > 24.2 ? 0.09 : 0.4) rs.push(r);
  bands.forEach((b) => rs.push(b - 0.001, b + 0.001));
  rs.push(length - 0.02, length);
  rs.sort((a, b) => a - b);
  const pos = [], nor = [], col = [], idx = [], n = 2 * AROUND + 2, base = new THREE.Color(colors.shell), gold = new THREE.Color(colors.cap), film = base.clone().multiplyScalar(0.9), c = new THREE.Color();
  for (const r of rs) {
    const k = Math.min(length - 1e-3, Math.max(root, r));
    for (let side = 1; side >= -1; side -= 2) for (let j = 0; j <= AROUND; j++) {
      const t = side > 0 ? 1 - j / AROUND : j / AROUND, u = 0.5 - 0.5 * Math.cos(Math.PI * t), p = spec.skin(k, Math.min(1, u), side), m = spec.normal(k, u, side);
      pos.push(p[0], r, p[2]);
      nor.push(...m);
      c.copy(r > bands[0] && r < bands[1] ? gold : r > 13 && u < 0.045 ? film : base);
      col.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < rs.length - 1; i++) for (let j = 0; j < n - 1; j++) {
    const a = i * n + j;
    idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n);
  }
  const last = (rs.length - 1) * n;
  for (let j = 1; j < n - 1; j++) idx.push(last, last + j, last + j + 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  /* for every point of the skin: when it was photographed, and how clearly (0 to 1) */
  g.setAttribute('seen', new THREE.Float32BufferAttribute(Float32Array.from({ length: pos.length / 3 * 2 }, (_, i) => i % 2 ? 0 : 1e9), 2));
  g.setIndex(idx);
  return g;
}
/* a small sheet that lies on the skin, for damage and numbers. Chordwise position is signed: negative runs over the leading edge to the other side. */
function patch(spec, { r, u, side, along, across, lift = 0.012 }) {
  const nx = 14, ny = 14, pos = [], uv = [], nor = [], idx = [], c = spec.chord(r);
  for (let i = 0; i <= ny; i++) for (let j = 0; j <= nx; j++) {
    const y = Math.min(spec.TURBINE.length - 0.03, r + (i / ny - 0.5) * along), s = u + (j / nx - 0.5) * across / c, sd = s < 0 ? -side : side, k = Math.min(0.99, Math.abs(s)), p = spec.skin(y, k, sd), m = spec.normal(y, k, sd);
    pos.push(p[0] + m[0] * lift, y, p[2] + m[2] * lift);
    nor.push(...m);
    uv.push(side > 0 ? 1 - j / nx : j / nx, i / ny);
  }
  for (let i = 0; i < ny; i++) for (let j = 0; j < nx; j++) {
    const a = i * (nx + 1) + j, b = a + nx + 1;
    side > 0 ? idx.push(a, b, a + 1, a + 1, b, b + 1) : idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const decal = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, side: THREE.DoubleSide }); };
/* the four kinds of damage, painted. rnd is a repeatable random source. */
function damagePicture(kind, rnd) {
  const [c, g] = canvas(512, 512);
  const blob = (x, y, r, rough, n = 40) => { g.beginPath(); for (let i = 0; i <= n; i++) { const a = i / n * 6.2832, q = r * (1 - rough + 2 * rough * rnd()); g.lineTo(x + q * Math.cos(a), y + q * Math.sin(a)); } g.closePath(); g.fill(); };
  if (kind === 'crack') {
    const line = (x, y, a, len, w) => {
      g.lineCap = 'round';
      while (len > 0 && w > 0.6) {
        const s = 9 + 13 * rnd(), X = x + s * Math.cos(a), Y = y + s * Math.sin(a);
        g.lineWidth = w;
        g.beginPath(); g.moveTo(x, y); g.lineTo(X, Y); g.stroke();
        x = X; y = Y; len -= s; a += (rnd() - 0.5) * 1.1; w *= 0.985;
        if (rnd() < 0.13 && w > 2.5) line(x, y, a + (rnd() < 0.5 ? -1 : 1) * (0.6 + 0.5 * rnd()), len * 0.45, w * 0.6);
      }
    };
    g.strokeStyle = 'rgba(60,66,72,.25)'; g.shadowColor = 'rgba(40,46,52,.5)'; g.shadowBlur = 16;
    g.strokeStyle = '#14181b';
    line(250, 256, -1.15, 260, 8.5); line(250, 256, 1.95, 250, 8.5);
  } else if (kind === 'edge') {
    /* the coating is worn through along the front edge: rough, brown and grey, ragged borders */
    for (let i = 0; i < 260; i++) { const y = 20 + 472 * rnd(), f = Math.sin(Math.PI * y / 512) ** 0.6, x = 256 + (rnd() + rnd() + rnd() - 1.5) * 150 * f; g.fillStyle = ['rgba(92,80,62,.75)', 'rgba(126,112,90,.7)', 'rgba(66,62,56,.8)', 'rgba(150,140,122,.6)'][i % 4]; blob(x, y, (5 + 22 * rnd()) * f, 0.35, 14); }
    for (let i = 0; i < 120; i++) { g.fillStyle = 'rgba(38,36,34,.8)'; blob(256 + (rnd() + rnd() - 1) * 130, 40 + 432 * rnd(), 2 + 5 * rnd(), 0.4, 9); }
  } else if (kind === 'burn') {
    for (let i = 0; i < 90; i++) { const a = 6.2832 * rnd(), q = 210 * rnd() ** 1.4; g.fillStyle = `rgba(32,29,27,${0.13 * (1 - q / 230)})`; blob(256 + q * Math.cos(a), 256 + q * Math.sin(a) * 1.1, 26 + 50 * rnd(), 0.3, 22); }
    g.fillStyle = '#0d0c0c'; blob(256, 256, 34, 0.3, 26);
    g.strokeStyle = 'rgba(20,18,17,.85)';
    for (let i = 0; i < 11; i++) { let a = i / 11 * 6.2832 + rnd(), x = 256, y = 256; g.lineWidth = 5; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 7; k++) { a += (rnd() - 0.5) * 0.9; x += (12 + 13 * rnd()) * Math.cos(a); y += (12 + 13 * rnd()) * Math.sin(a); g.lineTo(x, y); } g.stroke(); }
  } else {
    g.fillStyle = 'rgba(30,34,38,.35)'; blob(262, 264, 172, 0.16, 46);
    g.fillStyle = '#8b8069'; blob(256, 256, 164, 0.17, 46);
    for (let i = 0; i < 26; i++) { g.fillStyle = i % 2 ? 'rgba(112,102,82,.55)' : 'rgba(160,150,128,.5)'; blob(256 + (rnd() - 0.5) * 210, 256 + (rnd() - 0.5) * 210, 10 + 26 * rnd(), 0.3, 14); }
    g.fillStyle = '#7d745f'; for (let i = 0; i < 9; i++) blob(256 + (rnd() - 0.5) * 440, 256 + (rnd() - 0.5) * 440, 8 + 13 * rnd(), 0.3, 12);
  }
  return c;
}
function makeTurbine(spec, { shell = 0xe8edef, cap = 0xc8a66b, dark = 0x46515b, seam = 0x4fc1b0 } = {}) {
  const { TURBINE: T, ANGLES } = spec, S = mat(shell, { roughness: 0.42, clearcoat: 0.3 }), D = mat(dark, { roughness: 0.6 }), C = mat(cap), A = metal(0xaab1b7, 0.42), B = metal(0x5d666e, 0.5), K = mat(0x20262b, { roughness: 0.7, clearcoat: 0 }), stone = mat(0x9aa2a8, { roughness: 0.95, clearcoat: 0 });
  const [hx, hy, hz] = T.hub, top = T.tower.top, at_ = (y) => T.tower.r0 + (T.tower.r1 - T.tower.r0) * y / top;
  /* ---- tower: four sections bolted together, a door, stairs */
  const tower = G(M(turned([[0, 0], [T.tower.r0, 0], [T.tower.r1, top], [0, top]], 80), S));
  for (const y of [0.32, 11, 22.4, 33.6]) tower.add(M(pipe(at_(y) + 0.022, at_(y) - 0.1, 0.05, 0, 72), B, [0, y, 0]), M(pipe(at_(y) + 0.012, at_(y) - 0.1, 0.16, 0, 72), S, [0, y, 0]));
  tower.add(M(turned([[0, -0.4], [4.6, -0.4], [4.6, 0.06, 0.05], [2.2, 0.3, 0.05], [2.2, 0.34], [0, 0.34]], 96), stone));
  const door = G(M(rbox(1.16, 2.5, 0.3, 0.14), D, [0, 1.28, 0]), M(rbox(0.94, 2.26, 0.32, 0.1), S, [0, 1.28, 0.02]), M(rbox(0.56, 0.5, 0.04, 0.02), K, [0, 0.72, 0.19]), ...[0, 1, 2, 3].map((i) => M(rbox(0.5, 0.03, 0.05, 0.01), B, [0, 0.56 + i * 0.105, 0.21])), M(rbox(0.05, 0.3, 0.07, 0.02), B, [0.36, 1.35, 0.21]), M(rbox(1.3, 0.07, 0.5, 0.02), D, [0, 2.66, 0.12]));
  const landing = G(M(rbox(1.7, 0.09, 1.3, 0.02), B, [0, -0.04, 0.72]), [0, 1, 2, 3, 4].map((i) => M(rbox(1.2, 0.06, 0.3, 0.015), B, [0, -0.28 - i * 0.24, 1.52 + i * 0.28])));
  for (const s of [-1, 1]) landing.add(rod([s * 0.8, 0, 0.2], [s * 0.8, 1.05, 0.2], 0.025, C), rod([s * 0.8, 0, 1.34], [s * 0.8, 1.05, 1.34], 0.025, C), rod([s * 0.8, 1.05, 0.2], [s * 0.8, 1.05, 1.34], 0.028, C), rod([s * 0.8, 1.05, 1.34], [s * 0.62, -0.25, 2.72], 0.028, C), rod([s * 0.62, -0.25, 2.72], [s * 0.62, -1.2, 2.72], 0.025, C));
  tower.add(at(G(door, landing), [0.62, 1.55, T.tower.r0 - 0.14], [0, 0.32, 0]));
  /* ---- nacelle */
  const [nx, ny, nz] = T.nacelle.at, [wx, wy, wz] = T.nacelle.half, side = new THREE.Shape();
  side.moveTo(wz - 0.5, -wy + 0.35); side.quadraticCurveTo(wz - 0.1, -wy + 0.4, wz - 0.1, -wy + 0.85); side.lineTo(wz - 0.1, wy - 0.75); side.quadraticCurveTo(wz - 0.15, wy - 0.3, wz - 0.7, wy - 0.24);
  side.lineTo(-wz + 1.1, wy - 0.24); side.quadraticCurveTo(-wz + 0.3, wy - 0.26, -wz + 0.24, wy - 0.95); side.lineTo(-wz + 0.5, -wy + 0.8); side.quadraticCurveTo(-wz + 0.6, -wy + 0.35, -wz + 1.2, -wy + 0.35); side.closePath();
  const house = G(M(ext(side, 2 * wx - 0.62, 0.24, 28), S, [0, 0, 0], [0, -Math.PI / 2, 0]), [-1, 1].map((s) => G(M(rbox(0.03, 2 * wy - 1.15, 0.035, 0.01), K, [s * (wx - 0.065), 0, 0.7]), M(rbox(0.03, 0.035, 5.6, 0.01), K, [s * (wx - 0.065), -0.62, -0.1]), ...[0, 1, 2, 3, 4].map((i) => M(rbox(0.04, 0.05, 1.15, 0.015), K, [s * (wx - 0.062), 0.62 - i * 0.14, -2.35])))));
  house.add(M(rbox(2.3, 1, 0.5, 0.06), D, [0, wy + 0.32, -2.6]), M(rbox(2.06, 0.8, 0.53, 0.02), K, [0, wy + 0.32, -2.6]), ...Array.from({ length: 9 }, (_, i) => M(rbox(0.05, 0.8, 0.56, 0.01), B, [-0.92 + i * 0.23, wy + 0.32, -2.6])), M(rbox(1, 0.07, 1.2, 0.03), D, [0, wy - 0.02, 0.4]));
  for (const s of [-1, 1]) house.add(rod([s * 1.08, wy - 0.05, -1.9], [s * 1.08, wy + 0.72, -1.9], 0.025, C), rod([s * 1.08, wy + 0.72, -1.9], [s * 1.08, wy + 0.72, 1.7], 0.028, C), rod([s * 1.08, wy + 0.72, 1.7], [s * 1.08, wy - 0.05, 1.7], 0.025, C), rod([s * 1.08, wy - 0.05, -0.1], [s * 1.08, wy + 0.72, -0.1], 0.025, C));
  house.add(rod([0.5, wy + 0.7, -2.6], [0.5, wy + 2, -2.6], 0.03, B), rod([-0.5, wy + 0.7, -2.6], [-0.5, wy + 1.8, -2.6], 0.03, B), M(turned([[0, 0], [0.09, 0, 0.02], [0.09, 0.2, 0.04], [0, 0.22]], 24), C, [0, wy + 0.82, -2.6]));
  const cups = at(G([0, 1, 2].map((i) => { const a = i * 2.0944; return G(rod([0, 0, 0], [0.24 * Math.cos(a), 0, 0.24 * Math.sin(a)], 0.012, B), M(new THREE.SphereGeometry(0.075, 16, 12), K, [0.27 * Math.cos(a), 0, 0.27 * Math.sin(a)])); })), [0.5, wy + 2.02, -2.6]), vane = at(G(M(rbox(0.02, 0.2, 0.42, 0.008), C, [0, 0.03, -0.2]), rod([0, 0, 0], [0, 0, 0.32], 0.014, B)), [-0.5, wy + 1.85, -2.6]);
  house.add(cups, vane, M(cyl(T.tower.r1 + 0.1, 0.5, 0.05, 72), D, [0, -wy + 0.08, -nz]));
  at(house, [nx, ny, nz]);
  /* ---- rotor */
  const rotor = at(new THREE.Group(), T.hub, [-T.tilt, 0, 0]), nose = G(M(turned([[0, -1.18], [1.28, -1.18, 0.06], [1.42, -0.7, 0.3], [1.42, 0.5, 0.45], [1.12, 1.25, 0.6], [0.5, 1.82, 0.4], [0, 1.9]], 72), S), M(pipe(1.33, 1, 0.1, 0, 72), K, [0, -1.12, 0]), M(turned([[0, 1.905], [0.3, 1.86, 0.02], [0.3, 1.8], [0, 1.8]], 48), C, [0, 0.005, 0]));
  nose.rotation.x = Math.PI / 2;
  rotor.add(nose);
  const tint = { value: 0 }, now = { value: 0 }, tone = { value: new THREE.Color(seam) };
  const skinMat = mat(0xffffff, { roughness: 0.36, clearcoat: 0.35, vertexColors: true });
  /* the parts of the skin that have been photographed take a light teal tone */
  skinMat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTint: tint, uNow: now, uTone: tone });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 seen; varying float vSeen; uniform float uNow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSeen = seen.y * smoothstep(0., .7, uNow - seen.x);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vSeen; uniform float uTint; uniform vec3 uTone;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, uTone * (.45 + .55 * diffuseColor.r), vSeen * uTint);');
  };
  const skinGeo = bladeSkin(spec, { shell, cap });
  const blades = ANGLES.map((a, i) => {
    const mesh = new THREE.Mesh(i ? skinGeo.clone() : skinGeo, skinMat), [c, g] = canvas(128, 128);
    mesh.castShadow = mesh.receiveShadow = true;
    g.fillStyle = '#39434c'; g.font = '700 118px "Inter Var", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(i + 1), 64, 70);
    const paint = decal(c), number = [1, -1].map((side) => { const m = new THREE.Mesh(patch(spec, { r: 4.6, u: 0.4, side, along: 1.15, across: 1.15 }), paint); m.receiveShadow = true; return m; });
    const fixed = G(M(pipe(0.68, 0.5, 0.16, 0, 56), K, [0, 1.3, 0]), M(turned([[0.5, 0.75], [0.72, 0.75, 0.04], [0.72, 1.22, 0.04], [0.5, 1.22]], 56), S), [1, -1].map((s) => { const p = spec.skin(25.25, 0.35, s); return M(cyl(0.05, 0.02, 0.004, 20), A, [p[0], 25.25, p[2]], [Math.PI / 2, 0, 0]); }), Array.from({ length: 20 }, (_, k) => M(cyl(0.026, 0.05, 0, 7), A, [0.64 * Math.cos(k * 0.31416), 1.4, 0.64 * Math.sin(k * 0.31416)])));
    bake(fixed);
    const b = G(mesh, number, fixed);
    b.rotation.z = -a;
    b.userData.mesh = mesh;
    rotor.add(b);
    return b;
  });
  bake(tower);
  bake(house, [cups, vane]);
  bake(nose);
  const g = G(tower, house, rotor), marks = [];
  g.userData = {
    blades, tint, now, tone, cups, vane,
    /* a slightly darker white, so that it stands out on a white page */
    shade(k) { S.color.set(shell).multiplyScalar(k); skinMat.color.setScalar(k); },
    /* paint damage onto the blades; calling it again replaces what was there */
    damage(list, rnd) {
      marks.splice(0).forEach((m) => { m.removeFromParent(); m.geometry.dispose(); m.material.map.dispose(); m.material.dispose(); });
      for (const d of list) {
        const edge = d.kind === 'edge', m = new THREE.Mesh(patch(spec, { r: d.r, u: edge ? 0 : d.u, side: d.side, along: d.size * (d.kind === 'crack' ? 1.15 : 1), across: edge ? 0.55 : Math.min(d.size, spec.chord(d.r) * 0.72) }), decal(damagePicture(d.kind, rnd)));
        m.receiveShadow = true;
        blades[d.blade].add(m);
        marks.push(m);
      }
    },
    clean() { blades.forEach((b) => { const s = b.userData.mesh.geometry.getAttribute('seen'); s.array.forEach((_, i, a) => { a[i] = i % 2 ? 0 : 1e9; }); s.needsUpdate = true; }); }
  };
  return g;
}
export {
  makeTurbine
};
