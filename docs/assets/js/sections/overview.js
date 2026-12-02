// Hero stats, the model ledger and the run facts: all read from meta.json and results.csv.
import { theme, fmt, pct, mean, h } from "../plot.js";

export function renderOverview(run) {
  const t = theme();
  const { meta, models } = run;
  document.getElementById("hero-run").textContent =
    `Run: ${meta.label} · ${meta.n_problems} problems${meta.written ? ` · ${meta.written.slice(0, 10)}` : ""}`;

  // ---- hero stats ----
  const tiles = [];
  for (const m of models.slice(0, 2)) {
    const rows = run.byModel.get(m.key);
    const ok = rows.filter((r) => r.outcome === "correct").length;
    tiles.push(stat(`${m.label} solves`, [`${ok}`, h("small", {}, `/ ${rows.length}`)],
      [h("span", { class: "key-dot", style: `background:${t.series[m.index]}` }), `${pct(ok / rows.length)} accuracy`]));
  }
  if (models.length >= 2) {
    const [a, b] = models.map((m) => mean(run.byModel.get(m.key).map((r) => r.n_tokens)));
    tiles.push(stat("Tokens per answer", `${fmt(a / b, 1)}×`,
      `${models[0].label} writes ${fmt(a)} on average, ${models[1].label} ${fmt(b)}`));
  }
  const needed = thinkingNeeded(run);
  if (needed) {
    tiles.push(stat("Thinking needed", pct(needed.fraction),
      `of the thinking already gives the full early-answering accuracy (${pct(needed.acc)})`));
  } else {
    const both = run.ids.filter((id) => models.every((m) => run.get(m.key, id)?.outcome !== "correct")).length;
    tiles.push(stat("Hard for every model", `${both}`, "problems that no model solves"));
  }
  document.getElementById("hero-stats").replaceChildren(...tiles);

  // ---- model ledger ----
  const ledger = document.getElementById("model-ledger");
  ledger.tHead.rows[0].replaceChildren(h("th", {}), ...models.map((m) =>
    h("th", { class: "model-col" },
      h("span", { class: "key-dot", style: `background:${t.series[m.index]}` }),
      h("span", { class: "model-name" }, m.label))));
  const rows = [
    ["Role", (m) => m.thinks ? "Reasoning model: thinks at length in <think> … </think> before it answers"
      : "Base model: short, textbook-style solutions"],
    ["Hugging Face", (m) => h("code", {}, m.name)],
    ["Prompt", (m) => m.chat_template ? "Question + instruction as one user message in the chat template"
      : "The same text as plain text, no chat template"],
    ["Decoding", (m) => m.sampling ? `Sampling, temperature ${m.temperature ?? "?"}, top-p ${m.top_p ?? "?"}` : "Greedy"],
    ["Token limit", (m) => fmt(m.max_new_tokens)],
    ["Stops", (m) => m.stop_after_answer ? "Right after its first \\boxed{} answer" : "By itself, after the answer"],
    ["Answer =", (m) => m.thinks ? "The last \\boxed{} after </think> (none = still thinking at the limit)"
      : "The first non-empty \\boxed{}"],
  ];
  ledger.tBodies[0].replaceChildren(...rows.map(([label, f]) =>
    h("tr", {}, h("th", { scope: "row" }, label), ...models.map((m) => h("td", {}, f(m))))));

  // ---- facts ----
  const facts = [
    ["Dataset", "GSM8K test"],
    ["Problems", fmt(meta.n_problems)],
    ["Models", fmt(models.length)],
    ["Seed", meta.seed ?? "–"],
    ["Batch size", meta.batch_size ?? "–"],
    ["GPU", meta.gpu ?? "–"],
    ["Run", meta.written ? meta.written.slice(0, 16) : "–"],
    ["Data", meta.placeholder ? "placeholder" : `exported ${meta.exported?.slice(0, 10) ?? ""}`],
  ];
  document.getElementById("run-facts").replaceChildren(...facts.map(([k, v]) =>
    h("div", {}, h("dt", {}, k), h("dd", {}, String(v)))));
}

function stat(label, value, note) {
  return h("div", { class: "stat" },
    h("div", { class: "label" }, label),
    h("div", { class: "value" }, value),
    h("div", { class: "note" }, note));
}

// Smallest cut point at which early answering reaches its accuracy with the full thinking
export function thinkingNeeded(run) {
  if (!run.early?.length) return null;
  const fractions = [...new Set(run.early.map((e) => e.fraction))].sort((a, b) => a - b);
  const acc = (f) => mean(run.early.filter((e) => e.fraction === f).map((e) => (e.correct ? 1 : 0)));
  const full = acc(fractions[fractions.length - 1]);
  const fraction = fractions.find((f) => acc(f) >= full - 1e-9);
  return { fraction, acc: full };
}
