import { build, read } from '../lib/build.mjs';

const all = ['stage', 'engine', 'pad', 'scale', 'mark', 'here'], see = { focus: null, reveal: all, camera: { preset: 'hero', zoom: 1 } };
await build('rocket-landing', {
  back: '/lab/rocket-landing/', name: 'Rocket landing', shortTitle: 'When to start the engine', title: 'When to start the engine', about: 'Why a falling rocket waits until the last moment',
  variants: [{ name: 'corrected', label: 'Power corrected' }, { name: 'fixed', label: 'Power fixed' }],
  controls: [{ id: 'startAt', label: 'Engine starts at', min: 800, max: 3000, step: 50, unit: ' m' }, { id: 'power', label: 'Fixed power', min: 40, max: 100, step: 5, unit: '%' }],
  telemetry: [{ id: 'power', label: 'Power', formatSrc: '(s) => `${s.powerPct}%`' }, { id: 'fuel', label: 'Fuel used', formatSrc: '(s) => `${s.fuelKg.toLocaleString("en-US")} kg`' }, { id: 'end', label: 'Result', formatSrc: "(s) => s.lands ? 'Lands' : s.hitsAt ? `Hits the ground at ${s.hitsAt} m/s` : `Stops ${s.stopsAt.toLocaleString('en-US')} m too high`" }],
  evidence: read('rocket-landing', 'evidence.json'),
  steps: [
    { tab: 'The question', title: 'It falls, and it waits', narration: 'A 47 meter rocket stage falls at 200 meters a second, almost out of fuel. Every second with the engine on costs fuel, just to hold its weight. So it waits. But for how long?', variant: 'corrected', ...see,
      sim: { startAt: 2000, power: 75 }, callouts: [{ target: 'stage', label: 'Falling at 200 m/s', place: 'left' }, { target: 'mark', label: 'The engine starts here', place: 'right' }], claims: ['fall', 'drawing'] },
    { tab: 'Too late', title: 'Too late: it hits the ground', narration: 'Here the engine starts at 1,500 meters, with 75 percent power. It brakes as hard as it can at that setting, but it needs 1,962 meters to stop. It reaches the ground at 97 meters a second.', variant: 'fixed', ...see,
      sim: { startAt: 1500, power: 75 }, callouts: [{ target: 'mark', label: 'Started too low', place: 'right' }], claims: ['late', 'drawing'] },
    { tab: 'Too early', title: 'Too early: it stops in the air', narration: 'Started at 2,500 meters, it stops 538 meters too high. And it cannot hover there. Even at its lowest power, the engine pushes with 31 tonnes, and the stage weighs only 30. It would climb again.', variant: 'fixed', ...see,
      sim: { startAt: 2500, power: 75 }, callouts: [{ target: 'engine', label: 'Cannot push less than 31 tonnes', place: 'left' }, { target: 'mark', label: 'Started too high', place: 'right' }], claims: ['early', 'drawing'] },
    { tab: 'The answer', title: 'Correct the power all the way', narration: 'No fixed power is ever exactly right. So the computer works out the rest of the way again and again, and corrects the power. From 2,000 meters it needs 74 percent, and arrives with no speed left.', variant: 'corrected', ...see,
      sim: { startAt: 2000, power: 75 }, callouts: [{ target: 'engine', label: 'Just enough power', place: 'left' }], claims: ['correct', 'drawing'] },
    { tab: 'Try it', title: 'What is the last moment?', narration: 'The later it starts, the less fuel it needs. But the engine has only so much power. Move the starting point down, step by step, and watch the power and the result.', variant: 'corrected', ...see,
      sim: { startAt: 2000, power: 75 }, callouts: [{ target: 'mark', label: 'Move this down', place: 'right' }], claims: ['last', 'drawing'],
      tryOut: { prompt: 'Find the lowest height at which the engine can start and the stage still lands.', checkSrc: "(sim) => sim.lands && sim.powerPct === 99", successText: '1,200 meters, with 99 percent of the power. At 1,150 meters, even full power is not enough.' } }
  ]
});
