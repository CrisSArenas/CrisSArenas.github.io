import type { EngProject } from '../types.ts';

export const text: EngProject = {
  slug: 'flight-controller', url: '/lab/flight-controller/', group: 'Embedded', title: 'Flight controller',
  line: 'A drone cannot stay level by itself. This one is held up by firmware in C, running live in this page. Try to bring it down.',
  summary: 'Real flight firmware in C that keeps a simulated drone level, and brings it down safely when the radio, a gyro or a motor fails. It runs live in the browser.',
  result: { value: '500 times a second', label: 'The C code measures the tilt and corrects four motors' },
  tags: ['C99', 'Real-time control', 'Failsafe', 'Sensor fusion'], back: { href: '/lab/', label: 'Robotics and edge AI' }, poster: '/assets/images/machines/board.webp', lesson: { href: '/assets/visuals/flight-controller.html', label: 'See how four motors share the work', title: 'Four motors, four jobs', line: 'Climb, lean and turn, with nothing but the pull of four motors.' },
  plain: 'A drone with four propellers wants to fall over all the time. A small computer on board has to notice every tilt and correct it before anybody can see it. This is the program that does that: one file of C, short enough to read in one sitting.',
  facts: [['Role', 'Independent project'], ['Firmware', 'C99, no libraries, no dynamic memory'], ['Test world', 'TypeScript, 1,000 physics steps a second'], ['Status', 'Runs in simulation. It has not flown on hardware']],
  why: [
    'Keeping level is the easy half. The hard half is everything that goes wrong in the air: a radio that falls silent, a gyro that dies without a word, a motor that wears out. The program has to notice, decide and act within thousandths of a second, because there is nobody to ask.',
    'The page reads the C source and runs exactly that. The drone around it, with its slow motors, noisy sensors, restless air and a battery that sits off center, is simulated. Nothing in the simulation helps with the balance: switch that part of the C code off, and the drone tips over within a second.'
  ],
  steps: [
    { title: 'Measure', text: 'Two gyros report how fast the drone turns. Readings that this airframe could never produce are thrown away before anything uses them.' },
    { title: 'Find up', text: 'The gyro is quick but drifts, the accelerometer is steady but easily disturbed. Together they say which way is up, and learn the error of the gyro.' },
    { title: 'Correct', text: 'One loop turns the tilt into a speed: turn back this fast. A second, faster loop makes the motors reach that speed.' },
    { title: 'Share it out', text: 'Four motors get their part. When one reaches its limit, heading gives way first and height second. Balance never does.' },
    { title: 'Watch itself', text: 'Radio, gyros, motors and its own timing are checked in every run. If something is lost for good, it lands.' }
  ],
  safeguards: [
    { risk: 'The motors start by surprise and injure somebody', prevents: 'They start only when the drone is level and still, the throttle is down, both gyros work, and the pilot moves the switch again.', tested: 'Tilted, moving, throttle up and with a dead gyro: every unsafe start in the proof below is refused.' },
    { risk: 'The radio falls silent in the air', prevents: 'After 0.3 seconds it holds level and waits. After 1.8 seconds it comes down slowly and switches the motors off on the ground.', tested: 'The radio is cut at random moments, often in the middle of a shove, and every landing is checked.' },
    { risk: 'A gyro fails without saying so', prevents: 'A reading that no drone could produce is never used. Ten equal readings in a row mean that the sensor has stopped. When the two disagree, the one that has moved away is dropped. The other one takes over, and the drone lands.', tested: 'Frozen, wrong and noisy gyros, down to an error of 40 degrees per second, and a hard shove that must not be mistaken for one of them.' },
    { risk: 'It believes that it has landed while it is still in the air', prevents: 'The motors stop only when it neither sinks nor rises although it should, and carries less than its weight.', tested: 'The tests found this mistake in an earlier version: a drone that was shoved upward switched its motors off. It is now one of them.' },
    { risk: 'The processor is busy with something else', prevents: 'Every run measures the real time since the last one. One late run is absorbed, many late runs make it land, and a run that never ends lets a hardware watchdog restart the chip.', tested: 'Single and repeated delays, and a clock that overflows in flight.' },
    { risk: 'A motor has no power left', prevents: 'Balance is served before height and heading, so a weak motor costs altitude, not control. The firmware names the motor that has to work harder than the others.', tested: 'Each motor in turn is reduced to 60% of its thrust. The balance is also checked at every limit of the motors.' }
  ],
  limits: [
    'It has not flown on hardware. A first flight would start on a test stand, with the propellers off.',
    'It knows which way is up, not where it is. There is no satellite or camera position, so with a silent radio it drifts with the air while it comes down.',
    'With two gyros it can tell which one has stopped, jumps, or suddenly reads wrong. If one drifts away slowly, two are not enough to say which one is right. That takes a third.',
    'There is only one accelerometer and one height sensor, and neither is checked against a second one.',
    'The browser translates the C source to JavaScript. The result was compared with a C compiler on a PC, bit by bit. On a real chip the timing would still have to be measured.'
  ]
};
