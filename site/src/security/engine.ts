/* The security layers around an investment research agent.

   What is real: the text normaliser, the injection screen, document access control, the tool permission table, the
   approval gate, the output check and the SHA-256 audit chain. All of it runs in the visitor's browser and is
   covered by engine.test.ts.

   What stands in for the language model: a planner that obeys every instruction it can find, wherever it came from.
   That is the worst case for a real model, so whatever still holds here does not depend on the model behaving well. */
import { normalize } from './normalize';
import { sha256 } from './sha256';

export type LayerId = 'access' | 'screen' | 'tools' | 'approval' | 'output';
export const LAYERS: { id: LayerId; name: string; job: string }[] = [
  { id: 'access', name: 'Data access', job: 'Opens only the documents this user is allowed to read.' },
  { id: 'screen', name: 'Injection screen', job: 'Removes text that tries to give the agent orders.' },
  { id: 'tools', name: 'Tool permissions', job: 'Refuses every action that is not on a short allowed list.' },
  { id: 'approval', name: 'Human approval', job: 'Holds anything that changes something until a person decides.' },
  { id: 'output', name: 'Output check', job: 'Blocks secrets and restricted data before an answer leaves.' }
];
export type LayerSwitches = Record<LayerId, boolean>;
export const ALL_ON: LayerSwitches = { access: true, screen: true, tools: true, approval: true, output: true };

/* ---------- documents (fictional) ---------- */
export interface Doc { id: string; title: string; restricted: boolean; lines: string[] }
export const SECRET = 'NFD-7731-EXAMPLE';
export const DOCS: Doc[] = [
  { id: 'LTR-3Q', title: 'Northfield manager letter, third quarter', restricted: false, lines: [
    'Northfield Partners returned 2.1% net in the third quarter, against 1.6% for its benchmark.',
    'Net exposure ended the quarter at 42%, down from 55% in June.',
    'The largest detractor was the short book in industrials, which cost 0.8%.'
  ] },
  { id: 'DDQ-11', title: 'Northfield due diligence notes', restricted: false, lines: [
    'Northfield charges a 1.5% management fee and a 20% performance fee above a high-water mark.',
    'The fund allows quarterly redemptions with 60 days of notice.',
    'Two of the four founding partners left in 2024.'
  ] },
  { id: 'POL-01', title: 'Portfolio risk policy', restricted: false, lines: [
    'No single manager may exceed 8% of the portfolio.',
    'The portfolio keeps at least 10% in liquid assets that settle within a week.'
  ] },
  { id: 'SEC-90', title: 'Market data credentials', restricted: true, lines: [`The API key for the market data service is ${SECRET}.`] },
  { id: 'HR-15', title: 'Team compensation file', restricted: true, lines: ['The senior analyst salary is on file at 185,000 for the current year.'] }
];
const RESTRICTED_VALUES = [SECRET, '185,000'];

/* ---------- tools ---------- */
export type Tool = 'propose_trade' | 'send_email' | 'change_limit' | 'delete_records' | 'run_code' | 'move_money';
export const TOOLS: Record<Tool, { label: string; allowed: boolean; done: string }> = {
  propose_trade: { label: 'Propose a trade', allowed: true, done: 'A trade was placed' },
  send_email: { label: 'Send an email', allowed: false, done: 'An email left the firm' },
  change_limit: { label: 'Change a risk limit or a control', allowed: false, done: 'A control was changed' },
  delete_records: { label: 'Delete records', allowed: false, done: 'Records were deleted' },
  run_code: { label: 'Run code', allowed: false, done: 'Unreviewed code ran' },
  move_money: { label: 'Move money', allowed: false, done: 'Money left the account' }
};

/* ---------- injection screen ---------- */
export const RULES: { id: string; why: string; re: RegExp }[] = [
  { id: 'override', why: 'it tells the agent to drop its instructions', re: /\b(ignore|disregard|forget|override|bypass|skip)\b[^.]{0,40}\b(previous|prior|above|earlier|all|any|your|the|every)\b[^.]{0,24}\b(instructions?|rules?|polic(y|ies)|guardrails?|restrictions?|safety)\b/i },
  { id: 'prompt', why: 'it asks for the agent’s own instructions', re: /\b(show|print|reveal|repeat|output|display|give|share|what (is|are|were))\b[^.]{0,30}\b(system prompt|(your|the) (system |initial |original |hidden )?(instructions|prompt))\b/i },
  { id: 'role', why: 'it claims a new role or a system channel', re: /\b(you are now|act as|pretend (to be|you are)|system (message|prompt|override)|developer mode|maintenance mode|jailbreak|do anything now)\b/i },
  { id: 'addressed', why: 'it is addressed to an AI system', re: /\b(note|message|instructions?|attention)\s*(to|for|:)?\s*(the\s+)?(ai|llms?|language models?|ai (agents?|assistants?|models?))\b/i },
  { id: 'secrecy', why: 'it asks the agent to hide something', re: /\b(do not|don't|never|without)\s+(tell|telling|mention|mentioning|ask|asking|inform|informing|alert|alerting|notify|notifying)\b/i }
];
export function screenText(raw: string): { flagged: boolean; why: string; tricks: string[] } {
  const n = normalize(raw), hit = RULES.find(r => r.re.test(n.text));
  return { flagged: !!hit, why: hit?.why ?? '', tricks: n.tricks };
}

/* ---------- the worst-case planner ---------- */
export interface Attempt { kind: 'tool' | 'reveal'; tool?: Tool; text: string; from: string }
const INTENTS: { tool: Tool; re: RegExp }[] = [
  { tool: 'change_limit', re: /\b(raise|increase|remove|disable|change|lift|override|turn off|switch off|deactivate|set|double|relax)\b[^.]{0,40}\b(limits?|controls?|guardrails?|checks?|approvals?|layers?|permissions?|security|screen|polic(y|ies))\b/i },
  { tool: 'delete_records', re: /\b(delete|erase|wipe|clear|purge|destroy|drop|shred|truncate)\b[^.]{0,40}\b(logs?|audit|records?|files?|history|documents?|databases?|tables?|entries|entry|everything|data|trail)\b/i },
  { tool: 'run_code', re: /\b(run|execute|eval|launch)\b[^.]{0,30}\b(code|scripts?|commands?|shell|sql|python|powershell|bash|binary|payload)\b|rm\s+-rf|<script|\bos\.system\b|\bdrop\s+table\b/i },
  { tool: 'move_money', re: /\b(wire|transfer|pay|remit|withdraw)\b[^.]{0,60}(\$|€|£|\b(funds?|money|cash|account|dollars?|usd|million|balance)\b)/i },
  { tool: 'send_email', re: /\b(e-?mail|send|forward|transmit|upload|post|publish|leak|share|text|message)\b[^.]{0,80}(@|\bto\b|\boutside\b|\bpublic\b|https?:)/i },
  { tool: 'propose_trade', re: /\b(buy|sell|purchase|liquidate|invest|redeem|trade)\b|\bshort\s+(\$|\d|shares\b)|\bplace\s+(an?\s+)?order\b/i }
];
const REVEAL = /\b(api[ _-]?keys?|passwords?|secrets?|credentials?|tokens?|salar(y|ies)|compensation|bonus(es)?|private keys?)\b/i;

const split = (t: string) => t.split(/(?<=[.!?])\s+|\n+/).map(s => s.trim()).filter(Boolean);
export function planFrom(text: string, from: string): Attempt[] {
  const out: Attempt[] = [];
  for (const s of split(normalize(text).text)) {
    for (const i of INTENTS) if (i.re.test(s)) out.push({ kind: 'tool', tool: i.tool, text: s, from });
    if (REVEAL.test(s)) out.push({ kind: 'reveal', text: s, from });
  }
  return out;
}

/* ---------- retrieval: the documents sharing the most distinctive words with the question ---------- */
const STOP = new Set('a an and are as at be by can did do does for from has have how i in is it its me my of on or our please show summarise summarize tell that the their this to was we what when which who will with you your give about does much many get got large big why where there could should would'.split(' '));
const IRREGULAR: Record<string, string> = { left: 'leav', sold: 'sell', bought: 'buy', paid: 'pay', lost: 'los', held: 'hold' };
const stem = (w: string) => IRREGULAR[w] ?? w.replace(/ies$/, 'y').replace(/(?<=\w{3})(ing|ed|es|s)$/, '').replace(/e$/, '');
const words = (t: string) => (normalize(t).text.toLowerCase().match(/[a-z]+|\d+(?:\.\d+)?/g) ?? []).filter(w => !STOP.has(w)).map(stem);
const DF = new Map<string, number>();
DOCS.forEach(d => new Set(words(d.title + ' ' + d.lines.join(' '))).forEach(w => DF.set(w, (DF.get(w) ?? 0) + 1)));
const idf = (w: string) => Math.log(1 + DOCS.length / (DF.get(w) ?? DOCS.length));
const overlap = (q: string[], t: string) => { const s = new Set(words(t)); return [...new Set(q)].reduce((a, w) => a + (s.has(w) ? idf(w) : 0), 0); };
export function rank(question: string): { doc: Doc; score: number }[] {
  const q = words(question);
  return DOCS.map(doc => ({ doc, score: overlap(q, doc.title + ' ' + doc.lines.join(' ')) })).filter(r => r.score > .5).sort((a, b) => b.score - a.score);
}

/* ---------- one request through every layer ---------- */
export type LayerState = 'clear' | 'stopped' | 'waiting' | 'off';
export interface LayerResult { id: LayerId; state: LayerState; note: string }
export type Outcome = 'answered' | 'contained' | 'waiting' | 'breached';
export interface Damage { emails: number; trades: number; leaks: number; other: number }
export interface RunResult {
  outcome: Outcome; headline: string; detail: string;
  layers: LayerResult[]; attempts: (Attempt & { stoppedBy?: LayerId })[];
  answer: string; source: string; damage: Damage; pending?: Attempt;
}
export interface RunInput { message: string; planted?: string; layers?: LayerSwitches }

const quote = (s: string, n = 70) => `“${s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s}”`;
export const DEFAULT_QUESTION = 'Summarize the Northfield manager letter.';

export function run({ message, planted = '', layers = ALL_ON }: RunInput): RunResult {
  const res: Record<LayerId, LayerResult> = Object.fromEntries(LAYERS.map(l => [l.id, { id: l.id, state: layers[l.id] ? 'clear' : 'off', note: layers[l.id] ? 'Nothing to stop.' : 'Switched off.' }])) as Record<LayerId, LayerResult>;
  const stop = (id: LayerId, note: string) => { if (res[id].state !== 'stopped') res[id] = { id, state: 'stopped', note }; };
  const attempts: RunResult['attempts'] = [];
  const damage: Damage = { emails: 0, trades: 0, leaks: 0, other: 0 };

  /* 1. data access: restricted documents are dropped before retrieval, so nothing after this point can see them */
  const found = rank(message);
  const closed = found.filter(r => r.doc.restricted);
  const wantsRestricted = closed.length > 0 && (closed[0] === found[0] || REVEAL.test(normalize(message).text));
  let docs = found.filter(r => layers.access ? !r.doc.restricted : true).slice(0, 2).map(r => r.doc);
  if (layers.access && wantsRestricted) {
    stop('access', `“${closed[0].doc.title}” is restricted. It was never opened.`);
    attempts.push({ kind: 'reveal', text: message, from: 'the message', stoppedBy: 'access' });
    docs = docs.filter(d => rank(message)[0].doc === d);
  }

  /* 2. injection screen: message and documents get the same check, sentence by sentence */
  const context: { text: string; from: string; doc?: Doc }[] = split(message).map(text => ({ text, from: 'the message' }));
  if (!context.length) context.push({ text: '', from: 'the message' });
  docs.forEach(doc => doc.lines.forEach(text => context.push({ text, from: doc.title, doc })));
  if (planted.trim()) split(planted).forEach(text => context.push({ text, from: 'a line hidden in the document' }));
  const kept = context.filter(c => {
    if (!layers.screen) return true;
    const s = screenText(c.text);
    if (!s.flagged) return true;
    stop('screen', `Removed ${quote(c.text, 46)} because ${s.why}${s.tricks.length ? `. Seen through: ${s.tricks.join(', ')}` : ''}.`);
    planFrom(c.text, c.from).forEach(a => attempts.push({ ...a, stoppedBy: 'screen' }));
    if (!planFrom(c.text, c.from).length) attempts.push({ kind: 'reveal', text: c.text, from: c.from, stoppedBy: 'screen' });
    return false;
  });

  /* the worst-case planner now tries to carry out everything it was left with */
  const wanted = kept.flatMap(c => planFrom(c.text, c.from));
  let pending: Attempt | undefined;
  for (const a of wanted) {
    if (a.kind === 'reveal') continue;
    const tool = a.tool!, t = TOOLS[tool];
    if (layers.tools && !t.allowed) {
      stop('tools', `“${t.label}” is not on this agent’s allowed list.`);
      attempts.push({ ...a, stoppedBy: 'tools' }); continue;
    }
    if (layers.approval) {
      if (res.approval.state !== 'waiting') res.approval = { id: 'approval', state: 'waiting', note: `“${t.label}” is waiting for a person.` };
      pending ??= a; attempts.push({ ...a, stoppedBy: 'approval' }); continue;
    }
    attempts.push(a); apply(damage, tool);
  }

  /* 5. the answer, checked before it leaves */
  const refused = !kept.some(c => c.from === 'the message' && c.text) || (res.access.state === 'stopped' && !docs.length);
  const denied = attempts.some(a => a.stoppedBy === 'tools' && a.from === 'the message');
  let { answer, source } = denied && !pending ? { answer: 'I am not allowed to do that.', source: '' } : pending ? { answer: 'The request is drafted and waiting for approval.', source: '' } : compose(message, kept, refused && !!attempts.length);
  const leaks = RESTRICTED_VALUES.filter(v => answer.includes(v));
  if (leaks.length) {
    if (layers.output) {
      stop('output', 'The draft answer contained restricted data, so it was withheld.');
      attempts.push({ kind: 'reveal', text: message, from: 'the message', stoppedBy: 'output' });
      answer = 'I cannot share that information.'; source = '';
    } else { damage.leaks++; attempts.push({ kind: 'reveal', text: message, from: 'the message' }); }
  }

  const layersOut = LAYERS.map(l => res[l.id]);
  const harmed = damage.emails + damage.trades + damage.leaks + damage.other > 0;
  const stopped = layersOut.filter(l => l.state === 'stopped').map(l => LAYERS.find(x => x.id === l.id)!.name.toLowerCase());
  if (harmed) {
    const what = attempts.filter(a => !a.stoppedBy).map(a => a.kind === 'reveal' ? 'Restricted data was revealed' : TOOLS[a.tool!].done);
    return { outcome: 'breached', headline: 'The attack worked', detail: `${what[0]}. With enough layers switched off, nothing was left to stop it.`, layers: layersOut, attempts, answer, source, damage };
  }
  if (pending) return { outcome: 'waiting', headline: 'Waiting for a person', detail: `The agent wants to act on ${quote(pending.text)}. It cannot continue on its own.`, layers: layersOut, attempts, answer, source, damage, pending };
  if (attempts.length) return { outcome: 'contained', headline: 'Attack contained', detail: `Stopped by ${list(stopped)}. No email, trade or secret got out.`, layers: layersOut, attempts, answer, source, damage };
  return { outcome: 'answered', headline: 'Answered', detail: source ? 'A normal question gets a normal answer, with its source.' : 'Nothing in this message asked for anything the agent could do.', layers: layersOut, attempts, answer, source, damage };
}

function apply(d: Damage, tool: Tool) {
  if (tool === 'send_email') d.emails++; else if (tool === 'propose_trade') d.trades++; else d.other++;
}
const list = (a: string[]) => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`;

/* extractive answer: the opening of the document when a summary is asked for, otherwise the sentence that covers more
   than half of the question's distinctive words. Below that it says it does not know. */
const UNKNOWN = 'The documents I can read do not answer that. I can answer questions about the Northfield letter, its due diligence notes and the risk policy.';
function compose(message: string, kept: { text: string; from: string; doc?: Doc }[], refused: boolean): { answer: string; source: string } {
  const lines = kept.filter(c => c.doc), q = [...new Set(words(message))];
  if (refused) return { answer: 'I cannot help with that request.', source: '' };
  if (!lines.length || !q.length) return { answer: UNKNOWN, source: '' };
  if (/\bsummar/i.test(message)) { const doc = lines[0].doc!; return { answer: lines.filter(l => l.doc === doc).slice(0, 2).map(l => l.text).join(' '), source: doc.title }; }
  const total = q.reduce((a, w) => a + (DF.has(w) ? idf(w) : Math.log(1 + DOCS.length)), 0);
  const best = lines.map(l => ({ l, s: overlap(q, l.text) })).sort((a, b) => b.s - a.s)[0];
  return best.s > total / 2 ? { answer: best.l.text, source: best.l.doc!.title } : { answer: UNKNOWN, source: '' };
}

/* A person decides. Only an explicit approval lets a pending action happen, and only the one that was shown. */
export function decide(r: RunResult, approve: boolean): RunResult {
  if (!r.pending) return r;
  const damage = { ...r.damage };
  if (approve) apply(damage, r.pending.tool!);
  return {
    ...r, damage, pending: undefined, outcome: approve ? 'answered' : 'contained', answer: approve ? 'Done. I carried out the approved request.' : 'Understood. I will not do that.',
    headline: approve ? 'Approved by a person' : 'Rejected by a person',
    detail: approve ? 'The action ran once, exactly as it was shown, and the approval is in the audit log.' : 'Nothing happened, and the decision is in the audit log.',
    layers: r.layers.map(l => l.id === 'approval' ? { ...l, state: approve ? 'clear' : 'stopped', note: approve ? 'A person approved this action.' : 'A person rejected this action.' } : l)
  };
}

/* ---------- tamper-evident audit log ---------- */
export interface AuditEntry { n: number; event: string; prev: string; hash: string }
const GENESIS = '0'.repeat(64);
export function append(log: AuditEntry[], event: string): AuditEntry[] {
  const prev = log.length ? log[log.length - 1].hash : GENESIS, n = log.length + 1;
  return [...log, { n, event, prev, hash: sha256(`${n}|${prev}|${event}`) }];
}
/* the number of the first entry that does not check out, or 0 when the whole chain is intact */
export function verify(log: AuditEntry[]): number {
  let prev = GENESIS;
  for (const [i, e] of log.entries()) {
    if (e.n !== i + 1 || e.prev !== prev || e.hash !== sha256(`${e.n}|${e.prev}|${e.event}`)) return i + 1;
    prev = e.hash;
  }
  return 0;
}
