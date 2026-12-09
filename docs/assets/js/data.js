// Loading the static data files of a run (docs/data/runs/<run_id>/...).
// The schema is written by export_for_web.py; meta.json lists which optional files a run has.

const DATA_ROOT = "data";
const STRING_COLUMNS = new Set(["answer", "model", "outcome", "wording"]);

export async function fetchJSON(url) {
  const res = await fetch(url, { cache: "no-cache" });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res.json();
}

export async function fetchCSV(url) {
  const res = await fetch(url, { cache: "no-cache" });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return parseCSV(await res.text());
}

// RFC 4180 CSV -> array of objects. "" -> null, true/false -> boolean, numbers -> Number
// (except STRING_COLUMNS, so an answer like "007" stays a string).
export function parseCSV(text) {
  const rows = [];
  let row = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += c;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  const [header, ...body] = rows.filter((r) => r.length > 1 || r[0] !== "");
  return body.map((r) => Object.fromEntries(header.map((h, k) => [h, convert(h, r[k] ?? "")])));
}

function convert(column, v) {
  if (v === "") return null;
  if (v === "true") return true;
  if (v === "false") return false;
  if (!STRING_COLUMNS.has(column) && /^-?\d+(\.\d+)?(e-?\d+)?$/i.test(v)) return Number(v);
  return v;
}

export const loadRuns = () => fetchJSON(`${DATA_ROOT}/runs.json`);
export const runFileURL = (runId, file) => `${DATA_ROOT}/runs/${encodeURIComponent(runId)}/${file}`;

// Load every file of one run and build the indexes the charts use.
export async function loadRun(runId) {
  const url = (f) => runFileURL(runId, f);
  const meta = await fetchJSON(url("meta.json"));
  const has = new Set(meta.files || []);
  const optional = (file, loader) => (has.has(file) ? loader(url(file)) : Promise.resolve(null));
  const [problems, results, failures, cases, repetition, lanes, early, lens, reword, phase2] = await Promise.all([
    fetchJSON(url("problems.json")),
    fetchCSV(url("results.csv")),
    optional("failures.json", fetchJSON),
    optional("cases.json", fetchJSON),
    optional("repetition.json", fetchJSON),
    optional("value_lanes.json", fetchJSON),
    optional("early_answering.csv", fetchCSV),
    optional("logit_lens.json", fetchJSON),
    optional("rewording.csv", fetchCSV),
    optional("phase2.json", fetchJSON),
  ]);

  const models = meta.models.map((m, index) => ({ ...m, index }));
  const res = new Map(results.map((r) => [`${r.model}:${r.id}`, r]));
  const byModel = new Map(models.map((m) => [m.key, results.filter((r) => r.model === m.key)]));
  const failureOf = new Map((failures?.items || []).map((f) => [`${f.model}:${f.id}`, f]));

  return {
    id: runId,
    meta,
    models,
    model: Object.fromEntries(models.map((m) => [m.key, m])),
    thinker: models.find((m) => m.thinks) || null,
    problems: new Map(problems.map((p) => [p.id, p])),
    ids: problems.map((p) => p.id).sort((a, b) => a - b),
    results,
    res,
    byModel,
    get: (model, id) => res.get(`${model}:${id}`),
    failures,
    failureOf,
    cases,
    repetition,
    lanes,
    early,
    lens,
    reword,
    phase2,
  };
}
