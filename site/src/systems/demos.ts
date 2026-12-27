import { lazy, type ComponentType } from 'react';

/* the live demonstration of each project, loaded only on its own page: src/systems/<slug>/Demo.tsx */
const files = import.meta.glob<{ default: ComponentType }>('./*/Demo.tsx');
export const DEMOS = Object.fromEntries(Object.entries(files).map(([path, load]) => [path.split('/')[1]!, lazy(load)]));
