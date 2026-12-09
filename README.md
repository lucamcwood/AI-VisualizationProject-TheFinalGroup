# AI-VisualizationProject-TheFinalGroup
Can a small reasoning model solve grade-school math problems?

## Notebooks

| # | Notebook | What it does |
|---|----------|--------------|
| 01 | [`phase00_setup.ipynb`](notebooks/phase00_setup.ipynb) [![Open in Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/lucamcwood/AI-VisualizationProject-TheFinalGroup/blob/main/notebooks/phase00_setup.ipynb) | Setup + first run: both models (DeepSeek-R1-Distill-Qwen-1.5B and Qwen2.5-Math-1.5B) answer the same GSM8K problems. Runs on a free Colab T4, saves answers to Google Drive and resumes after disconnects. |
| 02 | [`phase01_without_AI.ipynb`](notebooks/phase01_without_AI.ipynb) [![Open in Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/lucamcwood/AI-VisualizationProject-TheFinalGroup/blob/main/notebooks/phase01_without_AI.ipynb) | Load experiment results from Google Drive and generates the visualizations of the subgroup that did not use AI. |
| 03 | [`phase01_with_AI.ipynb`](notebooks/phase01_with_AI.ipynb) [![Open in Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/lucamcwood/AI-VisualizationProject-TheFinalGroup/blob/main/notebooks/phase01_with_AI.ipynb) | Visualizations of the AI-aided subgroup: where the two models fail and why (failure types, repetition maps, case studies), what R1's long thinking does (answer timeline), and two experiments (early answering with the model's confidence and a layer read-out, reworded questions). Reads the run from Google Drive (Colab) or from `data/` (locally). |
| 04 | [`phase02_without_AI.ipynb`](notebooks/phase02_without_AI.ipynb) [![Open in Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/lucamcwood/AI-VisualizationProject-TheFinalGroup/blob/main/notebooks/phase02_without_AI.ipynb) | Phase 2 (what did the models learn?): compares the hidden states of R1 and Qwen layer by layer (CKA) to show in which layers reasoning training changed the model. |
| 05 | [`phase02_with_AI.ipynb`](notebooks/phase02_with_AI.ipynb) [![Open in Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/lucamcwood/AI-VisualizationProject-TheFinalGroup/blob/main/notebooks/phase02_with_AI.ipynb) | Phase 2 of the AI-aided pair (when does the answer become detectable?): replays the saved answers through both models and reads every layer (logit lens, last-layer paths, a linear probe, the probability of the whole correct number, uncertainty around restarts, Qwen reading R1's thinking). Only `RUN` needs to be set; its appendix exports the run for the website. |

## Website

An interactive version of the results lives in [`docs/`](docs/) and is served by GitHub Pages at
**<https://lucamcwood.github.io/AI-VisualizationProject-TheFinalGroup/>**.
It is a static site (HTML, CSS, JavaScript, a vendored copy of Plotly.js), with no build step, no backend and no external
requests. Every chart reads JSON/CSV files from [`docs/data/`](docs/data/).

> The site currently shows **demo data** (a banner says so, and every chart built on synthetic numbers is tagged
> "synthetic data"). `demo_run_4` copies only the outcomes, answers, failure labels, case studies and rewording results
> of run_4; all other numbers in it are synthetic. Section 07 (Phase 2) shows no demo data at all. Replace the demo with
> the real run as described below (Notebook 05's appendix does it in one step).

### Enable GitHub Pages (once)

1. Push `main` with the `docs/` folder.
2. On GitHub: **Settings → Pages → Build and deployment → Source: Deploy from a branch**.
3. Branch: **`main`**, folder: **`/docs`** → **Save**. After about a minute the site is live at the URL above.
   Every later push to `main` updates it automatically.

### Preview locally

Browsers block data files opened straight from disk, so serve the folder:

```bash
python -m http.server -d docs 8000      # then open http://localhost:8000
```

### Update the site with new Colab results

1. **Export.** Easiest: run the **appendix of Notebook 05** (after all its sections). It exports Phase 1 (outcomes,
   metrics, repetition, value lanes, Notebook 03's experiments if their files are in the run folder), the hand-made
   labels of run_4 from [`labels_run_4.json`](labels_run_4.json) and the Phase 2 results (`phase2.json`), and offers
   `web.zip` for download (Colab downloads `export_for_web.py` and `labels_run_4.json` from GitHub, so push them first).
   Or add one cell at the end of another Colab notebook:
   ```python
   !wget -q -O export_for_web.py https://raw.githubusercontent.com/lucamcwood/AI-VisualizationProject-TheFinalGroup/main/export_for_web.py
   from export_for_web import export_run
   from google.colab import files

   # Notebook 01 (basics: outcomes, metrics, repetition, value lanes):
   zip_file = export_run(RESULTS_DIR, out_dir="/content/web", zip_path="/content/web.zip")

   # Notebook 03 (everything, including failure labels, case studies and both experiments):
   zip_file = export_run(RESULTS_DIR, out_dir="/content/web", zip_path="/content/web.zip", labels=MODELS,
                         failures=FAILURES, failure_types=FAILURE_TYPES, cases=CASES, reworded=REWORDED,
                         repetition_maps=MAPS, value_lanes=LANE_IDS)
   files.download(zip_file)
   ```
   Or locally, with the run folder copied to `data/`: `python export_for_web.py data/run_4_2026-11-08_15-40 --out docs/data`.
2. **Copy.** Unzip `web.zip` into `docs/data/`. It adds `docs/data/runs/<run_id>/` and updates `docs/data/runs.json`.
   The first time, delete the demo folders `docs/data/runs/demo_*` (and their entries in `runs.json`, if any are left).
3. **Check and push.** Preview locally, then `git add docs/data && git commit -m "Add run_X to the website" && git push`.

Several runs can live side by side; the run menu in the header switches between them (`?run=<run_id>` links to one,
`?problem=12` opens a problem). The newest export becomes the default (`make_default=False` keeps the current one).
The written text (research goal, takeaways, findings) is plain HTML in [`docs/index.html`](docs/index.html); the numbers
in chart titles and captions are computed from the data.

### Data files (`docs/data/runs/<run_id>/`)

| File | Content | Written from |
|---|---|---|
| `meta.json` | run settings, models, which optional files exist | `parameters.txt` |
| `problems.json` | id, question, gold answer (+ reworded question) | `<model>.jsonl` |
| `results.csv` | one row per problem × model: outcome, tokens, time, CoT length, words, numbers, hesitation, repetition, and for the thinking model where the correct result first appears | `<model>.jsonl` |
| `repetition.json` | sentence-repetition pairs of every output | `<model>.jsonl` |
| `value_lanes.json` | every number written after `=` in the thinking | `<model>.jsonl` |
| `failures.json`, `cases.json` | failure labels, case studies (optional) | Notebook 03 `FAILURES`, `CASES` |
| `early_answering.csv`, `logit_lens.json` | Experiment A (optional) | `nb03_early_answering_fine.jsonl` |
| `rewording.csv` | Experiment B (optional) | `nb03_rewording.jsonl` |
| `phase2.json` | Phase 2, section 07 (optional): logit lens, paths, probe, whole-number probability, uncertainty, R1 vs. Qwen | Notebook 05 (`nb05_replay/`) |

Sections whose optional files are missing show a short note instead of a chart. `tools/make_demo_data.py` regenerates
the demo data through the same writer, so it always matches this schema.

## Phase 1 (Vis4AI) - How does the model behave?

Goal: Design a visualization that helps you observe patterns in what goes in and what comes out.

| Sub-group | Names | Used AI |
|-----------|-------|---------|
| 01 | Dal Bosco, Bhattarai | NO |
| 02 | Lehrner, Kühberger | YES |

## AI usage

The use of generative AI is documented in these files:
- [`ai-interactions/phase1_ai_interactions.md`](ai-interactions/phase1_ai_interactions.md): AI interaction record for Phase I (AI-aided: Lehrner, Kühberger) (prompts, suggestions, what was accepted or changed and why)
- [`ai-interactions/phase2_ai_interactions.md`](ai-interactions/phase2_ai_interactions.md): AI interaction record for Phase II, the website (AI-aided: Dal Bosco, Bhattarai)
- [`ai_reflection_midpoint.md`](ai_reflection_midpoint.md): reflection on GenAI usage in Phase I (failure patterns, best practices)


## To do / Brainstorm ideas
 
### Visualization plots
 - Deeper dive in the false answers:
   - Are the two models making mistakes in the same questions or different ones?
   - Do the questions that cannot answered have something in common?
   - Can we engineer difficult questions that cannot be answered?

 - Deeper dive on chain of thought concept:
   - Can we somehow visulize the trajectories?
   - Can we prove that the model is really reasonikg other than counting the answer length?
   - Can we visualize the embeddings?

- Deeper dive on prompting
   - Can we somehow improve the model performance by prompting (asking please, being rude, ask to answer fast)
