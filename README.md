# AI-VisualizationProject-TheFinalGroup
What does reasoning training change in a small language model that solves grade-school math problems?

## Team and pairs

| Phase | With AI | Without AI |
|-------|---------|------------|
| Phase I: how do the models behave? | Adrian Lehrner, Christian Kühberger | Luca Dal Bosco, Nikesh Bhattarai |
| Phase II: what happens inside the models? | Luca Dal Bosco, Nikesh Bhattarai | Adrian Lehrner, Christian Kühberger |

The pairs switched roles after Phase I. Student IDs are in [`team-info.json`](team-info.json), the workload split in
[`workload.json`](workload.json).

## Task

We compare two language models of the same size that differ only in reasoning training. Both solve the same math word
problems:

- **Input:** a grade-school math word problem as text, followed by the instruction *"Please reason step by step, and
  put your final answer within \boxed{}."*
- **Output:** a written solution that ends with the final number in `\boxed{}`. An answer counts as correct if this
  number equals the gold answer. If a model hits its token limit before writing `\boxed{}`, the answer counts as
  *cut off*.

Example: *"Janet's ducks lay 16 eggs per day. She eats three for breakfast every morning and bakes muffins for her
friends every day with four. She sells the remainder at the farmers' market daily for $2 per fresh duck egg. How much
in dollars does she make every day at the farmers' market?"* → both models answer **18** (correct).

- **Phase I** looks at what goes in and what comes out: accuracy, answer length, where and why the models fail, when
  the reasoning model has its answer, and whether clearer wording helps.
- **Phase II** looks inside the models: hidden states and layers. In which layers did reasoning training change the
  model, and when does the correct answer become readable inside it?

## Models

| Model | Hugging Face ID | Type | Generation settings |
|-------|-----------------|------|---------------------|
| DeepSeek-R1-Distill-Qwen-1.5B ("R1") | [`deepseek-ai/DeepSeek-R1-Distill-Qwen-1.5B`](https://huggingface.co/deepseek-ai/DeepSeek-R1-Distill-Qwen-1.5B) | Reasoning model: a Qwen2.5-Math-1.5B fine-tuned on reasoning traces of DeepSeek-R1. It thinks at length before answering | chat template, sampling (temperature 0.6, top-p 0.95), up to 8,192 new tokens |
| Qwen2.5-Math-1.5B ("Qwen") | [`Qwen/Qwen2.5-Math-1.5B`](https://huggingface.co/Qwen/Qwen2.5-Math-1.5B) | Non-reasoning math base model: writes short, textbook-style solutions | plain-text prompt (it is a base model and has no chat template), greedy decoding, up to 2,048 new tokens, stopped after its first `\boxed{}` |

Each model is prompted the way it works best. Because R1 is Qwen plus reasoning training, the differences between the
two models show the effect of that training.

## Dataset

- **[GSM8K](https://huggingface.co/datasets/openai/gsm8k)** (`openai/gsm8k`, config `main`, test split): the first
  50 problems, with the gold answer taken from the text after `####`.
- **Reworded questions:** five failed problems whose question was misread or ambiguous, rewritten by us more clearly
  with the same correct answer. They are used in the rewording experiment (Experiment B) of Notebook 03.
- All analyses use **run_4** (seed 42, Colab Tesla T4, 2026-11-08). Its results are on Google Drive and, exported, in
  [`docs/data/runs/run_4_2026-11-08_15-40/`](docs/data/runs/run_4_2026-11-08_15-40/).

## Repository structure

```
.
├── README.md                       this file
├── notebooks/
│   ├── phase00_setup.ipynb         shared: runs both models on GSM8K and saves the answers
│   ├── phase01_without_AI.ipynb    Phase I, without AI   (Dal Bosco, Bhattarai)
│   ├── phase01_with_AI.ipynb       Phase I, with AI      (Lehrner, Kühberger)
│   ├── phase02_without_AI.ipynb    Phase II, without AI  (Lehrner, Kühberger)
│   └── phase02_with_AI.ipynb       Phase II, with AI     (Dal Bosco, Bhattarai)
├── docs/                           Phase II, with AI: interactive website (GitHub Pages)
│   ├── index.html, assets/         page, styles, charts (Plotly.js stored in the repo)
│   └── data/                       exported run data the website reads
├── export_for_web.py               Phase II, with AI: exports a run folder to docs/data/
├── labels_run_4.json               failure labels and case studies of run_4, used by the export
├── tools/make_demo_data.py         Phase II, with AI: writes synthetic demo data for the website
├── ai-interactions/
│   ├── phase1_ai_interactions.md   GenAI record, Phase I (Lehrner, Kühberger)
│   └── phase2_ai_interactions.md   GenAI record, Phase II (Dal Bosco, Bhattarai)
├── ai_reflection_midpoint.md       reflection on GenAI use in Phase I
├── VIS4AI_intermediate_results_TheFIinalGroup.pptx   slides of the intermediate presentation
├── VIS4AI_final_results_TheFinalGroup.pptx          slides of the final presentation
├── requirements.txt                Python dependencies
├── team-info.json, workload.json   team members, student IDs, workload
└── LICENSE
```

### Where the code of each phase and pair is

| Phase | Pair | AI | Code |
|-------|------|----|------|
| Setup (both phases) | written in Phase I by Lehrner, Kühberger | yes | [`notebooks/phase00_setup.ipynb`](notebooks/phase00_setup.ipynb) |
| I | Dal Bosco, Bhattarai | no | [`notebooks/phase01_without_AI.ipynb`](notebooks/phase01_without_AI.ipynb) |
| I | Lehrner, Kühberger | yes | [`notebooks/phase01_with_AI.ipynb`](notebooks/phase01_with_AI.ipynb) |
| II | Lehrner, Kühberger | no | [`notebooks/phase02_without_AI.ipynb`](notebooks/phase02_without_AI.ipynb) |
| II | Dal Bosco, Bhattarai | yes | [`notebooks/phase02_with_AI.ipynb`](notebooks/phase02_with_AI.ipynb), the website in [`docs/`](docs/), [`export_for_web.py`](export_for_web.py), [`tools/make_demo_data.py`](tools/make_demo_data.py) |

## Notebooks

| # | Notebook | Pair | What it does |
|---|----------|------|--------------|
| 01 | [`phase00_setup.ipynb`](notebooks/phase00_setup.ipynb) [![Open in Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/lucamcwood/AI-VisualizationProject-TheFinalGroup/blob/main/notebooks/phase00_setup.ipynb) | shared | Setup + run: both models answer the same GSM8K problems. Runs on a free Colab T4, saves answers to Google Drive and resumes after disconnects. |
| 02 | [`phase01_without_AI.ipynb`](notebooks/phase01_without_AI.ipynb) [![Open in Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/lucamcwood/AI-VisualizationProject-TheFinalGroup/blob/main/notebooks/phase01_without_AI.ipynb) | Phase I, without AI | Loads the results from Google Drive and compares the models: accuracy, tokens, time and answer length by outcome (matplotlib, seaborn). |
| 03 | [`phase01_with_AI.ipynb`](notebooks/phase01_with_AI.ipynb) [![Open in Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/lucamcwood/AI-VisualizationProject-TheFinalGroup/blob/main/notebooks/phase01_with_AI.ipynb) | Phase I, with AI | Where the two models fail and why (failure types, repetition maps, case studies), what R1's long thinking does (answer timeline), and two experiments (early answering with the model's confidence and a layer read-out, reworded questions). Reads the run from Google Drive (Colab) or from `data/` (locally). |
| 04 | [`phase02_without_AI.ipynb`](notebooks/phase02_without_AI.ipynb) [![Open in Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/lucamcwood/AI-VisualizationProject-TheFinalGroup/blob/main/notebooks/phase02_without_AI.ipynb) | Phase II, without AI | Where did reasoning training change the model? Compares the hidden states of R1 and Qwen layer by layer (CKA) and checks with PCA whether the failed questions sit somewhere else. |
| 05 | [`phase02_with_AI.ipynb`](notebooks/phase02_with_AI.ipynb) [![Open in Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/lucamcwood/AI-VisualizationProject-TheFinalGroup/blob/main/notebooks/phase02_with_AI.ipynb) | Phase II, with AI | When does the answer become detectable? Replays the saved answers through both models and reads every layer (logit lens, last-layer paths, a linear probe, the probability of the whole correct number, uncertainty around restarts, Qwen reading R1's thinking). Only `RUN` needs to be set; its appendix exports the run for the website. |

### Run the notebooks

On Google Colab, open a notebook with its badge; it installs what it needs and reads/writes the runs on Google Drive.
Locally:

```bash
pip install -r requirements.txt
jupyter notebook notebooks/
```

Raw runs go to `data/` locally, which is not in Git (`.gitignore`).

## Website

An interactive version of the results lives in [`docs/`](docs/) and is served by GitHub Pages at
**<https://lucamcwood.github.io/AI-VisualizationProject-TheFinalGroup/>**.
It is a static site (HTML, CSS, JavaScript, a copy of Plotly.js stored in the repo), with no build step, no backend and
no external requests. Every chart reads JSON/CSV files from [`docs/data/`](docs/data/). It currently shows the real
**run_4** export, including the Phase II results of Notebook 05.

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

1. **Export.** Easiest: run the **appendix of Notebook 05** (after all its sections). It exports Phase I (outcomes,
   metrics, repetition, value lanes, Notebook 03's experiments if their files are in the run folder), the labels of
   run_4 from [`labels_run_4.json`](labels_run_4.json) and the Phase II results (`phase2.json`), and offers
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
3. **Check and push.** Preview locally, then `git add docs/data && git commit -m "Add run_X to the website" && git push`.

Several runs can live side by side; the run menu in the header switches between them (`?run=<run_id>` links to one,
`?problem=12` opens a problem). The newest export becomes the default (`make_default=False` keeps the current one).
The written text (research goal, takeaways, findings) is plain HTML in [`docs/index.html`](docs/index.html); the numbers
in chart titles and captions are computed from the data. `tools/make_demo_data.py` writes synthetic demo runs through
the same writer (they are marked "demo data" on the page).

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
| `phase2.json` | Phase II, section 07 (optional): logit lens, paths, probe, whole-number probability, uncertainty, R1 vs. Qwen | Notebook 05 (`nb05_replay/`) |

Sections whose optional files are missing show a short note instead of a chart.

## AI usage

The use of generative AI (Claude Code) is documented in:
- [`ai-interactions/phase1_ai_interactions.md`](ai-interactions/phase1_ai_interactions.md): record of the important
  interactions in Phase I (AI-aided: Lehrner, Kühberger): prompts, what the AI suggested, what we accepted or changed and why
- [`ai-interactions/phase2_ai_interactions.md`](ai-interactions/phase2_ai_interactions.md): the same for Phase II
  (AI-aided: Dal Bosco, Bhattarai)
- [`ai_reflection_midpoint.md`](ai_reflection_midpoint.md): reflection on GenAI use in Phase I (failure patterns, best
  practices)
