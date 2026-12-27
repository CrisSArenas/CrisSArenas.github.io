/* What stands around the turbine: the field, the track, the landing pad, a van, a windsock and the sky of the photographs. 1 unit = 1 m. */
import * as THREE from 'three';
import { G, M, at, bake, cyl, ext, mat, metal, pipe, rbox as box, rod, turned } from '@/three/parts.js';
import { PAD } from './plan.ts';
import { random } from './turbine.ts';

const rbox = (w: number, h: number, d: number, r: number) => box(w, h, d, r, 2);
const SIZE = 230, PX = 2048;
/* the ground seen from above, in shades of grey: fields in strips, a gravel track, the hard ground a crane once stood on */
function groundPicture() {
  const c = document.createElement('canvas'), k = PX / SIZE, rnd = random(5);
  c.width = c.height = PX;
  const g = c.getContext('2d')!, X = (x: number) => (x + SIZE / 2) * k, box = (x: number, z: number, w: number, h: number, fill: string) => { g.fillStyle = fill; g.fillRect(X(x), X(z), w * k, h * k); };
  g.fillStyle = '#9a9a9a'; g.fillRect(0, 0, PX, PX);
  g.save(); g.translate(PX / 2, PX / 2); g.rotate(-.16);
  const fields: [number, number, number, number, number][] = [[-150, -150, 118, 128, 134], [-28, -150, 96, 128, 160], [72, -150, 90, 128, 142], [-150, -18, 128, 74, 164], [22, -18, 140, 74, 146], [-150, 60, 150, 90, 140], [4, 60, 160, 90, 158]];
  for (const [x, z, w, h, v] of fields) {
    g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x * k, z * k, w * k, h * k);
    g.save(); g.beginPath(); g.rect(x * k, z * k, w * k, h * k); g.clip();
    const across = (x + z) % 4 === 0, step = 2.4;
    for (let i = 0; i < (across ? h : w) / step; i++) { const d = v + (i % 2 ? 9 : -9) + (rnd() - .5) * 8; g.fillStyle = `rgb(${d},${d},${d})`; if (across) g.fillRect(x * k, (z + i * step) * k, w * k, step * k); else g.fillRect((x + i * step) * k, z * k, step * k, h * k); }
    g.restore();
  }
  g.restore();
  /* the track, with two worn lines */
  const road = (w: number, color: string, off = 0) => { g.strokeStyle = color; g.lineWidth = w * k; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(X(-115), X(66 + off)); g.bezierCurveTo(X(-50), X(66 + off), X(-20), X(58 + off), X(0 + off), X(50)); g.bezierCurveTo(X(10 + off), X(38), X(6 + off), X(24), X(4 + off), X(9)); g.stroke(); };
  road(6.4, '#8b8b8b'); road(5.2, '#c9c9c9'); road(.7, '#aeaeae', 1.1); road(.7, '#aeaeae', -1.1);
  box(PAD[0] - 9, PAD[2] - 7, 18, 14, '#c4c4c4'); box(-6, 4, 22, 13, '#c6c6c6');
  g.fillStyle = '#c9c9c9'; g.beginPath(); g.arc(X(0), X(0), 8 * k, 0, 7); g.fill();
  /* grain, so that the ground passes by */
  for (let i = 0; i < 26000; i++) { const v = rnd() < .5 ? 0 : 255; g.fillStyle = `rgba(${v},${v},${v},${.03 + .07 * rnd()})`; const s = 1 + 3.2 * rnd(); g.fillRect(PX * rnd(), PX * rnd(), s, s); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 12;
  return t;
}
function fade() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d')!, r = g.createRadialGradient(256, 256, 0, 256, 256, 256);
  for (const [s, v] of [[0, 255], [.42, 255], [.62, 160], [.82, 46], [1, 0]] as const) r.addColorStop(s, `rgb(${v},${v},${v})`);
  g.fillStyle = r; g.fillRect(0, 0, 512, 512);
  return new THREE.CanvasTexture(c);
}
export function makeGround() {
  const m = new THREE.Mesh(new THREE.CircleGeometry(SIZE / 2, 96), new THREE.MeshStandardMaterial({ map: groundPicture(), alphaMap: fade(), transparent: true, roughness: .95, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.receiveShadow = true; m.renderOrder = -1;
  return m;
}

/* the sky, only for the drone's own camera: brighter toward the horizon */
export function makeSky() {
  const g = new THREE.SphereGeometry(300, 32, 24), p = g.getAttribute('position'), col: number[] = [], low = new THREE.Color(0xaebcc4), high = new THREE.Color(0x55697a), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) { c.copy(low).lerp(high, Math.min(1, Math.max(0, p.getY(i) / 170)) ** .7); col.push(c.r, c.g, c.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false }));
  m.renderOrder = -2; m.visible = false;
  return m;
}
export const HORIZON = 0xaebcc4;

/* landing pad: a folding mat, 2.4 m across, with a ring the drone can see */
export function makePad() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = '#2a3238'; g.fillRect(0, 0, 512, 512);
  g.strokeStyle = '#c8a66b'; g.lineWidth = 16; g.beginPath(); g.arc(256, 256, 226, 0, 7); g.stroke();
  g.strokeStyle = '#e8edef'; g.lineWidth = 12; g.beginPath(); g.arc(256, 256, 118, 0, 7); g.stroke();
  g.lineWidth = 12; g.beginPath(); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; g.moveTo(256 + 142 * Math.cos(a), 256 + 142 * Math.sin(a)); g.lineTo(256 + 200 * Math.cos(a), 256 + 200 * Math.sin(a)); } g.stroke();
  g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 3; g.beginPath(); g.moveTo(256, 0); g.lineTo(256, 512); g.moveTo(0, 256); g.lineTo(512, 256); g.stroke();
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const top = new THREE.Mesh(new THREE.CircleGeometry(1.25, 72), new THREE.MeshStandardMaterial({ map, roughness: .85 }));
  top.rotation.x = -Math.PI / 2; top.position.y = .034; top.receiveShadow = true;
  return at(G(M(cyl(1.27, .03, .008, 72), mat(0x20272c, { roughness: .9, clearcoat: 0 }), [0, .016, 0]), top), [PAD[0], 0, PAD[2]]);
}

/* a small van, 4.9 m long, for scale */
export function makeVan() {
  const S = mat(0xdfe5e8, { roughness: .35, clearcoat: .6 }), K = mat(0x171c20, { roughness: .25, clearcoat: .8 }), D = mat(0x39434c, { roughness: .7 }), C = mat(0xc8a66b), R = mat(0x14171a, { roughness: .9, clearcoat: 0 }), A = metal(0xaab1b7, .4), s = new THREE.Shape();
  s.moveTo(-2.4, .42); s.lineTo(-2.42, 1.95); s.quadraticCurveTo(-2.4, 2.12, -2.2, 2.13); s.lineTo(.72, 2.12); s.quadraticCurveTo(1, 2.1, 1.16, 1.92); s.lineTo(1.72, 1.24); s.quadraticCurveTo(2.36, 1.14, 2.42, .92); s.lineTo(2.44, .5); s.quadraticCurveTo(2.42, .4, 2.3, .4); s.closePath();
  const glass = new THREE.Shape(); glass.moveTo(.28, 1.3); glass.lineTo(.28, 1.86); glass.lineTo(.86, 1.86); glass.quadraticCurveTo(1, 1.84, 1.1, 1.72); glass.lineTo(1.46, 1.3); glass.closePath();
  const g = G(M(ext(s, 1.72, .06, 20), S), M(ext(glass, 1.83, .008, 12), K), M(rbox(.05, .72, 1.5, .02), K, [1.475, 1.62, 0], [0, 0, .69]), M(rbox(2.4, .09, 1.86, .02), C, [-1.05, .98, 0]), M(rbox(4.9, .18, 1.8, .05), D, [0, .44, 0]), M(rbox(.06, .16, 1.3, .02), K, [2.46, .8, 0]), [-1, 1].map(z => G(M(rbox(.05, .13, .3, .03), A, [2.42, .98, z * .68]), M(rbox(.05, .36, .12, .02), C, [-2.45, 1.2, z * .8]), M(rbox(.18, .24, .1, .04), D, [1.02, 1.36, z * 1.02]), M(rbox(.02, 1.2, .012, .004), D, [.18, 1.25, z * .922]), M(rbox(.02, 1.2, .012, .004), D, [-1.1, 1.25, z * .922]))), M(rbox(1.9, .05, .08, .02), D, [-1, 2.24, .6]), M(rbox(1.9, .05, .08, .02), D, [-1, 2.24, -.6]), [-1.8, -.2].map(x => M(rbox(.07, .09, 1.5, .02), D, [x, 2.2, 0])));
  for (const x of [-1.5, 1.52]) for (const z of [-1, 1]) g.add(M(turned([[0, -.11], [.34, -.11, .05], [.35, .11, .05], [.24, .12], [0, .1]], 36), R, [x, .35, z * .82], [z * Math.PI / 2, 0, 0]), M(turned([[0, 0], [.22, 0, .02], [.2, .02], [0, .035]], 32), A, [x, .35, z * .93], [z * Math.PI / 2, 0, 0]));
  return bake(at(G(g), [PAD[0] - 6.4, 0, PAD[2] - 2.6], [0, .5, 0]));
}

/* a windsock: it hangs in calm air, and stands straight out from about 8 m/s */
export function makeSock() {
  const pole = G(rod([0, 0, 0], [0, 3.6, 0], .03, metal(0x8a939a, .4)), M(cyl(.3, .06, .02, 40), mat(0x39434c), [0, .03, 0]), M(new THREE.TorusGeometry(.19, .014, 10, 40), metal(0x8a939a, .4), [.2, 3.5, 0], [0, Math.PI / 2, 0]));
  const cloth = [0xc8a66b, 0xeef1f2].map(c => mat(c, { roughness: .8, clearcoat: 0, side: THREE.DoubleSide })), joints: any[] = [];
  let parent: any = at(new THREE.Group(), [.2, 3.5, 0]);
  const head = parent;
  for (let i = 0; i < 6; i++) {
    const j = at(new THREE.Group(), [i ? .3 : 0, 0, 0]), a = .19 - i * .017, b = .19 - (i + 1) * .017, cone = new THREE.CylinderGeometry(b, a, .305, 28, 1, true);
    cone.rotateZ(-Math.PI / 2); cone.translate(.15, 0, 0);
    j.add(M(cone, cloth[i % 2])); parent.add(j); parent = j; joints.push(j);
  }
  const g = at(G(bake(pole), head), [PAD[0] + 3.4, 0, PAD[2] - 5.2]);
  g.userData.blow = (speed: number, bearing: number, t: number) => {
    g.rotation.y = bearing + .1 * Math.sin(t * .9) * Math.min(1, speed / 4);
    const droop = Math.max(.02, 1 - speed / 9);
    joints.forEach((j, i) => { j.rotation.z = i ? -droop * .16 + .035 * Math.min(1, speed / 6) * Math.sin(t * (3 + speed * .55) - i * 1.1) : -1.25 * droop; j.rotation.y = i ? .05 * Math.min(1, speed / 6) * Math.sin(t * (2.6 + speed * .5) - i * 1.3 + 1) : 0; });
  };
  return g;
}

/* the ground station: a case, and an antenna on a tripod */
export function makeStation() {
  const K = mat(0x2b343c, { roughness: .6 }), C = mat(0xc8a66b), A = metal(0x8a939a, .4), T = new THREE.MeshStandardMaterial({ color: 0x4fc1b0, emissive: 0x4fc1b0, emissiveIntensity: 1 });
  const g = G(M(rbox(.62, .3, .44, .05), K, [0, .17, 0]), M(rbox(.64, .03, .1, .01), C, [0, .2, 0]), at(G(M(rbox(.6, .36, .04, .02), K, [0, .18, 0]), M(rbox(.5, .27, .02, .01), T, [0, .18, .02])), [0, .3, -.2], [-.32, 0, 0]), [0, 1, 2].map(i => { const a = i * 2.0944 + .4; return rod([.95 + .34 * Math.cos(a), 0, .34 * Math.sin(a)], [.95, 1.1, 0], .014, A); }), rod([.95, 1.05, 0], [.95, 1.42, 0], .018, A), M(rbox(.24, .24, .04, .02), K, [.95, 1.52, 0], [-.5, 0, 0]), M(pipe(.03, .02, .14, .003, 20), C, [.95, 1.4, 0]));
  return bake(at(G(g), [PAD[0] + 2.7, 0, PAD[2] + .9], [0, -.5, 0]));
}
