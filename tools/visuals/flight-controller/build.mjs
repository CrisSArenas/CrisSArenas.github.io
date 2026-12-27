import { build, read } from '../lib/build.mjs';

const all = ['drone', 'pulls', 'rings', 'left', 'right', 'diagonal', 'strongest'], see = { focus: null, reveal: all, camera: { preset: 'hero', zoom: .86 } }, zero = { lift: 40, roll: 0, pitch: 0, yaw: 0 };
await build('flight-controller', {
  back: '/lab/flight-controller/', name: 'Flight controller', shortTitle: 'Four motors, four jobs', title: 'Four motors, four jobs', about: 'How a drone climbs, leans and turns with four numbers',
  variants: [{ name: 'firmware', label: 'With its rule' }, { name: 'naive', label: 'Without the rule' }],
  controls: [{ id: 'lift', label: 'Lift', min: 0, max: 100, step: 5, unit: '%' }, { id: 'roll', label: 'Lean right', min: -40, max: 40, step: 5, unit: '%' }, { id: 'pitch', label: 'Lean forward', min: -40, max: 40, step: 5, unit: '%' }, { id: 'yaw', label: 'Turn', min: -20, max: 20, step: 5, unit: '%' }],
  telemetry: [{ id: 'front', label: 'Front motors', formatSrc: '(s) => `${s.frontLeft}%  ${s.frontRight}%`' }, { id: 'back', label: 'Back motors', formatSrc: '(s) => `${s.backLeft}%  ${s.backRight}%`' }, { id: 'lift', label: 'Lift', formatSrc: '(s) => `${s.gotLift}%`' }, { id: 'rule', label: 'At the limit', formatSrc: '(s) => s.rule' }, { id: 'balance', label: 'Balance', formatSrc: "(s) => s.balance >= 100 ? 'Kept' : `Only ${s.balance}%`" }],
  evidence: read('flight-controller', 'evidence.json'),
  steps: [
    { tab: 'The question', title: 'No wings, no rudder', narration: 'This drone has nothing that moves except four propellers. The only thing it can change is how hard each motor pulls. That is enough to climb, to lean and to turn. How?', variant: 'firmware', ...see,
      sim: zero, callouts: [{ target: 'left', label: 'The arrow shows the pull', place: 'left' }], claims: ['hover', 'drawing'] },
    { tab: 'Lean', title: 'More on the left, and it leans right', narration: 'The left motors go up to 55 percent, the right ones down to 25. One side rises, the other sinks. The sum stays the same, so the lift stays at 40 percent.', variant: 'firmware', ...see,
      sim: { ...zero, roll: 15 }, callouts: [{ target: 'left', label: 'Pull harder', place: 'left' }, { target: 'right', label: 'Pull less', place: 'right' }], claims: ['lean', 'hover', 'drawing'] },
    { tab: 'Turn', title: 'The twist of the propellers turns it', narration: 'Two propellers turn one way, two the other way, and their twist cancels. Now one diagonal goes up to 50 percent, the other down to 30. The twist is left over, and the drone turns. It does not lean.', variant: 'firmware', ...see,
      sim: { ...zero, yaw: 10 }, callouts: [{ target: 'diagonal', label: 'These two turn the same way', place: 'right' }], claims: ['twist', 'hover', 'drawing'] },
    { tab: 'The limit', title: 'When a motor has no more to give', narration: 'Now everything at once: 85 percent of lift, a strong lean and a turn. One motor would need 120 percent. So the firmware takes away lift, down to 65, and never balance. A drone that sinks can be caught. One that tips over cannot.', variant: 'firmware', ...see,
      sim: { lift: 85, roll: 25, pitch: 0, yaw: 10 }, callouts: [{ target: 'strongest', label: 'At its limit', place: 'left' }], claims: ['limit', 'drawing'] },
    { tab: 'Try it', title: 'Turn it on the spot', narration: 'Your turn. The drone leans to the side and forward, and drifts away. Use the four sliders, and look at how the motors share the work.', variant: 'firmware', ...see,
      sim: { ...zero, roll: 15, pitch: 10 }, callouts: [], claims: ['spin', 'drawing'],
      tryOut: { prompt: 'Keep the lift, and make the drone turn around its own middle without leaning.', checkSrc: '(sim) => sim.roll === 0 && sim.pitch === 0 && sim.turning && sim.gotLift === 40 && sim.balance === 100', successText: 'Only one diagonal works harder now. The drone turns, does not lean, and keeps its lift.' } }
  ]
});
