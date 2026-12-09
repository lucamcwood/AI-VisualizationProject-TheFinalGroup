// Entry point: load the run list, render the chosen run, and keep charts in sync with theme and size.
import { loadRuns, loadRun, runFileURL } from "./data.js";
import { initTheme } from "./theme.js";
import { clearRenderers, rerenderAll, h } from "./plot.js";
import { createDrawer } from "./drawer.js";
import { renderOverview } from "./sections/overview.js";
import { renderComparison } from "./sections/comparison.js";
import { renderFailures } from "./sections/failures.js";
import { renderThinking } from "./sections/thinking.js";
import { renderExperiments } from "./sections/experiments.js";
import { renderPhase2 } from "./sections/phase2.js";

const select = document.getElementById("run-select");
// Figures of the demo run that show only copied run_4 data (outcomes, failure labels, case studies, rewording)
const REAL_IN_DEMO = new Set(["fig-grid", "fig-failtypes", "fig-cases", "fig-reword"]);
const drawer = createDrawer();
const ui = { openProblem: (id) => drawer.open(Number(id)) };

initMenu();
initTheme(document.getElementById("theme-toggle"), rerenderAll);

// Plotly resizes charts by itself; re-drawing on top of that keeps bar widths, facet layout and tick density
// right for the new width.
let lastWidth = window.innerWidth;
let resizeTimer;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (Math.abs(window.innerWidth - lastWidth) > 40) { lastWidth = window.innerWidth; rerenderAll(); }
  }, 200);
});

start().catch(showFatal);

async function start() {
  const index = await loadRuns();
  const fromUrl = new URLSearchParams(location.search).get("run");
  const runs = index.runs || [];
  if (!runs.length) throw new Error("docs/data/runs.json lists no runs.");
  select.replaceChildren(...runs.map((r) => h("option", { value: r.run_id }, `${r.label}${r.placeholder ? "" : ` · ${r.n_problems} problems`}`)));
  select.value = runs.some((r) => r.run_id === fromUrl) ? fromUrl : index.default || runs[0].run_id;
  select.onchange = () => {
    const url = new URL(location.href);
    url.searchParams.set("run", select.value);
    history.replaceState(null, "", url);
    show(select.value).catch(showFatal);
  };
  await show(select.value);
  const problem = new URLSearchParams(location.search).get("problem");   // deep link: ?problem=12 opens the drawer
  if (problem != null) ui.openProblem(problem);
}

async function show(runId) {
  document.body.classList.add("loading");
  document.querySelectorAll(".chart").forEach((el) => el.classList.add("loading"));
  const run = await loadRun(runId);
  clearRenderers();
  drawer.setRun(run);

  const banner = document.getElementById("demo-banner");
  banner.hidden = !run.meta.placeholder;
  if (run.meta.placeholder) {
    document.getElementById("demo-banner-text").textContent =
      `${run.meta.description || "This run is a placeholder."} Replace it with export_for_web.py (see README).`;
  }
  renderOverview(run);
  renderComparison(run, ui);
  renderFailures(run, ui);
  renderThinking(run, ui);
  renderExperiments(run, ui);
  renderPhase2(run, ui);

  // A demo run copies only some of run_4; every other figure is tagged so that no one reads findings from it
  document.querySelectorAll(".synthetic-tag").forEach((el) => el.remove());
  if (run.meta.placeholder) {
    document.querySelectorAll("#main figure.figure:not([id^='fig-p2-'])").forEach((fig) => {
      if (REAL_IN_DEMO.has(fig.id)) return;
      fig.querySelector(".fig-num")?.append(h("span", { class: "synthetic-tag", title: run.meta.description || "" }, "synthetic data"));
    });
  }

  // "Data:" links under every figure point at the files the figure reads
  document.querySelectorAll(".src[data-files]").forEach((el) => {
    const files = el.dataset.files.split(" ").filter((f) => (run.meta.files || []).includes(f));
    el.replaceChildren(...(files.length ? ["Data: ", ...files.flatMap((f, i) => [i ? " · " : "", h("a", { href: runFileURL(runId, f) }, f)])] : []));
  });
  document.querySelectorAll(".chart").forEach((el) => el.classList.remove("loading"));
  document.body.classList.remove("loading");
}

function initMenu() {
  const menu = document.getElementById("menu");
  const openBtn = document.getElementById("menu-open");
  const toggle = (open) => {
    menu.hidden = !open;
    openBtn.setAttribute("aria-expanded", String(open));
    document.body.style.overflow = open ? "hidden" : "";
    if (open) document.getElementById("menu-close").focus();
  };
  openBtn.onclick = () => toggle(true);
  document.getElementById("menu-close").onclick = () => toggle(false);
  menu.addEventListener("click", (e) => { if (e.target.closest("a")) toggle(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !menu.hidden) toggle(false); });
}

function showFatal(err) {
  console.error(err);
  const local = location.protocol === "file:";
  const msg = h("div", { class: "wrap" }, h("div", { class: "empty", style: "margin:24px 0" },
    h("b", {}, "The data could not be loaded. "),
    local ? ["Browsers block data files opened from disk. Serve the folder instead: ",
      h("code", {}, "python -m http.server -d docs 8000"), " and open http://localhost:8000."]
      : String(err.message || err)));
  document.getElementById("main").prepend(msg);
}
