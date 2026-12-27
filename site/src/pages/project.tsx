import { mount, rootSlug } from '@/lib/mount';
import { ProjectPage } from '@/components/work/ProjectPage';
import { engBySlug } from '@/data/engineering';

const p = engBySlug(rootSlug());
if (p) mount(<ProjectPage p={p} />); else location.replace('/lab/');
