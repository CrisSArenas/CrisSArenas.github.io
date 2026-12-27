/* One live 3D view: studio light, soft shadow, a floor that fades into the page, and controls that never trap the scroll.
   It draws only while it is on screen, and stops drawing when nothing moves. */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export interface StageOptions {
  /* camera position and the point it looks at */ eye: [number, number, number]; look: [number, number, number]; fov?: number;
  /* world width that must stay visible at the point looked at, however narrow the screen */ width?: number;
  /* radius of the fading floor, 0 for none */ floor?: number; floorY?: number;
  /* half width of the area that receives shadows */ span?: number;
  /* how far the visitor may orbit, in radians from straight up */ polar?: [number, number];
  autoRotate?: number; exposure?: number; key?: [number, number, number];
}
export type Tick = (dt: number, time: number) => boolean | void;
export interface StageApi {
  THREE: any; scene: any; camera: any; controls: any; renderer: any; canvas: HTMLCanvasElement;
  /* called for every frame; return false when nothing moved, so the view can rest */ onTick(fn: Tick): void;
  /* ask for a new frame after changing something outside onTick */ touch(): void;
  /* put the pointer into the scene and return what it hits */ pick(e: PointerEvent, targets: any[]): any | null;
  dark: boolean; dispose(): void;
}

function floorTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!, r = g.createRadialGradient(256, 256, 0, 256, 256, 256);
  r.addColorStop(0, '#fff'); r.addColorStop(.35, '#bbb'); r.addColorStop(.7, '#3a3a3a'); r.addColorStop(1, '#000');
  g.fillStyle = r;
  g.fillRect(0, 0, 512, 512);
  return new THREE.CanvasTexture(c);
}

export function webgl(): boolean {
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; }
}

export function createStage(el: HTMLElement, o: StageOptions): StageApi {
  const small = window.innerWidth < 720;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = o.exposure ?? 1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.75 : 2));
  const canvas: HTMLCanvasElement = renderer.domElement;
  canvas.style.cssText = 'display:block;width:100%;height:100%;outline:none;touch-action:pan-y';
  el.appendChild(canvas);

  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(o.fov ?? 30, 1, .1, 400);
  camera.position.set(...o.eye);
  const pm = new THREE.PMREMGenerator(renderer), room = new RoomEnvironment();
  scene.environment = pm.fromScene(room, .03).texture;
  pm.dispose();

  const span = o.span ?? 9, key = new THREE.DirectionalLight(0xfff1de, 2.5), rim = new THREE.DirectionalLight(0xcfe6ff, .9), sky = new THREE.HemisphereLight(0xffffff, 0x3a434b, .55);
  key.position.set(...(o.key ?? [4, 7, 5])).normalize().multiplyScalar(span * 3).add(new THREE.Vector3(...o.look));
  key.target.position.set(...o.look);
  key.castShadow = true;
  key.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
  Object.assign(key.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: .1, far: span * 7 });
  key.shadow.radius = 5;
  key.shadow.bias = -.0005;
  key.shadow.normalBias = .03;
  rim.position.set(-6, 5, -8);
  scene.add(key, key.target, rim, sky);

  let ground: any = null;
  if (o.floor) {
    ground = new THREE.Mesh(new THREE.CircleGeometry(o.floor, 96), new THREE.MeshStandardMaterial({ roughness: .6, transparent: true, alphaMap: floorTexture(), depthWrite: false }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(o.look[0], o.floorY ?? 0, o.look[2]);
    ground.receiveShadow = true;
    ground.renderOrder = -1;
    scene.add(ground);
  }

  const controls = new OrbitControls(camera, canvas);
  controls.target.set(...o.look);
  controls.enableDamping = true;
  controls.dampingFactor = .08;
  controls.enablePan = false;
  controls.enableZoom = false;
  [controls.minPolarAngle, controls.maxPolarAngle] = o.polar ?? [.35, 1.52];
  controls.autoRotate = !!o.autoRotate;
  controls.autoRotateSpeed = o.autoRotate ?? 0;
  controls.update();

  const ticks: Tick[] = [];
  let raf = 0, last = 0, seen = false, dirty = 3, dead = false;
  const api: StageApi = {
    THREE, scene, camera, controls, renderer, canvas, dark: true,
    onTick: fn => { ticks.push(fn); },
    touch: () => { dirty = 3; },
    pick(e, targets) {
      const r = canvas.getBoundingClientRect(), ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), camera);
      return ray.intersectObjects(targets, true)[0] ?? null;
    },
    dispose() {
      dead = true;
      cancelAnimationFrame(raf);
      io.disconnect(); ro.disconnect(); controls.dispose();
      window.removeEventListener('themechange', theme);
      document.removeEventListener('visibilitychange', wake);
      scene.traverse((x: any) => {
        x.geometry?.dispose();
        for (const m of [x.material].flat()) if (m) { m.map?.dispose(); m.alphaMap?.dispose(); m.dispose(); }
      });
      scene.environment?.dispose();
      renderer.dispose();
      canvas.remove();
    }
  };
  controls.addEventListener('change', api.touch);

  const theme = () => {
    api.dark = document.documentElement.getAttribute('data-theme') !== 'light';
    ground?.material.color.set(api.dark ? 0x2b343c : 0xffffff);
    scene.environmentIntensity = api.dark ? .5 : .75;
    sky.intensity = api.dark ? .55 : 1;
    api.touch();
  };
  theme();
  window.addEventListener('themechange', theme);

  const resize = () => {
    const w = Math.max(2, el.clientWidth), h = Math.max(2, el.clientHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const base = o.fov ?? 30, dist = Math.hypot(...o.eye.map((v, i) => v - o.look[i]!));
    camera.fov = o.width ? Math.max(base, 2 * Math.atan(o.width / camera.aspect / 2 / dist) * 180 / Math.PI) : base;
    camera.updateProjectionMatrix();
    api.touch();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(el);
  resize();

  const frame = (now: number) => {
    if (dead) return;
    raf = seen && !document.hidden ? requestAnimationFrame(frame) : 0;
    const dt = Math.min(.05, last ? (now - last) / 1000 : .016);
    last = now;
    for (const t of ticks) if (t(dt, now / 1000) !== false) dirty = Math.max(dirty, 1);
    controls.update(dt);
    if (dirty > 0) { dirty--; renderer.render(scene, camera); }
  };
  const wake = () => { if (!raf && seen && !document.hidden) { last = 0; dirty = 3; raf = requestAnimationFrame(frame); } };
  /* a quick scroll reports 'out' and 'in' together: only the latest report counts */
  const io = new IntersectionObserver(es => { seen = es.at(-1)!.isIntersecting; wake(); }, { rootMargin: '80px' });
  io.observe(el);
  document.addEventListener('visibilitychange', wake);
  return api;
}
