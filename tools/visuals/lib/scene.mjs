/* The part every lesson shares: the stage, its cameras, and the calls the player makes. `make` builds the machine. */
import * as THREE from 'three';
import { baseMount, createStudioStage } from '@engine';

export const PALETTE = { shell: 0xe8edef, cap: 0xc8a66b, dark: 0x46515b };
/* bare metal needs more light here than on the website, whose stage has a brighter surrounding */
const done = new Set();
const shine = o => o.traverse(c => { for (const m of [c.material].flat()) if (m?.isMeshStandardMaterial && !done.has(m)) { done.add(m); if (m.metalness > .5) { m.metalness = .72; m.envMapIntensity = 2.1; m.roughness = Math.max(.3, m.roughness); } } });
/* the stage fades solid parts by itself; lines, signs and glass blocks fade here, together with the part they belong to */
const flat = [];
const soft = o => o.traverse(c => { for (const m of [c.material].flat()) if (m && (m.isMeshBasicMaterial || m.isLineBasicMaterial || m.isLineMaterial) && !flat.some(f => f.m === m)) flat.push({ o, m, base: m.opacity, was: m.transparent, off: false }); });
const fade = () => { for (const f of flat) { const a = f.o.userData.revealAlpha ?? 1; if (a < .995) { f.off = true; f.m.transparent = true; f.m.opacity = f.base * a * a; } else if (f.off) { f.off = false; f.m.transparent = f.was; f.m.opacity = f.base; } } };
export function lesson({ cameras, size = 6.4, floor = null, make }) {
  globalThis.STUDIO_SCENE = {
    mount(canvas, ctx = {}) {
      const stage = createStudioStage(canvas, { theme: ctx.theme === 'light' ? 'light' : 'dark', frustumSize: size, cameraMode: 'telephoto', fov: 26, cameraPresets: cameras, initialCamera: 'hero', pixelRatioCap: 2 });
      if (floor) stage.root.add(baseMount(floor));
      const still = matchMedia('(prefers-reduced-motion: reduce)'), api = make({ stage, THREE, part: (id, object, options) => { shine(object); soft(object); stage.registerPart(id, object, options); return object; } });
      return {
        engineKind: 'A',
        getRegisteredIds: () => stage.getRegisteredIds(), getCameraPresets: () => stage.getCameraPresets(),
        setFocus: (ids, accents) => stage.setFocus(ids ?? null, accents || undefined), setReveal: ids => stage.setReveal(ids ?? null),
        setCamera: (preset, zoom) => stage.goToCamera(preset || 'hero', zoom), resetCamera: () => stage.resetCamera(),
        setTheme: t => stage.setTheme(t === 'dark' ? 'dark' : 'light'), resize: () => stage.resize(), getCalloutPos: id => stage.projectAnchor(id),
        update(dt, sim = {}, params = {}, step = 0) {
          const d = Number.isFinite(dt) ? Math.max(0, Math.min(dt, .1)) : .016;
          api.update(d, sim, params, step, still.matches);
          /* for tests: move the machine forward by an exact time */
          globalThis.__advance = seconds => { for (let k = 0; k < seconds * 60; k++) api.update(1 / 60, sim, params, step, still.matches); };
          fade();
          stage.render(d);
        }
      };
    }
  };
}
