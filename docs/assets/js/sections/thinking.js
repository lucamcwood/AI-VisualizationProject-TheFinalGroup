// Section 05: inside the thinking model's thinking (Notebook 03, section 4).
import { OUTCOMES, SYMBOL, MARKER, register, theme, layout, axis, draw, empty, fmt, pct, median, spearman, h } from "../plot.js";

export function renderThinking(run, ui) {
  const m = run.thinker;
  const ids = ["chart-timeline", "chart-lanes", "chart-hesitation"];
  if (!m) {
    ids.forEach((id) => empty(document.getElementById(id), "No model in this run thinks before it answers (<code>thinks: True</code>)."));
    return;
  }
  document.getElementById("thinking-intro").textContent =
    `${m.label} writes long thinking in <think> … </think> before it answers. We search it for the moments where the ` +
    "correct answer is stated as a result (e.g. “= 18”, “is 18”), and for hesitation words. What is all that text for?";
  timeline(run, m, ui);
  lanes(run, m);
  hesitation(run, m, ui);
}

// ---------- 5.1 answer timeline ----------
function timeline(run, m, ui) {
  const el = document.getElementById("chart-timeline");
  const sortSel = document.getElementById("timeline-sort");
  const rows = run.byModel.get(m.key).filter((r) => r.think_tokens != null);
  if (!rows.length) { empty(el, "No thinking statistics in this run."); return; }

  const ok = rows.filter((r) => r.outcome === "correct" && !r.gold_in_question && r.gold_first != null);
  document.getElementById("timeline-title").textContent = `${m.label}: when does the correct result appear?`;
  if (ok.length) {
    const before = median(ok.map((r) => r.gold_first / r.think_tokens));
    document.getElementById("timeline-caption").textContent =
      `For the ${ok.length} correct answers the correct result is first stated after a median ${pct(before)} of the thinking ` +
      `(${fmt(median(ok.map((r) => r.gold_first)))} tokens). The remaining ${pct(1 - before)} come after it, and the result ` +
      `is stated ${fmt(median(ok.map((r) => r.gold_count)))} times (median) before the thinking stops.`;
  }
  sortSel.onchange = render;

  function render() {
    const t = theme();
    const key = { length: (r) => r.think_tokens, first: (r) => r.gold_first ?? Infinity, id: (r) => r.id }[sortSel.value];
    let y = 0;
    const placed = [], groupLabels = [];
    for (const o of OUTCOMES) {
      const part = rows.filter((r) => r.outcome === o).sort((a, b) => key(a) - key(b) || a.id - b.id);
      if (!part.length) continue;
      groupLabels.push({ y, text: `${SYMBOL[o]} ${o} (${part.length})` });
      y += 1.4;
      for (const r of part) placed.push({ r, y: y++ });
      y += 0.8;
    }
    const seen = placed.filter((p) => p.r.gold_first != null);
    const never = placed.filter((p) => p.r.gold_first == null);
    const cd = (p) => [p.r.id, p.r.think_tokens, p.r.gold_first, p.r.gold_first != null ? pct(p.r.gold_first / p.r.think_tokens) : "", p.r.gold_count, p.r.outcome];
    const bar = { type: "bar", orientation: "h", width: 0.72, showlegend: false };
    const traces = [
      { ...bar, name: "before", y: seen.map((p) => p.y), x: seen.map((p) => p.r.gold_first), base: 0, marker: { color: t.before },
        customdata: seen.map(cd), hovertemplate: "<b>#%{customdata[0]}</b> · %{customdata[5]}<br>correct result first at token %{customdata[2]:,.0f} (%{customdata[3]})<br>thinking %{customdata[1]:,.0f} tokens · stated %{customdata[4]}×<extra></extra>" },
      { ...bar, name: "after", y: seen.map((p) => p.y), x: seen.map((p) => p.r.think_tokens - p.r.gold_first), base: seen.map((p) => p.r.gold_first),
        marker: { color: t.after }, customdata: seen.map(cd),
        hovertemplate: "<b>#%{customdata[0]}</b> · %{customdata[5]}<br>after the correct result: %{x:,.0f} tokens<br>thinking %{customdata[1]:,.0f} tokens · stated %{customdata[4]}×<extra></extra>" },
      { ...bar, name: "never", y: never.map((p) => p.y), x: never.map((p) => p.r.think_tokens), base: 0, marker: { color: t.outcome["cut off"] },
        customdata: never.map(cd), hovertemplate: "<b>#%{customdata[0]}</b> · %{customdata[5]}<br>thinking %{customdata[1]:,.0f} tokens<br>the correct result never appears<extra></extra>" },
      { type: "scatter", mode: "markers", showlegend: false, y: seen.map((p) => p.y), x: seen.map((p) => p.r.gold_first),
        customdata: seen.map(cd), hoverinfo: "skip",
        marker: { size: 9, color: seen.map((p) => (p.r.gold_in_question ? t.page : t.outcome.correct)),
          line: { color: seen.map((p) => (p.r.gold_in_question ? t.outcome.correct : t.page)), width: 2 } } },
      { type: "scatter", mode: "markers", showlegend: false,
        y: placed.filter((p) => p.r.wrong_first != null).map((p) => p.y), x: placed.filter((p) => p.r.wrong_first != null).map((p) => p.r.wrong_first),
        customdata: placed.filter((p) => p.r.wrong_first != null).map(cd),
        marker: { symbol: "x", size: 11, color: t.outcome.wrong, line: { color: t.page, width: 1 } },
        hovertemplate: "<b>#%{customdata[0]}</b><br>its wrong final answer first stated at token %{x:,.0f}<extra></extra>" },
    ];
    const limit = m.max_new_tokens;
    const height = placed.length * 15 + groupLabels.length * 34 + 90;
    el.style.height = `${height}px`;
    draw(el, traces, layout(t, {
      barmode: "overlay", margin: { l: 52, r: 16, t: 34, b: 52 },
      xaxis: axis(t, { title: "position in the thinking (tokens)", range: [0, (limit || Math.max(...rows.map((r) => r.think_tokens))) * 1.04], zeroline: false }),
      yaxis: axis(t, { tickvals: placed.map((p) => p.y), ticktext: placed.map((p) => `#${p.r.id}${p.r.gold_in_question ? "*" : ""}`),
        tickfont: { size: 10, color: t.muted }, autorange: "reversed", showgrid: false, zeroline: false }),
      shapes: limit ? [{ type: "line", x0: limit, x1: limit, yref: "paper", y0: 0, y1: 1, line: { color: t.muted, width: 1 } }] : [],
      annotations: [
        ...(limit ? [{ x: limit, y: 1, yref: "paper", yanchor: "bottom", xanchor: "right", text: `token limit ${fmt(limit)}`, showarrow: false, font: { size: 11, color: t.muted } }] : []),
        ...groupLabels.map((g) => ({ x: 0, xref: "paper", xanchor: "left", y: g.y + 0.5, text: `<b>${g.text}</b>`, showarrow: false, font: { size: 12, color: t.ink } })),
      ],
    }), { onClick: (pt) => ui.openProblem(pt.customdata[0]) });
  }
  register("timeline", render);
}

// ---------- 5.2 value lanes ----------
function lanes(run, m) {
  const el = document.getElementById("chart-lanes");
  const sel = document.getElementById("lanes-select");
  const data = run.lanes;
  if (!data?.problems) { sel.replaceChildren(); empty(el, "No value lanes in this run."); return; }
  const featured = (data.featured || []).filter((f) => data.problems[f.id]);
  const all = Object.keys(data.problems).map(Number).sort((a, b) => a - b);
  sel.replaceChildren(
    ...(featured.length ? [h("optgroup", { label: "Featured" }, ...featured.map((f) => h("option", { value: f.id }, `#${f.id}: ${f.label}`)))] : []),
    h("optgroup", { label: "All problems" }, ...all.map((id) => {
      const r = run.get(data.model, id);
      return h("option", { value: `all|${id}` }, `#${id}${r ? ` · ${SYMBOL[r.outcome]} ${r.outcome}` : ""}`);
    })));
  const current = () => Number(sel.value.replace(/^all\|/, ""));
  sel.value = featured.length ? String(featured[0].id) : `all|${all[0]}`;
  sel.onchange = render;

  function render() {
    const t = theme();
    const id = current();
    const p = data.problems[id];
    const r = run.get(data.model, id);
    const gold = run.problems.get(id)?.gold;
    const final = r?.outcome === "wrong" ? r.answer : null;
    const counts = new Map();
    for (const [, v] of p.values) counts.set(v, (counts.get(v) || 0) + 1);
    const lanesList = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([v]) => v);
    for (const must of [gold, final]) if (must && !lanesList.includes(must)) lanesList.push(must);
    lanesList.sort((a, b) => Number(a) - Number(b));
    const tick = (v) => `${v}${v === gold ? "  ✓" : v === final ? "  ✗" : ""}`;
    const dots = (filter, color, name) => {
      const pts = p.values.filter(([, v]) => lanesList.includes(v) && filter(v));
      return { type: "scatter", mode: "markers", name, x: pts.map((q) => q[0]), y: pts.map((q) => tick(q[1])),
        marker: { size: 10, color, line: { color: t.page, width: 1.5 } },
        hovertemplate: "<b>= %{y}</b><br>at token %{x:,.0f}<extra></extra>" };
    };
    const traces = [
      { type: "bar", orientation: "h", x: lanesList.map(() => p.think_tokens), y: lanesList.map(tick), marker: { color: t.band },
        width: 0.78, hoverinfo: "skip", showlegend: false },
      dots((v) => v !== gold && v !== final, t.ink2, "other values"),
      dots((v) => v === gold, t.outcome.correct, `correct answer (${gold})`),
      ...(final ? [dots((v) => v === final, t.outcome.wrong, `final answer (${final})`)] : []),
    ];
    el.style.height = `${Math.max(300, lanesList.length * 34 + 110)}px`;
    draw(el, traces, layout(t, {
      barcornerradius: 3, margin: { l: 72, r: 12, t: 40, b: 52 }, legend: { ...layout(t).legend, y: 1.04 },
      xaxis: axis(t, { range: [0, p.think_tokens * 1.02], title: `position in the thinking (tokens) · #${id}, ${r?.outcome ?? ""}`, zeroline: false }),
      yaxis: axis(t, { type: "category", categoryorder: "array", categoryarray: lanesList.map(tick), showgrid: false, tickfont: { color: t.ink, size: 12 } }),
    }));
  }
  register("lanes", render);
}

// ---------- 5.3 hesitation ----------
function hesitation(run, m, ui) {
  const el = document.getElementById("chart-hesitation");
  const rows = run.byModel.get(m.key).filter((r) => r.hesitation_per_1k != null);
  if (!rows.length) { empty(el, "No hesitation counts in this run."); return; }
  const ok = rows.filter((r) => r.outcome === "correct");
  const rhoAll = spearman(rows.map((r) => r.n_tokens), rows.map((r) => r.hesitation_per_1k));
  const rhoOk = spearman(ok.map((r) => r.n_tokens), ok.map((r) => r.hesitation_per_1k));
  const others = run.models.filter((x) => x !== m).map((x) => {
    const total = run.byModel.get(x.key).reduce((s, r) => s + (r.hesitations || 0), 0);
    return `${x.label}: ${fmt(total)} hesitation words in total`;
  });
  const medians = OUTCOMES.map((o) => [o, median(rows.filter((r) => r.outcome === o).map((r) => r.hesitation_per_1k))]).filter(([, v]) => !Number.isNaN(v));
  document.getElementById("hesitation-caption").textContent =
    `Hesitation words (wait, hmm, let me check, …) per 1,000 tokens against output length, one dot per problem. ` +
    `Rank correlation with length: ${fmt(rhoAll, 2)} (all), ${fmt(rhoOk, 2)} (correct only). Median rate: ` +
    medians.map(([o, v]) => `${fmt(v, 1)} ${o}`).join(", ") + `. ${others.join("; ")}${others.length ? "." : ""}`;

  function render() {
    const t = theme();
    const traces = OUTCOMES.map((o) => {
      const d = rows.filter((r) => r.outcome === o);
      if (!d.length) return null;
      return {
        type: "scatter", mode: o === "correct" ? "markers" : "markers+text", name: `${o} (${d.length})`,
        x: d.map((r) => r.n_tokens), y: d.map((r) => r.hesitation_per_1k), text: d.map((r) => (o === "correct" ? "" : `#${r.id}`)),
        textposition: "top center", textfont: { size: 11, color: t.ink2 }, customdata: d.map((r) => [r.id, r.hesitations]),
        marker: { color: t.outcome[o], symbol: MARKER[o], size: o === "correct" ? 9 : 11, line: { color: t.page, width: 1.5 } },
        hovertemplate: `<b>%{y:.1f}</b> per 1,000 tokens (%{customdata[1]} words)<br>%{x:,} tokens · #%{customdata[0]} · ${o}<extra></extra>`,
      };
    }).filter(Boolean);
    const limit = m.max_new_tokens;
    const ticks = [250, 500, 1000, 2000, 4000, 8000].filter((v) => !limit || v < limit * 0.9).concat(limit ? [limit] : []);
    draw(el, traces, layout(t, {
      margin: { l: 56, r: 16, t: 40, b: 56 },
      xaxis: axis(t, { type: "log", title: "tokens generated (log scale)", tickvals: ticks, ticktext: ticks.map((v) => (v === limit ? `${fmt(v)} (limit)` : fmt(v))) }),
      yaxis: axis(t, { title: "hesitation words per 1,000 tokens", rangemode: "tozero" }),
    }), { onClick: (pt) => ui.openProblem(pt.customdata[0]) });
  }
  register("hesitation", render);
}
