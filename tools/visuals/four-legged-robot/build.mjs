import { build, read } from '../lib/build.mjs';

const all = ['robot', 'floor', 'zone', 'spot', 'push', 'feet'], see = { focus: null, reveal: all, camera: { preset: 'hero', zoom: .92 } };
await build('four-legged-robot', {
  back: '/lab/four-legged-robot/', name: 'Four-legged robot', shortTitle: 'Where the foot has to land', title: 'Where the foot has to land', about: 'How a robot catches itself after a push',
  variants: [{ name: 'step', label: 'It may step' }, { name: 'stand', label: 'Feet stay' }],
  controls: [{ id: 'speed', label: 'Push', min: 0, max: 3, step: .1, unit: ' m/s' }, { id: 'time', label: 'Time for the step', min: .1, max: .5, step: .02, unit: ' s' }],
  telemetry: [{ id: 'spot', label: 'Landing spot', formatSrc: "(s) => `${s.steps ? s.landCm : s.startCm} cm away`" }, { id: 'feet', label: 'Feet stand at', formatSrc: '(s) => `${s.sideCm} cm`' }, { id: 'end', label: 'Result', formatSrc: "(s) => s.outcome === 'leans' ? 'It only leans' : s.outcome === 'steps' ? 'It catches itself' : 'It falls'" }],
  evidence: read('four-legged-robot', 'evidence.json'),
  steps: [
    { tab: 'The question', title: 'A push from the side', narration: 'Somebody pushes this robot. It has less than a second to put its feet in the right place. A person does this without thinking. How does a machine know where to step?', variant: 'step', ...see,
      sim: { speed: 1.5, time: .16 }, callouts: [{ target: 'push', label: 'A push', place: 'bottom' }], claims: ['rule', 'drawing'] },
    { tab: 'Lean', title: 'One spot on the floor decides', narration: 'From its position and its speed, the robot finds one spot: where a foot would have to stand to stop the body. After this gentle push it is 13 centimeters away, inside its feet. So it only leans.', variant: 'step', ...see,
      sim: { speed: .6, time: .16 }, callouts: [{ target: 'spot', label: 'The spot', place: 'bottom' }, { target: 'zone', label: 'Here it can press', place: 'left' }], claims: ['lean', 'rule', 'drawing'] },
    { tab: 'Fall', title: 'Outside its feet, pressing is not enough', narration: 'A harder push moves the spot to 33 centimeters. But the feet stand at 21, and they can only press where they are. If the robot does not step now, it falls.', variant: 'stand', ...see,
      sim: { speed: 1.5, time: .16 }, callouts: [{ target: 'spot', label: 'Out of reach', place: 'bottom' }], claims: ['fall', 'rule', 'drawing'] },
    { tab: 'Step', title: 'It steps to where the spot will be', narration: 'So it steps. But the body moves on while the legs swing, and the spot runs ahead, from 33 to 46 centimeters. The robot aims at the place where the spot will be when the feet land.', variant: 'step', ...see,
      sim: { speed: 1.5, time: .16 }, callouts: [{ target: 'spot', label: 'The spot runs ahead', place: 'bottom' }], claims: ['ahead', 'rule', 'drawing'] },
    { tab: 'Try it', title: 'How slow may the step be?', narration: 'This push is hard: 2.5 meters a second. The longer the step takes, the farther the spot runs, until the leg cannot reach it any more. Find the limit.', variant: 'step', ...see,
      sim: { speed: 2.5, time: .12 }, callouts: [{ target: 'spot', label: 'Can it still reach this?', place: 'bottom' }], claims: ['slowest', 'drawing'],
      tryOut: { prompt: 'Keep the push at 2.5 m/s. Find the slowest step that still catches the robot.', checkSrc: '(sim) => sim.steps && sim.stands && sim.speed === 2.5 && Math.abs(sim.time - .2) < 1e-6', successText: '0.20 seconds. At 0.22 seconds, the leg would have to stretch farther than its 37 centimeters.' } }
  ]
});
