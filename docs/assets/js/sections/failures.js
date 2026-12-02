// Section 04: failure types, repetition (strip + map), case studies (Notebook 03, sections 1-3).
import { OUTCOMES, SYMBOL, MARKER, register, theme, layout, axis, draw, empty, pct, jitter, h } from "../plot.js";

export function renderFailures(run, ui) {
  failureMatrix(run, ui);
  const map = repetitionMap(run, ui);
  repetitionStrip(run, map);
  caseStudies(run, ui);
}

// ---------- 4.1 failure chips ----------
function failureMatrix(run, ui) {
  const box = document.getElementById("failure-matrix");
  const table = document.getElementById("failure-table");
  const takeaway = box.parentElement.querySelector(".takeaway");
  const extras = [takeaway, document.getElementById("failure-legend"), document.getElementById("failure-details")];
  extras.forEach((el) => { el.hidden = !run.failures; });
  if (!run.failures) {
    box.replaceChildren(h("div", { class: "empty" },
      "This run has no failure labels yet. Label each failure in Notebook 03 (", h("code", {}, "FAILURES"),
      ") and pass ", h("code", {}, "failures=FAILURES"), " to ", h("code", {}, "export_run()"), "."));
    table.replaceChildren();
    return;
  }
  const { types, items } = run.failures;
  const models = run.models;
  const head = h("div", { class: "fail-row head", style: `--cols:${models.length}` },
    h("div", {}, "Failure type"), ...models.map((m) => h("div", {}, m.label)));
  const rows = types.map((type) => h("div", { class: "fail-row", style: `--cols:${models.length}` },
    h("div", { class: "type" }, type),
    ...models.map((m) => {
      const own = items.filter((f) => f.type === type && f.model === m.key);
      // problems another model failed with this type, but this model solved: hollow chip
      const solved = [...new Set(items.filter((f) => f.type === type && f.model !== m.key).map((f) => f.id))]
        .filter((id) => run.get(m.key, id)?.outcome === "correct" && !own.some((f) => f.id === id));
      return h("div", {},
        ...own.map((f) => {
          const o = run.get(m.key, f.id)?.outcome ?? "wrong";
          return h("button", { type: "button", class: "chip", "data-outcome": o, title: `#${f.id} · ${f.evidence}`,
            onclick: () => ui.openProblem(f.id) }, `${SYMBOL[o]} #${f.id}`);
        }),
        ...solved.map((id) => h("button", { type: "button", class: "chip hollow", title: `#${id} · solved by ${m.label}`,
          onclick: () => ui.openProblem(id) }, `✓ #${id}`)));
    })));
  box.replaceChildren(h("div", { class: "fail-matrix" }, head, ...rows));

  const sorted = [...items].sort((a, b) => types.indexOf(a.type) - types.indexOf(b.type) || a.id - b.id);
  table.replaceChildren(h("table", { class: "data-table" },
    h("thead", {}, h("tr", {}, ...["Type", "#", "Model", "Correct", "Answer", "Evidence"].map((c) => h("th", {}, c)))),
    h("tbody", {}, ...sorted.map((f) => {
      const r = run.get(f.model, f.id);
      return h("tr", { "data-id": f.id, onclick: () => ui.openProblem(f.id) },
        h("td", {}, f.type), h("td", { class: "num" }, f.id), h("td", {}, run.model[f.model]?.label ?? f.model),
        h("td", { class: "num" }, run.problems.get(f.id)?.gold), h("td", { class: "num" }, r?.answer ?? r?.outcome ?? "–"),
        h("td", {}, f.evidence));
    }))));
}

// ---------- 4.2 repetition share, one dot per output ----------
function repetitionStrip(run, map) {
  const el = document.getElementById("chart-repetition");
  function render() {
    const t = theme();
    const rows = [];
    for (const m of run.models) {
      for (const o of OUTCOMES) {
        const d = run.byModel.get(m.key).filter((r) => r.outcome === o && r.repeated_share != null);
        if (d.length) rows.push({ m, o, d });
      }
    }
    const traces = rows.map(({ m, o, d }, k) => {
      const crowded = o === "correct";
      const named = d.map((r) => (!crowded && r.repeated_share >= 0.1 ? `#${r.id}` : ""));
      // neighbouring labels alternate above / below the dots so close values stay readable
      const order = d.map((r, i) => [r.repeated_share, i]).sort((a, b) => a[0] - b[0]).map((p) => p[1]);
      const position = d.map((_, i) => (order.indexOf(i) % 2 ? "bottom center" : "top center"));
      return {
        type: "scatter", mode: crowded ? "markers" : "markers+text", showlegend: false,
        x: d.map((r) => r.repeated_share), y: d.map((r) => k + (crowded ? jitter(r.id, 0.22) : 0)),
        text: named, textposition: position, textfont: { size: 11, color: t.ink2 },
        customdata: d.map((r) => [r.id, r.n_sentences, r.exact_share]),
        marker: { color: t.outcome[o], symbol: MARKER[o], size: crowded ? 9 : 11, line: { color: t.page, width: 1.5 } },
        hovertemplate: `<b>%{x:.0%}</b> of %{customdata[1]} sentences repeat (%{customdata[2]:.0%} word for word)<br>#%{customdata[0]} · ${o}<extra>${m.label}</extra>`,
      };
    });
    const shapes = [];
    rows.forEach((r, k) => {
      if (k && rows[k - 1].m !== r.m) shapes.push({ type: "line", xref: "paper", x0: 0, x1: 1, y0: k - 0.5, y1: k - 0.5, line: { color: t.hairline, width: 1 } });
    });
    el.style.height = `${rows.length * 46 + 90}px`;
    draw(el, traces, layout(t, {
      margin: { l: 10, r: 16, t: 10, b: 52 }, shapes,
      xaxis: axis(t, { range: [-0.02, 1], tickformat: ".0%", title: "share of sentences that repeat an earlier sentence" }),
      yaxis: axis(t, { tickvals: rows.map((_, k) => k), ticktext: rows.map(({ m, o, d }) => `${m.label} · ${SYMBOL[o]} ${o} (${d.length})`),
        range: [rows.length - 0.5, -0.6], showgrid: false, zeroline: false, tickfont: { color: t.ink, size: 12 } }),
    }), { onClick: (pt) => map.show(`${rows[pt.curveNumber].m.key}:${pt.customdata[0]}`, true) });
  }
  register("repetition", render);
}

// ---------- 4.3 repetition map ----------
function repetitionMap(run) {
  const el = document.getElementById("chart-repmap");
  const select = document.getElementById("repmap-select");
  const title = document.getElementById("repmap-title");
  const maps = run.repetition?.maps;
  if (!maps) {
    select.replaceChildren();
    empty(el, "No repetition maps in this run. They are computed by <code>export_for_web.py</code> from the saved outputs.");
    return { show() {} };
  }
  const featured = (run.repetition.featured || []).filter((f) => maps[`${f.model}:${f.id}`]);
  const label = (key) => {
    const [model, id] = key.split(":");
    const r = run.get(model, Number(id));
    return `${run.model[model]?.label ?? model} #${id}${r ? ` · ${SYMBOL[r.outcome]} ${r.outcome}` : ""}`;
  };
  const groups = [];
  if (featured.length) {
    groups.push(h("optgroup", { label: "Featured" }, ...featured.map((f) =>
      h("option", { value: `${f.model}:${f.id}` }, `${run.model[f.model]?.label ?? f.model} #${f.id}: ${f.label}`))));
  }
  for (const m of run.models) {
    const keys = Object.keys(maps).filter((k) => k.startsWith(`${m.key}:`)).sort((a, b) => Number(a.split(":")[1]) - Number(b.split(":")[1]));
    groups.push(h("optgroup", { label: m.label }, ...keys.map((k) => h("option", { value: `all|${k}` }, label(k)))));
  }
  select.replaceChildren(...groups);
  let current = featured.length ? `${featured[0].model}:${featured[0].id}`
    : Object.keys(maps).sort((a, b) => maps[b].pairs.length - maps[a].pairs.length)[0];
  select.value = featured.length ? current : `all|${current}`;
  select.onchange = () => { current = select.value.replace(/^all\|/, ""); render(); };

  function render() {
    const t = theme();
    const map = maps[current];
    const [model, id] = current.split(":");
    const r = run.get(model, Number(id));
    const feat = featured.find((f) => `${f.model}:${f.id}` === current);
    const n = map.n;
    const best = new Map();
    for (const [i, , lv] of map.pairs) best.set(i, Math.max(best.get(i) || 0, lv));
    const rep = n ? [...best.values()].filter((v) => v >= 1).length / n : 0;
    const exact = n ? [...best.values()].filter((v) => v === 2).length / n : 0;
    title.textContent = `${run.model[model]?.label ?? model} #${id}${feat ? `: ${feat.label}` : r ? ` (${r.outcome})` : ""} — ${pct(rep)} of ${n} sentences repeat (${pct(exact)} word for word)`;
    if (!n) { empty(el, "This output has no sentences long enough to compare."); return; }
    const size = Math.max(4, Math.min(10, 420 / n));
    const trace = (level, color, name) => {
      const pts = map.pairs.filter((p) => p[2] === level);
      return {
        type: "scatter", mode: "markers", name,
        x: pts.flatMap((p) => [p[0], p[1]]), y: pts.flatMap((p) => [p[1], p[0]]),
        marker: { symbol: "square", size, color, line: { width: 0 } },
        hovertemplate: `sentence %{x} ≈ sentence %{y}<extra>${name}</extra>`,
      };
    };
    draw(el, [trace(1, t.seq[1], "nearly the same"), trace(2, t.seq[3], "word for word")], layout(t, {
      showlegend: false, margin: { l: 56, r: 12, t: 12, b: 52 },
      shapes: [{ type: "line", x0: 0, y0: 0, x1: n - 1, y1: n - 1, line: { color: t.muted, width: 1 }, layer: "below" }],
      xaxis: axis(t, { range: [-0.5, n - 0.5], title: "sentence number", zeroline: false, constrain: "domain" }),
      yaxis: axis(t, { range: [n - 0.5, -0.5], title: "sentence number", zeroline: false, scaleanchor: "x", constrain: "domain" }),
    }));
  }
  register("repmap", render);
  return {
    show(key, scroll) {
      if (!maps[key]) return;
      current = key;
      select.value = featured.some((f) => `${f.model}:${f.id}` === key) ? key : `all|${key}`;
      render();
      if (scroll) document.getElementById("fig-repmap").scrollIntoView({ behavior: "smooth", block: "start" });
    },
  };
}

// ---------- 4.4 case studies ----------
function caseStudies(run, ui) {
  const tabs = document.getElementById("case-tabs");
  const panel = document.getElementById("case-panel");
  if (!run.cases?.length) {
    tabs.replaceChildren();
    panel.replaceChildren(h("div", { class: "empty" }, "No case studies in this run. Pass Notebook 03's ",
      h("code", {}, "CASES"), " to ", h("code", {}, "export_run(cases=CASES)"), "."));
    return;
  }
  const show = (k) => {
    tabs.querySelectorAll("button").forEach((b, i) => b.setAttribute("aria-selected", String(i === k)));
    const c = run.cases[k];
    const p = run.problems.get(c.id);
    const rows = [
      h("div", { class: "who" }, h("b", {}, `#${c.id}`), "question"),
      h("div", { class: "text" }, highlight(p?.question ?? "", c.key.map((s) => ({ text: s, tone: "key" })))),
    ];
    for (const [key, q] of Object.entries(c.quotes)) {
      const r = run.get(key, c.id);
      rows.push(h("div", { class: "who" }, h("b", {}, run.model[key]?.label ?? key),
        r ? `${SYMBOL[r.outcome]} ${r.outcome === "correct" || r.outcome === "wrong" ? r.answer : r.outcome}` : ""));
      rows.push(h("div", { class: "quote" }, highlight(q.text, q.marks)));
    }
    rows.push(h("div", { class: "who" }, h("b", {}, "correct answer")));
    rows.push(h("div", { class: "text" }, h("b", {}, p?.gold ?? "–"), "  ",
      h("button", { type: "button", class: "btn", style: "min-height:30px;padding:4px 12px;font-size:13px;margin-left:12px", onclick: () => ui.openProblem(c.id) }, "Open problem")));
    panel.replaceChildren(h("h4", { style: "margin:18px 0 0;font-weight:500;font-size:18px" }, c.title), h("div", { class: "case" }, ...rows));
  };
  tabs.replaceChildren(...run.cases.map((c, k) => h("button", { type: "button", role: "tab", onclick: () => show(k) },
    `#${c.id} ${c.title.split(":")[0]}`)));
  show(0);
}

// Text with <mark>s around the given substrings (first occurrence of each, non-overlapping).
function highlight(text, marks) {
  const spans = [];
  for (const m of marks || []) {
    const at = text.indexOf(m.text);
    if (at >= 0 && !spans.some((s) => at < s.end && at + m.text.length > s.start)) spans.push({ start: at, end: at + m.text.length, tone: m.tone });
  }
  spans.sort((a, b) => a.start - b.start);
  const out = [];
  let pos = 0;
  for (const s of spans) {
    out.push(text.slice(pos, s.start), h("mark", { class: s.tone }, text.slice(s.start, s.end)));
    pos = s.end;
  }
  out.push(text.slice(pos));
  return out;
}
