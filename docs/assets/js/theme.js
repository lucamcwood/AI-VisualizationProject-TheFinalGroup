// Theme: "system" (no attribute) -> "light" -> "dark". Chart colours are read from the CSS tokens,
// so charts re-render after a switch and pick up the other palette.

const ORDER = ["system", "light", "dark"];

export function tokens() {
  const cs = getComputedStyle(document.documentElement);
  const v = (name) => cs.getPropertyValue(name).trim();
  return {
    font: v("--font"),
    page: v("--page"),
    band: v("--band"),
    ink: v("--ink"),
    ink2: v("--ink-2"),
    muted: v("--muted"),
    hairline: v("--hairline"),
    grid: v("--grid"),
    axis: v("--axis"),
    series: [v("--series-1"), v("--series-2"), v("--series-3")],
    outcome: { correct: v("--good"), wrong: v("--bad"), "cut off": v("--cut"), "no answer": v("--none") },
    seq: [v("--seq-0"), v("--seq-1"), v("--seq-2"), v("--seq-3"), v("--seq-4")],
    div: [v("--div-neg"), v("--div-mid"), v("--div-pos")],
    before: v("--thinking-before"),
    after: v("--thinking-after"),
  };
}

function current() {
  return document.documentElement.dataset.theme || "system";
}

export function initTheme(button, onChange) {
  const label = () => { button.title = `Theme: ${current()} (click to change)`; };
  label();
  button.addEventListener("click", () => {
    const next = ORDER[(ORDER.indexOf(current()) + 1) % ORDER.length];
    if (next === "system") delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = next;
    try { localStorage.setItem("theme", next); } catch (e) { /* storage blocked: theme just isn't remembered */ }
    label();
    onChange();
  });
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    if (current() === "system") onChange();
  });
}
