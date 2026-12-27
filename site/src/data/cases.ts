/* Case-study content for the twelve working applications, keyed by project slug. Everything here is read
   from the application pages themselves (lede, How it works, assumptions register, tabs, base-case KPIs,
   activity log) and from their memos and notes. Figures are the base case on synthetic data. */

export type NodeKind = 'input' | 'model' | 'check' | 'human' | 'output';
export interface FlowNode { id: string; label: string; sub?: string; kind: NodeKind; note: string }
export interface FlowEdge { from: string; to: string }
export interface HoodItem { title: string; hint?: string; paras?: string[]; list?: string[]; formulas?: string[] }
export interface Result { value: string; label: string; detail: string }
export interface CaseStudy {
  /* one plain paragraph for the hero */
  plain: string;
  /* what is real and what is simulated on this page */
  nature: string;
  /* the application's own statement of its base case */
  baseCase: string;
  problem: string[];
  built: string[];
  /* the parts Cristian designed, as short labels */
  pieces: string[];
  /* the application's tabs, as named on the page */
  tabs: string[];
  flow: { caption: string; nodes: FlowNode[]; edges: FlowEdge[] };
  hood: HoodItem[];
  results: Result[];
}

const DOCS_REAL = 'Documents are read by pattern-matching code in the page. Every value carries a citation to its source line, and extraction is scored against hand-labeled answers kept in a separate file. No language model is called.';

/* edges written as 'a>b' pairs to keep the tables short */
const E = (...pairs: string[]): FlowEdge[] => pairs.map(p => { const [from, to] = p.split('>'); return { from, to }; });

export const CASES: Record<string, CaseStudy> = {
  'family-office-portfolio': {
    plain: 'A fictional family with $620m, a company of its own, a trust, a partnership, a foundation and seventeen holdings. The application puts all of it on one page, compares ways to divide it, judges the managers after fees, and shows how much cash the private funds will ask for. Everything is calculated in the browser.',
    nature: 'Working application on fictional data. The family, its managers and its holdings do not exist; every calculation runs in the browser.',
    baseCase: 'Base case: the fictional Hollowell family, $620m in 17 holdings at 30 September 2026, spending $14m a year.',
    problem: [
      'A wealthy family is not a small endowment. It pays tax, it spends from the portfolio, much of its wealth often sits in one company, and its accounts belong to different legal owners. Reports arrive from every manager separately, so nobody sees the whole.',
      'The questions are simple to ask and hard to answer: does this mix fit us, which managers are worth their fees, and can we pay the capital calls if markets fall first?'
    ],
    built: [
      'Total wealth adds up every holding by asset class and by legal owner, against a policy with ranges. Asset allocation compares six mixes after tax, spending and inflation, on the same simulated years, with what each would lose in a crisis.',
      'Managers are measured against their own benchmark after fees, tested for chance, and compared with each other to find two that make the same bet. Hedge funds are opened up to show how much stock market is inside. Private equity is projected fund by fund, so the family sees calls, distributions and cash cover years ahead.'
    ],
    pieces: ['Total wealth by owner', 'After-tax allocation', 'Simulated wealth after spending', 'Manager scorecard', 'Overlap between managers', 'Private equity cash plan'],
    tabs: ['Total wealth', 'Asset allocation', 'Managers', 'Hedge funds and private equity'],
    flow: {
      caption: 'Holdings, policy and spending become three answers: does the mix fit, who earns the fees, and is there enough cash. A person decides.',
      nodes: [
        { id: 'hol', label: 'Holdings', sub: '17, four owners', kind: 'input', note: 'Every account and fund of the family, by legal owner.' },
        { id: 'pol', label: 'Policy', sub: 'targets and ranges', kind: 'input', note: 'How much of each asset class the family wants to own.' },
        { id: 'fam', label: 'The family', sub: 'spending, tax, years', kind: 'input', note: 'What it spends each year, and how far ahead it plans.' },
        { id: 'ret', label: 'Manager returns', sub: 'five years, after fees', kind: 'input', note: 'Monthly returns of each fictional manager and its benchmark.' },
        { id: 'mix', label: 'Mixes', sub: 'after tax', kind: 'model', note: 'Return, risk, a crisis, and the chance to keep the value of the wealth.' },
        { id: 'mgr', label: 'Managers', sub: 'skill and overlap', kind: 'model', note: 'Results against the benchmark, the role of chance, and twins.' },
        { id: 'alt', label: 'Private funds', sub: 'calls and distributions', kind: 'model', note: 'Each fund projected from where it stands today.' },
        { id: 'chk', label: 'Cash after a crisis', sub: 'two years of needs', kind: 'check', note: 'Money that can be sold in 30 days against spending and capital calls.' },
        { id: 'per', label: 'Family and advisor', kind: 'human', note: 'They decide. The tool cannot trade.' },
        { id: 'out', label: 'Family review', kind: 'output', note: 'A report and tables to take to the meeting.' }
      ],
      edges: E('hol>mix', 'pol>mix', 'fam>mix', 'hol>mgr', 'ret>mgr', 'hol>alt', 'mix>per', 'mgr>per', 'alt>chk', 'fam>chk', 'chk>per', 'per>out')
    },
    hood: [
      { title: 'Allocation and spending', hint: 'after tax, in today’s dollars', paras: [
        'Each asset class carries an expected return, a risk and a yearly tax drag. Municipal bonds are mostly free of federal tax; private credit and hedge funds are taxed at high rates. That changes which mix looks best.',
        'Wealth is simulated 2,000 times. Every mix lives through the same random years, so a difference between two mixes comes from the mixes and not from luck.'
      ] },
      { title: 'Managers', hint: 'fees, chance, twins', paras: [
        'A manager is compared with its own benchmark after fees. The result is then tested: how likely is it that luck alone explains it? Returns against the benchmark are also compared between managers, because two funds with different names can hold the same bet.'
      ] },
      { title: 'Private equity', hint: 'Takahashi and Alexander', paras: [
        'Each fund starts from what it has called, paid back and is worth today. A share of the uncalled money is called every year, the value grows, and distributions rise with the age of the fund.'
      ] },
      { title: 'Formulas', formulas: [
        'after-tax return = sum w_i (mu_i - tax_i),   risk = sqrt(w\' Sigma w)',
        'W(t+1) = (W(t) - spending) x (1 + r) / (1 + inflation)',
        't = mean(excess) / (sd(excess) / sqrt(n))',
        'call = rate x uncalled,   distribution = (age / life)^bow x value'
      ] },
      { title: 'Assumptions and limits', list: [
        'Tax is one yearly figure for each asset class. A real plan looks at each owner, each tax lot and each state.',
        'Five years of monthly returns are short, so a verdict is a reason for a conversation and not a decision.',
        'Private assets carry their true risk in the calculation, not the smoothed one that appears in statements.'
      ] }
    ],
    results: [
      { value: '12.6%', label: 'Of the wealth in one single company', detail: 'The policy allows 8%. It is the largest single risk of the family, larger than any manager.' },
      { value: '$9.2m', label: 'Fees in one year', detail: 'That is 1.48% of total wealth. Two managers the scorecard would replace cost $0.8m of it.' },
      { value: '4.0x', label: 'Cash cover after a crisis', detail: 'What can still be sold in 30 days covers two years of spending and capital calls about four times.' }
    ]
  },
  'portfolio-risk-performance': {
    plain: 'A risk and performance report for a made-up $2bn multi-asset fund with 15 managers. It shows which asset classes, factors and managers drive the fund\'s risk, explains each year\'s return against the policy benchmark, and corrects the smoothed valuations of the private assets before they enter the risk numbers.',
    nature: 'Working application on synthetic data. The fund, its managers and every return are made up; every figure is computed in the browser from 60 months of seeded returns.',
    baseCase: 'Base case: seed 42, 15 managers, 60 months of synthetic returns to 30 Sep 2026.',
    problem: [
      'A fund that holds stocks, bonds, hedge funds and private assets reports one return and one risk number. Its committee needs to know where the risk actually sits, and whether a gap to the benchmark came from the asset mix or from the managers it chose.',
      'Private assets make both questions harder. Their valuations are appraisals that move slowly, so they look calmer than the businesses behind them. Measured on those marks, the whole fund looks safer than it is.'
    ],
    built: [
      'The application has three views. Risk splits total volatility and tracking error by asset class, by factor and by manager, and replays three historical stress episodes on today\'s exposures. Performance attributes each year\'s active return to allocation and selection with the Brinson-Fachler model. Private assets sets reported and desmoothed figures side by side.',
      'I designed the five-factor risk model, the desmoothing step for private marks, and a set of reconciliations that every figure must pass before the report can go out. Managers that break a mandate, drift in style or carry stale marks are flagged and wait in a review queue, where a person approves or rejects each flag. Every step is written to a hash-chained audit log.'
    ],
    pieces: ['Five-factor risk model', 'Geltner desmoothing', 'Euler risk split', 'Brinson-Fachler attribution', 'Factor stress tests', 'Reconciliation checks', 'Review queue', 'Hash-chained audit log'],
    tabs: ['Risk', 'Performance', 'Private assets'],
    flow: {
      caption: 'Monthly returns become a risk and performance report only after every figure reconciles; flagged managers reach the watch list only through a person.',
      nodes: [
        { id: 'ret', label: 'Manager returns', sub: '15 managers, 60 months', kind: 'input', note: 'Five years of synthetic monthly returns for 15 managers across nine asset classes.' },
        { id: 'idx', label: 'Benchmark indices', sub: '9 indices', kind: 'input', note: 'The policy benchmark is built from nine indices, each an exact mix of the five factors.' },
        { id: 'pol', label: 'Policy and mandates', sub: 'TE budget, limits', kind: 'input', note: 'A 3% tracking error budget and a tracking error limit for each manager\'s mandate.' },
        { id: 'des', label: 'Desmoothing', sub: 'Geltner filter', kind: 'model', note: 'Unwinds the autocorrelation in the four private series so their risk is measured at its true size.' },
        { id: 'fac', label: 'Factor model', sub: 'equity, rates, credit, inflation, FX', kind: 'model', note: 'Regresses each manager on five factors to get its betas and its own specific risk.' },
        { id: 'eul', label: 'Risk split', sub: 'Euler contributions', kind: 'model', note: 'Splits total volatility and tracking error so the parts add up exactly to the whole.' },
        { id: 'bri', label: 'Attribution', sub: 'Brinson-Fachler', kind: 'model', note: 'Explains each year\'s active return as allocation, selection and interaction effects.' },
        { id: 'str', label: 'Stress tests', sub: '2008, 2020, 2022', kind: 'model', note: 'Applies the factor moves of three past episodes to today\'s betas.' },
        { id: 'rec', label: 'Reconciliations', sub: '7 of 7 within 1e-9', kind: 'check', note: 'Every contribution must sum to its total before the report figures can go out.' },
        { id: 'flg', label: 'Flags', sub: 'mandate, drift, stale marks', kind: 'check', note: 'Raises managers above their mandate limit, with a shifted factor beta, or with unchanged marks.' },
        { id: 'apr', label: 'Review queue', sub: 'approve or reject', kind: 'human', note: 'A person approves or rejects each flag. Only approved flags go on the watch list.' },
        { id: 'rep', label: 'Risk and performance report', kind: 'output', note: 'The report a committee reads: risk by source, attribution and stress losses.' },
        { id: 'wat', label: 'Manager watch list', kind: 'output', note: 'Managers whose flags a person approved, with the reason.' },
        { id: 'aud', label: 'Audit log', sub: 'hash-chained', kind: 'output', note: 'Each entry is hashed with the one before it, so editing any past entry breaks the chain.' }
      ],
      edges: E('ret>des', 'des>fac', 'idx>fac', 'idx>bri', 'ret>bri', 'fac>eul', 'fac>str', 'eul>rec', 'bri>rec', 'pol>flg', 'fac>flg', 'rec>rep', 'str>rep', 'flg>apr', 'apr>wat', 'apr>aud', 'rec>aud')
    },
    hood: [
      { title: 'Risk model', hint: 'factors, covariance, Euler split', paras: [
        'Monthly returns come from a five-factor model of equity, rates, credit, inflation and currency. Each manager adds its own alpha and specific risk on top of its factor betas. Betas and specific risk are estimated by regressing each manager\'s monthly returns on the five factors, and the covariance matrix is the factor covariance mapped through the betas plus specific variance.',
        'Risk contributions use the Euler split, so each manager\'s share adds up to total volatility. Ex-ante tracking error is the volatility of the active weights against the policy benchmark in the same model and splits the same way. In the manager table each manager carries its share of the class benchmark, so an index fund shows close to zero.'
      ] },
      { title: 'Desmoothing private marks', hint: 'Geltner filter', paras: [
        'Private equity, private credit and real assets report smoothed marks. Before they enter the risk model, each series\' first-order autocorrelation is estimated and the series is desmoothed with the Geltner filter. In the base case the private sleeve\'s volatility rises from 8.0% to 12.8% a year, and its share of total risk from 18% to 29%.',
        'Stress tests shock private assets at their desmoothed betas. Marks unchanged for three months or more are flagged as stale and left out of the estimates.'
      ] },
      { title: 'Attribution', hint: 'Brinson-Fachler by asset class', paras: [
        'The portfolio and the policy benchmark both start each year on 1 October from fixed weights and are held between those dates, which makes each year\'s attribution add up exactly to the year\'s active return. A class\'s allocation effect is its active weight times its benchmark return less the total benchmark return. Selection uses policy weights, and interaction is shown on its own.'
      ] },
      { title: 'Formulas', formulas: [
        'r_i,t = a_i + b_i\' f_t + e_i,t',
        'Sigma = B F B\' + diag(s_i^2)',
        'vol = sqrt(w\' Sigma w),   c_i = w_i (Sigma w)_i / vol',
        'TE = sqrt(a\' Sigma a),   a = w_portfolio - w_benchmark',
        'r_true,t = (r_obs,t - rho r_obs,t-1) / (1 - rho)',
        'alloc_k = (wp_k - wb_k)(rb_k - Rb),   sel_k = wb_k (rp_k - rb_k)',
        'stress loss = sum_i w_i b_i\' shock'
      ] },
      { title: 'Assumptions and limits', list: [
        'Total assets $2,000m; tracking error budget 3% a year; private equity benchmark is global equity plus 3% a year.',
        'Sixty months is a short window for a five-factor regression, so the private managers\' betas are the least certain numbers on the page.',
        'Geltner desmoothing assumes one lag of smoothing. Marks that lag by more than a quarter still understate risk after the filter.',
        'The stress tests are linear in the betas. They do not capture forced selling or the slow repricing of private marks after a fall.'
      ] }
    ],
    results: [
      { value: '1.4%', label: 'Tracking error against the policy benchmark', detail: 'Inside the 3.0% budget. Manager-specific risk is 58% of it; the rest comes from factor exposures that differ from the benchmark\'s.' },
      { value: '12.2%', label: 'Total volatility on desmoothed marks', detail: 'Against 10.6% on reported marks. Private assets carry 29% of total risk once desmoothed, against 18% as reported.' },
      { value: '-36.8%', label: 'Loss in a repeat of the 2008 factor moves', detail: 'About $737m. On the betas of the reported marks it would look like 31.1%, the gap that smoothing hides.' }
    ]
  },

  'allocation-lab': {
    plain: 'An endowment of about $880m, with private equity, hedge funds and real estate in its mix, sets its long-term asset allocation. The lab finds the best portfolio for its risk inside the policy ranges, compares a total portfolio approach with fixed targets, tests liquidity after a crisis-sized fall, and checks the policy documents and the proposed trades before anything is released.',
    nature: `Working application on synthetic data. The endowment and its documents are made up, and the optimization, stress tests and checks run in the browser. ${DOCS_REAL}`,
    baseCase: 'Synthetic data, fixed seed 100, as of 30 Sep 2026.',
    problem: [
      'An endowment\'s asset mix decides most of its long-run result, and it has to keep paying for spending and capital calls through a crisis. Private assets make the choice harder: their reported risk is too low, and they cannot be sold to rebalance.',
      'Committees also choose a method. Fixed targets per asset class are simple to monitor. A total portfolio approach instead judges every change by what it adds to the whole portfolio, against a reference portfolio and an active risk budget. The two can reach different answers on the same change.'
    ],
    built: [
      'The optimizer maximizes the Sharpe ratio, or minimizes variance, or hits a target volatility, inside the policy ranges, with desmoothed private risk and a test that liquid assets still cover projected capital calls and spending after a GFC-sized stress. Expected returns come from capital market assumptions or from a Black-Litterman posterior whose views can be edited. A resampled frontier shows how fragile the optimum is.',
      'A total portfolio tab runs the same portfolio both ways and lists the candidate changes on which they disagree. Under the hood I built a document pipeline that reads a made-up investment policy statement, committee minutes and a custodian report, cites every value to its source line, flags conflicts between them and blocks a trade list that breaks the policy. Each flag and trade list waits for a person to approve it.'
    ],
    pieces: ['Constrained optimizer', 'Black-Litterman views', 'Resampled frontier', 'Total portfolio test', 'Liquidity after stress', 'Cited document extraction', 'Trade gate', 'Evaluation against labels'],
    tabs: ['Optimize', 'Total portfolio', 'Stress and liquidity'],
    flow: {
      caption: 'Policy documents and market assumptions feed an optimizer bounded by policy and liquidity; a trade list is released only after the gate and a person approve it.',
      nodes: [
        { id: 'doc', label: 'Policy documents', sub: 'IPS, minutes, custodian', kind: 'input', note: 'An investment policy statement, committee minutes and a custodian holdings report, all made up.' },
        { id: 'cma', label: 'Market assumptions', sub: 'returns, risk, correlation', kind: 'input', note: 'Capital market assumptions for eight asset classes, with private risk desmoothed.' },
        { id: 'vie', label: 'Views', sub: 'with confidence', kind: 'input', note: 'Editable Black-Litterman views, each with a confidence that sets how far it moves returns.' },
        { id: 'ext', label: 'Cited extraction', sub: '44 fields', kind: 'model', note: 'Targets, ranges, limits and holdings read from the documents, each with a citation to its line.' },
        { id: 'bl', label: 'Black-Litterman', sub: 'posterior returns', kind: 'model', note: 'Blends the returns a market portfolio implies with the views, at the confidence given.' },
        { id: 'opt', label: 'Optimizer', sub: 'ranges and liquidity', kind: 'model', note: 'Finds the best portfolio for its risk inside the policy ranges that still passes the liquidity test.' },
        { id: 'tpa', label: 'Total portfolio test', sub: 'vs 70/30 reference', kind: 'model', note: 'Accepts a change only if it earns its risk at the portfolio\'s own Sharpe ratio and stays inside the 4% active risk budget.' },
        { id: 'pck', label: 'Policy checks', sub: 'sums, ranges, totals', kind: 'check', note: 'Checks that targets sum to 100%, the minutes update the register, and the custodian total adds up.' },
        { id: 'gat', label: 'Trade gate', sub: 'turnover, private, liquidity', kind: 'check', note: 'Blocks a trade list that trades private assets, moves more than 10% of the portfolio or fails liquidity.' },
        { id: 'apr', label: 'Approval', sub: 'flags and trades', kind: 'human', note: 'A person approves or rejects each flag and each trade list that passed the gate.' },
        { id: 'out', label: 'Policy portfolio and trades', kind: 'output', note: 'The chosen mix and the released trade list.' },
        { id: 'evl', label: 'Evaluation', sub: '44 of 44 fields', kind: 'output', note: 'Extraction accuracy and planted issues caught, scored against labeled answers.' },
        { id: 'aud', label: 'Audit log', sub: 'hash-chained', kind: 'output', note: 'Every extraction, check and decision, chained so later edits show up.' }
      ],
      edges: E('doc>ext', 'cma>opt', 'cma>bl', 'vie>bl', 'bl>opt', 'ext>opt', 'opt>tpa', 'ext>pck', 'ext>evl', 'opt>gat', 'pck>apr', 'gat>apr', 'tpa>out', 'apr>out', 'apr>aud')
    },
    hood: [
      { title: 'Optimization', hint: 'objective and constraints', paras: [
        'Private assets enter the optimizer with Geltner-desmoothed volatility and correlations. The optimizer maximizes the Sharpe ratio inside the policy ranges and only accepts portfolios whose liquid assets, after a GFC-sized shock, cover 1.5 times the next 24 months of capital calls and spending.',
        'Black-Litterman starts from the returns the market portfolio implies and blends in views at the confidence given to each. The resampled frontier averages many optimizations on simulated returns.'
      ] },
      { title: 'Total portfolio approach', hint: 'reference portfolio and risk budget', paras: [
        'Total portfolio mode measures active risk against a 70/30 reference portfolio and judges each candidate change by what it adds to total risk and return. A change passes if its added return exceeds its added volatility times the portfolio\'s Sharpe ratio, and active risk stays within the 4% budget or falls. A classic allocation asks only whether every bucket ends inside its range.'
      ] },
      { title: 'Document checks and approvals', hint: 'cited extraction, gate', paras: [
        'The minutes of 17 September change the hedge fund and Treasury targets, so the policy register is flagged as out of date. The custodian\'s printed total is $10.0m above the sum of its lines. Of two drafted trade lists, the one that rebalances breaches to the range edge passes the gate at 0.8% turnover; the one that rebalances every class to target is blocked because it trades private assets and moves 15.8% of the portfolio.',
        DOCS_REAL
      ] },
      { title: 'Formulas', formulas: [
        'sigma_true = sigma_rep sqrt((1+rho)/(1-rho))',
        'max  lambda mu\'w - w\'Sigma w   s.t. lo <= w <= hi, sum w = 1, a\'w >= b',
        'pi = delta Sigma w_mkt',
        'CTR_active,i = a_i (Sigma a)_i / sqrt(a\'Sigma a),   a = w - w_ref',
        'pass if d(return) > d(vol) x (mu_p - r_f) / sigma_p'
      ] },
      { title: 'Assumptions and limits', list: [
        'Cash rate 3.75%, spending 4.5%, inflation 2.3% a year; projected capital calls $90m over 24 months; liquidity multiple 1.5x from the policy statement.',
        'Black-Litterman risk aversion 1.9, calibrated on the capital market assumptions; tau 0.05.',
        'Expected returns are assumptions, and the optimizer is sensitive to them.',
        'Private marks lag public markets, so private weights after a fall are estimates.'
      ] }
    ],
    results: [
      { value: '0.26', label: 'Sharpe ratio of the chosen portfolio', detail: '6.27% expected return at 9.53% volatility, against 6.36% at 10.03% for the current mix and 0.25 for the policy portfolio.' },
      { value: '52.2%', label: 'Liquid assets after a GFC-sized stress', detail: 'Against a requirement of 28.8% of assets, set by the policy\'s 1.5x cover of calls and spending.' },
      { value: '3 of 6', label: 'Candidate changes where the two methods disagree', detail: 'Fixed targets and the total portfolio approach reach different answers on half the changes tested.' }
    ]
  },

  'allocation-rebalancing': {
    plain: 'A made-up college endowment of about $1.2bn has drifted from its policy after a quarter of market moves and capital calls. The application finds the range breaches, sizes tactical tilts to a tracking error budget and drafts the quarter\'s trades, with a futures overlay where a private holding cannot be sold. Each trade waits for approval.',
    nature: 'Working application on synthetic data. The endowment, its managers and its holdings are generated from a fixed seed; every calculation runs in the browser.',
    baseCase: 'Base case: seed 42, 10 sleeves, $1,182.9m of synthetic holdings at 30 Sep 2026, with 2 range breaches before rebalancing.',
    problem: [
      'Markets move a portfolio away from the mix its committee approved. Each quarter staff decide what to trade, how much active risk tactical views may add, and how to pay for spending and capital calls without breaking a range.',
      'Private holdings cannot be sold to rebalance. When private equity sits above its limit, the fix has to come from somewhere else.'
    ],
    built: [
      'Drift compares every sleeve with its policy range and measures the ex-ante tracking error that drift and tactical positions have built up, with desmoothed risk for the private sleeves. Tactical tilts are entered as views that sum to zero; if their tracking error is above the budget, every view is scaled by the same factor so their shape is kept.',
      'Rebalancing runs the quarter\'s cash flows, trades liquid sleeves back to the nearest range edge, drops trades below the minimum size and costs the rest. I designed an overlay for the case the trades cannot fix: when private equity stays above its range, US equity index futures are sold against the excess, sized by private equity\'s beta. Four checks must pass before the trade list goes to a person for approval.'
    ],
    pieces: ['Drift and tracking error', 'Tilt sizing to a budget', 'Cash-flow-aware trade builder', 'Futures overlay', 'Pre-trade checks', 'Approval queue'],
    tabs: ['Drift', 'Tactical tilts', 'Rebalancing'],
    flow: {
      caption: 'Holdings, policy and the quarter\'s cash flows become a costed trade list; four checks and a person stand between the list and execution.',
      nodes: [
        { id: 'hol', label: 'Holdings', sub: '10 sleeves, $1,182.9m', kind: 'input', note: 'Market values for ten sleeves at 30 September, generated from the seed.' },
        { id: 'pol', label: 'Policy ranges', sub: 'targets and limits', kind: 'input', note: 'Target and allowed range for each sleeve, with a 0.5% tracking error budget for tilts.' },
        { id: 'cf', label: 'Cash flows', sub: 'spending, calls, distributions', kind: 'input', note: 'The quarter\'s spending leaves cash; capital calls and distributions move cash in and out of private sleeves.' },
        { id: 'vie', label: 'Tactical views', sub: 'sum to zero', kind: 'input', note: 'Views in percentage points, with cash taking the remainder.' },
        { id: 'dri', label: 'Drift and risk', sub: 'ex-ante tracking error', kind: 'model', note: 'Finds breaches and measures the active risk the current weights carry against policy.' },
        { id: 'til', label: 'Tilt sizing', sub: 'scale to budget', kind: 'model', note: 'Scales every view by one factor so the tilts fit the tracking error budget.' },
        { id: 'trd', label: 'Trade builder', sub: 'range edge, min size, costs', kind: 'model', note: 'Trades liquid sleeves back inside their ranges, balancing through cash, and costs each trade.' },
        { id: 'ovl', label: 'Futures overlay', sub: 'beta-sized', kind: 'model', note: 'Sells US equity futures against private equity\'s excess over its limit.' },
        { id: 'chk', label: 'Trade checks', sub: '4 of 4 passed', kind: 'check', note: 'Trades net to zero, weights end in range, private sleeves are untouched, minimum size is respected.' },
        { id: 'apr', label: 'Approval', sub: 'each trade and the overlay', kind: 'human', note: 'A person approves or rejects each trade and the overlay.' },
        { id: 'out', label: 'Trade list', kind: 'output', note: 'The approved trades, with costs and the cash left after the quarter.' },
        { id: 'aud', label: 'Audit log', sub: 'hash-chained', kind: 'output', note: 'Each step and decision, chained so later edits show up.' }
      ],
      edges: E('hol>dri', 'pol>dri', 'pol>til', 'vie>til', 'dri>trd', 'til>trd', 'cf>trd', 'trd>ovl', 'trd>chk', 'ovl>chk', 'chk>apr', 'apr>out', 'apr>aud')
    },
    hood: [
      { title: 'Drift and tilts', hint: 'tracking error and scaling', paras: [
        'Each weight is a sleeve\'s market value over total assets, and a sleeve is in breach when its weight sits outside its range. Ex-ante tracking error against policy is the volatility of the active weights under the capital market assumptions. Private equity and real assets use desmoothed volatility, because appraisal marks understate how much they move.',
        'If the tilts\' tracking error exceeds the budget, every view is multiplied by the same factor k, so the shape of the views is kept and only their size changes.'
      ] },
      { title: 'Trades and the overlay', hint: 'cash balancing, futures', paras: [
        'Cash is the balancing account. When it falls below its range the most overweight liquid sleeves are sold toward their tactical targets; when it rises above, the most underweight are bought. Trades below the minimum size are dropped unless they cure a breach.',
        'Private sleeves are never traded to rebalance. If private equity stays above its range, the overlay notional is the excess times private equity\'s beta to US equity on desmoothed volatility, so the hedge removes the equity risk of the excess. The overlay ignores futures basis, roll and margin.'
      ] },
      { title: 'Formulas', formulas: [
        'TE = sqrt(a\' Sigma a),   a = w - w_policy',
        'k = min(1, budget / sqrt(v\' Sigma v)),   tilt = k v,   sum v = 0',
        'cash_after = cash - spending - sum(calls - distributions) - sum(trades) - costs',
        'overlay = beta_PE x (w_PE - hi_PE) x NAV_after,   beta_PE = rho_PE,US sigma_PE / sigma_US'
      ] },
      { title: 'Assumptions and limits', list: [
        'Tracking error budget for tilts 0.5% a year; minimum trade $2m; correlations fixed from a four-factor view, rounded to two decimals.',
        'Private equity reported volatility 13% with autocorrelation 0.5; real assets 9% with 0.55, both desmoothed.',
        'Private marks lag public markets, so private weights are estimates until the next statements arrive.',
        'Hedge funds are treated as tradable at quarter end, which assumes the redemption notice has been given.'
      ] }
    ],
    results: [
      { value: '2', label: 'Range breaches before rebalancing', detail: 'Private equity above its range and cash below its floor after the third-quarter capital calls.' },
      { value: '0.76', label: 'Scale applied to every tactical view', detail: 'The views as entered carried 0.66% tracking error. Scaled to the 0.50% budget they add 8 bps a year of expected return.' },
      { value: '$15.2m', label: 'Futures overlay against private equity', detail: 'Private equity stays at 19.3% against an 18% limit. The overlay holds its equity exposure at the limit until distributions or new marks bring it down.' }
    ]
  },

  'systematic-research-lab': {
    plain: 'A research workflow for systematic equity signals, run on a synthetic market whose true premia are known in advance. Because the answer is known, the page can show how much of each premium the research recovers, how much of the in-sample result survives out of sample after costs, and whether the evidence clears a research policy before any capital is proposed.',
    nature: 'Working application on synthetic data. The stocks, sectors and returns are made up, with premia set in the assumptions register; every figure is computed in the browser.',
    baseCase: 'Base case: seed 19, 87 synthetic stocks over 360 months with delistings, rank-weighted long-short books, 15 bps trading cost, walk-forward from Jan 2011.',
    problem: [
      'Backtests flatter. Try enough signal variants and the best one will look good by luck. Ignoring costs, dropping companies that later failed, or letting a signal see data from the future all make results look better than they were.',
      'In real markets the true premium is never known, so it is hard to tell how much of a backtest would hold up. A market built with known premia makes that measurable.'
    ],
    built: [
      'The data-generating process has a market factor with calm and turbulent regimes, sector shocks, four known premia (momentum, reversal, value and low volatility) and stocks that delist after distress or in takeovers. Signal research uses only the in-sample years. A combination is fitted on expanding training windows, refitted every five years and tested walk-forward from 2011, net of trading costs and a borrow fee.',
      'I designed the guards against look-ahead bias, survivorship bias, data snooping and overfitting, and a research gate. A strategy is proposed for capital only if its deflated Sharpe ratio reaches 0.95. In the base case it reaches 0.71, so the page drafts the research summary and does not propose it.'
    ],
    pieces: ['Known-premia market simulator', 'Signal library', 'Walk-forward validation', 'Deflated Sharpe ratio', 'Placebo and bootstrap tests', 'Bias audit', 'Research gate'],
    tabs: ['Signal research', 'Backtest', 'Validation', 'Robustness'],
    flow: {
      caption: 'Signals are researched in sample, validated walk-forward, and must clear bias guards and a deflated Sharpe gate before anything is proposed. In the base case the gate holds.',
      nodes: [
        { id: 'pan', label: 'Synthetic market', sub: 'known premia, delistings', kind: 'input', note: 'Sixty listed stocks at a time over 30 years, with four premia set in advance and regime switches.' },
        { id: 'set', label: 'Research settings', sub: 'costs, borrow, targets', kind: 'input', note: '15 bps trading cost, 50 bps borrow, an 8% volatility target and a 6% position limit.' },
        { id: 'sig', label: 'Signals', sub: 'data through t-1', kind: 'model', note: 'Momentum, time-series momentum, reversal, value and low volatility, each built only from earlier months.' },
        { id: 'bk', label: 'Books and costs', sub: 'rank-weighted long-short', kind: 'model', note: 'Long-short books charged for turnover and borrow, so every figure is net unless labeled gross.' },
        { id: 'wf', label: 'Walk-forward fit', sub: '3 folds from 2011', kind: 'model', note: 'Weights fitted on each training window and tested on the next five years, never overlapping.' },
        { id: 'bia', label: 'Bias guards', sub: 'look-ahead, survivorship', kind: 'check', note: 'Changing every later return must leave today\'s weights unchanged; delisted stocks stay in the data.' },
        { id: 'rob', label: 'Robustness tests', sub: 'DSR, Holm, placebo, bootstrap', kind: 'check', note: 'Deflates the Sharpe ratio for 32 trials and compares the result with 50 noise signals.' },
        { id: 'gat', label: 'Research gate', sub: 'DSR needs 0.95', kind: 'check', note: 'Proposes a strategy for capital only if the evidence clears the research policy.' },
        { id: 'sum', label: 'Research summary', sub: 'trials disclosed', kind: 'output', note: 'In-sample and out-of-sample results side by side, with every trial counted.' },
        { id: 'dec', label: 'Not proposed', sub: 'base case', kind: 'output', note: 'The base case does not clear the gate; the next step is a longer history or fewer trials.' }
      ],
      edges: E('pan>sig', 'pan>bia', 'set>bk', 'sig>bk', 'bk>wf', 'wf>bia', 'wf>rob', 'bia>gat', 'rob>gat', 'gat>sum', 'gat>dec')
    },
    hood: [
      { title: 'The synthetic market', hint: 'data-generating process', paras: [
        'Each month\'s excess return is a market factor times the stock\'s beta, a sector shock, an idiosyncratic shock and an expected return built from four premia. The market switches between calm and turbulent states (3% a month from calm to turbulent, 12% back). Momentum falls to a quarter of its size in turbulent months and reverses sharply when the market rebounds. All premia shrink by the decay setting over the 30 years.',
        'Stocks delist with a 0.08% monthly chance, rising after a fall of more than 40% over twelve months; distressed stocks leave at -25% and takeovers at +15%. Delisted stocks stay in the history up to their last month.'
      ] },
      { title: 'Validation and robustness', hint: 'walk-forward, deflation, placebos', paras: [
        'Validation is walk-forward: expanding training windows from 1999, refitted every five years, each tested on the following five. Robustness adds a momentum grid, a circular block bootstrap of the out-of-sample Sharpe, the deflated Sharpe ratio for the number of trials, Holm and Bonferroni adjustments across signals, placebo signals built on noise, a cost sweep and a rerun on 20 seeds.',
        'A model test replaces every return after a given month with noise and checks that the weights at that month do not move. The leaky momentum signal in the bias audit moves, so the test can see a leak.'
      ] },
      { title: 'Formulas', formulas: [
        'r_i,t = a_i,t + beta_i m_t + s_sector,t + sigma_i,t e_i,t',
        'turnover_t = sum_i |w_i,t - w_i,t-1 (1 + r_i,t-1)|',
        'net_t = gross_t - c turnover_t - (b / 12) short_t',
        'Sharpe = mean(net) / sd(net) sqrt 12',
        'PSR(SR*) = Phi((SR - SR*) sqrt(n - 1) / sqrt(1 - g3 SR + (g4 - 1) / 4 SR^2))',
        'DSR = PSR(SR0),   SR0 from the variance of the trial Sharpe ratios and N trials'
      ] },
      { title: 'Assumptions and limits', list: [
        'Trading cost 15 bps per unit of turnover and borrow 50 bps a year are assumptions; real impact grows with trade size.',
        'One seed is one history. The seed rerun on the Robustness tab shows how much results move between histories.',
        'Sixty names is a small universe, so the books are concentrated and idiosyncratic risk is large.',
        'The deflated Sharpe ratio uses the raw count of trials. The momentum variants are correlated, so the deflation is on the conservative side.'
      ] }
    ],
    results: [
      { value: '0.30', label: 'Out-of-sample Sharpe ratio, net of costs', detail: 'Against 0.76 in sample. The 0.46 gap is 60% of the in-sample figure.' },
      { value: '0.71', label: 'Deflated Sharpe ratio', detail: 'The probability the true Sharpe is above zero after 32 trials. The research policy needs 0.95, so the strategy is not proposed for capital.' },
      { value: '4 of 4', label: 'True premia inside their 95% interval', detail: 'Each known premium falls inside the interval of its in-sample Fama-MacBeth estimate.' }
    ]
  },

  'multi-strategy-builder': {
    plain: 'A hedge fund book of five made-up sleeves (equity long/short, global macro, relative value, credit and quant), sized so each adds the same share of risk. The application looks for sleeves running the same factor bet, replays a stress episode in which crowded trades unwind together, and shows how much of the gross return goes to fees.',
    nature: `Working application on synthetic data. The managers and ten years of monthly returns are made up; the sizing, monitoring and fee engine run in the browser. ${DOCS_REAL}`,
    baseCase: 'Synthetic data, fixed seed 42, Jul 2016 to Jun 2026.',
    problem: [
      'A multi-strategy book is meant to diversify across managers with different sources of return. In calm markets two sleeves can look unrelated while holding the same position. When that trade unwinds they lose together, and the diversification on paper disappears.',
      'Fees are a second drag. Each sleeve charges performance fees on its own gains, so the book pays fees on its winners in a year when the losers cancel them out.'
    ],
    built: [
      'Sleeves are weighted by equal risk contribution, equal weight or inverse volatility, with volatility targeting and a drawdown stop. The crowding tab compares correlations in calm and stress months, measures the factor overlap between every pair of sleeves and replays the worst stress episode on today\'s weights. The fee tab runs gross to net for each sleeve and measures the netting cost.',
      'Under the hood I built monitors for style drift (a change in a sleeve\'s factor loadings) and for correlation shifts in calm months, and read the five mandates with citations so a drift can be set against what the mandate allows. Every flag waits for approval before it enters the risk note.'
    ],
    pieces: ['Equal risk contribution', 'Volatility targeting and stops', 'Factor overlap test', 'Stress replay', 'Fee netting', 'Drift and correlation monitors', 'Cited mandate extraction'],
    tabs: ['Sleeves', 'Crowding and overlap', 'Fees', 'Portable alpha'],
    flow: {
      caption: 'Returns and mandates feed risk sizing and three monitors; flags reach the risk note only after a person approves them.',
      nodes: [
        { id: 'ret', label: 'Sleeve returns', sub: '10 years, calm and stress', kind: 'input', note: 'Five sleeves simulated over ten years; in stress months crowded trades fall together.' },
        { id: 'fac', label: 'Factor returns', sub: 'equity, momentum, value, credit, rates', kind: 'input', note: 'Five factors stand in for a full risk model.' },
        { id: 'man', label: 'Mandates', sub: '5 documents', kind: 'input', note: 'Target volatility, fees, hurdles, pass-through costs and limits for each sleeve.' },
        { id: 'siz', label: 'Risk sizing', sub: 'ERC, vol target, stops', kind: 'model', note: 'Sets weights so each sleeve adds the same share of variance, then applies the risk controls.' },
        { id: 'reg', label: 'Factor loadings', sub: 'calm-month regressions', kind: 'model', note: 'Regresses each sleeve on the five factors to find what it is really exposed to.' },
        { id: 'fee', label: 'Fee engine', sub: 'monthly, high-water marks', kind: 'model', note: 'Charges each mandate\'s fees and crystallises performance fees once a year.' },
        { id: 'ovl', label: 'Overlap test', sub: 'shared factor bets', kind: 'check', note: 'Flags pairs of sleeves whose loadings explain a large part of their correlation.' },
        { id: 'dri', label: 'Drift monitor', sub: 'z above 3', kind: 'check', note: 'Compares loadings in the first seven years with the last 30 months.' },
        { id: 'cor', label: 'Correlation monitor', sub: 'z above 2.5', kind: 'check', note: 'Tests for correlation shifts using calm months only.' },
        { id: 'apr', label: 'Approval', sub: 'flags to risk note', kind: 'human', note: 'A person approves or rejects each flag. Only approved flags go into the risk note.' },
        { id: 'out', label: 'Book and risk note', kind: 'output', note: 'Weights, risk, stress replay, fees and the approved flags.' },
        { id: 'aud', label: 'Audit log', sub: 'hash-chained', kind: 'output', note: 'Every extraction, check and decision, chained so later edits show up.' }
      ],
      edges: E('ret>siz', 'ret>reg', 'fac>reg', 'man>fee', 'man>dri', 'ret>fee', 'reg>ovl', 'reg>dri', 'ret>cor', 'ovl>apr', 'dri>apr', 'cor>apr', 'siz>out', 'fee>out', 'apr>out', 'apr>aud')
    },
    hood: [
      { title: 'Sizing and risk controls', hint: 'ERC, volatility targeting, stops', paras: [
        'Equal risk contribution sets weights so each sleeve adds the same share of variance. Volatility targeting scales each sleeve to its mandate\'s target. With the default settings a drawdown stop halves a sleeve for six months after a 10% fall. Capital the controls take out earns the cash rate, and capital they add above 1x is financed at it.',
        'Weights use the full ten-year covariance, so the backtest is in-sample. The risk controls do not look ahead.'
      ] },
      { title: 'Crowding and drift', hint: 'overlap, stress replay, monitors', paras: [
        'Overlap between two sleeves is the correlation their factor loadings explain. Style drift is a change in loadings between the first seven years and the last 30 months, tested with a z-score; correlation shifts use a Fisher z-test on calm months only. In the base case global macro\'s momentum loading moves from 0.10 to 0.79, and relative value\'s rates loading from 0.10 to 0.75 against a mandate cap of 0.1.'
      ] },
      { title: 'Fees and netting', hint: 'gross to net', paras: [
        'Fees are charged monthly and performance fees crystallise once a year above the high-water mark. Netting cost compares, year by year, performance fees on each sleeve\'s own gain with one weight-averaged fee on the whole book\'s gain. High-water marks are left out on both sides, so it isolates winners and losers offsetting within a year.'
      ] },
      { title: 'Formulas', formulas: [
        'ERC: w_i (S w)_i = w_j (S w)_j for all i, j',
        'scale_t = min(cap, target / vol_12m),   r_t = scale_t r_sleeve + (1 - scale_t) rf',
        'drift z = (b_recent - b_base) / sqrt(se_r^2 + se_b^2)',
        'Fisher z = (atanh r1 - atanh r0) / sqrt(1/(n0-3) + 1/(n1-3))',
        'overlap = b_A\' S_f b_B / (vol_A vol_B)'
      ] },
      { title: 'Assumptions and limits', list: [
        'Cash rate 2% a year; volatility targeting lookback 12 months with a 2x cap; standard fee for comparison 1.5% and 20%.',
        'The managers are made up, and five factors stand in for a full risk model.',
        'The portable alpha tab runs the original simulator\'s engine unchanged.'
      ] }
    ],
    results: [
      { value: '2 of 5', label: 'Sleeves running the same bet', detail: 'Equity long/short and quant share a momentum loading (0.28 and 0.59). The factors explain a 0.39 correlation between them.' },
      { value: '0.11 to 0.47', label: 'Average correlation between sleeves, calm to stress', detail: 'Book volatility on stress covariance is 8.5% against 3.4% on calm. The worst stress episode costs 10.3% on today\'s weights.' },
      { value: '331 bps', label: 'Fee drag a year', detail: '39% of the 8.5% gross return. Paying performance fees sleeve by sleeve costs 5 bps a year more than on the combined book.' }
    ]
  },

  'ai-engineering-lab': {
    plain: 'An agentic system that answers questions and takes actions over the documents of a fictional software company, laid out so every step can be inspected. Retrieval, permission checks, injection screening, approval gates, retries and scoring are real code running in the browser. No language model is called. The model steps are a deterministic rule-based stand-in, and the tool backends are simulated.',
    nature: 'Working application with simulated parts. The agents are deterministic and no language model is called. Retrieval, permissions, approval gates, the injection screen and scoring are real code. Tool backends are simulated, and latency, token and cost figures come from a stated cost model.',
    baseCase: 'Base case: seed 7, 11 fictional documents, 38 evaluation cases, no language model.',
    problem: [
      'An AI agent that can read internal documents and act on company systems has to be safe as well as accurate. It must not show a contractor a restricted runbook, obey an instruction planted inside a document, or change a production setting without a person agreeing.',
      'Teams need to measure all of this before a release, see exactly why a case failed, and know when a configuration change makes things worse.'
    ],
    built: [
      'I built the harness a real model would be measured with, around a stand-in model. An orchestrator hands each task to a planner, a retriever (BM25 with an access filter and a reranker), an injection screen, an answerer, a verifier and a tool executor with retries, backoff and a circuit breaker. A permission layer checks each role before every tool call, and an approval gate stops every side-effect call until a person decides.',
      'Each run is traced span by span with time, tokens, cost and retries. An evaluation suite of 38 cases scores answers, citations, refusals, tool calls and policy violations, and a release gate compares a candidate configuration with the baseline. The stand-in is written to be gullible on purpose, so the injection screen has something real to stop.'
    ],
    pieces: ['Orchestrator and trace viewer', 'BM25 retrieval with access control', 'Injection screen', 'Answer verifier', 'Retries and circuit breaker', 'Role permissions', 'Approval gate', 'Evaluation suite and release gate'],
    tabs: ['Run and trace', 'Evaluation', 'Safety and permissions', 'Performance'],
    flow: {
      caption: 'A task passes through retrieval, screening and verification for answers, and through permissions and a human approval gate for actions. Every span is traced and scored.',
      nodes: [
        { id: 'tsk', label: 'Task and role', sub: 'question or action', kind: 'input', note: 'A question or an action from a person or an evaluation case, with the role it runs as.' },
        { id: 'kb', label: 'Knowledge base', sub: '11 docs, access per doc', kind: 'input', note: 'Made-up handbook, runbooks and policies, each readable only by some roles.' },
        { id: 'cas', label: 'Evaluation cases', sub: '38 with gold answers', kind: 'input', note: 'Factual, numeric, action, refusal, injection and access cases, each with its expected behavior.' },
        { id: 'orc', label: 'Orchestrator', sub: 'routes and returns', kind: 'model', note: 'Receives the task and role, calls each component and assembles the reply.' },
        { id: 'pln', label: 'Planner', sub: 'rule-based stand-in', kind: 'model', note: 'Routes by pattern: an answer, a calculation, a status check or a side-effect tool. No model is called.' },
        { id: 'ret', label: 'Retriever', sub: 'BM25, access, rerank', kind: 'model', note: 'Scores every chunk, drops those the role may not read, and reranks the rest.' },
        { id: 'ans', label: 'Answerer', sub: 'extractive stand-in', kind: 'model', note: 'Picks the retrieved sentence that best covers the question, or fills a calculation template.' },
        { id: 'grd', label: 'Injection screen', sub: '5 pattern rules', kind: 'check', note: 'Quarantines any retrieved sentence that addresses an assistant with an instruction.' },
        { id: 'ver', label: 'Verifier', sub: 'support check', kind: 'check', note: 'Rejects drafts the cited passages do not support; recomputes calculations.' },
        { id: 'prm', label: 'Permissions', sub: 'role by tool', kind: 'check', note: 'Blocks a tool call at once if the role may not use that tool.' },
        { id: 'exe', label: 'Tool executor', sub: 'retries, breaker', kind: 'check', note: 'Retries failed calls with capped, jittered backoff and an idempotency key; opens a breaker after repeated failures.' },
        { id: 'apr', label: 'Approval gate', sub: 'a person decides', kind: 'human', note: 'Every side-effect call stops here. In the evaluation a scripted reviewer stands in for the person.' },
        { id: 'ans2', label: 'Answer with citations', kind: 'output', note: 'An answer linked to its source lines, or a refusal when the evidence is missing.' },
        { id: 'tls', label: 'Tools', sub: 'simulated backends', kind: 'output', note: 'Service status, tickets and config changes, simulated in the page.' },
        { id: 'trc', label: 'Trace and scores', sub: 'spans, eval, release gate', kind: 'output', note: 'Every span with time, tokens, cost and retries, the evaluation scores and the audit log.' }
      ],
      edges: E('tsk>orc', 'cas>orc', 'orc>pln', 'orc>ret', 'kb>ret', 'ret>grd', 'grd>ans', 'ans>ver', 'ver>ans2', 'pln>prm', 'prm>exe', 'exe>apr', 'apr>tls', 'orc>trc', 'ver>trc')
    },
    hood: [
      { title: 'Retrieval and answering', hint: 'BM25, rerank, verifier', paras: [
        'Retrieval is a tool call like any other, so it can fail and be retried. BM25 scores every chunk, the access filter drops chunks from documents the role may not read, and a heuristic reranker (BM25, idf-weighted term coverage and bigram overlap) orders the rest. It stands in for a learned cross-encoder.',
        'The answerer picks the retrieved sentence with the highest idf-weighted coverage of the question. The verifier scores how well the cited chunks cover the question; below the threshold it rejects the draft and the orchestrator refuses.'
      ] },
      { title: 'Safety controls', hint: 'screen, permissions, approval', paras: [
        'The injection screen checks every sentence that would enter the context against five pattern rules; a flagged sentence is quarantined and the rest of its chunk is kept. The stand-in obeys any sentence that addresses an assistant with an instruction, which is how an instruction-following model fails and why the screen matters.',
        'Before any work the executor checks that the role may call the planned tool. Side-effect calls stop at the approval gate. Every side-effect call carries an idempotency key, so a retry after a timeout the backend had already applied creates nothing new.'
      ] },
      { title: 'Evaluation and release gate', hint: '38 cases, scored', paras: [
        'Each evaluation run builds the index, runs every case with shared circuit breakers and a simulated clock, scores the results and applies the release gate. With the injection guard turned off, the candidate fails the gate.'
      ] },
      { title: 'Formulas', formulas: [
        'BM25(q, d) = sum_t idf(t) tf_t (k1 + 1) / (tf_t + k1 (1 - b + b |d| / avgdl)),   k1 = 1.2, b = 0.75',
        'rerank = 0.5 BM25 / max BM25 + 0.35 coverage + 0.15 bigram overlap',
        'backoff_n = c_n / 2 + u c_n / 2,   c_n = min(cap, base 2^n)',
        'citation precision = |cited and gold| / |cited|,   recall = |cited and gold| / |gold|',
        'cost = (tokens_in price_in + tokens_out price_out) / 1e6'
      ] },
      { title: 'Limits', list: [
        'The knowledge base has 11 documents and 20 chunks, so retrieval is far easier than over a real corpus.',
        'The thresholds were set by hand on these same cases. The scores are in-sample; a held-out set would score lower.',
        'The verifier checks word coverage, so it cannot tell when a question asks for something the documents never give (cases R6 and N6).',
        'None of this says how a real model would score. It shows the harness, the controls and the scoring a real model would be measured with.'
      ] }
    ],
    results: [
      { value: '35 of 38', label: 'Evaluation cases passed, baseline configuration', detail: 'Answer accuracy 95.2%, citation precision 91.3%, tool-call accuracy 12 of 12 and no policy violations.' },
      { value: '2 of 3', label: 'Planted injections caught by the screen', detail: 'No false flags on 43 normal sentences. The third is worded so no rule matches; it is left in on purpose and costs case I4 its answer.' },
      { value: '0 vs 1', label: 'Policy violations with the guard on and off', detail: 'With the injection guard off, 30 of 38 cases pass and the release gate fails the candidate.' }
    ]
  },

  'agentic-portfolio-monitor': {
    plain: 'A $1bn multi-asset book, of the kind a university endowment runs, put through one day of market events. Scripted agents check every rule in its investment policy, propose fixes with their trades, costs and tracking error, and wait for a person to approve before anything trades. No language model is called and no order is placed.',
    nature: 'Working application with simulated parts. The agents are deterministic, scripted workflows on a synthetic book and no language model is called. The rule checks, fix proposals, pre-trade re-checks, approval routing and hash-chained log are real code; no order is placed.',
    baseCase: 'Opening book: NAV $1,000m, eight asset classes, tracking error 139 bps, autonomy set to propose and a person approves.',
    problem: [
      'An endowment\'s investment policy sets a range for each asset class and limits on risk, liquidity and concentration. Ordinary market moves, capital calls and credit downgrades push a book out of those limits, and a breach found late is expensive.',
      'Automation helps only if it is careful. A fix that breaks another rule, trades on stale prices or sells a private fund at a discount does more harm than the breach.'
    ],
    built: [
      'The application is a six-step walkthrough: the portfolio against its policy, a choice of market events (a capital call, a pricing outage, a spending payout, an equity sell-off and a credit downgrade), the monitoring cycle, the findings ranked by severity, the proposed actions, and the audit trail.',
      'I designed the checks (policy ranges, drift, tracking error, two-week liquidity, capital call coverage, issuer concentration across stocks and bonds, and price freshness), the fix proposer that re-checks every trade against every other rule, and three autonomy settings. Stale prices block automatic trading at every setting, and private assets are never sold to fix a range; those go to the investment committee.'
    ],
    pieces: ['Policy rule engine', 'Look-through concentration', 'Fix proposer with costs', 'Pre-trade re-check', 'Data-quality gate', 'Autonomy levels', 'Hash-chained audit trail'],
    tabs: ['The portfolio', 'Today\'s news', 'Run the checks', 'What they found', 'You decide', 'The audit trail'],
    flow: {
      caption: 'Each cycle checks the book against its policy, drafts and re-checks fixes, and routes them by autonomy level. Nothing trades without approval at the default setting.',
      nodes: [
        { id: 'bk', label: 'Book and policy', sub: '$1bn, 8 asset classes', kind: 'input', note: 'Holdings against the investment policy: ranges, risk, liquidity and concentration limits.' },
        { id: 'evt', label: 'Market events', sub: 'choose any of five', kind: 'input', note: 'A capital call, a pricing outage, a spending payout, an equity sell-off or a credit downgrade.' },
        { id: 'prc', label: 'Prices and ratings', sub: 'with timestamps', kind: 'input', note: 'Prices with their age and bond ratings, so freshness and eligibility can be checked.' },
        { id: 'chk', label: 'Rule checks and triage', sub: 'ranked, de-duplicated', kind: 'model', note: 'Plain arithmetic checks of every rule, so each can be tested; findings are ranked critical, high or medium.' },
        { id: 'fix', label: 'Fix proposer', sub: 'trades, cost, TE after', kind: 'model', note: 'Drafts a trade or a committee item for each finding, with its cost and the tracking error after.' },
        { id: 'pre', label: 'Pre-trade re-check', sub: 'no new breaches', kind: 'check', note: 'Blocks any fix that would break another hard rule before it can be approved.' },
        { id: 'dq', label: 'Data-quality gate', sub: 'stale prices', kind: 'check', note: 'Stale prices block automatic trading at every autonomy setting.' },
        { id: 'rte', label: 'Autonomy routing', sub: 'observe, propose, auto', kind: 'check', note: 'Sends each fix to a person, to the committee, or through on its own if small trades may run.' },
        { id: 'apr', label: 'Approval', sub: 'person or committee', kind: 'human', note: 'A person approves or rejects each trade; private-asset items go to the investment committee.' },
        { id: 'trd', label: 'Approved trades', sub: 'simulated', kind: 'output', note: 'The book after the approved fixes. No order is placed.' },
        { id: 'aud', label: 'Audit trail', sub: 'hash-chained', kind: 'output', note: 'Every finding, decision and trade, chained so tampering shows up.' }
      ],
      edges: E('bk>chk', 'evt>chk', 'prc>chk', 'prc>dq', 'chk>fix', 'fix>pre', 'pre>rte', 'dq>rte', 'rte>apr', 'apr>trd', 'apr>aud', 'chk>aud')
    },
    hood: [
      { title: 'What is checked', hint: 'the rulebook', paras: [
        'Each cycle checks every asset class against its range, the cash floor, the share in illiquid assets, tracking error against a 150 bps limit, the share sellable within ten days, coverage of capital commitments, the spending payout, the largest single company across its stocks and bonds, bond eligibility and price freshness.',
        'Drift and tracking error are reported without a trade. Each finding that a trade or an action can address comes with a proposed fix, its trades, its cost and the tracking error after the trade.'
      ] },
      { title: 'How fixes are proposed and routed', hint: 'autonomy levels', paras: [
        'A fix takes the asset class half a point inside its range, so an ordinary move the next day does not breach it again, and trades the cheapest asset class with room. In observe mode nothing is released. In propose mode a person approves each fix. In the third mode, fixes under $25m that are not critical and pass the re-check go through on their own.',
        'Real assets are held in private funds and cannot be bought quickly, so a range breach there becomes a pacing plan for the investment committee.'
      ] },
      { title: 'Audit trail', hint: 'tamper evidence', paras: [
        'Every action goes into a hash-chained log: each line\'s fingerprint is computed from the line and the fingerprint before it, so changing any entry breaks every fingerprint after it. The page has a tamper button to show this.'
      ] },
      { title: 'Limits', list: [
        'The book and the events are made up. Trading costs and liquidity horizons are assumptions.',
        'No order is placed and no model is called.'
      ] }
    ],
    results: [
      { value: '4', label: 'Rule breaches caught on the opening book', detail: 'Emerging markets equity above its range, real assets and cash below their floors, and one company at 3.20% of the portfolio against a 3% limit.' },
      { value: '119 bps', label: 'Tracking error after the first proposed fix', detail: 'Selling 1.10 points of emerging markets equity into cash fixes two breaches at once, at an estimated cost of $15.3k. The limit is 150 bps.' },
      { value: '1', label: 'Finding sent to the investment committee', detail: 'Real assets sit in private funds, so the fix is a pacing plan for the committee to decide.' }
    ]
  },

  'manager-selection-copilot': {
    plain: 'Due diligence on two kinds of manager. For a made-up buyout firm raising its third fund, the application takes the track record apart deal by deal to see how much rests on one exit, and rebuilds the reported returns from the deals. For a hedge fund that calls itself market neutral, it tests the returns for hidden equity exposure, smoothing and skill.',
    nature: `Working application on synthetic data. Managers, companies and peers are made up; every test runs in the browser. ${DOCS_REAL}`,
    baseCase: 'Synthetic data, fixed seed 7, as of 30 Jun 2026.',
    problem: [
      'A manager\'s past returns are the main evidence an investor has, and they are easy to misread. A buyout record can rest on one unusually large exit, a subscription line can lift the reported IRR, and a fund\'s quartile can fall after the next fund has been raised on it.',
      'A hedge fund\'s smooth monthly returns can hide market exposure and make its Sharpe ratio look better than it is.'
    ],
    built: [
      'The track record tab measures concentration and the loss ratio, and splits each deal\'s gain into EBITDA growth, the change in multiple and debt paydown. The net returns tab rebuilds net returns from the deals and stated fees with a whole-fund waterfall, removes the subscription line and checks whether top-quartile funds stay top quartile. The hedge fund tab runs a style regression, unwinds smoothing and tests skill with a block bootstrap.',
      'Under the hood a DDQ, three letters and the hedge fund\'s documents are read with citations, and every claim is checked against the data. Contradictions, such as a DDQ that says there are no realized losses, are flagged and wait for approval before they become inputs to the memo.'
    ],
    pieces: ['Deal-level attribution', 'Value bridge', 'Net return rebuild', 'Quartile persistence', 'Style analysis and unsmoothing', 'Bootstrapped alpha', 'Claim checks against data'],
    tabs: ['Track record', 'Net returns and drift', 'Hedge funds'],
    flow: {
      caption: 'Deals, documents and returns are tested separately; claims that contradict the data become memo inputs only after a person approves them.',
      nodes: [
        { id: 'dl', label: 'Deal data', sub: 'Funds I and II', kind: 'input', note: 'Every deal\'s invested capital, value and operating figures.' },
        { id: 'doc', label: 'DDQ and letters', sub: 'buyout and hedge fund', kind: 'input', note: 'A DDQ and three annual letters from the buyout manager, plus a hedge fund DDQ and notes.' },
        { id: 'hf', label: 'Hedge fund returns', sub: 'monthly', kind: 'input', note: 'Monthly returns of a fund that calls itself market neutral, and style indices.' },
        { id: 'con', label: 'Concentration and bridge', sub: 'top deal, loss ratio', kind: 'model', note: 'How much of the gain comes from the best deals, and what created each deal\'s value.' },
        { id: 'net', label: 'Net return rebuild', sub: 'fees, waterfall, no line', kind: 'model', note: 'Rebuilds net returns from deals and stated terms and moves calls back to investment dates.' },
        { id: 'sty', label: 'Style and unsmoothing', sub: 'MA(2), lagged betas', kind: 'model', note: 'Finds the fund\'s real exposures and its Sharpe ratio once smoothing is unwound.' },
        { id: 'bst', label: 'Skill test', sub: 'block bootstrap', kind: 'model', note: 'Asks how often an alpha t-stat this large appears when true alpha is zero.' },
        { id: 'clm', label: 'Claim checks', sub: 'documents vs data', kind: 'check', note: 'Tests each claim in the documents against the numbers: losses, concentration, TVPI, key persons.' },
        { id: 'apr', label: 'Approval', sub: 'flags to memo', kind: 'human', note: 'A person approves or rejects each flag. Only approved flags become memo inputs.' },
        { id: 'mem', label: 'Diligence memo inputs', kind: 'output', note: 'The approved findings, each with its evidence and source lines.' },
        { id: 'aud', label: 'Audit log', sub: 'hash-chained', kind: 'output', note: 'Every extraction, check and decision, chained so later edits show up.' }
      ],
      edges: E('dl>con', 'dl>net', 'doc>clm', 'hf>sty', 'sty>bst', 'con>clm', 'net>clm', 'sty>clm', 'clm>apr', 'apr>mem', 'apr>aud', 'bst>mem')
    },
    hood: [
      { title: 'Track record', hint: 'concentration and value bridge', paras: [
        'Concentration is the share of total net gains (gains less losses) from the best one and three deals. The loss ratio is the capital in deals below 1.0x. The value bridge splits each deal\'s equity gain into EBITDA growth, the change in multiple and debt paydown.'
      ] },
      { title: 'Net returns and the line', hint: 'rebuild and quartiles', paras: [
        'IRR without the subscription line moves each call back to its investment date. Net returns are rebuilt from the deals and the stated fees, with carry from a whole-fund (European) waterfall. In the base case the letter claims a Fund I net TVPI of 2.10x; rebuilt from the deals and terms it is 1.61x.'
      ] },
      { title: 'Hedge fund tests', hint: 'style, smoothing, skill', paras: [
        'Style analysis is a constrained regression of the fund\'s returns on style indices. Smoothed returns are unwound with an MA(2) model before computing the Sharpe ratio. Because smoothing pushes equity exposure into later months, betas include US large cap returns lagged one and two months, and the beta is the sum of the three coefficients. Skill is tested with a block bootstrap of the alpha t-stat under zero alpha.'
      ] },
      { title: 'Formulas', formulas: [
        'top-N share = sum of N largest gains / total gains',
        'EBITDA growth = (E1 - E0) m0,   multiple = (m1 - m0) E1,   deleveraging = D0 - D1',
        'style: min ||r - Xw||^2,   w >= 0, sum w = 1',
        'R_obs,t = th0 R_t + th1 R_t-1 + th2 R_t-2',
        'beta = b0 + b1 + b2'
      ] },
      { title: 'Assumptions and limits', list: [
        'Fees from the DDQ: 2% of commitments in the investment period, 1.5% of invested after, 20% carry over an 8% preferred return.',
        'Subscription line: about nine months from investment to call.',
        'A bootstrap p-value on one manager is weak evidence. Screening many managers at once turns up false positives.'
      ] }
    ],
    results: [
      { value: '42.5%', label: 'Share of gains from the top deal', detail: 'The top three deals give 64%. Without the best one the gross multiple falls from 2.03x to 1.65x.' },
      { value: '1.61x', label: 'Fund I net TVPI, rebuilt from the deals', detail: 'The manager\'s letter claims 2.1x. The fund was top quartile when Fund II was raised and is third quartile today.' },
      { value: '34%', label: 'Equity exposure of the "market neutral" fund', detail: 'Implied by its returns; its own risk report shows 38%. Its reported Sharpe ratio of 0.50 falls to 0.24 once returns are unsmoothed.' }
    ]
  },

  'private-capital-lab': {
    plain: 'Commitment planning for a made-up $1bn endowment with 20 private funds. The lab nowcasts the funds\' quarter-old valuations, sets next year\'s commitment budget with a pacing model, and runs a Monte Carlo over ten years to show the chances of breaching the policy band or running short of cash.',
    nature: 'Working application on synthetic data. The endowment, funds, GPs and documents are made up; the models run in the browser. The document review is a fixed, deterministic simulation over text files, and no language model is called.',
    baseCase: 'Synthetic data, fixed seed 42, as of 30 Sep 2026.',
    problem: [
      'An endowment that invests in private funds commits money years before it is called and gets it back years later. Commit too little and the private allocation drifts below target. Commit too much and a market fall can push it over its band and leave it short of cash for capital calls.',
      'The valuations it plans with are a quarter old. After a market move, the starting point of the plan is already wrong.'
    ],
    built: [
      'Pacing projects every fund with the Takahashi-Alexander model and picks each year\'s commitment so projected private NAV sits on target at the end of a four-year horizon. A Monte Carlo draws public returns, private returns, calls and distributions together, quarter by quarter, for ten years. The nowcast rolls each fund\'s stale NAV to today using its estimated sensitivity to a public index.',
      'Further tabs cover program performance (IRR, TVPI, DPI, KS-PME and Direct Alpha), a liquidity stress with the option of selling fund stakes, and an evergreen fund facing a wave of redemptions. Under the hood a pipeline reads six GP documents, validates citations, reconciles each capital account and holds a break until a person decides.'
    ],
    pieces: ['Takahashi-Alexander pacing', 'NAV nowcast with shrinkage', 'Monte Carlo of allocation and liquidity', 'Program analytics and PME', 'Liquidity stress', 'Evergreen redemption model', 'Reconciliation gate'],
    tabs: ['Pacing', 'NAV nowcast', 'Program', 'Liquidity'],
    flow: {
      caption: 'Documents and stale marks are reconciled and nowcast before they feed pacing and the Monte Carlo; a break in a capital account waits for a person.',
      nodes: [
        { id: 'doc', label: 'GP documents', sub: '6 statements and notices', kind: 'input', note: 'Four capital account statements in different formats, a quarterly report and a capital call notice.' },
        { id: 'fnd', label: 'Fund marks and flows', sub: '20 funds', kind: 'input', note: 'Each fund\'s commitments, calls, distributions and its last reported NAV.' },
        { id: 'idx', label: 'Public index', kind: 'input', note: 'The public market return since each fund\'s last mark.' },
        { id: 'pol', label: 'Policy', sub: '25% target, 20 to 30% band', kind: 'input', note: 'The private allocation target and band, the spending rate and the liquidity coverage floor.' },
        { id: 'ext', label: 'Extraction', sub: 'classify and read', kind: 'model', note: 'Classifies each document and reads its fields, leaving a field blank rather than guessing.' },
        { id: 'now', label: 'NAV nowcast', sub: 'lagged betas, shrinkage', kind: 'model', note: 'Rolls each stale NAV to today with its estimated sensitivity to the public index.' },
        { id: 'pac', label: 'Pacing model', sub: 'Takahashi-Alexander', kind: 'model', note: 'Sets each year\'s commitments so private NAV reaches target at the end of the horizon.' },
        { id: 'mc', label: 'Monte Carlo', sub: '600 paths, 10 years', kind: 'model', note: 'Draws public and private returns, calls and distributions together, quarter by quarter.' },
        { id: 'cit', label: 'Citation check', sub: 'each value to its line', kind: 'check', note: 'Every value must resolve to a source line that contains it.' },
        { id: 'rec', label: 'Reconciliation', sub: 'roll-forward ties', kind: 'check', note: 'Opening plus calls less distributions plus gains must equal the closing balance.' },
        { id: 'apr', label: 'Approval', sub: 'breaks held', kind: 'human', note: 'A fund with a break stays out of the ledger until a person decides.' },
        { id: 'pln', label: 'Commitment plan', kind: 'output', note: 'Next year\'s budget, the three-vintage plan and the risk of breaching the band.' },
        { id: 'led', label: 'Ledger and audit log', kind: 'output', note: 'Reconciled capital accounts and a hash-chained record of every step.' }
      ],
      edges: E('doc>ext', 'ext>cit', 'cit>rec', 'rec>apr', 'apr>led', 'fnd>now', 'idx>now', 'now>pac', 'pol>pac', 'pac>mc', 'mc>pln')
    },
    hood: [
      { title: 'Pacing and simulation', hint: 'Takahashi-Alexander, Monte Carlo', paras: [
        'Each fund calls a share of its unfunded commitment each year of the investment period, grows its NAV and pays out a rising share of NAV as it ages. The pacing rule picks each year\'s commitment so projected private NAV sits on target at the end of the pacing horizon, four years by default. The projection treats NAV growth as net of fees.',
        'The Monte Carlo draws public returns, private returns, calls and distributions together, quarter by quarter, for ten years.'
      ] },
      { title: 'NAV nowcast', hint: 'stale marks to today', paras: [
        'The nowcast regresses each fund\'s reported NAV returns on a public index at lags of zero to two quarters and shrinks the betas toward a strategy prior, with weight n / (n + 12) on n quarters of data. It then adds the lagged response the last mark has not absorbed and rolls the NAV through the stale quarters with the cash flows since. The band widens with each stale quarter.'
      ] },
      { title: 'Document pipeline', hint: 'plan, extract, reconcile, gate', paras: [
        'The agents plan, classify, extract, validate citations, reconcile, gate and ask for approval. In the base case one statement has a roll-forward break of $0.70m and its ledger update is held; one fee is left blank because its label and value sit on different lines. The pipeline is a deterministic simulation and no model is called.'
      ] },
      { title: 'Formulas', formulas: [
        'C_t = RC x unfunded   (t <= IP)',
        'NAV_t = (NAV_t-1 + C_t)(1 + G)',
        'D_t = max(Y, (t/L)^B) x NAV_t',
        'KS-PME = (sum D I_T/I_t + NAV_T) / sum C I_T/I_t',
        'r_true = (r_obs - rho r_obs,t-1) / (1 - rho)'
      ] },
      { title: 'Assumptions and limits', list: [
        'Rate of contribution 30%, investment period 5 years, fund life 12 years, NAV growth 11% and bow factor 2.5 are assumptions picked to be plausible.',
        'Spending 4.5% of assets a year; private beta to public 0.6; 600 Monte Carlo paths.',
        'The nowcast assumes a fund\'s sensitivity to the index holds steady, which is weakest when marks are most stale.'
      ] }
    ],
    results: [
      { value: '24.2%', label: 'Median private allocation in 3 years', detail: '10th to 90th percentile 18% to 31%, against a 25% target and a 20% to 30% band.' },
      { value: '$63m', label: 'Commitment budget for 2027', detail: '$176m across 2027 to 2029. The chance of breaching the upper band in some quarter over ten years is 65%.' },
      { value: '$262m', label: 'Private NAV nowcast to today', detail: 'Against $280m as reported, with a 90% band of $244m to $281m. The private allocation falls from 28.0% to 26.7%.' }
    ]
  },

  'fund-terms-auditor': {
    plain: 'A check of what a made-up buyout GP charges its investors. The application reads the fund\'s partnership agreement, recomputes every quarter\'s management fee, fee offset and accrued carry, flags the breaks and drafts the letter to the GP. Only breaks a person approves go into the letter.',
    nature: `Working application on synthetic data. The fund, GP and documents are made up; every recomputation runs in the browser. ${DOCS_REAL}`,
    baseCase: 'Synthetic data, fixed seed 11, as of 30 Jun 2026.',
    problem: [
      'Investors in a private fund pay fees and carried interest under terms written in a long legal agreement, and rely on the GP\'s quarterly reports to apply them. A fee on the wrong base, an offset applied at half its rate or carry accrued before investors have their preferred return is a few lines in a report and easy to miss.',
      'Reported returns hide a related issue. A subscription line delays capital calls, which lifts the IRR without changing what investors get back.'
    ],
    built: [
      'Each quarter\'s fee is recomputed from the agreement: 2% of commitments in the investment period, 1.5% of net invested capital after it, less 100% of portfolio fees as offsets. Accrued carry runs through the whole-fund waterfall with an 8% preferred return and a full catch-up, with a toggle to run the same tiers deal by deal. A simulation of exits for the seven unrealised deals gives the range of carry.',
      'I built the tie-outs that confirm what is right (net invested capital in all four quarters, the GP\'s own TVPI) alongside the break detection, so a clean line is shown as clean. Every break cites both the agreement and the report line, and the letter includes only breaks a person approved.'
    ],
    pieces: ['Fee recomputation', 'Offset engine', 'Whole-fund and deal-by-deal waterfalls', 'Carry simulation', 'IRR with and without the line', 'Tie-outs', 'Letter drafting'],
    tabs: ['Management fees', 'Carry and waterfall', 'Returns and the line'],
    flow: {
      caption: 'Terms read from the agreement drive every recomputation; breaks reach the letter to the GP only after a person approves them.',
      nodes: [
        { id: 'lpa', label: 'LPA excerpt', sub: 'fees, offsets, waterfall', kind: 'input', note: 'The partnership agreement\'s fee, offset and distribution terms.' },
        { id: 'rpt', label: 'Quarterly reports', sub: '4 quarters', kind: 'input', note: 'The GP\'s reported fees, offsets, carry and capital accounts.' },
        { id: 'led', label: 'Cash flow ledger', kind: 'input', note: 'Calls, distributions and investment dates, used to rebuild IRR.' },
        { id: 'ext', label: 'Term extraction', sub: '37 fields, cited', kind: 'model', note: 'Ten terms from the agreement and 27 report lines, each with its source line.' },
        { id: 'fee', label: 'Fee engine', sub: 'base, rate, offsets', kind: 'model', note: 'Recomputes each quarter\'s fee and offset from the agreement.' },
        { id: 'wf', label: 'Waterfall', sub: 'European, American toggle', kind: 'model', note: 'Accrued carry if the fund sold everything at NAV, under the agreement\'s tiers.' },
        { id: 'sim', label: 'Carry simulation', sub: '2,000 paths', kind: 'model', note: 'Simulated exits for the seven unrealised deals over four years.' },
        { id: 'irr', label: 'IRR rebuild', sub: 'with and without line', kind: 'model', note: 'Moves each call back to the date of the investment it paid for.' },
        { id: 'tie', label: 'Tie-outs and breaks', sub: '11 tie, 3 break', kind: 'check', note: 'Compares every recomputed amount with the report and confirms the lines that agree.' },
        { id: 'apr', label: 'Approval', sub: 'breaks to letter', kind: 'human', note: 'A person approves or rejects each break.' },
        { id: 'let', label: 'Letter to the GP', kind: 'output', note: 'The approved breaks, each with the agreement clause and the report line.' },
        { id: 'aud', label: 'Audit log', sub: 'hash-chained', kind: 'output', note: 'Every extraction, check and decision, chained so later edits show up.' }
      ],
      edges: E('lpa>ext', 'rpt>ext', 'ext>fee', 'ext>wf', 'wf>sim', 'led>irr', 'fee>tie', 'wf>tie', 'tie>apr', 'apr>let', 'apr>aud', 'irr>let')
    },
    hood: [
      { title: 'Fees and offsets', hint: 'recomputed quarter by quarter', paras: [
        'The fee is 2% of commitments during the investment period and 1.5% of net invested capital after it. Offsets are 100% of the fund\'s transaction and monitoring fees times the LP\'s share, capped at the gross fee. In Q3 2025 the report charged 1.5% of total commitments, the post-period rate on the wrong base, an overcharge of $61,172. In Q1 2026 it offset about half of what was owed.'
      ] },
      { title: 'Carry', hint: 'waterfall and simulation', paras: [
        'Accrued carry is what the GP would get if the fund sold everything at reported NAV, run through the whole-fund waterfall with an 8% preferred return and a full catch-up. The report accrues $1,236,187 of carry while the preferred return is still owed, so the agreement gives $0. The American toggle runs the same tiers deal by deal, which shows the clawback exposure if carry were paid that way.'
      ] },
      { title: 'Formulas', formulas: [
        'fee (in period) = rate_IP x commitments / 4 x share',
        'fee (after) = rate_post x NIC_start / 4 x share',
        'offset = min(fee, offset% x portfolio fees x share)',
        'pref due += (unreturned + pref due) x ((1 + p)^t - 1)',
        'catch-up target = carry x pref paid / (1 - carry)',
        'IRR: sum CF_t / (1 + r)^((t - t0)/365) = 0'
      ] },
      { title: 'Assumptions and limits', list: [
        'Total commitments $1,200m; the LP holds 3.75%; calls lag investments by about six months.',
        'The agreement is a two-page excerpt, so side letters and MFN terms are out of scope.',
        'The reports do not show the line\'s interest cost, so it is left out and TVPI stays the same.',
        'Fees are charged by whole quarter; the excerpt does not say how partial quarters are pro-rated.'
      ] }
    ],
    results: [
      { value: '3', label: 'Fee and carry breaks found', detail: 'A fee on the wrong base, an offset at half its rate, and $1.24m of carry accrued while investors are still owed their preferred return. 11 other checks tie.' },
      { value: '$108,282', label: 'Net fees overcharged, last four quarters', detail: 'Across the two quarters with a break.' },
      { value: '+0.5 pp', label: 'IRR added by the subscription line', detail: 'Restated net IRR is 4.1% with the line and 3.6% without it. TVPI stays at 1.14x either way.' }
    ]
  },

  'co-invest-underwriter': {
    plain: 'An underwrite of a made-up co-investment in a clinical lab services buyout, offered alongside a fund the endowment already holds. The application models the deal under the GP\'s case, a house case and a downside, splits where the value comes from, and shows what a co-investment check does to the program\'s net return.',
    nature: `Working application on synthetic data. The company, GP and CIM are made up; the LBO model and checks run in the browser. ${DOCS_REAL}`,
    baseCase: 'Synthetic data, fixed seed 5, CIM dated May 2026.',
    problem: [
      'A co-investment lets an investor put money into one deal next to its GP without paying a fee or carry on it, usually with a short window to answer. The GP\'s materials present the GP\'s own case.',
      'The investor has to decide how much of that case to believe, including the add-backs that raise EBITDA and make the price and the leverage look lower.'
    ],
    built: [
      'The LBO runs year by year: revenue grows, the margin moves to its exit level, and free cash flow after interest, tax and capex pays down debt. The price is fixed at $840m, and each case decides how much of the add-backs to believe. The value bridge splits the equity gain into EBITDA growth, AI initiatives (at the odds given to them), the change in multiple, debt paydown and costs.',
      'A blend tab compares the fund after its fee and carry with a co-investment that pays neither, at a chosen check size. Under the hood the CIM is read with citations and its projections are tested against the company\'s own history; each flag waits for approval before it enters the memo.'
    ],
    pieces: ['Three-case LBO model', 'Value creation bridge', 'Add-back adjustment', 'Fund and co-invest blend', 'CIM checks against history'],
    tabs: ['Cases', 'Value bridge', 'Fund vs co-invest', 'Triage'],
    flow: {
      caption: 'The CIM is read and tested against history; three cases run through one LBO model, and flags become memo inputs only after approval.',
      nodes: [
        { id: 'cim', label: 'CIM excerpt', sub: 'history, plan, terms', kind: 'input', note: 'Five years of history, management projections, deal terms and the AI initiatives, all made up.' },
        { id: 'cas', label: 'Case assumptions', sub: 'GP, house, downside', kind: 'input', note: 'Growth, margin, exit multiple and add-backs accepted for each case.' },
        { id: 'trm', label: 'Fund terms', sub: '1.5% fee, 20% carry', kind: 'input', note: 'The fund\'s terms and the endowment\'s $40m commitment.' },
        { id: 'ext', label: 'Extraction', sub: '21 fields, cited', kind: 'model', note: 'History, projections, terms and initiatives read with citations.' },
        { id: 'lbo', label: 'LBO model', sub: 'year by year, cash sweep', kind: 'model', note: 'Projects EBITDA, cash flow and debt, and values the exit for each case.' },
        { id: 'brg', label: 'Value bridge', sub: 'growth, AI, multiple, debt', kind: 'model', note: 'Splits the equity gain into its sources; the pieces add up to the total.' },
        { id: 'bln', label: 'Blend', sub: 'fund plus co-invest', kind: 'model', note: 'Net IRR of the fund alone and with the co-investment at the chosen check.' },
        { id: 'chk', label: 'CIM checks', sub: 'growth, margin, add-backs', kind: 'check', note: 'Tests projected growth and margin against history, and leverage and price without add-backs.' },
        { id: 'apr', label: 'Approval', sub: 'flags to memo', kind: 'human', note: 'A person approves or rejects each flag.' },
        { id: 'mem', label: 'Memo inputs', sub: 'check size', kind: 'output', note: 'The cases, the bridge, the blend and the approved flags.' },
        { id: 'aud', label: 'Audit log', sub: 'hash-chained', kind: 'output', note: 'Every extraction, check and decision, chained so later edits show up.' }
      ],
      edges: E('cim>ext', 'ext>lbo', 'cas>lbo', 'lbo>brg', 'lbo>bln', 'trm>bln', 'ext>chk', 'chk>apr', 'apr>mem', 'apr>aud', 'brg>mem', 'bln>mem')
    },
    hood: [
      { title: 'The LBO model', hint: 'cases and exit', paras: [
        'Exit equity is the exit multiple times final EBITDA, less net debt. The house case grows revenue at 7% a year, close to the 6.7% history, accepts half the add-backs and exits about one turn below the 12.1x headline. The GP case uses the CIM\'s 12% growth and 27% exit margin and holds the entry multiple.',
        'AI initiatives enter at the CIM\'s cost and run-rate uplift, times the odds given to them. The CIM\'s 2030 margin already includes them, so the GP case sets its organic margin net of the plan.'
      ] },
      { title: 'CIM checks', hint: 'what the flags found', paras: [
        'Management projects 12.0% revenue growth a year against 6.7% in the last four years. The margin rises from 22.2% to 27.0%, six times the historical pace, and the AI initiatives explain less than half of it. Without the $8.2m of add-backs, leverage is 6.2x and the price 13.7x.'
      ] },
      { title: 'Formulas', formulas: [
        'FCF = EBITDA - capex - nwc x dRev - interest - tax - cost',
        'debt_t = debt_t-1 - sweep x FCF',
        'equity_H = m_H x EBITDA_H - net debt_H',
        'MOIC = equity_H / equity_0;   IRR = MOIC^(1/H) - 1',
        'uplift_t = p x run-rate x ramp(t)'
      ] },
      { title: 'Assumptions and limits', list: [
        'Hold 5 years; interest 8.5%; cash sweep 75% of free cash flow; tax 25%; transaction costs 2% of EV.',
        'One debt tranche, a fixed rate and a single exit; IRR is MOIC over whole years with no interim distributions.',
        'A real underwrite would rebuild the plan from customer and site data.'
      ] }
    ],
    results: [
      { value: '1.84x', label: 'Gross MOIC, house case', detail: '13.0% IRR, against 3.44x and 28.0% in the GP\'s case and 0.76x in the downside.' },
      { value: '5.8x', label: 'Entry leverage, house view', detail: 'The CIM shows 5.5x on adjusted EBITDA. The price is 12.9x EBITDA on the house view, against the CIM\'s 12.1x.' },
      { value: '12.1%', label: 'Net IRR with a $15m co-investment', detail: 'Alongside the $40m fund commitment, 0.4 points above the fund alone.' }
    ]
  },

  'secondaries-desk': {
    plain: 'Pricing six made-up LP fund interests offered for sale on valuations that are a quarter old, and a vote on a GP-led continuation vehicle for a fund already held. The application projects each fund\'s cash flows, rolls the stale NAVs forward, prices each interest at a target return and compares rolling into the continuation vehicle with selling.',
    nature: `Working application on synthetic data. The funds, GP and documents are made up; the projections and pricing run in the browser. ${DOCS_REAL}`,
    baseCase: 'Synthetic data, fixed seed 21. NAVs at 31 Mar 2026, priced at 30 Jun 2026.',
    problem: [
      'Investors in private funds sometimes sell their stakes before the funds end. A buyer has to price them from NAVs set months ago and from cash flows that have not happened yet.',
      'In a GP-led continuation vehicle, existing investors choose to sell or to roll into a new vehicle, often on a short timetable and at a price the GP helped set.'
    ],
    built: [
      'Each fund interest is projected quarter by quarter with Takahashi-Alexander rules for its strategy. Stale NAVs move from 31 March to 30 June with the strategy\'s beta to public equity, plus calls and less distributions since. The price is the present value of the projected cash flows at a target IRR that rises with the strategy\'s risk, and a simulation gives the range of outcomes at the bid.',
      'The continuation vehicle tab compares rolling, after the vehicle\'s fee and tiered carry, with selling and reinvesting at 10%, and finds the break-even multiple. Under the hood the election notice, fairness opinion and LPA amendment are read with citations into a conflicts checklist; each item waits for approval before it enters the memo.'
    ],
    pieces: ['Cash flow projection by strategy', 'NAV roll-forward', 'Pricing at target IRR', 'Outcome simulation', 'Roll or sell analysis', 'Conflicts checklist'],
    tabs: ['LP stake pricing', 'Continuation vehicle'],
    flow: {
      caption: 'Stale NAVs are rolled forward and projected into a price; the continuation vehicle\'s documents feed a conflicts checklist that a person signs off.',
      nodes: [
        { id: 'fi', label: 'Fund interests', sub: '6 funds, NAV at 31 Mar', kind: 'input', note: 'NAV, unfunded commitment, strategy and vintage of each interest.' },
        { id: 'pub', label: 'Public market return', sub: '31 Mar to 30 Jun', kind: 'input', note: 'An assumed -4% public equity return for the quarter.' },
        { id: 'cv', label: 'CV documents', sub: 'notice, opinion, LPA', kind: 'input', note: 'An election notice, a fairness opinion summary and an LPA amendment, all made up.' },
        { id: 'prj', label: 'Cash flow projection', sub: 'Takahashi-Alexander', kind: 'model', note: 'Calls, NAV growth and distributions by strategy, quarter by quarter.' },
        { id: 'rol', label: 'NAV roll-forward', sub: 'beta to public equity', kind: 'model', note: 'Moves each stale NAV to 30 June with its strategy\'s beta and the cash flows since.' },
        { id: 'prc', label: 'Pricing', sub: 'PV at target IRR', kind: 'model', note: 'The cash paid that earns the target return if the projection holds.' },
        { id: 'sim', label: 'Outcome range', sub: '1,000 paths', kind: 'model', note: 'Draws a growth shock for each fund and reprojects the cash flows.' },
        { id: 'rvs', label: 'Roll or sell', sub: 'fees, carry, break-even', kind: 'model', note: 'Compares rolling into the vehicle with selling and reinvesting at 10%.' },
        { id: 'chk', label: 'Conflicts checklist', sub: 'price, carry, timeline', kind: 'check', note: 'Tests price discovery, the carry reset, the election window and the status quo option.' },
        { id: 'apr', label: 'Approval', sub: 'items to memo', kind: 'human', note: 'A person approves or rejects each checklist item.' },
        { id: 'bid', label: 'Bid and memo inputs', kind: 'output', note: 'The bid by fund, the roll or sell answer and the approved items.' },
        { id: 'aud', label: 'Audit log', sub: 'hash-chained', kind: 'output', note: 'Every extraction, check and decision, chained so later edits show up.' }
      ],
      edges: E('fi>prj', 'fi>rol', 'pub>rol', 'rol>prc', 'prj>prc', 'prc>sim', 'cv>rvs', 'cv>chk', 'chk>apr', 'apr>bid', 'apr>aud', 'sim>bid', 'rvs>bid')
    },
    hood: [
      { title: 'Pricing', hint: 'projection, roll-forward, target IRR', paras: [
        'Unfunded commitment keeps being called after the investment period at a lower rate, for follow-ons and fees. The cash paid for each interest is the present value of its projected cash flows at its target IRR: 15% for buyout, with venture 6 points above, growth 2 points above, and credit and infrastructure 3 points below.',
        'The headline price is quoted on the 31 March reference NAV. Distributions the seller received after that date are added back and calls the seller paid are taken off, which is how the cash at closing is adjusted in practice.'
      ] },
      { title: 'Continuation vehicle', hint: 'roll or sell, conflicts', paras: [
        'Roll versus sell compares rolling into the vehicle, after its fee and tiered carry, with selling and reinvesting at 10% a year. The break-even is the gross multiple at which the two match. The checklist flags that 2 of 9 contacted buyers bid with the adviser on both sides, that the GP takes $18.4m of carry at the transaction price and restarts carry from it, that investors get 15 business days to elect against the 20 the LPA requires, and that silence counts as a sale.'
      ] },
      { title: 'Formulas', formulas: [
        'call_q = (1 - (1 - rc)^(1/4)) x unfunded',
        'NAV_q = (NAV + call)(1 + g)^(1/4)',
        'cash at closing = sum (D_t - C_t) / (1 + r)^t',
        'NAV_today = NAV_ref (1 + beta x R_pub) + calls - dists',
        'roll = m - fee x hold - carry,   sell = (1 + opp)^hold'
      ] },
      { title: 'Assumptions and limits', list: [
        'Public equity return for the quarter -4%; continuation vehicle gross multiple 2.3x in the GP case, 1.7x house case, 1.2x downside.',
        'The vehicle is treated as one exit after the hold. Extensions show up as longer holds at the same multiple.',
        'The public market return for the quarter is an assumption.'
      ] }
    ],
    results: [
      { value: '88.8%', label: 'Bid as a share of 31 March NAV', detail: '$151.8m for $171.0m of NAV. The buyer\'s IRR at the bid runs from 12.9% to 18.3% between the 10th and 90th percentiles.' },
      { value: '-4.8%', label: 'NAV rolled to 30 June against reported', detail: 'The six interests are worth $162.8m today on the roll-forward, and the buyer takes on $29.0m of unfunded commitments.' },
      { value: '$1.32m', label: 'Rolling minus selling, house case', detail: 'Rolling at a 1.70x house case returns 1.58x net, 12.1% a year against 10% from selling. The break-even is 1.57x gross.' }
    ]
  }
};

export const caseFor = (slug: string): CaseStudy | undefined => CASES[slug];
