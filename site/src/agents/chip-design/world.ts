/* The job: an arbiter that shares one thing fairly between four requesters. The tests know the right answer for every cycle. */
import { random } from '../stats.ts';
import { CircuitError, Simulator, compile, type Circuit } from './verilog.ts';

export const SPEC = `Module "arbiter": decides which of four units may use the memory.

Ports: input clk, input rst, input [3:0] req, input hold, output reg [3:0] grant.

On every rising edge of clk:
1. If rst is 1, grant becomes 0, and unit 0 will be the first in line.
2. Otherwise, if hold is 1 and the unit that has the grant still requests, it keeps the grant.
3. Otherwise the grant goes to the next requesting unit in a circle: after unit 1 comes 2, then 3, then 0, then 1. The search starts with the unit after the one that was granted last, also when nobody was granted in between.
4. If nobody requests, grant is 0. The place in line is kept.

Exactly one bit of grant is 1 when somebody has it.`;
export interface World { code: string; built: Circuit | null }
export const world = (): World => ({ code: '', built: null });

export class Reference {
  grant = 0; last = 3;
  clock(rst: number, req: number, hold: number) {
    if (rst) { this.grant = 0; this.last = 3; return; }
    if (hold && this.grant & req) return;
    this.grant = 0;
    for (let k = 1; k <= 4; k++) { const i = (this.last + k) % 4; if (req >> i & 1) { this.grant = 1 << i; this.last = i; break; } }
  }
}
export interface Row { cycle: number; rst: number; req: string; hold: number; expected: string; got: string }
const bits = (v: number) => v.toString(2).padStart(4, '0');
type Drive = [rst: number, req: number, hold: number];
const seq = (n: number, f: (i: number) => Drive): Drive[] => Array.from({ length: n }, (_, i) => f(i)), R: Drive[] = [[1, 0, 0], [1, 0, 0]];
export const TESTS: { name: string; what: string; run: () => Drive[] }[] = [
  { name: 'reset', what: 'Nobody has the grant after a reset, also in the middle of work', run: () => [...R, [0, 1, 0], [0, 1, 0], [1, 15, 0], [0, 1, 0]] },
  { name: 'one at a time', what: 'A single request is granted at once', run: () => [...R, ...seq(8, i => [0, 1 << i % 4, 0] as Drive)] },
  { name: 'in a circle', what: 'When everybody asks, everybody gets a turn', run: () => [...R, ...seq(9, () => [0, 15, 0] as Drive)] },
  { name: 'skipping', what: 'Units that do not ask are skipped', run: () => [...R, ...seq(8, i => [0, i % 2 ? 0b1010 : 0b1001, 0] as Drive)] },
  { name: 'keeping the place', what: 'The place in line survives a pause', run: () => [...R, [0, 0b0010, 0], [0, 0, 0], [0, 0, 0], [0, 15, 0], [0, 15, 0]] },
  { name: 'holding', what: 'A unit keeps the grant while it holds, and only then', run: () => [...R, [0, 0b0101, 0], [0, 0b0101, 1], [0, 0b1101, 1], [0, 0b1100, 1], [0, 0b1111, 1], [0, 0b1111, 0]] },
  { name: 'random', what: 'Three thousand random cycles', run: () => { const r = random(4); return [...R, ...seq(3000, () => [r() < .01 ? 1 : 0, Math.floor(r() * 16) & Math.floor(r() * 16 + 6), r() < .3 ? 1 : 0] as Drive)]; } }
];
export function trace(c: Circuit, test: (typeof TESTS)[number]): { rows: Row[]; bad: number } {
  const s = new Simulator(c, 9), ref = new Reference(), rows: Row[] = []; let bad = -1;
  test.run().forEach(([rst, req, hold], cycle) => { s.set('rst', rst); s.set('req', req); s.set('hold', hold); s.clock(); ref.clock(rst, req, hold); const got = s.get('grant'); rows.push({ cycle, rst, req: bits(req), hold, expected: bits(ref.grant), got: bits(got) }); if (bad < 0 && got !== ref.grant) bad = cycle; });
  return { rows, bad };
}
export function runTests(c: Circuit) {
  const out = TESTS.map(t => ({ name: t.name, what: t.what, ...trace(c, t) })), first = out.find(t => t.bad >= 0);
  return { passed: out.filter(t => t.bad < 0).length, of: out.length, tests: out.map(t => ({ name: t.name, ok: t.bad < 0 })), first_failure: first ? { test: first.name, rule: first.what, cycles: first.rows.slice(Math.max(0, first.bad - 3), first.bad + 1) } : null };
}
const PORTS: [string, number, 'in' | 'out'][] = [['clk', 1, 'in'], ['rst', 1, 'in'], ['req', 4, 'in'], ['hold', 1, 'in'], ['grant', 4, 'out']];
export function build(code: string): Circuit {
  const c = compile(code);
  for (const [n, w, d] of PORTS) { const s = c.signals.get(n); if (!s || s.dir !== d || s.w !== w) throw new CircuitError(`the port "${n}" is missing or has the wrong direction or width`); }
  if (!c.clocked.length) throw new CircuitError('nothing happens on the rising edge of clk');
  return c;
}
/* a correct circuit, used only by the tests of this site */
export const ANSWER = `module arbiter(input clk, input rst, input [3:0] req, input hold, output reg [3:0] grant);
  reg [1:0] last;
  integer k;
  reg found;
  reg [1:0] i;
  always @(posedge clk) begin
    if (rst) begin
      grant <= 4'b0000;
      last <= 2'd3;
    end else if (!(hold && |(grant & req))) begin
      grant <= 4'b0000;
      case (last)
        2'd0: if (req[1]) begin grant <= 4'b0010; last <= 2'd1; end else if (req[2]) begin grant <= 4'b0100; last <= 2'd2; end else if (req[3]) begin grant <= 4'b1000; last <= 2'd3; end else if (req[0]) begin grant <= 4'b0001; last <= 2'd0; end
        2'd1: if (req[2]) begin grant <= 4'b0100; last <= 2'd2; end else if (req[3]) begin grant <= 4'b1000; last <= 2'd3; end else if (req[0]) begin grant <= 4'b0001; last <= 2'd0; end else if (req[1]) begin grant <= 4'b0010; last <= 2'd1; end
        2'd2: if (req[3]) begin grant <= 4'b1000; last <= 2'd3; end else if (req[0]) begin grant <= 4'b0001; last <= 2'd0; end else if (req[1]) begin grant <= 4'b0010; last <= 2'd1; end else if (req[2]) begin grant <= 4'b0100; last <= 2'd2; end
        default: if (req[0]) begin grant <= 4'b0001; last <= 2'd0; end else if (req[1]) begin grant <= 4'b0010; last <= 2'd1; end else if (req[2]) begin grant <= 4'b0100; last <= 2'd2; end else if (req[3]) begin grant <= 4'b1000; last <= 2'd3; end
      endcase
    end
  end
endmodule`;
