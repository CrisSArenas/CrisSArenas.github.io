import type { EngProject } from '../types.ts';

export const text: EngProject = {
  slug: 'edge-ai-benchmark', url: '/lab/edge-ai-benchmark/', group: 'Edge AI', title: 'Edge AI benchmark',
  line: 'Draw a digit. A neural network small enough for a microcontroller reads it, here in the page.',
  summary: 'One small neural network, measured at 32 and 8 bits: accuracy, size and speed, with the 8-bit version running live in the browser.',
  result: { value: '¼ the size', label: 'With the same accuracy on unseen images' },
  tags: ['INT8 quantization', 'C', 'PyTorch', 'TypeScript'], back: { href: '/lab/', label: 'Robotics and edge AI' }, poster: '/assets/images/machines/digit.webp',
  plain: 'A digit recognizer small enough for a microcontroller, trained, converted to 8-bit integers, and written three times: in Python as the reference, in plain C for the device, and in TypeScript for this page. All three produce identical outputs. Every figure below was measured.',
  facts: [['Role', 'Independent project'], ['Built with', 'PyTorch, C, TypeScript'], ['Working memory', 'About 1.6 KB'], ['Arithmetic', 'Integers only']],
  why: [
    'Most claims about running AI on small devices quote someone else’s numbers. I wanted to know what quantization really costs, on a network I could follow down to a single multiplication.',
    'So nothing here is borrowed from a framework at run time. The convolution, the rounding and the memory layout are written out by hand, which is what makes it possible to prove that three versions agree.'
  ],
  steps: [
    { title: 'Train', text: 'A small convolutional network learns handwritten digits, with shifted, turned and stretched copies, so that a drawing made with a mouse still looks familiar.' },
    { title: 'Convert', text: 'Weights become 8-bit integers, scaled separately for each channel. Activations become unsigned bytes, using ranges measured on training images only.' },
    { title: 'Rewrite', text: 'The network is written in plain C with integers only: no libraries, no memory allocation, and a fixed working area.' },
    { title: 'Prove', text: 'Every version runs on every test image, and each raw output number has to match the reference.' },
    { title: 'Measure', text: 'Accuracy, size and time come from the same code that is published in this site’s repository.' }
  ],
  safeguards: [
    { risk: 'The model file is altered or damaged', prevents: 'The page compares the SHA-256 fingerprint of the weights with the one recorded when the model was built, and refuses to answer if they differ.', tested: 'A test changes a single weight and confirms that the model is rejected.' },
    { risk: 'What people draw leaves the device', prevents: 'The network runs in the page. There is no server that could receive a drawing.', tested: 'Reviewed in the code: the component makes no network requests.' },
    { risk: 'An unusual input overflows the arithmetic', prevents: 'Inputs are limited to a fixed range, and every activation is clamped to one byte.', tested: 'Integer rounding is compared with exact 64-bit arithmetic on thousands of random values.' },
    { risk: 'It is confident about something that is not a digit', prevents: 'Nothing prevents this. The network always chooses one of ten answers.', tested: 'Draw a star and it will still name a digit. A real product would need a way to say that it does not know.' }
  ],
  limits: [
    'Timing was measured on a laptop. It has not yet been measured on a microcontroller, where the result should favor the 8-bit version.',
    'The dataset is small, and the same people wrote both the training and the test images, so accuracy on new handwriting will be lower.',
    'Digit recognition is an easy problem. The point is the method, which carries over to larger networks.'
  ]
};
