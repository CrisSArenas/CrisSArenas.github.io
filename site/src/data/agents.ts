/* The agents, in the order they are shown. Each one keeps its world, tools, limits and recorded run in src/agents/<slug>/. */
export interface AgentInfo { slug: string; title: string; does: string; never: string; group: 'investing' | 'hardware' }
export const AGENTS: AgentInfo[] = [
  { slug: 'portfolio-management', group: 'investing', title: 'Portfolio management', does: 'Checks the portfolio every day and proposes trades, with their cost and risk.', never: 'Place a trade' },
  { slug: 'manager-research', group: 'investing', title: 'Manager research', does: 'Separates skill from luck, spots style drift and prepares the meeting.', never: 'Contact a manager' },
  { slug: 'risk-management', group: 'investing', title: 'Risk management', does: 'Finds hidden concentration, runs stress tests and proposes hedges.', never: 'Change a limit' },
  { slug: 'chip-design', group: 'hardware', title: 'Chip design', does: 'Writes a small circuit, tests it, reads the failures and fixes it.', never: 'Change the tests' },
  { slug: 'firmware-debugging', group: 'hardware', title: 'Firmware debugging', does: 'Finds why a board misbehaves, and proves the fix.', never: 'Flash a device' },
  { slug: 'robot-operations', group: 'hardware', title: 'Robot operations', does: 'Plans the day for a fleet, inside its safety rules.', never: 'Enter a closed aisle' },
  { slug: 'launch-operations', group: 'hardware', title: 'Launch operations', does: 'Weighs go or no-go. A person decides.', never: 'Start the engines' }
];
export const agentUrl = (slug: string) => `/ai/agents/${slug}/`;
