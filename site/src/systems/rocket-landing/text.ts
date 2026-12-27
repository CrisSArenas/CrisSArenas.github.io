import type { EngProject } from '../types.ts';

export const text: EngProject = {
  slug: 'rocket-landing', url: '/lab/rocket-landing/', group: 'Robotics', title: 'Rocket landing',
  line: 'A 47-meter rocket stage falls from the sky and lands itself. Change the wind, break its sensors, and watch what it does.',
  summary: 'A reusable rocket stage lands itself on a pad in a full physics simulation. It detects a failed altimeter in flight, recovers from a failed engine start, and refuses wind it cannot handle.',
  result: { value: 'Lands on its own', label: 'Also when the altimeter fails during the descent' },
  tags: ['Guidance and control', 'Kalman filter', 'Fault detection', 'Simulation'], back: { href: '/lab/', label: 'Robotics and edge AI' }, poster: '/assets/images/machines/rocket.webp', lesson: { href: '/assets/visuals/rocket-landing.html', label: 'See when the engine must start', title: 'When to start the engine', line: 'Too late and it crashes. Too early and it stops in the air.' },
  plain: 'The stage falls at 200 meters per second with its engine off. It has to start the engine at the right moment, cancel the wind, and arrive at the ground upright, over the center of the pad, with almost no speed left. All of it is worked out on board, while it falls.',
  facts: [['Role', 'Independent project'], ['Built with', 'TypeScript, Three.js'], ['Simulation', 'Rigid body in 3D, 100 steps per second'], ['Onboard computer', 'Navigation and control at 50 Hz, new plan at 10 Hz'], ['Vehicle', 'Illustrative numbers: 26 t empty, 800 kN engine'], ['Status', 'Simulation only']],
  why: [
    'The engine cannot run gently enough to hover. Even at its lowest power it is stronger than the weight, so the stage would rise again. That leaves one chance: the speed must reach zero exactly at the ground.',
    'The onboard computer never sees the true position. It only has noisy sensors, a wind forecast and a model of the rocket that is slightly wrong, as it would be in reality.'
  ],
  steps: [
    { title: 'Measure', text: 'Motion sensors, satellite position and a radar altimeter are combined by a Kalman filter into one estimate of position, speed and lean.' },
    { title: 'Wait', text: 'The stage falls with its engine off and steers with four fins. Ten times a second it computes the last moment at which braking still works, with some power kept in reserve.' },
    { title: 'Brake', text: 'The engine starts. The onboard computer flies the rest of the descent in advance, again and again, and corrects the power. Zero-effort-miss guidance brings the stage over the pad.' },
    { title: 'Stay upright', text: 'The engine swivels by up to 8 degrees and the fins turn, each used in proportion to its effect at the current speed. The lean is limited more and more toward the ground.' },
    { title: 'Touch down', text: 'The last 45 meters follow a fixed speed for each height. The engine stops at the first contact, and four figures decide if the landing counts.' }
  ],
  safeguards: [
    { risk: 'The altimeter fails in flight', prevents: 'Each height reading is compared with the motion sensors. The one that moved differently is dropped, and its last two seconds are removed from the estimate. The last part is then flown more gently.', tested: 'Hundreds of landings with an altimeter that jumps, freezes or drifts at a random moment. A failed satellite receiver is tested as well, and the altimeter is not blamed for it.' },
    { risk: 'The engine does not start', prevents: 'If there is no pressure in time, the second igniter fires. Until the engine is proven, the stage aims at empty ground at least 50 meters behind the center of the pad.', tested: 'Landings with a failed first start, and falls in which the engine never runs. None of those came down on the pad.' },
    { risk: 'Wind beyond its limits', prevents: 'Above 10 meters per second at the pad it refuses to start. If the check is switched off, a miss is reported as a miss.', tested: 'Flights at more than twice the wind limit. The test fails if one of them is reported as a good landing.' },
    { risk: 'Bad data from a sensor', prevents: 'Values that are not numbers are ignored, and a reading far outside the expected error does not enter the estimate.', tested: 'A test feeds the navigation with missing and invalid values, and checks that every result stays finite.' },
    { risk: 'A hard landing is called a success', prevents: 'Speed downward, speed sideways, lean and distance are taken at the first touch. All four must be inside their limits, and the stage must still stand afterward.', tested: 'A test recomputes the verdict of each landing from the four figures.' }
  ],
  limits: [
    'This is a simulation. No rocket was built or flown, and the numbers are round, illustrative values for the first stage of a medium-lift rocket.',
    'Air forces use simple coefficients, not wind tunnel data. Bending of the body, fuel moving in the tanks and heating are left out.',
    'Only the last 3,000 meters are simulated. The earlier flight back to the landing site is assumed to have worked.',
    'There is one landing engine. If it stops or loses much of its thrust during the burn, the stage is lost.',
    'If the satellite position is lost early, only the motion sensors are left to hold the sideways position, and part of the landings miss the center.',
    'A few hundred flights do not show rare failures. In larger batches a few landings in a thousand were outside a limit.'
  ]
};
