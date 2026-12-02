/**
 * Writes the downloadable data files and llms.txt into public/ from ../results:
 *   data/summary.csv   one row per provider + operation + run date
 *   data/samples.csv   every raw sample
 *   data/results.json  the summary rows plus measurement dates and notes
 *   llms.txt           plain-text summary for AI agents, with the same caveats
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DESCRIPTION, POSTS, REPO, REVIEWED, SINCE_NOTES, SITE_URL, fmtDate, fmtDateRange } from "./src/meta.js";

const site = dirname(fileURLToPath(import.meta.url));
const root = join(site, "..");
const out = join(site, "public", "data");
mkdirSync(out, { recursive: true });

const manifest = JSON.parse(readFileSync(join(root, "results/manifest.json"), "utf8"));
const files = manifest.files
  .map((f) => ({ file: f, data: JSON.parse(readFileSync(join(root, "results", f), "utf8")) }))
  .sort((a, b) => a.file.localeCompare(b.file));

const rows = [];
const samples = [];
for (const { file, data } of files) {
  if (!Array.isArray(data.results)) continue;
  const env = data.environment;
  for (const r of data.results) {
    const clients = r.samples.find((s) => s.phases?.clients)?.phases.clients ?? null;
    const base = {
      date: data.generatedAt.slice(0, 10),
      provider: r.provider,
      op: r.op,
      plan: env.plan,
      region: env.region,
      clientLocation: env.clientLocation,
      seedRows: r.seedRows ?? null,
      clients,
    };
    rows.push({
      ...base,
      runs: r.runs,
      failures: r.failures,
      medianMs: r.stats.medianMs,
      p95Ms: r.stats.p95Ms,
      minMs: r.stats.minMs,
      maxMs: r.stats.maxMs,
      sourceFile: `results/${file}`,
    });
    r.samples.forEach((s, i) => {
      samples.push({
        ...base,
        sample: i + 1,
        startedAt: s.startedAt ?? "",
        durationMs: s.error ? "" : s.durationMs,
        error: s.error ?? "",
        sourceFile: `results/${file}`,
      });
    });
  }
}

const dates = [...new Set(rows.map((r) => r.date))].sort();
const measured = { from: dates[0], to: dates[dates.length - 1], sessions: dates };

const csvCell = (v) => {
  if (v === null || v === undefined) return "";
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const toCsv = (list, cols) =>
  [cols.join(","), ...list.map((row) => cols.map((c) => csvCell(row[c])).join(","))].join("\n") + "\n";

const summaryCols = ["date", "provider", "op", "plan", "region", "clientLocation", "seedRows", "clients", "runs", "failures", "medianMs", "p95Ms", "minMs", "maxMs", "sourceFile"];
const sampleCols = ["date", "provider", "op", "plan", "region", "clientLocation", "seedRows", "clients", "sample", "startedAt", "durationMs", "error", "sourceFile"];

writeFileSync(join(out, "summary.csv"), toCsv(rows, summaryCols));
writeFileSync(join(out, "samples.csv"), toCsv(samples, sampleCols));
writeFileSync(
  join(out, "results.json"),
  JSON.stringify(
    {
      title: "Neon vs Supabase operational benchmarks",
      url: SITE_URL,
      repository: REPO,
      measured,
      reviewed: REVIEWED,
      units: "milliseconds",
      notesSinceMeasurement: SINCE_NOTES.map(({ title, text }) => ({ title, text })),
      results: rows,
    },
    null,
    2,
  ) + "\n",
);

// Latest result per provider/op/level/size, same keying as the dashboard.
const latest = new Map();
for (const r of rows) {
  const key = `${r.provider}/${r.op}${r.op === "concurrency" && r.clients ? `-c${r.clients}` : ""}${r.seedRows && r.seedRows !== 100_000 ? `-r${r.seedRows}` : ""}`;
  latest.set(key, r);
}
const sec = (ms) => (ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.round(ms)} ms`);
const line = (label, key) => {
  const r = latest.get(key);
  if (!r) return null;
  if (r.medianMs == null) return `- ${label}: all ${r.runs} attempts failed (${r.plan}, ${r.date})`;
  return `- ${label}: median ${sec(r.medianMs)}, p95 ${sec(r.p95Ms)}, ${r.runs} runs (${r.plan} plan, ${r.date})`;
};
const phaseStats = (provider, op) => {
  const file = files.filter(({ data }) => data.results?.some((x) => x.op === op && x.provider === provider && !x.seedRows)).pop();
  return file ? { date: file.data.generatedAt.slice(0, 10), plan: file.data.environment.plan, ...file.data.results.find((x) => x.op === op).stats.phases } : null;
};
const resizeLine = (label, provider) => {
  const p = phaseStats(provider, "resize");
  if (!p?.apiMs) return null;
  return `- Compute resize, ${label}: API apply median ${sec(p.apiMs.medianMs)}, failed-SQL window median ${sec(p.downtimeMs.medianMs)} (probed every 250 ms; ${p.plan} plan, ${p.date})`;
};
const cost = files.filter(({ data }) => data.kind === "cost-model").pop()?.data;
const costLines = cost
  ? [
      "",
      `## Cost model (list prices verified ${fmtDate(cost.generatedAt.slice(0, 10))}, Neon Launch vs Supabase Pro, USD per month)`,
      "",
      ...cost.stages.map((st) => `- ${st.label}: Neon $${st.neonLaunch.totalUsd.toFixed(2)}, Supabase $${st.supabasePro.totalUsd.toFixed(2)}`),
      "- See the egress note below: the Neon scale-stage figure predates Neon's egress line in this model.",
    ]
  : [];
const coldStart = (() => {
  const file = files.filter(({ data }) => data.results?.some((x) => x.op === "cold-start")).pop();
  const ph = file?.data.results.find((x) => x.op === "cold-start").stats.phases?.wakeQueryMs;
  return ph ? `- Neon cold start, wake query only: median ${sec(ph.medianMs)}, p95 ${sec(ph.p95Ms)} (${file.data.generatedAt.slice(0, 10)})` : null;
})();

const llms = [
  "# Neon vs Supabase benchmarks",
  "",
  `> ${DESCRIPTION}`,
  "",
  `Measured: ${fmtDateRange(measured.from, measured.to)} (${dates.length} sessions). No runs since ${fmtDate(measured.to)}.`,
  `Page reviewed against both providers' pricing pages and docs: ${fmtDate(REVIEWED)}.`,
  "Setup: both providers in AWS eu-central-1 (Frankfurt), timed from a 2 vCPU VM in the same metro. Paid runs used a Neon Scale account (Launch-tier operations) and Supabase Pro; each line names its plan.",
  "Treat these as dated measurements, not current guarantees. Cite the measurement dates with any number.",
  "",
  "## Headline medians",
  "",
  line("Query latency, Neon direct (connect + TLS + auth + SELECT 1)", "neon/query-latency"),
  line("Query latency, Supabase session pooler", "supabase/query-latency"),
  line("Project create to first query, Neon", "neon/create-project"),
  line("Project create to first query, Supabase", "supabase/create-project"),
  coldStart,
  line("Branch to queryable, Neon (carries the 100k-row parent)", "neon/branch"),
  line("Branch to queryable, Supabase (schema only)", "supabase/branch"),
  line("Supabase branch with data (with_data flag)", "supabase/branch-with-data"),
  resizeLine("Neon", "neon"),
  resizeLine("Supabase", "supabase"),
  line("Read replica to first query, Neon", "neon/replica"),
  line("Read replica to first query, Supabase", "supabase/replica"),
  line("Point-in-time restore, Neon", "neon/restore"),
  ...costLines,
  "",
  "## Changed since the measurement window",
  "",
  ...SINCE_NOTES.map((n) => `- ${n.title}: ${n.text}`),
  "",
  "## Data",
  "",
  `- [Summary CSV](${SITE_URL}data/summary.csv): one row per provider, operation and run date`,
  `- [Raw samples CSV](${SITE_URL}data/samples.csv): every timed sample`,
  `- [Results JSON](${SITE_URL}data/results.json): summary rows, measurement dates and the notes above`,
  `- [Harness and raw result files](${REPO})`,
  "",
  "## Write-ups",
  "",
  ...POSTS.map((p) => `- [${p.label}](${p.href})`),
  "",
].filter((l) => l !== null);
writeFileSync(join(site, "public", "llms.txt"), llms.join("\n"));

console.log(`data export: ${rows.length} summary rows, ${samples.length} samples, measured ${measured.from}..${measured.to}`);
