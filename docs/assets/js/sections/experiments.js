// Section 06: Experiment A (early answering, layer read-out) and B (reworded questions), Notebook 03 sections 5-6.
import { OUTCOMES, SYMBOL, register, theme, layout, axis, draw, empty, fmt, pct, mean, median, h, lockIn } from "../plot.js";

const NO_EARLY = "No early-answering results in this run. Run Notebook 03 section 5 (it writes " +
  "<code>nb03_early_answering_fine.jsonl</code>) and export again.";

export function renderExperiments(run, ui) {
  const m = run.thinker;
  if (!run.early?.length || !m) {
    ["chart-early-acc", "chart-early-heat", "chart-lock"].forEach((id) => empty(document.getElementById(id), NO_EARLY));
  } else {
    const fractions = [...new Set(run.early.map((e) => e.fraction))].sort((a, b) => a - b);
    const byId = new Map();
    for (const e of run.early) {
      if (!byId.has(e.id)) byId.set(e.id, []);
      byId.get(e.id).push(e);
    }
    const lock = new Map([...byId].map(([id, rows]) => [id, lockIn(rows)]));
    accuracyCurve(run, m, fractions);
    probabilityHeatmap(run, m, fractions, byId, lock, ui);
    lockDelay(run, fractions, byId, lock);
  }
  logitLens(run);
  rewording(run, ui);
}

const nearest = (fractions, f) => fractions.reduce((a, b) => (Math.abs(b - f) < Math.abs(a - f) ? b : a));

// ---------- 6.1 accuracy along the thinking ----------
function accuracyCurve(run, m, fractions) {
  const el = document.getElementById("chart-early-acc");
  const acc = fractions.map((f) => mean(run.early.filter((e) => e.fraction === f).map((e) => (e.correct ? 1 : 0))));
  const prob = fractions.map((f) => mean(run.early.filter((e) => e.fraction === f && e.p_correct != null).map((e) => e.p_correct)));
  const at = (f) => acc[fractions.indexOf(nearest(fractions, f))];
  const normal = mean(run.byModel.get(m.key).map((r) => (r.outcome === "correct" ? 1 : 0)));
  document.getElementById("early-title").textContent =
    `${pct(at(0))} with no thinking, ${pct(at(0.5))} with half, ${pct(at(0.75))} with three quarters`;

  function render() {
    const t = theme();
    const labelled = [0, 0.25, 0.5, 0.75, 1].map((f) => nearest(fractions, f));
    draw(el, [
      { type: "scatter", mode: "lines+markers", name: "forced answer correct", x: fractions, y: acc,
        line: { color: t.series[m.index], width: 2 }, marker: { size: 8, color: t.series[m.index], line: { color: t.page, width: 2 } },
        hovertemplate: "<b>%{y:.0%}</b> correct<br>after %{x:.0%} of the thinking<extra></extra>" },
      { type: "scatter", mode: "lines", name: "mean probability of the correct answer", x: fractions, y: prob,
        line: { color: t.ink2, width: 2 }, hovertemplate: "<b>%{y:.0%}</b> mean probability<br>after %{x:.0%} of the thinking<extra></extra>" },
    ], layout(t, {
      margin: { l: 56, r: 16, t: 48, b: 52 }, legend: { ...layout(t).legend, y: 1.06 },
      xaxis: axis(t, { title: "share of the thinking kept", tickformat: ".0%", dtick: 0.25, range: [-0.03, 1.03], zeroline: false }),
      yaxis: axis(t, { title: "share of problems", tickformat: ".0%", range: [0, 1.08], zeroline: false }),
      shapes: [{ type: "line", xref: "paper", x0: 0, x1: 1, y0: normal, y1: normal, line: { color: t.muted, width: 1 } }],
      annotations: [
        { xref: "paper", x: 0.01, xanchor: "left", y: normal, yanchor: "bottom", showarrow: false, text: `answering normally: ${pct(normal)}`, font: { size: 11, color: t.muted } },
        ...labelled.map((f) => ({ x: f, y: acc[fractions.indexOf(f)], text: pct(acc[fractions.indexOf(f)]), showarrow: false, yshift: 14, font: { size: 12, color: t.ink } })),
      ],
    }));
  }
  register("early-acc", render);
}

// ---------- 6.2 probability per problem and cut point ----------
function probabilityHeatmap(run, m, fractions, byId, lock, ui) {
  const el = document.getElementById("chart-early-heat");
  function render() {
    const t = theme();
    const ids = [...byId.keys()].sort((a, b) => {
      const oa = OUTCOMES.indexOf(run.get(m.key, a)?.outcome), ob = OUTCOMES.indexOf(run.get(m.key, b)?.outcome);
      return oa - ob || (lock.get(a) ?? 2) - (lock.get(b) ?? 2) || a - b;
    });
    const cell = (id, f) => byId.get(id).find((e) => e.fraction === f);
    const z = ids.map((id) => fractions.map((f) => cell(id, f)?.p_correct ?? null));
    const custom = ids.map((id) => fractions.map((f) => {
      const e = cell(id, f);
      return [id, e ? `${e.correct ? "✓" : "✗"} ${e.answer ?? "–"}` : "–", run.get(m.key, id)?.outcome ?? ""];
    }));
    const labels = ids.map((id) => `${SYMBOL[run.get(m.key, id)?.outcome] ?? ""} #${id}`);
    const rings = ids.map((id) => run.get(m.key, id)).filter((r) => r?.gold_first != null && r.think_tokens);
    el.style.height = `${ids.length * 11 + 110}px`;
    draw(el, [
      { type: "heatmap", x: fractions, y: labels, z, customdata: custom, zmin: 0, zmax: 1, xgap: 1, ygap: 1,
        colorscale: t.seq.map((c, i) => [i / (t.seq.length - 1), c]),
        colorbar: { thickness: 10, len: 0.5, y: 1, yanchor: "top", tickformat: ".0%", tickfont: { color: t.muted, size: 11 }, outlinewidth: 0 },
        hovertemplate: "<b>p = %{z:.0%}</b> for the correct answer<br>#%{customdata[0]} after %{x:.0%} of the thinking<br>forced answer %{customdata[1]}<extra></extra>" },
      { type: "scatter", mode: "markers", x: rings.map((r) => Math.min(1, r.gold_first / r.think_tokens)),
        y: rings.map((r) => `${SYMBOL[r.outcome] ?? ""} #${r.id}`), hoverinfo: "skip", showlegend: false,
        marker: { symbol: "circle-open", size: 8, color: t.ink, line: { width: 1.5 } } },
    ], layout(t, {
      margin: { l: 64, r: 8, t: 16, b: 52 },
      xaxis: axis(t, { title: "share of the thinking kept", tickformat: ".0%", dtick: 0.25, showgrid: false, zeroline: false }),
      yaxis: axis(t, { type: "category", categoryorder: "array", categoryarray: labels, autorange: "reversed", showgrid: false,
        tickfont: { size: 9, color: t.muted } }),
    }), { onClick: (pt) => pt.customdata && ui.openProblem(pt.customdata[0]) });
  }
  register("early-heat", render);
}

// ---------- 6.3 locked in vs. written ----------
function lockDelay(run, fractions, byId, lock) {
  const el = document.getElementById("chart-lock");
  const thinker = run.thinker.key;
  const rows = [];
  for (const [id, es] of byId) {
    const l = lock.get(id);
    if (l == null || run.get(thinker, id)?.gold_in_question) continue;
    const written = [...es].sort((a, b) => a.fraction - b.fraction).find((e) => e.gold_written)?.fraction;
    if (written == null) continue;
    rows.push({ id, delay: Math.round((l - written) * 100) / 100, lock: l });
  }
  if (!rows.length) { empty(el, "No problem has both a lock-in point and a written correct number."); return; }
  const before = rows.filter((r) => r.delay < 0), same = rows.filter((r) => r.delay === 0), later = rows.filter((r) => r.delay > 0);
  const noThinking = rows.filter((r) => r.lock === 0).length;
  document.getElementById("lock-title").textContent = `In ${before.length} of ${rows.length} problems the answer is ready before the number is written`;
  document.getElementById("lock-caption").textContent =
    "Cut point where the answer locks in (correct from there to the end) minus the cut point where the correct number is " +
    `first written anywhere in the thinking. Before: ${before.length} (${noThinking} with no thinking at all), at the same ` +
    `cut point: ${same.length}, later: ${later.length}. Median: ${pct(-median(rows.map((r) => r.delay)))} of the thinking ` +
    "before it is written. Left out: problems whose correct number is in the question, and problems that never lock in.";
  const step = fractions[1] - fractions[0];

  function render() {
    const t = theme();
    const group = (d, name, color) => {
      const counts = new Map();
      for (const r of d) counts.set(r.delay, [...(counts.get(r.delay) || []), r.id]);
      const xs = [...counts.keys()].sort((a, b) => a - b);
      return { type: "bar", name: `${name} (${d.length})`, x: xs, y: xs.map((x) => counts.get(x).length),
        customdata: xs.map((x) => counts.get(x).map((id) => `#${id}`).join(" ")), marker: { color }, width: step * 0.82,
        text: xs.map((x) => counts.get(x).length), textposition: "outside", textfont: { color: t.ink, size: 12 }, cliponaxis: false,
        hovertemplate: `<b>%{y} problems</b> · %{x:+.0%}<br>%{customdata}<extra></extra>` };
    };
    const xs = rows.map((r) => r.delay);
    const lo = Math.min(...xs, -0.1), hi = Math.max(...xs, 0.1);
    const ticks = [];
    for (let v = Math.ceil(lo * 10) / 10; v <= hi + 1e-9; v += 0.1) ticks.push(Math.round(v * 10) / 10);
    draw(el, [
      group(before, "locked in before the number is written", t.seq[3]),
      group(same, "at the cut point where it is written", t.seq[4]),
      group(later, "only later", t.outcome["cut off"]),
    ], layout(t, {
      margin: { l: 48, r: 12, t: 64, b: 56 }, legend: { ...layout(t).legend, y: 1.04 }, bargap: 0.1,
      xaxis: axis(t, { title: "lock-in minus written (share of the thinking)", tickvals: ticks,
        ticktext: ticks.map((v) => (Math.abs(v) < 1e-9 ? "0" : `${v > 0 ? "+" : "−"}${Math.round(Math.abs(v) * 100)}%`)),
        range: [lo - step, hi + step], zeroline: false }),
      yaxis: axis(t, { title: "problems", rangemode: "tozero", dtick: 2 }),
      shapes: [{ type: "line", x0: -step / 2, x1: -step / 2, yref: "paper", y0: 0, y1: 1, line: { color: t.muted, width: 1 } }],
    }));
  }
  register("lock", render);
}

// ---------- 6.4 logit lens ----------
function logitLens(run) {
  const el = document.getElementById("chart-lens");
  const lens = run.lens;
  if (!lens?.grid?.length) {
    empty(el, "No layer read-out in this run. It is saved with the early-answering results of Notebook 03 (<code>layer_p</code>).");
    return;
  }
  const n = lens.grid.length - 1;                         // row 0 = embeddings, rows 1..n = layers
  const last = lens.fractions.length - 1;
  const readable = lens.grid.findIndex((row) => row[last] >= 0.5);
  const first = n >= 27 ? 17 : 0;
  document.getElementById("lens-title").textContent = readable >= 0
    ? `The answer becomes readable from layer ${readable} of ${n}` : `Layer read-out (${n} layers)`;
  document.getElementById("lens-caption").textContent =
    `Logit lens: the model's state after each layer, read out as next-token probabilities right after \\boxed{. ` +
    `Colour = mean probability of the first digit of the correct answer, over the ${lens.n_problems} problems answered correctly ` +
    `with the full thinking. Zoomed to layers ${first}–${n}; double-click the chart to see all.`;

  function render() {
    const t = theme();
    const y = lens.grid.map((_, i) => i);
    draw(el, [{
      type: "heatmap", x: lens.fractions, y, z: lens.grid, zmin: 0, zmax: 1, xgap: 1, ygap: 2,
      colorscale: t.seq.map((c, i) => [i / (t.seq.length - 1), c]),
      colorbar: { thickness: 10, len: 0.8, tickformat: ".0%", tickfont: { color: t.muted, size: 11 }, outlinewidth: 0 },
      hovertemplate: "<b>%{z:.1%}</b><br>layer %{y} · after %{x:.0%} of the thinking<extra></extra>",
    }], layout(t, {
      margin: { l: 56, r: 8, t: 16, b: 52 },
      xaxis: axis(t, { title: "share of the thinking kept", tickformat: ".0%", dtick: 0.25, showgrid: false, zeroline: false }),
      yaxis: axis(t, { title: "layer", range: [first - 0.5, n + 0.5], dtick: 1, showgrid: false, zeroline: false }),
      shapes: readable > 0 ? [{ type: "line", xref: "paper", x0: 0, x1: 1, y0: readable - 0.5, y1: readable - 0.5, line: { color: t.ink, width: 1.5 } }] : [],
      annotations: readable > 0 ? [{ xref: "paper", x: 0.01, xanchor: "left", y: readable - 0.5, yanchor: "top", showarrow: false,
        text: `from layer ${readable} on, the first digit can be read out`, font: { size: 11, color: t.ink }, bgcolor: t.page }] : [],
    }));
  }
  register("lens", render);
}

// ---------- 6.5 rewording grid ----------
function rewording(run, ui) {
  const box = document.getElementById("reword-grid");
  const rows = run.reword;
  if (!rows?.length) {
    box.replaceChildren(h("div", { class: "empty" }, "No rewording results in this run. Run Notebook 03 section 6 (it writes ",
      h("code", {}, "nb03_rewording.jsonl"), ") and pass ", h("code", {}, "reworded=REWORDED"), " to export_run()."));
    document.getElementById("reword-title").textContent = "Experiment B: are the shared mistakes caused by the wording?";
    return;
  }
  const models = run.models.filter((m) => rows.some((r) => r.model === m.key));
  const ids = [...new Set(rows.map((r) => r.id))].sort((a, b) => a - b);
  const cols = models.flatMap((m) => ["original", "reworded"].map((w) => ({ m, w })));
  const pick = (m, id, w) => rows.filter((r) => r.model === m.key && r.id === id && r.wording === w).sort((a, b) => a.sample - b.sample);
  const tally = (m, w) => {
    const d = rows.filter((r) => r.model === m.key && r.wording === w);
    return [d.filter((r) => r.outcome === "correct").length, d.length];
  };
  document.getElementById("reword-title").textContent = "Clearer wording: " + models.map((m) => {
    const [a, n] = tally(m, "original"), [b] = tally(m, "reworded");
    return `${m.label} ${a} → ${b} of ${n} correct`;
  }).join(" · ");

  const head = h("tr", {}, h("th", {}, "Problem"), ...cols.map(({ m, w }) => {
    const [k, n] = tally(m, w);
    return h("th", {}, `${m.label} · ${w}`, h("span", { class: "tally" }, `${k} / ${n} correct`));
  }));
  const body = ids.map((id) => {
    const p = run.problems.get(id);
    return h("tr", {},
      h("th", { scope: "row" }, h("b", {}, `#${id}`), h("span", { class: "muted" }, `  correct ${p?.gold ?? "–"}`),
        p?.reworded ? h("details", {}, h("summary", {}, "Compare wordings"),
          h("p", {}, h("b", {}, "Original: "), p.question), h("p", {}, h("b", {}, "Reworded: "), p.reworded)) : null),
      ...cols.map(({ m, w }) => h("td", {}, h("div", { class: "chips" }, ...pick(m, id, w).map((r) =>
        h("button", { type: "button", class: "chip", "data-outcome": r.outcome, onclick: () => ui.openProblem(id),
          title: `${m.label} · ${w} · run ${r.sample + 1}: ${r.outcome}${r.answer ? ` (${r.answer})` : ""}${r.n_tokens ? ` · ${fmt(r.n_tokens)} tokens` : ""}` },
        r.outcome === "correct" || r.outcome === "wrong" ? `${SYMBOL[r.outcome]} ${r.answer}` : SYMBOL[r.outcome]))))));
  });
  box.replaceChildren(h("table", { class: "reword" }, h("thead", {}, head), h("tbody", {}, ...body)));
}
