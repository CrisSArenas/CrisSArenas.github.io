import type { EngProject } from '../types.ts';

export const text: EngProject = {
  slug: 'four-legged-robot', url: '/lab/four-legged-robot/', group: 'Robotics', title: 'Four-legged robot',
  line: 'Push it. It catches itself with quick steps, the way a person would.',
  summary: 'A simulated four-legged robot that keeps its balance when it is pushed. It decides where to put its feet and how hard to press, 500 times a second, on a dry floor and on ice.',
  result: { value: 'Catches itself', label: 'When it is pushed, from any direction' },
  tags: ['Legged locomotion', 'Rigid-body dynamics', 'Optimization', 'TypeScript'], back: { href: '/lab/', label: 'Robotics and edge AI' }, poster: '/assets/images/machines/dog.webp', lesson: { href: '/assets/visuals/four-legged-robot.html', label: 'See where the foot has to land', title: 'Where the foot has to land', line: 'One spot on the floor decides between a step and a fall.' },
  plain: 'A four-legged robot of about 30 kg stands or walks. When something pushes it, it has a fraction of a second to decide where to put its feet and how hard to press with them. It makes that decision again 500 times a second.',
  facts: [['Role', 'Independent project'], ['Built with', 'TypeScript, three.js'], ['Physics', '18 degrees of freedom, 500 steps a second'], ['Control', 'Capture point, Raibert heuristic, quadratic program'], ['Status', 'Simulation only, no hardware']],
  why: [
    'A table stands because its legs are far apart. A walking machine cannot rely on that: half of its feet are in the air, and the body is always tipping over the other two. It stays up because every step lands in the right place.',
    'Nothing in the recovery is animated. The simulation only knows weight, friction and the torque of twelve motors. The controller sets those torques, and the physics decides whether that was enough. If the push is too strong, it falls.'
  ],
  steps: [
    { title: 'Feel', text: 'It estimates how fast it moves and tilts, and which feet carry weight. The estimate of its speed runs 15 milliseconds behind.' },
    { title: 'Decide', text: 'From position and speed it finds the point where a foot would have to stand to stop the body. If that point is well inside its feet, it leans. If not, it steps.' },
    { title: 'Step', text: 'Two opposite feet swing together. Their landing points, the teal marks, are corrected until just before they touch the ground.' },
    { title: 'Press', text: 'A small optimization shares the work among the feet on the ground. No foot may pull, and none may push sideways more than friction allows.' },
    { title: 'Get up', text: 'If the body tips too far, it draws its legs in and falls. Then it rolls onto its belly, folds its legs and stands up, with the same motors and the same physics.' }
  ],
  safeguards: [
    { risk: 'A push beyond its limit', prevents: 'It stops fighting once the body has tipped too far, draws its legs in softly, and gets up afterwards.', tested: 'Tests push it over from twelve directions, on both grounds. It has to stand again every time.' },
    { risk: 'Slippery ground', prevents: 'A sliding foot tells it that the ground has less grip than it believed. It then asks for less sideways force and takes shorter, quicker steps.', tested: 'A test turns the floor to ice while it walks, and pushes it at the same moment.' },
    { risk: 'A foot that finds no ground', prevents: 'The foot keeps moving down until it touches something, and the next step waits for it.', tested: 'Tests put holes of 4 and 8 cm in its way while it walks.' },
    { risk: 'A motor at its limit', prevents: 'If one motor of a leg is too weak, all three are reduced together. The foot then pushes less, but still in the right direction.', tested: 'Tests check torques and joint angles against their limits in every step, also during a fall.' }
  ],
  limits: [
    'This is a simulation, and the machine does not exist. Its size, weight, motors and friction are illustrative values for a robot of about 30 kg.',
    'The legs are simplified. Their moving weight sits at the foot, and they do not collide with each other. After a fall, the body touches the ground as a set of spheres.',
    'The ground is flat and hard, with the same friction everywhere: 0.8 on the dry floor and 0.12 on ice.',
    'It knows its position exactly, and its speed with a short delay. A real robot has to work out both from noisy sensors, its motors react later and its parts bend, so it would fall earlier than this one.',
    'It reacts to what has already happened. It does not see obstacles or plan a path.'
  ]
};
