import type { Run } from './core.ts';

/* The words of an agent's page, and how its report is laid out. Kept next to its code, in src/agents/<slug>/text.ts. */
export interface AgentText<R = any> {
  slug: string; title: string;
  /* one line under the title */ line: string;
  /* one paragraph on how it works, then three or four steps */ plain: string; steps: { title: string; text: string }[];
  /* the finished report as a visitor reads it */ present: (r: R) => { headline: string; summary: string; points: [string, string][]; list?: { title: string; items: string[] } };
  /* what is left for a person */ decision: { waiting: string; yes: string; no: string; afterYes: string; afterNo: string };
  /* what it can never do, in plain words */ never: string[];
  limits: string[];
  /* the short interactive part, when the agent has one */ play?: { title: string; intro: string };
}
export type { Run };
