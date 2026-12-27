import { build, read } from '../lib/build.mjs';

const machine = ['body', 'shaft', 'balls', 'ball_path', 'pit'], all = [...machine, 'trace'];
await build('machine-fault-detector', {
  back: '/lab/machine-fault-detector/', name: 'Machine fault detector', shortTitle: 'What a failing bearing says', title: 'What a failing bearing says', about: 'How the rhythm of tiny knocks names the broken part',
  variants: [{ name: 'healthy', label: 'Healthy' }, { name: 'outer', label: 'Outer ring' }, { name: 'inner', label: 'Inner ring' }],
  controls: [{ id: 'speed', label: 'Turns a second', min: 10, max: 50, step: 1, unit: '' }, { id: 'damage', label: 'Damage', min: 10, max: 100, step: 5, unit: '%' }, { id: 'slow', label: 'Slow motion', min: 25, max: 200, step: 1, values: [25, 50, 100, 200], unit: ' times' }],
  telemetry: [{ id: 'speed', label: 'Shaft', formatSrc: '(s) => `${s.speed} turns/s`' }, { id: 'perTurn', label: 'Knocks each turn', formatSrc: "(s) => s.perTurn ? s.perTurn.toFixed(2) : 'None'" }, { id: 'perSecond', label: 'Knocks a second', formatSrc: "(s) => s.perSecond ? `${s.perSecond}` : 'None'" }],
  evidence: read('machine-fault-detector', 'evidence.json'),
  steps: [
    { tab: 'The question', title: 'It runs, and it is already failing', narration: 'This motor sounds normal. But a small piece of steel has broken out of its front bearing. The sensor on the housing can tell which part is damaged, long before the motor stops. How?', variant: 'outer',
      focus: null, reveal: machine, camera: { preset: 'hero', zoom: 1 }, sim: { speed: 40, damage: 60, slow: 100 }, callouts: [{ target: 'body', label: 'Vibration sensor', place: 'top' }, { target: 'ball_path', label: 'Damaged bearing', place: 'left' }], claims: ['drawing', 'outer', 'cage'] },
    { tab: 'The bearing', title: 'Eight balls carry the shaft', narration: 'The inner ring turns with the shaft. The outer ring stands still. Eight steel balls roll in between, and travel slower than the shaft: only 0.38 of a turn, each time the shaft turns once.', variant: 'healthy',
      focus: ['balls'], accents: { balls: 'gold' }, reveal: machine, camera: { preset: 'bearing', zoom: 1.2 }, sim: { speed: 40, damage: 60, slow: 100 }, callouts: [{ target: 'ball_path', label: 'Eight rolling balls', place: 'left' }, { target: 'shaft', label: 'Shaft', place: 'right' }], claims: ['cage', 'drawing'] },
    { tab: 'The knock', title: 'Each ball falls into the damage', narration: 'Each ball that rolls over the damaged spot drops in, and knocks. This spot is on the ring that stands still. So 3.05 balls pass it in every turn of the shaft, at any speed.', variant: 'outer',
      focus: ['pit', 'trace'], accents: { pit: 'gold', trace: 'teal' }, reveal: all, camera: { preset: 'bearing', zoom: 1.12 }, sim: { speed: 40, damage: 80, slow: 100 }, callouts: [{ target: 'pit', label: 'Damage on the outer ring', place: 'left' }, { target: 'trace', label: 'What the sensor records', place: 'top' }], claims: ['outer', 'cage', 'drawing'] },
    { tab: 'Other ring', title: 'The inner ring knocks faster', narration: 'Now the damage sits on the inner ring, which overtakes the balls. So 4.95 balls pass it in every turn. The knocks also grow and fade, because the spot turns in and out of the side that carries the weight.', variant: 'inner',
      focus: ['shaft', 'trace'], accents: { shaft: 'gold', trace: 'teal' }, reveal: all, camera: { preset: 'bearing', zoom: 1.12 }, sim: { speed: 40, damage: 80, slow: 100 }, callouts: [{ target: 'shaft', label: 'It turns with the shaft', place: 'right' }, { target: 'trace', label: 'A faster rhythm', place: 'top' }], claims: ['inner', 'cage', 'drawing'] },
    { tab: 'Try it', title: 'Which part is broken?', narration: 'This is how the small program on the project page knows the part. It counts knocks for each turn. Now do it yourself: set the speed, and choose the part that fits.', variant: 'outer',
      focus: null, reveal: all, camera: { preset: 'bearing', zoom: 1.12 }, sim: { speed: 40, damage: 80, slow: 100 }, callouts: [{ target: 'trace', label: 'What the sensor records', place: 'top' }], claims: ['name', 'drawing'],
      tryOut: { prompt: 'The sensor counts 99 knocks a second, at 20 turns a second. Which ring is damaged?', checkSrc: '(sim) => sim.perSecond === 99 && sim.speed === 20', successText: 'The inner ring. 99 divided by 20 is 4.95 knocks for each turn, and only the inner ring has that rhythm.' } }
  ]
});
