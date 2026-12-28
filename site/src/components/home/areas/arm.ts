/* What the arm on the home page is asked to do. Every task comes from the arm's own list of instructions, with the same checks. */
import { ARM, LIMITS } from '@/systems/robotic-arm/sim.ts';

const turn = (i: number) => `${Math.round(LIMITS[i]![1] * 180 / Math.PI)}° each way`;
export interface Joint { id: string; name: string; text: string; fact: [string, string] }
export const JOINTS: Joint[] = [
  { id: 'base', name: 'Base', text: 'Turns the whole arm to the left and right, so that it can reach around the table.', fact: ['Turns up to', turn(0)] },
  { id: 'shoulder', name: 'Shoulder', text: 'Raises and lowers everything in front of it. No other joint carries as much weight.', fact: ['Turns up to', turn(1)] },
  { id: 'elbow', name: 'Elbow', text: 'Folds and stretches the arm, to work close to the base or far away from it.', fact: ['Turns up to', turn(2)] },
  { id: 'wrist', name: 'Wrist', text: 'Keeps the gripper pointing straight down, wherever the rest of the arm goes.', fact: ['Turns up to', turn(3)] },
  { id: 'gripper', name: 'Gripper', text: 'Closes around an object and lets it go. It only starts once the whole path has been checked.', fact: ['Carries up to', `${ARM.payload} kg`] }
];
/* the two buttons go through these, in this order and around again. The full list is one tap away. */
export const TASKS = ['move-red-right', 'stack-teal-gold', 'wave', 'tower', 'swap-red-gold', 'line'];
export const UNSAFE = ['zone', 'heavy', 'far'];
