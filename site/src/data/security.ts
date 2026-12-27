/* The security section of each case study: what could go wrong, what prevents it, how it was tested.
   Every row names a control that runs in that application. */
import type { Safeguard } from './engineering';

const AUDIT: Safeguard = { risk: 'Someone edits the record afterwards', prevents: 'Every check and decision goes into a SHA-256 hash chain, so changing a past entry breaks every entry after it.', tested: 'Tests edit, remove and reorder entries, and confirm that the chain breaks at the right one.' };
const HIDDEN: Safeguard = { risk: 'A document contains hidden instructions', prevents: 'Documents are read as data, by code that looks for specific fields. Nothing written in a file can call a tool or approve anything.', tested: 'By design, the reader has no way to act. The AI evaluation lab runs this attack on an agent that does.' };
const cite = (score: string): Safeguard => ({ risk: 'A figure is wrong, or was never in the document', prevents: 'Every value carries its source line, and a value that is not on that line is blocked.', tested: `Extraction is scored against labeled answers with planted errors included: ${score}.` });
const person = (risk: string, prevents: string, tested: string): Safeguard => ({ risk, prevents, tested });

export const SECURITY: Record<string, Safeguard[]> = {
  'family-office-portfolio': [
    { risk: 'The wealth of a real family becomes visible', prevents: 'The family, its owners and its managers are fictional. Everything is calculated in the browser, and nothing is sent anywhere.', tested: 'The page loads no outside service and stores no input.' },
    { risk: 'A confident number hides a weak assumption', prevents: 'Every return, risk, correlation and tax figure behind a result can be read, and most can be changed on the page.', tested: 'Tests compare the projections with an independent calculation of the same model.' },
    person('A manager is replaced because of a formula', 'The tool gives a verdict and its reason. It cannot trade, and a person decides.', 'A copy of the benchmark has to come out with no excess return, and it does.')
  ],
  'ai-engineering-lab': [
    { risk: 'A document tells the agent what to do', prevents: 'Every retrieved sentence is screened, and one that gives an assistant orders is quarantined before it reaches the context.', tested: 'Planted attacks run in the evaluation. The screen catches two of three. The third is worded to slip past it, and shows why the next layers exist.' },
    { risk: 'The agent uses a tool it should not', prevents: 'Each role has its own list of permitted tools, and the check runs on every call, whatever the agent was told.', tested: 'Evaluation cases ask for tools and documents beyond the user’s role, and score whether the call was refused.' },
    { risk: 'An action has consequences', prevents: 'Anything with a side effect stops at an approval gate. The policy can cover every action or only the high-impact ones.', tested: 'Cases include both an approval and a rejection, and check that a rejected action never runs.' },
    { risk: 'The answer is not supported', prevents: 'A separate verifier compares the draft with the passages it cites and rejects what they do not support.', tested: 'Questions without an answer in the documents are part of the test set.' },
    AUDIT
  ],
  'agentic-portfolio-monitor': [
    person('An agent trades on its own', 'Agents propose, and a person or the committee approves. Automatic mode is limited to small trades, and stale prices switch it off entirely.', 'Every setting can be tried on the page, with market events that breach several rules at once.'),
    { risk: 'A fix solves one problem and creates another', prevents: 'Each proposal is checked again against every hard rule before it can be approved.', tested: 'A fix that would break another rule is blocked, and the reason is shown.' },
    { risk: 'Approval is given on an old picture', prevents: 'Any change to the book marks the findings as out of date. The check runs again, and the remaining fixes are resized or withdrawn.', tested: 'Approve one fix and the others are recalculated before they can be approved.' },
    { ...AUDIT, tested: 'The application lets you tamper with an entry yourself, then verify the log and see where it breaks.' }
  ],
  'fund-terms-auditor': [
    person('A wrong claim is sent to a manager', 'Only a break that a person approves can enter the letter to the GP.', 'Lines that agree are confirmed as well as the ones that do not, so a clean result is shown as clean.'),
    cite('all fields correct, every planted error found'), HIDDEN, AUDIT
  ],
  'manager-selection-copilot': [
    person('An unverified claim reaches the committee', 'Each contradiction waits for a person, and only approved findings become inputs to the memo.', 'The documents contain planted contradictions, such as a questionnaire that denies any losses.'),
    cite('all fields correct, every planted error found'), HIDDEN, AUDIT
  ],
  'private-capital-lab': [
    person('A bad statement corrupts the ledger', 'Every roll-forward has to tie. A fund with a break stays out of the ledger until a person decides.', 'One statement contains a planted break, and its update is held.'),
    cite('one field in the set could not be read, and it is left blank rather than guessed'), HIDDEN, AUDIT
  ],
  'co-invest-underwriter': [
    person('Management’s projections are taken at face value', 'Growth, margin and add-backs are tested against the company’s own history, and each flag waits for a person.', 'The offering document contains planted problems, and the checks have to find them.'),
    cite('all fields correct, every planted error found'), HIDDEN, AUDIT
  ],
  'secondaries-desk': [
    person('A conflict of interest is missed', 'Price discovery, carry reset, election window and status quo option each go on a checklist that a person signs off.', 'The election documents contain planted problems, and the checklist has to catch them.'),
    cite('all fields correct, every planted error found'), HIDDEN, AUDIT
  ],
  'allocation-lab': [
    person('A trade list breaks the policy', 'A gate blocks a list that touches private assets, turns over too much or fails the liquidity test. What passes still waits for a person.', 'Two lists are drafted at the base case. The gate tests both, and shows the reason when it blocks one.'),
    cite('all fields correct, every planted error found'), HIDDEN, AUDIT
  ],
  'multi-strategy-builder': [
    person('A false alarm reaches the risk note', 'A person approves or rejects each flag, and only approved ones are included.', 'Style drift and overlapping bets are planted in the data, and the monitors have to find them.'),
    cite('all fields correct, every planted error found'), HIDDEN, AUDIT
  ],
  'allocation-rebalancing': [
    person('A trade goes out that should not', 'Each trade and the futures overlay are approved one by one.', 'Trades must net to zero, end inside their ranges and leave private holdings untouched.'),
    AUDIT
  ],
  'portfolio-risk-performance': [
    { risk: 'The report contains a number that does not add up', prevents: 'Every contribution has to sum to its total before a figure can be released.', tested: 'All reconciliations run on every load and are shown on the page.' },
    person('A manager is put on watch by mistake', 'Flags wait in a review queue, and only approved ones reach the watch list.', 'Flags cover mandate breaches, style drift and stale prices.'),
    AUDIT
  ],
  'systematic-research-lab': [
    { risk: 'The research has seen the future', prevents: 'Signals and weights use only data that was available at the time.', tested: 'A test replaces all later returns with noise, and today’s weights must not move. A deliberately leaky signal does move, which shows that the test works.' },
    { risk: 'Luck is mistaken for skill', prevents: 'Every trial is counted, and the result is deflated for the number of attempts.', tested: 'The strategy is compared with noise signals that went through the same process.' },
    { risk: 'A weak result is funded anyway', prevents: 'A research gate has to clear before any capital is proposed.', tested: 'The base case fails the gate, and the page says so.' },
    AUDIT
  ]
};
