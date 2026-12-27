/* What every project page needs. Each project keeps its own text next to its code, in src/systems/<slug>/text.ts. */
export interface Safeguard { risk: string; prevents: string; tested: string }
export interface EngProject {
  slug: string; url: string; group: 'AI security' | 'Robotics' | 'Embedded' | 'Edge AI'; title: string;
  /* a project that exists outside this site */ real?: boolean;
  /* one sentence for cards and search engines */ summary: string;
  /* the line under the title: what a visitor sees and can do here */ line: string;
  /* one short result for cards */ result: { value: string; label: string };
  tags: string[]; back: { href: string; label: string }; poster?: string;
  plain: string; facts: [string, string][];
  why: string[]; steps: { title: string; text: string }[];
  safeguards: Safeguard[]; limits: string[];
  /* a guided 3D lesson, when there is one */ lesson?: { href: string; label: string; title: string; line: string };
}
