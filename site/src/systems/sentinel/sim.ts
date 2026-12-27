/* A fictional Windows computer and the rules that examine it. Written for this page: it shows how the detection thinks,
   on invented programs. Rules decide, always the same way. The AI only explains, and only sees what `metadata` lets through. */

export interface Program {
  id: string; name: string; folder: string; signer: string | null; known: boolean;
  /* has a window, or an icon the person can see */ visible: boolean;
  starts: null | 'startup folder' | 'registry' | 'scheduled task' | 'hidden scheduled task' | 'service';
  talks: null | { to: string; every: number | null; sentMb: number };
  uses: ('microphone' | 'camera' | 'keyboard' | 'screen' | 'location')[]; command: string; daysOld: number; hash?: 'bad';
}
export interface Finding { rule: string; points: number; why: string }
export interface Incident { program: Program; score: number; level: 'high' | 'medium' | 'low'; findings: Finding[]; kind: string }
export type Case = 'thief' | 'stalker' | 'remote' | 'clean';
export type Trick = 'rename' | 'sign' | 'quiet' | 'slow';

const sys = 'C:\\Windows\\System32', prog = 'C:\\Program Files';
const app = (id: string, name: string, folder: string, signer: string | null, o: Partial<Program> = {}): Program => ({ id, name, folder, signer, known: true, visible: true, starts: null, talks: null, uses: [], command: '', daysOld: 400, ...o });
const NORMAL: Program[] = [
  app('explorer', 'explorer.exe', 'C:\\Windows', 'Microsoft Windows'),
  app('svchost', 'svchost.exe', sys, 'Microsoft Windows', { visible: false, starts: 'service', talks: { to: 'windows update', every: null, sentMb: 1 } }),
  app('lsass', 'lsass.exe', sys, 'Microsoft Windows', { visible: false, starts: 'service' }),
  app('browser', 'browser.exe', `${prog}\\Browser`, 'Browser Company', { talks: { to: '41 websites', every: null, sentMb: 12 }, uses: [] }),
  app('meet', 'meetings.exe', `${prog}\\Meetings`, 'Meetings Inc', { talks: { to: 'meetings service', every: null, sentMb: 240 }, uses: ['microphone', 'camera'] }),
  app('mail', 'mail.exe', `${prog}\\Mail`, 'Mail Company', { starts: 'startup folder', talks: { to: 'mail service', every: 300, sentMb: 3 } }),
  app('music', 'music.exe', 'C:\\Users\\Maria\\AppData\\Local\\Music', 'Music Company', { starts: 'registry', talks: { to: 'music service', every: null, sentMb: 1 } }),
  app('backup', 'backup.exe', `${prog}\\Backup`, 'Backup Company', { visible: false, starts: 'scheduled task', talks: { to: 'backup service', every: 86400, sentMb: 810 } }),
  app('notes', 'notes.exe', `${prog}\\Notes`, null, { known: false, daysOld: 210 })
];
const BAD: Record<Exclude<Case, 'clean'>, Program> = {
  thief: app('bad', 'svch0st.exe', 'C:\\Users\\Maria\\AppData\\Local\\Temp', null, { known: false, visible: false, starts: 'hidden scheduled task', talks: { to: '203.0.113.47', every: 60, sentMb: 38 }, uses: ['keyboard'], command: 'svch0st.exe --upload https://203.0.113.47/in --key=9f3c71aa4e --user=Maria', daysOld: 3 }),
  stalker: app('bad', 'SystemHelper.exe', 'C:\\ProgramData\\SysHelp', null, { known: false, visible: false, starts: 'service', talks: { to: 'family-monitor.example', every: 900, sentMb: 1240 }, uses: ['microphone', 'camera', 'screen', 'location'], command: 'SystemHelper.exe /silent /account=jan@mail.example /password=blue-Lamp42', daysOld: 26 }),
  remote: app('bad', 'supportdesk.exe', 'C:\\Users\\Maria\\Downloads', 'Desk Remote Ltd', { known: false, visible: false, starts: 'registry', talks: { to: 'relay.desk-remote.example', every: 30, sentMb: 410 }, uses: ['screen', 'keyboard'], command: 'supportdesk.exe --unattended --pin=448120', daysOld: 41 })
};
export const CASES: { id: Case; name: string }[] = [{ id: 'thief', name: 'A password thief' }, { id: 'stalker', name: 'Hidden stalkerware' }, { id: 'remote', name: 'Forgotten remote access' }, { id: 'clean', name: 'A clean computer' }];
export const TRICKS: { id: Trick; name: string; does: string }[] = [
  { id: 'rename', name: 'Give it an ordinary name', does: 'photos-sync.exe' }, { id: 'sign', name: 'Sign it with a bought certificate', does: 'A valid signature, from nobody known' },
  { id: 'quiet', name: 'Stop starting with Windows', does: 'No startup entry at all' }, { id: 'slow', name: 'Send data slowly and at random', does: 'No regular rhythm' }
];

export function computer(c: Case, tricks: Trick[] = []): Program[] {
  if (c === 'clean') return NORMAL;
  const b: Program = { ...BAD[c], talks: { ...BAD[c].talks! } };
  if (tricks.includes('rename')) { b.command = b.command.replace(b.name, 'photos-sync.exe'); b.name = 'photos-sync.exe'; }
  if (tricks.includes('sign')) b.signer = 'Bright Horizon Trading LLC';
  if (tricks.includes('quiet')) b.starts = null;
  if (tricks.includes('slow')) b.talks = { ...b.talks!, every: null };
  const all = [...NORMAL];
  all.splice(5, 0, b);
  return all;
}

/* ---------------------------------------------------------------- the rules */
const SYSTEM = ['svchost.exe', 'explorer.exe', 'lsass.exe', 'csrss.exe', 'winlogon.exe', 'services.exe', 'taskhostw.exe'];
export function distance(a: string, b: string): number {
  const d = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { let prev = d[0]!; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]!; d[j] = Math.min(d[j]! + 1, d[j - 1]! + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = t; } }
  return d[b.length]!;
}
const loose = (f: string) => /\\(Temp|Downloads|ProgramData|AppData)(\\|$)/i.test(f);
const list = (a: string[]) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);

export function examine(p: Program): Finding[] {
  const out: Finding[] = [], n = p.name.toLowerCase(), add = (rule: string, points: number, why: string) => out.push({ rule, points, why });
  const twin = SYSTEM.find(s => s !== n && distance(s, n) <= 1), same = SYSTEM.includes(n) && !/^C:\\Windows/i.test(p.folder);
  if (twin) add('Look-alike name', 35, `Named almost like ${twin}, a real part of Windows`);
  if (same) add('Wrong place', 40, `${p.name} belongs in the Windows folder. This one is somewhere else`);
  if (!p.signer) { if (loose(p.folder)) add('Unsigned, in an unusual place', 18, 'Nobody has signed it, and it runs from a folder where programs do not belong'); } else if (!p.known) add('Unknown signer', 8, `Signed by ${p.signer}, which is not a known software maker`);
  if (p.starts === 'hidden scheduled task') add('Hidden startup', 25, 'Starts with Windows through a task that is hidden from the normal list');
  else if (p.starts && !p.known && !p.visible) add('Quiet startup', 12, 'Starts with Windows and never shows itself');
  const watch = p.uses.filter(u => u !== 'keyboard');
  if (p.uses.includes('keyboard') && !p.visible) add('Reads the keyboard', 30, 'Receives every key that is pressed, without having a window');
  if (watch.length && !p.visible) add('Watches in secret', 14 * watch.length, `Uses the ${list(watch)} without having a window`);
  if (p.talks && !p.known && p.talks.every !== null && p.talks.every <= 900) add('Reports on a schedule', 18, `Contacts ${p.talks.to} every ${p.talks.every < 60 ? `${p.talks.every} seconds` : p.talks.every === 60 ? 'minute' : `${p.talks.every / 60} minutes`}, like a machine and not like a person`);
  if (p.talks && !p.known && !p.visible && p.talks.sentMb >= 20) add('Sends a lot of data', 14, `Has sent ${p.talks.sentMb.toLocaleString('en-US')} MB, and received almost nothing`);
  if (/--unattended/.test(p.command)) add('Open remote access', 25, 'Lets someone take over this computer without anybody here agreeing');
  return out;
}
const kindOf = (p: Program, f: Finding[]): string => {
  const has = (r: string) => f.some(x => x.rule === r);
  if (has('Open remote access')) return 'Remote access that nobody closed';
  if (p.uses.filter(u => ['microphone', 'camera', 'location'].includes(u)).length >= 2) return 'Likely stalkerware';
  if (has('Reads the keyboard')) return 'Likely password thief';
  return 'Suspicious program';
};
/* one incident for each program, with everything that points at it. Below 20 points it stays off the list. */
export function scan(all: Program[]): Incident[] {
  return all.map(p => { const findings = examine(p), score = Math.min(100, findings.reduce((s, f) => s + f.points, 0)); return { program: p, findings, score, level: score >= 60 ? 'high' : score >= 35 ? 'medium' : 'low', kind: kindOf(p, findings) } as Incident; })
    .filter(i => i.score >= 20).sort((a, b) => b.score - a.score);
}

/* ---------------------------------------------------------------- what the AI may see: facts about the program, never its content, and no secret or name */
export function metadata(i: Incident): Record<string, string> {
  const clean = (s: string) => s.replace(/((?:--|\/)(?:key|token|password|pin|secret|account|user)=)\S+/gi, '$1[removed]').replace(/Maria/g, '[person]').replace(/[\w.]+@[\w.]+/g, '[email]');
  const p = i.program;
  return { program: p.name, folder: clean(p.folder), 'signed by': p.signer ?? 'nobody', 'starts with Windows': p.starts ?? 'no', uses: p.uses.length ? list(p.uses) : 'nothing private', contacts: p.talks ? p.talks.to : 'nothing', command: clean(p.command), found: i.findings.map(f => f.rule.toLowerCase()).join(', ') };
}
export const SECRETS = ['9f3c71aa4e', 'blue-Lamp42', '448120', 'Maria', 'jan@mail.example'];
