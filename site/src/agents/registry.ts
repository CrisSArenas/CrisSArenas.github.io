import { lazy, type ComponentType } from 'react';
import type { AgentSpec, Run } from './core';
import type { AgentText } from './types';

/* Everything about an agent lives in its own folder and is loaded only on its own page. */
const specs = import.meta.glob<{ spec: AgentSpec<any, any> }>('./*/spec.ts'), texts = import.meta.glob<{ text: AgentText }>('./*/text.ts'), runs = import.meta.glob<{ default: Run }>('./*/run.json');
/* some agents show their run in their own way, instead of the ordinary list of steps */
const stages = import.meta.glob<{ default: ComponentType<{ run: Run; onEnd: () => void }> }>('./*/Stage.tsx');
export const STAGES = Object.fromEntries(Object.entries(stages).map(([p, load]) => [p.split('/')[1]!, lazy(load)]));
const plays = import.meta.glob<{ default: ComponentType }>('./*/Play.tsx');
export const PLAYS = Object.fromEntries(Object.entries(plays).map(([p, load]) => [p.split('/')[1]!, lazy(load)]));
export async function loadAgent(slug: string) {
  const [s, t, r] = await Promise.all([specs[`./${slug}/spec.ts`]!(), texts[`./${slug}/text.ts`]!(), runs[`./${slug}/run.json`]?.()]);
  return { spec: s.spec, text: t.text, run: r?.default ?? null };
}
