/* The landing site and the air above it: ground, pad, a few buildings for scale, clouds, streaks of air. 1 unit is 3.92 m, like the rocket model. */
import type { StageApi } from '@/three/stage';
import { M, bake, cyl, mat, metal, rbox, rod, turned } from '@/three/parts.js';
import { PAD } from './sim.ts';

export const U = 12 / 47;
const NEAR = 62, WIDE = 900;

type Draw = (g: CanvasRenderingContext2D, px: (meters: number) => number) => void;
const canvas = (size: number, half: number, draw: Draw) => {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d')!; g.translate(size / 2, size / 2);
  draw(g, m => m * U / half * size / 2);
  return c;
};
const random = (seed: number) => () => (seed = seed * 48271 % 2147483647) / 2147483647;

/* the land from far above: coast, fields, roads and rings of 250, 500 and 1,000 m */
const land = (dark: boolean): Draw => (g, px) => {
  const r = random(9), S = px(WIDE / U), ink = dark ? '255,255,255' : '30,44,52', coast = (y: number) => px(820) + px(95) * Math.sin(y / px(430) + .8) + px(40) * Math.sin(y / px(150)) + px(12) * Math.sin(y / px(47));
  g.fillStyle = dark ? '#232c30' : '#929b98'; g.fillRect(-S, -S, 2 * S, 2 * S);
  for (let i = 0; i < 420; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * S, w = px(90 + r() * 260); g.save(); g.translate(d * Math.cos(a), d * Math.sin(a)); g.rotate(.32 + (r() < .5 ? 0 : 1.57)); g.fillStyle = r() < .5 ? `rgba(${ink},${(.008 + r() * .02).toFixed(3)})` : `rgba(${dark ? '10,16,18' : '74,92,78'},${((.05 + r() * .14) * (dark ? 1 : .55)).toFixed(3)})`; g.fillRect(-w / 2, -w / 3, w, w * .66); g.restore(); }
  /* sea */
  g.beginPath(); g.moveTo(S, -S); for (let y = -S; y <= S; y += 6) g.lineTo(coast(y), y); g.lineTo(S, S); g.closePath(); g.fillStyle = dark ? '#101a20' : '#6f8f9c'; g.fill();
  for (const [w, a] of [[px(34), .05], [px(16), .08], [px(5), .3]] as const) { g.beginPath(); for (let y = -S; y <= S; y += 6) g.lineTo(coast(y), y); g.lineWidth = Math.max(1.2, w); g.strokeStyle = `rgba(${dark ? '190,214,220' : '255,255,255'},${dark ? a : a * 2})`; g.stroke(); }
  /* roads */
  g.strokeStyle = `rgba(${dark ? '176,188,194' : '232,236,236'},${dark ? .3 : .75})`; g.lineWidth = Math.max(1.4, px(9)); g.lineCap = 'round';
  for (const p of [[[-40, 30], [-210, 120], [-640, 150], [-1500, 640], [-3400, 900]], [[-640, 150], [-560, -480], [-820, -1500], [-600, -3400]], [[-560, -480], [240, -900], [520, -1700]]]) { g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(px(x!), px(y!)) : g.moveTo(px(x!), px(y!))); g.lineJoin = 'round'; g.stroke(); }
  g.strokeStyle = `rgba(${ink},${dark ? .16 : .3})`; g.lineWidth = 1.5;
  for (const d of [250, 500, 1000]) { g.beginPath(); g.arc(0, 0, px(d), 0, 7); g.stroke(); }
};
/* the site itself, sharp enough to land on */
const site = (dark: boolean): Draw => (g, px) => {
  const r = random(21), S = px(NEAR / U);
  g.fillStyle = dark ? '#2a3337' : '#8f9896'; g.fillRect(-S, -S, 2 * S, 2 * S);
  for (let i = 0; i < 700; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * S, q = px(6 + r() * 34), x = d * Math.cos(a), y = d * Math.sin(a), k = g.createRadialGradient(x, y, 0, x, y, q), c = r() < .55 ? '8,14,16' : '255,255,255', al = c === '8,14,16' ? r() * (dark ? .2 : .055) : r() * (dark ? .035 : .06); k.addColorStop(0, `rgba(${c},${al.toFixed(3)})`); k.addColorStop(1, `rgba(${c},0)`); g.fillStyle = k; g.fillRect(x - q, y - q, 2 * q, 2 * q); }
  for (let i = 0; i < 9000; i++) { g.fillStyle = r() < .5 ? `rgba(6,12,14,${(r() * (dark ? .22 : .1)).toFixed(3)})` : `rgba(255,255,255,${(r() * (dark ? .06 : .1)).toFixed(3)})`; const q = px(.2 + r() * .6); g.fillRect((r() * 2 - 1) * S, (r() * 2 - 1) * S, q, q); }
  g.strokeStyle = dark ? '#3c474d' : '#b2b9b9'; g.lineCap = 'round'; g.lineWidth = px(9); g.beginPath(); g.moveTo(px(-20), px(16)); g.quadraticCurveTo(px(-90), px(70), px(-250), px(128)); g.stroke();
  g.fillStyle = dark ? '#39444a' : '#7d8786'; g.beginPath(); g.arc(0, 0, px(PAD + 9), 0, 7); g.fill();
  /* slabs of the apron */
  g.save(); g.beginPath(); g.arc(0, 0, px(PAD + 9), 0, 7); g.clip(); g.strokeStyle = dark ? 'rgba(10,14,16,.5)' : 'rgba(70,80,84,.28)'; g.lineWidth = Math.max(1, px(.16)); for (let i = -36; i <= 36; i += 6) { g.beginPath(); g.moveTo(px(i), -S); g.lineTo(px(i), S); g.moveTo(-S, px(i)); g.lineTo(S, px(i)); g.stroke(); } g.restore();
};
/* the pad: concrete, a gold edge, a teal ring at the 10 m limit, a cross, and the marks of earlier landings */
const top = (dark: boolean): Draw => (g, px) => {
  const r = random(33), R = px(PAD);
  g.beginPath(); g.arc(0, 0, R, 0, 7); g.clip();
  g.fillStyle = dark ? '#7b868c' : '#b4bbbc'; g.fillRect(-R, -R, 2 * R, 2 * R);
  for (let i = 0; i < 1400; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * R; g.fillStyle = `rgba(${r() < .5 ? '20,26,30' : '255,255,255'},${(r() * .07).toFixed(3)})`; g.beginPath(); g.arc(d * Math.cos(a), d * Math.sin(a), px(.1 + r() * 1.3), 0, 7); g.fill(); }
  g.strokeStyle = 'rgba(30,38,44,.3)'; g.lineWidth = px(.12); for (let i = -20; i <= 20; i += 5) { g.beginPath(); g.moveTo(px(i), -R); g.lineTo(px(i), R); g.moveTo(-R, px(i)); g.lineTo(R, px(i)); g.stroke(); }
  const burn = g.createRadialGradient(px(1), px(-.6), 0, 0, 0, px(12)); burn.addColorStop(0, 'rgba(22,22,24,.72)'); burn.addColorStop(.35, 'rgba(30,30,32,.4)'); burn.addColorStop(1, 'rgba(30,30,32,0)'); g.fillStyle = burn; g.fillRect(-R, -R, 2 * R, 2 * R);
  for (let i = 0; i < 60; i++) { const a = r() * 6.28; g.strokeStyle = `rgba(24,24,26,${(.04 + r() * .1).toFixed(3)})`; g.lineWidth = px(.2 + r() * .9); g.beginPath(); g.moveTo(px(2) * Math.cos(a), px(2) * Math.sin(a)); g.lineTo(px(6 + r() * 11) * Math.cos(a), px(6 + r() * 11) * Math.sin(a)); g.stroke(); }
  const ring = (m: number, w: number, c: string) => { g.beginPath(); g.arc(0, 0, px(m), 0, 7); g.lineWidth = px(w); g.strokeStyle = c; g.stroke(); };
  ring(PAD - .9, 1.5, '#c8a66b'); ring(10, .5, dark ? '#4fc1b0' : '#0b6b63'); ring(3, .5, '#f4f6f6');
  g.strokeStyle = '#f4f6f6'; g.lineWidth = px(.5); g.beginPath(); for (const [a, b] of [[4.2, 8.4], [11.6, 17]]) for (const s of [1, -1]) { g.moveTo(px(a! * s), 0); g.lineTo(px(b! * s), 0); g.moveTo(0, px(a! * s)); g.lineTo(0, px(b! * s)); } g.stroke();
};

export function makeWorld(s: StageApi) {
  const { THREE, scene, camera } = s, fade = { far: { value: 900 }, size: { value: new THREE.Vector2(1, 1) } }, vignette = 'float vig(){vec2 q=abs(gl_FragCoord.xy/uSize*2.-1.);q*=q*q;return 1.-smoothstep(.34,1.02,q.x+q.y);}', painted: { m: any; size: number; half: number; draw: (d: boolean) => Draw }[] = [];
  /* flat ground never hides the flame below it, so it does not write depth; it fades with the distance from the camera and toward the edges of the picture, the machine never does */
  const flat = (size: number, half: number, radius: number, y: number, order: number, draw: (d: boolean) => Draw, soft: number) => {
    const m = new THREE.MeshStandardMaterial({ roughness: .92, metalness: 0, transparent: true, depthWrite: false });
    m.onBeforeCompile = (sh: any) => {
      sh.uniforms.uFar = fade.far; sh.uniforms.uSize = fade.size;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;uniform float uFar;uniform vec2 uSize;' + vignette).replace('#include <opaque_fragment>', `diffuseColor.a*=vig()*(1.-smoothstep(${(radius * soft).toFixed(2)},${radius.toFixed(2)},length(vW.xz)))*(1.-smoothstep(.45,1.,distance(vW.xz,cameraPosition.xz)/uFar));\n#include <opaque_fragment>`);
    };
    const mesh = new THREE.Mesh(new THREE.CircleGeometry(radius, 96), m);
    /* the plane is turned so that canvas x and y are world x and z */
    mesh.rotation.x = -Math.PI / 2; mesh.position.y = y; mesh.receiveShadow = true; mesh.renderOrder = order;
    const uv = mesh.geometry.attributes.uv, pos = mesh.geometry.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, .5 + pos.getX(i) / half / 2, .5 + pos.getY(i) / half / 2);
    scene.add(mesh); painted.push({ m, size, half, draw });
    return mesh;
  };
  const big = s.renderer.capabilities.maxTextureSize >= 4096 && window.innerWidth > 720 ? 2 : 1;
  flat(2048, WIDE, WIDE, -.12, -9, land, .62);
  flat(1024 * big, NEAR, NEAR, -.06, -8, site, .55);
  flat(1024 * big, PAD * U, PAD * U, 0, -7, top, .999);

  /* things of a known size around the pad: masts with lamps, a bunker, tanks, a pickup truck */
  const S = mat(0xdfe3e5, { roughness: .6 }), D = mat(0x46515b, { roughness: .6 }), G = metal(0x9aa3aa, .45), C = mat(0xc8a66b), W = new THREE.MeshBasicMaterial({ color: 0xfff3dc }), T = new THREE.MeshBasicMaterial({ color: 0x4fc1b0 }), site3 = new THREE.Group(), put = (o: any, x: number, y: number, z: number, ry = 0) => { o.position.set(x * U, y * U, z * U); o.rotation.y = ry; site3.add(o); return o; };
  for (const a of [2.95, 4.15, 5.1]) { const m = new THREE.Group(), h = 24 * U, x = 58 * Math.cos(a), z = 58 * Math.sin(a); for (const [dx, dz] of [[-.14, -.14], [.14, -.14], [0, .16]] as const) m.add(rod([dx, 0, dz], [dx * .4, h, dz * .4], .022, G)); for (let i = 1; i < 9; i++) m.add(M(rbox(.24 - i * .012, .018, .24 - i * .012, .004, 1), G, [0, h * i / 9, 0])); m.add(M(rbox(.12, .34, .7, .03), D, [0, h, 0])); for (const k of [-.22, 0, .22]) for (const j of [-.08, .08]) m.add(M(rbox(.02, .12, .17, .008, 1), W, [.068, h + j, k])); put(m, x, 0, z, Math.PI - a); }
  put(M(rbox(16 * U, 4.6 * U, 9 * U, .05), S), -92, 2.3, -58, .5); put(M(rbox(16.6 * U, .8 * U, 9.6 * U, .04), D), -92, 4.9, -58, .5); put(M(rbox(3 * U, 2.6 * U, .3 * U, .02), D), -89.8, 1.4, -53.9, .5);
  for (const i of [0, 1, 2]) { put(M(turned([[0, 0], [2.6 * U, 0, .05], [2.6 * U, 9 * U, .2], [1.2 * U, 10.4 * U, .15], [0, 10.6 * U]], 48), S), -66 - i * 8, 0, -78 + i * 3); put(M(cyl(2.66 * U, .5 * U, .01, 48), C), -66 - i * 8, 7.4, -78 + i * 3); }
  for (const [x, z, r] of [[-86, 57, .62], [-94, 63, .62]] as const) { put(M(rbox(5.2 * U, 1 * U, 2 * U, .06), S), x, 1.1, z, -r); put(M(rbox(2 * U, .9 * U, 1.8 * U, .08), D), x - .2, 1.9, z, -r); }
  for (let i = 0; i < 24; i++) { const a = i / 24 * 2 * Math.PI; put(M(cyl(.34 * U, .28 * U, .02, 16), T), (PAD + .9) * Math.cos(a), .12, (PAD + .9) * Math.sin(a)); }
  bake(site3); scene.add(site3);

  /* clouds: soft pictures that always face the camera, thinner when it flies through them */
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d')!, r = random(77);
  for (let i = 0; i < 46; i++) { const a = r() * 6.28, d = r() ** .7 * 74, x = 128 + d * Math.cos(a) * 1.25, y = 134 + d * Math.sin(a) * .62, q = 16 + r() * 36, k = g.createRadialGradient(x, y, 0, x, y, q); k.addColorStop(0, 'rgba(255,255,255,.17)'); k.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = k; g.fillRect(0, 0, 256, 256); }
  const soft = (m: any) => { m.onBeforeCompile = (sh: any) => { sh.uniforms.uSize = fade.size; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec2 uSize;' + vignette).replace('#include <opaque_fragment>', 'diffuseColor.a*=vig();\n#include <opaque_fragment>'); }; return m; };
  const puff = new THREE.CanvasTexture(c), clouds = Array.from({ length: 22 }, (_, i) => {
    const m = new THREE.Sprite(soft(new THREE.SpriteMaterial({ map: puff, transparent: true, depthWrite: false, opacity: 0 }))), layer = [2560, 2050, 1500, 960][i % 4]!, a = r() * 6.28, d = (30 + r() * 420) * U * 1.6;
    m.position.set(d * Math.cos(a) + 20, (layer + (r() - .5) * 180) * U, d * Math.sin(a)); m.scale.set(70 + r() * 90, 34 + r() * 40, 1); m.renderOrder = 2; scene.add(m);
    return m;
  });

  /* streaks: still air that the stage falls past */
  const N = 90, seeds = Array.from({ length: N }, () => [r() * 44 - 22, r() * 60, r() * 44 - 22, .5 + r()] as const), sg = new THREE.BufferGeometry(), sp = new Float32Array(N * 6), streaks = new THREE.LineSegments(sg, new THREE.LineBasicMaterial({ transparent: true, depthWrite: false }));
  sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); streaks.frustumCulled = false; streaks.renderOrder = 3; scene.add(streaks);

  const theme = () => {
    for (const p of painted) { p.m.map?.dispose(); const t = new THREE.CanvasTexture(canvas(p.size, p.half, p.draw(s.dark))); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; p.m.map = t; p.m.needsUpdate = true; }
    streaks.material.color.set(s.dark ? 0xdfe8ea : 0x51626c);
    for (const m of clouds) m.material.color.set(s.dark ? 0xaebac0 : 0xffffff);
    s.touch();
  };
  /* the stage hears the change first, so its `dark` is already right */
  window.addEventListener('themechange', theme);
  theme();

  return {
    dispose: () => window.removeEventListener('themechange', theme),
    /* call after the camera is placed; `fall` is the speed downward in m/s, `at` the middle of the stage */
    update(at: any, fall: number, calm: boolean) {
      s.renderer.getDrawingBufferSize(fade.size.value);
      fade.far.value = Math.min(WIDE, Math.max(120, 85 + camera.position.y * 9));
      for (const m of clouds) { const d = m.position.distanceTo(camera.position); m.material.opacity = (s.dark ? .5 : .85) * Math.min(1, Math.max(0, (d - 14) / 60)); }
      const show = calm ? 0 : Math.min(1, Math.max(0, (fall - 40) / 120)) * Math.min(1, Math.max(0, (at.y - 20) / 60));
      streaks.visible = show > .01;
      if (!streaks.visible) return;
      streaks.material.opacity = .2 * show;
      const len = fall * U * .022;
      for (let i = 0; i < N; i++) { const [x, y, z, k] = seeds[i]!, rel = (((y - at.y) % 60) + 60) % 60 - 30, n = Math.hypot(x, z) < 2.4 ? 3 : 1; for (let j = 0; j < 2; j++) { sp[i * 6 + j * 3] = at.x + x * n; sp[i * 6 + j * 3 + 1] = at.y + rel + j * len * k; sp[i * 6 + j * 3 + 2] = at.z + z * n; } }
      sg.attributes.position.needsUpdate = true;
    }
  };
}
