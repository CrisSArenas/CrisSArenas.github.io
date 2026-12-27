/* Independent engineering projects with their own page (src/pages/project.tsx). Nothing here is presented as
   professional work. The order is the order in which the pages lead to each other. */
import type { EngProject } from '../systems/types.ts';
import { text as sentinel } from '../systems/sentinel/text.ts';
import { text as roboticArm } from '../systems/robotic-arm/text.ts';
import { text as rocket } from '../systems/rocket-landing/text.ts';
import { text as fourLegged } from '../systems/four-legged-robot/text.ts';
import { text as drone } from '../systems/inspection-drone/text.ts';
import { text as warehouse } from '../systems/warehouse-fleet/text.ts';
import { text as flightController } from '../systems/flight-controller/text.ts';
import { text as faultDetector } from '../systems/machine-fault-detector/text.ts';
import { text as edgeAi } from '../systems/edge-ai-benchmark/text.ts';

export type { EngProject, Safeguard } from '../systems/types.ts';
export const ENGINEERING: EngProject[] = [sentinel, roboticArm, rocket, warehouse, fourLegged, drone, flightController, faultDetector, edgeAi];
export const engBySlug = (s: string) => ENGINEERING.find(p => p.slug === s);
