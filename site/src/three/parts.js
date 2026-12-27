// Machine parts with real edges: every solid is turned or extruded with a small chamfer.
import * as THREE from 'three';
import { toCreasedNormals, mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
const mat = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.42, metalness: 0, clearcoat: 0.25, clearcoatRoughness: 0.35, ...o });
const metal = (color = 0xb9bec4, roughness = 0.34, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness, metalness: 1, ...o });
const M = (g, m, p = [0, 0, 0], r = [0, 0, 0]) => {
  const x = new THREE.Mesh(g, m);
  x.position.set(...p);
  x.rotation.set(...r);
  x.castShadow = x.receiveShadow = true;
  return x;
};
const G = (...k) => {
  const g = new THREE.Group();
  k.flat().filter(Boolean).forEach((x) => g.add(x));
  return g;
};
const at = (o, p = [0, 0, 0], r = [0, 0, 0]) => {
  o.position.set(...p);
  o.rotation.set(...r);
  return o;
};
// a turned part along y from a list of [radius, height]; corners with a third value are rounded by that radius
function turned(pts, seg = 96) {
  const out = [];
  pts.forEach((p, i) => {
    const [r, y, f] = p;
    if (!f || !i || i === pts.length - 1) {
      out.push(new THREE.Vector2(r, y));
      return;
    }
    const a = new THREE.Vector2(r, y), b = new THREE.Vector2(...pts[i - 1].slice(0, 2)).sub(a), c = new THREE.Vector2(...pts[i + 1].slice(0, 2)).sub(a), k = Math.min(f, b.length() * 0.49, c.length() * 0.49);
    b.setLength(k).add(a);
    c.setLength(k).add(a);
    for (let j = 0; j <= 7; j++) {
      const t = j / 7;
      out.push(new THREE.Vector2((1 - t) ** 2 * b.x + 2 * t * (1 - t) * a.x + t * t * c.x, (1 - t) ** 2 * b.y + 2 * t * (1 - t) * a.y + t * t * c.y));
    }
  });
  return toCreasedNormals(new THREE.LatheGeometry(out, seg), 0.5);
}
const cyl = (r, h, c = 0.03, seg = 72) => turned([[0, -h / 2], [r, -h / 2, c], [r, h / 2, c], [0, h / 2]], seg);
const pipe = (r, ri, h, c = 0.02, seg = 72) => turned([[ri, -h / 2], [r, -h / 2, c], [r, h / 2, c], [ri, h / 2], [ri, -h / 2]], seg);
const rbox = (w, h, d, r = 0.05, s = 5) => new RoundedBoxGeometry(w, h, d, s, r);
const ext = (shape, depth, bevel = 0.02, seg = 24) => {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, curveSegments: seg });
  g.translate(0, 0, -depth / 2);
  return toCreasedNormals(g, 0.5);
};
// hex socket screws around a circle, facing +y
function screws(n, r, s, m, y = 0, a0 = 0) {
  const head = toCreasedNormals(cyl(s, s * 0.9, s * 0.16, 28), 0.5), hole = cyl(s * 0.5, s * 0.5, 0, 6), g = new THREE.Group(), dark = mat(0x111315, { roughness: 0.8 });
  for (let i = 0; i < n; i++) {
    const a = a0 + i / n * 6.283, x = r * Math.cos(a), z = r * Math.sin(a);
    g.add(M(head, m, [x, y, z]), M(hole, dark, [x, y + s * 0.24, z]));
  }
  return g;
}
function tubeAlong(points, r, m, seg = 120) {
  const c = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  return M(new THREE.TubeGeometry(c, seg, r, 20), m);
}
function rod(a, b, r, m) {
  const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b), l = p.distanceTo(q), x = M(cyl(r, l, r * 0.2, 24), m);
  x.position.copy(p).lerp(q, 0.5);
  x.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.sub(p).normalize());
  return x;
}
const gearShape = (r, n, depth = 0.12) => {
  const s = new THREE.Shape();
  for (let i = 0; i <= n * 8; i++) {
    const a = i / (n * 8) * 6.2832, k = i % 8 / 8, q = r * (k < 0.3 ? 1 : k < 0.42 ? 1 - depth * (k - 0.3) / 0.12 : k < 0.86 ? 1 - depth : 1 - depth * (1 - (k - 0.86) / 0.14));
    i ? s.lineTo(q * Math.cos(a), q * Math.sin(a)) : s.moveTo(q, 0);
  }
  return s;
};
/* Join every fixed mesh under `root` that shares a material into one, so a detailed machine costs a few draw calls.
   Anything listed in `keep` (moving parts) is left alone, with everything below it. */
function bake(root, keep = []) {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert(), groups = new Map(), gone = [];
  const walk = (o) => {
    for (const c of o.children) {
      if (keep.includes(c)) continue;
      if (c.isMesh && c.visible && !Array.isArray(c.material)) {
        const g = c.geometry.index ? c.geometry.toNonIndexed() : c.geometry.clone(), m = inv.clone().multiply(c.matrixWorld);
        for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && !(k === 'uv' && c.material.map)) g.deleteAttribute(k);
        g.applyMatrix4(m);
        const key = `${c.material.uuid}|${c.castShadow}`;
        if (!groups.has(key)) groups.set(key, { mat: c.material, cast: c.castShadow, list: [] });
        groups.get(key).list.push(g);
        gone.push(c);
      }
      walk(c);
    }
  };
  walk(root);
  gone.forEach((c) => { if (!c.children.length) c.removeFromParent(); else c.geometry = new THREE.BufferGeometry(); });
  for (const { mat: material, cast, list } of groups.values()) {
    const m = new THREE.Mesh(mergeGeometries(list, false), material);
    m.castShadow = cast;
    m.receiveShadow = true;
    root.add(m);
    list.forEach((g) => g.dispose());
  }
  return root;
}
export {
  bake,
  G,
  M,
  at,
  cyl,
  ext,
  gearShape,
  mat,
  mergeGeometries,
  metal,
  pipe,
  rbox,
  rod,
  screws,
  tubeAlong,
  turned
};
