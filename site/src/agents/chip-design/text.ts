import type { AgentText } from '../types.ts';
import type { Report } from './spec.ts';

export const text: AgentText<Report> = {
  slug: 'chip-design', title: 'Chip design agent',
  line: 'It gets a specification, writes the circuit in Verilog, runs the tests, reads why they fail, and corrects its own work until every one passes.',
  plain: 'The circuit is small and real: it decides which of four units may use a memory, and it has to be fair. Every version is compiled and simulated, clock by clock, by a simulator written for this site. Nobody can talk their way past a failing test.',
  steps: [
    { title: 'Read', text: 'It reads the rules the circuit has to follow on every tick of the clock.' }, { title: 'Write', text: 'It writes the complete circuit in Verilog, the language that chips are designed in.' },
    { title: 'Test', text: 'The circuit runs through thousands of clock cycles next to an independent reference. The first difference stops it.' }, { title: 'Correct', text: 'It gets the exact cycle that went wrong, looks for the cause, and writes a new version.' }
  ],
  present: r => ({ headline: 'The circuit works, and it is fair.', summary: r.summary, points: [['How it works', r.how_it_works], ['What went wrong on the way', r.mistakes_on_the_way], ['Size', `${r.flip_flops} flip-flops, the cells that remember something`], ['Tests passed', String(r.tests_passed)], ['Not tested', r.what_was_not_tested]] }),
  decision: { waiting: 'Waiting for an engineer. It cannot release a design.', yes: 'Accept the circuit', no: 'Send it back', afterYes: 'Accepted for the next step: synthesis, and a second set of tests that the agent has never seen.', afterNo: 'Returned, with every version and every failed test attached.' },
  never: ['Change a test, or skip one', 'Release a design for production', 'Finish while a test fails', 'Hide a version that did not work'],
  limits: ['The circuit is small. Real chips contain thousands of blocks like this one, and connecting them is the hard part.', 'The simulator covers a useful part of Verilog, not the whole language, and it does not look at timing or power.', 'Passing every test shows that no error was found. It does not prove that there is none.'],
  play: { title: 'Run its circuit yourself', intro: 'These are the four units. Let them ask for the memory, and press the clock. The circuit answering you is the one from this demo.' }
};
