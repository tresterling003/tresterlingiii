/**
 * One-command deploy of ARC to Vercel (run from a Claude Code session where api.vercel.com is connected).
 *   node arc/scripts/deploy-vercel.mjs [branch]
 * - Reuses the Postgres database already attached to this account's existing project for this repo
 *   (ARC lives in its own `arc` schema; nothing of the other app is touched).
 * - Creates (or reuses) the Vercel project "arc-hyrox" with Root Directory `arc`.
 * - Sets DATABASE_URL, MIGRATION_DATABASE_URL, CRON_SECRET and ARC_SETUP_CODE.
 * - Deploys the branch to production and prints the live URL and the setup code.
 * Auth: the session's proxy injects the Vercel credential; the placeholder header below is replaced.
 */
import { randomBytes } from "node:crypto";

const API = "https://api.vercel.com";
const REPO = "tresterling003/tresterlingiii";
const NAME = "arc-hyrox";
const BRANCH = process.argv[2] || "claude/fitness-accountability-system-rnv6z3";
let teamQ = "";

async function v(path, method = "GET", body) {
  const url = API + path + (teamQ ? (path.includes("?") ? "&" : "?") + teamQ : "");
  const r = await fetch(url, { method, headers: { Authorization: "Bearer placeholder", "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${method} ${path} → ${r.status} ${JSON.stringify(j.error ?? j).slice(0, 300)}`);
  return j;
}

const me = await v("/v2/user");
const teams = await v("/v2/teams").catch(() => ({ teams: [] }));
const candidates = [null, ...(teams.teams ?? []).map((t) => t.id)];
let source = null;
for (const t of candidates) {
  teamQ = t ? `teamId=${t}` : "";
  const ps = await v("/v9/projects?limit=100").catch(() => ({ projects: [] }));
  source = ps.projects.find((p) => p.link?.repo === "tresterlingiii" && p.rootDirectory !== "arc" && p.name !== NAME) ?? null;
  if (source) break;
}
if (!source) throw new Error("Couldn't find the existing project for this repo (it owns the database).");
console.log("user:", me.user?.username, "| team:", teamQ || "personal", "| database from project:", source.name);

const envs = (await v(`/v9/projects/${source.id}/env`)).envs ?? [];
async function envValue(key) {
  const e = envs.find((x) => x.key === key && (x.target ?? []).includes("production"));
  if (!e) return null;
  const d = await v(`/v1/projects/${source.id}/env/${e.id}`);
  return d.value ?? null;
}
const dbUrl = (await envValue("DATABASE_URL")) ?? (await envValue("POSTGRES_URL"));
const migUrl = (await envValue("MIGRATION_DATABASE_URL")) ?? (await envValue("DATABASE_URL_UNPOOLED")) ?? dbUrl;
if (!dbUrl) throw new Error("No DATABASE_URL on the existing project.");

let project = await v(`/v9/projects/${NAME}`).catch(() => null);
if (!project) {
  project = await v("/v11/projects", "POST", { name: NAME, framework: "nextjs", rootDirectory: "arc", gitRepository: { type: "github", repo: REPO } });
  console.log("created project", project.name);
} else console.log("reusing project", project.name);

const setupCode = "ARC-" + randomBytes(3).toString("hex").toUpperCase();
const existing = (await v(`/v9/projects/${project.id}/env`)).envs ?? [];
const has = (k) => existing.some((e) => e.key === k);
const toSet = [
  ["DATABASE_URL", dbUrl],
  ["MIGRATION_DATABASE_URL", migUrl],
  ...(!has("CRON_SECRET") ? [["CRON_SECRET", randomBytes(24).toString("hex")]] : []),
  ...(!has("ARC_SETUP_CODE") ? [["ARC_SETUP_CODE", setupCode]] : []),
];
await v(`/v10/projects/${project.id}/env?upsert=true`, "POST", toSet.map(([key, value]) => ({ key, value, type: "encrypted", target: ["production", "preview"] })));
console.log("env set:", toSet.map((x) => x[0]).join(", "));

const repoId = project.link?.repoId ?? source.link?.repoId;
const dep = await v("/v13/deployments", "POST", { name: NAME, project: project.id, target: "production", gitSource: { type: "github", repoId, ref: BRANCH } });
console.log("deploying", dep.id, "…");
let state = dep.readyState;
for (let i = 0; i < 120 && !["READY", "ERROR", "CANCELED"].includes(state); i++) {
  await new Promise((r) => setTimeout(r, 5000));
  state = (await v(`/v13/deployments/${dep.id}`)).readyState;
  process.stdout.write(".");
}
console.log("\nstate:", state);
const p2 = await v(`/v9/projects/${project.id}`);
const domains = (p2.targets?.production?.alias ?? []).filter((d) => d.endsWith(".vercel.app"));
console.log("LIVE:", domains.map((d) => "https://" + d).join("  ") || `https://${dep.url}`);
if (toSet.some((x) => x[0] === "ARC_SETUP_CODE")) console.log("SETUP CODE (give to the athlete):", setupCode);
