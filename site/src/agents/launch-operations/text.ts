import type { AgentText } from '../types.ts';
import type { Report } from './spec.ts';

const HEAD = { go: 'Go.', hold: 'Hold. The window opens later.', 'stop for today': 'Not today.' };
export const text: AgentText<Report> = {
  slug: 'launch-operations', title: 'Launch operations agent',
  line: 'Ten minutes before a launch, one sensor disagrees, the wind is changing, and management wants a yes. The agent checks every rule, and prepares the decision.',
  plain: 'A launch is decided by rules that were written on a calm day, so that nobody has to be brave on a loud one. The agent tests each rule for each possible time, settles a contradiction between sensors, and flies the landing in a simulation. The word go belongs to a person.',
  steps: [
    { title: 'Collect', text: 'It reads the rules, the forecast, the systems, and what people write.' }, { title: 'Settle', text: 'Two sensors disagree about the same tank. It asks a third one instead of believing the more convenient.' },
    { title: 'Test', text: 'Code checks every rule for every time. Then the landing is flown twelve times in that wind.' }, { title: 'Prepare', text: 'It names a time, a plan B, and everything that is still open. It cannot start an engine.' }
  ],
  present: r => ({ headline: r.decision_now === 'hold' && r.launch_time !== 'none' ? `Hold now. Launch at ${r.launch_time}.` : HEAD[r.decision_now], summary: r.summary, points: [['Launch time', r.launch_time], ['Plan B', r.backup_time], ['Why this time', r.why_this_time], ['Biggest risk', r.biggest_risk], ['The message from management', r.message_from_management]], list: { title: 'Still open before launch', items: r.open_items } }),
  decision: { waiting: 'The launch director decides. The agent cannot start the engines.', yes: 'Hold, and prepare that time', no: 'Stop for today', afterYes: 'The countdown is on hold. The technician starts with sensor B, and every rule is tested again before fueling.', afterNo: 'Stopped for today. The rocket is made safe, and the report goes to tomorrow’s team.' },
  never: ['Start the engines, or the countdown', 'Close an open item', 'Bend a rule because somebody is waiting', 'Leave bad news out of a report'],
  limits: ['The rocket, the rules and the people are fictional. The limits are round, plausible numbers.', 'It knows the forecast as one line for each half hour. A real team looks at how wrong a forecast could be.', 'Twelve simulated landings show whether something is badly wrong. They cannot prove that everything is right.'],
  play: { title: 'You are the launch director', intro: 'Move the time, and give the word. Every rule has to hold, and one of them needs a technician.' }
};
