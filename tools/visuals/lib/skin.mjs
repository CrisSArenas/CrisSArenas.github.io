import { readFileSync } from 'node:fs';

/* The look of the website around the lesson: its colors and font, a heading for each step, and the way back to the project page. */
const icon = `data:image/svg+xml;base64,${readFileSync(new URL('../../../assets/images/favicon.svg', import.meta.url)).toString('base64')}`;
export function skin(html, { back, name, slug, title, about }) {
  const css = `
body[data-theme="dark"]{--canvas:#0a0d10;--canvas-bg:radial-gradient(ellipse 88% 82% at 50% 45%,#141a1f 0%,#0d1115 58%,#0a0d10 100%);--accent:#4fc1b0;--verified:#4fc1b0;--verified-bg:rgba(79,193,176,.12);--verified-hair:rgba(79,193,176,.34);--ink-3:#8b949b}
body[data-theme="light"]{--accent:#0d7d70;--ink-3:#666a72}
.sd-title{font:600 17px/1.25 var(--sans)!important;letter-spacing:-.02em!important;transform:none!important;margin:0!important;padding:0!important}
.sd-hint{position:fixed!important;left:24px;bottom:30px;margin:0!important;padding:0!important;border:0!important;background:none!important;backdrop-filter:none!important;font:400 13px/1.3 var(--sans)!important;color:var(--ink-3)!important;z-index:4}
.site-back{display:inline-block;margin-bottom:6px;font:500 13px/1.2 var(--sans);color:var(--ink-2);text-decoration:none;pointer-events:auto}
.site-back:hover,.site-back:focus-visible{color:var(--ink);text-decoration:underline;text-underline-offset:3px}
.site-step{position:fixed;left:24px;top:112px;z-index:5;width:min(330px,24vw);margin:0;font:600 27px/1.16 var(--sans);letter-spacing:-.025em;color:var(--ink);text-wrap:balance;pointer-events:none}
.sd-subtitle{font-size:16px!important}
@media (min-width:961px) and (min-height:561px){.sd-challenge{top:var(--site-under,220px)!important;left:24px!important;transform:none!important}.sd-subtitle-text{font-size:16.5px!important;line-height:1.5!important}}
@media (max-width:960px),(max-height:560px){.site-step{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}.site-back{position:fixed;left:4px;top:0;margin:0;font-size:20px;line-height:1;padding:10px 14px;z-index:30}.site-back span{display:none}}`;
  const js = `(()=>{const h=document.createElement('h2');h.className='site-step';h.setAttribute('aria-live','polite');document.body.append(h);let was=-1;setInterval(()=>{const s=window.__studio?.state?.();if(!s||s.step===was)return;was=s.step;h.textContent=STUDIO_CONFIG.steps[was]?.title??'';document.body.style.setProperty('--site-under',Math.round(h.getBoundingClientRect().bottom+22)+'px');},120);})();`;
  const swap = (a, b) => { if (!html.includes(a)) throw new Error(`The player changed: ${a}`); html = html.replace(a, () => b); };
  swap('</style>\n</head>', `${css}\n</style>\n</head>`);
  const url = `https://crissarenas.github.io/assets/visuals/${slug}.html`, image = `https://crissarenas.github.io/assets/images/lessons/${slug}.webp`, text = `${about}. A short 3D lesson from the site of Cristian Arenas.`;
  swap('</title>', `</title>\n<meta name="description" content="${text}">\n<link rel="canonical" href="${url}">\n<link rel="icon" href="${icon}" type="image/svg+xml">\n<meta property="og:type" content="article"><meta property="og:title" content="${title}"><meta property="og:description" content="${text}"><meta property="og:url" content="${url}"><meta property="og:image" content="${image}">`);
  swap('<div class="sd-brand">', `<div class="sd-brand"><a class="site-back" href="${back}" aria-label="Back to ${name}">← <span>${name}</span></a>`);
  swap('Use the presets or Tune sliders below \u2014 verified live.', 'Use the controls below. The answer is checked while you try.');
  swap('title="Explore the model">Interactive<', 'title="Explore the model">Explore<');
  swap('title="Follow the guided steps">Studio<', 'title="Follow the guided steps">Guided<');
  /* without a voice, a step stays as long as its text needs: about 150 words a minute, and three seconds to look */
  const fixed = '|| 5.5', times = html.split(fixed).length - 1; if (times !== 4) throw new Error('The player changed: the time of a silent step');
  html = html.replaceAll(fixed, '|| 3 + (STUDIO_CONFIG.steps[state.step]?.narration ?? "").split(/\\s+/).length / 2.5');
  const end = html.lastIndexOf('</script>');
  return html.slice(0, end) + js + '\n' + html.slice(end);
}
