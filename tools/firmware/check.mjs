// Compile the firmware with an ordinary C compiler and compare it, tick by tick, with the interpreter the site uses.
//     node --experimental-strip-types tools/firmware/check.mjs        (needs the Microsoft C compiler)
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../site/src'), load = f => import(pathToFileURL(path.join(site, f)).href);
const { CODE, FIXED } = await load('agents/firmware-debugging/world.ts'), { finalCode } = await load('agents/firmware-debugging/spec.ts'), { Program } = await load('lib/tinyc.ts'), { random } = await load('agents/stats.ts');
const vc = 'C:/Program Files (x86)/Microsoft Visual Studio/18/BuildTools/VC/Auxiliary/Build/vcvars64.bat', dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fw-')), runFile = path.join(site, 'agents/firmware-debugging/run.json');
if (!fs.existsSync(vc)) { console.log('No C compiler found, nothing was compared.'); process.exit(0); }

const versions = { before: CODE, reference: FIXED }; if (fs.existsSync(runFile)) versions.agent = finalCode(JSON.parse(fs.readFileSync(runFile, 'utf8')).steps);
const r = random(3), input = Array.from({ length: 40000 }, (_, i) => [i * 5 % 65536, 200 + Math.floor(r() * 400), r() < .9 ? 1 : 0]);
fs.writeFileSync(path.join(dir, 'in.txt'), input.map(x => x.join(' ')).join('\n'));
let bad = 0;
for (const [name, code] of Object.entries(versions)) {
  fs.writeFileSync(path.join(dir, `${name}.c`), `#include <stdio.h>\n${code}\nint main(void) { int n, t, v; while (scanf("%d %d %d", &n, &t, &v) == 3) { tick((uint16_t)n, (int16_t)t, (uint8_t)v); printf("%d %d\\n", temperature, pump); } return 0; }\n`);
  fs.writeFileSync(path.join(dir, `${name}.bat`), `@call "${vc}" >nul\r\n@cd /d "${dir}"\r\n@cl /nologo /W3 /O2 ${name}.c >nul\r\n`);
  spawnSync('cmd.exe', ['/c', path.join(dir, `${name}.bat`)], { stdio: 'inherit' });
  const native = execFileSync(path.join(dir, `${name}.exe`), { input: fs.readFileSync(path.join(dir, 'in.txt')), maxBuffer: 1 << 26 }).toString().trim().split(/\r?\n/), p = new Program(code);
  let differ = 0; input.forEach((x, i) => { p.call('tick', x); if (native[i] !== `${p.read('temperature')} ${p.read('pump')}`) differ++; });
  console.log(`${name}: ${input.length} calls, ${differ} differences between the C compiler and the interpreter`); bad += differ;
}
fs.rmSync(dir, { recursive: true, force: true });
process.exit(bad ? 1 : 0);
