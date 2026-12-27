import type { EngProject } from '../types.ts';

export const text: EngProject = {
  slug: 'machine-fault-detector', url: '/lab/machine-fault-detector/', group: 'Edge AI', title: 'Machine fault detector',
  line: 'Damage a bearing, and a tiny AI hears it before anyone would. It is written in C, and small enough for a microcontroller.',
  summary: 'A tiny neural network that listens to a motor and names the part that is failing, written in plain C for a microcontroller and running in the browser from the same source.',
  result: { value: 'Under 1 KB', label: 'Everything the network has learned' },
  tags: ['C', 'INT8 quantization', 'Signal processing', 'PyTorch'], back: { href: '/lab/', label: 'Robotics and edge AI' }, poster: '/assets/images/machines/motor.webp', lesson: { href: '/assets/visuals/machine-fault-detector.html', label: 'See what the rhythm says', title: 'What a failing bearing says', line: 'The rhythm of tiny knocks names the broken part.' },
  plain: 'When a ball rolls over a damaged spot, it knocks. The knock is far too quiet to notice, but it makes the housing ring, and its rhythm says exactly which part is failing. A small sensor and a very small network are enough to catch it long before the motor stops.',
  facts: [['Role', 'Independent project'], ['Built with', 'C, PyTorch, TypeScript'], ['Working memory', 'About 3 KB'], ['Arithmetic', '8-bit network, 32-bit signal processing']],
  why: ['Most machines that fail give a warning first. Sending every vibration to a server is slow and expensive, so the decision belongs next to the machine. That is what makes this a problem for edge AI: a quarter of a second of sound, a few kilobytes of memory, and no connection.'],
  steps: [
    { title: 'Listen', text: 'A sensor records 8,000 values a second. The code keeps only how loudly the steel rings.' }, { title: 'Find the rhythm', text: 'It measures how often something knocks for each turn of the shaft, at 48 different rhythms.' },
    { title: 'Judge', text: 'A network with two layers compares the pattern with thousands it has learned from. It uses only whole numbers.' }, { title: 'Say it', text: 'It names the part, and how sure it is. If it is not sure, it listens longer instead of raising an alarm.' }
  ],
  safeguards: [
    { risk: 'It raises an alarm about a healthy machine', prevents: 'Mistakes about healthy motors cost more in training, and the page shows a verdict only when most of the last three decisions agree.', tested: 'Measured on a thousand healthy motors that it had never heard.' },
    { risk: 'The speed of the motor changes', prevents: 'Everything is measured for each turn of the shaft, not for each second, so the pattern stays where it is.', tested: 'The test motors run at every speed from 1,080 to 1,920 turns a minute.' },
    { risk: 'Another machine nearby is loud', prevents: 'The detector looks for a rhythm, not for loudness. Knocks that do not follow the shaft are spread out and lose their weight.', tested: 'Half of the test motors stand next to loud machines, and the slider on this page lets you try it.' },
    { risk: 'The program on the device differs from the one that was tested', prevents: 'There is one source file in C. The compiler and this page both run it.', tested: 'A test sends the same recordings through both, and compares every score.' }
  ],
  limits: [
    'The motors are simulated, from the known geometry of bearings and the way steel rings. Real recordings are messier, and the network would have to be trained again on them.',
    'It knows four conditions. A fault it has never met will be given the name of the closest one.',
    'It has been compiled and measured on a computer. It has not yet run on a microcontroller.'
  ]
};
