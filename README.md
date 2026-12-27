# crissarenas.github.io

Personal site of **Cristian Arenas**: AI Engineering, Quantitative Development & Research. Secure agentic AI systems for investment research, due diligence, portfolio construction and risk, with the quantitative development and research behind them. Independent projects in embedded systems, robotics and edge AI have a section of their own.

Live at https://crissarenas.github.io

## What is here

The site has two layers that share one palette (`assets/css/tokens.css`).

**The main site** is a React and TypeScript front end in `site/` (Vite, Tailwind, Motion and D3). It builds static pages that are published into the repository root:

| Page | URL | Source |
|------|-----|--------|
| Home | `/` | `site/src/pages/home.tsx` |
| Work, and a case study for every application | `/work/`, `/work/<slug>/` | `work.tsx`, `case.tsx`, `site/src/data/projects.json` |
| AI engineering and security, and a page for every agent | `/ai/`, `/ai/agents/<slug>/` | `ai.tsx`, `agent.tsx`, `site/src/data/agents.ts` |
| Research: both papers, memos and notes | `/research/`, `/research/recoverability-margins/` | `research.tsx`, `recoverability.tsx` |
| Embedded systems, robotics and edge AI (independent projects) | `/lab/`, `/lab/<slug>/` | `lab.tsx`, `project.tsx`, `site/src/data/engineering.ts` |
| About | `/about/` | `about.tsx`, `site/src/components/about/` |
| Contact | `/contact/` | `contact.tsx` |

The approved wording (title, hero line, About text, contact details) lives in `site/src/data/site.ts`; the applications and lab items in `site/src/data/projects.json`; each application's key number in `assets/data/card-stats.json`, which `tools/card-stats.mjs` reads from the application itself.

Parts of the main site that run real code in the browser:

| What | Where |
|------|-------|
| The agent visitors can attack: text normalizer, injection screen, access control, tool permissions, approval gate, output check and SHA-256 audit log | `site/src/security/` |
| The 8-bit neural network, in integer arithmetic only | `site/src/edge/`; training, quantization and the C version in `tools/edge-ai/` |
| The agents for investing and hardware: tools, permission gate, loop guard, checks and the saved steps | `site/src/agents/`; the scripted demos in `tools/agents/` |
| The machines: rocket, warehouse fleet, four-legged robot, inspection drone, flight controller, machine fault detector, robotic arm | `site/src/systems/<slug>/` (simulation, tests and proof), `site/src/three/` (3D models) |
| The firmware in C, compiled and compared with what runs in the browser | `firmware/` |
| The 3D lessons, one self-contained file each | `assets/visuals/`; models, tests and evidence in `tools/visuals/` |

Each agent page can be followed step by step. They are scripted demos whose results are calculated by real code; launch operations shows a saved run of a language model. Each page says which it is. Nothing runs a model on the site: the browser only repeats the calculations. `node --experimental-strip-types tools/agents/script.mjs` rewrites the scripted demos.

Each machine page has a proof section. Its figures are measured by `npm run proof` in `site/`, and a test measures them again on every build.

**The applications** are self-contained HTML pages that stay where they were, share `styles.css`, `assets/css/demo-shell.css`, `assets/js/pm-ui.js`, `assets/js/site.js` and the math library, and carry the same nav and footer:

| Area | Files |
|------|-------|
| Portfolio management and allocation | `family-office-portfolio.html`, `portfolio-risk-performance.html`, `allocation-lab.html`, `allocation-rebalancing.html` |
| Quantitative research and manager analysis | `systematic-research-lab.html`, `multi-strategy-builder.html`, `manager-selection-copilot.html` |
| AI engineering | `ai-engineering-lab.html`, `agentic-portfolio-monitor.html`, `ai-systems.html` (deep dive), `assets/js/ai-lab.js` |
| Private markets and alternatives | `private-capital-lab.html`, `fund-terms-auditor.html`, `co-invest-underwriter.html`, `secondaries-desk.html` |
| Investment memos (written from the demos' base cases) | `memos/` |
| Practitioner notes | `notes/` |
| Interactive paper summary and the paper | `research-regime-aware-transformer.html`, `assets/research/` |
| Robotics and embedded simulators and write-ups | `robotics/` |
| Shared math library and its tests | `assets/js/pm-math.js`, `assets/js/pm-tests.js`, `tests.html`, `tests/run.js` |
| Games | `arcade.html`, `furnace.html`, `terminal-heist.html` |
| Tooling (not served content) | `tools/` |

The security section of each case study is in `site/src/data/security.ts`. Every audit log is a SHA-256 hash chain (`PM.chain` in `assets/js/pm-math.js`).

`library.html`, `research.html` and `robotics-embedded.html` are now small redirects to `/work/`, `/research/` and `/lab/`, so old links keep working. `404.html` is served for any missing URL.

Every application runs in the browser on synthetic data and fictional entities. The AI demos among the applications call no language model: their agents are deterministic simulations, while retrieval, permission checks, approval gates and scoring are real code, and each page says which is which.

## Build and publish

```
cd site
npm install
npm run dev        # writes the page entries, then serves the site and the applications on http://localhost:5173
npm run build      # page entries, type check, tests, Vite build, then publishes into the repository root
```

`npm run build` copies the built pages to `/index.html`, `/work/`, `/ai/`, `/research/`, `/lab/`, `/about/`, `/contact/` and their assets to `/assets/site/`. Commit those along with the source; GitHub Pages serves the repository root as it is.

The applications need no build. Serve the repository root with any static server, for example `python -m http.server 8765`, and open http://localhost:8765. Pages use root-relative links, so open them through a server rather than from the file system.

## Checks

```
node tests/run.js                   # math tests (the same tests run on /tests.html)
node tools/sync-chrome.mjs --check  # nav and footer identical on every application page (run without --check to stamp tools/partials/)
node tools/contrast.mjs             # WCAG AA contrast, light and dark
node tools/qa.mjs <pages>           # console errors and horizontal scroll (server on :8765)
node tools/card-stats.mjs --check   # each application's key number matches assets/data/card-stats.json (server on :8765)
node --experimental-strip-types tools/sitemap.mjs   # rewrite sitemap.xml
python tools/edge-ai/train.py                       # retrain and requantize the digit network
node tools/render-images.mjs        # re-render og.png and the favicon fallbacks
```

All demos use synthetic data and fictional funds, managers and companies. Nothing here is investment advice.

## License

Code is available under the [MIT License](LICENSE). Research papers in `assets/research/` are the author's own work and are shared for personal, non-commercial reading; cite the SSRN version where there is one.

## Contact

- LinkedIn: [cristian-arenas-ai-engineer](https://www.linkedin.com/in/cristian-arenas-ai-engineer)
- Email: cristianmiguelsa@gmail.com
