import { describe, expect, it } from 'vitest';
import { Simulator, compile } from './verilog.ts';
import { ANSWER, build, runTests } from './world.ts';

const calc = (e: string, a: number, b: number, w = 8) => { const s = new Simulator(compile(`module t(input [7:0] a, input [7:0] b, output [${w - 1}:0] y); assign y = ${e}; endmodule`)); s.set('a', a); s.set('b', b); s.settle(); return s.get('y'); };
describe('the simulator', () => {
  it('calculates like Verilog, with its widths', () => {
    expect(calc('a + b', 250, 10)).toBe(4); expect(calc('a + b', 250, 10, 9)).toBe(260); expect(calc('a - b', 1, 2)).toBe(255); expect(calc('~a', 1, 0)).toBe(254); expect(calc('{a[3:0], b[7:4]}', 0xab, 0xcd)).toBe(0xbc); expect(calc('{2{a[3:0]}}', 5, 0)).toBe(0x55);
    expect(calc('a[2] ? b : 8\'hff', 4, 7)).toBe(7); expect(calc('(a & (~a + 1))', 12, 0)).toBe(4); expect(calc('|a', 0, 0)).toBe(0); expect(calc('&a', 255, 0)).toBe(1); expect(calc('^a', 7, 0)).toBe(1); expect(calc('a >> b', 128, 3)).toBe(16); expect(calc('a == b || a < 3', 2, 9)).toBe(1); expect(calc('a << 1', 200, 0)).toBe(144); expect(calc('!a', 0, 0)).toBe(1);
  });
  it('changes all registers together on the edge', () => {
    const s = new Simulator(compile('module t(input clk, input rst, output reg [3:0] x, output reg [3:0] y); always @(posedge clk) if (rst) begin x <= 1; y <= 2; end else begin x <= y; y <= x; end endmodule'));
    s.set('rst', 1); s.clock(); s.set('rst', 0); s.clock(); expect([s.get('x'), s.get('y')]).toEqual([2, 1]); s.clock(); expect([s.get('x'), s.get('y')]).toEqual([1, 2]);
  });
  it('writes loops out, matches wildcards and assigns single bits', () => {
    const s = new Simulator(compile('module t(input [3:0] a, output reg [3:0] r, output reg [1:0] p); integer i; always @(*) begin for (i = 0; i < 4; i = i + 1) r[i] = a[3 - i]; casez (a) 4\'b1???: p = 3; 4\'b01??: p = 2; 4\'b001?: p = 1; default: p = 0; endcase end endmodule'));
    s.set('a', 0b0110); s.settle(); expect([s.get('r'), s.get('p')]).toEqual([0b0110, 2]); s.set('a', 0b0001); s.settle(); expect([s.get('r'), s.get('p')]).toEqual([0b1000, 0]);
  });
  it('understands ports that get their direction in the body, and bits of a loop variable', () => {
    const s = new Simulator(compile('module t(clk, a, y);\n input clk;\n input [3:0] a;\n output reg [3:0] y;\n integer i; reg [1:0] k;\n always @(posedge clk) for (i = 0; i < 4; i = i + 1) begin k = 2\'d1 + i[1:0]; y[k] <= a[i]; end\nendmodule'));
    s.set('a', 0b1001); s.clock(); expect(s.get('y')).toBe(0b0011);
    for (const [code, why] of [['module t(a, y); input a; assign y = a; endmodule', /not declared|no direction/], ['module t(a, y); input a; output y; input b; assign y = a; endmodule', /not a port/], ['module t(a, output y); input a; assign y = a; endmodule', /every port/]] as const) expect(() => compile(code)).toThrow(why);
  });
  it('counts only what a chip has to remember', () => {
    const f = (body: string) => compile(`module t(input clk, input [3:0] a, output reg [3:0] y); reg [3:0] t0; always @(posedge clk) begin ${body} end endmodule`).flipFlops;
    expect(f('t0 = a + 1; y <= t0;')).toBe(4); expect(f('y <= t0; t0 = a;')).toBe(8); expect(f('t0 <= a; y <= t0;')).toBe(8);
  });
  it('explains what is wrong with a circuit', () => {
    for (const [code, why] of [['module t(input a, output y); assign y = b; endmodule', /not declared/], ['module t(input a, output y); endmodule', /never assigned/], ['module t(input a, output y); assign a = 1; endmodule', /input/], ['module t(input a, output y); assign y = a endmodule', /expected ";"/], ['module t(input clk, output reg y); always @(posedge clk) y <= 1; assign y = 0; endmodule', /two places/]] as const) expect(() => compile(code)).toThrow(why);
    expect(() => new Simulator(compile('module t(input a, output y); assign y = ~y; endmodule'))).toThrow(/never settles/);
  });
});
describe('the job', () => {
  it('accepts a correct arbiter', () => { const r = runTests(build(ANSWER)); expect(r.first_failure).toBeNull(); expect(r.passed).toBe(r.of); });
  it('catches unfair, forgetful and unreset ones', () => {
    const unfair = 'module arbiter(input clk, input rst, input [3:0] req, input hold, output reg [3:0] grant); always @(posedge clk) if (rst) grant <= 0; else if (!(hold && |(grant & req))) grant <= req & (~req + 1); endmodule';
    expect(runTests(build(unfair)).first_failure!.test).toBe('in a circle');
    expect(runTests(build(ANSWER.replace('last <= 2\'d3;\n    end', '\n    end'))).first_failure).not.toBeNull();
    expect(runTests(build(ANSWER.replace('!(hold && |(grant & req))', '!hold'))).first_failure!.test).toBe('holding');
  });
});
