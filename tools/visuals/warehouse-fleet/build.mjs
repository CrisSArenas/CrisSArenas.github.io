import { build, read } from '../lib/build.mjs';

const floor = ['floor', 'robots', 'shelves', 'crossing', 'first_top', 'second_top', 'red_mark'], cam = { preset: 'tall', zoom: .86 };
await build('warehouse-fleet', {
  back: '/lab/warehouse-fleet/', name: 'Warehouse fleet', shortTitle: 'Why the robots never crash', title: 'Why the robots never crash', about: 'How a timetable for every square keeps robots apart',
  variants: [{ name: 'margin', label: 'Safety margin' }, { name: 'bare', label: 'No margin' }],
  controls: [{ id: 'wait', label: 'Second robot waits', min: 0, max: 5, step: .25, unit: ' s' }],
  telemetry: [{ id: 'shared', label: 'Booked twice', formatSrc: "(s) => s.free ? 'Never' : `For ${s.shared.toFixed(1)} seconds`" }, { id: 'result', label: 'Result', formatSrc: "(s) => s.touches ? `Crash after ${s.touchAt.toFixed(1)} seconds` : s.free ? 'Both pass' : 'Too close'" }],
  evidence: read('warehouse-fleet', 'evidence.json'),
  steps: [
    { tab: 'The question', title: 'Two robots, one crossing', narration: 'Both robots drive toward the same square, and neither sees the other. After 2.1 seconds they crash. A warehouse has dozens of them, crossing all day. How do they never meet?', variant: 'margin',
      focus: null, reveal: floor, camera: { preset: 'hero', zoom: .98 }, sim: { wait: 0 }, callouts: [{ target: 'crossing', label: 'Both want this square', place: 'right' }], claims: ['crash', 'drawing'] },
    { tab: 'Look up', title: 'The future stands above the floor', narration: 'Now look up: height is time. Each teal block is a square that the first robot has booked, for the 2.2 seconds it needs to pass. As time goes on, the blocks sink into the floor.', variant: 'margin',
      focus: null, reveal: [...floor, 'first'], camera: cam, sim: { wait: 0 }, callouts: [{ target: 'first_top', label: 'Later', place: 'top' }], claims: ['booked', 'drawing'] },
    { tab: 'The conflict', title: 'One square, booked twice', narration: 'The gold blocks belong to the second robot. In the middle, both want the same square for the same 2.2 seconds. That is the red block. The planner sees it before anybody has moved.', variant: 'margin',
      focus: null, reveal: [...floor, 'first', 'second', 'conflict'], camera: cam, sim: { wait: 0 }, callouts: [{ target: 'red_mark', label: 'Booked twice', place: 'right' }], claims: ['conflict', 'drawing'] },
    { tab: 'The answer', title: 'Waiting lifts the whole path', narration: 'The second robot waits 3 seconds before it starts. All its blocks move up, and the red one is gone. No block touches another, so no robot can touch another either.', variant: 'margin',
      focus: null, reveal: [...floor, 'first', 'second', 'conflict'], camera: cam, sim: { wait: 3 }, callouts: [{ target: 'second_top', label: 'It passes later', place: 'top' }], claims: ['waits', 'drawing'] },
    { tab: 'Try it', title: 'What is the shortest wait?', narration: 'Waiting costs time, so the planner looks for the shortest wait that still works. Move the slider until the red block has just disappeared.', variant: 'margin',
      focus: null, reveal: [...floor, 'first', 'second', 'conflict'], camera: cam, sim: { wait: 0 }, callouts: [{ target: 'red_mark', label: 'Make this disappear', place: 'right' }], claims: ['shortest', 'drawing'],
      tryOut: { prompt: 'Find the shortest wait that leaves no square booked twice, with the safety margin.', checkSrc: '(sim) => sim.free && sim.margin > 0 && sim.wait === 2.25', successText: '2.25 seconds. With 2 seconds the robots would just miss each other, but the safety margin would be gone.' } }
  ]
});
