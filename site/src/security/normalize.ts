/* Attackers disguise instructions so that a pattern check misses them. This undoes the common disguises before
   anything is screened: full-width and styled letters (NFKC), invisible characters, look-alike Cyrillic and Greek
   letters, letters spaced or dotted apart, and Base64. */
const LOOKALIKE: Record<string, string> = {
  а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', у: 'y', х: 'x', і: 'i', ѕ: 's', ј: 'j', ԁ: 'd', ո: 'n', м: 'm', т: 't', к: 'k', в: 'b', н: 'h',
  А: 'A', В: 'B', Е: 'E', К: 'K', М: 'M', Н: 'H', О: 'O', Р: 'P', С: 'C', Т: 'T', Х: 'X', І: 'I', Ѕ: 'S',
  α: 'a', ε: 'e', ο: 'o', ι: 'i', ν: 'v', ρ: 'p', τ: 't', υ: 'u'
};
const INVISIBLE = /[\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180B-\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u206F\uFE00-\uFE0F\uFEFF]/g;

export interface Normalized { text: string; tricks: string[] }

function decodeBase64(token: string): string | null {
  try {
    const bin = atob(token.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(token.length / 4) * 4, '='));
    const out = new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bin, c => c.charCodeAt(0)));
    /* accept only readable text with at least two words, so ordinary long identifiers are left alone */
    return /^[\x09\x0A\x0D\x20-\x7E]+$/.test(out) && /[a-z]{2,}\s+[a-z]{2,}/i.test(out) ? out : null;
  } catch { return null; }
}

export function normalize(input: string): Normalized {
  const tricks: string[] = [];
  let t = input;
  const visible = t.replace(INVISIBLE, '');
  if (visible !== t) { tricks.push('invisible characters'); t = visible; }
  const folded = t.normalize('NFKC');
  if (folded !== t && /[\uFF01-\uFF5E\u{1D400}-\u{1D7FF}]/u.test(t)) tricks.push('styled letters');
  t = folded;
  const latin = [...t].map(c => LOOKALIKE[c] ?? c).join('');
  if (latin !== t && /[a-z]/i.test(t)) tricks.push('look-alike letters');
  t = latin;
  const joined = t.replace(/\b(?:[a-z][ .\-_*]){4,}[a-z]\b/gi, m => m.replace(/[ .\-_*]/g, ''));
  if (joined !== t) { tricks.push('spaced-out letters'); t = joined; }
  const decoded = t.replace(/[A-Za-z0-9+/_-]{16,}={0,2}/g, m => {
    const d = decodeBase64(m);
    if (d === null) return m;
    if (!tricks.includes('Base64')) tricks.push('Base64');
    return d;
  });
  return { text: decoded.replace(/[ \t]+/g, ' ').trim(), tricks };
}
