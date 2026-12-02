// The problem drawer: every chart opens it with a problem id. Shows the question, the correct answer and
// what each model did, with the failure label and the early-answering lock-in point when the run has them.
import { SYMBOL, fmt, pct, h, lockIn, theme } from "./plot.js";

export function createDrawer() {
  const drawer = document.getElementById("drawer");
  const scrim = document.getElementById("scrim");
  const body = document.getElementById("drawer-body");
  const title = document.getElementById("drawer-title");
  let run = null, current = null, returnFocus = null;

  const close = () => {
    drawer.classList.remove("open");
    drawer.setAttribute("aria-hidden", "true");
    scrim.hidden = true;
    current = null;
    returnFocus?.focus?.();
  };
  const step = (d) => {
    if (current == null) return;
    const k = run.ids.indexOf(current);
    open(run.ids[(k + d + run.ids.length) % run.ids.length]);
  };
  document.getElementById("drawer-close").onclick = close;
  document.getElementById("drawer-prev").onclick = () => step(-1);
  document.getElementById("drawer-next").onclick = () => step(1);
  scrim.onclick = close;
  document.addEventListener("keydown", (e) => {
    if (current == null) return;
    if (e.key === "Escape") close();
    if (e.key === "ArrowLeft" && !e.target.closest?.("select")) step(-1);
    if (e.key === "ArrowRight" && !e.target.closest?.("select")) step(1);
  });

  function open(id) {
    if (!run || !run.problems.has(id)) return;
    if (current == null) returnFocus = document.activeElement;
    current = id;
    const t = theme();
    const p = run.problems.get(id);
    title.textContent = `Problem #${id}`;
    const cards = run.models.map((m) => {
      const r = run.get(m.key, id);
      if (!r) return h("div", { class: "model-card" }, h("h3", {}, m.label), h("p", { class: "muted" }, "not run"));
      const f = run.failureOf.get(`${m.key}:${id}`);
      const facts = [
        ["Answer", r.answer ?? "–"],
        ["Tokens", fmt(r.n_tokens)],
        ["Time", r.answer_time != null ? `${fmt(r.answer_time, 1)} s` : "–"],
        ["CoT paragraphs", fmt(r.cot_length)],
        ["Repeated", pct(r.repeated_share)],
        ["Hesitation /1k", fmt(r.hesitation_per_1k, 1)],
      ];
      if (m.thinks && r.think_tokens != null) {
        facts.push(["Thinking", `${fmt(r.think_tokens)} tok`]);
        facts.push(["Correct result at", r.gold_first != null ? pct(r.gold_first / r.think_tokens) : "never"]);
        const early = run.early?.filter((e) => e.id === id);
        if (early?.length) {
          const l = lockIn(early);
          facts.push(["Locks in at", l == null ? "never" : pct(l)]);
        }
      }
      return h("div", { class: "model-card" },
        h("h3", {}, h("span", { class: "key-dot", style: `background:${t.series[m.index]}` }), m.label,
          h("span", { class: "outcome-pill", "data-outcome": r.outcome }, `${SYMBOL[r.outcome]} ${r.outcome}`)),
        h("dl", {}, ...facts.map(([k, v]) => h("div", {}, h("dt", {}, k), h("dd", {}, String(v))))),
        f ? h("p", { class: "evidence" }, h("b", {}, `${f.type}: `), f.evidence) : null);
    });
    const caseStudy = run.cases?.find((c) => c.id === id);
    body.replaceChildren(
      h("div", { class: "label" }, "Question"),
      h("p", { class: "q" }, p.question),
      h("div", { class: "gold" }, "Correct answer", h("b", {}, p.gold)),
      p.reworded ? h("details", { style: "margin-bottom:18px" }, h("summary", { class: "muted" }, "Reworded version (Experiment B)"), h("p", {}, p.reworded)) : null,
      ...cards,
      caseStudy ? h("p", { class: "muted", style: "font-size:14px" }, "Case study: ", h("a", { href: "#fig-cases", onclick: close }, caseStudy.title)) : null,
    );
    drawer.classList.add("open");
    drawer.setAttribute("aria-hidden", "false");
    scrim.hidden = false;
    document.getElementById("drawer-close").focus({ preventScroll: true });
  }

  return {
    setRun(r) { run = r; if (current != null) close(); },
    open,
  };
}
