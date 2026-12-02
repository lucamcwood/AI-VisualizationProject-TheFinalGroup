// Section 03: model comparison (Notebook 02 + the outcome grid of Notebook 03).
import {
  OUTCOMES, SYMBOL, MARKER, register, theme, layout, axis, draw, narrow, fmt, pct, mean, median, spearman, wilson,
  binom, hoverText, h, outcomeGroups,
} from "../plot.js";

const FIELDS = {
  cot_length: "Chain-of-thought length (paragraphs)",
  n_tokens: "Tokens generated",
  words_out: "Words out",
  numbers_out: "Numbers out",
  answer_time: "Answer time (s)",
  hesitation_per_1k: "Hesitation words per 1,000 tokens",
  repeated_share: "Share of repeated sentences",
  words_in: "Words in the question",
};
const PRESETS = [
  { label: "Reasoning vs. length (Notebook 02)", x: "cot_length", y: "n_tokens" },
  { label: "Time vs. tokens", x: "n_tokens", y: "answer_time" },
  { label: "Doubt vs. length", x: "n_tokens", y: "hesitation_per_1k" },
  { label: "Repetition vs. length", x: "n_tokens", y: "repeated_share" },
  { label: "Question length vs. tokens", x: "words_in", y: "n_tokens" },
];
const CORR_FIELDS = ["cot_length", "n_tokens", "words_out", "numbers_out", "answer_time"];
const CORR_LABELS = { cot_length: "CoT length", n_tokens: "Tokens", words_out: "Words out", numbers_out: "Numbers out",
  answer_time: "Answer time" };

export function renderComparison(run, ui) {
  renderOutcomeLegend(run);
  summary(run);
  grid(run, ui);
  explorer(run, ui);
  lengthByOutcome(run, ui);
  correlation(run);
}

function presentOutcomes(run) {
  return OUTCOMES.filter((o) => run.results.some((r) => r.outcome === o));
}

function renderOutcomeLegend(run) {
  const t = theme();
  document.getElementById("outcome-legend").replaceChildren(...presentOutcomes(run).map((o) =>
    h("span", {}, h("span", { class: "sw", style: `background:${t.outcome[o]};${o === "cut off" || o === "no answer" ? "color:#0b0b0b" : ""}` },
      SYMBOL[o]), o)));
}

// ---------- 3.1 accuracy and cost ----------
function summary(run) {
  const el = document.getElementById("chart-summary");
  const seg = document.getElementById("summary-mode");
  let mode = seg.querySelector('[aria-pressed="true"]').dataset.mode;
  seg.onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    mode = b.dataset.mode;
    seg.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    render();
  };

  const stats = run.models.map((m) => {
    const rows = run.byModel.get(m.key);
    const n = rows.length, k = rows.filter((r) => r.outcome === "correct").length;
    return {
      m, n, k, acc: k / n,
      ci: wilson(k, n),
      cut: rows.filter((r) => r.outcome === "cut off").length / n,
      none: rows.filter((r) => r.outcome === "no answer").length / n,
      tokMean: mean(rows.map((r) => r.n_tokens)), tokMed: median(rows.map((r) => r.n_tokens)),
      timeMean: mean(rows.map((r) => r.answer_time).filter((v) => v != null)),
      timeMed: median(rows.map((r) => r.answer_time).filter((v) => v != null)),
    };
  });

  document.getElementById("summary-title").textContent = stats.map((s) => `${s.m.label} ${s.k}/${s.n}`).join(" · ");
  if (stats.length >= 2) {
    const [a, b] = stats;
    document.getElementById("summary-caption").textContent =
      `${a.m.label} is right on ${pct(a.acc)} of the problems, ${b.m.label} on ${pct(b.acc)}. ` +
      `${a.m.label} writes ${fmt(a.tokMean / b.tokMean, 1)}× more tokens on average` +
      (a.timeMean && b.timeMean ? ` and takes ${fmt(a.timeMean / b.timeMean, 1)}× longer per answer.` : ".");
  }

  function render() {
    const t = theme();
    const cats = mode === "rates" ? ["Accuracy", "Cut off", "No answer"] : ["Mean", "Median"];
    const unit = mode === "tokens" ? "tokens" : "s";
    const values = (s) => (mode === "rates" ? [s.acc, s.cut, s.none] : mode === "tokens" ? [s.tokMean, s.tokMed] : [s.timeMean, s.timeMed]);
    const label = (v) => (mode === "rates" ? pct(v) : `${fmt(v, mode === "time" && v < 100 ? 1 : 0)}${unit === "s" ? " s" : ""}`);
    // Bars at most 24px thick with a 2px gap between neighbours (in data units of the category axis)
    const perCat = Math.max(120, el.clientWidth - 80) / cats.length;
    const w = Math.min(0.8 / stats.length, 24 / perCat), gap = 2 / perCat;
    const offset = (i) => (i - stats.length / 2) * (w + gap) + gap / 2;
    const traces = stats.map((s, i) => ({
      type: "bar", name: s.m.label, x: cats.map((_, k) => k), y: values(s), width: w, offset: offset(i),
      marker: { color: t.series[s.m.index] },
      error_y: mode === "rates" ? { type: "data", array: [s.ci[1] - s.acc, 0, 0], arrayminus: [s.acc - s.ci[0], 0, 0],
        color: t.ink2, thickness: 1.2, width: 4 } : undefined,
      customdata: cats,
      hovertemplate: mode === "rates" ? `<b>%{y:.0%}</b> %{customdata}<br>${s.m.label}<extra></extra>`
        : `<b>%{y:,.0f} ${unit}</b> %{customdata}<br>${s.m.label}<extra></extra>`,
    }));
    const annotations = stats.flatMap((s, i) => values(s).map((v, k) => ({
      x: k + offset(i) + w / 2, y: mode === "rates" && k === 0 ? s.ci[1] : v, text: label(v), showarrow: false, yanchor: "bottom",
      yshift: 3, font: { size: 12, color: t.ink } })));
    draw(el, traces, layout(t, {
      margin: { l: 64, r: 16, t: 40, b: 40 }, annotations,
      xaxis: axis(t, { showgrid: false, tickvals: cats.map((_, k) => k), ticktext: cats, range: [-0.5, cats.length - 0.5],
        tickfont: { color: t.ink2, size: 13 }, zeroline: false }),
      yaxis: mode === "rates" ? axis(t, { range: [0, 1.08], tickformat: ".0%", title: "share of problems" })
        : axis(t, { title: mode === "tokens" ? "tokens per answer" : "seconds until the answer is done", rangemode: "tozero" }),
    }));
  }
  register("summary", render);
}

// ---------- 3.2 outcome grid ----------
function grid(run, ui) {
  const el = document.getElementById("chart-grid");
  const seg = document.getElementById("grid-order");
  let order = seg.querySelector('[aria-pressed="true"]').dataset.order;
  seg.onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    order = b.dataset.order;
    seg.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    render();
  };
  const groups = outcomeGroups(run);
  const code = { correct: 0, wrong: 1, "cut off": 2, "no answer": 3 };

  // Title + caption: the nested pattern and a sign test on the problems only one model solves
  if (run.models.length === 2) {
    const [a, b] = run.models;
    const only = (x, y) => run.ids.filter((id) => run.get(x.key, id)?.outcome === "correct" && run.get(y.key, id)?.outcome !== "correct").length;
    const oa = only(a, b), ob = only(b, a), n = oa + ob;
    const p = n ? Math.min(1, (2 * Array.from({ length: Math.min(oa, ob) + 1 }, (_, k) => binom(n, k)).reduce((s, v) => s + v, 0)) / 2 ** n) : 1;
    const both = groups.find((g) => g.rank === 0)?.ids.length ?? 0;
    const fail = groups.find((g) => g.rank === 2)?.ids.length ?? 0;
    document.getElementById("grid-title").textContent = ob === 0 && oa > 0
      ? `${a.label} solves everything ${b.label} solves, plus ${oa} more`
      : oa === 0 && ob > 0 ? `${b.label} solves everything ${a.label} solves, plus ${ob} more`
        : `${oa} problems only ${a.label} solves, ${ob} only ${b.label}`;
    document.getElementById("grid-caption").textContent =
      `${both} problems are easy for both, ${fail} are hard for both. Only the ${n} problems that exactly one model solves ` +
      `tell the models apart: ${oa} against ${ob}, exact sign test p = ${p.toFixed(2)}` +
      (p >= 0.05 ? ", so on this many problems the difference is not statistically secured." : ".");
  }

  function render() {
    const t = theme();
    const ids = order === "group" ? groups.flatMap((g) => g.ids) : run.ids;
    const x = ids.map((_, i) => i);
    const models = [...run.models].reverse();     // first model on top
    const z = models.map((m) => ids.map((id) => code[run.get(m.key, id)?.outcome] ?? null));
    const text = models.map((m) => ids.map((id) => SYMBOL[run.get(m.key, id)?.outcome] ?? ""));
    const custom = models.map((m) => ids.map((id) => {
      const r = run.get(m.key, id), p = run.problems.get(id);
      return [id, p.gold, r?.answer ?? "–", r?.outcome ?? "not run", hoverText(p.question.slice(0, 220) + (p.question.length > 220 ? " …" : ""))];
    }));
    const o = t.outcome;
    const every = narrow() ? 5 : 1;
    const roomy = (el.clientWidth - 140) / ids.length >= 16;     // room for the ✓ ✗ symbols inside the cells
    const shapes = [], annotations = [];
    if (order === "group") {
      // narrow neighbouring groups get their labels on alternating heights so they never overlap
      const perColumn = Math.max(200, el.clientWidth - 140) / ids.length;
      let start = 0, raised = false;
      for (const g of groups) {
        if (start > 0) shapes.push({ type: "line", xref: "x", yref: "paper", x0: start - 0.5, x1: start - 0.5, y0: 0, y1: 1, line: { color: t.ink, width: 1 } });
        const text = g.rank === 1 ? `${g.short}<br>correct (${g.ids.length})` : `${g.label.replace(/ (correct|failed)$/, "<br>$1")} (${g.ids.length})`;
        const tight = g.ids.length * perColumn < 90;
        raised = tight && !raised;
        annotations.push({ x: start + (g.ids.length - 1) / 2, y: raised ? 1.32 : 1.04, xref: "x", yref: "paper", yanchor: "bottom",
          showarrow: false, text, font: { size: 11, color: t.ink2 } });
        start += g.ids.length;
      }
    }
    draw(el, [{
      type: "heatmap", x, y: models.map((m) => (narrow() ? m.label.split(/[-\s]/)[0] : m.label)), z, text, customdata: custom,
      texttemplate: roomy ? "%{text}" : "", textfont: { size: 11 },
      colorscale: [[0, o.correct], [0.25, o.correct], [0.25, o.wrong], [0.5, o.wrong], [0.5, o["cut off"]], [0.75, o["cut off"]], [0.75, o["no answer"]], [1, o["no answer"]]],
      zmin: -0.5, zmax: 3.5, showscale: false, xgap: 3, ygap: 3,
      hovertemplate: "<b>%{customdata[3]}</b> · %{y}<br>#%{customdata[0]}: answer %{customdata[2]}, correct %{customdata[1]}<br><span style='font-size:12px'>%{customdata[4]}</span><extra></extra>",
    }], layout(t, {
      margin: { l: 10, r: 10, t: order === "group" ? 92 : 14, b: 36 },
      xaxis: axis(t, { tickvals: x.filter((i) => i % every === 0), ticktext: ids.filter((_, i) => i % every === 0).map((id) => `${id}`),
        tickfont: { size: 10, color: t.muted }, showgrid: false, zeroline: false, showline: false, ticks: "", fixedrange: false }),
      yaxis: axis(t, { showgrid: false, zeroline: false, showline: false, ticks: "", tickfont: { size: 13, color: t.ink }, fixedrange: true }),
      shapes, annotations, dragmode: "zoom",
    }), { onClick: (pt) => ui.openProblem(pt.customdata[0]) });
  }
  register("grid", render);

  // Table view: every problem, every model
  const table = h("table", { class: "data-table" },
    h("thead", {}, h("tr", {}, h("th", {}, "#"), h("th", {}, "Correct"), ...run.models.map((m) => h("th", {}, m.label)), h("th", {}, "Group"))),
    h("tbody", {}, ...run.ids.map((id) => h("tr", { "data-id": id, onclick: () => ui.openProblem(id) },
      h("td", { class: "num" }, id), h("td", { class: "num" }, run.problems.get(id).gold),
      ...run.models.map((m) => { const r = run.get(m.key, id); return h("td", {}, r ? `${SYMBOL[r.outcome]} ${r.answer ?? r.outcome}` : "–"); }),
      h("td", { class: "muted" }, groups.find((g) => g.ids.includes(id))?.label)))));
  document.getElementById("grid-table").replaceChildren(table);
}

// ---------- 3.3 explorer (Notebook 02 relplot + pairplot) ----------
function explorer(run, ui) {
  const el = document.getElementById("chart-explorer");
  const preset = document.getElementById("explorer-preset");
  const xs = document.getElementById("explorer-x"), ys = document.getElementById("explorer-y");
  const logy = document.getElementById("explorer-logy");
  const available = Object.keys(FIELDS).filter((f) => run.results.some((r) => r[f] != null));
  const opts = (sel) => sel.replaceChildren(...available.map((f) => h("option", { value: f }, FIELDS[f])));
  opts(xs); opts(ys);
  const presets = PRESETS.filter((p) => available.includes(p.x) && available.includes(p.y));
  preset.replaceChildren(...presets.map((p, i) => h("option", { value: i }, p.label)), h("option", { value: "custom" }, "Custom"));
  const apply = () => {
    const p = presets[preset.value];
    if (!p) return;
    xs.value = p.x; ys.value = p.y;
    logy.checked = false;
  };
  apply();
  preset.onchange = () => { apply(); render(); };
  xs.onchange = ys.onchange = () => { preset.value = "custom"; render(); };
  logy.onchange = render;

  function render() {
    const t = theme();
    const fx = xs.value, fy = ys.value;
    const stack = narrow();
    const n = run.models.length;
    const traces = [], shapes = [], annotations = [];
    const outcomes = presentOutcomes(run);
    run.models.forEach((m, i) => {
      const ax = i ? String(i + 1) : "";
      for (const o of outcomes) {
        const rows = run.byModel.get(m.key).filter((r) => r.outcome === o && r[fx] != null && r[fy] != null);
        traces.push({
          type: "scatter", mode: "markers", name: o, legendgroup: o, showlegend: i === 0,
          xaxis: `x${ax}`, yaxis: `y${ax}`, x: rows.map((r) => r[fx]), y: rows.map((r) => r[fy]),
          customdata: rows.map((r) => [r.id, r.answer ?? "–"]),
          marker: { color: t.outcome[o], symbol: MARKER[o], size: o === "correct" ? 9 : 11, line: { color: t.page, width: 1.5 }, opacity: 0.9 },
          hovertemplate: `<b>%{y:,.4~r}</b> ${FIELDS[fy].toLowerCase()}<br>%{x:,.4~r} ${FIELDS[fx].toLowerCase()}<br>#%{customdata[0]} · ${o} · answer %{customdata[1]}<extra>${m.label}</extra>`,
        });
      }
      annotations.push({ text: `<b>${m.label}</b>`, xref: `x${ax} domain`, yref: `y${ax} domain`, x: 0, y: 1.02, xanchor: "left",
        yanchor: "bottom", showarrow: false, font: { size: 13, color: t.ink } });
      if (fy === "n_tokens" && m.max_new_tokens) {
        shapes.push({ type: "line", xref: `x${ax} domain`, x0: 0, x1: 1, yref: `y${ax}`, y0: m.max_new_tokens, y1: m.max_new_tokens,
          line: { color: t.muted, width: 1 } });
        annotations.push({ text: `token limit ${fmt(m.max_new_tokens)}`, xref: `x${ax} domain`, x: 1, xanchor: "right", yref: `y${ax}`,
          y: m.max_new_tokens, yanchor: "bottom", showarrow: false, font: { size: 11, color: t.muted } });
      }
    });
    const lay = layout(t, {
      grid: { rows: stack ? n : 1, columns: stack ? 1 : n, pattern: "independent", xgap: 0.08, ygap: 0.32 },
      margin: { l: 64, r: 16, t: 64, b: 56 },
      legend: { ...layout(t).legend, y: 1.1 },
    });
    run.models.forEach((m, i) => {
      const k = i ? String(i + 1) : "";
      lay[`xaxis${k}`] = axis(t, { title: FIELDS[fx], tickformat: fx === "repeated_share" ? ".0%" : undefined });
      lay[`yaxis${k}`] = axis(t, { title: i === 0 || stack ? FIELDS[fy] : undefined, type: logy.checked ? "log" : "linear",
        tickformat: fy === "repeated_share" ? ".0%" : undefined, rangemode: logy.checked ? undefined : "tozero" });
    });
    lay.shapes = shapes;
    lay.annotations = annotations;
    el.style.height = stack ? `${360 * n}px` : "440px";
    draw(el, traces, lay, { onClick: (pt) => ui.openProblem(pt.customdata[0]) });
  }
  register("explorer", render);
}

// ---------- 3.4 response length by outcome ----------
function lengthByOutcome(run, ui) {
  const el = document.getElementById("chart-length");
  function render() {
    const t = theme();
    const outcomes = presentOutcomes(run);
    const n = run.models.length;
    const traces = [], annotations = [];
    run.models.forEach((m, i) => {
      const ax = i ? String(i + 1) : "";
      for (const o of outcomes) {
        const rows = run.byModel.get(m.key).filter((r) => r.outcome === o);
        if (!rows.length) continue;
        traces.push({
          type: "box", name: o, x: rows.map(() => `${SYMBOL[o]} ${o}`), y: rows.map((r) => r.n_tokens),
          xaxis: `x${ax}`, yaxis: `y${ax}`, customdata: rows.map((r) => r.id), boxpoints: "all", jitter: 0.5, pointpos: 0,
          fillcolor: "rgba(0,0,0,0)", line: { color: t.ink2, width: 1 }, whiskerwidth: 0.4, hoveron: "points",
          marker: { color: t.outcome[o], size: 8, symbol: MARKER[o], line: { color: t.page, width: 1 } },
          hovertemplate: `<b>%{y:,} tokens</b><br>#%{customdata} · ${o}<extra>${m.label}</extra>`, showlegend: false,
        });
      }
      annotations.push({ text: `<b>${m.label}</b>`, xref: `x${ax} domain`, yref: "paper", x: 0.5, y: 1.0, yanchor: "bottom",
        showarrow: false, font: { size: 13, color: t.ink } });
    });
    const lay = layout(t, {
      grid: { rows: 1, columns: n, pattern: "independent", xgap: 0.1 }, margin: { l: 64, r: 10, t: 32, b: 44 }, annotations,
    });
    run.models.forEach((m, i) => {
      const k = i ? String(i + 1) : "";
      lay[`xaxis${k}`] = axis(t, { showgrid: false, categoryorder: "array", categoryarray: outcomes.map((o) => `${SYMBOL[o]} ${o}`) });
      lay[`yaxis${k}`] = axis(t, { type: "log", title: i === 0 ? "tokens generated (log scale)" : undefined,
        matches: i === 0 ? undefined : "y", tickvals: [100, 200, 500, 1000, 2000, 5000, 10000],
        ticktext: ["100", "200", "500", "1,000", "2,000", "5,000", "10,000"] });
    });
    draw(el, traces, lay, { onClick: (pt) => ui.openProblem(pt.customdata) });
  }
  register("length", render);
}

// ---------- 3.5 correlation heatmap ----------
function correlation(run) {
  const el = document.getElementById("chart-corr");
  const seg = document.getElementById("corr-model");
  let key = run.models[0].key;
  seg.replaceChildren(...run.models.map((m, i) => h("button", { type: "button", "aria-pressed": String(i === 0), "data-key": m.key }, m.label)));
  seg.onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    key = b.dataset.key;
    seg.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    render();
  };
  function render() {
    const t = theme();
    const rows = run.byModel.get(key);
    const fields = CORR_FIELDS.filter((f) => rows.some((r) => r[f] != null));
    const labels = fields.map((f) => CORR_LABELS[f]);
    const z = fields.map((fa, i) => fields.map((fb, j) => (j <= i ? spearman(rows.map((r) => r[fa]), rows.map((r) => r[fb])) : null)));
    draw(el, [{
      type: "heatmap", x: labels, y: labels, z, zmin: -1, zmax: 1, xgap: 2, ygap: 2,
      colorscale: [[0, t.div[0]], [0.5, t.div[1]], [1, t.div[2]]],
      texttemplate: "%{z:.2f}", textfont: { size: 12 }, hoverongaps: false,
      colorbar: { thickness: 10, len: 0.8, tickfont: { color: t.muted, size: 11 }, outlinewidth: 0 },
      hovertemplate: "<b>ρ = %{z:.2f}</b><br>%{y} × %{x}<extra></extra>",
    }], layout(t, {
      margin: { l: 96, r: 10, t: 16, b: 80 },
      xaxis: axis(t, { showgrid: false, tickangle: -30, tickfont: { color: t.ink2, size: 12 } }),
      yaxis: axis(t, { showgrid: false, autorange: "reversed", tickfont: { color: t.ink2, size: 12 } }),
    }));
  }
  register("corr", render);
}
