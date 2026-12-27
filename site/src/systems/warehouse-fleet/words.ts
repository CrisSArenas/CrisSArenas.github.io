/* What just happened, in plain words. */
import type { FleetEvent } from './sim.ts';

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
export const count = (n: number) => WORDS[n] ?? String(n);
const Up = (s: string) => s[0]!.toUpperCase() + s.slice(1), robots = (n: number) => `${count(n)} robot${n === 1 ? '' : 's'}`, name = (id: number) => `robot ${id + 1}`;
const changed = (n: number) => n ? ` ${Up(robots(n))} changed ${n === 1 ? 'its' : 'their'} route.` : '';

export function tell(e: FleetEvent): string {
  switch (e.type) {
    case 'broken': return `${Up(name(e.robot))} stopped.${changed(e.changed) || ' No other robot was about to pass.'}${e.order < 0 ? '' : e.waits ? ' Its order has to wait: no other shelf holds the same goods.' : ' Its order goes to another robot.'}`;
    case 'handover': return `${Up(name(e.robot))} took over the order from ${name(e.from)} and fetches another shelf.`;
    case 'repaired': return `${Up(name(e.robot))} works again.`;
    case 'lost': return `${Up(name(e.robot))} lost its connection and stopped by itself.${changed(e.changed)}`;
    case 'back': return `${Up(name(e.robot))} is connected again.`;
    case 'closing': return `Aisle ${e.aisle + 1} is being cleared.${e.inside ? ` ${Up(robots(e.inside))} inside ${e.inside === 1 ? 'drives' : 'drive'} out.` : ''}${changed(e.changed)}`;
    case 'closed': return `Aisle ${e.aisle + 1} is empty, so the person walks in. No robot enters.`;
    case 'opening': return `The person is leaving aisle ${e.aisle + 1}. It stays closed until they are out.`;
    case 'open': return `Aisle ${e.aisle + 1} is open again.`;
    case 'fleet': return e.robots > e.before ? `${Up(robots(e.robots - e.before))} joined. ${e.robots} are in service.` : `${Up(robots(e.before - e.robots))} will finish and go to the charger. ${e.robots} stay in service.`;
  }
}
