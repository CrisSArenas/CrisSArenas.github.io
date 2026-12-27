import type { EngProject } from '../types.ts';

export const text: EngProject = {
  slug: 'inspection-drone', url: '/lab/inspection-drone/', group: 'Robotics', title: 'Inspection drone',
  line: 'It inspects a stopped wind turbine by itself, and photographs the damage. Disturb it, and see how it gets home.',
  summary: 'A drone that inspects a wind turbine by itself, in simulation: real flight physics, gusts, sharp pictures of the damage, and a battery reserve that always covers the way home.',
  result: { value: 'Always home', label: 'It knows at every moment what the way home will cost' },
  tags: ['Flight control', 'Path planning', 'Battery reserve', 'Simulation'], back: { href: '/lab/', label: 'Robotics and edge AI' }, poster: '/assets/images/machines/drone.webp', lesson: { href: '/assets/visuals/inspection-drone.html', label: 'See how it stands still in the wind', title: 'Standing still in the wind', line: 'It has nothing to hold on to, so it leans.' },
  plain: 'A drone flies along both sides of the three blades of a stopped wind turbine, takes pictures of the whole surface, and shows where the damage is. It is a simulation with real flight physics: four motors, wind with gusts, and a battery that runs down.',
  facts: [['Role', 'Independent project'], ['Built with', 'TypeScript, Three.js'], ['Drone', '3.6 kg, four rotors'], ['Turbine', 'Hub at 45 m, blades of 26 m'], ['Physics', '250 steps per second'], ['Status', 'Complete, in simulation']],
  why: [
    'Inspecting blades by hand means people on ropes, high above the ground. A drone can do it from the air, but it has to work a few meters from a tall structure, in wind, on a battery that never stops running down.',
    'So the most important question is not where the damage is. It is whether the drone can still get home. It answers that question five times per second, for the safe route from exactly where it is, in the wind it feels, with the power it really draws.'
  ],
  steps: [
    { title: 'Plan', text: 'The path stays about 6 m from every blade and goes around the tips. Pictures are planned so close together that they overlap.' },
    { title: 'Fly', text: 'The controller corrects position, speed, lean and rotation, in that order, and shares the work between four motors. In a gust, the drone leans into the wind.' },
    { title: 'Look', text: 'The shutter waits until the drone is in place, the camera points at the blade, and the movement during the exposure is below 2 mm.' },
    { title: 'Decide', text: 'It compares the battery with the energy for the way home. When the two meet, it breaks off and flies back.' },
    { title: 'Watch', text: 'A separate monitor reads its own distance sensor. Closer than 4.5 m, it takes the controls and moves the drone away.' }
  ],
  safeguards: [
    { risk: 'The battery runs out far from home', prevents: 'The energy for the way home is computed at every moment, from the safe route, the present wind and the power the drone really draws. 20% is added, and 7% of the battery is never planned for.', tested: 'Flights in which the battery starts to drain up to three times faster at a random moment.' },
    { risk: 'The wind becomes too strong', prevents: 'It does not take off above 10 m/s, and flies home when the average it measures passes 12 m/s. Its lean is limited, and holding its height always comes before holding its place.', tested: 'Flights with random gusts, flights in which the wind rises to 15 m/s, and attempts to start above the limit.' },
    { risk: 'It comes too close to a blade', prevents: 'A monitor that is separate from the autopilot reads its own distance sensor. Closer than 4.5 m, it moves the drone into open air and ends the inspection.', tested: 'The position the drone believes in is falsified by up to 4.5 m toward the turbine, at random moments.' },
    { risk: 'The link to the ground is lost', prevents: 'The plan and the way home are on board. After three seconds of silence, the drone flies home without help.', tested: 'The link is cut at random moments of the flight.' },
    { risk: 'A blurred picture hides a crack', prevents: 'A picture that would be blurred or badly aimed is not taken. The path waits until the drone is steady.', tested: 'Tests check every picture, and measure how much of the blades is in a sharp one.' }
  ],
  limits: [
    'This is a simulation. The software has not flown a real drone.',
    'The computer places the damage at random. Found means that it is in a sharp picture, seen from the front. The drone does not recognize damage on its own.',
    'The battery holds about a tenth of what a drone of this size normally carries, so that its effect can be seen within a minute.',
    'The wind is that of an open field, with gusts and turbulence. The disturbed air behind the tower and the blades is not included.',
    'A failed motor is not covered. With only four rotors, a drone cannot stay level after losing one.',
    'The satellite position is wrong by about 15 cm, and drifts. Speed and lean are taken as exact, which a real drone would have to estimate from noisy sensors.'
  ]
};
