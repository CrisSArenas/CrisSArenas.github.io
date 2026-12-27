// Three questions about flight.c, answered with an ordinary C compiler:
//   1. Does it compile without a single warning?   2. Do its own tests (test_flight.c) pass?
//   3. Does the compiled program give the same bits as the one in the browser, run by run, through whole flights with every kind of trouble?
//     node --experimental-strip-types firmware/flight-controller/check.mjs        (needs the Microsoft C compiler)
// The answer to the third is stored in site/src/systems/flight-controller/checked.json. The page shows that number.
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), site = path.resolve(here, '../../site/src/systems/flight-controller'), from = f => import(pathToFileURL(path.join(site, f)).href);
const vc = 'C:/Program Files (x86)/Microsoft Visual Studio/18/BuildTools/VC/Auxiliary/Build/vcvars64.bat';
if (!fs.existsSync(vc)) { console.log('no compiler found, nothing was compared'); process.exit(0); }
const { interpret, load } = await from('chip.ts'), { Flight, ROTORS, random } = await from('sim.ts');
const source = fs.readFileSync(path.join(here, 'flight.c'), 'utf8').replace(/\r/g, ''), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'flight-'));

// reads a list of calls, makes them, and writes the whole state after every run as raw bits
fs.writeFileSync(path.join(dir, 'replay.c'), `#define _CRT_SECURE_NO_WARNINGS
#include <stdio.h>
#include "flight.c"
static void put(FILE *f, float x) { fwrite(&x, 4, 1, f); }
int main(int n, char **name) {
  int32_t a[10]; FILE *in = fopen(name[1], "rb"), *out = fopen(name[2], "wb");
  if (n < 3 || !in || !out) return 1;
  while (fread(a, 4, 10, in) == 10) {
    if (a[0] == 0) sensors_in((int16_t)a[1], (int16_t)a[2], (int16_t)a[3], (int16_t)a[4], (int16_t)a[5], (int16_t)a[6], (int16_t)a[7], (int16_t)a[8], (int16_t)a[9]);
    else if (a[0] == 1) height_in(a[1]);
    else if (a[0] == 2) radio_in((int16_t)a[1], (int16_t)a[2], (int16_t)a[3], (int16_t)a[4], (uint8_t)a[5]);
    else if (a[0] == 3) set_balance((uint8_t)a[1]);
    else {
      flight_step((uint32_t)a[1]);
      for (int m = 0; m < 4; m++) put(out, (float)motor[m]);
      put(out, mode); put(out, reason); put(out, refused); put(out, weak_motor);
      for (int i = 0; i < 3; i++) { put(out, up[i]); put(out, rate[i]); put(out, bias[i]); put(out, trim[i]); }
      put(out, height); put(out, climb); put(out, acc_error); put(out, thrust);
    }
  }
  fclose(in); fclose(out); return 0;
}
`);
const STATE = [...[0, 1, 2, 3].map(i => ['motor', i]), ['mode', 0], ['reason', 0], ['refused', 0], ['weak_motor', 0], ...[0, 1, 2].flatMap(i => ['up', 'rate', 'bias', 'trim'].map(n => [n, i])), ['height', 0], ['climb', 0], ['acc_error', 0], ['thrust', 0]];
const OP = ['sensors_in', 'height_in', 'radio_in', 'set_balance', 'flight_step'];

const build = (name, flags) => {
  fs.writeFileSync(path.join(dir, `${name}.bat`), `@call "${vc}" >nul\r\n@cd /d "${dir}"\r\n@cl /nologo /W4 /WX ${flags} /Fe:${name}.exe ${name}.c /link /INCREMENTAL:NO\r\n@exit /b %errorlevel%\r\n`);
  const r = spawnSync('cmd.exe', ['/c', path.join(dir, `${name}.bat`)], { encoding: 'utf8' });
  if (r.status !== 0) { console.log(r.stdout, r.stderr); process.exit(1); }
  return /Version ([\d.]+)/.exec(r.stdout + r.stderr)?.[1];
};
for (const f of ['flight.c', 'test_flight.c']) fs.copyFileSync(path.join(here, f), path.join(dir, f));
build('test_flight', '/O2'); build('replay', '/O2'); fs.copyFileSync(path.join(dir, 'replay.exe'), path.join(dir, 'fast.exe')); build('replay', '/Od');
console.log('compiles without a warning (/W4 /WX)');
console.log('own tests:', execFileSync(path.join(dir, 'test_flight.exe'), { encoding: 'utf8' }).trim());

// flights with shoves, a silent radio, failing gyros, weak motors and late runs. The first two are also compared with the interpreter
const FLIGHTS = 12, SECONDS = 50, r = random(2026); let calls = 0, different = 0, walked = 0, walkedDifferent = 0;
const float = new Float32Array(1), bits = v => { float[0] = v; return new Uint32Array(float.buffer)[0]; };
for (let k = 0; k < FLIGHTS; k++) {
  const ops = [], states = [], chip = load(source), slow = k < 2 ? interpret(source) : null;
  const both = { read: (n, i) => chip.read(n, i), call(n, a) {
    ops.push(OP.indexOf(n), ...a.map(v => v | 0), ...Array(9 - a.length).fill(0)); chip.call(n, a); slow?.call(n, a);
    if (n !== 'flight_step') return 0;
    for (const [v, i] of STATE) states.push(bits(chip.read(v, i)));
    if (slow) { walked++; if (STATE.some(([v, i]) => !Object.is(chip.read(v, i), slow.read(v, i)))) walkedDifferent++; }
    return 0;
  } };
  const f = new Flight(both, 40 + k); f.run(1.4); f.takeOff(); f.run(4);
  for (let t = 0; t < SECONDS - 6; t++) {
    const x = r(), a = r() * 6.28, m = ROTORS[Math.floor(r() * 4)];
    if (x < .35) f.push([m[0] * .41, .1, m[1] * .37], [Math.cos(a) * 28, -20 * r(), Math.sin(a) * 28], .1); else if (x < .45) f.radio = !f.radio; else if (x < .5) f.strength[Math.floor(r() * 4)] = .6 + .4 * r(); else if (x < .56) f.stall = Math.ceil(r() * 8); else if (x < .62) f.letGo(.5); else if (x < .64) f.failGyro(r() < .5 ? 0 : 1, ['wrong', 'frozen', 'noise'][Math.floor(r() * 3)]); else if (!f.on) { f.radio = true; f.takeOff(); }
    f.run(1);
  }
  const input = path.join(dir, 'in.bin'); fs.writeFileSync(input, Buffer.from(Int32Array.from(ops).buffer));
  const wrong = new Set();
  for (const exe of ['fast.exe', 'replay.exe']) {
    execFileSync(path.join(dir, exe), [input, path.join(dir, 'out.bin')]);
    const b = fs.readFileSync(path.join(dir, 'out.bin')), out = new Uint32Array(b.buffer, b.byteOffset, b.length / 4);
    if (out.length !== states.length) { console.log('the number of runs is not the same'); process.exit(1); }
    for (let i = 0; i < out.length; i++) if (out[i] !== states[i]) wrong.add(Math.floor(i / STATE.length));
  }
  calls += states.length / STATE.length; different += wrong.size;
}
console.log(`compiled C and the browser: ${calls} runs, ${different} different (all ${STATE.length} values, every bit, with and without optimization)`);
console.log(`browser and interpreter: ${walked} runs, ${walkedDifferent} different`);
fs.writeFileSync(path.join(site, 'checked.json'), `${JSON.stringify({ calls, different, values: STATE.length, interpreter: walked, interpreterDifferent: walkedDifferent, compiler: 'Microsoft C for x64', source: createHash('sha256').update(source).digest('hex').slice(0, 16) }, null, 1)}\n`);
fs.rmSync(dir, { recursive: true, force: true });
process.exit(different || walkedDifferent ? 1 : 0);
