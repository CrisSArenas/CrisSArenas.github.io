// Simulate motors, healthy and damaged, and write their vibration for training and for testing.
//     node --experimental-strip-types firmware/fault-detector/make_data.mjs <folder>
import fs from 'node:fs';
import path from 'node:path';
const { record, FAULTS } = await import('../../site/src/systems/machine-fault-detector/signal.ts'), { random } = await import('../../site/src/agents/stats.ts');
const out = process.argv[2];
for (const [name, n, base] of [['train', 9000, 1], ['test', 4000, 5000001]]) {
  const r = random(base), head = new Float32Array(n * 5), body = new Int16Array(n * 2048);
  for (let i = 0; i < n; i++) {
    /* the settings are stored as 32-bit numbers, so they are used as such: the page can make the same motor again */
    const k = i % 4, damage = Math.fround(k ? .15 + .85 * r() : 0), speed = Math.fround(18 + 14 * r()), noise = Math.fround(r()), seed = base + i;
    body.set(record({ fault: FAULTS[k], damage, speed, noise, seed }), i * 2048);
    head.set([k, damage, speed, noise, seed], i * 5);
  }
  fs.writeFileSync(path.join(out, `${name}.head`), Buffer.from(head.buffer)); fs.writeFileSync(path.join(out, `${name}.body`), Buffer.from(body.buffer));
  console.log(name, n);
}
