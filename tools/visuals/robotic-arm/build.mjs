import { build, read } from '../lib/build.mjs';

const closed = ['cap', 'sensor', 'brake', 'magnets', 'coils', 'housing', 'oval', 'cup', 'ring', 'bearing', 'flange'], all = [...closed, 'lever'];
await build('robotic-arm', {
  back: '/lab/robotic-arm/', name: 'Robotic arm', shortTitle: 'Inside one joint', title: 'Inside one joint of the robotic arm', about: 'How a fast, weak motor lifts a heavy load slowly',
  variants: [{ name: 'on', label: 'Power on' }, { name: 'off', label: 'Power off' }],
  controls: [
    { id: 'loadKg', label: 'Load', min: 0, max: 4, step: .1, unit: ' kg' }, { id: 'motorRpm', label: 'Motor speed', min: 0, max: 1500, step: 50, unit: ' turns/min' },
    { id: 'apart', label: 'Take it apart', min: 0, max: 100, step: 5, unit: '%' }, { id: 'slow', label: 'Slow motion', min: 1, max: 40, step: 1, values: [1, 10, 40], unit: ' times' }
  ],
  telemetry: [
    { id: 'motor', label: 'Motor', formatSrc: "(s) => s.motorRpm ? `${s.motorRpm} turns/min` : 'Stands still'" }, { id: 'arm', label: 'Arm', formatSrc: "(s) => s.armDegPerSec ? `${s.armDegPerSec}° a second` : s.power ? 'Too heavy to lift' : 'Held by the brake'" },
    { id: 'torque', label: 'Twist at the arm', formatSrc: '(s) => `${s.armNm} N m`' }, { id: 'effort', label: 'Motor effort', formatSrc: "(s) => s.power ? `${s.effortPct}% of its limit` : 'None'" }
  ],
  evidence: read('robotic-arm', 'evidence.json'),
  steps: [
    { tab: 'The question', title: 'A small motor lifts a heavy arm', narration: 'One joint of the arm, with a quarter cut away. Its motor is fast and weak. The arm needs the opposite: slow and strong. What happens in between?', variant: 'on',
      focus: null, reveal: all, camera: { preset: 'hero', zoom: 1 }, sim: { loadKg: 2, motorRpm: 750, apart: 0, slow: 1 }, callouts: [{ target: 'coils', label: 'Fast and weak', place: 'left' }, { target: 'lever', label: 'Slow and strong', place: 'right' }], claims: ['layout', 'need', 'teeth'] },
    { tab: 'The motor', title: 'Magnets follow the current', narration: 'The copper coils stand still. Current moves from coil to coil, and the magnets inside follow it. To lift 2 kilograms, the arm needs 13.7 newton meters. This motor gives 0.34.', variant: 'on',
      focus: ['magnets', 'coils'], accents: { magnets: 'teal', coils: 'gold' }, reveal: closed, camera: { preset: 'motor', zoom: 1 }, sim: { loadKg: 2, motorRpm: 750, apart: 100, slow: 40 }, callouts: [{ target: 'coils', label: 'Coils stand still', place: 'top' }, { target: 'magnets', label: 'Magnets turn', place: 'bottom' }], claims: ['need', 'layout'] },
    { tab: 'The gear', title: 'Two missing teeth do the work', narration: 'The motor turns an oval. It presses a thin steel cup with 100 teeth into a fixed ring with 102. After each turn, the cup is two teeth behind. So 50 turns of the motor turn the arm once, the other way.', variant: 'on',
      focus: ['oval', 'cup'], accents: { oval: 'gold', cup: 'teal' }, reveal: ['oval', 'cup', 'whole_ring'], camera: { preset: 'gear', zoom: 1.6 }, sim: { loadKg: 2, motorRpm: 750, apart: 0, slow: 40 }, callouts: [{ target: 'cup', label: 'Thin cup, 100 teeth', place: 'left' }, { target: 'whole_ring', label: 'Fixed ring, 102 teeth', place: 'right' }], claims: ['teeth', 'layout'] },
    { tab: 'No power', title: 'A small brake holds everything', narration: 'Without power, a spring closes the brake. It sits before the gear, where the load is fifty times smaller. That is why such a small brake can hold the whole arm. The sensor behind it still knows the angle.', variant: 'off',
      focus: ['brake', 'sensor'], accents: { brake: 'gold', sensor: 'teal' }, reveal: all, camera: { preset: 'brake', zoom: 1 }, sim: { loadKg: 2, motorRpm: 750, apart: 45, slow: 1 }, callouts: [{ target: 'brake', label: 'Spring brake', place: 'top' }, { target: 'sensor', label: 'Angle sensor', place: 'left' }], claims: ['brake', 'layout'] },
    { tab: 'Try it', title: 'How much can it lift?', narration: 'The gear trades speed for strength, and a fifth is lost on the way. Raise the load until the motor has nothing left to give. Then switch the power off, and watch the brake.', variant: 'on',
      focus: null, reveal: all, camera: { preset: 'lift', zoom: 1 }, sim: { loadKg: 1, motorRpm: 750, apart: 0, slow: 1 }, callouts: [{ target: 'lever', label: 'The load', place: 'right' }], claims: ['most', 'teeth', 'layout'],
      tryOut: { prompt: 'Find the heaviest load that this joint can still lift.', checkSrc: '(sim) => sim.lifts && sim.loadKg >= 2.9', successText: '2.9 kilograms. With 3.0, the motor would need more than its limit of 0.5 newton meters.' } }
  ]
});
