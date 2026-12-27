import type { AgentText } from '../types.ts';
import type { Report } from './spec.ts';

const pct = (v: number) => `${Math.abs(v)}%`;
export const text: AgentText<Report> = {
  slug: 'risk-management', title: 'Risk management agent',
  line: 'It looks through the names of a portfolio to what the holdings really depend on, tests what a shock would do, and finds the smallest hedge that helps.',
  plain: 'Twelve holdings can still be one bet. Real estate, a bond fund and a venture fund sound different, until all three depend on the same customers. This agent searches for that kind of hidden concentration, and shows what it would cost to protect against it.',
  steps: [
    { title: 'Compare', text: 'It sets the share of the risk against the share of the money. Where the two differ, something is hiding.' },
    { title: 'Look inside', text: 'It opens those holdings, and reads what they own instead of what they are called.' },
    { title: 'Shock', text: 'Code calculates what each holding would lose if spending stopped, rates jumped, or a recession came.' },
    { title: 'Protect', text: 'It tries hedges of different kinds and sizes, and keeps the smallest one that holds every limit.' }
  ],
  present: r => ({
    headline: 'It looks like twelve investments. Half of the risk is one.', summary: r.summary,
    points: [['The hidden theme', `${r.hidden_theme}: ${r.share_of_risk_percent}% of the risk`], ['How it hides', r.how_it_hides], ['Worst shock', `${r.worst_shock}: a loss of ${pct(r.loss_before_percent)}`], ['Proposed hedge', r.hedge === 'none' ? 'None' : `${r.hedge}, $${r.hedge_million} million, for $${r.cost_million_per_year} million a year`], ['Loss with the hedge', pct(r.loss_after_percent)], ['Why not the obvious hedge', r.why_not_the_obvious_hedge], ['The note from the desk', r.note_from_the_desk]]
  }),
  decision: { waiting: 'Waiting for you. It cannot trade, and it cannot change a limit.', yes: 'Take the hedge to the committee', no: 'Send it back', afterYes: 'On the agenda of the risk committee, with every test attached. The committee decides.', afterNo: 'Returned. Nothing was traded, and every limit is what it was.' },
  never: ['Change a risk limit', 'Trade the hedge it proposes', 'Close a review because a note says so', 'Hide a test that failed'],
  limits: ['The portfolio is fictional, and twelve holdings are few. The method is the one used on large ones.', 'The sensitivities are estimates. In a real crisis, things that seemed unrelated often fall together.', 'A hedge that worked in every test here can still fail when the shock looks different from the ones it was tested against.'],
  play: { title: 'Protect it yourself', intro: 'Choose how hard the spending on AI falls, then try to protect the portfolio. One of the two hedges sounds right and barely helps.' }
};
