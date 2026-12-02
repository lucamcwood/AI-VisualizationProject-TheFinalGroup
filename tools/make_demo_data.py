"""Generate the placeholder data in docs/data/, so the website renders before any real export.

    python tools/make_demo_data.py

Two demo runs are written, both flagged `placeholder: true` (the website then shows a "demo data" banner):

* demo_run_4: the gold answers, both models' answers and outcomes, the failure labels, the case studies and the
  reworded questions are those of run_4 (copied from the outputs of Notebooks 01 and 03). Every other number
  (tokens, times, positions in the thinking, repetition, probabilities, layer read-out) is SYNTHETIC, drawn to
  roughly match the summary statistics printed in the notebooks. Most question texts are placeholders.
* demo_seed_7: a fully synthetic second run without the Notebook 03 experiments. It shows the run switcher and
  how the website handles a run that has fewer files.

Run export_for_web.py on a real run folder to replace them (and delete the demo folders from docs/data/runs/).
"""

import math
import random
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from export_for_web import repetition_shares, write_bundle  # noqa: E402

OUT = ROOT / "docs" / "data"
R1, QWEN = "r1-distill", "qwen-math"
FRACTIONS = [round(i / 20, 2) for i in range(21)]

# run_4, Notebook 01 section 6: id, gold, R1 answer, Qwen answer ("x" = wrong, "cut" = cut off)
RUN4 = """0 18 18 18|1 3 3 3|2 70000 70000 70000|3 540 180x 180x|4 20 cut 140x|5 64 64 64|6 260 260 260|7 160 140x 140x
8 45 cut 315x|9 460 460 460|10 366 366 366|11 694 694 716x|12 13 12x 12x|13 18 18 18|14 60 60 60|15 125 125 125
16 230 230 230|17 57500 57500 52500x|18 7 7 7|19 6 6 6|20 15 15 15|21 14 cut cut|22 7 7 7|23 8 8 8|24 26 26 26
25 2 2 2|26 243 243 234x|27 16 16 16|28 25 25 25|29 104 104 104|30 109 109 109|31 80 80 80|32 35 35 35|33 70 70 70
34 23 23 23|35 9 9 9|36 75 75 75|37 2 0x cut|38 10 10 10|39 18 18 18|40 8 8 8|41 200 200 200|42 26 26 26
43 48 48 48|44 20 20 20|45 104 104 104|46 163 163 163|47 800 800 800|48 8 8 8|49 30 30 30"""

QUESTIONS = {
    0: "Janet’s ducks lay 16 eggs per day. She eats three for breakfast every morning and bakes muffins for her friends "
       "every day with four. She sells the remainder at the farmers' market daily for $2 per fresh duck egg. How much in "
       "dollars does she make every day at the farmers' market?",
    3: "James decides to run 3 sprints 3 times a week.  He runs 60 meters each sprint.  How many total meters does he "
       "run a week?",
    4: "Every day, Wendi feeds each of her chickens three cups of mixed chicken feed, containing seeds, mealworms and "
       "vegetables to help keep them healthy.  She gives the chickens their feed in three separate meals. In the "
       "morning, she gives her flock of chickens 15 cups of feed.  In the afternoon, she gives her chickens another 25 "
       "cups of feed.  How many cups of feed does she need to give her chickens in the final meal of the day if the "
       "size of Wendi's flock is 20 chickens?",
    7: "Carla is downloading a 200 GB file. Normally she can download 2 GB/minute, but 40% of the way through the "
       "download, Windows forces a restart to install updates, which takes 20 minutes. Then Carla has to restart the "
       "download from the beginning. How load does it take to download the file?",
    11: "Toula went to the bakery and bought various types of pastries. She bought 3 dozen donuts which cost $68 per "
        "dozen, 2 dozen mini cupcakes which cost $80 per dozen, and 6 dozen mini cheesecakes for $55 per dozen. How "
        "much was the total cost?",
    12: "Carlos is planting a lemon tree. The tree will cost $90 to plant. Each year it will grow 7 lemons, which he "
        "can sell for $1.5 each. It costs $3 a year to water and feed the tree. How many years will it take before he "
        "starts earning money on the lemon tree?",
    37: "John plans to sell all his toys and use the money to buy video games. He has 13 lego sets and he sells them "
        "for $15 each. He ends up buying 8 videogames for $20 each and has $5 left. How many lego sets does he still "
        "have?",
}

REWORDED = {
    3: "James runs 3 sprints per session, and he does 3 sessions every week. Each sprint is 60 meters. How many total "
       "meters does he run a week?",
    4: "Every day, Wendi gives each of her chickens three cups of feed in total, split over three meals. In the "
       "morning, she gives her flock 15 cups of feed. In the afternoon, she gives them another 25 cups. She has 20 "
       "chickens. How many cups of feed does she need to give them in the final meal of the day?",
    7: "Carla is downloading a 200 GB file at 2 GB/minute. When 40% of the file is downloaded, Windows restarts the "
       "computer, which takes 20 minutes. After the restart she downloads the whole file again from the beginning, "
       "without any interruption. How many minutes does it take in total, from the start until the download is "
       "finished?",
    12: "Carlos is planting a lemon tree. The tree costs $90 to plant. Each year it grows 7 lemons, which he sells for "
        "$1.5 each. It costs $3 a year to water and feed the tree. After how many years will he have earned more money "
        "from the tree than he has spent on it?",
    37: "John has 13 lego sets. He sells some of them for $15 each and uses all of that money to buy 8 video games for "
        "$20 each, after which he has $5 left. How many lego sets does he still have?",
}

FAILURE_TYPES = ["misread a number", "misunderstood the story", "ambiguous question",
                 "made-up code output", "went in circles (cut off)", "repeated itself (cut off)"]
FAILURES = [
    (R1, 3, "misread a number", "restates the question as '3 sprints a week': 3 × 60 = 180"),
    (QWEN, 3, "misread a number", "sprints_per_week = 3: 3 × 60 = 180"),
    (QWEN, 4, "misread a number", "takes 3 cups per chicken per *meal* (not per day): 180 − 40 = 140"),
    (R1, 7, "misunderstood the story", "reads 40% as 'halfway' and adds a second 20-min restart: 100 + 20 + 20"),
    (QWEN, 7, "misunderstood the story", "plans a 'second restart': 140"),
    (QWEN, 8, "misunderstood the story", "adds the drive back home to the distance away: 180 + 15 + 120 = 315"),
    (R1, 12, "ambiguous question", "finds that year 13 is the first year with profit, but answers 12 (break-even)"),
    (QWEN, 12, "ambiguous question", "break-even 90 / 7.5 = 12, while the gold answer counts the first year with profit"),
    (R1, 37, "ambiguous question", "the question says he sells *all* his toys, so it answers 0 sets left"),
    (QWEN, 11, "made-up code output", "correct code, but writes the output 716 (true result 694)"),
    (QWEN, 17, "made-up code output", "correct code, but writes the output 52500 (true result 57500)"),
    (QWEN, 26, "made-up code output", "correct code, but writes the output 234.0 (true result 243, digits swapped)"),
    (R1, 4, "went in circles (cut off)", "unsure if 3 cups are per meal or per day, keeps re-deciding until 8192 tokens"),
    (R1, 8, "went in circles (cut off)", "tries 20, 115, … miles and re-reads the question until 8192 tokens"),
    (R1, 21, "went in circles (cut off)", "mixes up whose son it is and keeps finding contradictions until 8192 tokens"),
    (QWEN, 21, "repeated itself (cut off)", "sets up a contradicting equation and restarts the same steps until 2048 tokens"),
    (QWEN, 37, "repeated itself (cut off)", "writes the same sentence over and over until 2048 tokens"),
]

CASES = [
    dict(id=3, title="Misread a number: both drop “3 times”", key=["3 sprints 3 times a week"],
         quotes={R1: dict(text="First, the problem says he runs 3 sprints a week.",
                          marks=[dict(text="3 sprints a week", tone="bad")]),
                 QWEN: dict(text="sprints_per_week = 3", marks=[dict(text="sprints_per_week = 3", tone="bad")])}),
    dict(id=7, title="Misunderstood the story: both invent a second restart",
         key=["40% of the way through", "restart the download from the beginning"],
         quotes={R1: dict(text="But halfway through the download, Windows forces her to restart the process because of "
                               "some updates.", marks=[dict(text="halfway through", tone="bad")]),
                 QWEN: dict(text="4. Add the time for the second restart.",
                            marks=[dict(text="second restart", tone="bad")])}),
    dict(id=12, title="Ambiguous question: R1 finds the gold answer 13 and still answers 12",
         key=["before he starts earning money"],
         quotes={R1: dict(text="So, n=13 is the first integer where Total cash flow is positive.",
                          marks=[dict(text="n=13", tone="good")]),
                 QWEN: dict(text="Divide the initial cost by the annual net profit.",
                            marks=[dict(text="Divide the initial cost by the annual net profit", tone="bad")])}),
    dict(id=37, title="Ambiguous question: “sell all his toys”, but how many are left?",
         key=["plans to sell all his toys", "How many lego sets does he still have?"],
         quotes={R1: dict(text="Wait, but the problem says he has 13 lego sets, so if he sells all of them, he has 0 left.",
                          marks=[dict(text="if he sells all of them, he has 0 left", tone="bad")]),
                 QWEN: dict(text="This means he must have sold all his lego sets and had $30 left before buying the "
                                 "video games.",
                            marks=[dict(text="This means he must have sold all his lego sets and had $30 left before "
                                             "buying the video games.", tone="bad")])}),
    dict(id=11, title="Made-up code output: Qwen writes correct code, then invents its result", key=[],
         quotes={R1: dict(text="$204 (donuts) + $160 (cupcakes) + $330 (cheesecakes)",
                          marks=[dict(text="$204", tone="good"), dict(text="$160", tone="good"),
                                 dict(text="$330", tone="good")]),
                 QWEN: dict(text="output: 716", marks=[dict(text="716", tone="bad")])}),
]

MODELS = [
    dict(key=R1, label="R1-Distill-1.5B", name="deepseek-ai/DeepSeek-R1-Distill-Qwen-1.5B", thinks=True,
         chat_template=True, sampling=True, max_new_tokens=8192, stop_after_answer=False, temperature=0.6, top_p=0.95),
    dict(key=QWEN, label="Qwen2.5-Math-1.5B", name="Qwen/Qwen2.5-Math-1.5B", thinks=False,
         chat_template=False, sampling=False, max_new_tokens=2048, stop_after_answer=True, temperature=None, top_p=None),
]
LIMIT = {R1: 8192, QWEN: 2048}
GOLD_IN_QUESTION = {4, 20, 31, 44}            # Notebook 03: the correct number also appears in the question


def parse_run4():
    rows = {}
    for item in RUN4.replace("\n", "|").split("|"):
        pid, gold, a_r1, a_qwen = item.split()
        rows[int(pid)] = dict(gold=gold, answers={R1: a_r1, QWEN: a_qwen})
    return rows


def decode(cell, gold):
    """'180x' -> ('180', 'wrong'), 'cut' -> (None, 'cut off'), '18' -> ('18', 'correct')."""
    if cell == "cut":
        return None, "cut off"
    if cell.endswith("x"):
        return cell[:-1], "wrong"
    return cell, "correct"


class Synth:
    def __init__(self, seed):
        self.rng = random.Random(seed)

    def u(self, a, b):
        return self.rng.uniform(a, b)

    def lognorm(self, median, sigma, lo, hi):
        return int(min(hi, max(lo, median * math.exp(self.rng.gauss(0, sigma)))))

    def tokens(self, model, outcome):
        if outcome == "cut off":
            return LIMIT[model]
        if model == R1:
            return self.lognorm(1350, 0.55, 420, 6500) if outcome == "correct" else self.lognorm(4200, 0.35, 2000, 7800)
        return self.lognorm(330, 0.45, 120, 1500) if outcome == "correct" else self.lognorm(480, 0.4, 200, 1500)

    def repetition(self, model, pid, outcome, n):
        """Sparse repetition map: scattered re-statements (R1, Qwen) or word-for-word loops (Qwen cut off)."""
        pairs = set()
        if model == QWEN and outcome == "cut off":
            start, period = (12, 2) if pid == 37 else (14, 12) if pid == 21 else (10, self.rng.randint(2, 10))
            for i in range(start + period, n):
                for j in range(i - period, start - 1, -period):
                    level = 1 if (pid == 21 and i > n * 0.6 and j < n * 0.6 and (i - j) % 3 == 0) else 2
                    pairs.add((i, j, level))
            return sorted(pairs)
        if model == R1:
            q = {"correct": self.u(0.0, 0.11), "wrong": self.u(0.08, 0.14), "cut off": self.u(0.13, 0.2)}[outcome]
            if pid in (7, 37):
                q = self.u(0.19, 0.22)
        else:
            q = 0.0 if self.rng.random() < 0.7 else self.u(0.02, 0.18)
            if outcome == "wrong" and self.rng.random() < 0.3:
                q = self.u(0.15, 0.25)
        i = 1
        while i < n:
            if self.rng.random() < q:
                j = self.rng.randrange(i)
                block = self.rng.randint(2, 5) if (model == R1 and self.rng.random() < 0.15) else 1
                level = 2 if self.rng.random() < (0.2 if model == R1 else 0.6) else 1
                for k in range(block):
                    if i + k < n and j + k < i + k:
                        pairs.add((i + k, j + k, level))
                i += block
            else:
                i += 1
        return sorted(pairs)

    def lanes(self, pid, gold, final, think_tokens, gold_first, gold_count, wrong_first):
        """Synthetic (position, value) list of numbers written after '=' in the thinking."""
        g = float(gold)
        values = []
        pool = {str(v) for v in {int(g * f) for f in (0.25, 0.5, 2, 3, 1.5, 0.1, 4)} | {self.rng.randint(2, 99)
                                                                                         for _ in range(5)} if v > 0}
        pool.discard(gold)
        if final:
            pool.discard(final)
        if pid == 8:
            pool |= {"20", "115", "60", "90", "180", "120"}
        if pid == 7:
            pool |= {"100", "120", "80", "40"}
        pool = sorted(pool)
        for v in pool:
            for _ in range(self.rng.choice([1, 1, 2, 2, 3, 4, 6])):
                values.append([round(self.u(0.01, 0.98) * think_tokens, 1), v])
        if gold_first is not None:
            for k in range(max(gold_count, 1)):
                pos = gold_first if k == 0 else self.u(gold_first, think_tokens * 0.99)
                values.append([round(pos, 1), gold])
        if wrong_first is not None and final:
            for k in range(self.rng.randint(3, 7)):
                pos = wrong_first if k == 0 else self.u(wrong_first, think_tokens * 0.99)
                values.append([round(pos, 1), final])
        if pid == 12:                                 # switches between break-even (12) and first profit (13)
            for k in range(14):
                values.append([round(think_tokens * (0.3 + 0.05 * k), 1), "12" if k % 2 else "13"])
        values.sort(key=lambda v: v[0])
        return values


def build_run(run_id, label, description, seed, stamp, outcomes_override=None, experiments=True):
    s = Synth(seed)
    run4 = parse_run4()
    problems, results, rep_maps, lanes = [], [], {}, {}
    early, think_rows = [], {}

    # R1 answers (sampled) can differ between runs; Qwen is greedy and gives the same answers every time
    answers = {pid: dict(r["answers"]) for pid, r in run4.items()}
    for pid, cell in (outcomes_override or {}).items():
        answers[pid][R1] = cell

    # Experiment A plan first: when the forced answer locks in, and when the correct number is first written
    r1_outcome = {pid: decode(answers[pid][R1], run4[pid]["gold"])[1] for pid in run4}
    lock = {}
    lockers = [pid for pid in run4 if r1_outcome[pid] == "correct"]
    s.rng.shuffle(lockers)
    plan = [0.0] * 3 + [s.rng.choice(FRACTIONS[1:6]) for _ in range(12)] + \
           [s.rng.choice(FRACTIONS[6:11]) for _ in range(19)] + [s.rng.choice(FRACTIONS[11:16]) for _ in range(30)]
    for pid, f in zip(lockers, plan):
        lock[pid] = f
    if experiments:
        lock[12], lock[4] = 0.6, 0.7                  # R1 "knows" the answer of two failures with its full thinking
    delays = [-0.05] * 12 + [-0.1] * 7 + [-0.15] * 4 + [-0.2, -0.3, -0.25] + [0.0] * 9 + [0.05] * 3 + [0.1, 0.1, 0.2]
    written = {}
    for pid, f in lock.items():
        d = s.rng.choice([x for x in delays if x < 0]) if f == 0 else s.rng.choice(delays)
        written[pid] = min(1.0, max(0.05, round(f - d, 2)))
    if experiments:
        written[8] = 0.55                             # the correct 45 appears, but R1 never settles on it

    for pid in sorted(run4):
        gold = run4[pid]["gold"]
        q = QUESTIONS.get(pid, f"[Placeholder] GSM8K test problem #{pid}. The exporter fills in the real question text.")
        problems.append(dict(id=pid, question=q, gold=gold, **({"reworded": REWORDED[pid]} if experiments and pid in REWORDED else {})))
        for m in MODELS:
            key = m["key"]
            answer, outcome = decode(answers[pid][key], gold)
            n_tokens = s.tokens(key, outcome)
            per_tok = 0.1 if key == R1 else 0.05
            hes_rate = 0.0
            if key == R1:
                hes_rate = {"correct": 5.2, "wrong": 4.8, "cut off": 4.7}[outcome] * (n_tokens / 1400) ** 0.35 * s.u(0.75, 1.25)
            hes = round(hes_rate * n_tokens / 1000)
            n_sent = max(6, int(n_tokens / (21 if key == R1 else 18) * s.u(0.85, 1.15)))
            if key == QWEN and outcome == "cut off":
                n_sent = 76 if pid == 37 else 100 if pid == 21 else n_sent
            pairs = [list(p) for p in s.repetition(key, pid, outcome, n_sent)]
            rep_maps[f"{key}:{pid}"] = dict(n=n_sent, pairs=pairs)
            repeated, exact = repetition_shares(n_sent, pairs)
            row = dict(id=pid, model=key, answer=answer, outcome=outcome, correct=outcome == "correct",
                       finished=outcome != "cut off", n_tokens=n_tokens,
                       answer_time=round(n_tokens * per_tok * s.u(0.85, 1.15), 2),
                       cot_length=int(n_tokens / (40 if key == R1 else 30) * s.u(0.7, 1.3)),
                       words_in=len(q.split()) if pid in QUESTIONS else s.rng.randint(28, 85),
                       words_out=int(n_tokens * 0.63 * s.u(0.9, 1.1)),
                       numbers_out=int(n_tokens * (0.11 if key == R1 else 0.2) * s.u(0.8, 1.2)),
                       hesitations=hes, hesitation_per_1k=hes / n_tokens * 1000, n_sentences=n_sent,
                       repeated_share=repeated, exact_share=exact)
            if key == R1:
                think_tokens = n_tokens if outcome == "cut off" else round(n_tokens * s.u(0.8, 0.9), 1)
                in_q = pid in GOLD_IN_QUESTION
                gold_first = None
                if pid in written:
                    gold_first = round(max(1.0, (written[pid] - s.u(0.0, 0.049)) * think_tokens), 1)
                if in_q and outcome == "correct":
                    gold_first = round(s.u(0.02, 0.15) * think_tokens, 1)
                wrong_first = None
                if outcome == "wrong":
                    wrong_first = round({3: 0.04, 7: 0.3, 12: 0.36, 37: 0.5}.get(pid, s.u(0.2, 0.6)) * think_tokens, 1)
                gold_count = (s.rng.choice([2, 3, 4, 5, 6, 6, 7, 8, 10, 12]) if outcome == "correct"
                              else (3 if gold_first else 0))
                row.update(think_tokens=think_tokens, gold_first=gold_first, wrong_first=wrong_first,
                           gold_count=gold_count, gold_in_question=in_q)
                think_rows[pid] = row
                lanes[str(pid)] = dict(think_tokens=think_tokens,
                                       values=s.lanes(pid, gold, answer if outcome == "wrong" else None, think_tokens,
                                                      gold_first, gold_count, wrong_first))
            results.append(row)
    results.sort(key=lambda r: (0 if r["model"] == R1 else 1, r["id"]))

    longest = max((r for r in think_rows.values() if r["outcome"] == "correct"), key=lambda r: r["think_tokens"])["id"]
    meta = dict(run_id=run_id, label=label, description=description, placeholder=True, written=stamp,
                exported=None, dataset="GSM8K (openai/gsm8k, main, test split)", n_problems=len(problems),
                instruction="Please reason step by step, and put your final answer within \\boxed{}.", seed=seed,
                batch_size=12, gpu="Tesla T4", torch=None, transformers=None, models=MODELS)
    bundle = dict(meta=meta, problems=problems, results=results)
    bundle["repetition"] = dict(
        featured=[dict(model=R1, id=longest, label="correct, its longest output")] +
                 ([dict(model=R1, id=i, label="cut off, went in circles") for i in (4, 8, 21)] +
                  [dict(model=QWEN, id=i, label="cut off, repeated itself") for i in (21, 37)] if experiments else []),
        maps=rep_maps)
    bundle["value_lanes"] = dict(
        model=R1, problems=lanes,
        featured=[dict(id=longest, label="correct: the longest correct thinking")] +
                 ([dict(id=12, label="wrong: switches between 12 and 13"),
                   dict(id=7, label="wrong: never computes the correct 160"),
                   dict(id=8, label="cut off: tries many distances, then runs out")] if experiments else []))
    if not experiments:
        return bundle

    bundle["failures"] = dict(types=FAILURE_TYPES,
                              items=[dict(model=m, id=i, type=t, evidence=e) for m, i, t, e in FAILURES])
    bundle["cases"] = CASES

    # Experiment A: forced answers and the probability of the correct answer at 21 cut points
    for pid in sorted(run4):
        r = think_rows[pid]
        T = r["think_tokens"]
        for f in FRACTIONS:
            L = lock.get(pid)
            if L is not None and f >= L:
                correct = True
                p = s.u(0.55, 0.92) if f == L and s.rng.random() < 0.35 else s.u(0.9, 0.999)
            else:
                correct = s.rng.random() < (0.07 if L is not None else 0.0)
                p = s.u(0.18, 0.46) if correct else (s.u(0.0, 0.08) if s.rng.random() < 0.93 else s.u(0.1, 0.3))
            if f == 0 and L is None:
                correct, p = False, s.u(0.0, 0.04)
            gold = run4[pid]["gold"]
            early.append(dict(id=pid, fraction=f, kept_tokens=round(f * T), think_tokens=round(T),
                              answer=gold if correct else (r["answer"] or str(s.rng.randint(1, 500))),
                              correct=correct, p_correct=round(p, 4),
                              gold_written=pid in written and f >= written[pid]))
    bundle["early_answering"] = early

    # Layer read-out: mean probability of the first digit of the correct answer after each of the 28 layers
    solved = {e["id"] for e in early if e["fraction"] == 1.0 and e["correct"]}
    grid = []
    for layer in range(29):
        row = []
        for f in FRACTIONS:
            acc = sum(e["p_correct"] for e in early if e["fraction"] == f and e["id"] in solved) / len(solved)
            scale = 1.0 if layer == 28 else 1 / (1 + math.exp(-(layer - 22.6) / 1.05))
            row.append(round(min(1.0, max(0.0, acc * scale + s.u(-0.01, 0.01) * scale + s.u(0, 0.004))), 4))
        grid.append(row)
    bundle["logit_lens"] = dict(model=R1, fractions=FRACTIONS, grid=grid, n_problems=len(solved),
                                note="row 0 = input embeddings, rows 1..n = after each layer")

    # Experiment B: R1 4 samples per wording, Qwen once (greedy)
    plan_b = {R1: {3: (["180x"] * 4, ["540"] * 4), 4: (["20"] * 4, ["20"] * 4), 7: (["140x", "160", "140x", "cut"],
                                                                                    ["140x", "160", "140x", "140x"]),
                   12: (["13"] * 4, ["13"] * 4), 37: (["0x", "0x", "2", "0x"], ["2"] * 4)},
              QWEN: {3: (["180x"], ["540"]), 4: (["140x"], ["20"]), 7: (["140x"], ["140x"]), 12: (["12x"], ["13"]),
                     37: (["cut"], ["2"])}}
    reword = []
    for key, per_problem in plan_b.items():
        for pid, versions in per_problem.items():
            for wording, cells in zip(["original", "reworded"], versions):
                for k, cell in enumerate(cells):
                    answer, outcome = decode(cell, run4[pid]["gold"])
                    reword.append(dict(model=key, id=pid, wording=wording, sample=k, answer=answer, outcome=outcome,
                                       n_tokens=s.tokens(key, outcome)))
    bundle["rewording"] = reword
    return bundle


if __name__ == "__main__":
    for old in ["demo_run_4", "demo_seed_7"]:
        shutil.rmtree(OUT / "runs" / old, ignore_errors=True)
    (OUT / "runs.json").unlink(missing_ok=True)

    write_bundle(OUT, build_run(
        "demo_seed_7", "Demo · second seed (synthetic)",
        "Fully synthetic second run: R1 re-sampled with another seed, Qwen (greedy) unchanged. No Notebook 03 "
        "experiments, so those sections show how a run with fewer files looks.",
        seed=7, stamp="2026-11-12 10:05:00", experiments=False,
        outcomes_override={4: "20", 12: "13", 26: "cut", 33: "68x", 46: "cut"}), make_default=False)
    write_bundle(OUT, build_run(
        "demo_run_4", "Demo · run_4 outcomes, synthetic metrics",
        "Outcomes, answers, failure labels, case studies and reworded questions are copied from run_4. Tokens, times, "
        "positions, repetition, probabilities and the layer read-out are synthetic placeholders.",
        seed=42, stamp="2026-11-08 15:40:00"), make_default=True)
    print("Demo data written to", OUT)
