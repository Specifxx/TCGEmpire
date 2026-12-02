// EMPIRE HQ's collector. Run by RiftCompare's ops monitor (GitHub Actions, every
// three hours), never by a page: it reads every sister's public status file and,
// for a site without a monitor, its home page and its import workflows' latest
// runs. GitHub's API is read with the Actions token (public repositories only).
// Every read is guarded: a source that cannot be read is "unknown", never an
// alert and never a false ok. DECISIONS.md, "Empire HQ and the one Monday report".
import { HQ_SITES, OWNER_REPO, repoPath, statusUrl, type HqSite } from "./sites";
import { gunzipSync } from "node:zlib";
import { judgeEbayCoverage, judgeEbayState, judgeSnapshotCoverage, judgeTcgFile, measureEbay, type EbayRowLite } from "./coverage";
import { healthFromProbe, healthFromStatus, type HqProblem, type RunLite, type SiteHealth } from "./status";

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

export interface CollectDeps {
  fetch: Fetch;
  now: Date;
  githubToken?: string;
}

async function text(deps: CollectDeps, url: string, headers: Record<string, string> = {}): Promise<{ status: number; body: string } | null> {
  try {
    const res = await deps.fetch(url, { headers: { "User-Agent": "riftcompare-empire-hq", ...headers }, signal: AbortSignal.timeout(20_000), redirect: "follow" });
    return { status: res.status, body: res.ok ? await res.text() : "" };
  } catch {
    return null;
  }
}

async function runsOf(deps: CollectDeps, site: HqSite, file: string): Promise<RunLite[] | null> {
  const headers: Record<string, string> = { Accept: "application/vnd.github+json" };
  if (deps.githubToken) headers.Authorization = `Bearer ${deps.githubToken}`;
  const r = await text(deps, `https://api.github.com/repos/${repoPath(site)}/actions/workflows/${file}/runs?status=completed&per_page=5`, headers);
  if (!r || r.status !== 200) return null;
  try {
    const j = JSON.parse(r.body) as { workflow_runs?: { conclusion: string | null; created_at: string }[] };
    return (j.workflow_runs ?? []).map((w) => ({ conclusion: w.conclusion, createdAt: w.created_at }));
  } catch {
    return null;
  }
}

/** The site's committed public data, from its main branch. */
async function rawJson(deps: CollectDeps, site: HqSite, path: string): Promise<unknown | null> {
  const r = await text(deps, `https://raw.githubusercontent.com/${repoPath(site)}/main/${path}`);
  if (!r || r.status !== 200) return null;
  try {
    return JSON.parse(r.body);
  } catch {
    return null;
  }
}

/** A JSON file at a URL, gunzipped when `gz`; null when unreadable. */
async function rawUrlJson(deps: CollectDeps, url: string, gz: boolean): Promise<unknown | null> {
  try {
    const res = await deps.fetch(url, { headers: { "User-Agent": "riftcompare-empire-hq" }, signal: AbortSignal.timeout(30_000), redirect: "follow" });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    return JSON.parse((gz ? gunzipSync(buf) : buf).toString("utf8"));
  } catch {
    return null;
  }
}

/** What a visitor would see: eBay listings per product, and TCGplayer's file (coverage.ts). Unreadable is "unknown", never ok. */
export async function coverageOf(deps: CollectDeps, site: HqSite): Promise<HqProblem[]> {
  const c = site.coverage;
  if (!c) return [];
  if ("state" in c) return judgeEbayState(await rawJson(deps, site, c.state), deps.now);
  if ("snapshot" in c) {
    const base = `https://raw.githubusercontent.com/${repoPath(site)}/snapshot`;
    const meta = await rawUrlJson(deps, `${base}/meta.json`, false);
    const ebay = await rawUrlJson(deps, `${base}/ebay.json.gz`, true);
    return judgeSnapshotCoverage(meta, ebay, deps.now);
  }
  const [rows, products, tcg] = await Promise.all([
    rawJson(deps, site, `${c.dir}/ebay-listings.json`),
    rawJson(deps, site, `${c.dir}/products.json`),
    c.tcg ? rawJson(deps, site, `${c.dir}/tcg-market.json`) : Promise.resolve(undefined),
  ]);
  const out = judgeEbayCoverage(Array.isArray(rows) && Array.isArray(products) ? measureEbay(rows as EbayRowLite[], products.length, deps.now) : null);
  if (c.tcg) out.push(...judgeTcgFile(tcg, deps.now));
  return out;
}

async function one(deps: CollectDeps, site: HqSite): Promise<SiteHealth> {
  if (site.monitor) {
    const r = await text(deps, `${statusUrl(site)}?t=${deps.now.getTime()}`);
    return healthFromStatus(site, r && r.status === 200 ? r.body : null, deps.now, await coverageOf(deps, site));
  }
  const live = await text(deps, site.url);
  const runs: Record<string, RunLite[] | null> = {};
  for (const j of site.jobs ?? []) runs[j.file] = await runsOf(deps, site, j.file);
  const coverage = await coverageOf(deps, site);
  return healthFromProbe(site, live ? live.status : null, runs, deps.now, coverage);
}

/** Every site but RiftCompare (whose row comes from its own report). */
export async function collectSisters(deps: CollectDeps): Promise<SiteHealth[]> {
  return Promise.all(HQ_SITES.filter((s) => !s.rift).map((s) => one(deps, s)));
}
