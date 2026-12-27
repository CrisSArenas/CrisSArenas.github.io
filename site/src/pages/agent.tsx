import { mount, rootSlug } from '@/lib/mount';
import { loadAgent } from '@/agents/registry';
import { AgentPage } from '@/components/agents/AgentPage';

loadAgent(rootSlug()).then(a => mount(<AgentPage {...a} />), () => location.replace('/ai/'));
