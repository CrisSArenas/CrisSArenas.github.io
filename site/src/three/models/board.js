// A drone flight controller board, 36 x 36 mm on the usual 30.5 mm hole pattern. Units: 1 = 6 mm. Top copper at y = 0.
import * as THREE from 'three';
import { G, M, at, bake, cyl, ext, mat, metal, pipe, rbox } from '../parts.js';
function makeBoard({ pcb = 0x0d2b2b, trace = 0x1c6a62, gold = 0xc8a66b, led = 0x4fc1b0 } = {}) {
  const Pc = mat(pcb, { roughness: 0.38, clearcoat: 0.4, clearcoatRoughness: 0.3 }), Tr = mat(trace, { roughness: 0.4, clearcoat: 0.6 }), Au = metal(gold, 0.26), Ag = metal(0xd0d5d9, 0.28), St = metal(0xaab0b6, 0.3), K = mat(0x15181b, { roughness: 0.55, clearcoat: 0.1 }), K2 = mat(0x23282d, { roughness: 0.6 }), Ce = mat(0xb9a584, { roughness: 0.5 }), Cw = mat(0xe8e4d8, { roughness: 0.45 }), Le = new THREE.MeshStandardMaterial({ color: led, emissive: led, emissiveIntensity: 1.6 }), g = new THREE.Group(), T = 0.16;
  const s = new THREE.Shape(), a = 3, r = 0.45;
  s.moveTo(-a + r, -a);
  s.lineTo(a - r, -a);
  s.quadraticCurveTo(a, -a, a, -a + r);
  s.lineTo(a, a - r);
  s.quadraticCurveTo(a, a, a - r, a);
  s.lineTo(-a + r, a);
  s.quadraticCurveTo(-a, a, -a, a - r);
  s.lineTo(-a, -a + r);
  s.quadraticCurveTo(-a, -a, -a + r, -a);
  const H = 2.54;
  for (const [x2, y2] of [[H, H], [H, -H], [-H, H], [-H, -H]]) {
    const h = new THREE.Path();
    h.absarc(x2, y2, 0.27, 0, 6.2832, true);
    s.holes.push(h);
    g.add(M(pipe(0.42, 0.265, 0.014, 0.003), Au, [x2, 0.004, y2]));
  }
  g.add(M(ext(s, T, 0, 32), Pc, [0, -T / 2, 0], [-Math.PI / 2, 0, 0]));
  // copper under the solder mask: straight, 45 degrees, straight
  const seg = (x0, z0, x1, z1, w) => {
    const l = Math.hypot(x1 - x0, z1 - z0);
    if (l < 0.02) return;
    g.add(M(rbox(l + w, 0.008, w, 0.003, 1), Tr, [(x0 + x1) / 2, 0.003, (z0 + z1) / 2], [0, -Math.atan2(z1 - z0, x1 - x0), 0]));
  };
  const route = (x0, z0, x1, z1, first = 'x', w = 0.028) => {
    const dx = x1 - x0, dz = z1 - z0, m = Math.min(Math.abs(dx), Math.abs(dz)), sx = Math.sign(dx), sz = Math.sign(dz);
    if (first === 'x') {
      const k = Math.abs(dx) - m;
      const mx = x0 + sx * k * 0.5;
      seg(x0, z0, mx, z0, w);
      seg(mx, z0, mx + sx * m, z0 + sz * m, w);
      seg(mx + sx * m, z0 + sz * m, x1, z1, w);
      if (Math.abs(dz) > m) seg(mx + sx * m, z0 + sz * m, x1, z1, w);
    } else {
      const k = Math.abs(dz) - m, mz = z0 + sz * k * 0.5;
      seg(x0, z0, x0, mz, w);
      seg(x0, mz, x0 + sx * m, mz + sz * m, w);
      seg(x0 + sx * m, mz + sz * m, x1, z1, w);
    }
    g.add(M(pipe(0.05, 0.022, 0.012, 0.002, 20), Au, [x1, 0.005, z1]));
  };
  // processor: 64 pins, gull wings
  const cpu = [-0.15, 0.1];
  g.add(M(rbox(1.62, 0.2, 1.62, 0.03), K, [cpu[0], 0.15, cpu[1]]), M(cyl(0.05, 0.01, 0.003, 24), K2, [cpu[0] - 0.64, 0.253, cpu[1] - 0.64]));
  for (let i = 0; i < 16; i++) {
    const o = (i - 7.5) * 0.092;
    for (const [x2, z, ry] of [[1, o, 0], [-1, o, 0], [o, 1, 1], [o, -1, 1]]) {
      const px = ry ? x2 : x2 * 0.9, pz = ry ? z * 0.9 : z;
      g.add(M(rbox(ry ? 0.042 : 0.2, 0.03, ry ? 0.2 : 0.042, 0.006, 1), Ag, [cpu[0] + px, 0.03, cpu[1] + pz]), M(rbox(ry ? 0.042 : 0.05, 0.11, ry ? 0.05 : 0.042, 0.006, 1), Ag, [cpu[0] + (ry ? x2 : x2 * 0.825), 0.085, cpu[1] + (ry ? z * 0.825 : z)]));
    }
    if (i % 2 === 0) {
      route(cpu[0] + 1, cpu[1] + o, 1.55 + i % 4 * 0.13, cpu[1] + o * 1.9, 'x');
      route(cpu[0] - 1, cpu[1] + o, -1.65 - i % 4 * 0.1, cpu[1] + o * 1.8, 'x');
      route(cpu[0] + o, cpu[1] + 1, cpu[0] + o * 2.1, 1.75 + i % 4 * 0.1, 'z');
      route(cpu[0] + o, cpu[1] - 1, cpu[0] + o * 2, -1.55 - i % 4 * 0.12, 'z');
    }
  }
  // sensors, memory, regulator, crystal
  const imu = [1.55, -1.35], spare = [1.72, 1.12], baro = [-1.7, -1.35];
  // two gyros of the same kind: the second one is there for the day on which the first one fails
  for (const [x2, z] of [imu, spare]) {
    g.add(M(rbox(0.46, 0.14, 0.46, 0.015), K2, [x2, 0.09, z]), M(cyl(0.03, 0.006, 0.001, 20), Cw, [x2 - 0.15, 0.163, z - 0.15]));
    for (let i = 0; i < 4; i++) for (const q of [-1, 1]) g.add(M(rbox(0.05, 0.02, 0.05, 0.004, 1), Au, [x2 + (i - 1.5) * 0.11, 0.014, z + q * 0.25]), M(rbox(0.05, 0.02, 0.05, 0.004, 1), Au, [x2 + q * 0.25, 0.014, z + (i - 1.5) * 0.11]));
  }
  g.add(M(rbox(0.5, 0.2, 0.4, 0.04), St, [baro[0], 0.12, baro[1]]), M(cyl(0.035, 0.01, 0.001, 20), K, [baro[0] + 0.13, 0.222, baro[1] - 0.08]));
  const soic = (x2, z, w, d) => {
    g.add(M(rbox(w, 0.2, d, 0.02), K, [x2, 0.14, z]));
    for (let i = 0; i < 4; i++) for (const q of [-1, 1]) g.add(M(rbox(0.06, 0.03, 0.16, 0.006, 1), Ag, [x2 + (i - 1.5) * w * 0.24, 0.03, z + q * (d / 2 + 0.07)]));
  };
  soic(-1.75, 0.95, 0.62, 0.5);
  g.add(M(rbox(0.52, 0.3, 0.52, 0.07), K2, [1.75, 0.17, 0.05]), M(rbox(0.4, 0.01, 0.4, 0.01), mat(0x3a4046), [1.75, 0.323, 0.05]), M(rbox(0.42, 0.14, 0.3, 0.05), St, [-1.72, 0.09, -0.05]));
  // small parts in tidy rows
  const chip = (x2, z, turn = 0, m = Ce) => g.add(at(G(M(rbox(0.1, 0.075, 0.085, 0.008, 2), m), M(rbox(0.035, 0.08, 0.09, 0.008, 2), Ag, [-0.062, 0, 0]), M(rbox(0.035, 0.08, 0.09, 0.008, 2), Ag, [0.062, 0, 0])), [x2, 0.045, z], [0, turn ? Math.PI / 2 : 0, 0]));
  for (let i = 0; i < 5; i++) {
    chip(1.18 + i * 0.2, -0.72, 1, i % 2 ? K2 : Ce);
    chip(-2.1 + i * 0.19, -0.62, 1, i % 3 ? Ce : K2);
    chip(-2.1 + i * 0.19, 0.46, 1, K2);
    chip(1.36 + i * 0.19, 0.52, 1, i % 2 ? Ce : K2);
  }
  for (let i = 0; i < 7; i++) chip(-0.75 + i * 0.2, -1.3, 1, i % 3 ? Ce : K2);
  for (let i = 0; i < 4; i++) {
    chip(-1.15, -1.75 + i * 0.16, 0, K2);
    chip(0.95, -1.85 + i * 0.16, 0, i % 2 ? K2 : Ce);
  }
  for (let i = 0; i < 6; i++) chip(-0.7 + i * 0.22, 1.42, 1, i % 2 ? Ce : K2);
  // USB-C at the back edge, plugs at the front and left, motor pads on the right
  const oval = (w, h) => {
    const q = new THREE.Shape(), R = h / 2;
    q.moveTo(-w / 2 + R, -R);
    q.lineTo(w / 2 - R, -R);
    q.absarc(w / 2 - R, 0, R, -Math.PI / 2, Math.PI / 2);
    q.lineTo(-w / 2 + R, R);
    q.absarc(-w / 2 + R, 0, R, Math.PI / 2, Math.PI * 1.5);
    return q;
  };
  const shell = oval(1.48, 0.52);
  shell.holes.push(oval(1.38, 0.42));
  g.add(M(ext(shell, 1.15, 0.012, 24), Ag, [0, 0.27, -2.62]), M(ext(oval(1.46, 0.5), 0.06, 0.01, 24), Ag, [0, 0.27, -2.08]), M(ext(oval(1.38, 0.42), 0.7, 0, 24), K, [0, 0.27, -2.48]), M(rbox(1.05, 0.1, 0.4, 0.02), K2, [0, 0.27, -3]), M(rbox(0.16, 0.1, 0.3, 0.02), Ag, [-0.78, 0.05, -2.4]), M(rbox(0.16, 0.1, 0.3, 0.02), Ag, [0.78, 0.05, -2.4]));
  const plug = (x2, z, n, turn) => {
    const w = n * 0.21 + 0.24, b = G(M(rbox(w, 0.06, 0.62, 0.015), Cw, [0, 0.04, 0]), M(rbox(w, 0.46, 0.07, 0.015), Cw, [0, 0.24, -0.28]), M(rbox(0.08, 0.46, 0.62, 0.015), Cw, [-w / 2 + 0.04, 0.24, 0]), M(rbox(0.08, 0.46, 0.62, 0.015), Cw, [w / 2 - 0.04, 0.24, 0]), M(rbox(w, 0.07, 0.62, 0.015), Cw, [0, 0.46, 0]));
    for (let i = 0; i < n; i++) b.add(M(rbox(0.05, 0.05, 0.56, 0.008, 1), Au, [(i - (n - 1) / 2) * 0.21, 0.25, 0.02]), M(rbox(0.06, 0.03, 0.22, 0.005, 1), Ag, [(i - (n - 1) / 2) * 0.21, 0.02, -0.4]));
    g.add(at(b, [x2, 0, z], [0, turn, 0]));
  };
  plug(-0.75, 2.56, 6, 0);
  plug(1.05, 2.56, 5, 0);
  plug(-2.58, 0.1, 7, -Math.PI / 2);
  for (let m = 0; m < 4; m++) for (let i = 0; i < 2; i++) {
    const z = -1.55 + m * 0.92 + i * 0.34;
    g.add(M(rbox(0.42, 0.016, 0.24, 0.006, 2), Au, [2.72, 0.006, z]));
    if (!i) route(2.35, z, 2.52, z, 'x', 0.05);
  }
  const lamp = M(rbox(0.12, 0.08, 0.16, 0.015), Le, [-2.35, 0.05, -1.85]);
  g.add(lamp, M(rbox(0.12, 0.08, 0.16, 0.015), mat(0xe8e4d8), [-2.1, 0.05, -1.85]), M(rbox(0.34, 0.14, 0.26, 0.03), St, [-1.55, 0.08, -2.35]), M(cyl(0.07, 0.06, 0.015, 24), K, [-1.55, 0.17, -2.35]));
  // white print on the board
  const c = document.createElement('canvas');
  c.width = c.height = 2048;
  const x = c.getContext('2d'), u = (v) => (v + 3) / 6 * 2048;
  x.fillStyle = x.strokeStyle = 'rgba(236,240,240,.92)';
  x.lineWidth = 5;
  const box = (p, w, d) => x.strokeRect(u(p[0] - w / 2), u(p[1] - d / 2), w / 6 * 2048, d / 6 * 2048), tx = (t, px, pz, z = 44) => {
    x.font = `600 ${z}px Arial`;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(t, u(px), u(pz));
  };
  box(imu, 0.72, 0.72);
  box(spare, 0.72, 0.72);
  box(baro, 0.74, 0.6);
  tx('GYRO 1', 1.55, -1.88);
  tx('GYRO 2', 1.72, 1.66);
  tx('BARO', -1.7, -1.8);
  tx('USB', 1.12, -2.5);
  tx('REC', -0.75, 2.05);
  tx('GPS', 1.05, 2.05);
  tx('ESC', -2.05, 1.55);
  ['M1', 'M2', 'M3', 'M4'].forEach((t, i) => tx(t, 2.28, -1.38 + i * 0.92, 40));
  x.beginPath();
  x.moveTo(u(0), u(-1.62));
  x.lineTo(u(-0.12), u(-1.44));
  x.lineTo(u(0.12), u(-1.44));
  x.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 8;
  const pr = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  pr.rotation.x = -Math.PI / 2;
  pr.position.y = 0.009;
  pr.receiveShadow = true;
  g.add(pr);
  const c2 = document.createElement('canvas');
  c2.width = c2.height = 512;
  const y = c2.getContext('2d');
  y.fillStyle = 'rgba(200,206,210,.75)';
  y.font = '600 58px Arial';
  y.fillText('CA FC-01', 60, 260);
  y.font = '500 44px Arial';
  y.fillText('2026', 60, 325);
  const p2 = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(c2), transparent: true, roughness: 0.6, depthWrite: false }));
  p2.rotation.x = -Math.PI / 2;
  p2.position.set(cpu[0], 0.254, cpu[1]);
  g.add(p2);
  bake(g, [lamp]);
  g.userData = {
    lamp: Le,
    /* where things are, for labels and highlights: [x, y, z, radius] */
    marks: { cpu: [cpu[0], 0.25, cpu[1], 1.3], gyro: [imu[0], 0.16, imu[1], 0.46], spare: [spare[0], 0.16, spare[1], 0.46], baro: [baro[0], 0.22, baro[1], 0.46], radio: [-0.75, 0.5, 2.56, 0.95], power: [1.75, 0.32, 0.05, 0.42], motors: [2.72, 0.02, -0.03, 0.5], usb: [0, 0.5, -2.7, 0.95], led: [-2.35, 0.1, -1.85, 0.22] },
    /* the middle of each pair of motor pads */
    pads: [0, 1, 2, 3].map((m) => [2.72, 0.016, -1.38 + m * 0.92])
  };
  return g;
}
export {
  makeBoard
};
