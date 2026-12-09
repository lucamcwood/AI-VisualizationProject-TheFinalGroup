// Section 07: Phase 2, inside the model (Notebook 05). Everything here is read from phase2.json, which only a real
// export writes (the appendix of Notebook 05), so a demo run shows the empty notes instead of charts.
import { SYMBOL, register, theme, layout, axis, draw, empty, fmt, pct, mean, median, h, wilson, narrow } from "../plot.js";

const NONE = "No Phase 2 results in this run. Run Notebook 05 and its export cell (appendix), then copy the files " +
  "into <code>docs/data/</code>.";
const CHARTS = ["lens", "detect", "paths", "probe", "number", "number-final", "lock", "entropy", "entropy-case",
  "surprise", "surprise-case", "cka"];
const RANK_TICKS = { tickvals: [0, 1, 2, 3, 4, 5], ticktext: ["1", "10", "100", "1k", "10k", "100k"] };

const $ = (id) => document.getElementById(id);
const ids = (obj) => Object.keys(obj || {}).map(Number).sort((a, b) => a - b);

export function renderPhase2(run, ui) {
  const p = run.phase2;
  if (!p) {
    CHARTS.forEach((c) => empty($(`chart-p2-${c}`), NONE));
    document.querySelectorAll("#inside select").forEach((s) => s.replaceChildren());
    return;
  }
  const models = p.models.map((key, index) => ({ key, index, label: run.model[key]?.label ?? p.labels?.[key] ?? key,
    short: p.labels?.[key] ?? key }));
  const color = (t, m) => t.series[(run.model[m.key]?.index ?? m.index) % t.series.length];
  const ctx = { run, ui, p, models, color };
  for (const [name, fn] of [["lens", lens], ["detect", detection], ["paths", paths], ["probe", probe],
    ["number", numberGrid], ["number-final", numberFinal], ["lock", lockIn], ["entropy", entropyAround],
    ["entropy-case", entropyCase], ["surprise", surpriseTokens], ["surprise-case", surpriseCase], ["cka", cka]]) {
    try { fn(ctx); } catch (err) { console.error(`phase 2 chart ${name} failed`, err); empty($(`chart-p2-${name}`), "This chart could not be drawn from phase2.json."); }
  }
}

// Options "#8 · R1 … · Qwen ✗" for a problem select; `values` maps option value -> problem id
function fillSelect(sel, values, label, preferred) {
  sel.replaceChildren(...values.map((v) => h("option", { value: v }, label(v))));
  sel.value = values.map(String).includes(String(preferred)) ? String(preferred) : String(values[0]);
}
const outcomeTag = (p, models, id) => models.map((m) => `${m.short} ${SYMBOL[p.outcome[m.key]?.[id]] ?? ""}`).join(" · ");
const seqScale = (t, reverse = false) => {
  const s = reverse ? [...t.seq].reverse() : t.seq;
  return s.map((c, i) => [i / (s.length - 1), c]);
};

// Side-by-side panels: axis names and layout keys for panel k of n
function panels(n, gap = 0.07) {
  const w = (1 - gap * (n - 1)) / n;
  return Array.from({ length: n }, (_, k) => ({
    x: k ? `x${k + 1}` : "x", y: k ? `y${k + 1}` : "y",
    xKey: k ? `xaxis${k + 1}` : "xaxis", yKey: k ? `yaxis${k + 1}` : "yaxis",
    domain: [k * (w + gap), k * (w + gap) + w], center: k * (w + gap) + w / 2,
  }));
}
const panelTitle = (t, pn, text) => ({ xref: "paper", yref: "paper", x: pn.domain[0], xanchor: "left", y: 1, yanchor: "bottom",
  yshift: 4, showarrow: false, text: `<b>${text}</b>`, font: { size: 13, color: t.ink } });

// ---------- 7.1 logit lens ----------
function lens({ p, models, ui }) {
  const el = $("chart-p2-lens"), sel = $("p2-lens-select");
  const all = ids(p.lens);
  fillSelect(sel, all, (id) => `#${id} · ${outcomeTag(p, models, id)}`, 8);
  sel.onchange = render;

  function render() {
    const t = theme();
    const id = Number(sel.value), e = p.lens[id];
    const pn = panels(models.length);
    const lay = layout(t, { margin: { l: 56, r: 16, t: 34, b: 56 }, shapes: [], annotations: [] });
    const traces = models.map((m, k) => {
      const d = e[m.key];
      lay[pn[k].xKey] = axis(t, { domain: pn[k].domain, anchor: pn[k].y, title: "position in the reasoning (tokens)", zeroline: false, showgrid: false });
      lay[pn[k].yKey] = axis(t, { anchor: pn[k].x, title: k ? undefined : "layer", showticklabels: !k, matches: k ? "y" : undefined, zeroline: false, showgrid: false });
      lay.annotations.push(panelTitle(t, pn[k], `${m.label} · ${p.outcome[m.key][id]}`));
      if (d.written != null) {
        lay.shapes.push({ type: "line", xref: pn[k].x, yref: `${pn[k].y} domain`, x0: d.written, x1: d.written, y0: 0, y1: 1, line: { color: t.ink, width: 1.5, dash: "dash" } });
      }
      return { type: "heatmap", x: d.x, y: d.z.map((_, l) => l + 1), z: d.z, xaxis: pn[k].x, yaxis: pn[k].y, coloraxis: "coloraxis",
        customdata: d.z.map((row) => row.map((v) => fmt(10 ** v))),
        hovertemplate: `${m.label}<br>position %{x} · layer %{y}<br>rank ≈ %{customdata}<extra></extra>` };
    });
    lay.coloraxis = { cmin: 0, cmax: 5.2, colorscale: seqScale(t, true),
      colorbar: { ...RANK_TICKS, title: { text: "rank", font: { color: t.muted, size: 11 } }, thickness: 10, outlinewidth: 0, tickfont: { color: t.muted, size: 11 } } };
    $("p2-lens-title").textContent = `#${id}, correct answer ${e.gold}: rank of its first token “${e.target}” in every layer`;
    draw(el, traces, lay, { onClick: () => ui.openProblem(id) });
  }
  register("p2-lens", render);
}

// ---------- 7.2 detection before the number is written ----------
function detection({ p, models, color }) {
  const el = $("chart-p2-detect");
  const stats = models.map((m) => {
    const rows = Object.values(p.detection[m.key]);
    const any = rows.map((r) => r.any).filter((v) => v != null);
    return { m, n: any.length, found: any.filter((v) => v >= 0).sort((a, b) => a - b),
      final: rows.map((r) => r.final).filter((v) => v != null && v >= 0).length };
  });
  $("p2-detect-title").textContent = "Detected before it is written: " +
    stats.map((s) => `${s.m.short} ${s.found.length}/${s.n}`).join(" · ");
  $("p2-detect-caption").textContent =
    `Share of problems in which the first token of the correct answer is among the top ${p.threshold} predictions (in any layer) ` +
    `before the model writes the number. Band: 95% Wilson interval. With the last layer only: ` +
    stats.map((s) => `${s.m.label} ${s.final}/${s.n}`).join(", ") + ". The first token is only the first digit, so this " +
    "fires for failed answers as often as for correct ones.";

  function render() {
    const t = theme();
    const traces = stats.flatMap(({ m, n, found }) => {
      const x = [0, ...found, 100];
      const k = x.map((v) => found.filter((f) => f <= v).length);
      const band = k.map((c) => wilson(c, n));
      const c = color(t, m);
      return [
        { type: "scatter", mode: "lines", x: [...x, ...[...x].reverse()], y: [...band.map((b) => b[1]), ...band.map((b) => b[0]).reverse()],
          fill: "toself", fillcolor: c, opacity: 0.15, line: { width: 0, shape: "hv" }, hoverinfo: "skip", showlegend: false },
        { type: "scatter", mode: "lines", name: `${m.label} (n=${n})`, x, y: k.map((c2) => c2 / n), customdata: k,
          line: { color: c, width: 2.5, shape: "hv" }, hovertemplate: `${m.label}: %{customdata} of ${n} by %{x:.1f}% of the reasoning<extra></extra>` },
      ];
    });
    draw(el, traces, layout(t, {
      margin: { l: 56, r: 16, t: 40, b: 52 },
      xaxis: axis(t, { title: "reasoning progress (%)", range: [0, 100], zeroline: false }),
      yaxis: axis(t, { title: "problems detected", tickformat: ".0%", range: [0, 1.02], zeroline: false }),
    }));
  }
  register("p2-detect", render);
}

// ---------- 7.3 last-layer paths ----------
function paths({ p, models, ui }) {
  const el = $("chart-p2-paths"), sel = $("p2-paths-select");
  const failed = (m, id) => p.outcome[m.key][id] !== "correct";
  fillSelect(sel, ids(p.paths[models[0].key].points), (id) => `#${id} · ${outcomeTag(p, models, id)}`, 3);
  sel.onchange = render;
  const caption = models.map((m) => {
    const c = p.paths[m.key]?.cosine || [];
    return `${m.label}: ` + c.map((g) => `${g.outcome.toLowerCase()} (${g.n}) ${fmt(g.median[Math.floor(g.median.length / 2)], 2)} → ${fmt(g.median.at(-1), 2)}`).join(", ");
  }).join("; ");
  $("p2-paths-caption").textContent =
    "The last layer at 0%, 10%, … 100% of the reasoning, projected with one PCA per model. Faint: one line per answer. " +
    "Bold: the median path of the correct and of the failed answers, from the end of the prompt (ring) to the end of the " +
    "reasoning (arrow); black: the picked problem. Median cosine distance from the end of the prompt at 50% → 100% of the " +
    `reasoning (0 = same direction, 1 = unrelated): ${caption}. Click a line to read the problem.`;

  // One path drawn bold: ring at the end of the prompt, small dots at the checkpoints, arrow at the end
  const bold = (t, pts, color, width, extra) => {
    const last = pts.length - 1;
    return { type: "scatter", mode: "lines+markers", x: pts.map((q) => q[0]), y: pts.map((q) => q[1]), line: { color, width },
      marker: { symbol: pts.map((_, j) => (j === last ? "arrow" : "circle")), angleref: "previous", color: pts.map((_, j) => (j ? color : t.page)),
        size: pts.map((_, j) => (j === last ? 14 : j ? width + 3 : 11)), line: { color: pts.map((_, j) => (j ? t.page : color)), width: pts.map((_, j) => (j ? 1 : 2.5)) } },
      ...extra };
  };

  function render() {
    const t = theme(), stack = narrow(), pick = Number(sel.value);
    el.style.height = stack ? "820px" : "460px";
    const lay = layout(t, { grid: { rows: stack ? models.length : 1, columns: stack ? 1 : models.length, pattern: "independent", xgap: 0.08, ygap: 0.2 },
      margin: { l: 48, r: 16, t: 34, b: 52 }, annotations: [], showlegend: true, legend: { ...layout(t).legend, y: stack ? -0.08 : -0.18, yanchor: "top" } });
    const traces = [];
    models.forEach((m, k) => {
      const d = p.paths[m.key], ax = k ? String(k + 1) : "", on = { xaxis: `x${ax}`, yaxis: `y${ax}` };
      lay[`xaxis${ax}`] = axis(t, { title: `PC 1 (${pct(d.variance[0], 1)})`, zeroline: false });
      lay[`yaxis${ax}`] = axis(t, { title: `PC 2 (${pct(d.variance[1], 1)})`, zeroline: false });
      lay.annotations.push({ text: `<b>${m.label}</b>`, xref: `x${ax} domain`, yref: `y${ax} domain`, x: 0, y: 1.02, xanchor: "left",
        yanchor: "bottom", showarrow: false, font: { size: 13, color: t.ink } });
      const answer = `${m.label} #%{customdata[0]} · %{customdata[2]}<br>%{customdata[1]}% of the reasoning<extra></extra>`;
      for (const id of ids(d.points)) {
        const pts = d.points[id], bad = failed(m, id);
        traces.push({ type: "scatter", mode: "lines", ...on, x: pts.map((q) => q[0]), y: pts.map((q) => q[1]),
          line: { color: bad ? t.outcome.wrong : t.outcome.correct, width: 1 }, opacity: bad ? 0.22 : 0.1,
          legendgroup: bad ? "bad" : "ok", showlegend: false, customdata: pts.map((_, j) => [id, j * 10, p.outcome[m.key][id]]), hovertemplate: answer });
      }
      for (const bad of [false, true]) {
        const group = ids(d.points).filter((id) => failed(m, id) === bad);
        if (!group.length) continue;
        const mid = d.points[group[0]].map((_, j) => [0, 1].map((c) => median(group.map((id) => d.points[id][j][c]))));
        const what = bad ? "wrong or cut off" : "correct";
        if (!bad) {   // name the two ends once, above or below the point, away from the cloud in between
          const cy = mean(mid.slice(1, -1).map((q) => q[1]));
          for (const [q, text] of [[mid[0], "end of the prompt"], [mid.at(-1), "end of the reasoning"]]) {
            lay.annotations.push({ text, xref: `x${ax}`, yref: `y${ax}`, x: q[0], y: q[1], showarrow: false, font: { size: 12, color: t.ink2 },
              yanchor: q[1] > cy ? "bottom" : "top", yshift: q[1] > cy ? 9 : -9, bgcolor: t.page });
          }
        }
        traces.push(bold(t, mid, bad ? t.outcome.wrong : t.outcome.correct, 3.5, { ...on, name: `${what} · median path`,
          legendgroup: bad ? "bad" : "ok", showlegend: k === 0, customdata: mid.map((_, j) => [null, j * 10]),
          hovertemplate: `${m.label} · median of ${group.length} ${what} answers<br>%{customdata[1]}% of the reasoning<extra></extra>` }));
      }
      const pts = d.points[pick];
      if (pts) {
        traces.push(bold(t, pts, t.ink, 2, { ...on, name: `#${pick} (picked)`, legendgroup: "pick", showlegend: k === 0,
          customdata: pts.map((_, j) => [pick, j * 10, p.outcome[m.key][pick]]), hovertemplate: answer }));
      }
    });
    draw(el, traces, lay, { onClick: (pt) => pt.customdata?.[0] != null && ui.openProblem(pt.customdata[0]) });
  }
  register("p2-paths", render);
}

// ---------- 7.4 linear probe ----------
function probe({ p, models }) {
  const el = $("chart-p2-probe");
  const have = models.filter((m) => p.probe?.[m.key]);
  if (!have.length) { empty(el, "No probe results (too few failed answers)."); return; }
  $("p2-probe-caption").textContent =
    "AUC of a linear probe that tells failed from correct answers from the hidden state (cross-validated; 0.5 = chance, 1 = perfect). " +
    have.map((m) => {
      const d = p.probe[m.key];
      return `${m.label}: ${d.failed} failed of ${d.n}, shuffled labels reach ${fmt(d.shuffled[0], 2)}–${fmt(d.shuffled[1], 2)}`;
    }).join("; ") + ". Only values above the shuffled range mean something.";

  function render() {
    const t = theme();
    const pn = panels(have.length);
    const lay = layout(t, { margin: { l: 56, r: 16, t: 34, b: 52 }, annotations: [] });
    const traces = have.map((m, k) => {
      lay[pn[k].xKey] = axis(t, { domain: pn[k].domain, anchor: pn[k].y, title: "reasoning progress", type: "category", showgrid: false });
      lay[pn[k].yKey] = axis(t, { anchor: pn[k].x, title: k ? undefined : "layer", type: "category", showticklabels: !k, showgrid: false });
      lay.annotations.push(panelTitle(t, pn[k], m.label));
      return { type: "heatmap", xaxis: pn[k].x, yaxis: pn[k].y, x: p.probe.checkpoints.map((c) => `${c}%`), y: p.probe.layers.map(String),
        z: p.probe[m.key].auc, zmin: 0, zmax: 1, colorscale: [[0, t.div[0]], [0.5, t.div[1]], [1, t.div[2]]], showscale: k === have.length - 1,
        texttemplate: "%{z:.2f}", textfont: { size: 10 }, xgap: 1, ygap: 1,
        colorbar: { thickness: 10, outlinewidth: 0, tickfont: { color: t.muted, size: 11 } },
        hovertemplate: `${m.label}<br>layer %{y} · %{x}<br>AUC %{z:.2f}<extra></extra>` };
    });
    draw(el, traces, lay);
  }
  register("p2-probe", render);
}

// ---------- 7.5 whole number: mean probability per layer and cut point ----------
function numberGrid({ p, models }) {
  const el = $("chart-p2-number");
  const f = p.number.fractions.map((x) => x * 100);

  function render() {
    const t = theme();
    const pn = panels(models.length);
    const lay = layout(t, { margin: { l: 56, r: 16, t: 34, b: 56 }, annotations: [] });
    const traces = models.map((m, k) => {
      const grid = p.number[m.key].mean;
      lay[pn[k].xKey] = axis(t, { domain: pn[k].domain, anchor: pn[k].y, title: "reasoning kept (%)", zeroline: false, showgrid: false });
      lay[pn[k].yKey] = axis(t, { anchor: pn[k].x, title: k ? undefined : "layer", showticklabels: !k, matches: k ? "y" : undefined, zeroline: false, showgrid: false });
      lay.annotations.push(panelTitle(t, pn[k], m.label));
      return { type: "heatmap", xaxis: pn[k].x, yaxis: pn[k].y, x: f, y: grid.map((_, l) => l + 1), z: grid, zmin: 0, zmax: 1,
        colorscale: seqScale(t), showscale: k === models.length - 1, xgap: 1,
        colorbar: { thickness: 10, outlinewidth: 0, tickformat: ".0%", tickfont: { color: t.muted, size: 11 } },
        hovertemplate: `${m.label}<br>layer %{y} · %{x}% of the reasoning<br>mean P(correct number) %{z:.1%}<extra></extra>` };
    });
    draw(el, traces, lay);
  }
  register("p2-number", render);
}

// ---------- 7.6 whole number: last layer, correct vs failed, and the duels of the wrong answers ----------
function numberFinal({ p, models, color }) {
  const el = $("chart-p2-number-final"), sel = $("p2-number-select");
  const f = p.number.fractions.map((x) => x * 100);
  const duels = models.flatMap((m) => ids(p.number[m.key].duels).map((id) => `${m.key}|${id}`));
  sel.replaceChildren(h("option", { value: "mean" }, "Mean: correct vs failed answers"),
    ...(duels.length ? [h("optgroup", { label: "Wrong answers: correct number vs its own answer" }, ...duels.map((v) => {
      const [key, id] = v.split("|");
      return h("option", { value: v }, `${models.find((m) => m.key === key).label} #${id}`);
    }))] : []));
  sel.value = "mean";
  sel.onchange = render;

  function render() {
    const t = theme();
    let traces;
    if (sel.value === "mean") {
      traces = models.flatMap((m) => ["correct", "failed"].map((g) => {
        const rows = ids(p.number[m.key].final).filter((id) => (p.outcome[m.key][id] === "correct") === (g === "correct"))
          .map((id) => p.number[m.key].final[id]);
        if (!rows.length) return null;
        return { type: "scatter", mode: "lines+markers", name: `${m.label}, ${g} (${rows.length})`, x: f, y: f.map((_, j) => mean(rows.map((r) => r[j]))),
          line: { color: color(t, m), width: 2.5, dash: g === "correct" ? "solid" : "dot" }, marker: { size: 5 },
          hovertemplate: `${m.label}, ${g}: %{y:.0%} after %{x}% of the reasoning<extra></extra>` };
      }).filter(Boolean));
    } else {
      const [key, id] = sel.value.split("|");
      const m = models.find((x) => x.key === key), d = p.number[key].duels[id];
      traces = [
        { type: "scatter", mode: "lines+markers", name: `correct ${p.lens?.[id]?.gold ?? ""}`, x: f, y: p.number[key].final[id], line: { color: t.outcome.correct, width: 2.5 } },
        { type: "scatter", mode: "lines+markers", name: `its answer ${d.number}`, x: f, y: d.p, line: { color: t.outcome.wrong, width: 2.5 } },
      ].map((tr) => ({ ...tr, hovertemplate: `${m.label} #${id} · ${tr.name}: %{y:.0%} after %{x}%<extra></extra>` }));
    }
    draw(el, traces, layout(t, {
      margin: { l: 56, r: 16, t: 40, b: 52 }, legend: { ...layout(t).legend, y: 1.04 },
      xaxis: axis(t, { title: "reasoning kept before the answer is forced (%)", range: [-2, 102], zeroline: false }),
      yaxis: axis(t, { title: "P(number), last layer", tickformat: ".0%", range: [0, 1.04], zeroline: false }),
    }));
  }
  register("p2-number-final", render);
}

// ---------- 7.7 ahead of its own text ----------
function lockIn({ p, models, color }) {
  const el = $("chart-p2-lock");
  const deltas = models.map((m) => {
    const pairs = Object.values(p.number[m.key].lock);
    return { m, d: pairs.filter(([l, w]) => l != null && w != null).map(([l, w]) => l - w), noLock: pairs.filter(([l]) => l == null).length };
  });
  $("p2-lock-title").textContent = "Sure of the number before writing it: " +
    deltas.map(({ m, d }) => `${m.short} ${d.filter((x) => x < 0).length}/${d.length}`).join(" · ");
  $("p2-lock-caption").textContent =
    "Cut point from which the last layer gives the correct number at least 50% (until the end) minus the point where the number " +
    "is first written, in percentage points of the reasoning. Left of zero: the model is ahead of its own text. Left out: " +
    deltas.map(({ m, d, noLock }) => `${m.label} ${Object.keys(p.number[m.key].lock).length - d.length} (${noLock} never sure)`).join(", ") + ".";

  function render() {
    const t = theme();
    const edges = Array.from({ length: 41 }, (_, i) => -100 + i * 5);
    const traces = deltas.map(({ m, d }) => ({
      type: "bar", name: m.label, x: edges.slice(0, -1).map((e) => e + 2.5),
      y: edges.slice(0, -1).map((e, i) => d.filter((v) => v >= e && (v < edges[i + 1] || (i === edges.length - 2 && v === 100))).length),
      marker: { color: color(t, m) }, opacity: 0.75, width: 4.6,
      hovertemplate: `${m.label}: %{y} answers at %{x:+.1f} points<extra></extra>` }));
    draw(el, traces, layout(t, {
      barmode: "overlay", margin: { l: 52, r: 16, t: 40, b: 52 },
      xaxis: axis(t, { title: "lock-in minus first written (points)", range: [-102, 102], zeroline: false }),
      yaxis: axis(t, { title: "answers", rangemode: "tozero" }),
      shapes: [{ type: "line", x0: 0, x1: 0, yref: "paper", y0: 0, y1: 1, line: { color: t.ink, width: 1.5 } }],
    }));
  }
  register("p2-lock", render);
}

// ---------- 7.8 entropy around restart words ----------
function entropyAround({ p, models, color }) {
  const el = $("chart-p2-entropy");
  const w = p.entropy.window;
  $("p2-entropy-caption").textContent =
    `Mean entropy of the next-token prediction (how unsure the model is, in nats) in a window of ±${w} tokens around every ` +
    "restart word (wait, hmm, hold on, let me check, let me re-read). Dotted: the mean over all its reasoning. " +
    models.map((m) => `${m.label}: ${fmt(p.entropy[m.key].n_restarts)} restarts`).join(", ") + ".";

  function render() {
    const t = theme();
    const x = Array.from({ length: 2 * w }, (_, i) => i - w);
    const traces = models.filter((m) => p.entropy[m.key].around).map((m) => ({
      type: "scatter", mode: "lines", name: m.label, x, y: p.entropy[m.key].around, line: { color: color(t, m), width: 2 },
      hovertemplate: `${m.label}: %{y:.2f} nats at %{x} tokens<extra></extra>` }));
    draw(el, traces, layout(t, {
      margin: { l: 56, r: 16, t: 40, b: 52 },
      xaxis: axis(t, { title: "tokens from the restart word", zeroline: false }),
      yaxis: axis(t, { title: "entropy (nats)", rangemode: "tozero" }),
      shapes: [{ type: "line", x0: 0, x1: 0, yref: "paper", y0: 0, y1: 1, line: { color: t.muted, width: 1 } },
        ...models.filter((m) => p.entropy[m.key].mean != null).map((m) => ({ type: "line", xref: "paper", x0: 0, x1: 1,
          y0: p.entropy[m.key].mean, y1: p.entropy[m.key].mean, line: { color: color(t, m), width: 1, dash: "dot" } }))],
    }));
  }
  register("p2-entropy", render);
}

// ---------- 7.9 entropy along one answer ----------
function entropyCase({ p, models, color, ui }) {
  const el = $("chart-p2-entropy-case"), sel = $("p2-entropy-select");
  const values = models.flatMap((m) => ids(p.entropy[m.key].curves).map((id) => `${m.key}|${id}`));
  fillSelect(sel, values, (v) => {
    const [key, id] = v.split("|");
    const m = models.find((x) => x.key === key);
    return `${m.label} #${id} · ${SYMBOL[p.outcome[key][id]]} ${p.outcome[key][id]} · ${p.entropy[key].per_answer[id].restarts} restarts`;
  }, `${models[0].key}|8`);
  sel.onchange = render;

  function render() {
    const t = theme();
    const [key, id] = sel.value.split("|");
    const m = models.find((x) => x.key === key), d = p.entropy[key].curves[id];
    const top = Math.max(...d.y, 0.1);
    draw(el, [
      { type: "scatter", mode: "lines", name: "entropy (25-token average)", x: d.x, y: d.y, line: { color: color(t, m), width: 1.5 },
        hovertemplate: "%{y:.2f} nats at token %{x}<extra></extra>" },
      { type: "scatter", mode: "markers", name: "restart word", x: d.restarts, y: d.restarts.map(() => top * 1.04),
        marker: { symbol: "line-ns-open", size: 10, color: t.outcome.wrong, line: { width: 1.5 } }, hovertemplate: "restart word at token %{x}<extra></extra>" },
    ], layout(t, {
      margin: { l: 56, r: 16, t: 40, b: 52 }, legend: { ...layout(t).legend, y: 1.04 },
      xaxis: axis(t, { title: `position in the reasoning (tokens) · ${m.label} #${id}`, zeroline: false }),
      yaxis: axis(t, { title: "entropy (nats)", range: [0, top * 1.1] }),
      shapes: d.written != null ? [{ type: "line", x0: d.written, x1: d.written, yref: "paper", y0: 0, y1: 1, line: { color: t.ink, dash: "dash", width: 1.5 } }] : [],
      annotations: d.written != null ? [{ x: d.written, y: 1, yref: "paper", yanchor: "bottom", showarrow: false, text: "correct number first written", font: { size: 11, color: t.ink } }] : [],
    }), { onClick: () => ui.openProblem(Number(id)) });
  }
  register("p2-entropy-case", render);
}

// ---------- 7.10 what R1 says that its base model would not ----------
function surpriseTokens({ p, models, color }) {
  const el = $("chart-p2-surprise");
  const s = p.surprise;
  if (!s?.top?.length) { empty(el, "No cross-model results in this run."); return; }
  $("p2-surprise-title").textContent =
    `R1 and its base model agree on ${pct(s.agree)} of R1's ${fmt(s.n_tokens)} thinking tokens`;
  $("p2-surprise-caption").textContent =
    "Qwen reads R1's thinking. For every token: log-probability for R1 minus for Qwen (nats; 1 nat ≈ 2.7 times more likely). " +
    `Agree = less than 1 nat apart; ${pct(s.far, 1)} of the tokens are more than 150 times more likely for R1. ` +
    "Bars: the tokens that make up most of the difference, summed over all thinking texts.";

  function render() {
    const t = theme();
    const rows = [...s.top].reverse();
    draw(el, [{ type: "bar", orientation: "h", x: rows.map((r) => r.sum), y: rows.map((r) => JSON.stringify(r.token)),
      marker: { color: color(t, models[0]) }, customdata: rows.map((r) => [r.count, r.mean]),
      text: rows.map((r) => `${r.count}× · ${fmt(r.mean, 1)} each`), textposition: "outside", textfont: { size: 11, color: t.muted }, cliponaxis: false,
      hovertemplate: "<b>%{y}</b><br>%{x:.0f} nats in total · %{customdata[0]} times · %{customdata[1]:.1f} each<extra></extra>" }],
    layout(t, {
      margin: { l: 110, r: 90, t: 16, b: 52 },
      xaxis: axis(t, { title: "summed difference (nats)", zeroline: false }),
      yaxis: axis(t, { type: "category", tickfont: { color: t.ink, size: 12 }, showgrid: false }),
    }));
  }
  register("p2-surprise", render);
}

// ---------- 7.11 the difference along one thinking text ----------
function surpriseCase({ p, models, color, ui }) {
  const el = $("chart-p2-surprise-case"), sel = $("p2-surprise-select");
  const all = ids(p.surprise?.curves);
  if (!all.length) { sel.replaceChildren(); empty(el, "No cross-model results in this run."); return; }
  const key = models[0].key;
  fillSelect(sel, all, (id) => `#${id} · ${SYMBOL[p.outcome[key]?.[id]] ?? ""} ${p.outcome[key]?.[id] ?? ""}`, 8);
  sel.onchange = render;

  function render() {
    const t = theme();
    const id = Number(sel.value), d = p.surprise.curves[id];
    draw(el, [
      { type: "scatter", mode: "lines", name: "R1 minus Qwen (25-token average)", x: d.x, y: d.y, line: { color: color(t, models[0]), width: 1.5 },
        hovertemplate: "%{y:.2f} nats at token %{x}<extra></extra>" },
      { type: "scatter", mode: "markers+text", name: "largest single tokens", x: d.peaks.map((q) => q.x), y: d.peaks.map((q) => q.y),
        text: d.peaks.map((q) => JSON.stringify(q.token)), textposition: "top center", textfont: { size: 11, color: t.ink2 },
        marker: { color: t.outcome.wrong, size: 7 }, hovertemplate: "%{text}: %{y:.1f} nats at token %{x}<extra></extra>" },
    ], layout(t, {
      margin: { l: 56, r: 16, t: 40, b: 52 }, legend: { ...layout(t).legend, y: 1.04 },
      xaxis: axis(t, { title: `position in R1's thinking (tokens) · #${id}`, zeroline: false }),
      yaxis: axis(t, { title: "R1 minus Qwen (nats)", zerolinecolor: t.muted }),
    }), { onClick: () => ui.openProblem(id) });
  }
  register("p2-surprise-case", render);
}

// ---------- 7.12 CKA while reading the same reasoning ----------
function cka({ p, color, models }) {
  const el = $("chart-p2-cka");
  const c = p.cka;
  if (!c?.reasoning) { empty(el, "No cross-model results in this run."); return; }

  function render() {
    const t = theme();
    draw(el, [
      { type: "scatter", mode: "lines+markers", name: "reading R1's reasoning", x: c.layers, y: c.reasoning, line: { color: color(t, models[0]), width: 2.5 },
        hovertemplate: "layer %{x}: %{y:.2f}<extra></extra>" },
      ...(c.question ? [{ type: "scatter", mode: "lines+markers", name: "reading only the question (Notebook 04)", x: c.layers, y: c.question,
        line: { color: t.series[2], width: 2 }, marker: { size: 5 }, hovertemplate: "layer %{x}: %{y:.2f}<extra></extra>" }] : []),
      { type: "scatter", mode: "lines", name: "positions shuffled", x: c.layers, y: c.shuffled, line: { color: t.muted, dash: "dash", width: 1.5 },
        hovertemplate: "layer %{x}: %{y:.2f}<extra></extra>" },
    ], layout(t, {
      margin: { l: 56, r: 16, t: 40, b: 52 },
      xaxis: axis(t, { title: "layer", dtick: 2, zeroline: false }),
      yaxis: axis(t, { title: "similarity (CKA)", range: [0, 1.02], zeroline: false }),
    }));
  }
  register("p2-cka", render);
}
