import{n as e}from"./rolldown-runtime-XKyaHtl9.js";var t=e({agent:()=>n,date:()=>a,default:()=>f,ended:()=>d,model:()=>i,report:()=>u,scripted:()=>!0,seconds:()=>0,steps:()=>l,tokensIn:()=>0,tokensOut:()=>0}),n=`chip-design`,r=!0,i=`none`,a=`2026-12-27`,o=0,s=0,c=0,l=[{kind:`call`,why:`Before writing anything, it reads what the circuit has to do.`,tool:`read_specification`,args:{},result:`Module "arbiter": decides which of four units may use the memory.

Ports: input clk, input rst, input [3:0] req, input hold, output reg [3:0] grant.

On every rising edge of clk:
1. If rst is 1, grant becomes 0, and unit 0 will be the first in line.
2. Otherwise, if hold is 1 and the unit that has the grant still requests, it keeps the grant.
3. Otherwise the grant goes to the next requesting unit in a circle: after unit 1 comes 2, then 3, then 0, then 1. The search starts with the unit after the one that was granted last, also when nobody was granted in between.
4. If nobody requests, grant is 0. The place in line is kept.

Exactly one bit of grant is 1 when somebody has it.`},{kind:`call`,why:`It remembers the last unit in a small register, and looks at the four units after it in turn.`,tool:`write_circuit`,args:{verilog:`module arbiter(input clk, input rst, input [3:0] req, input hold, output reg [3:0] grant);
  reg [1:0] last;
  integer k;
  reg found;
  reg [1:0] i;
  always @(posedge clk) begin
    if (rst) begin
      grant <= 4'b0000;
      last <= 2'd3;
    end else if (!hold) begin
      grant <= 4'b0000;
      case (last)
        2'd0: if (req[1]) begin grant <= 4'b0010; last <= 2'd1; end else if (req[2]) begin grant <= 4'b0100; last <= 2'd2; end else if (req[3]) begin grant <= 4'b1000; last <= 2'd3; end else if (req[0]) begin grant <= 4'b0001; last <= 2'd0; end
        2'd1: if (req[2]) begin grant <= 4'b0100; last <= 2'd2; end else if (req[3]) begin grant <= 4'b1000; last <= 2'd3; end else if (req[0]) begin grant <= 4'b0001; last <= 2'd0; end else if (req[1]) begin grant <= 4'b0010; last <= 2'd1; end
        2'd2: if (req[3]) begin grant <= 4'b1000; last <= 2'd3; end else if (req[0]) begin grant <= 4'b0001; last <= 2'd0; end else if (req[1]) begin grant <= 4'b0010; last <= 2'd1; end else if (req[2]) begin grant <= 4'b0100; last <= 2'd2; end
        default: if (req[0]) begin grant <= 4'b0001; last <= 2'd0; end else if (req[1]) begin grant <= 4'b0010; last <= 2'd1; end else if (req[2]) begin grant <= 4'b0100; last <= 2'd2; end else if (req[3]) begin grant <= 4'b1000; last <= 2'd3; end
      endcase
    end
  end
endmodule`},result:{compiles:!0,flip_flops:6,operations:22}},{kind:`call`,why:`The circuit compiles. That says nothing about whether it works, so it runs the tests.`,tool:`run_tests`,args:{},result:{passed:5,of:7,tests:[{name:`reset`,ok:!0},{name:`one at a time`,ok:!0},{name:`in a circle`,ok:!0},{name:`skipping`,ok:!0},{name:`keeping the place`,ok:!0},{name:`holding`,ok:!1},{name:`random`,ok:!1}],first_failure:{test:`holding`,rule:`A unit keeps the grant while it holds, and only then`,cycles:[{cycle:2,rst:0,req:`0101`,hold:0,expected:`0001`,got:`0001`},{cycle:3,rst:0,req:`0101`,hold:1,expected:`0001`,got:`0001`},{cycle:4,rst:0,req:`1101`,hold:1,expected:`0001`,got:`0001`},{cycle:5,rst:0,req:`1100`,hold:1,expected:`0100`,got:`0001`}]}}},{kind:`call`,why:`With hold on, the grant stays even after the unit has stopped asking. Hold may only count while the unit still asks.`,tool:`write_circuit`,args:{verilog:`module arbiter(input clk, input rst, input [3:0] req, input hold, output reg [3:0] grant);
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
endmodule`},result:{compiles:!0,flip_flops:6,operations:25}},{kind:`call`,why:`It changed one line, so it runs every test again and not only the one that failed.`,tool:`run_tests`,args:{},result:{passed:7,of:7,tests:[{name:`reset`,ok:!0},{name:`one at a time`,ok:!0},{name:`in a circle`,ok:!0},{name:`skipping`,ok:!0},{name:`keeping the place`,ok:!0},{name:`holding`,ok:!0},{name:`random`,ok:!0}],first_failure:null}}],u={summary:`The circuit lets four units share one memory, one at a time and in turn. It passes every test, including three thousand random cycles against an independent reference.`,how_it_works:`A two-bit register remembers which unit was served last. At every clock tick, the circuit looks at the four units after that one and gives the memory to the first that asks. A unit that holds the memory keeps it while it still asks.`,mistakes_on_the_way:`The first version kept the grant whenever hold was on, even after the unit had stopped asking. The test "holding" found it.`,what_was_not_tested:`Timing on a real chip, and what happens when a request changes at the same moment as the clock.`,tests_passed:7,flip_flops:6},d=`report`,f={agent:n,scripted:!0,model:i,date:a,seconds:0,tokensIn:0,tokensOut:0,steps:l,report:u,ended:d};export{n as agent,a as date,f as default,d as ended,i as model,u as report,r as scripted,o as seconds,l as steps,t,s as tokensIn,c as tokensOut};