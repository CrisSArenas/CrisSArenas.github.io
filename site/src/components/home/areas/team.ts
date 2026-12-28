/* Five agents solve a job together. The jobs, their numbers and their answers are those of the agents with a page of their own (compared in areas.test.ts). */
export type Who = 'reader' | 'analyst' | 'lead' | 'tester' | 'checker';
export interface Agent { id: Who; name: string; busy: string; text: string }
export const TEAM: Agent[] = [
  { id: 'reader', name: 'Reader', busy: 'Reading', text: 'Finds the facts in letters, lists and reports, and passes on what matters for this job.' },
  { id: 'analyst', name: 'Analyst', busy: 'Calculating', text: 'Turns the facts into numbers, and proposes a solution.' },
  { id: 'lead', name: 'Lead', busy: 'Planning', text: 'Breaks the job into parts, gives each one to the right agent, and keeps track of what is done.' },
  { id: 'tester', name: 'Tester', busy: 'Testing', text: 'Tries out the result before anybody relies on it.' },
  { id: 'checker', name: 'Checker', busy: 'Checking', text: 'Looks for mistakes in the work of the others. It can send work back, but it cannot change it.' }
];
/* split: hand out the parts. add: put a part of the answer in the middle. reject: send parts back to their agents. accept: everything is right */
export interface Step { who: Who; does: 'split' | 'add' | 'reject' | 'accept'; back?: Who[]; title: string; text: string }
export interface Job { id: string; ask: string; page: string; steps: Step[]; answer: { title: string; text: string; facts: [string, string][] } }
export const JOBS: Job[] = [
  {
    id: 'manager', ask: 'Should we keep this fund manager?', page: 'manager-research',
    steps: [
      { who: 'lead', does: 'split', title: 'The lead splits the job into three', text: 'What does the manager say? What do the numbers say? And could it all be luck?' },
      { who: 'reader', does: 'add', title: 'The reader goes through the letters', text: 'The head of research left in June 2023. The manager writes that nothing has changed.' },
      { who: 'analyst', does: 'add', title: 'The analyst measures the skill', text: 'Without the help of the market, the manager earned 4.4% a year. That looks like real skill.' },
      { who: 'tester', does: 'add', title: 'The tester looks for luck', text: 'Of 1,000 managers without any skill, only 10 would look this good by chance.' },
      { who: 'checker', does: 'reject', back: ['analyst'], title: 'The checker finds a mistake', text: 'One number for all the years hides what happened after June 2023. The analyst has to measure both periods.' },
      { who: 'analyst', does: 'add', title: 'The analyst measures again', text: 'Until June 2023 the skill was 6.1% a year. Since then it is 0%, and the return comes from growth stocks.' },
      { who: 'checker', does: 'accept', title: 'The checker accepts the work', text: 'Now it fits together: the skill stopped when the head of research left.' }
    ],
    answer: { title: 'Keep the manager, but watch closely', text: 'The skill was real, but it has not shown up since the head of research left. The next question is who makes those decisions now.', facts: [['Skill until June 2023', '6.1% a year'], ['Since then', '0%']] }
  },
  {
    id: 'crisis', ask: 'Is this portfolio ready for a crisis?', page: 'risk-management',
    steps: [
      { who: 'lead', does: 'split', title: 'The lead splits the job into three', text: 'What does the portfolio own? What does its risk depend on? And what does a crisis do to it?' },
      { who: 'reader', does: 'add', title: 'The reader lists what it owns', text: 'Twelve holdings: stocks, bonds, real estate and private funds. On paper, that looks well spread.' },
      { who: 'analyst', does: 'add', title: 'The analyst finds a hidden risk', text: 'Spending on AI drives 51% of the risk. As protection, it suggests selling $100 million of broad stock futures.' },
      { who: 'tester', does: 'add', title: 'The tester runs a crisis', text: 'If spending on AI stops, the portfolio loses 10.6%. With this protection it still loses 9.3%, and the limit is 8%.' },
      { who: 'checker', does: 'reject', back: ['analyst', 'tester'], title: 'The checker sends it back', text: 'The protection covers the whole stock market, but the risk sits in one part of it. This needs a better idea.' },
      { who: 'analyst', does: 'add', title: 'The analyst tries another way', text: 'Selling $100 million of technology futures protects the right part. It costs $0.4 million a year.' },
      { who: 'tester', does: 'add', title: 'The tester runs the crisis again', text: 'Now the worst loss is 7.4%. That is inside the limit.' },
      { who: 'checker', does: 'accept', title: 'The checker accepts the work', text: 'Every limit holds, in every crisis that was tested.' }
    ],
    answer: { title: 'Not yet, but one change gets it there', text: 'Half of the risk depends on spending on AI. Selling $100 million of technology futures brings the portfolio back inside every limit.', facts: [['Worst loss today', '10.6%'], ['With the change', '7.4%'], ['Limit', '8%']] }
  },
  {
    id: 'robots', ask: 'How many robots does the warehouse need today?', page: 'robot-operations',
    steps: [
      { who: 'lead', does: 'split', title: 'The lead splits the job into three', text: 'What has to go out today? How many robots should drive? And does everything leave on time?' },
      { who: 'reader', does: 'add', title: 'The reader collects the orders', text: 'Three trucks take 1,920 orders, and the last one leaves at 07:30. One aisle has to close for a repair.' },
      { who: 'analyst', does: 'add', title: 'The analyst makes a first plan', text: 'It sends 45 robots, because more robots should be faster.' },
      { who: 'tester', does: 'add', title: 'The tester simulates the morning', text: 'The first truck would be 8 minutes late. The robots spend 53% of their time waiting for each other.' },
      { who: 'checker', does: 'reject', back: ['analyst', 'tester'], title: 'The checker sends it back', text: 'The aisles are narrow, so too many robots block each other. The analyst should try fewer.' },
      { who: 'analyst', does: 'add', title: 'The analyst plans again', text: '26 robots, and 9 of them charge at 06:10. The repair starts at 06:30, when the first truck is loaded.' },
      { who: 'tester', does: 'add', title: 'The tester simulates it again', text: 'Every truck leaves on time, with at least 3.5 minutes to spare.' },
      { who: 'checker', does: 'accept', title: 'The checker accepts the work', text: 'All orders are packed, the aisle is empty during the repair, and no robot runs out of power.' }
    ],
    answer: { title: '26 robots, not 45', text: 'With fewer robots the aisles stay free, and every truck leaves on time.', facts: [['Time to spare', '3.5 minutes'], ['Time spent waiting', '24% instead of 53%']] }
  }
];
