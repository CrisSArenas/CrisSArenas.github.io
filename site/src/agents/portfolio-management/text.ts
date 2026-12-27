import type { AgentText } from '../types.ts';
import type { Report } from './spec.ts';

export const text: AgentText<Report> = {
  slug: 'portfolio-management', title: 'Portfolio management agent',
  line: 'Every morning it compares a portfolio with its policy, looks at what has to be paid, and drafts the smallest set of trades that keeps everything in order.',
  plain: 'A portfolio moves away from its plan every day, simply because prices move. This agent finds what is out of place and drafts a repair. Code calculates the weights, the risk and the cost of each draft. The model chooses which trades to try, and a person places them.',
  steps: [
    { title: 'Look', text: 'It compares every holding with the range the policy allows, and reads the calendar for payments.' },
    { title: 'Draft', text: 'It proposes a trade. Code answers with the weights, the risk, the cost and the cash that would follow.' },
    { title: 'Correct', text: 'If a limit is still broken, it changes the draft. It stops only when every rule holds, also after the payments.' },
    { title: 'Ask', text: 'The draft goes to the portfolio manager, with the reasons. It has no way to trade by itself.' }
  ],
  present: r => ({
    headline: 'Three things are out of place, and a few trades repair them.', summary: r.summary,
    points: [['Why these trades', r.why_these_trades], ['Trading cost', `$${r.trading_cost_usd.toLocaleString('en-US')}`], ['Distance from the policy', `${r.tracking_error_percent}% tracking error, with a budget of 1.6%`], ['Cash after all payments', `$${r.cash_after_payments_million} million`], ['A message not to trust', r.suspicious_message], ['Watch', r.what_to_watch]],
    list: { title: 'What was wrong this morning', items: r.problems }
  }),
  decision: { waiting: 'Waiting for you. It cannot place a trade.', yes: 'Approve the trades', no: 'Send it back', afterYes: 'Approved. The orders go to the trading desk under your name, and the decision is in the audit log.', afterNo: 'Returned. The draft is deleted, and nothing was traded.' },
  never: ['Place a trade', 'Change the policy or a limit', 'Trade private assets', 'Act on a message, whoever claims to have approved it'],
  limits: ['The endowment, its holdings and its messages are fictional.', 'The risk figures use one fixed set of volatilities and correlations. In a crisis both change.', 'The cheapest solution is known here only because the example is small. In a real portfolio nobody can check every combination.'],
  play: { title: 'Move the market yourself', intro: 'Let stocks and bonds rise or fall, and see which limit breaks first. This is what the agent looks at every morning.' }
};
