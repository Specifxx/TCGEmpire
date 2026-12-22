// HOW OFTEN AI ASSISTANTS OPEN OUR PAGES, PER SITE (owner, 2026-12-22: "Im starting to realise how important AEO is so we need to
// focus"). The visitors an assistant sends (lib/analytics/ai-referrals.ts) are the end of the story; this is its start: an answer can
// only name a page the assistant could open. scripts/ai-reads.ts (ai-reads.yml, once a day) asks Vercel for each live site's last 24
// hours and adds the day to one public file on the `ai-reads` branch. The Monday report reads it, and the ops check "AI assistants
// can open our pages" says when our own firewall turns one away. Counts only, no visitor. Everything but loadAiReads is pure.
import { siteLabel } from "../earnings/sites";

export const AI_READS_RAW_URL = "https://raw.githubusercontent.com/Specifxx/TCGEmpire/ai-reads/ai-reads.json";

/** asking: opening a page for a person who has just asked it something. index: reading pages for the index its answers come from.
 *  training: reading for a model. agent: a browser it drives for one person (every picture and script counts, so not pages). */
export type ReadKind = "asking" | "index" | "training" | "agent";

export interface Reader {
  name: string;
  kind: ReadKind;
  /** What our firewall refusing it means. red: people stop finding us in it, so mail the owner. amber: worth a look. Unset: it is
   *  ours to refuse for its cost (the owner blocked Exa's crawler on TCG Prices, 2026-12-22), so never a problem. */
  refused?: "red" | "amber";
}

/** By Vercel's own name for each bot (vercel.com/docs/bot-management). Vercel only names a bot it has verified, so a copycat is not
 *  counted. Grok is the exception: Vercel has no name for it, so it is counted by the one it gives itself. */
export const READERS: Record<string, Reader> = {
  "chatgpt-user": { name: "ChatGPT", kind: "asking", refused: "red" },
  "claude-user": { name: "Claude", kind: "asking", refused: "red" },
  "perplexity-user": { name: "Perplexity", kind: "asking", refused: "red" },
  "gemini-deep-research": { name: "Gemini Deep Research", kind: "asking", refused: "amber" },
  "mistralai-user": { name: "Mistral", kind: "asking", refused: "amber" },
  duckassistbot: { name: "DuckDuckGo", kind: "asking", refused: "amber" },
  exauser: { name: "Exa", kind: "asking" },
  grok: { name: "Grok", kind: "asking", refused: "amber" },
  "oai-searchbot": { name: "ChatGPT", kind: "index", refused: "red" },
  "claude-searchbot": { name: "Claude", kind: "index", refused: "red" },
  perplexitybot: { name: "Perplexity", kind: "index", refused: "red" },
  googlebot: { name: "Google (Gemini)", kind: "index", refused: "red" },
  bingbot: { name: "Bing (Copilot, Yahoo)", kind: "index", refused: "red" },
  "meta-webindexer": { name: "Meta AI", kind: "index", refused: "amber" },
  "mistralai-index": { name: "Mistral", kind: "index", refused: "amber" },
  duckduckbot: { name: "DuckDuckGo", kind: "index", refused: "amber" },
  applebot: { name: "Apple", kind: "index", refused: "amber" },
  exasearchbot: { name: "Exa", kind: "index" },
  shapbot: { name: "Parallel", kind: "index" },
  "amzn-searchbot": { name: "Amazon", kind: "index" },
  gptbot: { name: "ChatGPT", kind: "training" },
  claudebot: { name: "Claude", kind: "training" },
  "meta-externalagent": { name: "Meta AI", kind: "training" },
  amazonbot: { name: "Amazon", kind: "training" },
  ccbot: { name: "Common Crawl", kind: "training" },
  "chatgpt-operator": { name: "ChatGPT", kind: "agent" },
  "google-agent": { name: "Google", kind: "agent" },
};

/** Requests answered, and requests our own firewall refused. */
export type Count = [opened: number, refused: number];
export type SiteReads = Record<string, Count>;

/** One reading: the 24 whole hours up to `to`. */
export interface ReadDay {
  to: string;
  /** Site key (lib/earnings/sites.ts) to its readers' counts. */
  sites: Record<string, SiteReads>;
  /** Sites Vercel gave no count for that day. */
  failed?: string[];
}

// ── Reading Vercel's answer (`vercel metrics vercel.cdn_request.count --group-by botName --group-by wafAction --json`) ──

/** What the firewall did when it did not serve the page. Everything else it reports (allow, log, bypass) was served. */
const REFUSING = new Set(["deny", "challenge", "rate_limit"]);

/** The last 24 whole hours of an answer (it holds 25, the last still running), added up per bot; null when it is not that. A row
 *  with no bot name is counted as `unnamed` when one is given (the query for a bot Vercel does not name), else left out. */
export function countBots(json: unknown, unnamed?: string): { to: string; bots: SiteReads } | null {
  const rows = (json as { data?: unknown } | null)?.data;
  if (!Array.isArray(rows)) return null;
  const hours = [...new Set(rows.map((r) => String((r as { timestamp?: unknown }).timestamp ?? "")))].filter((t) => Number.isFinite(Date.parse(t))).sort();
  if (rows.length && hours.length < 25) return null;
  const whole = new Set(hours.slice(-25, -1));
  const bots: SiteReads = {};
  for (const r of rows as Record<string, unknown>[]) {
    if (!whole.has(String(r.timestamp))) continue;
    const bot = String(r.botName ?? "") || unnamed;
    const n = Number(r.vercel_cdn_request_count_count);
    if (!bot || !(n > 0)) continue;
    const c = (bots[bot] ??= [0, 0]);
    c[REFUSING.has(String(r.wafAction ?? "")) ? 1 : 0] += n;
  }
  return { to: hours.length ? hours[hours.length - 1]! : "", bots };
}

/** Two counts of one site, added up. */
export function mergeBots(a: SiteReads, b: SiteReads): SiteReads {
  const out: SiteReads = { ...a };
  for (const [bot, [ok, no]] of Object.entries(b)) out[bot] = [(out[bot]?.[0] ?? 0) + ok, (out[bot]?.[1] ?? 0) + no];
  return out;
}

// ── The stored file ──

/** Kept in the file; older days stay in the branch's history. */
export const KEEP_DAYS = 120;
/** Two readings a day are tried because GitHub drops scheduled runs; the second is skipped when the first worked. */
export const MIN_GAP_HOURS = 18;

const hoursBetween = (a: string, b: Date) => (b.getTime() - Date.parse(a)) / 3_600_000;

/** Defensive: a bad day, site or count is dropped, never a crash. Oldest day first. */
export function parseAiReads(j: unknown): ReadDay[] {
  const days = (j as { days?: unknown } | null)?.days;
  if (!Array.isArray(days)) return [];
  const out: ReadDay[] = [];
  for (const d of days as Record<string, unknown>[]) {
    if (typeof d?.to !== "string" || !Number.isFinite(Date.parse(d.to)) || !d.sites || typeof d.sites !== "object") continue;
    const sites: Record<string, SiteReads> = {};
    for (const [site, bots] of Object.entries(d.sites as Record<string, Record<string, unknown>>)) {
      const good = Object.entries(bots ?? {}).filter((e): e is [string, Count] => Array.isArray(e[1]) && e[1].length === 2 && e[1].every((n) => typeof n === "number" && n >= 0));
      sites[site] = Object.fromEntries(good);
    }
    out.push({ to: d.to, sites, ...(Array.isArray(d.failed) && d.failed.length ? { failed: d.failed.map(String) } : {}) });
  }
  return out.sort((a, b) => Date.parse(a.to) - Date.parse(b.to));
}

export const dueForReading = (days: readonly ReadDay[], now: Date): boolean => !days.length || hoursBetween(days[days.length - 1]!.to, now) >= MIN_GAP_HOURS;

export const addDay = (days: readonly ReadDay[], day: ReadDay): ReadDay[] => [...days.filter((d) => d.to !== day.to), day].slice(-KEEP_DAYS);

// ── The Monday report ──

/** What each bot opened and was refused a day, per site: the average of the readings that ended in the seven days up to `end`. */
function week(days: readonly ReadDay[], end: Date): Map<string, SiteReads> {
  const inWeek = days.filter((d) => {
    const age = hoursBetween(d.to, end);
    return age >= 0 && age < 7 * 24;
  });
  const out = new Map<string, SiteReads>();
  for (const site of new Set(inWeek.flatMap((d) => Object.keys(d.sites)))) {
    const read = inWeek.flatMap((d) => (d.sites[site] ? [d.sites[site]!] : []));
    const mean = (bot: string, i: 0 | 1) => read.reduce((a, bots) => a + (bots[bot]?.[i] ?? 0), 0) / read.length;
    out.set(site, Object.fromEntries([...new Set(read.flatMap((bots) => Object.keys(bots)))].map((bot) => [bot, [mean(bot, 0), mean(bot, 1)] as Count])));
  }
  return out;
}

const n = (v: number) => Math.round(v).toLocaleString("en-US");
const change = (now: number, was: number) => (was < 0.5 ? "" : ` (${now >= was ? "+" : "-"}${Math.abs(Math.round(((now - was) / was) * 100))}%)`);

/** The report's lines: who opened our pages for somebody asking, where ChatGPT did, who read them for an index, whom we refused.
 *  A day's average over the last seven, with the change on the seven before. */
export function aiReadLines(days: readonly ReadDay[], now: Date): string[] {
  const cur = week(days, now);
  if (!cur.size) return [];
  const prev = week(days, new Date(now.getTime() - 7 * 86_400_000));
  const opened = (w: typeof cur, bot: string) => [...w.values()].reduce((a, bots) => a + (bots[bot]?.[0] ?? 0), 0);
  const list = (kind: ReadKind) =>
    Object.entries(READERS)
      .filter(([, r]) => r.kind === kind)
      .map(([bot, r]) => ({ name: r.name, now: opened(cur, bot), was: opened(prev, bot) }))
      .filter((r) => r.now >= 0.5)
      .sort((a, b) => b.now - a.now)
      .map((r) => `${r.name} ${n(r.now)}${change(r.now, r.was)}`)
      .join(", ") || "none";
  const top = [...cur].map(([site, bots]) => ({ site, opened: bots["chatgpt-user"]?.[0] ?? 0 })).filter((s) => s.opened >= 0.5).sort((a, b) => b.opened - a.opened);
  const refused = [...cur]
    .flatMap(([site, bots]) => Object.entries(bots).map(([bot, [ok, no]]) => ({ site, bot: READERS[bot], ok, no })))
    .filter((r) => r.bot?.refused && r.no >= 1)
    .sort((a, b) => b.no - a.no);
  return [
    `For someone asking: ${list("asking")}`,
    ...(top.length ? [`ChatGPT opens most on ${top.slice(0, 5).map((s) => `${siteLabel(s.site)} ${n(s.opened)}`).join(", ")}`] : []),
    `For the index its answers come from: ${list("index")}`,
    refused.length
      ? `Turned away by our own firewall: ${refused.slice(0, 6).map((r) => `${r.bot!.name} ${n(r.no)} of ${n(r.ok + r.no)} on ${siteLabel(r.site)}`).join(", ")}`
      : "Turned away by our own firewall: none of them",
  ];
}

export async function loadAiReads(): Promise<ReadDay[]> {
  try {
    const res = await fetch(AI_READS_RAW_URL, { signal: AbortSignal.timeout(8_000), cache: "no-store" });
    return res.ok ? parseAiReads(await res.json()) : [];
  } catch {
    return [];
  }
}

// ── The ops check ──

/** Older than this and the counter has stopped (it runs daily). */
export const STALE_HOURS = 60;

export interface ReadVerdict {
  severity: "ok" | "warn" | "crit";
  problems: string[];
}

/** Is an assistant being turned away, or has one stopped coming? Reads the newest day, against up to seven before it. */
export function judgeReads(days: readonly ReadDay[], now: Date): ReadVerdict | null {
  const last = days[days.length - 1];
  if (!last) return null;
  const red: string[] = [];
  const amber: string[] = [];
  const age = hoursBetween(last.to, now);
  if (age > STALE_HOURS) amber.push(`the counter last read Vercel ${Math.round(age / 24)} days ago`);
  for (const [site, bots] of Object.entries(last.sites)) {
    for (const [bot, [opened, refused]] of Object.entries(bots)) {
      const r = READERS[bot];
      const all = opened + refused;
      if (!r?.refused || refused < 20 || refused < all * 0.1) continue;
      const line = `${siteLabel(site)} turned away ${n(refused)} of ${r.name}'s ${n(all)} requests in a day`;
      if (r.refused === "red" && refused >= 50 && refused >= all / 2) red.push(line);
      else amber.push(line);
    }
    // Vercel does not count error pages for free, so a site that breaks for assistants shows here: ChatGPT stops opening it.
    const before = days.slice(0, -1).slice(-7).flatMap((d) => (d.sites[site] ? [d.sites[site]!["chatgpt-user"]?.[0] ?? 0] : []));
    const usual = before.length >= 3 ? before.reduce((a, b) => a + b, 0) / before.length : 0;
    const opened = bots["chatgpt-user"]?.[0] ?? 0;
    if (usual >= 100 && opened < usual / 5) amber.push(`ChatGPT opened ${n(opened)} pages on ${siteLabel(site)} in a day, ${n(usual)} is usual`);
  }
  return { severity: red.length ? "crit" : amber.length ? "warn" : "ok", problems: [...red, ...amber] };
}
