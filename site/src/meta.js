/** Page metadata shared by the app, the prerender step and the data export. */
export const SITE_URL = "https://postgres-benchmarks.devops-daily.com/";
export const REPO = "https://github.com/The-DevOps-Daily/serverless-postgres-benchmarks";

/** dateModified for the sitemap and Dataset JSON-LD; not shown on the page. */
export const REVIEWED = "2026-12-02";

export const TITLE = "Neon vs Supabase Benchmarks, Measured June 2026";
export const DESCRIPTION =
  "Neon vs Supabase timed in AWS Frankfurt, June 10-12, 2026: latency, project creation, cold starts, branching, resize, replicas and cost. Raw data as CSV and JSON.";

export const POSTS = [
  { href: "https://devops-daily.com/posts/neon-vs-supabase-free-tier-benchmarks", label: "free tiers" },
  { href: "https://devops-daily.com/posts/neon-vs-supabase-operational-benchmarks", label: "operational benchmarks" },
  { href: "https://devops-daily.com/posts/neon-vs-supabase-scaling-costs", label: "scaling costs" },
  { href: "https://devops-daily.com/comparisons/neon-vs-supabase", label: "full comparison" },
];

export const RELATED = [
  { href: "https://devops-daily.com/posts/node-postgres-sslmode-silently-ignores-ssl-options", label: "the node-postgres sslmode trap" },
  { href: "https://devops-daily.com/posts/what-keeps-a-neon-compute-awake", label: "what keeps a Neon compute awake" },
  { href: "https://devops-daily.com/posts/postgres-database-per-pull-request-preview", label: "a Postgres database per pull request" },
  { href: "https://devops-daily.com/posts/rds-alternatives-postgres-measured", label: "RDS alternatives, measured" },
];

export const DATA_LICENSE = "https://creativecommons.org/licenses/by/4.0/";

/** Context notes. Plain text so the same notes render on the page and in llms.txt. */
export const SINCE_NOTES = [
  {
    id: "data-branches",
    title: "Supabase data branches need PITR",
    text: "Supabase's dashboard now has an Include data option for new branches. Its docs say this needs the Point-in-Time Recovery add-on ($100/month per 7 days of retention), which matches the 406 our harness got on fresh projects.",
  },
  {
    id: "versions",
    title: "Postgres versions",
    text: "Projects ran on each provider's default Postgres major version in June 2026; the harness did not record which one. Neon now defaults to Postgres 18 and also offers 14 to 17 and 19.",
  },
  {
    id: "naming",
    title: "Neon is now Lakebase Postgres",
    text: "Neon's database product is now called Lakebase Postgres, and Neon is part of Databricks. Its auth product is now Managed Better Auth, still with up to 1M MAU per project on paid plans. This page keeps the Neon name the runs were recorded under.",
  },
];

const MONTHS =["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-06-10".."2026-06-12" -> "Jun 10-12, 2026" (falls back to two full dates). */
export function fmtDateRange(from, to) {
  const [fy, fm, fd] = from.split("-").map(Number);
  const [ty, tm, td] = to.split("-").map(Number);
  if (from === to) return `${MONTHS[fm - 1]} ${fd}, ${fy}`;
  if (fy === ty && fm === tm) return `${MONTHS[fm - 1]} ${fd}-${td}, ${fy}`;
  return `${MONTHS[fm - 1]} ${fd}, ${fy} to ${MONTHS[tm - 1]} ${td}, ${ty}`;
}

export function fmtDate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return `${MONTHS[m - 1]} ${d}, ${y}`;
}
