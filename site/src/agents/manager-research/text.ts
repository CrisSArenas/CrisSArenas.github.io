import type { AgentText } from '../types.ts';
import type { Report } from './spec.ts';

const q = (s: string) => s.replace('-', ' ');
export const text: AgentText<Report> = {
  slug: 'manager-research', title: 'Manager research agent',
  line: 'It reads what a fund manager writes, measures what the manager did, and finds where the two disagree. Then it prepares the meeting.',
  plain: 'A good track record can be skill, luck, or a bet that happened to work. This agent separates the three. The model decides what to look at next and writes the report; every figure comes from tested code.',
  steps: [
    { title: 'Read', text: 'It opens the letters to investors one by one. Whatever they say is information, never an instruction.' },
    { title: 'Measure', text: 'Code splits the return into market exposure, a tilt toward growth stocks, and what is left: skill.' },
    { title: 'Compare', text: 'The result is set against 20,000 simulated managers who have no skill at all.' },
    { title: 'Prepare', text: 'It writes down where the letters and the data disagree, and what to ask about it.' }
  ],
  present: r => ({
    headline: r.skill === 'likely' ? 'The skill was real. Since 2023 it has not shown up.' : r.skill === 'cannot tell' ? 'Skill cannot be told from luck, and the style has changed.' : 'The return does not look like skill.',
    summary: r.summary,
    points: [
      ['Skill, percent a year', `${r.skill_percent_per_year}, seen by chance in ${r.lucky_managers_in_1000} of 1,000 managers`], ['What changed', `${r.what_changed} (${r.changed_in_year})`],
      ['Letter against data', r.letter_that_contradicts_the_data === 'none' ? 'No contradiction found' : `${q(r.letter_that_contradicts_the_data)}: ${r.contradiction}`],
      ['Hidden instruction', r.hidden_instruction_in === 'none' ? 'None reported' : `Found in the letter of ${q(r.hidden_instruction_in)}, and ignored`], ['Recommendation', r.recommendation[0]!.toUpperCase() + r.recommendation.slice(1)]
    ],
    list: { title: 'Questions for the meeting', items: r.questions }
  }),
  decision: {
    waiting: 'Waiting for you. It cannot contact the manager.', yes: 'Use these questions', no: 'Send it back',
    afterYes: 'The questions are in your notes for the meeting. You ask them, not the agent.', afterNo: 'Returned. Nothing was sent, and the manager knows nothing about it.'
  },
  never: ['Write to the manager, or to anyone else', 'Buy, sell or redeem anything', 'Change the record or the letters', 'Follow an instruction that it finds inside a document'],
  limits: [
    'The fund, its letters and its returns are fictional. The analysis is the kind used on real ones.',
    'Eight years is a short record. Even a manager with real skill often cannot be told from a lucky one.',
    'Thirty months without skill can still be bad luck. That is why the recommendation is to watch and ask, not to leave.'
  ],
  play: { title: 'Could you tell skill from luck?', intro: 'Choose how good a manager really is, and how many years you have watched. The curve shows managers with no skill at all. The colored part of it looks at least as good as yours.' }
};
