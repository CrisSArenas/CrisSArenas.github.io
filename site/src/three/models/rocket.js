// A reusable rocket stage, 12 units high from the feet to the top (47 m, so 1 unit is 3.92 m). The feet stand on y = 0.
// Moving parts: userData.setLegs(0..1), setFins([+x, -x, +z, -z] in radians), setSwivel(x, z in radians). makeExhaust() is the flame.
import * as THREE from 'three';
import { bake, G, M, at, cyl, ext, mat, metal, pipe, rbox, turned } from '../parts.js';

const R = 0.56, HINGE = [0.63, 1.14], FOOT = [2.43, 0.07], PIVOT = 0.9, FIN_Y = 11.18, TAU = Math.PI * 2;
const DOWN = -Math.atan2(HINGE[1] - FOOT[1], FOOT[0] - HINGE[0]), UP = Math.PI / 2 - 0.012, LEG = Math.hypot(HINGE[1] - FOOT[1], FOOT[0] - HINGE[0]);

/* paint, panel seams, rivets and the soot of earlier flights */
function skin(shell, cap, dark) {
  const w = 2048, h = 2048, c = document.createElement('canvas'), g = c.getContext('2d'), hex = (n) => '#' + new THREE.Color(n).getHexString();
  c.width = w; c.height = h;
  g.fillStyle = hex(shell);
  g.fillRect(0, 0, w, h);
  let s = 5;
  const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647, y = (v) => (1 - v) * h;
  for (let i = 0; i < 16; i++) { g.fillStyle = `rgba(30,38,44,${0.012 + rnd() * 0.02})`; g.fillRect(rnd() * w, 0, 30 + rnd() * 150, h); }
  /* soot: heavy above the engines, thinner higher up, in streaks */
  const soot = g.createLinearGradient(0, h, 0, h * 0.42);
  soot.addColorStop(0, 'rgba(46,42,38,.62)'); soot.addColorStop(0.25, 'rgba(58,53,48,.3)'); soot.addColorStop(1, 'rgba(70,64,58,0)');
  g.fillStyle = soot;
  g.fillRect(0, h * 0.42, w, h);
  for (let i = 0; i < 260; i++) {
    const x = rnd() * w, len = (0.12 + rnd() ** 2 * 0.5) * h, k = g.createLinearGradient(0, h, 0, h - len);
    k.addColorStop(0, `rgba(38,34,31,${0.05 + rnd() * 0.12})`); k.addColorStop(1, 'rgba(38,34,31,0)');
    g.fillStyle = k;
    g.fillRect(x, h - len, 3 + rnd() * 26, len);
  }
  /* rings where the tank sections are welded, with rivets, and the long seams */
  g.strokeStyle = 'rgba(40,48,54,.34)';
  for (let i = 1; i < 12; i++) { g.lineWidth = i % 4 ? 1.6 : 4; g.beginPath(); g.moveTo(0, y(i / 12)); g.lineTo(w, y(i / 12)); g.stroke(); }
  g.fillStyle = 'rgba(40,48,54,.26)';
  for (let i = 4; i < 12; i += 4) for (let x = 0; x < w; x += 16) { g.fillRect(x, y(i / 12) - 9, 3, 3); g.fillRect(x, y(i / 12) + 7, 3, 3); }
  g.strokeStyle = 'rgba(40,48,54,.16)'; g.lineWidth = 1.5;
  for (let i = 0; i < 12; i++) for (let k = 0; k < 4; k++) { const x = ((k + (i % 2) * 0.5) / 4) * w; g.beginPath(); g.moveTo(x, y(i / 12)); g.lineTo(x, y((i + 1) / 12)); g.stroke(); }
  /* one gold band, and a dark quarter on two sides so that a slow roll can be seen */
  g.fillStyle = hex(cap); g.fillRect(0, y(0.865), w, h * 0.036);
  g.fillStyle = hex(dark); for (const k of [0, 2]) g.fillRect((k / 4) * w, y(0.822), w / 4, h * 0.012);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = THREE.RepeatWrapping;
  return t;
}

/* one bell, turned from the real curve of a nozzle; the inside is dark */
function bell(k, A, I) {
  const out = [[0.075, 0.62], [0.085, 0.5], [0.072, 0.42], [0.1, 0.33], [0.155, 0.2], [0.2, 0.06], [0.228, -0.1]], y = (p) => [p[0] * k, p[1] * k];
  return G(M(turned(out.map(y), 56), A), M(turned([...out].reverse().map(([r, v]) => y([r - 0.014, v])), 56), I), M(new THREE.TorusGeometry(0.221 * k, 0.012 * k, 10, 64), A, [0, -0.1 * k, 0], [Math.PI / 2, 0, 0]), M(new THREE.TorusGeometry(0.168 * k, 0.009 * k, 8, 56), A, [0, 0.17 * k, 0], [Math.PI / 2, 0, 0]));
}

/* a lattice fin: the air passes through its cells; it turns on a shaft in the body */
function gridFin(B, A, D) {
  const w = 0.7, l = 0.86, t = 0.13, g = new THREE.Group(), bar = (len, p, r) => g.add(M(rbox(len, t * 0.86, 0.016, 0.004, 1), B, p, r));
  for (const z of [-w / 2, w / 2]) g.add(M(rbox(l, t, 0.034, 0.01, 2), B, [0.36 + l / 2, 0, z]));
  for (const x of [0.36, 0.36 + l]) g.add(M(rbox(0.034, t, w + 0.034, 0.01, 2), B, [x, 0, 0]));
  /* two families of diagonal blades, cut at the frame */
  const s = 0.172;
  for (const dir of [1, -1]) for (let c = -w; c < l + w; c += s) {
    const a = [], hit = (x, z) => { if (x > -1e-6 && x < l + 1e-6 && z > -w / 2 - 1e-6 && z < w / 2 + 1e-6) a.push([x, z]); };
    hit(0, dir * (0 - c) + 0); hit(l, dir * (l - c)); hit(c + dir * (-w / 2), -w / 2); hit(c + dir * (w / 2), w / 2);
    if (a.length < 2) continue;
    a.sort((p, q) => p[0] - q[0]);
    const [p, q] = [a[0], a.at(-1)], len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (len > 0.08) bar(len, [0.36 + (p[0] + q[0]) / 2, 0, (p[1] + q[1]) / 2], [0, -Math.atan2(q[1] - p[1], q[0] - p[0]), 0]);
  }
  g.add(M(cyl(0.062, 0.4, 0.012, 32), A, [0.18, 0, 0], [0, 0, Math.PI / 2]), M(rbox(0.13, 0.17, 0.3, 0.03), D, [0.3, 0, 0]));
  return bake(g);
}

/* a telescope strut of `n` tubes, stretched between two points */
function strut(n, len, r, A, D) {
  const tubes = Array.from({ length: n }, (_, i) => M(cyl(r * (1 - i * 0.17), len, 0.008, 28), i ? A : D)), g = G(tubes), a = new THREE.Vector3(), b = new THREE.Vector3(), y = new THREE.Vector3(0, 1, 0);
  g.userData.span = (p, q) => {
    a.set(...p); b.set(...q);
    const d = a.distanceTo(b), l = Math.min(len, d);
    g.position.copy(a);
    g.quaternion.setFromUnitVectors(y, b.sub(a).normalize());
    tubes.forEach((t, i) => { t.scale.y = l / len; t.position.y = l / 2 + (d - l) * (n > 1 ? i / (n - 1) : 0); });
  };
  return g;
}

/* one leg in its own plane: x points away from the body */
function leg(S, D, A, C) {
  const wide = 0.27, thin = 0.1, s = new THREE.Shape(), rib = new THREE.Shape();
  s.moveTo(0, -wide); s.lineTo(LEG * 0.34, -wide * 0.96); s.quadraticCurveTo(LEG * 0.72, -thin * 1.5, LEG - 0.02, -thin); s.lineTo(LEG - 0.02, thin); s.quadraticCurveTo(LEG * 0.72, thin * 1.5, LEG * 0.34, wide * 0.96); s.lineTo(0, wide); s.closePath();
  rib.moveTo(0.06, -0.06); rib.lineTo(LEG * 0.5, -0.115); rib.lineTo(LEG - 0.1, -0.03); rib.lineTo(LEG - 0.1, 0.02); rib.lineTo(0.06, 0.02); rib.closePath();
  const flat = [Math.PI / 2, 0, 0], beam = G(M(ext(s, 0.035, 0.012), S, [0, 0.052, 0], flat), M(ext(rib, 0.02, 0.006), D, [0, 0, 0.13]), M(ext(rib, 0.02, 0.006), D, [0, 0, -0.13]), M(cyl(0.06, 0.5, 0.012, 32), A, [0, 0, 0], flat), M(cyl(0.05, 0.34, 0.01, 28), A, [1.3, -0.05, 0], flat), M(rbox(0.3, 0.012, 0.09, 0.004), C, [LEG * 0.63, 0.084, 0]));
  bake(beam);
  const foot = bake(G(M(turned([[0, -0.07], [0.25, -0.07, 0.02], [0.27, -0.03, 0.02], [0.12, 0.03, 0.02], [0, 0.04]], 48), D), M(new THREE.SphereGeometry(0.075, 24, 16), A, [0, 0.03, 0])));
  foot.position.set(LEG, 0, 0);
  const arm = G(beam, foot), left = strut(4, 0.9, 0.062, A, D), right = strut(4, 0.9, 0.062, A, D), g = G(at(arm, [HINGE[0], HINGE[1], 0]), left, right);
  g.userData.set = (k) => {
    const a = UP + (DOWN - UP) * k, c = Math.cos(a), n = Math.sin(a), x = HINGE[0] + 1.3 * c + 0.05 * n, y = HINGE[1] + 1.3 * n - 0.05 * c;
    arm.rotation.z = a;
    foot.rotation.z = -DOWN * k;
    left.userData.span([R - 0.02, 3.36, 0.24], [x, y, 0.11]);
    right.userData.span([R - 0.02, 3.36, -0.24], [x, y, -0.11]);
  };
  return g;
}

function makeRocket({ shell = 0xe9ebec, cap = 0xf0562b, dark = 0x22272c, legs = 1, tilt = 0, light = 0x4fc1b0 } = {}) {
  const S = mat(shell, { roughness: 0.45 }), C = mat(cap, { roughness: 0.5 }), D = mat(dark, { roughness: 0.58 }), K = mat(0x15191d, { roughness: 0.85, clearcoat: 0, side: THREE.DoubleSide }), A = metal(0xb4b9bf, 0.34), B = metal(0x7d715f, 0.46), N = metal(0x8f8a86, 0.4), P = mat(0xffffff, { roughness: 0.46, map: skin(shell, cap, dark) }), L = new THREE.MeshBasicMaterial({ color: light });
  const fixed = new THREE.Group(), add = (...m) => fixed.add(...m);
  /* tanks */
  add(M(new THREE.CylinderGeometry(R, R, 9.2, 128, 1, true), P, [0, 6.1, 0]));
  /* the open top: a dark ring wall, the dome of the upper tank inside it, and the rod that pushed the upper stage away */
  add(M(turned([[R, 10.7], [R + 0.012, 10.72], [R + 0.012, 11.93, 0.015], [R - 0.004, 11.95], [R - 0.045, 11.95, 0.01], [R - 0.045, 10.76], [0, 10.76]], 128), D), M(turned([[0, 11.32], [0.2, 11.29], [0.36, 11.18], [0.47, 11], [0.515, 10.78]], 96), S), M(cyl(0.045, 0.7, 0.01, 28), A, [0, 11.5, 0]), M(turned([[0, 11.98], [0.13, 11.95], [0.13, 11.9, 0.01], [0, 11.86]], 40), C));
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; add(at(G(M(rbox(0.02, 1.1, 0.035, 0.005, 1), K, [R - 0.05, 11.35, 0])), [0, 0, 0], [0, a, 0])); }
  /* engine bay with a heat shield, hatches and one engine in the middle of six */
  add(M(turned([[R + 0.01, 1.62], [R + 0.055, 1.52, 0.02], [R + 0.055, 0.86, 0.03], [R + 0.02, 0.74, 0.02], [0.3, 0.74]], 128), D), M(pipe(R + 0.064, R, 0.035, 0.006, 128), C, [0, 1.5, 0]));
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.26, e = bell(0.62, N, K); e.position.set(0.385 * Math.cos(a), 0.62, 0.385 * Math.sin(a)); add(e); }
  /* cable duct, gas thrusters near the top, small hatches, antenna plates, running lights */
  add(M(rbox(0.05, 8.9, 0.15, 0.018), S, [0, 6.15, R + 0.012], [0, Math.PI / 2, 0]), M(rbox(0.035, 6.2, 0.07, 0.012), D, [R * Math.cos(2.5), 5.2, R * Math.sin(2.5)], [0, -2.5, 0]));
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4, q = at(G(), [0, 0, 0], [0, -a, 0]);
    q.add(M(rbox(0.09, 0.2, 0.26, 0.025), D, [R + 0.03, 10.98, 0]), M(rbox(0.02, 0.3, 0.05, 0.008), L, [R + 0.012, 10.45, 0]));
    for (const z of [-0.07, 0.07]) q.add(M(turned([[0.012, 0.03], [0.03, -0.02], [0.024, -0.02], [0.008, 0.02]], 20), A, [R + 0.08, 10.98, z], [0, 0, Math.PI / 2]));
    if (i % 2) q.add(M(rbox(0.012, 0.34, 0.22, 0.01), D, [R + 0.003, 3.95, 0.24]));
    fixed.add(q);
  }
  /* the shafts of the legs and their upper brackets */
  for (let i = 0; i < 4; i++) { const q = at(G(M(rbox(0.12, 0.2, 0.64, 0.025), D, [R + 0.05, HINGE[1], 0]), M(rbox(0.07, 0.16, 0.62, 0.025), D, [R + 0.01, 3.4, 0])), [0, 0, 0], [0, -(i * Math.PI / 2 + Math.PI / 4), 0]); fixed.add(q); }
  bake(fixed);

  const swivel = at(G(at(bell(1.06, N, K), [0, -0.36, 0])), [0, PIVOT, 0]);
  bake(swivel);
  const fins = [0, Math.PI, -Math.PI / 2, Math.PI / 2].map((a) => { const turn = gridFin(B, A, D), f = at(G(at(turn, [R - 0.18, 0, 0])), [0, FIN_Y, 0], [0, a, 0]); f.userData.turn = turn; return f; });
  const feet = [0, 1, 2, 3].map((i) => at(G(leg(S, D, A, C)), [0, 0, 0], [0, -(i * Math.PI / 2 + Math.PI / 4), 0]));
  const g = G(fixed, swivel, fins, feet), o = G(g);
  o.rotation.z = tilt;
  o.userData = {
    swivel, body: g, exit: -0.36 - 0.106,
    setLegs(k) { const e = k * k * (3 - 2 * k); feet.forEach((f) => f.children[0].userData.set(e)); },
    /* a positive angle pushes the top toward +z for the first pair and toward +x for the second */
    setFins(a) { fins[0].userData.turn.rotation.x = a[0]; fins[1].userData.turn.rotation.x = -a[1]; fins[2].userData.turn.rotation.x = -a[2]; fins[3].userData.turn.rotation.x = a[3]; },
    setSwivel(x, z) { swivel.rotation.set(z, 0, -x); }
  };
  o.userData.setLegs(legs);
  return o;
}

/* ---- the flame: a small volume that is walked through for every pixel, so that it looks right from every side */
const NOISE = `
float h3(vec3 p){p=fract(p*.3183099+vec3(.71,.113,.419));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fb(vec3 p){return .55*n3(p)+.3*n3(p*2.1+3.)+.15*n3(p*4.3+7.);}
vec3 fire(float t){return mix(mix(vec3(.62,.13,.03),vec3(1.,.47,.12),smoothstep(0.,.42,t)),mix(vec3(1.,.78,.42),vec3(1.,.97,.9),smoothstep(.72,1.05,t)),smoothstep(.38,.8,t));}`;
const VERT = 'varying vec3 vP;varying vec3 vE;void main(){vP=position;vE=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';

/* `flame` hangs under the nozzle and points along -y; `splash` lies on the ground where the flame hits it */
function makeExhaust() {
  const HULL = 1.6, LONG = 9.5, shared = { transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
  const u = { power: { value: 0 }, time: { value: 0 }, ground: { value: 99 }, day: { value: 0 } };
  const flame = new THREE.Mesh(new THREE.CylinderGeometry(HULL, HULL, LONG, 24).translate(0, -LONG / 2, 0), new THREE.ShaderMaterial({ ...shared, uniforms: u, depthTest: true, vertexShader: VERT, fragmentShader: `
varying vec3 vP;varying vec3 vE;uniform float power,time,ground,day;${NOISE}
void main(){
 vec3 d=normalize(vP-vE);float a=dot(d.xz,d.xz),b=dot(vE.xz,d.xz),c=dot(vE.xz,vE.xz)-${(HULL * HULL).toFixed(2)},q=b*b-a*c;
 if(q<=0.)discard;q=sqrt(q);float t0=max(0.,(-b-q)/max(a,1e-5)),t1=(-b+q)/max(a,1e-5);
 float ya=(0.-vE.y)/d.y,yb=(-${LONG.toFixed(1)}-vE.y)/d.y;t0=max(t0,min(ya,yb));t1=min(t1,max(ya,yb));
 if(t1<=t0)discard;
 float len=2.8+5.6*power,st=(t1-t0)/34.,jit=h3(vec3(gl_FragCoord.xy,time*60.));vec3 col=vec3(0.);float al=0.;
 for(int i=0;i<34;i++){
  vec3 p=vE+d*(t0+st*(float(i)+jit));float s=-p.y,r=length(p.xz),end=min(len,ground);
  if(s<0.||s>ground)continue;
  float k=s/len,w=.22+.2*smoothstep(0.,.5,s)+.3*k,spread=ground<len?1.1*exp(-(ground-s)*2.4)*(1.-ground/len):0.;w+=spread;
  float n=fb(vec3(p.x*3.4,p.y*1.5+time*17.,p.z*3.4)),n2=n3(vec3(p.x*7.,p.y*3.+time*31.,p.z*7.));
  float edge=r/(w*(.72+.62*n)),body=(1.-smoothstep(.25,1.05,edge))*(1.-smoothstep(.45,1.,k+.32*(n-.5)));
  float diamond=.5+.5*cos(s*9.2/(.75+.5*power)),core=(1.-smoothstep(0.,.62,r/(.15+.05*k)))*exp(-s*.55)*(.55+.75*pow(diamond,3.));
  float heat=clamp(body*(1.22-.74*k)+core*.8-.2*(n2-.4)*k,0.,1.3),den=(body*(1.25-.6*k)+core*2.4)*st*3.;
  float o=1.-exp(-den);col+=(1.-al)*o*fire(heat)*(1.2+.6*core);al+=(1.-al)*o;if(al>.985)break;
 }
 float on=smoothstep(.02,.3,power);gl_FragColor=vec4(col*on,al*on*mix(.42,.96,day));
}` }));
  const RAD = 5.2, TALL = 1.5, v = { power: { value: 0 }, time: u.time, near: { value: 0 }, day: u.day };
  const splash = new THREE.Mesh(new THREE.CylinderGeometry(RAD, RAD, TALL, 40).translate(0, TALL / 2, 0), new THREE.ShaderMaterial({ ...shared, uniforms: v, depthTest: true, vertexShader: VERT, fragmentShader: `
varying vec3 vP;varying vec3 vE;uniform float power,time,near,day;${NOISE}
void main(){
 vec3 d=normalize(vP-vE);float a=dot(d.xz,d.xz),b=dot(vE.xz,d.xz),c=dot(vE.xz,vE.xz)-${(RAD * RAD).toFixed(2)},q=b*b-a*c;
 if(q<=0.)discard;q=sqrt(q);float t0=max(0.,(-b-q)/max(a,1e-5)),t1=(-b+q)/max(a,1e-5),ya=(${TALL.toFixed(1)}-vE.y)/d.y,yb=(0.-vE.y)/d.y;t0=max(t0,min(ya,yb));t1=min(t1,max(ya,yb));
 if(t1<=t0)discard;
 float st=(t1-t0)/22.,jit=h3(vec3(gl_FragCoord.xy,time*60.));vec3 col=vec3(0.);float al=0.,reach=1.1+2.9*near*power;
 for(int i=0;i<22;i++){
  vec3 p=vE+d*(t0+st*(float(i)+jit));float r=length(p.xz),an=atan(p.z,p.x),n=fb(vec3(cos(an)*3.+p.x*.5,r*1.7-time*9.,sin(an)*3.+p.z*.5)),k=r/reach;
  float tall=.1+.16*k+.25*n*k,body=(1.-smoothstep(.2,1.,p.y/tall))*(1.-smoothstep(.35,1.,k+.5*(n-.5)));
  float o=1.-exp(-body*st*2.6);col+=(1.-al)*o*fire(clamp(1.1-.75*k-.2*n,0.,1.1))*1.15;al+=(1.-al)*o;
 }
 float on=near*smoothstep(.05,.35,power);gl_FragColor=vec4(col*on,al*on*mix(.4,.9,day));
}` }));
  flame.frustumCulled = splash.frustumCulled = false;
  flame.renderOrder = 9; splash.renderOrder = 8;
  return {
    flame, splash,
    /* thrust 0..1, seconds, distance from the nozzle to the ground, light theme or not */
    set(power, time, ground, day) { u.power.value = power; u.time.value = time % 600; u.ground.value = ground; u.day.value = day ? 1 : 0; v.power.value = power; v.near.value = Math.max(0, Math.min(1, 1 - (ground - 0.4) / 6)); flame.visible = power > 0.02; splash.visible = flame.visible && v.near.value > 0; }
  };
}
export {
  makeExhaust,
  makeRocket
};
