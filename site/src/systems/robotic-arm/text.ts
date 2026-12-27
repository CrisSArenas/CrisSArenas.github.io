import type { EngProject } from '../types.ts';

export const text: EngProject = {
  slug: 'robotic-arm', url: '/lab/robotic-arm/', group: 'Robotics', title: 'Robotic arm', real: true,
  line: 'Tell it what to do. It checks the whole move first, and refuses what it should not do.',
  summary: 'A control studio for a desktop robotic arm: ordinary language in, a fully checked motion plan out, with the same planner driving the simulation and the hardware link.',
  result: { value: 'Checked first', label: 'The whole plan must pass before a motor turns' },
  tags: ['Inverse kinematics', 'Motion planning', 'ESP32', 'Claude API'], back: { href: '/lab/', label: 'Robotics and edge AI' }, poster: '/assets/images/machines/arm.webp', lesson: { href: '/assets/visuals/robotic-arm.html', label: 'Look inside one joint', title: 'Inside one joint', line: 'How a small, fast motor lifts a heavy arm: fifty turns become one.' },
  plain: 'A control studio for a small robotic arm with four servos and an ESP32 controller. A typed or spoken instruction becomes a list of structured actions, a planner checks the entire motion, and only then does the arm move.',
  facts: [['Role', 'Independent project'], ['Built with', 'TypeScript, Python, C++'], ['Controller', 'ESP32-C3, four MG90S servos'], ['Status', 'Simulation complete, hardware link in progress']],
  why: [
    'A language model is good at understanding “put the red cube on the right pad”. It is a poor judge of whether an elbow is about to hit the table.',
    'So the model never controls the arm. It can only fill in a short form that lists known actions. Everything after that is ordinary, tested geometry: where the joints must go, whether they can get there, and what is in the way.'
  ],
  steps: [
    { title: 'Understand', text: 'Claude, or an offline parser when there is no connection, turns the instruction into actions from a fixed list.' },
    { title: 'Solve', text: 'Inverse kinematics finds the joint angles that put the gripper at the requested point.' },
    { title: 'Check', text: 'The planner samples the whole path for joint limits, table and base collisions, reach and payload. One failure cancels the entire plan.' },
    { title: 'Move', text: 'Each step runs at a speed the servos can follow. In the simulation it moves the 3D model; over USB it is sent to the controller.' },
    { title: 'Confirm', text: 'The controller acknowledges each step and reports its angles, and the 3D model follows what the arm says it did.' }
  ],
  safeguards: [
    { risk: 'The AI produces something unsafe', prevents: 'It cannot write code or set motor signals. It fills in a strict form of known actions, and anything outside the form is rejected.', tested: 'Tests send valid, malformed and out-of-range plans through the same path a model’s answer takes.' },
    { risk: 'A plan is valid step by step but dangerous on the way', prevents: 'The path between poses is checked as well as the poses themselves.', tested: 'Tests cover poses that are fine on their own and unsafe to move between.' },
    { risk: 'Bad data reaches the hardware', prevents: 'The Python service checks every move again, and the firmware refuses angles outside its own limits.', tested: 'Backend tests confirm that unsafe moves are refused even when they skip the browser.' },
    { risk: 'The connection is lost during a move', prevents: 'The firmware stops the arm if the computer goes silent for three seconds.', tested: 'The stop and disarm sequence is tested against a simulated controller.' },
    { risk: 'Something goes wrong anyway', prevents: 'Motors stay off until they are armed, a stop command halts and holds, and speed is limited until the arm is calibrated.', tested: 'Tests confirm that nothing moves before arming, and that stop aborts a running move.' }
  ],
  limits: [
    'The arm on this page is a larger, six-joint design made for the demonstration. It follows the same rule as the real one: check the whole move, then move.',
    'The geometry was measured from drawings and is accurate to roughly five millimeters until the arm is calibrated.',
    'The firmware is written, and has been tested against a simulated controller. Running it on the physical arm is the next step.',
    'The stop button is software. Only the power switch is a true emergency stop.'
  ]
};
