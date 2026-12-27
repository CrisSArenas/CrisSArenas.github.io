/* Development only: /dev.html?slug=<slug> shows one project page straight from its folder, before it is registered anywhere. ?agent=<slug> does the same for an agent. */
import { mount } from '@/lib/mount';
import { ProjectPage } from '@/components/work/ProjectPage';
import type { EngProject } from '@/data/engineering';
import { loadAgent } from '@/agents/registry';
import { AgentPage } from '@/components/agents/AgentPage';

const q = new URLSearchParams(location.search), slug = q.get('slug') ?? 'robotic-arm', agent = q.get('agent'), texts = import.meta.glob<{ text: EngProject }>('../systems/*/text.ts');
if (agent) loadAgent(agent).then(a => mount(<AgentPage {...a} />));
else texts[`../systems/${slug}/text.ts`]!().then(m => mount(<ProjectPage p={m.text} />));
