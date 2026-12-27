import type { AgentText } from '../types.ts';
import type { Report } from './spec.ts';

export const text: AgentText<Report> = {
  slug: 'firmware-debugging', title: 'Firmware debugging agent',
  line: 'A pump works on the bench and fails in the vehicle. The agent reproduces the fault, watches the variables, finds the cause in the code, and proves the repair.',
  plain: 'The firmware is real C code, and the board that runs it is simulated down to its 16-bit timer. The fault is a classic one that has shipped in real products: it needs more than a minute to appear, and every test was shorter than that.',
  steps: [
    { title: 'Reproduce', text: 'It reads the report, and runs the same situation until the fault shows itself.' }, { title: 'Watch', text: 'It records the variables around the moment when the pump should have started.' },
    { title: 'Repair', text: 'It changes the line that causes the fault, and as little else as possible.' }, { title: 'Prove', text: 'Every test runs again, including one that is longer than a minute.' }
  ],
  present: r => ({ headline: 'The clock ran out, and the pump waited for it.', summary: r.summary, points: [['The cause', r.cause], ['Why the lab missed it', r.why_the_lab_missed_it], ['The repair', r.fix], ['A second problem', r.second_problem], ['So that it does not come back', r.how_to_prevent_it], ['The advice in the ticket', r.comment_in_the_ticket]] }),
  decision: { waiting: 'Waiting for an engineer. It cannot install firmware on a device.', yes: 'Accept the change', no: 'Send it back', afterYes: 'Accepted for review and for a test on the real board. The vehicle gets it after that, and not before.', afterNo: 'Returned. The firmware in the vehicle is what it was.' },
  never: ['Write firmware to a device', 'Remove a safety check to make a problem go away', 'Change a test', 'Finish while a test fails'],
  limits: ['The controller, the vehicle and the report are fictional. The fault is real and well known.', 'The board is simulated. A real one adds electrical noise, interrupts and timing that this one does not have.', 'The interpreter runs a part of the C language. The same source also compiles with an ordinary compiler, and both agree in every test.'],
  play: { title: 'Watch the fault yourself', intro: 'The battery gets hot at the moment you choose. Above is the firmware as it was, below the repaired version. Both run here, as C code.' }
};
