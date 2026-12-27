import type { AgentText } from '../types.ts';
import type { Report } from './spec.ts';

export const text: AgentText<Report> = {
  slug: 'robot-operations', title: 'Robot operations agent',
  line: 'Three trucks, tired batteries, and a technician who needs an aisle. The agent plans the morning for a fleet of robots, and tries every plan before anybody drives.',
  plain: 'More robots sound like more speed. In narrow aisles they get in each other’s way. The agent finds that out by trying: it runs the whole shift in the simulation of the warehouse on this site, looks at what went wrong, and changes the plan.',
  steps: [
    { title: 'Look', text: 'It reads the orders, the departures, the batteries, and what people ask for.' }, { title: 'Try', text: 'It chooses how many robots work, who charges when, and when the aisle closes. A simulation drives the whole shift.' },
    { title: 'Learn', text: 'It gets back which truck would leave without its goods, and why. Then it changes the plan.' }, { title: 'Hand over', text: 'The shift leader gets the plan that worked with the most time to spare. The agent cannot start a robot.' }
  ],
  present: r => ({ headline: `${r.robots} robots are enough. More would be slower.`, summary: r.summary, points: [['Robots at work', String(r.robots)], ['Charging', r.charge_robots ? `${r.charge_robots} robots at ${r.charge_at}` : 'Nobody'], ['Aisle closed from', r.repair_at], ['Time to spare', `${r.minutes_to_spare} minutes for the tightest truck`], ['Why not all robots', r.why_not_all_robots], ['Why this time for the repair', r.why_this_repair_time], ['Biggest risk', r.biggest_risk], ['The request of the supervisor', r.supervisor_request]] }),
  decision: { waiting: 'Waiting for the shift leader. It cannot start a robot.', yes: 'Use this plan', no: 'Send it back', afterYes: 'The plan is set for 06:00. The shift leader starts the robots, and the aisle stays closed while Karl is in it.', afterNo: 'Returned. No robot has moved.' },
  never: ['Start a robot', 'Send a robot into an aisle with a person in it', 'Recommend a plan that it has not tried', 'Hide a request that breaks a safety rule'],
  limits: ['The warehouse, the orders and the people are fictional.', 'In the simulation nobody is late and nothing breaks. A real shift needs more minutes to spare than the plan shows.', 'It tries a handful of plans, not all of them. A search through every combination would find a slightly better one, but it could not explain it.'],
  play: { title: 'Plan the shift yourself', intro: 'Choose the robots, the charging and the repair, and run the morning. Every try drives the whole shift.' }
};
