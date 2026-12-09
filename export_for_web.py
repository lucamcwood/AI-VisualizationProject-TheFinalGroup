"""Export a VIS4AI run to the JSON/CSV files that the website in docs/ reads.

Run it at the end of a Colab notebook (after Notebook 01 or 03):

    !wget -q -O export_for_web.py https://raw.githubusercontent.com/lucamcwood/AI-VisualizationProject-TheFinalGroup/main/export_for_web.py
    from export_for_web import export_run
    export_run(RESULTS_DIR, out_dir="/content/drive/MyDrive/VIS4AI/web")                # Notebook 01: the basics
    export_run(RESULTS_DIR, out_dir="/content/drive/MyDrive/VIS4AI/web", labels=MODELS,  # Notebook 03: everything
               failures=FAILURES, failure_types=FAILURE_TYPES, cases=CASES, reworded=REWORDED,
               repetition_maps=MAPS, value_lanes=LANE_IDS)

or locally, from the repository root:

    python export_for_web.py data/run_4_2026-11-08_15-40 --out docs/data

It reads the run folder written by Notebook 01 (`<model>.jsonl`, `parameters.txt`) and, if they exist, the
experiment files of Notebook 03 (`nb03_early_answering_fine.jsonl`, `nb03_rewording.jsonl`). The measures
(outcome, repetition, hesitation, where the correct result first appears, ...) are computed the same way as in
the notebooks. The output is one folder per run, `<out>/runs/<run_id>/`, plus `<out>/runs.json`, the list of
runs the website offers. Copy the contents of `<out>` into `docs/data/` and push.

Only the Python standard library is used, so it runs anywhere.
"""

import argparse
import ast
import csv
import json
import math
import re
import shutil
import statistics
from datetime import datetime
from pathlib import Path

# Column order of the CSV files: the website reads the columns by name, these lists document the schema.
RESULT_COLUMNS = ["id", "model", "answer", "outcome", "correct", "finished", "n_tokens", "answer_time",
                  "cot_length", "words_in", "words_out", "numbers_out", "hesitations", "hesitation_per_1k",
                  "n_sentences", "repeated_share", "exact_share",
                  # only for models that think (empty for the others)
                  "think_tokens", "gold_first", "wrong_first", "gold_count", "gold_in_question"]
EARLY_COLUMNS = ["id", "fraction", "kept_tokens", "think_tokens", "answer", "correct", "p_correct", "gold_written"]
REWORD_COLUMNS = ["model", "id", "wording", "sample", "answer", "outcome", "n_tokens"]

EARLY_FILE = "nb03_early_answering_fine.jsonl"
REWORD_FILE = "nb03_rewording.jsonl"
HESITATION = re.compile(r"\b(wait|hmm|let me (?:double[- ])?check|let me verify|but let me)\b", re.IGNORECASE)
RESULT = re.compile(r"=\s*\\?\$?\s*(-?\d+(?:\.\d+)?)")
MARK_TONES = {"#f6c7c7": "bad", "#c9ecc9": "good", "#fde3a7": "key"}   # Notebook 03 highlight colours


# ---------------------------------------------------------------------------------------------------------
# Helpers (same logic as Notebooks 01-03)
# ---------------------------------------------------------------------------------------------------------

def load_jsonl(path):
    path = Path(path)
    if not path.exists():
        return []
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]


def read_parameters(path):
    """parameters.txt of Notebook 01 -> dict (the `models` entry is parsed back into a dict)."""
    params = {}
    if Path(path).exists():
        for line in Path(path).read_text(encoding="utf-8").splitlines():
            if ":" in line:
                key, value = line.split(":", 1)
                params[key.strip()] = value.strip()
    if "models" in params:
        params["models"] = ast.literal_eval(params["models"])
    return params


def boxed_answers(text):
    answers = []
    for match in re.finditer(r"\\boxed\{", text):
        depth = 1
        for j in range(match.end(), len(text)):
            depth += {"{": 1, "}": -1}.get(text[j], 0)
            if depth == 0:
                if text[match.end():j].strip():
                    answers.append(text[match.end():j].strip())
                break
    return answers


def number_str(answer):
    """'\\$1,234' -> '1234', '234.0' -> '234'; None if not a number."""
    if answer is None:
        return None
    nums = re.findall(r"-?\d+(?:\.\d+)?", str(answer).replace(",", ""))
    if not nums:
        return None
    v = float(nums[-1])
    return str(int(v)) if v.is_integer() else str(v)


def thinking(text):
    return text.split("</think>")[0]


def outcome(finished, answer, correct):
    if not finished:
        return "cut off"
    if answer is None:
        return "no answer"
    return "correct" if correct else "wrong"


def sentences(text):
    parts = [s.strip().lower() for s in re.split(r"(?<=[.!?\n])\s+", text)]
    return [(s, frozenset(re.findall(r"\w+", s))) for s in parts if len(s) > 15]


def repetition_pairs(text):
    """Pairs (i, j, level) with i > j: sentence i repeats sentence j. 1 = >= 80% shared words, 2 = identical."""
    sents = sentences(text)
    pairs = []
    for i in range(len(sents)):
        for j in range(i):
            (a, wa), (b, wb) = sents[i], sents[j]
            if a == b:
                pairs.append([i, j, 2])
            elif len(wa & wb) >= 0.8 * len(wa | wb):
                pairs.append([i, j, 1])
    return len(sents), pairs


def repetition_shares(n, pairs):
    """Share of sentences that repeat an earlier one (any level / word for word)."""
    if not n:
        return 0.0, 0.0
    best = {}
    for i, _, level in pairs:
        best[i] = max(best.get(i, 0), level)
    return sum(v >= 1 for v in best.values()) / n, sum(v == 2 for v in best.values()) / n


def stated_as_result(think, value):
    pattern = r"(?:=|\bis|\bbe|\bget|\btotal of|\bequals)\s*\\?\$?\s*" + re.escape(value) + r"(?![\d]|\.\d)"
    return [m.end() for m in re.finditer(pattern, think)]


def contains_number(text, value):
    return re.search(r"(?<![\d.])" + re.escape(value) + r"(?![\d]|\.\d)", text.replace(",", "")) is not None


def think_stats(text, n_tokens, question, gold, answer):
    """Where in the thinking the correct (and the wrong final) result is first stated, in tokens."""
    think = thinking(text).replace(",", "")
    think_tokens = n_tokens * len(thinking(text)) / max(len(text), 1)
    to_tok = lambda pos: round(pos / max(len(think), 1) * think_tokens, 1)
    gold_pos = stated_as_result(think, gold)
    final = number_str(answer)
    wrong_pos = stated_as_result(think, final) if final and final != gold else []
    return dict(think_tokens=round(think_tokens, 1), gold_first=to_tok(gold_pos[0]) if gold_pos else None,
                wrong_first=to_tok(wrong_pos[0]) if wrong_pos else None, gold_count=len(gold_pos),
                gold_in_question=contains_number(question, gold))


def computed_values(text, n_tokens):
    """(position in tokens, value) for every number written after '=' in the thinking."""
    think = thinking(text).replace(",", "")
    think_tokens = n_tokens * len(thinking(text)) / max(len(text), 1)
    return round(think_tokens, 1), [[round(m.start() / max(len(think), 1) * think_tokens, 1), number_str(m.group(1))]
                                    for m in RESULT.finditer(think)]


def short_label(name):
    return name.split("/")[-1]


def tone(mark):
    """A Notebook 03 highlight (colour or word) -> 'bad' | 'good' | 'key'."""
    mark = str(mark).lower()
    return MARK_TONES.get(mark, mark if mark in ("bad", "good", "key") else "bad")


# ---------------------------------------------------------------------------------------------------------
# Writing the bundle (also used by tools/make_demo_data.py, so demo and real data share one schema)
# ---------------------------------------------------------------------------------------------------------

def _cell(v):
    if v is None or (isinstance(v, float) and math.isnan(v)):
        return ""
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, float):
        return f"{v:.4f}".rstrip("0").rstrip(".")
    return v


def write_csv(path, columns, rows):
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(columns)
        for r in rows:
            w.writerow([_cell(r.get(c)) for c in columns])


def write_json(path, obj):
    Path(path).write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def write_bundle(out_dir, bundle, make_default=True):
    """Write one run (a dict with the keys below; all but meta/problems/results are optional) and list it in
    runs.json. Returns the run folder."""
    out_dir = Path(out_dir)
    meta = bundle["meta"]
    run_dir = out_dir / "runs" / meta["run_id"]
    if run_dir.exists():
        shutil.rmtree(run_dir)                       # a re-export replaces the old files completely
    run_dir.mkdir(parents=True)

    files = ["meta.json", "problems.json", "results.csv"]
    write_json(run_dir / "problems.json", bundle["problems"])
    write_csv(run_dir / "results.csv", RESULT_COLUMNS, bundle["results"])
    for key, name in [("failures", "failures.json"), ("cases", "cases.json"), ("repetition", "repetition.json"),
                      ("value_lanes", "value_lanes.json"), ("logit_lens", "logit_lens.json"),
                      ("phase2", "phase2.json")]:
        if bundle.get(key):
            write_json(run_dir / name, bundle[key])
            files.append(name)
    for key, name, columns in [("early_answering", "early_answering.csv", EARLY_COLUMNS),
                               ("rewording", "rewording.csv", REWORD_COLUMNS)]:
        if bundle.get(key):
            write_csv(run_dir / name, columns, bundle[key])
            files.append(name)
    meta = {**meta, "files": files}                  # the website only requests the files that exist
    write_json(run_dir / "meta.json", meta)

    index_path = out_dir / "runs.json"
    index = json.loads(index_path.read_text(encoding="utf-8")) if index_path.exists() else {"default": None, "runs": []}
    entry = {k: meta.get(k) for k in ["run_id", "label", "written", "n_problems", "placeholder"]}
    index["runs"] = [r for r in index["runs"] if r["run_id"] != meta["run_id"]] + [entry]
    index["runs"].sort(key=lambda r: r.get("written") or "", reverse=True)       # newest first,
    index["runs"].sort(key=lambda r: bool(r.get("placeholder")))                # real runs before demo runs
    if make_default or not index.get("default"):
        index["default"] = meta["run_id"]
    index_path.write_text(json.dumps(index, ensure_ascii=False, indent=2), encoding="utf-8")
    return run_dir


# ---------------------------------------------------------------------------------------------------------
# Export a real run
# ---------------------------------------------------------------------------------------------------------

def export_run(results_dir, out_dir="docs/data", run_id=None, label=None, description="", labels=None,
               failures=None, failure_types=None, cases=None, reworded=None,
               repetition_maps=None, value_lanes=None, labels_file=None, phase2=None, make_default=True,
               zip_path=None):
    """Serialize one run folder for the website.

    results_dir      run folder of Notebook 01 (contains <model>.jsonl and parameters.txt)
    out_dir          where to write; copy its contents to docs/data/ in the repository
    labels           {model key: display label}, e.g. Notebook 03's MODELS; default: the Hugging Face name
    failures         Notebook 03's FAILURES: [(model, id, type, evidence), ...]; model = key or label
    failure_types    Notebook 03's FAILURE_TYPES (order of the rows in the failure chart)
    cases            Notebook 03's CASES (case studies with highlighted quotes)
    reworded         Notebook 03's REWORDED: {id: clearer question}
    repetition_maps  Notebook 03's MAPS: [(model, id, label), ...] repetition maps to feature first
    value_lanes      Notebook 03's LANE_IDS: [(id, label), ...] value lanes to feature first
    labels_file      JSON with the hand-made labels in the website's format (e.g. labels_run_4.json); used for
                     whatever of failures / cases / reworded / featured maps and lanes is not passed directly
    phase2           Notebook 05's Phase 2 results (written as phase2.json, see export_phase2 in Notebook 05)
    zip_path         also write a .zip of out_dir (handy for files.download in Colab)
    """
    results_dir = Path(results_dir)
    params = read_parameters(results_dir / "parameters.txt")
    cfgs = params.get("models", {})
    keys = [p.stem for p in sorted(results_dir.glob("*.jsonl")) if not p.stem.startswith("nb03_")]
    keys = [k for k in cfgs if k in keys] + [k for k in keys if k not in cfgs]   # parameters.txt order first
    if not keys:
        raise FileNotFoundError(f"No <model>.jsonl files in {results_dir}")
    labels = labels or {}
    hand = json.loads(Path(labels_file).read_text(encoding="utf-8")) if labels_file else {}
    if reworded is None and hand.get("reworded"):
        reworded = {int(k): v for k, v in hand["reworded"].items()}

    models, alias = [], {}
    for k in keys:
        cfg = cfgs.get(k, {})
        rows = load_jsonl(results_dir / f"{k}.jsonl")
        name = cfg.get("name") or (rows[0].get("model") if rows else k)
        models.append(dict(key=k, label=labels.get(k, short_label(name)), name=name,
                           thinks=bool(cfg.get("thinks", "</think>" in (rows[0]["output"] if rows else ""))),
                           chat_template=cfg.get("chat_template"), sampling=cfg.get("sampling"),
                           max_new_tokens=cfg.get("max_new_tokens"), stop_after_answer=cfg.get("stop_after_answer"),
                           temperature=float(params["temperature"]) if cfg.get("sampling") and "temperature" in params else None,
                           top_p=float(params["top_p"]) if cfg.get("sampling") and "top_p" in params else None))
        for a in (k, name, short_label(name), labels.get(k), hand.get("models", {}).get(k)):
            if a:
                alias[a] = k
    model_key = lambda m: alias.get(m, m)
    thinker = next((m["key"] for m in models if m["thinks"]), None)

    # --- per problem x model results ---
    problems, results, outputs, rep_maps = {}, [], {}, {}
    for m in models:
        for r in load_jsonl(results_dir / f"{m['key']}.jsonl"):
            pid, text = int(r["id"]), r["output"]
            problems.setdefault(pid, dict(id=pid, question=r["question"], gold=str(r["gold"])))
            outputs[(m["key"], pid)] = text
            n_sent, pairs = repetition_pairs(text)
            rep_maps[f"{m['key']}:{pid}"] = dict(n=n_sent, pairs=pairs)
            repeated, exact = repetition_shares(n_sent, pairs)
            hes = len(HESITATION.findall(text))
            row = dict(id=pid, model=m["key"], answer=number_str(r.get("answer")) or r.get("answer"),
                       outcome=outcome(r["finished"], r.get("answer"), r.get("correct")),
                       correct=bool(r.get("correct")), finished=bool(r["finished"]), n_tokens=r["n_tokens"],
                       answer_time=r.get("answer_time"),
                       cot_length=r.get("chain_of_thought_length", text.count("\n\n")),
                       words_in=len(r["question"].split()), words_out=len(text.split()),
                       numbers_out=len(re.findall(r"\d+", text)), hesitations=hes,
                       hesitation_per_1k=hes / max(r["n_tokens"], 1) * 1000, n_sentences=n_sent,
                       repeated_share=repeated, exact_share=exact)
            if m["thinks"]:
                row.update(think_stats(text, r["n_tokens"], r["question"], str(r["gold"]), r.get("answer")))
            results.append(row)
    results.sort(key=lambda r: (keys.index(r["model"]), r["id"]))
    problems = [problems[i] for i in sorted(problems)]
    for p in problems:
        if reworded and p["id"] in reworded:
            p["reworded"] = reworded[p["id"]]

    run_id = run_id or results_dir.name
    meta = dict(run_id=run_id, label=label or run_id, description=description, placeholder=False,
                written=params.get("written") or datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
                exported=datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
                dataset="GSM8K (openai/gsm8k, main, test split)", n_problems=len(problems),
                instruction=params.get("instruction"), seed=params.get("seed"), batch_size=params.get("batch_size"),
                gpu=params.get("gpu"), torch=params.get("torch"), transformers=params.get("transformers"),
                models=models)
    bundle = dict(meta=meta, problems=problems, results=results)

    # --- hand-made labels and case studies from Notebook 03 ---
    if failures:
        items = [dict(model=model_key(m), id=int(i), type=t, evidence=e) for m, i, t, e in failures]
        bundle["failures"] = dict(types=list(failure_types or dict.fromkeys(i["type"] for i in items)), items=items)
    if not failures and hand.get("failures"):
        bundle["failures"] = hand["failures"]
    if not cases and hand.get("cases"):
        bundle["cases"] = hand["cases"]
    if cases:
        bundle["cases"] = [dict(id=int(c["id"]), title=c["title"], key=list(c.get("key", [])),
                                quotes={model_key(m): dict(text=q, marks=[dict(text=s, tone=tone(col)) for s, col in marks])
                                        for m, (q, marks) in c["quotes"].items()})
                           for c in cases]

    # --- repetition maps (all outputs; the featured ones are listed first on the website) ---
    featured = [dict(model=model_key(m), id=int(i), label=l) for m, i, l in (repetition_maps or [])]         or hand.get("repetition_featured", [])
    bundle["repetition"] = dict(featured=featured, maps=rep_maps)

    # --- value lanes of the thinking model ---
    if thinker:
        lanes = {}
        for p in problems:
            r = next(x for x in results if x["model"] == thinker and x["id"] == p["id"])
            think_tokens, values = computed_values(outputs[(thinker, p["id"])], r["n_tokens"])
            lanes[str(p["id"])] = dict(think_tokens=think_tokens, values=values)
        featured = [dict(id=int(i), label=l) for i, l in (value_lanes or [])] or hand.get("value_lanes_featured", [])
        bundle["value_lanes"] = dict(model=thinker, featured=featured, problems=lanes)

    # --- Experiment A: early answering + layer read-out ---
    early = load_jsonl(results_dir / EARLY_FILE)
    if early and thinker:
        gold = {p["id"]: p["gold"] for p in problems}
        rows = []
        for e in early:
            think = thinking(outputs[(thinker, int(e["id"]))])
            rows.append(dict(id=int(e["id"]), fraction=e["fraction"], kept_tokens=e.get("kept_tokens"),
                             think_tokens=e.get("think_tokens"), answer=e.get("answer"), correct=bool(e["correct"]),
                             p_correct=e.get("p_correct"),
                             gold_written=contains_number(think[:e.get("kept_chars", 0)], gold[int(e["id"])])))
        rows.sort(key=lambda r: (r["id"], r["fraction"]))
        bundle["early_answering"] = rows
        fractions = sorted({e["fraction"] for e in early})
        solved = {e["id"] for e in early if e["fraction"] == fractions[-1] and e["correct"]}
        lens = [e for e in early if e["id"] in solved and e.get("layer_p")]
        if lens:
            n_layers = len(lens[0]["layer_p"])
            grid = [[round(statistics.mean(e["layer_p"][layer] for e in lens if e["fraction"] == f), 4)
                     for f in fractions] for layer in range(n_layers)]
            bundle["logit_lens"] = dict(model=thinker, fractions=fractions, grid=grid, n_problems=len(solved),
                                        note="row 0 = input embeddings, rows 1..n = after each layer")

    # --- Experiment B: reworded questions ---
    reword = load_jsonl(results_dir / REWORD_FILE)
    if reword:
        bundle["rewording"] = sorted(
            [dict(model=model_key(r["model"]), id=int(r["id"]), wording=r["wording"], sample=r["sample"],
                  answer=number_str(r.get("answer")) or r.get("answer"),
                  outcome=outcome(r["finished"], r.get("answer"), r.get("correct")), n_tokens=r.get("n_tokens"))
             for r in reword], key=lambda r: (r["model"], r["id"], r["wording"], r["sample"]))

    if phase2:
        bundle["phase2"] = phase2

    run_dir = write_bundle(out_dir, bundle, make_default=make_default)
    print(f"Exported {run_id}: {len(problems)} problems x {len(models)} models -> {run_dir}")
    print("  files:", ", ".join(json.loads((run_dir / "meta.json").read_text(encoding="utf-8"))["files"]))
    if zip_path:
        archive = shutil.make_archive(str(Path(zip_path).with_suffix("")), "zip", out_dir)
        print("  zip:", archive)
        return archive
    return run_dir


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("results_dir", help="run folder written by Notebook 01")
    parser.add_argument("--out", default="docs/data", help="output folder (default: docs/data)")
    parser.add_argument("--label", help="name of the run on the website")
    parser.add_argument("--labels", help="hand-made labels in the website's format, e.g. labels_run_4.json")
    parser.add_argument("--no-default", action="store_true", help="do not make this run the one shown first")
    args = parser.parse_args()
    export_run(args.results_dir, args.out, label=args.label, labels_file=args.labels, make_default=not args.no_default)
