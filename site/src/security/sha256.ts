/* SHA-256 (FIPS 180-4), synchronous so the audit log can be written and checked in one step.
   Tested against the published vectors in engine.test.ts. */
const primes: number[] = [];
for (let n = 2; primes.length < 64; n++) if (primes.every(p => n % p)) primes.push(n);
const frac = (x: number) => ((x - Math.floor(x)) * 4294967296) | 0;
const K = primes.map(p => frac(Math.cbrt(p)));
const H0 = primes.slice(0, 8).map(p => frac(Math.sqrt(p)));
const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

export function sha256(text: string): string {
  const msg = new TextEncoder().encode(text);
  const len = ((msg.length + 8) >> 6) + 1;
  const words = new Int32Array(len * 16);
  msg.forEach((b, i) => { words[i >> 2] |= b << (24 - (i % 4) * 8); });
  words[msg.length >> 2] |= 0x80 << (24 - (msg.length % 4) * 8);
  words[words.length - 2] = Math.floor(msg.length / 536870912);
  words[words.length - 1] = msg.length << 3;
  const h = H0.slice(), w = new Int32Array(64);
  for (let off = 0; off < words.length; off += 16) {
    for (let i = 0; i < 64; i++) {
      if (i < 16) { w[i] = words[off + i]; continue; }
      const a = w[i - 15], b = w[i - 2];
      w[i] = (w[i - 16] + (rotr(a, 7) ^ rotr(a, 18) ^ (a >>> 3)) + w[i - 7] + (rotr(b, 17) ^ rotr(b, 19) ^ (b >>> 10))) | 0;
    }
    const s = h.slice();
    for (let i = 0; i < 64; i++) {
      const [a, b, c, , e, f, g] = s;
      const t1 = (s[7] + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      s.pop(); s.unshift((t1 + t2) | 0); s[4] = (s[4] + t1) | 0;
    }
    s.forEach((v, i) => { h[i] = (h[i] + v) | 0; });
  }
  return h.map(v => (v >>> 0).toString(16).padStart(8, '0')).join('');
}
