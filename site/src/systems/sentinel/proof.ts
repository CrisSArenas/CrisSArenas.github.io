import { CASES, SECRETS, TRICKS, computer, metadata, scan, type Case, type Trick } from './sim.ts';

export function prove(): [string, string][] {
  const sets = TRICKS.reduce<Trick[][]>((a, t) => a.concat(a.map(s => [...s, t.id])), [[]]), bad = CASES.map(c => c.id).filter((c): c is Exclude<Case, 'clean'> => c !== 'clean');
  let found = 0, total = 0, alarms = 0, leaks = 0, low = 100;
  for (const c of bad) for (const t of sets) { total++; const r = scan(computer(c, t)), hit = r.find(i => i.program.id === 'bad'); if (hit) { found++; low = Math.min(low, hit.score); if (SECRETS.some(s => JSON.stringify(metadata(hit)).includes(s))) leaks++; } alarms += r.filter(i => i.program.id !== 'bad').length; }
  alarms += scan(computer('clean')).length;
  return [
    ['Every threat on this page, with every combination of tricks', `${found} of ${total} found`], ['False alarms about ordinary programs', alarms ? String(alarms) : 'None'],
    ['The best-hidden version', `Still found, with ${low} of 100 points`], ['Passwords, keys and names that reached the AI', leaks ? String(leaks) : 'None']
  ];
}
