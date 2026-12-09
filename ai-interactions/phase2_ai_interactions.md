# AI Interaction Record — Phase II (website)

**AI-aided pair in Phase II:** Luca Dal Bosco (k1429762) and Nikesh Bhattarai (k12450057)  
Without AI in Phase II: Adrian Lehrner (k11829259) and Christian Kühberger (k11919229). The pairs switched after Phase I.

Record of the important prompts, what the AI suggested, and which suggestions we accepted, modified or rejected and why.
Tool: Claude Code (Claude Opus 5.5) in VS Code. Entries marked _TODO_ are for the team to fill in.
The Phase I record is in [`phase1_ai_interactions.md`](phase1_ai_interactions.md), the reflection in
[`ai_reflection_midpoint.md`](../ai_reflection_midpoint.md).

## 1. Interaction log

| # | Date | Prompt (short) | What the AI did | Decision (accepted / modified / rejected) and why |
|---|---|---|---|---|
| 1 | 2026-12-02 | Full brief: "act as a senior frontend and research engineer", read the notebooks and build a static website for GitHub Pages from `main` (no backend, data in local JSON/CSV with placeholder files, interactive charts, a Colab export helper, a README guide). List the notebooks and the planned charts first. Design inspiration: an accounting-firm website template | Read the three notebooks and the README before writing any code. Listed the notebooks, wrote a one-line research goal and proposed 13 interactive views, one for each static plot in notebooks 02 and 03. Proposed plain HTML/CSS with Plotly.js and no build step, and left out the Tailwind CDN because Tailwind says it is not meant for production. Found that `.gitignore` already ignores every `data/` folder, so it proposed `docs/data/` instead of the `data/` the brief asked for. Asked two questions: serve from `/docs`? Random placeholder data, or data shaped like run_4? | **Accepted** ("yes this is correct") |
| 2 | 2026-12-02 | "yes this is correct" | The answer did not choose between the two kinds of placeholder data. The AI chose data shaped like run_4, with a "demo data" banner on the page. It built the site in `docs/` with seven numbered sections, 14 interactive Plotly charts (hover, zoom, legend toggles), HTML views for failure types, case studies and reworded questions, a run menu, a problem panel (click any problem in any chart) and light/dark mode. Took the black-and-white look with one red accent from the template. It also wrote `export_for_web.py`, which turns a run folder from Drive into the website files using only the standard library, and `tools/make_demo_data.py` for the demo data. It added a "Website" section to the README. Changed two things from its own plan: Plotly and the font are copied into the repo instead of loaded from a CDN, so the page makes no outside requests; and the demo data comes from a separate script instead of a `--demo` option. Opened the site in a headless browser, looked at the screenshots and fixed what it saw: bars wider than intended, overlapping labels, large empty spaces, horizontal scrolling on narrow screens. Found one serious bug: the `.gitignore` rule `data/` also matched `docs/data/`, so the site data would never have been committed. It confirmed this with `git check-ignore` and changed the rule to `/data/` | **Accepted**; committed as `5868116` "First iteration website". The exporter was only tested on a made-up run folder in the notebook format, not on a real run (see section 3) |
| 3 | 2026-12-03 | "Please now create the AI_INTERACTION_RECORD_PHASE2.md" | Wrote this file from the session transcript, in the format of the Phase I record | _TODO_ |
| … | _TODO_ | | | |

## 2. How AI suggestions affected design decisions

- **Static site in `docs/` on `main`, no framework and no build step.** The brief allowed a framework with a deploy
  workflow; the AI chose plain HTML, CSS and JavaScript, so there is nothing that can fail on GitHub. Pages serves the
  folder as it is.
- **Site data in `docs/data/`, not `data/`.** The root `data/` holds the raw runs and is ignored by Git. The AI also
  narrowed that rule to `/data/`. Without this change the site would have gone online with no data.
- **No outside requests.** Plotly (the smaller bundle with scatter, bar, box and heatmap charts only) and the font are
  stored in the repo. The site works offline and cannot break when a CDN changes. The trade-off: Plotly has to be
  updated by hand, and chart types outside that bundle are not available.
- **One folder per run, listed in `runs.json`.** Several runs can sit side by side, and the run menu switches between
  them. A section whose data a run does not have shows a short note instead of an empty chart.
- **Demo data shaped like run_4.** This was the AI's choice, because our answer did not pick an option. It copies
  the real outcomes, answers, failure labels, case studies and reworded questions of run_4; all other numbers are made
  up. Because it looks real, the page shows a banner, and the demo data must be replaced before the site is shown to
  anyone.
- **Demo data and real exports use the same writer** (`write_bundle`), so the files cannot end up in different formats.
- **The exporter calculates the notebooks' measures again in plain Python** (outcome, repetition, hesitation words,
  where the correct number first appears). If a notebook changes one of these definitions, `export_for_web.py` must
  change too.
- **Chart rules from Phase I carried over.** Outcome colours always come with a symbol (✓ ✗ …), and each model keeps
  its colour in every chart. The AI checked the colours with a colour-blindness script. Chart titles and captions
  (counts, correlations, the sign test) are computed from the selected run, so they cannot claim something the data
  does not show, which was a failure pattern in Phase I. Only the research goal, hypothesis and Findings are fixed
  text, and they describe run_4.
- **New ways to read the results**, which were not in the notebooks: a scatter explorer where the reader picks both
  axes (instead of the static pair plot), a panel that opens any problem from any chart (question, answers, measures)
  and a table view under several charts.

## 3. Checks still open for the team

- _TODO_: Export the real run_4 with `export_for_web.py` and compare the numbers on the site with notebook 03. The
  exporter has only been tested on a made-up run folder.
- _TODO_: After the first real export, delete `docs/data/runs/demo_*`; the demo banner then disappears.
- _TODO_: Until the real export, the question texts in the demo data are placeholders. The AI wrote the case-study
  questions #4, #7, #12 and #37 from memory, so they may not match GSM8K word for word.
- _TODO_: The research goal, hypothesis and Findings text in [`docs/index.html`](docs/index.html) were written by the AI
  from the notebooks. Check them against notebook 03 and the presentation.
- _TODO_: Check the site on a real phone. The AI could only test down to about 520 px wide in a headless browser.
