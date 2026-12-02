/**
 * Prerenders the dashboard into dist/index.html after `vite build`, so the
 * full content (numbers, charts, findings) is present in the HTML for search
 * engines and AI crawlers instead of an empty root div. The result data is
 * embedded ahead of the bundle; the client hydrates the same markup without
 * any fetch.
 */
import { readFileSync, writeFileSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { DATA_LICENSE, DESCRIPTION, POSTS, REPO, REVIEWED, SITE_URL, TITLE } from "./src/meta.js";

const site = dirname(fileURLToPath(import.meta.url));
const dist = join(site, "dist");
const root = join(site, "..");

const manifest = JSON.parse(readFileSync(join(root, "results/manifest.json"), "utf8"));
const files = manifest.files.map((f) => ({
  file: f,
  data: JSON.parse(readFileSync(join(root, "results", f), "utf8")),
}));

// Bundle the SSR entry for node (App + charts are plain JSX, no css imports)
const ssrBundle = join(site, ".ssr-bundle.mjs");
buildSync({
  entryPoints: [join(site, "src/ssr-entry.jsx")],
  bundle: true,
  platform: "node",
  format: "esm",
  jsx: "automatic",
  external: ["react", "react-dom"],
  outfile: ssrBundle,
  logLevel: "silent",
});

globalThis.window = { __BENCH_DATA__: files };
const { render } = await import(pathToFileURL(ssrBundle).href);
const markup = render();
rmSync(ssrBundle);

let html = readFileSync(join(dist, "index.html"), "utf8");
html = html.replace('<div id="root"></div>', `<div id="root">${markup}</div>`);
html = html.replace(
  "<body>",
  `<body>\n<script id="bench-data">window.__BENCH_DATA__ = ${JSON.stringify(files)}</script>`,
);
// Head metadata and Dataset JSON-LD, with dates taken from the results.
const dates = files
  .filter(({ data }) => Array.isArray(data.results))
  .map(({ data }) => data.generatedAt.slice(0, 10))
  .sort();
const [from, to] = [dates[0], dates[dates.length - 1]];
const esc = (v) => v.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const OG_IMAGE = "https://devops-daily.com/images/comparisons/neon-vs-supabase-og.jpg";
const org = { "@type": "Organization", name: "DevOps Daily", url: "https://devops-daily.com" };
const download = (name, path, format) => ({
  "@type": "DataDownload",
  name,
  encodingFormat: format,
  contentUrl: `${SITE_URL}${path}`,
});
const dataset = {
  "@context": "https://schema.org",
  "@type": "Dataset",
  name: "Neon vs Supabase operational benchmarks",
  description: DESCRIPTION,
  url: SITE_URL,
  sameAs: REPO,
  keywords: ["Neon", "Lakebase Postgres", "Supabase", "serverless Postgres", "benchmark", "database branching", "cold start", "query latency"],
  creator: org,
  publisher: org,
  datePublished: from,
  dateModified: REVIEWED,
  temporalCoverage: `${from}/${to}`,
  spatialCoverage: "AWS eu-central-1 (Frankfurt, Germany)",
  isAccessibleForFree: true,
  license: DATA_LICENSE,
  measurementTechnique:
    "Management API calls and pg connections timed from a 2 vCPU VM in the same metro as both providers, repeated 5 to 50 times per operation; medians and p95 reported, raw samples published.",
  variableMeasured: [
    "query latency (ms)",
    "project create to first query (ms)",
    "cold start wake query (ms)",
    "branch to queryable (ms)",
    "compute resize apply time and failed-SQL window (ms)",
    "read replica to first query (ms)",
    "point-in-time restore (ms)",
    "concurrent connection wave time (ms)",
  ],
  distribution: [
    download("Summary per provider, operation and date", "data/summary.csv", "text/csv"),
    download("Every raw sample", "data/samples.csv", "text/csv"),
    download("Summary rows with measurement dates and notes", "data/results.json", "application/json"),
  ],
  subjectOf: POSTS.map((p) => ({ "@type": "CreativeWork", url: p.href })),
};
const head = [
  `<title>${esc(TITLE)}</title>`,
  `<meta name="description" content="${esc(DESCRIPTION)}" />`,
  `<link rel="canonical" href="${SITE_URL}" />`,
  `<meta name="theme-color" content="#08080a" />`,
  `<meta property="og:type" content="website" />`,
  `<meta property="og:site_name" content="DevOps Daily" />`,
  `<meta property="og:title" content="${esc(TITLE)}" />`,
  `<meta property="og:description" content="${esc(DESCRIPTION)}" />`,
  `<meta property="og:url" content="${SITE_URL}" />`,
  `<meta property="og:image" content="${OG_IMAGE}" />`,
  `<meta property="og:image:width" content="1200" />`,
  `<meta property="og:image:height" content="630" />`,
  `<meta name="twitter:card" content="summary_large_image" />`,
  `<meta name="twitter:title" content="${esc(TITLE)}" />`,
  `<meta name="twitter:description" content="${esc(DESCRIPTION)}" />`,
  `<meta name="twitter:image" content="${OG_IMAGE}" />`,
  `<link rel="alternate" type="text/plain" href="${SITE_URL}llms.txt" title="llms.txt" />`,
  `<script type="application/ld+json">${JSON.stringify(dataset).replace(/</g, "\\u003c")}</script>`,
].join("\n");
html = html.replace(/<title>[\s\S]*?<\/title>\n?/, "");
html = html.replace(/<meta name="description"[^>]*>\n?/, "");
html = html.replace("</head>", `${head}\n</head>`);

writeFileSync(join(dist, "index.html"), html);
console.log(
  `prerendered index.html: ${(html.length / 1024).toFixed(0)} KB, ` +
    `${(markup.length / 1024).toFixed(0)} KB markup, ${files.length} result files embedded`,
);
