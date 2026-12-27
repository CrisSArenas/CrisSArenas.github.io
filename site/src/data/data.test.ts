import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { PROJECTS, LAB, STATS, FEATURED, AREAS } from './projects';
import { TITLE, HERO_LINE, ABOUT, ABOUT_HIGHLIGHTS, PAPER, PAPER2 } from './site';
import { ENGINEERING } from './engineering';
import { SECURITY } from './security';
import { CONDITIONS, CONTROLLERS } from './recoverability';
import { DRAW } from '../lib/minichart';

const repo = path.resolve(__dirname, '../../..');
const exists = (href: string) => fs.existsSync(path.join(repo, href.split('#')[0].split('?')[0]));

describe('project data', () => {
  it('every application has its live key number and a chart that draws', () => {
    for (const p of PROJECTS) {
      const s = STATS[p.stat];
      expect(s, p.slug).toBeTruthy();
      expect(s.demo).toBe(p.href.replace(/^\//, ''));
      expect(typeof DRAW[s.chart.type], p.slug).toBe('function');
      const d = DRAW[s.chart.type](s.chart);
      expect(d.svg.length).toBeGreaterThan(20);
      expect(d.desc.length).toBeGreaterThan(10);
    }
  });
  it('every linked page exists in the repository', () => {
    for (const p of PROJECTS) {
      expect(exists(p.href), p.href).toBe(true);
      if (p.memo) expect(exists(p.memo.href), p.memo.href).toBe(true);
      if (p.note) expect(exists(p.note.href), p.note.href).toBe(true);
    }
    for (const l of LAB) expect(exists(l.href), l.href).toBe(true);
    expect(exists(PAPER.pdf)).toBe(true);
    expect(exists(PAPER2.pdf)).toBe(true);
  });
  it('slugs are unique, areas are known and the featured projects exist', () => {
    const slugs = PROJECTS.map(p => p.slug).concat(LAB.map(l => l.slug), ENGINEERING.map(e => e.slug));
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const p of PROJECTS) expect(Object.keys(AREAS)).toContain(p.area);
    expect(FEATURED.length).toBeGreaterThan(3);
  });
});

describe('approved wording', () => {
  it('title, intro and About are the approved text', () => {
    expect(TITLE).toBe('AI Engineering, Quantitative Development & Research');
    expect(HERO_LINE).toBe('I work at the intersection of AI engineering and institutional investing, architecting secure agentic AI systems for investment research, due diligence, portfolio construction and risk, together with the quantitative development and research behind them. Beyond my professional work, I have a deep passion for embedded systems, robotics and edge AI, which I pursue through independent engineering projects.');
    expect(ABOUT).toHaveLength(6);
    expect(ABOUT[3].startsWith('My quantitative development and research applies deep learning, optimization and agentic AI to investment problems.')).toBe(true);
    expect(ABOUT[4].endsWith('complex analytical and operational processes.')).toBe(true);
    expect(ABOUT[5].startsWith('Beyond my professional work, I have a lasting passion for embedded systems, robotics and edge AI.')).toBe(true);
  });
  it('every highlighted phrase occurs in the About text', () => {
    const all = ABOUT.join(' ');
    for (const h of ABOUT_HIGHLIGHTS) expect(all, h).toContain(h);
  });
  /* rules that hold for every page: read the source of all pages, components and data, not only the constants */
  const files: [string, string][] = [];
  const walk = (d: string) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (/\.(tsx?|json)$/.test(f.name) && !/test\.ts$|frontier|model\.json|pages\.json/.test(f.name)) files.push([path.relative(repo, p), fs.readFileSync(p, 'utf8')]); } };
  walk(path.resolve(__dirname, '..'));
  const never = (re: RegExp, only = /./) => files.filter(([f, t]) => only.test(f) && re.test(t)).map(([f, t]) => `${f}: ${re.exec(t)![0]}`);
  it('no em dashes, no weekends and no quantitative modeling anywhere', () => {
    expect(files.length).toBeGreaterThan(40);
    expect(never(/\u2014/, /pages|components|data|security.presets/)).toEqual([]);
    expect(never(/weekends?\b/i)).toEqual([]);
    expect(never(/quantitative model|statistical modeling|\bmodeling\b/i, /site\.ts|content\.ts|home|pages|investing|engineering/)).toEqual([]);
  });
  it('no counts of projects, applications, simulators or papers', () => {
    expect(never(/\b(two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\d+)\s+(working |independent |published |robotics |interactive )*(projects|applications|simulators|papers|case studies|write-ups|memos|notes)\b/i, /pages|components|site\.ts|home\.ts|investing|engineering|projects\.json/)).toEqual([]);
    expect(never(/(PROJECTS|LAB|ENGINEERING)\.length\}/)).toEqual([]);
  });
  it('robotics, embedded and edge AI are always presented as independent work', () => {
    for (const e of ENGINEERING) expect(e.facts[0]).toEqual(['Role', 'Independent project']);
    expect(TITLE).not.toMatch(/robot|embedded|edge/i);
    expect(HERO_LINE.split('Beyond my professional work')[0]).not.toMatch(/robot|embedded|edge AI/i);
    ABOUT.slice(0, 5).forEach(t => expect(t).not.toMatch(/robot|embedded|edge AI/i));
  });
  it('every AI and robotics project explains its security', () => {
    for (const p of PROJECTS) expect(SECURITY[p.slug]?.length, p.slug).toBeGreaterThan(1);
    for (const e of ENGINEERING) expect(e.safeguards.length, e.slug).toBeGreaterThan(2);
    for (const s of [...Object.values(SECURITY).flat(), ...ENGINEERING.flatMap(e => e.safeguards)]) for (const t of [s.risk, s.prevents, s.tested]) expect(t.length).toBeGreaterThan(12);
  });
  it('the paper table is complete', () => {
    for (const c of CONTROLLERS) for (const k of CONDITIONS) expect(c.rate[k.id]).toBeGreaterThanOrEqual(0);
    expect(CONTROLLERS.find(c => c.id === 'rmc-robust')!.rate).toEqual({ nominal: 0, ice: 0, traction: 0, sensing: 0, actuation: 0, combined: 3, severe: 29 });
  });
  it('no em dashes in the site copy', () => {
    for (const t of [TITLE, HERO_LINE, ...ABOUT, ...PROJECTS.map(p => p.summary), ...LAB.map(l => l.summary)]) expect(t).not.toMatch(/—/);
  });
});
