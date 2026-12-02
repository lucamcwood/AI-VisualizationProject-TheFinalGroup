// Shared chart helpers: Plotly defaults from the CSS tokens, a registry so every chart can be re-drawn
// (theme switch, resize across a breakpoint), and small number/DOM utilities.
import { tokens } from "./theme.js";

export const OUTCOMES = ["correct", "wrong", "cut off", "no answer"];
export const SYMBOL = { correct: "✓", wrong: "✗", "cut off": "…", "no answer": "–" };
export const MARKER = { correct: "circle", wrong: "x", "cut off": "square", "no answer": "diamond" };

export const CONFIG = {
  responsive: true,
  displaylogo: false,
  modeBarButtonsToRemove: ["select2d", "lasso2d", "autoScale2d", "toggleSpikelines", "hoverCompareCartesian",
    "hoverClosestCartesian"],
  toImageButtonOptions: { format: "png", scale: 2 },
};

// ---------- registry ----------
const renderers = new Map();

export function register(key, fn) {
  renderers.set(key, fn);
  safely(key, fn);
}
export function rerenderAll() {
  for (const [key, fn] of renderers) safely(key, fn);
}
export function clearRenderers() {
  renderers.clear();
}
function safely(key, fn) {
  try { fn(); } catch (err) { console.error(`chart ${key} failed`, err); }
}

// ---------- layout ----------
export function theme() {
  return tokens();
}

export function layout(t, extra = {}) {
  return {
    paper_bgcolor: "rgba(0,0,0,0)",
    plot_bgcolor: "rgba(0,0,0,0)",
    font: { family: t.font, color: t.ink2, size: 13 },
    margin: { l: 56, r: 16, t: 28, b: 52 },
    hoverlabel: { bgcolor: t.page, bordercolor: t.hairline, font: { family: t.font, color: t.ink, size: 13 }, align: "left" },
    legend: { orientation: "h", x: 0, xanchor: "left", y: 1.02, yanchor: "bottom", font: { color: t.ink2, size: 13 },
      bgcolor: "rgba(0,0,0,0)" },
    hovermode: "closest",
    barcornerradius: 4,
    ...extra,
  };
}

export function axis(t, extra = {}) {
  const { title, ...rest } = extra;
  return {
    gridcolor: t.grid,
    linecolor: t.axis,
    zerolinecolor: t.axis,
    tickcolor: t.axis,
    tickfont: { color: t.muted, size: 12 },
    title: title ? { text: title, font: { color: t.ink2, size: 13 }, standoff: 10 } : undefined,
    automargin: true,
    ...rest,
  };
}

// Draw (or update) a chart. onClick receives the clicked point.
export function draw(el, traces, lay, { onClick } = {}) {
  if (!window.Plotly) {
    el.innerHTML = '<div class="empty">The chart library did not load.</div>';
    return;
  }
  if (el.querySelector(":scope > .empty")) el.innerHTML = "";
  if (el.style.height === "auto" && el.dataset.height) el.style.height = el.dataset.height;   // back from empty()
  window.Plotly.react(el, traces, lay, CONFIG);
  if (el.removeAllListeners) el.removeAllListeners("plotly_click");
  if (onClick) el.on("plotly_click", (e) => e.points?.length && onClick(e.points[0]));
}

// Replace a chart with an explanation of the missing data.
export function empty(el, html) {
  if (window.Plotly) window.Plotly.purge(el);
  if (el.style.height !== "auto") el.dataset.height = el.style.height;
  el.style.height = "auto";
  el.innerHTML = `<div class="empty">${html}</div>`;
}

export const narrow = () => window.innerWidth < 700;

// ---------- numbers ----------
export const fmt = (n, digits = 0) =>
  n == null || Number.isNaN(n) ? "–" : Number(n).toLocaleString("en-US", { maximumFractionDigits: digits, minimumFractionDigits: digits });
export const pct = (x, digits = 0) => (x == null || Number.isNaN(x) ? "–" : `${(x * 100).toFixed(digits)}%`);
export const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
export function median(xs) {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
export function ranks(xs) {
  const order = xs.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]);
  const r = new Array(xs.length);
  for (let i = 0; i < order.length;) {
    let j = i;
    while (j + 1 < order.length && order[j + 1][0] === order[i][0]) j++;
    for (let k = i; k <= j; k++) r[order[k][1]] = (i + j) / 2 + 1;   // ties share the average rank
    i = j + 1;
  }
  return r;
}
export function pearson(a, b) {
  const ma = mean(a), mb = mean(b);
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < a.length; i++) {
    num += (a[i] - ma) * (b[i] - mb);
    da += (a[i] - ma) ** 2;
    db += (b[i] - mb) ** 2;
  }
  return da && db ? num / Math.sqrt(da * db) : NaN;
}
export function spearman(a, b) {
  const pairs = a.map((v, i) => [v, b[i]]).filter(([x, y]) => x != null && y != null);
  return pearson(ranks(pairs.map((p) => p[0])), ranks(pairs.map((p) => p[1])));
}
// 95% Wilson score interval for k successes out of n
export function wilson(k, n, z = 1.96) {
  if (!n) return [NaN, NaN];
  const p = k / n, d = 1 + (z * z) / n;
  const c = (p + (z * z) / (2 * n)) / d;
  const h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [c - h, c + h];
}
export function binom(n, k) {
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - i + 1)) / i;
  return r;
}
// deterministic jitter in [-w, w] from an integer id
export const jitter = (id, w) => (((Math.sin(id * 12.9898) * 43758.5453) % 1 + 1) % 1 * 2 - 1) * w;

// ---------- text ----------
// Plotly hover text understands a few HTML tags: escape data text and wrap long lines.
export function hoverText(s, width = 64) {
  const safe = String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const words = safe.split(/\s+/);
  const lines = [];
  let line = "";
  for (const w of words) {
    if ((line + " " + w).trim().length > width) { lines.push(line.trim()); line = w; }
    else line += " " + w;
  }
  if (line.trim()) lines.push(line.trim());
  return lines.join("<br>");
}

// Tiny DOM builder: h("div", {class: "x", onclick}, "text", child). Text is always set as text, never HTML.
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "class") el.className = v;
    else if (k === "style") el.style.cssText = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

// The outcome of each model on each problem, grouped like Notebook 03 ("both correct", "only X correct", ...)
export function outcomeGroups(run) {
  const n = run.models.length;
  const all = n === 2 ? "both" : "all";
  const groups = new Map();
  for (const id of run.ids) {
    const ok = run.models.filter((m) => run.get(m.key, id)?.outcome === "correct");
    const label = ok.length === n ? `${all} correct` : ok.length === 0 ? `${all} failed`
      : `only ${ok.map((m) => m.label).join(" + ")} correct`;
    const rank = ok.length === n ? 0 : ok.length === 0 ? 2 : 1;
    const sub = ok.length === n || ok.length === 0 ? 0 : run.models.indexOf(ok[0]);
    // short form for chart labels: "only R1 correct" instead of "only R1-Distill-1.5B correct"
    const short = ok.length === n || ok.length === 0 ? label : `only ${ok.map((m) => m.label.split(/[-\s]/)[0]).join(" + ")}`;
    if (!groups.has(label)) groups.set(label, { label, short, rank, sub, ids: [] });
    groups.get(label).ids.push(id);
  }
  return [...groups.values()].sort((a, b) => a.rank - b.rank || a.sub - b.sub);
}

// First fraction from which the forced answer stays correct to the end (null = never)
export function lockIn(rows) {
  const sorted = [...rows].sort((a, b) => a.fraction - b.fraction);
  let lock = null;
  for (let i = sorted.length - 1; i >= 0; i--) {
    if (sorted[i].correct) lock = sorted[i].fraction;
    else break;
  }
  return lock;
}
