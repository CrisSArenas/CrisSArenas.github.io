import { build, read } from '../lib/build.mjs';

const bare = ['drone', 'wind', 'camera', 'source'], all = [...bare, 'push', 'lift', 'against', 'limit'], cam = { preset: 'hero', zoom: 1 };
await build('inspection-drone', {
  back: '/lab/inspection-drone/', name: 'Inspection drone', shortTitle: 'Standing still in the wind', title: 'Standing still in the wind', about: 'Why a drone leans, and how much wind it can take',
  variants: [{ name: 'hold', label: 'Hold its place' }, { name: 'home', label: 'Fly home' }],
  controls: [{ id: 'wind', label: 'Wind', min: 0, max: 24, step: 1, unit: ' m/s' }, { id: 'gust', label: 'Gust', min: 0, max: 8, step: 1, unit: ' m/s more' }],
  telemetry: [{ id: 'lean', label: 'Lean', formatSrc: '(s) => s.gust ? `${s.lean}° to ${s.worstLean}°` : `${s.lean}°`' }, { id: 'push', label: 'Propellers push', formatSrc: '(s) => `${s.pushN} N`' }, { id: 'end', label: 'Result', formatSrc: "(s) => s.holds ? (s.way ? 'It gets home' : 'It stays in place') : 'Carried away'" }],
  evidence: read('inspection-drone', 'evidence.json'),
  steps: [
    { tab: 'The question', title: 'It must not move', narration: 'This drone takes pictures of a wind turbine. The wind pushes it all the time, and there is nothing to hold on to. Still it has to stay in one place. How?', variant: 'hold',
      focus: null, reveal: bare, camera: cam, sim: { wind: 12, gust: 0 }, callouts: [{ target: 'source', label: 'Wind', place: 'top' }], claims: ['lean', 'drawing'] },
    { tab: 'Still air', title: 'Propellers only push one way', narration: 'Four propellers push along the drone’s own upright, and nowhere else. Without wind that is enough. They push up with 35 newtons, exactly its weight, and it hangs still.', variant: 'hold',
      focus: null, reveal: all, camera: cam, sim: { wind: 0, gust: 0 }, callouts: [{ target: 'push', label: 'Push of the propellers', place: 'left' }], claims: ['level', 'drawing'] },
    { tab: 'Lean', title: 'So it leans into the wind', narration: 'In a wind of 12 meters a second it leans 12 degrees. Now 7 newtons of the push, the teal arrow, work against the wind. The rest still holds the weight. The camera hangs in a mount that stays level.', variant: 'hold',
      focus: null, reveal: all, camera: cam, sim: { wind: 12, gust: 0 }, callouts: [{ target: 'against', label: 'Against the wind', place: 'top' }, { target: 'camera', label: 'The camera stays level', place: 'right' }], claims: ['lean', 'drawing'] },
    { tab: 'Gusts', title: 'It needs room for the next gust', narration: 'A gust adds 6 meters a second, and the drone has to lean 22 degrees. The red mark is its limit, 38 degrees. The space in between is what it keeps for surprises.', variant: 'hold',
      focus: null, reveal: all, camera: cam, sim: { wind: 12, gust: 6 }, callouts: [{ target: 'limit', label: 'Limit: 38 degrees', place: 'right' }], claims: ['gust', 'drawing'] },
    { tab: 'Try it', title: 'When does it have to go home?', narration: 'To fly home against the wind, it has to lean even more. If it waits too long, it never arrives. Find the strongest wind in which it still gets home, with a gust on the way.', variant: 'home',
      focus: null, reveal: all, camera: cam, sim: { wind: 8, gust: 6 }, callouts: [{ target: 'limit', label: 'Limit: 38 degrees', place: 'right' }], claims: ['home', 'drawing'], own: { narration: ['home', 'drawing'], 'callout.0': ['home', 'drawing'] },
      tryOut: { prompt: 'It flies home at 5 meters a second, with a gust of 6 on the way. Find the strongest wind in which it still arrives.', checkSrc: '(sim) => sim.way === 5 && sim.gust === 6 && sim.holds && sim.wind === 15', successText: '15 meters a second. It then leans 37 of its 38 degrees. At 16, it would be carried away.' } }
  ]
});
