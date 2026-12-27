import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const read = (n: string) => JSON.parse(fs.readFileSync(fileURLToPath(new URL(`../../../../tools/edge-ai/${n}`, import.meta.url)), 'utf8'));
/* measured by tools/edge-ai: the C program on every test image, next to the Python reference */
export function prove(): [string, string][] {
  const b = read('bench.json') as { tests: number; bitExact: number; int8Right: number; floatRight: number }, bits = read('bits.json') as { weights: number };
  return [
    [`${b.tests} images of handwriting that it had never seen`, `${(b.int8Right / b.tests * 100).toFixed(1)}% read correctly`],
    ['What 8-bit numbers cost against 32-bit ones', b.int8Right === b.floatRight ? 'Nothing: the same images are read correctly' : `${b.floatRight - b.int8Right} images`],
    ['The C program against the Python reference', b.bitExact === b.tests ? 'Identical on every image, down to the last digit' : `${b.tests - b.bitExact} images differ`],
    ['Size of everything it learned', `${(bits.weights / 1024).toFixed(1)} KB with 8 bits, ${(bits.weights * 4 / 1024).toFixed(1)} KB with 32`]
  ];
}
